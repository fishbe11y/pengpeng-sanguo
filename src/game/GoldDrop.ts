import type Phaser from "phaser";
import { C, shade } from "../content/sanguo/palette";
import type { Unit } from "./Unit";

export class GoldDrop {
  x: number;
  y: number;
  private vx: number;
  private vy: number;
  private ttl = 25;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number, vx: number, vy: number) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.gfx = scene.add.graphics().setDepth(1);
  }

  step(dt: number, leader: Unit | null): "collect" | "expire" | null {
    if (leader) {
      const dx = leader.x - this.x;
      const dy = leader.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 7) return "collect";
      if (d < 16) {
        // 弱磁吸(对齐原作默认 16px;原版大磁铁是 magnetism 被动)
        this.vx += (dx / (d || 1)) * 260 * dt;
        this.vy += (dy / (d || 1)) * 260 * dt;
      }
    }
    const drag = 0.02 ** dt;
    this.vx *= drag;
    this.vy *= drag;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.ttl -= dt;
    if (this.ttl <= 0) return "expire";
    return null;
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    if (this.ttl < 3 && Math.floor(this.ttl * 6) % 2 === 0) g.setAlpha(0.3);
    else g.setAlpha(1);
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(this.x, this.y + 2.5, 4, 2);
    g.fillStyle(shade(C.yellow2(0), -2), 1);
    g.fillCircle(this.x, this.y, 2.5);
    g.fillStyle(C.yellow2(0), 1);
    g.fillCircle(this.x, this.y, 1.7);
    g.fillStyle(C.yellow(0), 1);
    g.fillRect(Math.round(this.x), Math.round(this.y), 1, 1);
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
