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
  /** 螺旋:角速度 rad/s,飞行中持续旋转速度矢量(周瑜) */
  spin?: number;
  ttl?: number;
}

export class Projectile {
  x: number;
  y: number;
  /** 上一步坐标:用于线段-圆扫掠碰撞,防止高弹速穿模 */
  px: number;
  py: number;
  dead = false;
  /** 剩余穿透次数 */
  pierceLeft = 0;
  private readonly hitSet = new Set<Enemy>();
  private life = 0;
  private readonly ttl: number;
  /** 当前速度(spin 旋转 / 追踪转向都会改写,与 opts 初值解耦) */
  private curVx: number;
  private curVy: number;

  constructor(readonly opts: ProjectileOpts) {
    this.x = opts.x;
    this.y = opts.y;
    this.px = opts.x;
    this.py = opts.y;
    this.curVx = opts.vx;
    this.curVy = opts.vy;
    this.ttl = opts.ttl ?? 2.2;
    this.pierceLeft = opts.pierce ?? 0;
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
    return this.curVx;
  }

  set vx(v: number) {
    this.curVx = v;
  }

  get vy(): number {
    return this.curVy;
  }

  set vy(v: number) {
    this.curVy = v;
  }

  get aoe(): number | undefined {
    return this.opts.aoe;
  }

  step(dt: number): void {
    this.px = this.x;
    this.py = this.y;
    if (this.opts.spin) {
      // 螺旋轨迹:速度矢量按角速度旋转
      const a = this.opts.spin * dt;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const vx = this.curVx * cos - this.curVy * sin;
      this.curVy = this.curVx * sin + this.curVy * cos;
      this.curVx = vx;
    }
    this.x += this.curVx * dt;
    this.y += this.curVy * dt;
    this.life += dt;
    if (this.life > this.ttl) this.dead = true;
  }

  /** 绘制到共享弹幕 Graphics 层(避免每颗子弹单独建 Graphics 打断批处理) */
  draw(g: Phaser.GameObjects.Graphics): void {
    // 沿当前速度反方向拖出彩色尾迹
    const l = Math.hypot(this.curVx, this.curVy) || 1;
    const tailX = this.x - (this.curVx / l) * 7;
    const tailY = this.y - (this.curVy / l) * 7;
    g.lineStyle(1, this.opts.color, 0.55);
    g.lineBetween(tailX, tailY, this.x, this.y);
    g.fillStyle(C.fg(0), 1);
    g.fillCircle(this.x, this.y, this.radius);
    g.fillStyle(this.opts.color, 1);
    g.fillCircle(this.x, this.y, this.radius - 1);
  }
}
