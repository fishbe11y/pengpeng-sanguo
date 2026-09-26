import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";

/**
 * UI 排版规范令牌(docs/design-ui.md 的代码形态)。
 * 尺寸/颜色/间距一律从这里取值,改一处全局生效;不要在场景里写死数字。
 */
export const UI = {
  font: {
    /** 唯一正文字号(12px 原生点阵);强调用 setScale(2) */
    size: 12,
  },
  color: {
    body: C.fg(0),
    dim: C.fgAlt(0),
    accent: C.yellow(0),
    info: C.blue(0),
    danger: C.red(0),
    ok: C.green(0),
    panelBg: 0x1a1a1a,
    cardBg: 0x1c1c1c,
    cardBgHover: 0x232323,
    modalBg: 0x1a1a1a,
  },
  panel: {
    pad: 6,
    radius: 5,
    alpha: 0.55,
    alphaModal: 0.85,
    borderAlpha: 0.35,
  },
  row: {
    height: 22,
  },
  margin: {
    corner: 8,
    gap: 8,
  },
  gap: {
    chip: 5,
  },
  spacing: {
    follow: 26,
  },
  button: {
    w: 130,
    h: 28,
    radius: 4,
  },
  card: {
    w: 150,
    h: 122,
    radius: 5,
  },
  chip: {
    bar: { w: 4, h: 10 },
    boxH: 13,
  },
  token: {
    /** 战斗单位/商店卡棋子直径 */
    heroD: 24,
    /** 英雄栏棋子直径 */
    rowD: 18,
    /** 侧栏/拖拽棋子直径 */
    sideD: 16,
  },
} as const;

/**
 * 信息面板底板:panelBg + 1px 边框 + 圆角。
 * 所有面板(侧栏/英雄栏/菜单/锦囊窗)共用,保证同观感。
 */
export function drawPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { modal?: boolean; borderAlpha?: number } = {},
): void {
  g.fillStyle(UI.color.panelBg, opts.modal ? UI.panel.alphaModal : UI.panel.alpha);
  g.fillRoundedRect(x, y, w, h, UI.panel.radius);
  g.lineStyle(1, UI.color.dim, opts.borderAlpha ?? UI.panel.borderAlpha);
  g.strokeRoundedRect(x, y, w, h, UI.panel.radius);
}
