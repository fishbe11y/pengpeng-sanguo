import Phaser from "phaser";
import { hex } from "../content/sanguo/palette";

export const FONT_FAMILY = "Fusion Pixel 8px Monospaced SC";

export interface TextOpts {
  color?: string;
  size?: number;
}

/**
 * 字体发糊的根源:浏览器画布渲染文字永远开着抗锯齿,像素字体的笔画边缘
 * 会被描上半透明灰像素,整数放大后灰边跟着放大。这里把文字纹理的 alpha
 * 阈值化(只留透明/不透明两级),恢复纯像素笔画。
 */
function pixelate(t: Phaser.GameObjects.Text): void {
  const canvas = t.canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    d[i] = d[i] < 140 ? 0 : 255;
  }
  ctx.putImageData(img, 0, 0);
  if (t.texture instanceof Phaser.Textures.CanvasTexture) t.texture.refresh();
}

/**
 * 统一像素字体文本:resolution=1 + 整数坐标 + 最近邻过滤 + alpha 阈值化。
 * 会触发重绘的方法(setText/setColor/setStyle...)包一层,每次重绘后重新阈值化;
 * 内容与上次相同则跳过,保证每帧刷新 UI 时不产生开销。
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
  // 注意:不要调用 texture.setFilter(NEAREST)。Phaser 3.90 的 setTextureFilter
  // 把 0(LINEAR)/1(NEAREST) 与 FilterMode 枚举(NEAREST=0/LINEAR=1)弄反了,
  // 传 NEAREST 实际会设置 gl.LINEAR,把文字糊掉。antialias:false 时每次
  // 纹理刷新都会自动设回 gl.NEAREST,无需干预。
  pixelate(t);

  const rec = t as unknown as Record<string, unknown>;
  let lastText = content;
  let lastColor = opts.color ?? hex(0xdadada);

  const rawSetText = t.setText.bind(t);
  rec.setText = (v: string | string[]) => {
    const s = Array.isArray(v) ? v.join("\n") : v;
    if (s !== lastText) {
      lastText = s;
      rawSetText(v);
      pixelate(t);
    }
    return t;
  };
  const rawSetColor = t.setColor.bind(t);
  rec.setColor = (c: string) => {
    if (c !== lastColor) {
      lastColor = c;
      rawSetColor(c);
      pixelate(t);
    }
    return t;
  };
  const rawSetStyle = t.setStyle.bind(t);
  rec.setStyle = (style: object) => {
    rawSetStyle(style);
    pixelate(t);
    return t;
  };
  return t;
}
