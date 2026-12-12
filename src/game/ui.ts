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
    /**
     * 四级明度秩序(2026-12-10 借鉴青绿山水底色层级):
     * L0 棋盘底(0x110f0c/河界 0x16130f) < L1 常驻面板(panelBg) < L2 交互器物(btnBg/cardBg)
     * < L3 悬停/标签提亮(btnBgHover/cardBgHover/chipBg) < L4 丹金描边与 13 身份色。
     */
    panelBg: 0x1a1611,
    modalBg: 0x15120d,
    btnBg: 0x211c15,
    btnBgHover: 0x2d251b,
    cardBg: 0x241e16,
    cardBgHover: 0x2f271c,
    chipBg: 0x2d251b,
    /**
     * 边框专用色(2026-12-08 深底国风)。
     * 原本边框借用 `dim`(fgAlt 灰),与"次要文字"共用一个常量 —— 两个语义绑死,
     * 改色会连提示行文字一起变。这里拆开:边框走暗金,文字仍用 `dim`。
     */
    border: C.gold(0),
    /** 强强调:印章/选中/出征(朱红,比 danger 的 red 更沉) */
    seal: C.cinnabar(0),
  },
  panel: {
    pad: 6,
    /** 圆角:国风 UI 偏直角(v2 从 5 收到 2),圆角一大就回到 SNKRX 那套观感 */
    radius: 2,
    /** 常驻面板不透明度:盖住棋盘格线并与玄墨底拉开 L1 明度差 */
    alpha: 0.88,
    alphaModal: 0.94,
    borderAlpha: 0.45,
    /** 双线框内框相对外框的内缩(px);0 = 不画内框 */
    inset: 2,
    /** 内框 alpha:比外框更淡,只做层次不抢视线 */
    insetAlpha: 0.2,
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
    radius: 2,
  },
  card: {
    w: 150,
    h: 122,
    radius: 2,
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
 * 信息面板底板:panelBg + 暗金**双线框** + 小圆角。
 * 所有面板(侧栏/英雄栏/菜单/锦囊窗)共用,保证同观感。
 *
 * 双线框(外框 + 内缩 2px 的淡内框)是国风 UI 的经典形制 —— 外框定界、内框做层次;
 * 单框会显得像网页卡片。inset=0 时退化为单框。
 */
export function drawPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { modal?: boolean; borderAlpha?: number } = {},
): void {
  g.fillStyle(
    opts.modal ? UI.color.modalBg : UI.color.panelBg,
    opts.modal ? UI.panel.alphaModal : UI.panel.alpha,
  );
  g.fillRoundedRect(x, y, w, h, UI.panel.radius);
  g.lineStyle(1, UI.color.border, opts.borderAlpha ?? UI.panel.borderAlpha);
  g.strokeRoundedRect(x, y, w, h, UI.panel.radius);
  if (UI.panel.inset > 0) {
    const i = UI.panel.inset;
    g.lineStyle(1, UI.color.border, UI.panel.insetAlpha);
    g.strokeRect(x + i, y + i, w - i * 2, h - i * 2);
  }
}

/** 轻量 Canvas UI 矩形盒模型:绘制与命中检测共用同一对象,杜绝热区与画面错位 */
export interface UiRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function rectFromCenter(cx: number, cy: number, w: number, h: number): UiRect {
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

export function rectContains(r: UiRect, px: number, py: number): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/** 菜单/浮层焦点环形步进 */
export function wrapIndex(cur: number, delta: number, count: number): number {
  if (count <= 0) return -1;
  if (cur < 0) return delta > 0 ? 0 : count - 1;
  return (cur + delta + count) % count;
}
