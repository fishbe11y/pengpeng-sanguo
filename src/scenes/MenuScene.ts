import Phaser from "phaser";
import { CHARACTER_BY_ID } from "../content/sanguo/characters";
import { C, hex } from "../content/sanguo/palette";
import { freshRun } from "../core/economy";
import { PathHistory } from "../core/formation";
import { session } from "../core/session";
import { loadSettingsInto, saveSettings, settings } from "../core/settings";
import { Unit } from "../game/Unit";
import { applyVolumes, sfx } from "../game/audio";
import { drawCheckerBackground } from "../game/background";
import { makeText } from "../game/text";
import { circleReveal, circleTransition } from "../game/transition";
import { webPlatform } from "../platform/web";

const ITEM_H = 26;

/** 主菜单:标题 + 继续/新开/设置;设置含音量滑条与震屏/伤害数字开关 */
export class MenuScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private items: { label: string; action: () => void }[] = [];
  private hover = -1;
  private showSettings = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private menuTexts: Phaser.GameObjects.Text[] = [];
  private settingsTexts: Phaser.GameObjects.Text[] = [];

  // 背景游走的武将蛇(与商店一致的点睛细节)
  private preview: Unit[] = [];
  private previewPath = new PathHistory();
  private previewTarget = { x: 240, y: 190 };
  private previewTimer = 0;

  constructor() {
    super("menu");
  }

  create(): void {
    loadSettingsInto();
    this.g = this.add.graphics().setDepth(1);
    drawCheckerBackground(this);
    this.buildPreview();

    makeText(this, 240, 62, "三 国 RX", { color: hex(C.fg(0)) })
      .setOrigin(0.5)
      .setScale(4)
      .setDepth(5);
    makeText(this, 240, 88, "武将结阵 · 讨伐黄巾", { color: hex(C.fgAlt(0)) })
      .setOrigin(0.5)
      .setDepth(5);

    this.rebuildItems();
    this.rebuildMenuUi();
    this.drawScene();

    const best = webPlatform.loadProgress()?.bestWave ?? 0;
    makeText(this, 240, 258, best > 0 ? `历史最远 第 ${best} 关` : "", {
      color: hex(C.fgAlt(0)),
    })
      .setOrigin(0.5)
      .setDepth(5)
      .setAlpha(0.7);

    // 菜单与设置面板共用指针移动判定,设置面板展开时菜单不响应
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      this.hover = this.showSettings ? -1 : this.itemAt(p.x, p.y);
      this.drawScene();
    });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.showSettings) {
        this.handleSettingsClick(p.x, p.y);
      } else {
        const i = this.itemAt(p.x, p.y);
        if (i >= 0) this.activate(i);
      }
      this.drawScene();
    });
    this.keys = this.input.keyboard!.addKeys("UP,W,DOWN,S,ENTER,SPACE,ESC") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;

    circleReveal(this, 240, 135);
  }

  private hasSave(): boolean {
    return webPlatform.loadRun() !== null;
  }

  private rebuildItems(): void {
    this.items = [];
    if (this.hasSave()) {
      this.items.push({ label: "继 续", action: () => this.enterShop(false) });
    }
    this.items.push({ label: "新 的 征 程", action: () => this.enterShop(true) });
    this.items.push({ label: "设 置", action: () => this.toggleSettings() });
  }

  private itemAt(x: number, y: number): number {
    const startY = 120;
    for (let i = 0; i < this.items.length; i++) {
      if (x >= 140 && x <= 340 && y >= startY + i * ITEM_H && y < startY + i * ITEM_H + ITEM_H - 4) {
        return i;
      }
    }
    return -1;
  }

  private activate(i: number): void {
    sfx("ui");
    this.items[i]?.action();
  }

  private enterShop(fresh: boolean): void {
    if (fresh) {
      webPlatform.clearRun();
      session.run = freshRun();
    } else {
      session.run = webPlatform.loadRun() ?? freshRun();
    }
    circleTransition(this, 240, 135, () => this.scene.start("shop"));
  }

  private toggleSettings(): void {
    sfx("ui");
    this.showSettings = !this.showSettings;
    this.rebuildMenuUi();
    this.drawScene();
  }

  /** 设置面板交互:两条音量滑条 + 两个开关;点 ESC/设置项返回 */
  private handleSettingsClick(x: number, y: number): void {
    const panelY = 108;
    if (x < 130 || x > 350) return;
    // 音量滑条:label 左,条 x 190..310
    for (const [row, key] of [
      [0, "sfxVolume"],
      [1, "bgmVolume"],
    ] as const) {
      const sy = panelY + 14 + row * 22;
      if (y >= sy - 6 && y <= sy + 8) {
        settings[key] = Math.min(1, Math.max(0, (x - 190) / 120));
        saveSettings();
        applyVolumes();
        this.rebuildMenuUi();
        return;
      }
    }
    // 开关行
    for (const [row, key] of [
      [2, "screenShake"],
      [3, "damageNumbers"],
    ] as const) {
      const sy = panelY + 14 + row * 22;
      if (y >= sy - 8 && y <= sy + 8) {
        settings[key] = !settings[key];
        saveSettings();
        applyVolumes();
        this.rebuildMenuUi();
        return;
      }
    }
    if (y > panelY + 14 + 4 * 22 && y < panelY + 14 + 4 * 22 + 20) {
      this.toggleSettings();
      return;
    }
  }

  private rebuildMenuUi(): void {
    for (const t of this.menuTexts) t.destroy();
    for (const t of this.settingsTexts) t.destroy();
    this.menuTexts = [];
    this.settingsTexts = [];
    if (!this.showSettings) {
      const startY = 120;
      this.items.forEach((item, i) => {
        const y = startY + i * ITEM_H;
        this.menuTexts.push(
          makeText(this, 240, y + 6, item.label, {
            color: hex(i === this.hover ? C.yellow(0) : C.fg(0)),
          })
            .setOrigin(0.5)
            .setDepth(6),
        );
      });
      for (const u of this.preview) u.depth = 2;
    } else {
      for (const u of this.preview) u.depth = 0; // 设置展开时蛇压到面板底下
    }
    if (this.showSettings) {
      const panelY = 108;
      const rows: { label: string; get: () => string }[] = [
        { label: "音效", get: () => `${Math.round(settings.sfxVolume * 100)}` },
        { label: "音乐", get: () => `${Math.round(settings.bgmVolume * 100)}` },
        { label: "震屏", get: () => (settings.screenShake ? "开" : "关") },
        { label: "伤害数字", get: () => (settings.damageNumbers ? "开" : "关") },
      ];
      rows.forEach((row, i) => {
        const y = panelY + 14 + i * 22;
        this.settingsTexts.push(makeText(this, 140, y, row.label, { color: hex(C.fg(0)) }).setDepth(6));
        if (i < 2) {
          // 音量数值显示在条右端
          this.settingsTexts.push(makeText(this, 316, y, row.get(), { color: hex(C.fgAlt(0)) }).setDepth(6));
        } else {
          this.settingsTexts.push(
            makeText(this, 316, y, row.get(), { color: hex(settingsRowColor(i)) }).setDepth(6),
          );
        }
      });
      this.settingsTexts.push(
        makeText(this, 240, panelY + 14 + 4 * 22 + 4, "返 回", { color: hex(C.fgAlt(0)) })
          .setOrigin(0.5)
          .setDepth(6),
      );
    }
    this.drawScene();
  }

  private buildPreview(): void {
    this.preview = Object.values(CHARACTER_BY_ID).map((def, i) => new Unit(this, def, 240 - i * 14, 190, 1));
    for (const u of this.preview) u.depth = 2;
    this.previewPath.push({ x: 240, y: 190 });
  }

  private updatePreview(dt: number): void {
    if (this.preview.length === 0) return;
    const leader = this.preview[0];
    this.previewTimer -= dt;
    const dx = this.previewTarget.x - leader.x;
    const dy = this.previewTarget.y - leader.y;
    const d = Math.hypot(dx, dy);
    if (d < 12 || this.previewTimer <= 0) {
      this.previewTarget = { x: 60 + Math.random() * 360, y: 130 + Math.random() * 110 };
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

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    this.updatePreview(dt);
    if (!this.showSettings) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.UP) || Phaser.Input.Keyboard.JustDown(this.keys.W)) {
        this.hover = (this.hover - 1 + this.items.length) % this.items.length;
        this.rebuildMenuUi();
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.DOWN) || Phaser.Input.Keyboard.JustDown(this.keys.S)) {
        this.hover = (this.hover + 1) % this.items.length;
        this.rebuildMenuUi();
      }
      if (
        Phaser.Input.Keyboard.JustDown(this.keys.ENTER) ||
        Phaser.Input.Keyboard.JustDown(this.keys.SPACE)
      ) {
        if (this.hover >= 0) this.activate(this.hover);
      }
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      this.toggleSettings();
    }
  }

  private drawScene(): void {
    const g = this.g;
    g.clear();
    if (this.showSettings) {
      const panelY = 108;
      g.fillStyle(0x1a1a1a, 0.9);
      g.fillRoundedRect(120, panelY, 240, 132, 5);
      g.lineStyle(1, C.fgAlt(0), 0.5);
      g.strokeRoundedRect(120, panelY, 240, 132, 5);
      // 音量滑条:x 190..310,两行
      for (let i = 0; i < 2; i++) {
        const y = panelY + 14 + i * 22;
        g.fillStyle(C.black(2), 1);
        g.fillRect(190, y + 3, 120, 5);
        const v = i === 0 ? settings.sfxVolume : settings.bgmVolume;
        g.fillStyle(C.green(2), 1);
        g.fillRect(190, y + 3, 120 * v, 5);
      }
      return;
    }
    // 菜单项高亮框
    const startY = 120;
    this.items.forEach((_, i) => {
      if (i !== this.hover) return;
      const y = startY + i * ITEM_H;
      g.fillStyle(0x1a1a1a, 0.85);
      g.fillRect(140, y, 200, ITEM_H - 4);
      g.lineStyle(1, C.yellow(0), 0.8);
      g.strokeRect(140, y, 200, ITEM_H - 4);
    });
  }
}

function settingsRowColor(i: number): number {
  if (i === 2) return settings.screenShake ? C.green(0) : C.red(0);
  return settings.damageNumbers ? C.green(0) : C.red(0);
}
