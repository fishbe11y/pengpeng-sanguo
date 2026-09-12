import Phaser from "phaser";
import { CHARACTER_BY_ID, ROSTER } from "../content/sanguo/characters";
import { CLASSES } from "../content/sanguo/classes";
import { C, hex } from "../content/sanguo/palette";
import { ITEM_XP_COST, PASSIVES, buyItemXp, itemSellPrice, itemXpNeeded } from "../content/sanguo/passives";
import { LEVELS_PER_LOOP, SHOP_ODDS } from "../content/sanguo/tables";
import {
  REROLL_COST,
  type RunState,
  XP_COST,
  XP_TO_LEVEL,
  addShopXp,
  applyBuy,
  drawCardId,
  freshRun,
  maxUnits,
  salePrice,
} from "../core/economy";
import { PathHistory } from "../core/formation";
import { Rng } from "../core/rng";
import { session } from "../core/session";
import type { CharacterId } from "../core/types";
import { Unit } from "../game/Unit";
import { sfx } from "../game/audio";
import { drawCheckerBackground } from "../game/background";
import { drawPortrait } from "../game/portrait";
import { FONT_SIZE, makeText, wrapText } from "../game/text";
import { circleReveal, circleTransition } from "../game/transition";
import { webPlatform } from "../platform/web";

// 布局:三列卡片占满全宽;卡片下方一排道具格;小队横排网格在左下;按钮竖排在右下
const COL_CX = [110, 240, 370];
const COL_W = 122;
const COL_Y = 30;
const COL_H = 100;
const ITEM_N = 8;
const ITEM_X = 8;
const ITEM_Y = 128;
const ITEM_W = 56;
const ITEM_H = 28;
const PARTY_X = 6;
const PARTY_Y = 178;
const CELL_W = 72;
const CELL_H = 17;
const BTN_X = 312;
const BTN_W = 160;
const BTN_Y = 148;
const BTN_GAP = 26;

/** 商店场景(对应原作 buy_screen.lua):大字卡片 + 队伍在背景游走 */
export class ShopScene extends Phaser.Scene {
  private run!: RunState;
  private cards: (CharacterId | null)[] = [null, null, null];
  private readonly rng = new Rng();
  private g!: Phaser.GameObjects.Graphics;
  private panelG!: Phaser.GameObjects.Graphics;
  private hoverCard = -1;
  private hoverBtn = -1;
  private hoverRow = -1;
  private hoverItem = -1;
  private cardTexts: Phaser.GameObjects.Text[][] = [];
  private itemTexts: Phaser.GameObjects.Text[][] = [];
  private itemSig = "";
  private itemTip?: Phaser.GameObjects.Text;
  private rowTexts: Phaser.GameObjects.Text[] = [];
  private sellText!: Phaser.GameObjects.Text;
  private passiveText?: Phaser.GameObjects.Text;
  private rowSig = "";
  private msgT!: Phaser.GameObjects.Text;
  private topTitle!: Phaser.GameObjects.Text;
  private topRight!: Phaser.GameObjects.Text;
  private btnCache: Phaser.GameObjects.Text[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  // 拖拽排序:左键按住小队格子拖到目标格(轮换顺序 = 站位顺序)
  private dragIndex = -1;
  private dragX = 0;
  private dragY = 0;

  // 背景游走的队伍预览(对齐原作商店里蛇到处爬的点睛细节)
  private preview: Unit[] = [];
  private previewPath = new PathHistory();
  private previewTarget = { x: 240, y: 200 };
  private previewTimer = 0;

  constructor() {
    super("shop");
  }

  create(): void {
    this.run = session.run ?? freshRun();
    session.run = this.run;
    this.cards = [null, null, null];
    this.hoverCard = -1;
    this.hoverBtn = -1;
    this.hoverRow = -1;
    this.hoverItem = -1;
    // 场景关闭时旧对象已被销毁,引用必须一并丢弃,否则重进商店会访问已销毁对象
    this.cardTexts = [];
    this.btnCache = [];
    this.rowTexts = [];
    this.rowSig = "";
    this.itemTexts = [];
    this.itemSig = "";
    this.itemTip = undefined;
    this.preview = [];
    this.input.mouse?.disableContextMenu();

    drawCheckerBackground(this);
    this.g = this.add.graphics().setDepth(5);
    this.panelG = this.add.graphics().setDepth(6);

    // 背景预览队伍:按当前 party 生成,leader 戴皇冠,在 UI 后面游走
    this.rebuildPreview();

    // 卡片热区
    COL_CX.forEach((cx, i) => {
      const zone = this.add.zone(cx, COL_Y + COL_H / 2, COL_W, COL_H).setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverCard = i));
      zone.on("pointerout", () => (this.hoverCard = -1));
      zone.on("pointerdown", () => this.buyCard(i));
    });
    // 道具格热区:左键升级(5金/经验),右键卖出
    for (let i = 0; i < ITEM_N; i++) {
      const zone = this.add
        .zone(ITEM_X + i * (ITEM_W + 2) + ITEM_W / 2, ITEM_Y + ITEM_H / 2, ITEM_W, ITEM_H)
        .setInteractive({ useHandCursor: true });
      const idx = i;
      zone.on("pointerover", () => {
        this.hoverItem = idx;
      });
      zone.on("pointerout", () => {
        if (this.hoverItem === idx) this.hoverItem = -1;
      });
      zone.on("pointerdown", (p: Phaser.Input.Pointer) => {
        if (p.rightButtonDown()) this.sellItemClick(idx);
        else this.buyItemClick(idx);
      });
    }
    // 按钮热区(右下竖排:重掷/锁定/升级商店/出征)
    [0, 1, 2, 3].forEach((i) => {
      const zone = this.add
        .zone(BTN_X + BTN_W / 2, BTN_Y + BTN_GAP * i + 12, BTN_W, 24)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverBtn = i));
      zone.on("pointerout", () => (this.hoverBtn = -1));
      zone.on("pointerdown", () => this.clickBtn(i));
    });

    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys("ONE,TWO,THREE,R,L,E,ENTER") as Record<string, Phaser.Input.Keyboard.Key>;
    }
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown() && this.hoverRow >= 0) {
        this.sellRow(this.hoverRow);
      } else if (p.leftButtonDown() && this.hoverRow >= 0) {
        // 左键按住小队格子 = 拖拽排序(轮换顺序 = 站位顺序)
        this.dragIndex = this.hoverRow;
      }
    });
    this.input.on("pointerup", () => {
      if (this.dragIndex >= 0) {
        this.finishPartyDrag();
      }
    });

    this.topTitle = makeText(this, 8, 5, "", { color: hex(C.fg(0)) })
      .setDepth(10)
      .setScale(2);
    this.topRight = makeText(this, 474, 5, "", { color: hex(C.fg(0)) })
      .setOrigin(1, 0)
      .setDepth(10)
      .setScale(2);
    this.sellText = makeText(this, 0, 0, "", { color: hex(C.yellow(0)) }).setDepth(10);
    this.msgT = makeText(this, 240, 150, "", { color: hex(C.red(0)) })
      .setOrigin(0.5)
      .setDepth(10)
      .setScale(2);
    makeText(
      this,
      240,
      264,
      "左键买卡 · 点道具升级(5金) · 拖拽小队排序(撞击轮换顺序) · 右键卖武将/道具 · R 重掷 · L 锁定 · Enter 出征",
      {
        color: hex(C.fgAlt(0)),
      },
    )
      .setOrigin(0.5, 0.5)
      .setDepth(10)
      .setAlpha(0.55);

    // 锁定恢复(原版 locked_state + set_cards first_call:锁定时整排卡跨轮次保留)
    if (this.run.shopLocked && this.run.lockedCards && this.run.lockedCards.some((c) => c)) {
      this.cards = [...this.run.lockedCards];
      this.rebuildCardUi();
    } else {
      this.run.shopLocked = false;
      this.run.lockedCards = [];
      this.rollCards();
    }
    this.drawTop();
    circleReveal(this, 240, 135);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    // 小队网格悬停检测
    const p = this.input.activePointer;
    this.hoverRow = -1;
    if (p.x >= PARTY_X && p.x < PARTY_X + 4 * CELL_W && p.y >= PARTY_Y && p.y < PARTY_Y + 3 * CELL_H) {
      const col = Math.floor((p.x - PARTY_X) / CELL_W);
      const row = Math.floor((p.y - PARTY_Y) / CELL_H);
      const i = row * 4 + col;
      if (i >= 0 && i < this.run.party.length) this.hoverRow = i;
    }
    if (this.dragIndex >= 0) {
      this.dragX = p.x;
      this.dragY = p.y;
    }
    const kb = this.keys;
    if (kb) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.buyCard(0);
      if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.buyCard(1);
      if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.buyCard(2);
      if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.clickBtn(0);
      if (Phaser.Input.Keyboard.JustDown(this.keys.L)) this.clickBtn(1);
      if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.clickBtn(2);
      if (Phaser.Input.Keyboard.JustDown(this.keys.ENTER)) this.clickBtn(3);
    }
    this.updatePreview(dt);
    this.drawCards();
    this.drawButtons();
    this.drawPanel();
    this.drawTop();
  }

  /** 队伍预览:leader 随机选点漫游,随从按路径历史跟随 */
  private updatePreview(dt: number): void {
    if (this.preview.length === 0) return;
    const leader = this.preview[0];
    this.previewTimer -= dt;
    const dx = this.previewTarget.x - leader.x;
    const dy = this.previewTarget.y - leader.y;
    const d = Math.hypot(dx, dy);
    if (d < 12 || this.previewTimer <= 0) {
      this.previewTarget = {
        x: 60 + Math.random() * 360,
        y: 40 + Math.random() * 200,
      };
      this.previewTimer = 2 + Math.random() * 3;
    } else {
      leader.x += (dx / d) * 42 * dt;
      leader.y += (dy / d) * 42 * dt;
    }
    this.previewPath.push({ x: leader.x, y: leader.y });
    for (let i = 1; i < this.preview.length; i++) {
      const u = this.preview[i];
      const target = this.previewPath.sample(i * 14);
      const f = Math.min(1, dt * 10);
      u.x += (target.x - u.x) * f;
      u.y += (target.y - u.y) * f;
    }
    for (const u of this.preview) u.draw();
  }

  private rollCards(): void {
    const odds = SHOP_ODDS[this.run.shopLevel - 1];
    this.cards = this.cards.map(() => drawCardId(ROSTER, odds, this.rng));
    // 原版重掷不保留锁定卡(全部重抽),但锁定标记仍在 → 新卡成为新的锁定对象
    this.syncLockedCards();
    this.rebuildCardUi();
  }

  /** 锁定态快照进存档(原版在每次 save_run 时带上 locked_state) */
  private syncLockedCards(): void {
    this.run.lockedCards = this.run.shopLocked ? [...this.cards] : [];
  }

  /** 左键道具:5 金 +1 经验,满则升级(原版 buy_screen.lua ItemCard:1436-1464) */
  private buyItemClick(i: number): void {
    const entry = this.run.passives[i];
    if (!entry) return;
    const def = PASSIVES.find((d) => d.id === entry.id);
    if (!def?.levels) {
      this.flashMsg("该道具不可升级");
      return;
    }
    if (entry.level >= 3) {
      this.flashMsg("该道具已满级");
      return;
    }
    if (this.run.gold < ITEM_XP_COST) {
      this.flashMsg("金币不足");
      return;
    }
    this.run.gold -= ITEM_XP_COST;
    const r = buyItemXp(this.run, entry.id);
    if (r.leveledUp) {
      this.flashMsg(`${def.name} 升到 ${entry.level} 级!`, hex(C.yellow(0)));
      sfx("starup");
    } else {
      this.flashMsg(`${def.name} 经验 ${entry.xp ?? 0}/${itemXpNeeded(entry.level)}`, hex(C.blue(0)));
      sfx("buy");
    }
    this.rebuildItemTexts();
  }

  /** 右键道具:按等级返还 10/20/30 金,回池 */
  private sellItemClick(i: number): void {
    const entry = this.run.passives[i];
    if (!entry) return;
    const def = PASSIVES.find((d) => d.id === entry.id);
    const price = itemSellPrice(entry.level ?? 1);
    this.run.passives.splice(i, 1);
    this.run.gold += price;
    sfx("sell");
    this.flashMsg(`卖出 ${def?.name ?? entry.id} +${price}金`, hex(C.yellow(0)));
    this.hoverItem = -1;
    this.rebuildItemTexts();
  }

  /** 道具格文本:名字 + 等级/经验豆(集合变化才重建) */
  private rebuildItemTexts(): void {
    for (const list of this.itemTexts) for (const t of list) t.destroy();
    const sig = this.run.passives.map((p) => `${p.id}:${p.level}:${p.xp ?? 0}`).join(",");
    this.itemSig = sig;
    this.itemTexts = this.run.passives.slice(0, ITEM_N).map((entry) => {
      const def = PASSIVES.find((d) => d.id === entry.id);
      const name = makeText(
        this,
        ITEM_X + this.run.passives.indexOf(entry) * (ITEM_W + 2) + ITEM_W / 2,
        ITEM_Y + 9,
        def?.name ?? entry.id,
        { color: hex(C.fg(0)) },
      )
        .setOrigin(0.5)
        .setDepth(10);
      return [name];
    });
  }

  /** 道具条绘制:格子/选中高亮/等级豆/经验豆/悬停提示 */
  private drawItems(): void {
    const g = this.panelG;
    const count = Math.min(this.run.passives.length, ITEM_N);
    for (let i = 0; i < ITEM_N; i++) {
      const x = ITEM_X + i * (ITEM_W + 2);
      const entry = this.run.passives[i];
      const hov = this.hoverItem === i && !!entry;
      g.fillStyle(hov ? 0x2e2e2e : 0x1e1e1e, 1);
      g.lineStyle(1, hov ? C.fg(0) : C.fgAlt(0), entry ? (hov ? 1 : 0.55) : 0.25);
      g.strokeRoundedRect(x, ITEM_Y, ITEM_W, ITEM_H, 4);
      if (!entry) continue;
      const def = PASSIVES.find((d) => d.id === entry.id);
      // 等级豆(黄);不可升级道具画一颗灰豆
      if (def?.levels) {
        for (let k = 0; k < entry.level; k++) {
          g.fillStyle(C.yellow(0), 1);
          g.fillRect(x + 8 + k * 8, ITEM_Y + 19, 5, 4);
        }
        // 经验豆(蓝):升档进度,上限 = 所需经验
        const need = itemXpNeeded(entry.level);
        if (entry.level < 3) {
          for (let k = 0; k < Math.min(need, entry.xp ?? 0); k++) {
            g.fillStyle(C.blue(0), 1);
            g.fillRect(x + ITEM_W - 6 - k * 5, ITEM_Y + 20, 3, 3);
          }
        }
      } else {
        g.fillStyle(C.fgAlt(0), 0.7);
        g.fillRect(x + ITEM_W / 2 - 2, ITEM_Y + 20, 5, 3);
      }
    }
    // 悬停提示(名字 + 描述 + 操作)
    if (!this.itemTip) {
      this.itemTip = makeText(this, 240, 160, "", { color: hex(C.blue(0)) })
        .setOrigin(0.5, 0)
        .setDepth(10);
    }
    if (this.hoverItem >= 0 && this.hoverItem < count) {
      const entry = this.run.passives[this.hoverItem];
      const def = PASSIVES.find((d) => d.id === entry.id);
      if (def) {
        const lvTag = def.levels ? ` Lv${entry.level}/3` : " 不可升级";
        this.itemTip.setText(`${def.name}${lvTag} · ${def.desc}`).setVisible(true);
      } else {
        this.itemTip.setVisible(false);
      }
    } else {
      this.itemTip.setVisible(false);
    }
  }

  private buyCard(i: number): void {
    const id = this.cards[i];
    if (!id) return;
    const def = CHARACTER_BY_ID[id];
    const cost = def.tier;
    const owned = this.run.party.find((m) => m.id === id);
    if (owned && owned.level === 3) {
      this.flashMsg("该武将已达最高星级");
      return;
    }
    if (!owned && this.run.party.length >= maxUnits(this.run)) {
      this.flashMsg(`队伍已满(上限 ${maxUnits(this.run)})`);
      return;
    }
    if (this.run.gold < cost) {
      this.flashMsg("金币不足");
      return;
    }
    this.run.gold -= cost;
    const result = applyBuy(this.run.party, id, maxUnits(this.run));
    this.cards[i] = null;
    this.syncLockedCards();
    if (result.leveledUp) {
      this.flashMsg(`${def.name} 升星!属性翻倍`, hex(C.yellow(0)));
      sfx("starup");
      this.rebuildPreview();
    } else {
      sfx("buy");
    }
    this.rebuildCardUi();
  }

  private clickBtn(i: number): void {
    sfx("ui");
    if (i === 0) {
      if (this.run.gold < REROLL_COST) {
        this.flashMsg("金币不足");
        return;
      }
      this.run.gold -= REROLL_COST;
      this.rollCards();
    } else if (i === 1) {
      // 锁定/解锁整排(免费,原版 LockButton);解锁即清空快照
      this.run.shopLocked = !this.run.shopLocked;
      this.syncLockedCards();
      this.flashMsg(
        this.run.shopLocked ? "已锁定:下轮商店保留当前卡片" : "已解锁:下轮商店重新刷新",
        hex(C.yellow(0)),
      );
    } else if (i === 2) {
      if (this.run.shopLevel >= 5) {
        this.flashMsg("商店已满级");
        return;
      }
      if (this.run.gold < XP_COST) {
        this.flashMsg("金币不足");
        return;
      }
      this.run.gold -= XP_COST;
      const before = this.run.shopLevel;
      addShopXp(this.run, 1);
      this.flashMsg(
        before === this.run.shopLevel
          ? `商店经验 ${this.run.shopXp}/${XP_TO_LEVEL[this.run.shopLevel]}`
          : `商店升到 Lv${this.run.shopLevel}!`,
        hex(C.blue(0)),
      );
    } else {
      if (this.run.party.length === 0) {
        this.flashMsg("至少需要 1 名武将才能出征");
        return;
      }
      this.syncLockedCards();
      webPlatform.saveRun(this.run);
      circleTransition(this, 240, 135, () => this.scene.start("arena"));
    }
  }

  private sellRow(i: number): void {
    const m = this.run.party[i];
    if (!m) return;
    const price = salePrice(m, CHARACTER_BY_ID[m.id].tier);
    this.run.party.splice(i, 1);
    this.run.gold += price;
    sfx("sell");
    this.flashMsg(`卖出 ${CHARACTER_BY_ID[m.id].name} +${price}金`, hex(C.yellow(0)));
    this.rebuildPreview();
    this.rebuildCardUi();
  }

  /** 重建背景预览队伍(购买/卖出/升星后) */
  private rebuildPreview(): void {
    for (const u of this.preview) u.destroy();
    this.preview = [];
    this.previewPath.clear();
    this.run.party.forEach((m, i) => {
      const u = new Unit(this, CHARACTER_BY_ID[m.id], 240 - i * 14, 210, m.level);
      u.isLeader = i === 0;
      u.depth = 1;
      this.preview.push(u);
    });
    this.previewPath.push({ x: 240, y: 210 });
  }

  private rebuildCardUi(): void {
    for (const list of this.cardTexts) {
      for (const t of list) t.destroy();
    }
    this.cardTexts = this.cards.map((id, i) => {
      const cx = COL_CX[i];
      const y = COL_Y;
      if (!id) {
        return [
          makeText(this, cx, y + COL_H / 2 - 6, "已 购 入", { color: hex(C.fgAlt(0)) })
            .setOrigin(0.5)
            .setDepth(7),
        ];
      }
      const def = CHARACTER_BY_ID[id];
      const texts: Phaser.GameObjects.Text[] = [];
      texts.push(
        makeText(this, cx - COL_W / 2 + 5, COL_Y - 5, `${def.tier}金`, { color: hex(C.yellow(0)) }).setDepth(
          7,
        ),
      );
      texts.push(
        makeText(this, cx, y + 30, def.name, { color: hex(def.color) })
          .setOrigin(0.5)
          .setScale(2)
          .setDepth(7),
      );
      const cls = def.classes.map((c) => CLASSES[c].name);
      const widths = cls.map((n) => n.length * FONT_SIZE + 10);
      const total = widths.reduce((a, b) => a + b, 0) + (cls.length - 1) * 5;
      let chipX = cx - total / 2;
      cls.forEach((n, k) => {
        texts.push(
          makeText(this, chipX + widths[k] / 2, y + 48, n, { color: hex(C.fg(0)) })
            .setOrigin(0.5)
            .setDepth(7),
        );
        chipX += widths[k] + 5;
      });
      if (def.lv3Desc) {
        const t = makeText(this, cx, y + 74, `3★解锁:${def.lv3Desc}`, { color: hex(C.blue(0)) })
          .setOrigin(0.5)
          .setDepth(7);
        wrapText(t, COL_W - 14);
        texts.push(t);
      }
      return texts;
    });
  }

  private drawCards(): void {
    const g = this.g;
    g.clear();
    // 顶部标题底板
    g.fillStyle(0x1a1a1a, 0.5);
    g.fillRect(0, 0, 320, 30);
    COL_CX.forEach((cx, i) => {
      const id = this.cards[i];
      const hov = this.hoverCard === i && !!id;
      const lockOn = !!this.run.shopLocked;
      g.fillStyle(hov ? 0x232323 : 0x1c1c1c, 1);
      g.lineStyle(1, lockOn ? C.yellow(0) : hov ? C.fg(0) : C.fgAlt(0), lockOn ? 0.8 : hov ? 0.9 : 0.4);
      g.strokeRoundedRect(cx - COL_W / 2, COL_Y - 8, COL_W, COL_H, 5);
      if (!id) return;
      const def = CHARACTER_BY_ID[id];
      // 头像:武将小脸
      drawPortrait(g, def, cx, COL_Y + 10, 18);
      const cls = def.classes.map((c) => CLASSES[c].name);
      const widths = cls.map((n) => n.length * FONT_SIZE + 10);
      const total = widths.reduce((a, b) => a + b, 0) + (cls.length - 1) * 5;
      let chipX = cx - total / 2;
      cls.forEach((n, k) => {
        g.fillStyle(0x2a2a2a, 1);
        g.fillRect(chipX, COL_Y + 42, widths[k], 13);
        g.lineStyle(1, C.fgAlt(0), 0.4);
        g.strokeRect(chipX, COL_Y + 42, widths[k], 13);
        chipX += widths[k] + 5;
      });
      const owned = this.run.party.find((m) => m.id === id);
      if (owned) {
        let dx = cx - 14;
        const dy = COL_Y + 58;
        for (let k = 0; k < owned.level; k++) {
          g.fillStyle(def.color, 1);
          g.fillRect(dx, dy, 6, 6);
          dx += 8;
        }
      }
    });
  }

  private drawButtons(): void {
    const g = this.g;
    const locked = !!this.run.shopLocked;
    const labels = [
      `重掷 [${REROLL_COST}金]`,
      locked ? "解锁 [L]" : "锁定 [L]",
      `升级商店[${XP_COST}金]`,
      "出征 [Enter]",
    ];
    [0, 1, 2, 3].forEach((i) => {
      const y = BTN_Y + BTN_GAP * i;
      const hov = this.hoverBtn === i;
      const isGo = i === 3;
      const isLockOn = i === 1 && locked;
      g.fillStyle(hov ? 0x303030 : isLockOn ? 0x3a3210 : 0x222222, 1);
      g.lineStyle(
        1,
        isGo ? C.yellow(0) : isLockOn ? C.yellow(0) : C.fgAlt(0),
        isGo || isLockOn ? 1 : hov ? 1 : 0.55,
      );
      g.strokeRoundedRect(BTN_X, y, BTN_W, 24, 4);
    });
    this.drawTop();
    [0, 1, 2, 3].forEach((i) => {
      const color = i === 3 || (i === 1 && locked) ? hex(C.yellow(0)) : hex(C.fg(0));
      this.btnLabel(i, labels[i], color);
    });
  }

  private btnLabel(i: number, text: string, color: string): void {
    if (!this.btnCache[i] || !this.btnCache[i].active) {
      this.btnCache[i] = makeText(this, 0, 0, text, { color }).setOrigin(0.5).setDepth(7).setScale(2);
    }
    this.btnCache[i]
      .setPosition(BTN_X + BTN_W / 2, BTN_Y + BTN_GAP * i + 12)
      .setText(text)
      .setColor(color);
  }

  /** 落格:把拖拽的武将移到指针所在格 */
  private finishPartyDrag(): void {
    const from = this.dragIndex;
    this.dragIndex = -1;
    const to = this.hoverRow;
    if (from < 0 || from >= this.run.party.length || to < 0 || from === to) return;
    const [m] = this.run.party.splice(from, 1);
    this.run.party.splice(Math.min(to, this.run.party.length), 0, m);
    sfx("ui");
    this.rebuildPreview();
    this.rebuildCardUi();
  }

  private drawPanel(): void {
    const g = this.panelG;
    g.clear();
    const party = this.run.party;
    const rows = Math.max(1, Math.ceil(party.length / 4));
    g.fillStyle(0x1a1a1a, 0.72);
    g.fillRoundedRect(PARTY_X - 4, PARTY_Y - 8, 4 * CELL_W + 4, rows * CELL_H + 14, 5);
    g.lineStyle(1, C.fgAlt(0), 0.35);
    g.strokeRoundedRect(PARTY_X - 4, PARTY_Y - 8, 4 * CELL_W + 4, rows * CELL_H + 14, 5);
    g.fillStyle(C.fgAlt(0), 0.85);
    g.fillRect(PARTY_X + 2, PARTY_Y - 3, 30, 1);
    // 锦囊(已选被动)一览
    if (this.run.passives.length > 0) {
      if (!this.passiveText || !this.passiveText.active) {
        this.passiveText = makeText(this, PARTY_X + 2, 0, "", { color: hex(C.blue(0)) }).setDepth(10);
      }
      this.passiveText.setPosition(PARTY_X + 2, PARTY_Y + rows * CELL_H + 6).setText(
        `锦囊:${this.run.passives
          .map((p) => {
            const def = PASSIVES.find((d) => d.id === p.id);
            const name = def?.name ?? p.id;
            return def?.levels ? `${name}${p.level}` : name;
          })
          .join("·")}`,
      );
    } else if (this.passiveText) {
      this.passiveText.setText("");
    }
    const sig = party.map((m) => `${m.id}:${m.level}`).join(",");
    if (sig !== this.rowSig) {
      for (const t of this.rowTexts) t.destroy();
      this.rowTexts = party.map(() => makeText(this, 0, 0, "", { color: hex(C.fg(0)) }).setDepth(10));
      this.rowSig = sig;
    }
    for (let i = 0; i < party.length; i++) {
      const m = party[i];
      const def = CHARACTER_BY_ID[m.id];
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = PARTY_X + col * CELL_W;
      const y = PARTY_Y + row * CELL_H;
      if (this.hoverRow === i) {
        g.fillStyle(C.black(2), 0.85);
        g.fillRect(x, y, CELL_W - 4, CELL_H - 3);
      }
      drawPortrait(g, def, x + 8, y + 9, 11, i === 0);
      const rt = this.rowTexts[i];
      if (!rt || !rt.active) {
        this.rowTexts[i] = makeText(this, x + 15, y + 2, "", { color: hex(C.fg(0)) })
          .setOrigin(0, 0)
          .setDepth(10);
      }
      this.rowTexts[i]
        .setPosition(x + 15, y + 2)
        .setText(def.name) // 星级就是等级,用右侧星豆表达,不重复写 ·3
        .setColor(i === 0 ? hex(C.yellow(0)) : hex(C.fg(0)));
      // 星级豆排在名字右侧(名字 12px 高,格子放不下第二行)
      const pipX = x + 15 + this.rowTexts[i].width + 4;
      if (!this.sellText || !this.sellText.active) {
        this.sellText = makeText(this, 0, 0, "", { color: hex(C.yellow(0)) }).setDepth(10);
      }
      if (this.hoverRow === i) {
        this.sellText
          .setPosition(x + 15, y + 2)
          .setText(`右键卖出 +${salePrice(m, def.tier)}金`)
          .setVisible(true);
      } else {
        for (let k = 0; k < m.level; k++) {
          g.fillStyle(C.yellow(0), 1);
          g.fillRect(pipX + k * 6, y + 8, 4, 3);
        }
      }
    }
    if (this.hoverRow < 0) this.sellText.setVisible(false);
    // 拖拽中:源格变暗 + 幽灵跟随指针
    if (this.dragIndex >= 0 && this.dragIndex < party.length) {
      const col = this.dragIndex % 4;
      const row = Math.floor(this.dragIndex / 4);
      g.fillStyle(C.black(2), 0.6);
      g.fillRect(PARTY_X + col * CELL_W, PARTY_Y + row * CELL_H, CELL_W - 4, CELL_H - 3);
      const def = CHARACTER_BY_ID[party[this.dragIndex].id];
      drawPortrait(g, def, this.dragX, this.dragY, 14);
    }
    // 道具条(与 panel 同层,清屏后绘制)
    const itemSig = this.run.passives.map((p) => `${p.id}:${p.level}:${p.xp ?? 0}`).join(",");
    if (itemSig !== this.itemSig) this.rebuildItemTexts();
    this.drawItems();
  }

  private drawTop(): void {
    if (!this.topTitle || !this.topTitle.active) {
      this.topTitle = makeText(this, 8, 5, "", { color: hex(C.fg(0)) })
        .setDepth(10)
        .setScale(2);
    }
    if (!this.topRight || !this.topRight.active) {
      this.topRight = makeText(this, 474, 5, "", { color: hex(C.fg(0)) })
        .setOrigin(1, 0)
        .setDepth(10)
        .setScale(2);
    }
    this.topTitle.setText(`商店 - 金币 ${this.run.gold}`);
    this.topRight.setText(
      `第 ${this.run.level} 关/${LEVELS_PER_LOOP}` +
        (this.run.ngPlus > 0 ? ` NG+${this.run.ngPlus}` : "") +
        `  商店 Lv${this.run.shopLevel}`,
    );
  }

  private flashMsg(text: string, color = hex(C.red(0))): void {
    this.msgT.setText(text).setColor(color).setAlpha(1).setScale(2);
    this.tweens.killTweensOf(this.msgT);
    this.tweens.add({ targets: this.msgT, alpha: 0, delay: 900, duration: 400 });
  }
}
