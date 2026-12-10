/**
 * 调色板移植自 SNKRX shared.lua:3-24(MIT License,见 LICENSES/SNKRX-MIT.txt)。
 * ColorRamp:基础色沿明度坡道偏移,i>0 变亮、i<0 变暗,步长 0.025。
 */
function channelLerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

export function shade(base: number, i: number, step = 0.025): number {
  const t = Math.min(1, Math.abs(i) * step);
  const target = i >= 0 ? 255 : 0;
  const r = (base >> 16) & 0xff;
  const g = (base >> 8) & 0xff;
  const b = base & 0xff;
  return (channelLerp(r, target, t) << 16) | (channelLerp(g, target, t) << 8) | channelLerp(b, target, t);
}

export type Ramp = (i: number) => number;

const ramp =
  (base: number): Ramp =>
  (i) =>
    shade(base, i);

export const C = {
  white: ramp(0xffffff),
  black: ramp(0x000000),
  bg: ramp(0x303030),
  /** 棋盘格交错色,对应原作 bg_off */
  bgOff: 0x2e2e2e,
  fg: ramp(0xdadada),
  fgAlt: ramp(0xb0a89f),
  yellow: ramp(0xfacf00),
  orange: ramp(0xf07021),
  blue: ramp(0x019bd6),
  green: ramp(0x8bbf40),
  red: ramp(0xe91d39),
  purple: ramp(0x8e559e),
  blue2: ramp(0x4778ba),
  yellow2: ramp(0xf59f10),
  /**
   * 国风 UI 专用色(2026-12-08 深底国风)。
   * 与上面 SNKRX 移植的 13 色并列而非替换:那 13 色承担**单位/敌人/职业**的身份色,
   * 动它们会波及全部玩法可读性;这里只管 UI 边框与印章强调。
   */
  /** 暗金:UI 边框/描边(原借用 fgAlt 灰) */
  gold: ramp(0xc9a25e),
  /** 朱红:印章/选中/出征等强强调(比 red 更沉,压得住暗金) */
  cinnabar: ramp(0xc8372d),
};

/** 0xrrggbb → '#rrggbb'(Phaser Text 用) */
export function hex(n: number): string {
  return `#${n.toString(16).padStart(6, "0")}`;
}

/** 两个颜色的 50/50 RGB 混合(双职业球体色用) */
export function mix(a: number, b: number): number {
  const r = Math.round(((a >> 16) & 0xff) + ((b >> 16) & 0xff)) >> 1;
  const g = Math.round(((a >> 8) & 0xff) + ((b >> 8) & 0xff)) >> 1;
  const bl = Math.round((a & 0xff) + (b & 0xff)) >> 1;
  return (r << 16) | (g << 8) | bl;
}

/**
 * 圆内字颜色按圆底亮度自动选(F1 棋子用):亮底(白/黄圆)用墨字,暗底用米白字;
 * 蛇首在暗底用黄字、亮底用朱红字区分。纯函数,便于 Vitest 覆盖。
 */
export function luminance(rgb: number): number {
  return 0.299 * ((rgb >> 16) & 255) + 0.587 * ((rgb >> 8) & 255) + 0.114 * (rgb & 255);
}

export function tokenCharColor(base: number, leader: boolean): string {
  const light = luminance(base) > 165;
  if (leader) return light ? hex(C.red(2)) : hex(C.yellow(0));
  return light ? hex(C.black(2)) : hex(C.fg(0));
}
