import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import type { Enemy } from "./Enemy";

export interface ProjectileOpts {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  color: number;
  /** 有值时命中触发范围伤害 */
  aoe?: number;
  /** 穿透:命中后可继续命中后续敌人的次数 */
  pierce?: number;
  /** 追踪:每帧转向最近的敌人(献祭匕) */
  homing?: boolean;
  ttl?: number;
}

export class Projectile {
  x: number;
  y: number;
  dead = false;
  /** 剩余穿透次数 */
  pierceLeft = 0;
  private readonly hitSet = new Set<Enemy>();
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
    this.pierceLeft = opts.pierce ?? 0;
    this.gfx = scene.add.graphics().setDepth(4);
  }

  /** 穿透去重:该敌人本次飞行是否已吃过伤害 */
  alreadyHit(e: Enemy): boolean {
    return this.hitSet.has(e);
  }

  markHit(e: Enemy): void {
    this.hitSet.add(e);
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
