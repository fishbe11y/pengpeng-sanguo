import Phaser from "phaser";
import { hex } from "../content/sanguo/palette";

export const FONT_FAMILY = "Fusion Pixel 8px Monospaced SC";

export interface TextOpts {
  color?: string;
  size?: number;
}

/**
 * 统一像素字体文本:resolution=1 + 整数坐标 + 最近邻过滤。
 * 缺一不可:贴图默认线性过滤,setScale 放大后会出现灰边发糊。
 */
export function makeText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  opts: TextOpts = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, content, {
    fontFamily: `"${FONT_FAMILY}"`,
    fontSize: `${opts.size ?? 8}px`,
    color: opts.color ?? hex(0xdadada),
  });
  t.setResolution(1);
  t.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return t;
}
