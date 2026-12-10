import type Phaser from "phaser";
import { VIEW } from "../core/view";

/**
 * 国风棋盘底(深底国风,2026-12-08)——三个场景共用。
 *
 * 取代移植自 SNKRX 的 22px 交错棋盘格 + 15px 星点(那套接过来后与国风 UI 不搭)。
 * 只取"在棋盘上"的感觉,不做真象棋规则:战场是全屏自由移动,没有格子概念,
 * 所以画成装饰性线框 —— 横竖线 + 正中河界带(竖线在带内断开)+ 双层边框。
 *
 * 配色走暗金/暖黑:底压暗让彩色单位跳出来,线用低 alpha 铜色,避免与单位抢对比。
 */

/** 格边长(px):640×360 下正好 16×9 格,整除无余边 */
const CELL = 40;
/** 河界带所在行(0 起算;9 行里的正中一行) */
const RIVER_ROW = 4;

export const BOARD_COLOR = {
  /** L0 底(最沉):玄墨暖黑,借鉴青绿山水"底色沉下去",把前景面板与 13 色棋子彻底托出 */
  base: 0x110f0c,
  /** L0+ 河界带:仅比底高约 4 点明度,靠微弱明度差与断竖线识读,不抢牌面与单位 */
  river: 0x16130f,
  /** 棋盘线:低饱和古铜色 */
  line: 0x8a7355,
  /** 外框:暗金定界 */
  frame: 0x9c8259,
} as const;

const ALPHA = {
  /** 棋盘线压沉,保证半透明面板与弹幕文字零干扰 */
  line: 0.1,
  /** 河界带上下边线略提,维持棋盘骨相 */
  riverEdge: 0.19,
  frameOuter: 0.42,
  frameInner: 0.16,
};

export function drawBoardBackground(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(0);

  // 底
  g.fillStyle(BOARD_COLOR.base, 1);
  g.fillRect(0, 0, VIEW.W, VIEW.H);

  // 河界带(正中一行)
  const riverY = RIVER_ROW * CELL;
  g.fillStyle(BOARD_COLOR.river, 1);
  g.fillRect(0, riverY, VIEW.W, CELL);

  // 横线:整行贯穿
  for (let y = 0; y <= VIEW.H; y += CELL) {
    const edge = y === riverY || y === riverY + CELL;
    g.fillStyle(BOARD_COLOR.line, edge ? ALPHA.riverEdge : ALPHA.line);
    g.fillRect(0, y, VIEW.W, 1);
  }

  // 竖线:在河界带内断开(真象棋盘如此,一眼能认出是棋盘)
  g.fillStyle(BOARD_COLOR.line, ALPHA.line);
  for (let x = 0; x <= VIEW.W; x += CELL) {
    g.fillRect(x, 0, 1, riverY);
    g.fillRect(x, riverY + CELL, 1, VIEW.H - riverY - CELL);
  }

  // 双层边框(棋盘外框)
  g.fillStyle(BOARD_COLOR.frame, ALPHA.frameOuter);
  g.fillRect(1, 1, VIEW.W - 2, 1);
  g.fillRect(1, VIEW.H - 2, VIEW.W - 2, 1);
  g.fillRect(1, 1, 1, VIEW.H - 2);
  g.fillRect(VIEW.W - 2, 1, 1, VIEW.H - 2);
  g.fillStyle(BOARD_COLOR.frame, ALPHA.frameInner);
  g.fillRect(4, 4, VIEW.W - 8, 1);
  g.fillRect(4, VIEW.H - 5, VIEW.W - 8, 1);
  g.fillRect(4, 4, 1, VIEW.H - 8);
  g.fillRect(VIEW.W - 5, 4, 1, VIEW.H - 8);

  drawInkVignette(scene);
}

/**
 * 水墨晕染暗角:6px 网格按到画布中心距离分档压暗(确定式抖动,无随机),
 * 近似宣纸边缘的墨晕;粒子单位是像素块而非平滑渐变,与像素风自洽。
 * 深度 0.5 夹在底纹(0)与全部 UI/单位(≥1)之间。
 */
function drawInkVignette(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(0.5);
  const cell = 6;
  const maxDist = Math.hypot(VIEW.W / 2, VIEW.H / 2);
  for (let x = 0; x < VIEW.W; x += cell) {
    for (let y = 0; y < VIEW.H; y += cell) {
      // 取格子中心,归一化距离 0(中心)~1(角落)
      const d = Math.hypot(x + cell / 2 - VIEW.W / 2, y + cell / 2 - VIEW.H / 2) / maxDist;
      const alpha = d > 0.96 ? 0.22 : d > 0.86 ? 0.15 : d > 0.72 ? 0.08 : d > 0.55 ? 0.04 : 0;
      if (alpha > 0) {
        g.fillStyle(0x000000, alpha);
        g.fillRect(x, y, cell, cell);
      }
    }
  }
  // 四角墨渍:两格错位加深,晕开感
  const corners: [number, number][] = [
    [0, 0],
    [VIEW.W - cell * 3, 0],
    [0, VIEW.H - cell * 3],
    [VIEW.W - cell * 3, VIEW.H - cell * 3],
  ];
  for (const [x, y] of corners) {
    g.fillStyle(0x000000, 0.1);
    g.fillRect(x + cell, y + cell, cell * 2, cell * 2);
  }
}
