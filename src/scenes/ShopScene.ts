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
import { Rng } from "../core/rng";
import { session } from "../core/session";
import type { CharacterId } from "../core/types";
import { makeText } from "../game/text";
import { circleReveal, circleTransition } from "../game/transition";
import { webPlatform } from "../platform/web";

const CARD_W = 80;
const CARD_H = 95;
const CARD_X = [140, 245, 350];
const CARD_Y = 55;

const BTN = [
  { x: 78, y: 168, w: 96, h: 16, label: "" },
  { x: 192, y: 168, w: 122, h: 16, label: "" },
  { x: 332, y: 168, w: 122, h: 16, label: "出征 [Enter]" },
];

/** 商店场景(对应原作 buy_screen.lua):买卡/合成/重掷/商店等级/卖单位/出征 */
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
  private rowNameTexts: Phaser.GameObjects.Text[] = [];
  private rowSubTexts: Phaser.GameObjects.Text[] = [];
  private rowSig = "";
  private topGold!: Phaser.GameObjects.Text;
  private topShop!: Phaser.GameObjects.Text;
  private topLevel!: Phaser.GameObjects.Text;
  private msgT!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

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
    // 场景关闭时旧文本对象已被销毁,引用必须一并丢弃,否则重进商店会访问已销毁对象
    this.cardTexts = [];
    this.rowNameTexts = [];
    this.rowSubTexts = [];
    this.rowSig = "";
    this.input.mouse?.disableContextMenu();

    this.drawBackground();
    this.g = this.add.graphics().setDepth(5);
    this.panelG = this.add.graphics().setDepth(6);

    // 卡片热区
    CARD_X.forEach((x, i) => {
      const zone = this.add
        .zone(x + CARD_W / 2, CARD_Y + CARD_H / 2, CARD_W, CARD_H)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => (this.hoverCard = i));
      zone.on("pointerout", () => (this.hoverCard = -1));
      zone.on("pointerdown", () => this.buyCard(i));
    });
    // 按钮热区
    BTN.forEach((b, i) => {
      const zone = this.add
        .zone(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h)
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

    this.topGold = makeText(this, 6, 4, "", { color: hex(C.yellow(0)) }).setDepth(10);
    this.topShop = makeText(this, 6, 15, "", { color: hex(C.fg(0)) }).setDepth(10);
    this.topLevel = makeText(this, 474, 4, "", { color: hex(C.fg(0)) })
      .setOrigin(1, 0)
      .setDepth(10);
    this.msgT = makeText(this, 240, 200, "", { color: hex(C.red(0)) })
      .setOrigin(0.5)
      .setDepth(10);
    makeText(this, 240, 258, "左键买卡(1/2/3) · R 重掷 · E 升级商店 · 右键卖武将 · Enter 出征", {
      color: hex(C.fgAlt(0)),
    })
      .setOrigin(0.5, 0.5)
      .setDepth(10)
      .setAlpha(0.55);

    this.btnTexts = BTN.map((b) =>
      makeText(this, b.x + b.w / 2, b.y + b.h / 2, "", { color: hex(C.fg(0)) })
        .setOrigin(0.5)
        .setDepth(7),
    );

    this.rollCards();
    this.refreshTop();
    circleReveal(this, 240, 135);
  }

  update(_time: number, delta: number): void {
    void delta;
    // 面板行悬停检测(左缘 62px 内)
    const p = this.input.activePointer;
    this.hoverRow = -1;
    if (p.x < 62 && p.y > 24) {
      const i = Math.floor((p.y - 25) / 13);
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
    this.drawCards();
    this.drawButtons();
    this.drawPanel();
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
    if (result.leveledUp) this.flashMsg(`${def.name} 升星!属性翻倍`, hex(C.yellow(0)));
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
      this.refreshTop();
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
      this.refreshTop();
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
    this.afterChange();
  }

  private afterChange(): void {
    this.refreshTop();
    this.rebuildCardUi();
  }

  private refreshTop(): void {
    this.topGold.setText(`金币 ${this.run.gold}`);
    const req = this.run.shopLevel >= 5 ? "" : ` (${this.run.shopXp}/${XP_TO_LEVEL[this.run.shopLevel]})`;
    this.topShop.setText(
      `商店 Lv${this.run.shopLevel}${req}` +
        (this.run.gold >= XP_COST && this.run.shopLevel < 5 ? " [E]+1XP" : ""),
    );
    this.topLevel.setText(
      `第 ${this.run.level} 关 / ${LEVELS_PER_LOOP}` +
        (this.run.ngPlus > 0 ? ` · NG+${this.run.ngPlus}` : ""),
    );
  }

  private rebuildCardUi(): void {
    for (const list of this.cardTexts) {
      for (const t of list) t.destroy();
    }
    this.cardTexts = this.cards.map((id, i) => {
      const x = CARD_X[i];
      const y = CARD_Y;
      if (!id) {
        return [
          makeText(this, x + CARD_W / 2, y + CARD_H / 2 - 6, "已 购 入", {
            color: hex(C.fgAlt(0)),
          }).setOrigin(0.5),
        ];
      }
      const def = CHARACTER_BY_ID[id];
      const owned = this.run.party.find((m) => m.id === id);
      const texts: Phaser.GameObjects.Text[] = [];
      texts.push(makeText(this, x + CARD_W / 2, y + 32, def.name, { color: hex(C.fg(0)) }).setOrigin(0.5));
      texts.push(
        makeText(this, x + CARD_W / 2, y + 45, `${def.tier} 金`, {
          color: hex(C.yellow(0)),
        }).setOrigin(0.5),
      );
      texts.push(
        makeText(this, x + CARD_W / 2, y + 58, def.classes.map((c) => CLASSES[c].name).join("/"), {
          color: hex(C.fgAlt(0)),
        }).setOrigin(0.5),
      );
      if (owned) {
        texts.push(
          makeText(this, x + CARD_W / 2, y + 70, `已拥有 ${owned.level}★`, {
            color: hex(C.green(0)),
          }).setOrigin(0.5),
        );
      } else if (def.lv3Desc) {
        texts.push(
          makeText(this, x + CARD_W / 2, y + 70, `3★:${def.lv3Desc}`, {
            color: hex(C.blue(0)),
          }).setOrigin(0.5),
        );
      }
      return texts;
    });
  }

  private drawCards(): void {
    const g = this.g;
    g.clear();
    CARD_X.forEach((x, i) => {
      const id = this.cards[i];
      const hov = this.hoverCard === i && !!id;
      g.fillStyle(hov ? 0x262626 : 0x1e1e1e, 1);
      g.lineStyle(1, hov ? C.fg(0) : C.fgAlt(0), hov ? 1 : 0.45);
      g.strokeRoundedRect(x, CARD_Y, CARD_W, CARD_H, 4);
      if (!id) return;
      const def = CHARACTER_BY_ID[id];
      g.fillStyle(def.color, 1);
      g.fillRoundedRect(x + 12, CARD_Y + 6, CARD_W - 24, 18, 4);
      g.lineStyle(1, 0x000000, 0.35);
      g.strokeRoundedRect(x + 12, CARD_Y + 6, CARD_W - 24, 18, 4);
      // 拥有进度:实心块 = 星级,空心块 = 待合成副本
      const owned = this.run.party.find((m) => m.id === id);
      if (owned) {
        let dx = x + 8;
        const dy = CARD_Y + CARD_H - 12;
        for (let k = 0; k < owned.level; k++) {
          g.fillStyle(def.color, 1);
          g.fillRect(dx, dy, 4, 4);
          dx += 6;
        }
        for (let k = 0; k < owned.s1; k++) {
          g.lineStyle(1, def.color, 0.8);
          g.strokeRect(dx, dy, 4, 4);
          dx += 6;
        }
      }
    });
  }

  private drawButtons(): void {
    const g = this.g;
    BTN.forEach((b, i) => {
      const hov = this.hoverBtn === i;
      const isGo = i === 2;
      g.fillStyle(hov ? 0x2e2e2e : 0x222222, 1);
      g.lineStyle(1, isGo ? C.yellow(0) : C.fgAlt(0), isGo ? 0.9 : hov ? 1 : 0.5);
      g.strokeRoundedRect(b.x, b.y, b.w, b.h, 3);
    });
    this.btnTexts[0].setText(`重掷 [${REROLL_COST}金]`);
    this.btnTexts[1].setText(`升级商店 [${XP_COST}金]`);
  }

  private drawPanel(): void {
    const g = this.panelG;
    g.clear();
    const party = this.run.party;
    g.fillStyle(0x1a1a1a, 0.6);
    g.fillRect(0, 19, 62, Math.max(1, party.length) * 13 + 24);
    g.fillStyle(C.fgAlt(0), 0.8);
    g.fillRect(4, 21, 40, 1);
    if (party.length === 0) return;
    const sig = party.map((m) => `${m.id}:${m.level}:${m.s1}:${m.s2}`).join(",") + `|${this.hoverRow}`;
    if (sig !== this.rowSig) {
      for (const t of this.rowNameTexts) t.destroy();
      for (const t of this.rowSubTexts) t.destroy();
      this.rowNameTexts = party.map(() => makeText(this, 13, 0, "", { color: hex(C.fg(0)) }).setDepth(10));
      this.rowSubTexts = party.map(() => makeText(this, 13, 0, "", { color: hex(C.fgAlt(0)) }).setDepth(10));
      this.rowSig = sig;
    }
    for (let i = 0; i < party.length; i++) {
      const m = party[i];
      const def = CHARACTER_BY_ID[m.id];
      const y = 27 + i * 13;
      g.fillStyle(def.color, 1);
      g.fillRect(5, y + 1, 5, 5);
      this.rowNameTexts[i]
        .setPosition(13, y - 1)
        .setText(`${def.name}${m.level > 1 ? `·${m.level}` : ""}`)
        .setColor(i === 0 ? hex(C.yellow(0)) : hex(C.fg(0)));
      if (this.hoverRow === i) {
        this.rowSubTexts[i]
          .setPosition(13, y + 7)
          .setText(`右键卖出 +${salePrice(m, def.tier)}金`)
          .setColor(hex(C.yellow(0)));
      } else if (m.s1 > 0 || m.s2 > 0) {
        this.rowSubTexts[i]
          .setPosition(13, y + 7)
          .setText(`待合成 ${m.s1 + m.s2} 副本`)
          .setColor(hex(C.fgAlt(0)));
      } else {
        this.rowSubTexts[i].setText("");
      }
    }
  }

  private flashMsg(text: string, color = hex(C.red(0))): void {
    this.msgT.setText(text).setColor(color).setAlpha(1);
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
    g.lineStyle(1, C.fgAlt(0), 0.3);
    g.lineBetween(120, 30, 120, 250);
  }
}
