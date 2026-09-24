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
