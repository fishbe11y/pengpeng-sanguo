import Phaser from "phaser";
import { hex } from "../content/sanguo/palette";

export const FONT_FAMILY = "Fusion Pixel 12px Monospaced SC";

/** 像素字体设计栅格:文字必须用这个尺寸(或整数倍)渲染才对齐像素点阵。
 *  8px 最有像素味但汉字难认,12px 最易读但点阵感弱;
 *  三档都在 index.html 注册了 @font-face,切换只需改这两个常量 */
export const FONT_SIZE = 12;

/**
 * 点阵档位 → 字族名。**关键**:每一档点阵字体是独立设计的字形,不是同一套字形的缩放。
 * 用 12px 字族去渲染 fontSize=10px 会发生 0.83 倍非整数缩放,笔画被抽稀;
 * 再经 pixelate() 的 alpha 阈值化,残缺笔画直接被砍成透明 —— 这就是历史上
 * "兵"字缺笔画、10px 侧栏字发虚的根因(2026-12-08 修复)。
 * 档位不在表内时回退到 12px 字族。
 */
const FAMILY_BY_SIZE: Record<number, string> = {
  8: "Fusion Pixel 8px Monospaced SC",
  10: "Fusion Pixel 10px Monospaced SC",
  12: FONT_FAMILY,
};

/** 全部点阵档位(BootScene 预加载用,漏加载会静默回退到系统字体) */
export const FONT_SIZES = Object.keys(FAMILY_BY_SIZE).map(Number);

/** 按字号取对应点阵字族;未知档位回退 12px */
export function familyFor(size: number): string {
  return FAMILY_BY_SIZE[size] ?? FONT_FAMILY;
}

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
  const size = opts.size ?? FONT_SIZE;
  const t = scene.add.text(x, y, content, {
    fontFamily: `"${familyFor(size)}"`,
    fontSize: `${size}px`,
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

const BREAK_AFTER = "：:、，,;；";

/** 超宽时按实测像素宽度折行(居中);溢出时优先在最后一个标点处断 */
export function wrapText(t: Phaser.GameObjects.Text, maxW: number): void {
  t.setAlign("center");
  if (t.width <= maxW) return;
  const lines: string[] = [];
  let cur = "";
  for (const ch of Array.from(t.text)) {
    const cand = cur + ch;
    t.setText(cand);
    if (t.width > maxW && cur) {
      const p = Math.max(...Array.from(BREAK_AFTER).map((c) => cur.lastIndexOf(c)));
      if (p > 0 && p < cur.length - 1) {
        lines.push(cur.slice(0, p + 1));
        cur = cur.slice(p + 1) + ch;
      } else {
        lines.push(cur);
        cur = ch;
      }
    } else {
      cur = cand;
    }
  }
  if (cur) lines.push(cur);
  t.setText(lines.join("\n"));
}
