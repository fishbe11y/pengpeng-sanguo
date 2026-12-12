import type Phaser from "phaser";
import { C, hex } from "../../content/sanguo/palette";
import { VIEW } from "../../core/view";
import { saveSettings, settings } from "../../platform/settings";
import { sfx, toggleMuted } from "../audio";
import { makeText } from "../text";
import { UI, type UiRect, drawPanel, rectContains } from "../ui";

const PANEL_RECT: UiRect = { x: 160, y: 105, w: 320, h: 160 };
const PAUSE_ROWS = [152, 174, 196] as const;
const ROW_RECTS: readonly UiRect[] = PAUSE_ROWS.map((ry) => ({
  x: PANEL_RECT.x,
  y: ry - 6,
  w: PANEL_RECT.w,
  h: 22,
}));
const RESUME_RECT: UiRect = { x: 200, y: 218, w: 240, h: 20 };
const MENU_RECT: UiRect = { x: 200, y: 240, w: 240, h: 22 };

export interface PauseCallbacks {
  onResume(): void;
  onReturnMenu(): void;
  onSettingsChanged(): void;
}

/**
 * 战斗暂停浮层:绘制与点击热区共享同一组 UiRect。
 */
export class PauseOverlay {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private texts: Phaser.GameObjects.Text[] = [];
  private visible = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cb: PauseCallbacks,
  ) {
    this.gfx = scene.add.graphics().setDepth(30);
  }

  open(): void {
    this.visible = true;
    this.rebuild();
  }

  close(): void {
    this.visible = false;
    this.gfx.clear();
    for (const t of this.texts) t.destroy();
    this.texts = [];
  }

  rebuild(): void {
    for (const t of this.texts) t.destroy();
    this.texts = [];
    this.draw();
    if (!this.visible) return;
    this.texts.push(
      makeText(this.scene, 320, 122, "已 暂 停", { color: hex(C.fg(0)) })
        .setOrigin(0.5)
        .setScale(2)
        .setDepth(31),
    );
    const rows: { label: string; value: string; color: number; y: number }[] = [
      {
        label: "震屏",
        value: settings.screenShake ? "开" : "关",
        color: settings.screenShake ? C.green(0) : C.red(0),
        y: PAUSE_ROWS[0],
      },
      {
        label: "伤害数字",
        value: settings.damageNumbers ? "开" : "关",
        color: settings.damageNumbers ? C.green(0) : C.red(0),
        y: PAUSE_ROWS[1],
      },
      {
        label: "静音",
        value: settings.muted ? "开" : "关",
        color: settings.muted ? C.red(0) : C.green(0),
        y: PAUSE_ROWS[2],
      },
    ];
    for (const row of rows) {
      this.texts.push(makeText(this.scene, 190, row.y, row.label, { color: hex(C.fg(0)) }).setDepth(31));
      this.texts.push(
        makeText(this.scene, 450, row.y, row.value, { color: hex(row.color) })
          .setOrigin(1, 0)
          .setDepth(31),
      );
    }
    this.texts.push(
      makeText(this.scene, 320, 224, "继 续 [ESC/Start]", { color: hex(C.yellow(0)) })
        .setOrigin(0.5)
        .setDepth(31),
    );
    this.texts.push(
      makeText(this.scene, 320, 246, "回主菜单", { color: hex(C.fgAlt(0)) })
        .setOrigin(0.5)
        .setDepth(31),
    );
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    if (!this.visible) return;
    g.fillStyle(0x000000, 0.74);
    g.fillRect(0, 0, VIEW.W, VIEW.H);
    drawPanel(g, PANEL_RECT.x, PANEL_RECT.y, PANEL_RECT.w, PANEL_RECT.h, {
      modal: true,
      borderAlpha: 0.55,
    });
    g.lineStyle(1, UI.color.border, 0.3);
    for (const ry of PAUSE_ROWS) g.lineBetween(180, ry + 13, 460, ry + 13);
  }

  handleClick(x: number, y: number): void {
    if (!this.visible) return;
    if (rectContains(ROW_RECTS[0], x, y)) {
      settings.screenShake = !settings.screenShake;
      saveSettings();
      sfx("ui");
      this.rebuild();
      return;
    }
    if (rectContains(ROW_RECTS[1], x, y)) {
      settings.damageNumbers = !settings.damageNumbers;
      saveSettings();
      sfx("ui");
      this.rebuild();
      return;
    }
    if (rectContains(ROW_RECTS[2], x, y)) {
      toggleMuted();
      sfx("ui");
      this.cb.onSettingsChanged();
      this.rebuild();
      return;
    }
    if (rectContains(RESUME_RECT, x, y)) {
      sfx("ui");
      this.cb.onResume();
      return;
    }
    if (rectContains(MENU_RECT, x, y)) {
      this.close();
      this.cb.onReturnMenu();
    }
  }
}
