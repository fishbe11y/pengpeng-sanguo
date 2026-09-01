import type Phaser from "phaser";
import { C, shade } from "../content/sanguo/palette";
import type { CharacterDef } from "../core/types";

/**
 * 武将小头像:圆脸 + 深色描边 + 双眼,蛇头可选三尖金冠。
 * 商店卡片 / 小队面板用,取代看不出含义的纯色方块。
 */
export function drawPortrait(
  g: Phaser.GameObjects.Graphics,
  def: CharacterDef,
  cx: number,
  cy: number,
  d: number,
  leader = false,
): void {
  const ex = Math.round(cx);
  const ey = Math.round(cy);
  g.fillStyle(def.color, 1);
  g.fillEllipse(ex, ey, d, d);
  g.lineStyle(1, shade(def.color, -2), 1);
  g.strokeEllipse(ex, ey, d, d);
  // 双眼(白色,与场上单位一致)
  g.fillStyle(C.fg(0), 1);
  g.fillRect(ex - 2, ey - 1, 1, 2);
  g.fillRect(ex + 1, ey - 1, 1, 2);
  if (leader) {
    const top = ey - Math.round(d / 2);
    g.fillStyle(C.yellow(0), 1);
    g.fillRect(ex - 2, top - 3, 5, 2);
    g.fillRect(ex - 2, top - 4, 1, 1);
    g.fillRect(ex, top - 4, 1, 1);
    g.fillRect(ex + 2, top - 4, 1, 1);
  }
}
