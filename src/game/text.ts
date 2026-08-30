import type Phaser from "phaser";
import { hex } from "../content/sanguo/palette";

export const FONT_FAMILY = "Fusion Pixel 8px Monospaced SC";

export interface TextOpts {
  color?: string;
  size?: number;
}

/** 统一像素字体文本;resolution=1 + 整数坐标保证 8px 像素字的锐利 */
export function makeText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  opts: TextOpts = {},
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, content, {
      fontFamily: `"${FONT_FAMILY}"`,
      fontSize: `${opts.size ?? 8}px`,
      color: opts.color ?? hex(0xdadada),
    })
    .setResolution(1);
}
