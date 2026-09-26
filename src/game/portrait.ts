import type Phaser from "phaser";
import { shade } from "../content/sanguo/palette";
import type { CharacterDef } from "../core/types";
import { drawSigil } from "./heraldry";

/**
 * 武将头像:球体 + 纹章符号层(docs/design-hero-symbols.md)。
 * d≥8 加胡须,d≥12 加全表情(发际/眉/眼/嘴)与挂件;
 * Q 版大头脸效果主要在 d≥12 的大头像上成立。
 */
export function drawPortrait(
  g: Phaser.GameObjects.Graphics,
  def: CharacterDef,
  cx: number,
  cy: number,
  d: number,
  _leader = false,
): void {
  const ex = Math.round(cx);
  const ey = Math.round(cy);
  g.fillStyle(def.color, 1);
  g.fillEllipse(ex, ey, d, d);
  g.lineStyle(1, shade(def.color, -2), 1);
  g.strokeEllipse(ex, ey, d, d);
  drawSigil(g, def, ex, ey, d / 2, { face: d >= 8, full: d >= 12, prop: d >= 12 });
}

/**
 * 圆内字棋子的图形部分(F1,2026-09-26 用户拍板):身份色圆 + 内圈环。
 * 名末字须由调用方以 makeText 叠加(Graphics 画不了文字)。
 * 战斗单位(Unit)/商店卡/英雄栏/拖拽幽灵共用同一形象。
 */
export function drawTokenBase(
  g: Phaser.GameObjects.Graphics,
  def: CharacterDef,
  cx: number,
  cy: number,
  d: number,
): void {
  const r = d / 2;
  g.fillStyle(def.color, 1);
  g.fillCircle(cx, cy, r);
  g.lineStyle(1, shade(def.color, -70), 1);
  g.strokeCircle(cx, cy, Math.max(r - 1.5, 2));
}
