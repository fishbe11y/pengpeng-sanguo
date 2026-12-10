import Phaser from "phaser";
import { CHARACTER_BY_ID, ROSTER } from "../content/sanguo/characters";
import { CLASSES } from "../content/sanguo/classes";
import { PASSIVE_ICON } from "../content/sanguo/icons";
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
import { VIEW } from "../core/view";
import { Unit } from "../game/Unit";
import { sfx, toggleMuted } from "../game/audio";
import { drawBoardBackground } from "../game/background";
import { drawBrushButton } from "../game/brush";
import { GamepadNav } from "../game/gamepad";
import { FONT_SIZE, makeText, wrapText } from "../game/text";
import { HeroToken } from "../game/token";
import { circleReveal, circleTransition } from "../game/transition";
import { UI, drawPanel } from "../game/ui";
import { platform } from "../platform";

// 布局(自走棋式):三列卡片置顶,卡下各挂独立锁定按钮;
// 重掷/升级/锦囊(蓝)/出征(黄)四键横排;英雄栏 8 上限单行展开,头像带全表情
const COL_CX = [150, 320, 490];
const COL_W = UI.card.w;
const COL_Y = 75;
const COL_H = UI.card.h;
/** 卡框顶:绘制与热区共用,禁止各写一份(热区=画面) */
const CARD_TOP = COL_Y - 8;
const LOCK_Y = 195;
const LOCK_W = 64;
const LOCK_H = 16;
const BTN_Y = 225;
const BTN_H = UI.button.h;
const BTN_W = UI.button.w;
/** 四键横排中心:重掷 / 升级 / 锦囊(蓝,被动背包) / 出征(黄,离场) */
const BTN_CX = [95, 245, 395, 545];
const HERO_X = 6;
const HERO_Y = 265;
const HERO_COLS = 4;
const HERO_W = 130;
const HERO_H = 30;
/** 英雄行步距:行布局/悬停行判定/面板高共用(曾与 HERO_H+HERO_GAP 两份手写错位 2px) */
const HERO_STRIDE = HERO_H + 2;
const HERO_GAP = 4;
const WIN_X = 90;
const WIN_Y = 86;
const WIN_W = 460;
const WIN_H = 170;
const WIN_COLS = 2;
const WIN_CELL_W = 220;
const WIN_CELL_H = 28;
const ITEM_N = 8;

/** 商店场景(对应原作 buy_screen.lua):大字卡片 + 队伍在背景游走 */
export class ShopScene extends Phaser.Scene {
  private run!: RunState;
  private cards: (CharacterId | null)[] = [null, null, null];
  private readonly rng = new Rng();
  private g!: Phaser.GameObjects.Graphics;
  private panelG!: Phaser.GameObjects.Graphics;
  /** 锦囊窗口专用画布(高 depth 模态,含全屏压暗) */
  private winG!: Phaser.GameObjects.Graphics;
  /** 窗口打开时的全屏输入拦截层 */
  private winBlocker!: Phaser.GameObjects.Zone;
  private hoverCard = -1;
  /** 手柄边沿导航(商店卡选择与四键动作) */
  private gp = new GamepadNav();
  private hoverBtn = -1;
  private hoverRow = -1;
  private hoverItem = -1;
  private cardTexts: Phaser.GameObjects.Text[][] = [];
  private itemTexts: Phaser.GameObjects.Text[][] = [];
  private itemImgs: Phaser.GameObjects.Image[] = [];
  private itemSig = "";
  private itemTip?: Phaser.GameObjects.Text;
  private winTitle?: Phaser.GameObjects.Text;
  private winClose?: Phaser.GameObjects.Text;
  private winHint?: Phaser.GameObjects.Text;
  /** 锦囊窗口开关(hoverItem 此时表示窗口内的行) */
  private itemWin = false;
  private hoverLock = -1;
  private rowTexts: Phaser.GameObjects.Text[] = [];
  /** 英雄栏行的棋子(与 rowTexts 同 sig 缓存) */
  private rowTokens: (HeroToken | null)[] = [];
  /** 拖拽幽灵(跟随指针,复用同一实例) */
  private dragToken: HeroToken | null = null;
  /** 三张卡片的棋子(与 cardTexts 同批重建) */
  private cardTokens: (HeroToken | null)[] = [null, null, null];
  private sellText!: Phaser.GameObjects.Text;
  /** 底部操作提示(接手柄时切换为手柄键位,单行不叠放) */
  private hintT?: Phaser.GameObjects.Text;
  private rowSig = "";
  private msgT!: Phaser.GameObjects.Text;
  private topTitle!: Phaser.GameObjects.Text;
  private topRight!: Phaser.GameObjects.Text;
  private btnCache: Phaser.GameObjects.Text[] = [];
  private lockCache: Phaser.GameObjects.Text[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  // 拖拽排序:左键按住小队格子拖到目标格(轮换顺序 = 站位顺序)
  private dragIndex = -1;
  private dragX = 0;
  private dragY = 0;

  // 背景游走的队伍预览(对齐原作商店里蛇到处爬的点睛细节)
  private preview: Unit[] = [];
  private previewPath = new PathHistory();
  private previewTarget = { x: 320, y: 245 };
  private previewTimer = 0;

  constructor() {
    super("shop");
  }

  create(): void {
    this.run = session.run ?? freshRun();
    session.run = this.run;
    platform.setRichPresence(`整备 · 第 ${this.run.level} 关`);
    this.cards = [null, null, null];
    this.hoverCard = -1;
    this.hoverBtn = -1;
    this.hoverRow = -1;
    this.hoverItem = -1;
    // 场景关闭时旧对象已被销毁,引用必须一并丢弃,否则重进商店会访问已销毁对象
    this.cardTexts = [];
    this.btnCache = [];
    this.lockCache = [];
    this.rowTexts = [];
    this.rowTokens = [];
    this.cardTokens = [null, null, null];
    this.dragToken = null;
    this.rowSig = "";
    this.itemTexts = [];
    this.itemSig = "";
    this.itemTip = undefined;
    this.setItemWin(false);
    this.hoverLock = -1;
    this.preview = [];
    this.input.mouse?.disableContextMenu();

    drawBoardBackground(this);
    this.g = this.add.graphics().setDepth(5);
    this.panelG = this.add.graphics().setDepth(6);
    this.winG = this.add.graphics().setDepth(30);
    // 锦囊窗口打开时的全屏输入拦截层(挡住下层卡片/按钮热区,防点击穿透)
    this.winBlocker = this.add.zone(320, 180, 640, 360).setInteractive();
    this.winBlocker.setDepth(29);
    const wb = this.winBlocker.input;
    if (wb) wb.enabled = false;

    // 背景预览队伍:按当前 party 生成,leader 戴皇冠,在 UI 后面游走
    this.rebuildPreview();

    // 卡片热区(与 drawCards 的卡框同一几何:CARD_TOP)
    COL_CX.forEach((cx, i) => {
      const zone = this.add
        .zone(cx, CARD_TOP + COL_H / 2, COL_W, COL_H)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverCard = i));
      zone.on("pointerout", () => (this.hoverCard = -1));
      zone.on("pointerdown", () => this.buyCard(i));
    });
    // 卡下锁定按钮热区(每卡独立)
    COL_CX.forEach((cx, i) => {
      const zone = this.add
        .zone(cx, LOCK_Y + LOCK_H / 2, LOCK_W, LOCK_H)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverLock = i));
      zone.on("pointerout", () => {
        if (this.hoverLock === i) this.hoverLock = -1;
      });
      zone.on("pointerdown", () => this.toggleLock(i));
    });
    // 按钮行热区:重掷 / 升级 / 锦囊 / 出征
    BTN_CX.forEach((cx, i) => {
      const zone = this.add.zone(cx, BTN_Y + BTN_H / 2, BTN_W, BTN_H).setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverBtn = i));
      zone.on("pointerout", () => (this.hoverBtn = -1));
      zone.on("pointerdown", () => this.clickBtn(i));
    });

    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys("ONE,TWO,THREE,R,L,E,C,ENTER,M") as Record<string, Phaser.Input.Keyboard.Key>;
    }
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      // 锦囊窗口打开时:点窗口外关闭,点行内升级/右键卖出
      if (this.itemWin) {
        if (this.hoverItem >= 0) {
          if (p.rightButtonDown()) this.sellItemClick(this.hoverItem);
          else this.buyItemClick(this.hoverItem);
        } else if (this.winCloseHit(p) || (!p.rightButtonDown() && this.outsideWin(p))) {
          this.setItemWin(false);
        }
        return;
      }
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
    this.topRight = makeText(this, 634, 5, "", { color: hex(C.fg(0)) })
      .setOrigin(1, 0)
      .setDepth(10)
      .setScale(2);
    this.sellText = makeText(this, 0, 0, "", { color: hex(C.yellow(0)) }).setDepth(10);
    this.msgT = makeText(this, 320, 14, "", { color: hex(C.red(0)) })
      .setOrigin(0.5)
      .setDepth(10)
      .setScale(2);
    // 底部操作提示:单行贴 hero 栏下方,距底边 9px;接手柄时整体换成手柄键位
    this.hintT = makeText(
      this,
      320,
      345,
      "左键买卡 · 卡下按钮/L 锁定(重掷保留) · R 重掷 · E 升级 · C 锦囊 · 右键卖 · 拖拽排序 · Enter 出征",
      {
        color: hex(C.fgAlt(0)),
      },
    )
      .setOrigin(0.5, 0.5)
      .setDepth(10)
      .setAlpha(0.55);

    // 锁定恢复(自走棋语义):锁定槽保留原卡跨轮次,未锁槽重抽
    if (this.run.lockedCards?.some((c) => c)) {
      this.cards = [0, 1, 2].map((i) => this.run.lockedCards?.[i] ?? null);
      this.rollCards();
    } else {
      this.run.lockedCards = [];
      this.cards = [null, null, null];
      this.rollCards();
    }
    this.drawTop();
    circleReveal(this, 320, 180);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    // 英雄栏(2×4)悬停检测;锦囊窗口打开时检测窗口行
    const p = this.input.activePointer;
    this.hoverRow = -1;
    if (!this.itemWin) {
      const inGrid =
        p.x >= HERO_X &&
        p.x < HERO_X + HERO_COLS * (HERO_W + HERO_GAP) &&
        p.y >= HERO_Y &&
        p.y < HERO_Y + 2 * HERO_STRIDE;
      if (inGrid) {
        const col = Math.min(HERO_COLS - 1, Math.floor((p.x - HERO_X) / (HERO_W + HERO_GAP)));
        const row = p.y >= HERO_Y + HERO_STRIDE ? 1 : 0;
        const i = row * HERO_COLS + col;
        if (i >= 0 && i < this.run.party.length) this.hoverRow = i;
      }
    } else {
      this.hoverItem = -1;
      for (let i = 0; i < Math.min(ITEM_N, this.run.passives.length); i++) {
        const { x, y } = this.itemCellPos(i);
        if (p.x >= x - 2 && p.x <= x + WIN_CELL_W && p.y >= y - 2 && p.y <= y + WIN_CELL_H) {
          this.hoverItem = i;
          break;
        }
      }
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
      if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.clickBtn(1);
      if (Phaser.Input.Keyboard.JustDown(this.keys.C)) this.setItemWin(!this.itemWin);
      if (Phaser.Input.Keyboard.JustDown(this.keys.L) && this.hoverCard >= 0) this.toggleLock(this.hoverCard);
      if (Phaser.Input.Keyboard.JustDown(this.keys.ENTER)) this.clickBtn(3);
      if (Phaser.Input.Keyboard.JustDown(this.keys.M)) {
        const m = toggleMuted();
        this.flashMsg(m ? "已静音" : "取消静音", hex(m ? C.red(0) : C.fgAlt(0)));
      }
    }
    // 手柄:十字键/左摇杆选卡,A 买 · X 重掷 · Y 锁定 · B 升级 · Select 锦囊 · Start 出征
    const pad = this.input.gamepad?.getPad(0) ?? null;
    const h = this.gp.horizontal(pad);
    if (h !== 0) {
      this.hoverCard = this.hoverCard < 0 ? (h > 0 ? 0 : 2) : Math.min(2, Math.max(0, this.hoverCard + h));
    }
    if (this.gp.pressed(pad, 0) && this.hoverCard >= 0) this.buyCard(this.hoverCard);
    if (this.gp.pressed(pad, 2)) this.clickBtn(0);
    if (this.gp.pressed(pad, 1)) this.clickBtn(1);
    if (this.gp.pressed(pad, 3) && this.hoverCard >= 0) this.toggleLock(this.hoverCard);
    if (this.gp.pressed(pad, 8)) this.setItemWin(!this.itemWin);
    if (this.gp.pressed(pad, 9)) this.clickBtn(3);
    if (this.hintT) {
      this.hintT.setText(
        pad
          ? "手柄:A 买 · X 重掷 · Y 锁定 · B 升级 · Select 锦囊 · Start 出征"
          : "左键买卡 · 卡下按钮/L 锁定(重掷保留) · R 重掷 · E 升级 · C 锦囊 · 右键卖 · 拖拽排序 · Enter 出征",
      );
    }
    this.updatePreview(dt);
    this.drawCards();
    this.drawButtons();
    this.drawPanel();
    if (this.itemWin) this.drawItemWindow();
    else {
      this.winG.clear();
      // 关窗时收起窗口文本与提示
      for (const list of this.itemTexts) for (const t of list) t.setVisible(false);
      for (const img of this.itemImgs) img.setVisible(false);
      if (this.winTitle) this.winTitle.setVisible(false);
      if (this.winHint) this.winHint.setVisible(false);
      if (this.winClose) this.winClose.setVisible(false);
      if (this.itemTip) this.itemTip.setVisible(false);
    }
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
        x: 60 + Math.random() * 520,
        y: 40 + Math.random() * 280,
      };
      this.previewTimer = 2 + Math.random() * 3;
    } else {
      leader.x += (dx / d) * 42 * dt;
      leader.y += (dy / d) * 42 * dt;
    }
    this.previewPath.push({ x: leader.x, y: leader.y });
    for (let i = 1; i < this.preview.length; i++) {
      const u = this.preview[i];
      const target = this.previewPath.sample(i * 26);
      const f = Math.min(1, dt * 10);
      u.x += (target.x - u.x) * f;
      u.y += (target.y - u.y) * f;
    }
    for (const u of this.preview) u.draw();
  }

  private rollCards(): void {
    const odds = SHOP_ODDS[this.run.shopLevel - 1];
    // 自走棋语义:锁定槽保留原卡(跨轮次),未锁槽重抽
    this.cards = this.cards.map((c, i) => this.run.lockedCards[i] ?? drawCardId(ROSTER, odds, this.rng));
    this.rebuildCardUi();
  }

  /** 锁定槽 = lockedCards[i] 非空;快照随时同步进存档 */
  private syncLockedCards(): void {
    this.run.lockedCards = this.cards.map((c, i) => (this.run.lockedCards[i] ? c : null));
  }

  /** 切换某张卡的锁定(卡下按钮 / L 键锁悬停卡) */
  private toggleLock(i: number): void {
    if (this.itemWin) return; // 窗口打开时不响应锁定
    sfx("ui");
    if (this.run.lockedCards[i]) {
      this.run.lockedCards[i] = null;
      this.flashMsg("已解锁该卡位");
    } else if (this.cards[i]) {
      this.run.lockedCards[i] = this.cards[i];
      this.flashMsg("已锁定:重掷与下轮商店都保留", hex(C.yellow(0)));
    }
    this.syncLockedCards();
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

  /** 锦囊窗口格文本:名字 + 等级(集合变化才重建);满级灰显;行首带锦囊图标 */
  private rebuildItemTexts(): void {
    for (const list of this.itemTexts) for (const t of list) t.destroy();
    for (const img of this.itemImgs) img.destroy();
    const sig = this.run.passives.map((p) => `${p.id}:${p.level}:${p.xp ?? 0}`).join(",");
    this.itemSig = sig;
    this.itemImgs = [];
    this.itemTexts = this.run.passives.slice(0, ITEM_N).map((entry, i) => {
      const def = PASSIVES.find((d) => d.id === entry.id);
      const name = def?.name ?? entry.id;
      const tag = def?.levels ? ` Lv${entry.level}` : "";
      const color = def?.levels ? hex(C.fg(0)) : hex(C.fgAlt(0));
      const cell = this.itemCellPos(i);
      const x = cell.x + 6;
      const y = cell.y + 6;
      const iconKey = PASSIVE_ICON[entry.id];
      if (iconKey) {
        this.itemImgs.push(
          this.add
            .image(x + 8, y + 8, iconKey)
            .setDisplaySize(16, 16)
            .setDepth(31)
            .setVisible(this.itemWin),
        );
      }
      const tx = iconKey ? x + 20 : x;
      const t = makeText(this, tx, y + 4, name + tag, { color })
        .setOrigin(0, 0)
        .setDepth(31)
        .setVisible(this.itemWin);
      return [t];
    });
  }

  private buyCard(i: number): void {
    if (this.itemWin) return; // 窗口打开时不响应买卡(防穿透兜底)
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
    this.run.lockedCards[i] = null; // 买走即解锁该卡位(自走棋规则)
    if (result.leveledUp) {
      this.flashMsg(`${def.name} 升星!属性翻倍`, hex(C.yellow(0)));
      sfx("starup");
      this.rebuildPreview();
    } else {
      sfx("buy");
    }
    this.rebuildCardUi();
  }

  /** 锦囊窗口统一开关:同步输入拦截层 */
  private setItemWin(v: boolean): void {
    this.itemWin = v;
    const bi = this.winBlocker?.input; // create 前段尚未创建 blocker
    if (bi) bi.enabled = v;
    if (!v) this.hoverItem = -1;
  }

  private clickBtn(i: number): void {
    sfx("ui");
    if (this.itemWin && i !== 2) return; // 窗口开着时不响应其他按钮/快捷键
    if (i === 0) {
      if (this.run.gold < REROLL_COST) {
        this.flashMsg("金币不足");
        return;
      }
      this.run.gold -= REROLL_COST;
      this.rollCards();
    } else if (i === 1) {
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
    } else if (i === 2) {
      this.setItemWin(!this.itemWin);
    } else {
      if (this.run.party.length === 0) {
        this.flashMsg("至少需要 1 名武将才能出征");
        return;
      }
      this.syncLockedCards();
      platform.saveRun(this.run);
      circleTransition(this, 320, 180, () => this.scene.start("arena"));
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
      const u = new Unit(this, CHARACTER_BY_ID[m.id], 320 - i * 26, 255, m.level);
      u.isLeader = i === 0;
      u.depth = 1;
      this.preview.push(u);
    });
    this.previewPath.push({ x: 320, y: 255 });
  }

  private rebuildCardUi(): void {
    for (const list of this.cardTexts) {
      for (const t of list) t.destroy();
    }
    for (const t of this.cardTokens) t?.destroy();
    this.cardTokens = [null, null, null];
    this.cardTexts = this.cards.map((id, i) => {
      const cx = COL_CX[i];
      const y = COL_Y;
      if (!id) {
        this.cardTokens[i] = null;
        return [
          makeText(this, cx, y + COL_H / 2 - 8, "已 购 入", { color: hex(C.fgAlt(0)) })
            .setOrigin(0.5)
            .setDepth(7),
        ];
      }
      const def = CHARACTER_BY_ID[id];
      this.cardTokens[i] = new HeroToken(this, def, cx, y + 8, { d: 24, charSize: 12, depth: 6.5 });
      const texts: Phaser.GameObjects.Text[] = [];
      texts.push(
        makeText(this, cx - COL_W / 2 + 5, COL_Y - 5, `${def.tier}金`, { color: hex(C.yellow(0)) }).setDepth(
          7,
        ),
      );
      texts.push(
        makeText(this, cx, y + 36, def.name, { color: hex(def.color) })
          .setOrigin(0.5)
          .setScale(2)
          .setDepth(7),
      );
      const cls = def.classes.map((c) => CLASSES[c].name);
      // 纯文字标签:8px 图标不可辨认,去掉后文字整框居中,无对齐问题
      const widths = cls.map((n) => n.length * FONT_SIZE + 14);
      const total = widths.reduce((a, b) => a + b, 0) + (cls.length - 1) * 5;
      let chipX = cx - total / 2;
      cls.forEach((n, k) => {
        texts.push(
          makeText(this, chipX + widths[k] / 2, COL_Y + 59, n, { color: hex(C.fg(0)) })
            .setOrigin(0.5)
            .setDepth(7),
        );
        chipX += widths[k] + 5;
      });
      if (def.lv3Desc) {
        const t = makeText(this, cx, y + 94, `3★解锁:${def.lv3Desc}`, { color: hex(C.blue(0)) })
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
    // 顶部标题底板(L1 铺层 + 细暗金底边)
    g.fillStyle(UI.color.panelBg, 0.76);
    g.fillRect(0, 0, VIEW.W, 30);
    g.fillStyle(UI.color.border, 0.22);
    g.fillRect(0, 29, VIEW.W, 1);
    COL_CX.forEach((cx, i) => {
      const id = this.cards[i];
      const hov = this.hoverCard === i && !!id;
      const lockOn = !!this.run.lockedCards[i];
      // 补齐实底填充(L2+ 牌面层,遮断下层棋盘线与河界带,并较 L1 面板浮起一档明度)
      g.fillStyle(hov ? UI.color.cardBgHover : UI.color.cardBg, 1);
      g.fillRoundedRect(cx - COL_W / 2, CARD_TOP, COL_W, COL_H, UI.card.radius);
      g.lineStyle(
        1,
        lockOn ? C.yellow(0) : hov ? C.gold(3) : UI.color.border,
        lockOn ? 0.85 : hov ? 0.95 : 0.5,
      );
      g.strokeRoundedRect(cx - COL_W / 2, CARD_TOP, COL_W, COL_H, UI.card.radius);
      // 双线框:静态牌面维持刻版双线语汇,与下方飞白笔触行动按钮形成"静牌/动钮"对照
      g.lineStyle(1, lockOn ? C.yellow(0) : UI.color.border, UI.panel.insetAlpha);
      g.strokeRect(cx - COL_W / 2 + 2, CARD_TOP + 2, COL_W - 4, COL_H - 4);
      if (!id) return;
      const def = CHARACTER_BY_ID[id];
      // 圆内字棋子由 cardTokens 子对象渲染(HeroToken),此处只画卡片框与职业标签
      const cls = def.classes.map((c) => CLASSES[c].name);
      const widths = cls.map((n) => n.length * FONT_SIZE + 14);
      const total = widths.reduce((a, b) => a + b, 0) + (cls.length - 1) * 5;
      let chipX = cx - total / 2;
      cls.forEach((n, k) => {
        g.fillStyle(UI.color.chipBg, 1);
        g.fillRect(chipX, COL_Y + 53, widths[k], UI.chip.boxH);
        g.lineStyle(1, UI.color.border, 0.45);
        g.strokeRect(chipX, COL_Y + 53, widths[k], UI.chip.boxH);
        chipX += widths[k] + 5;
      });
      const owned = this.run.party.find((m) => m.id === id);
      if (owned) {
        let dx = cx - 14;
        const dy = COL_Y + 71;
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
    // 按钮行:重掷 / 升级(商店动作,米白) · 锦囊(被动背包,蓝) · 出征(离场,朱红)
    const labels = [
      `重掷 ${REROLL_COST}金`,
      `升级 ${XP_COST}金`,
      `锦囊 ${this.run.passives.length}`,
      "出征 ▶",
    ];
    const colors = [hex(C.fg(0)), hex(C.fg(0)), hex(C.blue(0)), hex(C.cinnabar(2))];
    BTN_CX.forEach((cx, i) => {
      const hov = this.hoverBtn === i;
      const border = i === 2 ? C.blue(0) : i === 3 ? C.cinnabar(0) : UI.color.border;
      drawBrushButton(g, cx - BTN_W / 2, BTN_Y, BTN_W, BTN_H, {
        fill: hov ? UI.color.btnBgHover : UI.color.btnBg,
        border,
        borderAlpha: hov ? 1 : i === 3 ? 0.95 : 0.72,
        primary: i === 3,
        active: hov,
        seed: i,
      });
    });
    this.drawTop();
    BTN_CX.forEach((cx, i) => {
      this.btnLabel(i, labels[i], colors[i], cx, BTN_Y + BTN_H / 2);
    });
    // 每张卡下的锁定按钮
    COL_CX.forEach((cx, i) => {
      const locked = !!this.run.lockedCards[i];
      const hov = this.hoverLock === i;
      drawBrushButton(g, cx - LOCK_W / 2, LOCK_Y, LOCK_W, LOCK_H, {
        fill: locked ? 0x382e14 : hov ? UI.color.btnBgHover : UI.color.btnBg,
        border: locked ? C.yellow(0) : UI.color.border,
        borderAlpha: locked || hov ? 0.95 : 0.62,
        compact: true,
        active: locked || hov,
        seed: 10 + i,
      });
      this.lockLabel(i, locked ? "已锁" : "锁定", locked ? hex(C.yellow(0)) : hex(C.fgAlt(0)), cx);
    });
  }

  private btnLabel(i: number, text: string, color: string, cx: number, cy: number): void {
    if (!this.btnCache[i] || !this.btnCache[i].active) {
      this.btnCache[i] = makeText(this, 0, 0, text, { color }).setOrigin(0.5).setDepth(7).setScale(2);
    }
    this.btnCache[i].setPosition(cx, cy).setText(text).setColor(color);
  }

  private lockLabel(i: number, text: string, color: string, cx: number): void {
    if (!this.lockCache[i] || !this.lockCache[i].active) {
      this.lockCache[i] = makeText(this, 0, 0, text, { color }).setOrigin(0.5).setDepth(7);
    }
    this.lockCache[i]
      .setPosition(cx, LOCK_Y + LOCK_H / 2)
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
    // 英雄栏面板底(2×4 全宽):高 = 行距 + 行高 + 上下 padding(6/2)
    drawPanel(g, HERO_X - 4, HERO_Y - 6, HERO_COLS * (HERO_W + HERO_GAP) + 2, HERO_STRIDE + HERO_H + 8);
    g.fillStyle(C.fgAlt(0), 0.85);
    g.fillRect(HERO_X + 2, HERO_Y - 1, 30, 1);
    const sig = party.map((m) => `${m.id}:${m.level}`).join(",");
    if (sig !== this.rowSig) {
      for (const t of this.rowTexts) t.destroy();
      for (const t of this.rowTokens) t?.destroy();
      this.rowTexts = party.map(() => makeText(this, 0, 0, "", { color: hex(C.fg(0)) }).setDepth(10));
      this.rowTokens = party.map(
        (m) =>
          new HeroToken(this, CHARACTER_BY_ID[m.id], 0, 0, {
            d: 18,
            charSize: 10,
            depth: 10.1,
          }),
      );
      this.rowSig = sig;
    }
    for (let i = 0; i < party.length; i++) {
      const m = party[i];
      const def = CHARACTER_BY_ID[m.id];
      const col = i % HERO_COLS;
      const row = Math.floor(i / HERO_COLS);
      const x = HERO_X + col * (HERO_W + HERO_GAP);
      const y = HERO_Y + row * HERO_STRIDE;
      if (this.hoverRow === i) {
        g.fillStyle(C.black(2), 0.85);
        g.fillRect(x, y, HERO_W, HERO_H);
      }
      this.rowTokens[i]?.position(x + 14, y + 17).setLeader(i === 0);
      const rt = this.rowTexts[i];
      if (!rt || !rt.active) {
        this.rowTexts[i] = makeText(this, x + 40, y + 6, "", { color: hex(C.fg(0)) })
          .setOrigin(0, 0)
          .setDepth(10);
      }
      // 名字占第一行(y+6 起),星级豆/卖出价在第二行,两层不重叠
      this.rowTexts[i]
        .setPosition(x + 40, y + 6)
        .setText(def.name)
        .setColor(i === 0 ? hex(C.yellow(0)) : hex(C.fg(0)));
      if (!this.sellText || !this.sellText.active) {
        this.sellText = makeText(this, 0, 0, "", { color: hex(C.yellow(0)) }).setDepth(10);
      }
      if (this.hoverRow === i) {
        this.sellText
          .setPosition(x + 40, y + 17)
          .setText(`右键+${salePrice(m, def.tier)}金`)
          .setVisible(true);
      } else {
        for (let k = 0; k < m.level; k++) {
          g.fillStyle(C.yellow(0), 1);
          g.fillRect(x + 40 + k * 5, y + 21, 4, 3);
        }
      }
    }
    if (this.hoverRow < 0) this.sellText.setVisible(false);
    // 拖拽中:源格变暗 + 幽灵跟随指针
    if (this.dragIndex >= 0 && this.dragIndex < party.length) {
      const col = this.dragIndex % HERO_COLS;
      const row = Math.floor(this.dragIndex / HERO_COLS);
      g.fillStyle(C.black(2), 0.6);
      g.fillRect(HERO_X + col * (HERO_W + HERO_GAP), HERO_Y + row * HERO_STRIDE, HERO_W, HERO_H);
      const def = CHARACTER_BY_ID[party[this.dragIndex].id];
      this.dragToken ??= new HeroToken(this, def, this.dragX, this.dragY, {
        d: 14,
        charSize: 10,
        depth: 11,
      });
      this.dragToken.setDef(def).position(this.dragX, this.dragY).setVisible(true);
    } else {
      this.dragToken?.setVisible(false);
    }
    // 锦囊窗口内容(文本随集合变化重建)
    const itemSig = this.run.passives.map((p) => `${p.id}:${p.level}:${p.xp ?? 0}`).join(",");
    if (itemSig !== this.itemSig) this.rebuildItemTexts();
  }

  /** 锦囊窗口:模态(全屏压暗)+ 2×4 网格(左键升级 5金 / 右键卖出) */
  private drawItemWindow(): void {
    const g = this.winG;
    g.clear();
    g.fillStyle(0x000000, 0.72);
    g.fillRect(0, 0, VIEW.W, VIEW.H);
    g.fillStyle(UI.color.modalBg, 0.96);
    g.fillRoundedRect(WIN_X, WIN_Y, WIN_W, WIN_H, UI.panel.radius);
    g.lineStyle(1, C.blue(0), 0.8);
    g.strokeRoundedRect(WIN_X, WIN_Y, WIN_W, WIN_H, UI.panel.radius);
    g.lineStyle(1, C.blue(0), 0.24);
    g.strokeRect(WIN_X + 2, WIN_Y + 2, WIN_W - 4, WIN_H - 4);
    g.fillStyle(C.blue(0), 0.9);
    g.fillRect(WIN_X + 8, WIN_Y + 16, WIN_W - 16, 1);
    if (!this.winTitle || !this.winTitle.active) {
      this.winTitle = makeText(this, WIN_X + 10, WIN_Y + 5, "锦 囊", { color: hex(C.blue(0)) })
        .setDepth(31)
        .setScale(2);
    }
    this.winTitle.setVisible(true);
    if (!this.winHint || !this.winHint.active) {
      this.winHint = makeText(this, WIN_X + WIN_W - 30, WIN_Y + 8, "左键升级 · 右键卖", {
        color: hex(C.fgAlt(0)),
      })
        .setOrigin(1, 0)
        .setDepth(31);
    }
    this.winHint.setVisible(true);
    if (!this.winClose || !this.winClose.active) {
      this.winClose = makeText(this, WIN_X + WIN_W - 12, WIN_Y + 8, "×", { color: hex(C.red(0)) })
        .setOrigin(0.5)
        .setDepth(31);
    }
    this.winClose.setVisible(true);
    // 2×4 网格:悬停高亮 + 等级/经验豆
    for (let i = 0; i < Math.min(ITEM_N, this.run.passives.length); i++) {
      const entry = this.run.passives[i];
      const def = PASSIVES.find((d) => d.id === entry.id);
      const { x, y } = this.itemCellPos(i);
      if (this.hoverItem === i) {
        g.fillStyle(0x2a2419, 1);
        g.fillRect(x - 2, y - 2, WIN_CELL_W, WIN_CELL_H);
      }
      if (def?.levels) {
        for (let k = 0; k < entry.level; k++) {
          g.fillStyle(C.yellow(0), 1);
          g.fillRect(x + WIN_CELL_W - 22 + k * 8, y + 8, 5, 4);
        }
        const need = itemXpNeeded(entry.level);
        if (entry.level < 3) {
          for (let k = 0; k < Math.min(need, entry.xp ?? 0); k++) {
            g.fillStyle(C.blue(0), 1);
            g.fillRect(x + WIN_CELL_W - 22 + k * 6, y + 15, 3, 3);
          }
        }
      } else {
        g.fillStyle(C.fgAlt(0), 0.7);
        g.fillRect(x + WIN_CELL_W - 22, y + 9, 5, 3);
      }
    }
    // 悬停详情(窗口底部一行)
    if (!this.itemTip) {
      this.itemTip = makeText(this, WIN_X + 10, WIN_Y + WIN_H - 8, "", { color: hex(C.blue(0)) })
        .setOrigin(0, 1)
        .setDepth(31);
    }
    const hovered = this.hoverItem >= 0 ? this.run.passives[this.hoverItem] : undefined;
    const hoveredDef = hovered ? PASSIVES.find((d) => d.id === hovered.id) : undefined;
    if (hovered && hoveredDef) {
      const lvTag = hoveredDef.levels ? ` Lv${hovered.level}/3` : " 不可升级";
      this.itemTip.setText(`${hoveredDef.name}${lvTag} · ${hoveredDef.desc}`).setVisible(true);
    } else {
      this.itemTip.setText("悬停查看详情").setVisible(true).setAlpha(0.5);
    }
    for (const list of this.itemTexts) for (const t of list) t.setVisible(this.itemWin);
    for (const img of this.itemImgs) img.setVisible(this.itemWin);
  }

  /** 锦囊窗口格 i 的左上角(悬停/高亮/图标/文本共用,热区=画面) */
  private itemCellPos(i: number): { x: number; y: number } {
    return {
      x: WIN_X + 8 + (i % WIN_COLS) * (WIN_CELL_W + 4),
      y: WIN_Y + 24 + Math.floor(i / WIN_COLS) * (WIN_CELL_H + 2),
    };
  }

  /** 锦囊窗口的关闭按钮/外部点击判定:热区覆盖 × 字形(WIN_X+WIN_W-12, WIN_Y+8 居中) */
  private winCloseHit(p: Phaser.Input.Pointer): boolean {
    return p.x > WIN_X + WIN_W - 20 && p.x < WIN_X + WIN_W - 4 && p.y > WIN_Y && p.y < WIN_Y + 16;
  }

  private outsideWin(p: Phaser.Input.Pointer): boolean {
    return p.x < WIN_X || p.x > WIN_X + WIN_W || p.y < WIN_Y || p.y > WIN_Y + WIN_H;
  }

  private drawTop(): void {
    if (!this.topTitle || !this.topTitle.active) {
      this.topTitle = makeText(this, 8, 5, "", { color: hex(C.fg(0)) })
        .setDepth(10)
        .setScale(2);
    }
    if (!this.topRight || !this.topRight.active) {
      this.topRight = makeText(this, 634, 5, "", { color: hex(C.fg(0)) })
        .setOrigin(1, 0)
        .setDepth(10)
        .setScale(2);
    }
    // 左:关卡进度 + 商店等级;右:金币(黄色高亮,土豆兄弟式货币位)
    this.topTitle.setText(
      `第 ${this.run.level}/${LEVELS_PER_LOOP} 关` +
        (this.run.ngPlus > 0 ? ` NG+${this.run.ngPlus}` : "") +
        `  商店 Lv.${this.run.shopLevel}`,
    );
    this.topRight.setText(`金币 ${this.run.gold}`).setColor(hex(C.yellow(0)));
  }

  private flashMsg(text: string, color = hex(C.red(0))): void {
    this.msgT.setText(text).setColor(color).setAlpha(1).setScale(2);
    this.tweens.killTweensOf(this.msgT);
    this.tweens.add({ targets: this.msgT, alpha: 0, delay: 900, duration: 400 });
  }
}
