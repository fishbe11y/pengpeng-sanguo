import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";

export interface ProjectileOpts {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  color: number;
  /** 有值时命中触发范围伤害 */
  aoe?: number;
  ttl?: number;
}

export class Projectile {
  x: number;
  y: number;
  dead = false;
  private life = 0;
  private readonly ttl: number;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    readonly opts: ProjectileOpts,
  ) {
    this.x = opts.x;
    this.y = opts.y;
    this.ttl = opts.ttl ?? 2.2;
    this.gfx = scene.add.graphics().setDepth(4);
  }

  get radius(): number {
    return this.opts.aoe ? 3 : 2;
  }

  get dmg(): number {
    return this.opts.dmg;
  }

  get vx(): number {
    return this.opts.vx;
  }

  get vy(): number {
    return this.opts.vy;
  }

  get aoe(): number | undefined {
    return this.opts.aoe;
  }

  step(dt: number): void {
    this.x += this.opts.vx * dt;
    this.y += this.opts.vy * dt;
    this.life += dt;
    if (this.life > this.ttl) this.dead = true;
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    // 沿速度反方向拖出彩色尾迹
    const l = Math.hypot(this.opts.vx, this.opts.vy) || 1;
    const tailX = this.x - (this.opts.vx / l) * 7;
    const tailY = this.y - (this.opts.vy / l) * 7;
    g.lineStyle(1, this.opts.color, 0.55);
    g.lineBetween(tailX, tailY, this.x, this.y);
    g.fillStyle(C.fg(0), 1);
    g.fillCircle(this.x, this.y, this.radius);
    g.fillStyle(this.opts.color, 1);
    g.fillCircle(this.x, this.y, this.radius - 1);
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
