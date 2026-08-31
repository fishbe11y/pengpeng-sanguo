import Phaser from "phaser";
import { CHARACTER_BY_ID, ROSTER } from "../content/sanguo/characters";
import { CLASSES } from "../content/sanguo/classes";
import { C, hex, shade } from "../content/sanguo/palette";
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
import { makeText } from "../game/text";
import { circleReveal, circleTransition } from "../game/transition";
import { webPlatform } from "../platform/web";

const COL_X = [135, 250, 365]; // 三列卡片的中心 x
const COL_Y = 36; // 列内容顶部
const BTN_Y = 156;
const BTN = [
  { cx: 155, w: 116, label: `重掷 [${REROLL_COST}金]` },
  { cx: 285, w: 146, label: `升级商店 [${XP_COST}金]` },
  { cx: 410, w: 116, label: "出征 [Enter]" },
];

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
  private btnTexts: Phaser.GameObjects.Text[] = [];
  private rowTexts: Phaser.GameObjects.Text[] = [];
  private rowSig = "";
  private msgT!: Phaser.GameObjects.Text;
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
    this.rowTexts = [];
    this.rowSig = "";
    this.preview = [];
    this.input.mouse?.disableContextMenu();

    this.drawBackground();
    this.g = this.add.graphics().setDepth(5);
    this.panelG = this.add.graphics().setDepth(6);

    // 背景预览队伍:按当前 party 生成,leader 戴皇冠,在 UI 后面游走
    this.run.party.forEach((m, i) => {
      const u = new Unit(this, CHARACTER_BY_ID[m.id], 240 - i * 14, 210, m.level);
      u.isLeader = i === 0;
      u.depth = 1;
      this.preview.push(u);
    });
    this.previewPath.push({ x: 240, y: 210 });

    // 卡片热区
    COL_X.forEach((cx, i) => {
      const zone = this.add.zone(cx, COL_Y + 52, 116, 118).setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverCard = i));
      zone.on("pointerout", () => (this.hoverCard = -1));
      zone.on("pointerdown", () => this.buyCard(i));
    });
    // 按钮热区
    BTN.forEach((b, i) => {
      const zone = this.add.zone(b.cx, BTN_Y + 12, b.w, 24).setInteractive({ useHandCursor: true });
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

    this.msgT = makeText(this, 240, 196, "", { color: hex(C.red(0)) })
      .setOrigin(0.5)
      .setDepth(10);
    makeText(this, 240, 260, "左键买卡(1/2/3) · R 重掷 · E 升级商店 · 右键卖武将 · Enter 出征", {
      color: hex(C.fgAlt(0)),
    })
      .setOrigin(0.5, 0.5)
      .setDepth(10)
      .setAlpha(0.55);

    this.btnTexts = BTN.map((b) =>
      makeText(this, b.cx, BTN_Y + 12, "", { color: hex(C.fg(0)) })
        .setOrigin(0.5)
        .setDepth(7),
    );

    this.rollCards();
    circleReveal(this, 240, 135);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    const p = this.input.activePointer;
    this.hoverRow = -1;
    if (p.x < 78 && p.y > 18) {
      const i = Math.floor((p.y - 26) / 16);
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
    this.afterChange();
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
    this.afterChange();
  }

  private afterChange(): void {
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
      const cx = COL_X[i];
      const y = COL_Y;
      if (!id) {
        return [makeText(this, cx, y + 56, "已 购 入", { color: hex(C.fgAlt(0)) }).setOrigin(0.5)];
      }
      const def = CHARACTER_BY_ID[id];
      const texts: Phaser.GameObjects.Text[] = [];
      texts.push(
        makeText(this, cx, y + 2, String(def.tier), { color: hex(C.bg(0)) })
          .setOrigin(0.5)
          .setScale(2)
          .setDepth(7),
      );
      // 名字:大号、武将色
      texts.push(
        makeText(this, cx, y + 32, def.name, { color: hex(def.color) })
          .setOrigin(0.5)
          .setScale(2)
          .setDepth(7),
      );
      // 职业条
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
      // 3★ 特效
      if (def.lv3Desc) {
        texts.push(
          makeText(this, cx, y + 96, `3★ ${def.lv3Desc}`, { color: hex(C.blue(0)) })
            .setOrigin(0.5)
            .setDepth(7),
        );
      }
      return texts;
    });
  }

  private drawCards(): void {
    const g = this.g;
    g.clear();
    // 顶部信息(大字)
    g.fillStyle(0x1a1a1a, 0.5);
    g.fillRect(0, 0, 250, 24);
    // 三列卡片
    COL_X.forEach((cx, i) => {
      const id = this.cards[i];
      const hov = this.hoverCard === i && !!id;
      // 列底板
      g.fillStyle(hov ? 0x232323 : 0x1c1c1c, 1);
      g.lineStyle(1, hov ? C.fg(0) : C.fgAlt(0), hov ? 0.9 : 0.4);
      g.strokeRoundedRect(cx - 58, COL_Y - 8, 116, 118, 5);
      if (!id) return;
      const def = CHARACTER_BY_ID[id];
      // 品阶徽章:武将色圆角方块 + 数字
      g.fillStyle(def.color, 1);
      g.fillRoundedRect(cx - 12, COL_Y, 24, 24, 4);
      g.lineStyle(1, shade(def.color, -3), 1);
      g.strokeRoundedRect(cx - 12, COL_Y, 24, 24, 4);
      // 职业条底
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
      // 拥有进度格:实心 = 星级,空心 = 待合成副本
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
    BTN.forEach((b, i) => {
      const hov = this.hoverBtn === i;
      const isGo = i === 2;
      g.fillStyle(hov ? 0x303030 : 0x222222, 1);
      g.lineStyle(1, isGo ? C.yellow(0) : C.fgAlt(0), isGo ? 1 : hov ? 1 : 0.55);
      g.strokeRoundedRect(b.cx - b.w / 2, BTN_Y, b.w, 24, 4);
    });
    this.btnTexts[0].setText(`重掷 [${REROLL_COST}金]`);
    this.btnTexts[1].setText(`升级商店 [${XP_COST}金]`);
    this.btnTexts[2].setText("出征 [Enter]");
    this.btnTexts[2].setColor(hex(C.yellow(0)));
  }

  private drawPanel(): void {
    const g = this.panelG;
    g.clear();
    const party = this.run.party;
    const rows = Math.max(1, party.length);
    g.fillStyle(0x1a1a1a, 0.72);
    g.fillRoundedRect(0, 14, 78, rows * 16 + 32, 5);
    g.lineStyle(1, C.fgAlt(0), 0.35);
    g.strokeRoundedRect(0, 14, 78, rows * 16 + 32, 5);
    g.fillStyle(C.fgAlt(0), 0.85);
    g.fillRect(6, 18, 30, 1);
    if (party.length === 0) return;
    const sig = party.map((m) => `${m.id}:${m.level}:${m.s1}:${m.s2}`).join(",") + `|${this.hoverRow}`;
    if (sig !== this.rowSig) {
      for (const t of this.rowTexts) t.destroy();
      this.rowTexts = party.map(() => makeText(this, 0, 0, "", { color: hex(C.fg(0)) }).setDepth(10));
      this.rowSig = sig;
    }
    for (let i = 0; i < party.length; i++) {
      const m = party[i];
      const def = CHARACTER_BY_ID[m.id];
      const y = 28 + i * 16;
      g.fillStyle(def.color, 1);
      g.fillRect(6, y, 8, 8);
      if (i === 0) {
        // 蛇头皇冠小标
        g.fillStyle(C.yellow(0), 1);
        g.fillRect(8, y - 3, 4, 2);
      }
      this.rowTexts[i]
        .setPosition(19, y)
        .setText(`${def.name}${m.level > 1 ? `·${m.level}` : ""}`)
        .setColor(i === 0 ? hex(C.yellow(0)) : hex(C.fg(0)));
      // 星级 pips
      for (let k = 0; k < m.level; k++) {
        g.fillStyle(def.color, 1);
        g.fillRect(19 + k * 6, y + 10, 4, 3);
      }
      if (this.hoverRow === i) {
        g.fillStyle(C.black(2), 0.8);
        g.fillRect(0, y - 2, 78, 16);
        this.rowTexts[i].setText(`右键卖出 ${def.name} +${salePrice(m, def.tier)}金`);
      }
    }
  }

  /** 顶部大字:商店 - 金币 X / 商店等级 / 关卡进度 */
  private drawTop(): void {
    const g = this.g;
    void g;
    if (!this.topTitle) {
      this.topTitle = makeText(this, 8, 5, "", { color: hex(C.fg(0)) })
        .setDepth(10)
        .setScale(2);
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

  private topTitle!: Phaser.GameObjects.Text;
  private topRight!: Phaser.GameObjects.Text;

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
