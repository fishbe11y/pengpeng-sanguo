import type Phaser from "phaser";

/**
 * 棋盘格 + 星点背景(对应原作 buy/arena 共用的底纹):
 * 22px 棋盘交错 + 15px 星点阵 + 1px 边框。
 */
export function drawCheckerBackground(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(0);
  g.fillStyle(0x232323, 1);
  for (let i = 0; i < Math.ceil(480 / 22); i++) {
    for (let j = 0; j < Math.ceil(270 / 22); j++) {
      if ((i + j) % 2 === 0) g.fillRect(i * 22, j * 22, 22, 22);
    }
  }
  g.fillStyle(0x2a2a2a, 1);
  for (let x = 0; x < 480; x += 15) {
    for (let y = 0; y < 270; y += 15) {
      g.fillRect(x + 7, y + 7, 1, 1);
    }
  }
  g.lineStyle(1, 0xb0a89f, 0.4);
  g.strokeRect(1, 1, 478, 268);
}
