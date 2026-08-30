import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import type { EnemyDef } from "../core/types";

/** 黄巾兵系敌人:矩形本体(风格对齐 SNKRX enemies.lua 的 Seeker 绘制) */
export class Enemy {
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  kx = 0;
  ky = 0;
  hitFlash = 0;
  attackCd = 0;
  dead = false;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    readonly def: EnemyDef,
    x: number,
    y: number,
    hpScale = 1,
  ) {
    this.hp = Math.round(def.hp * hpScale);
    this.maxHp = this.hp;
    this.x = x;
    this.y = y;
    this.gfx = scene.add.graphics().setDepth(2);
  }

  get radius(): number {
    return this.def.radius;
  }

  get alive(): boolean {
    return !this.dead && this.hp > 0;
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    const flash = this.hitFlash > 0;
    g.fillStyle(flash ? C.fg(0) : this.def.color, 1);
    g.fillRoundedRect(this.x - this.def.w / 2, this.y - this.def.h / 2, this.def.w, this.def.h, 2);
    g.fillStyle(C.fg(0), 1);
    g.fillRect(Math.round(this.x) - 2, Math.round(this.y) - 1, 1, 1);
    g.fillRect(Math.round(this.x) + 2, Math.round(this.y) - 1, 1, 1);
    if (this.hp < this.maxHp) {
      g.fillStyle(C.black(2), 1);
      g.fillRect(this.x - this.def.w / 2, this.y - this.def.h / 2 - 3, this.def.w, 1);
      g.fillStyle(C.red(2), 1);
      g.fillRect(
        this.x - this.def.w / 2,
        this.y - this.def.h / 2 - 3,
        this.def.w * (this.hp / this.maxHp),
        1,
      );
    }
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
