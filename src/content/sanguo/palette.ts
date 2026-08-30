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
};

/** 0xrrggbb → '#rrggbb'(Phaser Text 用) */
export function hex(n: number): string {
  return `#${n.toString(16).padStart(6, "0")}`;
}
