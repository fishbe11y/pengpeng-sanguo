import type Phaser from "phaser";
import { VIEW } from "../core/view";

/**
 * 棋盘格 + 星点背景(对应原作 buy/arena 共用的底纹):
 * 22px 棋盘交错 + 15px 星点阵 + 1px 边框,再叠水墨晕染暗角。
 */
export function drawCheckerBackground(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(0);
  g.fillStyle(0x232323, 1);
  for (let i = 0; i < Math.ceil(VIEW.W / 22); i++) {
    for (let j = 0; j < Math.ceil(VIEW.H / 22); j++) {
      if ((i + j) % 2 === 0) g.fillRect(i * 22, j * 22, 22, 22);
    }
  }
  g.fillStyle(0x2a2a2a, 1);
  for (let x = 0; x < VIEW.W; x += 15) {
    for (let y = 0; y < VIEW.H; y += 15) {
      g.fillRect(x + 7, y + 7, 1, 1);
    }
  }
  g.lineStyle(1, 0xb0a89f, 0.4);
  g.strokeRect(1, 1, VIEW.W - 2, VIEW.H - 2);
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
