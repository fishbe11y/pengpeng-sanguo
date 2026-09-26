import Phaser from "phaser";
import { CHARACTER_BY_ID } from "../content/sanguo/characters";
import { UI_ICON } from "../content/sanguo/icons";
import { C, hex } from "../content/sanguo/palette";
import { freshRun } from "../core/economy";
import { PathHistory } from "../core/formation";
import { session } from "../core/session";
import { loadSettingsInto, saveSettings, settings } from "../core/settings";
import { Unit } from "../game/Unit";
import { BGM_TRACK_NAMES, applyVolumes, setBgmTrack, sfx } from "../game/audio";
import { drawCheckerBackground } from "../game/background";
import { GamepadNav } from "../game/gamepad";
import { makeText } from "../game/text";
import { circleReveal, circleTransition } from "../game/transition";
import { platform } from "../platform";

/** 设置行标签 → 图标 key */
const SETTING_ICON: Record<string, string> = {
  音效: UI_ICON.sfx,
  音乐: UI_ICON.bgm,
  震屏: UI_ICON.shake,
  伤害数字: UI_ICON.dmgnum,
  曲目: UI_ICON.track,
};

// 排版:标题区 22..84;菜单面板 92..186(居中 180 宽);底部留操作提示与记录
const MENU = { x: 210, y: 137, w: 220, itemH: 34 };
const SETTINGS = { x: 160, y: 125, w: 320, h: 190, sliderX: 240, sliderW: 160 };

/** 主菜单:标题 + 继续/新开/设置;设置含音量滑条与震屏/伤害数字开关 */
export class MenuScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private items: { label: string; action: () => void }[] = [];
  private hover = 0;
  private showSettings = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private menuTexts: Phaser.GameObjects.Text[] = [];
  private settingsTexts: Phaser.GameObjects.Text[] = [];
  private settingsImgs: Phaser.GameObjects.Image[] = [];
  /** 手柄边沿导航 */
  private gp = new GamepadNav();
  /** 设置面板手柄焦点行 0..5(0/1 滑条 2/3 开关 4 曲目 5 返回;-1 未用) */
  private gpCursor = -1;

  // 背景游走的武将蛇(与商店一致的点睛细节):只在下部条带走,不穿菜单
  private preview: Unit[] = [];
  private previewPath = new PathHistory();
  private previewTarget = { x: 320, y: 270 };
  private previewTimer = 0;

  constructor() {
    super("menu");
  }

  create(): void {
    loadSettingsInto();
    platform.setRichPresence("主菜单");
    this.g = this.add.graphics().setDepth(1);
    drawCheckerBackground(this);
    this.buildPreview();

    // 标题区
    makeText(this, 320, 69, "碰碰三国", { color: hex(C.fg(0)) })
      .setOrigin(0.5, 0)
      .setScale(4)
      .setDepth(5);
    makeText(this, 320, 115, "武将结阵 · 讨伐黄巾", { color: hex(C.fgAlt(0)) })
      .setOrigin(0.5, 0)
      .setDepth(5);
    const best = platform.loadProgress()?.bestWave ?? 0;
    if (best > 0) {
      makeText(this, 634, 6, `最远 第 ${best} 关`, { color: hex(C.fgAlt(0)) })
        .setOrigin(1, 0)
        .setDepth(5)
        .setAlpha(0.8);
    }

    this.rebuildItems();
    this.rebuildMenuUi();

    // 底部操作提示
    makeText(this, 320, 352, "↑↓/十字键 选择 · Enter/A 确认 · 鼠标点击", {
      color: hex(C.fgAlt(0)),
    })
      .setOrigin(0.5)
      .setDepth(5)
      .setAlpha(0.55);

    // 菜单与设置面板共用指针判定,设置展开时菜单不响应
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      const h = this.showSettings ? -1 : this.itemAt(p.x, p.y);
      if (h !== this.hover) {
        this.hover = h;
        this.rebuildMenuUi();
      }
    });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.showSettings) {
        this.handleSettingsClick(p.x, p.y);
      } else {
        const i = this.itemAt(p.x, p.y);
        if (i >= 0) this.activate(i);
      }
    });
    this.keys = this.input.keyboard!.addKeys("UP,W,DOWN,S,ENTER,SPACE,ESC") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;

    circleReveal(this, 320, 180);
  }

  private hasSave(): boolean {
    return platform.loadRun() !== null;
  }

  private rebuildItems(): void {
    this.items = [];
    if (this.hasSave()) {
      this.items.push({ label: "继 续", action: () => this.enterShop(false) });
    }
    this.items.push({ label: "新 的 征 程", action: () => this.enterShop(true) });
    this.items.push({ label: "设 置", action: () => this.toggleSettings() });
    this.hover = Math.min(this.hover, this.items.length - 1);
  }

  private itemAt(x: number, y: number): number {
    for (let i = 0; i < this.items.length; i++) {
      const iy = MENU.y + 8 + i * MENU.itemH;
      if (x >= MENU.x && x <= MENU.x + MENU.w && y >= iy && y < iy + MENU.itemH - 4) {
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
      platform.clearRun();
      session.run = freshRun();
    } else {
      session.run = platform.loadRun() ?? freshRun();
    }
    circleTransition(this, 320, 180, () => this.scene.start("shop"));
  }

  private toggleSettings(): void {
    sfx("ui");
    this.showSettings = !this.showSettings;
    this.gpCursor = -1;
    this.rebuildMenuUi();
  }

  /** 设置行激活(手柄 A 或点击);行 0/1 是滑条,交给左右调,不在本方法 */
  private activateSettingsRow(row: number): void {
    if (row === 2 || row === 3) {
      const key = row === 2 ? "screenShake" : "damageNumbers";
      settings[key] = !settings[key];
      saveSettings();
      applyVolumes();
      this.rebuildMenuUi();
    } else if (row === 4) {
      settings.bgmTrack = (settings.bgmTrack + 1) % BGM_TRACK_NAMES.length;
      saveSettings();
      setBgmTrack();
      this.rebuildMenuUi();
    } else if (row === 5) {
      this.toggleSettings();
    } else {
      return;
    }
    sfx("ui");
  }

  /** 设置面板交互:两条音量滑条 + 两个开关;ESC/返回关闭 */
  private handleSettingsClick(x: number, y: number): void {
    const top = SETTINGS.y + 8;
    if (x < SETTINGS.x || x > SETTINGS.x + SETTINGS.w) return;
    // 音量滑条行
    for (const [row, key] of [
      [0, "sfxVolume"],
      [1, "bgmVolume"],
    ] as const) {
      const sy = top + row * 30;
      if (y >= sy - 7 && y <= sy + 9) {
        settings[key] = Math.min(1, Math.max(0, (x - SETTINGS.sliderX) / SETTINGS.sliderW));
        saveSettings();
        applyVolumes();
        this.rebuildMenuUi();
        return;
      }
    }
    // 开关行(与手柄 A 共用动作)
    const toggleRow =
      y >= top + 2 * 30 - 8 && y <= top + 2 * 30 + 10
        ? 2
        : y >= top + 3 * 30 - 8 && y <= top + 3 * 30 + 10
          ? 3
          : -1;
    if (toggleRow >= 0) {
      this.activateSettingsRow(toggleRow);
      return;
    }
    // 曲目行:点击循环切换内置曲目
    const trackY = top + 4 * 30;
    if (y >= trackY - 8 && y <= trackY + 10) {
      this.activateSettingsRow(4);
      return;
    }
    const backY = top + 5 * 30 + 6;
    if (y >= backY && y < backY + 20) {
      this.activateSettingsRow(5);
    }
  }

  private rebuildMenuUi(): void {
    for (const t of this.menuTexts) t.destroy();
    for (const t of this.settingsTexts) t.destroy();
    for (const img of this.settingsImgs) img.destroy();
    this.menuTexts = [];
    this.settingsTexts = [];
    this.settingsImgs = [];
    if (!this.showSettings) {
      for (const u of this.preview) u.depth = 2;
      this.items.forEach((item, i) => {
        const y = MENU.y + 8 + i * MENU.itemH;
        this.menuTexts.push(
          makeText(this, MENU.x + 26, y + 9, item.label, {
            color: hex(i === this.hover ? C.yellow(0) : C.fg(0)),
          })
            .setOrigin(0, 0)
            .setDepth(6),
        );
      });
    } else {
      for (const u of this.preview) u.depth = 0; // 设置展开时蛇压到面板底下
      const top = SETTINGS.y + 8;
      const rows: { label: string; value: () => string; color: number }[] = [
        { label: "音效", value: () => `${Math.round(settings.sfxVolume * 100)}`, color: C.fgAlt(0) },
        { label: "音乐", value: () => `${Math.round(settings.bgmVolume * 100)}`, color: C.fgAlt(0) },
        {
          label: "震屏",
          value: () => (settings.screenShake ? "开" : "关"),
          color: settings.screenShake ? C.green(0) : C.red(0),
        },
        {
          label: "伤害数字",
          value: () => (settings.damageNumbers ? "开" : "关"),
          color: settings.damageNumbers ? C.green(0) : C.red(0),
        },
        {
          label: "曲目",
          value: () => BGM_TRACK_NAMES[settings.bgmTrack % BGM_TRACK_NAMES.length] ?? "出征",
          color: C.blue(0),
        },
      ];
      rows.forEach((row, i) => {
        const y = top + i * 30;
        const iconKey = SETTING_ICON[row.label];
        if (iconKey) {
          this.settingsImgs.push(
            this.add
              .image(SETTINGS.x + 8, y + 4, iconKey)
              .setDisplaySize(8, 8)
              .setDepth(6),
          );
        }
        const focused = i === this.gpCursor;
        this.settingsTexts.push(
          makeText(this, SETTINGS.x + 16, y, row.label, {
            color: hex(focused ? C.yellow(0) : C.fg(0)),
          }).setDepth(6),
        );
        this.settingsTexts.push(
          makeText(this, SETTINGS.sliderX + SETTINGS.sliderW + 8, y, row.value(), {
            color: hex(row.color),
          }).setDepth(6),
        );
      });
      this.settingsTexts.push(
        makeText(this, 320, top + 5 * 30 + 6, "返 回", {
          color: hex(this.gpCursor === 5 ? C.yellow(0) : C.fgAlt(0)),
        })
          .setOrigin(0.5, 0)
          .setDepth(6),
      );
    }
    this.drawScene();
  }

  private buildPreview(): void {
    this.preview = Object.values(CHARACTER_BY_ID).map((def, i) => new Unit(this, def, 320 - i * 22, 270, 1));
    for (const u of this.preview) u.depth = 2;
    this.previewPath.push({ x: 320, y: 270 });
  }

  private updatePreview(dt: number): void {
    if (this.preview.length === 0) return;
    const leader = this.preview[0];
    this.previewTimer -= dt;
    const dx = this.previewTarget.x - leader.x;
    const dy = this.previewTarget.y - leader.y;
    const d = Math.hypot(dx, dy);
    if (d < 12 || this.previewTimer <= 0) {
      // 只在底部条带走,不穿标题与面板
      this.previewTarget = { x: 50 + Math.random() * 540, y: 245 + Math.random() * 55 };
      this.previewTimer = 2 + Math.random() * 3;
    } else {
      leader.x += (dx / d) * 42 * dt;
      leader.y += (dy / d) * 42 * dt;
    }
    this.previewPath.push({ x: leader.x, y: leader.y });
    for (let i = 1; i < this.preview.length; i++) {
      const u = this.preview[i];
      const target = this.previewPath.sample(i * 22);
      const f = Math.min(1, dt * 10);
      u.x += (target.x - u.x) * f;
      u.y += (target.y - u.y) * f;
    }
    for (const u of this.preview) u.draw();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    this.updatePreview(dt);
    // 手柄:十字键/左摇杆移动焦点,A 确认,B 返回(与键盘/鼠标共用 hover 与动作)
    const pad = this.input.gamepad?.getPad(0) ?? null;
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
        this.activate(this.hover);
      }
      const v = this.gp.vertical(pad);
      if (v !== 0) {
        this.hover = (this.hover + v + this.items.length) % this.items.length;
        this.gpCursor = -1;
        this.rebuildMenuUi();
      }
      if (this.gp.pressed(pad, 0)) this.activate(this.hover);
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      this.toggleSettings();
    } else {
      const rows = 6; // 音效/音乐/震屏/伤害数字/曲目/返回
      const v = this.gp.vertical(pad);
      if (v !== 0) {
        this.gpCursor = this.gpCursor < 0 ? 0 : (this.gpCursor + v + rows) % rows;
        this.rebuildMenuUi();
      }
      if (this.gp.pressed(pad, 1)) {
        this.toggleSettings();
        return;
      }
      const h = this.gp.horizontal(pad);
      if (h !== 0 && (this.gpCursor === 0 || this.gpCursor === 1)) {
        const key = this.gpCursor === 0 ? "sfxVolume" : "bgmVolume";
        settings[key] = Math.min(1, Math.max(0, settings[key] + h * 0.1));
        saveSettings();
        applyVolumes();
        this.rebuildMenuUi();
      }
      if (this.gp.pressed(pad, 0)) {
        this.activateSettingsRow(this.gpCursor < 0 ? 0 : this.gpCursor);
      }
    }
  }

  private drawScene(): void {
    const g = this.g;
    g.clear();
    if (this.showSettings) {
      g.fillStyle(0x1a1a1a, 0.92);
      g.fillRoundedRect(SETTINGS.x, SETTINGS.y, SETTINGS.w, SETTINGS.h, 5);
      g.lineStyle(1, C.fgAlt(0), 0.5);
      g.strokeRoundedRect(SETTINGS.x, SETTINGS.y, SETTINGS.w, SETTINGS.h, 5);
      const top = SETTINGS.y + 8;
      for (let i = 0; i < 2; i++) {
        const y = top + i * 30;
        g.fillStyle(C.black(2), 1);
        g.fillRect(SETTINGS.sliderX, y + 3, SETTINGS.sliderW, 6);
        const v = i === 0 ? settings.sfxVolume : settings.bgmVolume;
        g.fillStyle(C.green(2), 1);
        g.fillRect(SETTINGS.sliderX, y + 3, SETTINGS.sliderW * v, 6);
      }
      // 分隔线:开关区与返回之间
      g.lineStyle(1, C.fgAlt(0), 0.25);
      g.lineBetween(SETTINGS.x + 14, top + 5 * 30 - 2, SETTINGS.x + SETTINGS.w - 14, top + 5 * 30 - 2);
      return;
    }
    // 菜单面板
    const h = this.items.length * MENU.itemH + 8;
    g.fillStyle(0x1a1a1a, 0.92);
    g.fillRoundedRect(MENU.x, MENU.y, MENU.w, h, 5);
    g.lineStyle(1, C.fgAlt(0), 0.5);
    g.strokeRoundedRect(MENU.x, MENU.y, MENU.w, h, 5);
    // 选中项:左侧黄色指针三角
    if (this.hover >= 0 && this.hover < this.items.length) {
      const iy = MENU.y + 8 + this.hover * MENU.itemH;
      const cy = iy + MENU.itemH / 2 - 2;
      g.fillStyle(C.yellow(0), 1);
      g.fillTriangle(MENU.x + 10, cy - 3, MENU.x + 10, cy + 3, MENU.x + 16, cy);
    }
  }
}
