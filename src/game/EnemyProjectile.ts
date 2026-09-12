import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import type { Enemy } from "./Enemy";

/** 敌方弹幕:直线飞行,碰到武将造成伤害并消失 */
export class EnemyProjectile {
  x: number;
  y: number;
  dmg: number;
  dead = false;
  radius = 2;
  private life = 0;
  private readonly ttl = 3.5;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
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
    this.dmg = dmg;
    this.gfx = scene.add.graphics().setDepth(4);
  }

  step(dt: number): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life += dt;
    if (this.life > this.ttl) this.dead = true;
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    g.fillStyle(this.color, 1);
    g.fillCircle(this.x, this.y, 2);
    g.fillStyle(C.fg(0), 1);
    g.fillCircle(this.x, this.y, 0.8);
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
