import Phaser from "phaser";
import { CHARACTER_BY_ID, ROSTER } from "../content/sanguo/characters";
import { CLASSES } from "../content/sanguo/classes";
import { C, hex } from "../content/sanguo/palette";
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
import { drawPortrait } from "../game/portrait";
import { Rng } from "../core/rng";
import { session } from "../core/session";
import type { CharacterId } from "../core/types";
import { Unit } from "../game/Unit";
import { makeText } from "../game/text";
import { circleReveal, circleTransition } from "../game/transition";
import { webPlatform } from "../platform/web";

// 布局:三列卡片占满全宽;小队横排网格在左下;按钮竖排在右下
const COL_CX = [110, 240, 370];
const COL_W = 122;
const COL_Y = 30;
const PARTY_X = 6;
const PARTY_Y = 172;
const CELL_W = 72;
const CELL_H = 17;
const BTN_X = 312;
const BTN_W = 152;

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
  private cardTexts: Phaser.GameObjects.Text[][] = [];
  private rowTexts: Phaser.GameObjects.Text[] = [];
  private sellText!: Phaser.GameObjects.Text;
  private passiveText?: Phaser.GameObjects.Text;
  private rowSig = "";
  private msgT!: Phaser.GameObjects.Text;
  private topTitle!: Phaser.GameObjects.Text;
  private topRight!: Phaser.GameObjects.Text;
  private btnCache: Phaser.GameObjects.Text[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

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
    // 场景关闭时旧对象已被销毁,引用必须一并丢弃,否则重进商店会访问已销毁对象
    this.cardTexts = [];
    this.btnCache = [];
    this.rowTexts = [];
    this.rowSig = "";
    this.preview = [];
    this.input.mouse?.disableContextMenu();

    this.drawBackground();
    this.g = this.add.graphics().setDepth(5);
    this.panelG = this.add.graphics().setDepth(6);

    // 背景预览队伍:按当前 party 生成,leader 戴皇冠,在 UI 后面游走
    this.rebuildPreview();

    // 卡片热区
    COL_CX.forEach((cx, i) => {
      const zone = this.add.zone(cx, COL_Y + 56, COL_W, 120).setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverCard = i));
      zone.on("pointerout", () => (this.hoverCard = -1));
      zone.on("pointerdown", () => this.buyCard(i));
    });
    // 按钮热区(右下竖排)
    [0, 1, 2].forEach((i) => {
      const zone = this.add
        .zone(BTN_X + BTN_W / 2, 160 + 27 * i + 12, BTN_W, 24)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverBtn = i));
      zone.on("pointerout", () => (this.hoverBtn = -1));
      zone.on("pointerdown", () => this.clickBtn(i));
    });

    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys("ONE,TWO,THREE,R,E,ENTER") as Record<string, Phaser.Input.Keyboard.Key>;
    }
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown() && this.hoverRow >= 0) this.sellRow(this.hoverRow);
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
    makeText(this, 240, 260, "左键买卡(1/2/3) · R 重掷 · E 升级商店 · 右键卖武将 · Enter 出征", {
      color: hex(C.fgAlt(0)),
    })
      .setOrigin(0.5, 0.5)
      .setDepth(10)
      .setAlpha(0.55);

    this.rollCards();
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
    const kb = this.keys;
    if (kb) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.buyCard(0);
      if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.buyCard(1);
      if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.buyCard(2);
      if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.clickBtn(0);
      if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.clickBtn(1);
      if (Phaser.Input.Keyboard.JustDown(this.keys.ENTER)) this.clickBtn(2);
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
    this.rebuildCardUi();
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
    if (result.leveledUp) {
      this.flashMsg(`${def.name} 升星!属性翻倍`, hex(C.yellow(0)));
      this.rebuildPreview();
    }
    this.rebuildCardUi();
  }

  private clickBtn(i: number): void {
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
    } else {
      if (this.run.party.length === 0) {
        this.flashMsg("至少需要 1 名武将才能出征");
        return;
      }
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
          makeText(this, cx, y + 56, "已 购 入", { color: hex(C.fgAlt(0)) })
            .setOrigin(0.5)
            .setDepth(7),
        ];
      }
      const def = CHARACTER_BY_ID[id];
      const texts: Phaser.GameObjects.Text[] = [];
      texts.push(
        makeText(this, cx - COL_W / 2 + 5, COL_Y - 5, `${def.tier}金`, { color: hex(C.yellow(0)) })
          .setDepth(7),
      );
      texts.push(
        makeText(this, cx, y + 32, def.name, { color: hex(def.color) })
          .setOrigin(0.5)
          .setScale(2)
          .setDepth(7),
      );
      const cls = def.classes.map((c) => CLASSES[c].name);
      const widths = cls.map((n) => n.length * 8 + 10);
      const total = widths.reduce((a, b) => a + b, 0) + (cls.length - 1) * 5;
      let chipX = cx - total / 2;
      cls.forEach((n, k) => {
        texts.push(
          makeText(this, chipX + widths[k] / 2, y + 55, n, { color: hex(C.fg(0)) })
            .setOrigin(0.5)
            .setDepth(7),
        );
        chipX += widths[k] + 5;
      });
      if (def.lv3Desc) {
        const t = makeText(this, cx, y + 96, `3★ ${def.lv3Desc}`, { color: hex(C.blue(0)) })
          .setOrigin(0.5)
          .setDepth(7);
        this.wrapText(t, COL_W - 14);
        texts.push(t);
      }
      return texts;
    });
  }

  /** 超宽时按实测像素宽度折行(居中);溢出时优先在最后一个标点处断 */
  private wrapText(t: Phaser.GameObjects.Text, maxW: number): void {
    if (t.width <= maxW) {
      t.setAlign("center");
      return;
    }
    const BREAK_AFTER = "：:、，,;；";
    const lines: string[] = [];
    let cur = "";
    for (const ch of Array.from(t.text)) {
      const cand = cur + ch;
      t.setText(cand);
      if (t.width > maxW && cur) {
        const p = Math.max(...Array.from(BREAK_AFTER).map((c) => cur.lastIndexOf(c)));
        if (p > 0 && p < cur.length - 1) {
          lines.push(cur.slice(0, p + 1));
          cur = cur.slice(p + 1) + ch;
        } else {
          lines.push(cur);
          cur = ch;
        }
      } else {
        cur = cand;
      }
    }
    if (cur) lines.push(cur);
    t.setAlign("center");
    t.setText(lines.join("\n"));
  }

  private drawCards(): void {
    const g = this.g;
    g.clear();
    // 顶部标题底板
    g.fillStyle(0x1a1a1a, 0.5);
    g.fillRect(0, 0, 320, 26);
    COL_CX.forEach((cx, i) => {
      const id = this.cards[i];
      const hov = this.hoverCard === i && !!id;
      g.fillStyle(hov ? 0x232323 : 0x1c1c1c, 1);
      g.lineStyle(1, hov ? C.fg(0) : C.fgAlt(0), hov ? 0.9 : 0.4);
      g.strokeRoundedRect(cx - COL_W / 2, COL_Y - 8, COL_W, 124, 5);
      if (!id) return;
      const def = CHARACTER_BY_ID[id];
      // 头像:武将小脸
      drawPortrait(g, def, cx, COL_Y + 13, 22);
      const cls = def.classes.map((c) => CLASSES[c].name);
      const widths = cls.map((n) => n.length * 8 + 10);
      const total = widths.reduce((a, b) => a + b, 0) + (cls.length - 1) * 5;
      let chipX = cx - total / 2;
      cls.forEach((n, k) => {
        g.fillStyle(0x2a2a2a, 1);
        g.fillRect(chipX, COL_Y + 50, widths[k], 13);
        g.lineStyle(1, C.fgAlt(0), 0.4);
        g.strokeRect(chipX, COL_Y + 50, widths[k], 13);
        chipX += widths[k] + 5;
      });
      const owned = this.run.party.find((m) => m.id === id);
      if (owned) {
        let dx = cx - 14;
        const dy = COL_Y + 70;
        for (let k = 0; k < owned.level; k++) {
          g.fillStyle(def.color, 1);
          g.fillRect(dx, dy, 6, 6);
          dx += 8;
        }
        for (let k = 0; k < owned.s1; k++) {
          g.lineStyle(1, def.color, 0.9);
          g.strokeRect(dx, dy, 6, 6);
          dx += 8;
        }
      }
    });
  }

  private drawButtons(): void {
    const g = this.g;
    const labels = [`重掷 [${REROLL_COST}金]`, `升级商店 [${XP_COST}金]`, "出征 [Enter]"];
    [0, 1, 2].forEach((i) => {
      const y = 160 + 27 * i;
      const hov = this.hoverBtn === i;
      const isGo = i === 2;
      g.fillStyle(hov ? 0x303030 : 0x222222, 1);
      g.lineStyle(1, isGo ? C.yellow(0) : C.fgAlt(0), isGo ? 1 : hov ? 1 : 0.55);
      g.strokeRoundedRect(BTN_X, y, BTN_W, 24, 4);
    });
    this.drawTop();
    [0, 1, 2].forEach((i) => {
      this.btnLabel(i, labels[i], i === 2 ? hex(C.yellow(0)) : hex(C.fg(0)));
    });
  }

  private btnLabel(i: number, text: string, color: string): void {
    if (!this.btnCache[i] || !this.btnCache[i].active) {
      this.btnCache[i] = makeText(this, 0, 0, text, { color }).setOrigin(0.5).setDepth(7).setScale(2);
    }
    this.btnCache[i]
      .setPosition(BTN_X + BTN_W / 2, 160 + 27 * i + 12)
      .setText(text)
      .setColor(color);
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
      this.passiveText
        .setPosition(PARTY_X + 2, PARTY_Y + rows * CELL_H + 6)
        .setText(`锦囊:${this.run.passives.map((p) => p.id).join("·")}`);
    } else if (this.passiveText) {
      this.passiveText.setText("");
    }
    const sig = party.map((m) => `${m.id}:${m.level}:${m.s1}:${m.s2}`).join(",");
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
        .setText(`${def.name}${m.level > 1 ? `·${m.level}` : ""}`)
        .setColor(i === 0 ? hex(C.yellow(0)) : hex(C.fg(0)));
      if (!this.sellText || !this.sellText.active) {
        this.sellText = makeText(this, 0, 0, "", { color: hex(C.yellow(0)) }).setDepth(10);
      }
      if (this.hoverRow === i) {
        this.sellText
          .setPosition(x + 15, y + 11)
          .setText(`右键卖出 +${salePrice(m, def.tier)}金`)
          .setVisible(true);
      } else {
        for (let k = 0; k < m.level; k++) {
          g.fillStyle(C.yellow(0), 1);
          g.fillRect(x + 15 + k * 6, y + 11, 4, 3);
        }
      }
    }
    if (this.hoverRow < 0) this.sellText.setVisible(false);
  }

  private drawTop(): void {
    if (!this.topTitle || !this.topTitle.active) {
      this.topTitle = makeText(this, 8, 5, "", { color: hex(C.fg(0)) }).setDepth(10).setScale(2);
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

  private drawBackground(): void {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x232323, 1);
    for (let i = 0; i < Math.ceil(480 / 22); i++) {
      for (let j = 0; j < Math.ceil(270 / 22); j++) {
        if ((i + j) % 2 === 0) g.fillRect(i * 22, j * 22, 22, 22);
      }
    }
    g.fillStyle(0x2a2a2a, 1);
    for (let x = 0; x < 480; x += 15) {
      for (let y = 0; y < 270; y += 15) {
        g.fillRect(x + 7, y + 7, 1, 1);
      }
    }
    g.lineStyle(1, C.fgAlt(0), 0.4);
    g.strokeRect(1, 1, 478, 268);
  }
}
