import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import type { Enemy } from "./Enemy";

/** 敌方弹幕:直线飞行,碰到武将造成伤害并消失 */
export class EnemyProjectile {
  x: number;
  y: number;
  /** 上一步坐标:用于线段-圆扫掠碰撞 */
  px: number;
  py: number;
  dmg: number;
  dead = false;
  radius = 2;
  private life = 0;
  private readonly ttl = 3.5;

  constructor(
    x: number,
    y: number,
    readonly vx: number,
    readonly vy: number,
    dmg: number,
    private readonly color: number,
    /** 弹源敌人:仅射手精英的弹幕命中其他敌人时造成 50% 误伤(原版 enemies.lua:1097) */
    readonly source?: Enemy,
  ) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.dmg = dmg;
  }

  step(dt: number): void {
    this.px = this.x;
    this.py = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life += dt;
    if (this.life > this.ttl) this.dead = true;
  }

  /** 绘制到共享弹幕 Graphics 层 */
  draw(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(this.color, 1);
    g.fillCircle(this.x, this.y, 2);
    g.fillStyle(C.fg(0), 1);
    g.fillCircle(this.x, this.y, 0.8);
  }
}
