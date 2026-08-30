import type Phaser from "phaser";
import { C, shade } from "../content/sanguo/palette";
import type { EnemyDef } from "../core/types";

/** 黄巾兵系敌人:矩形本体 + 呼吸蠕动 + 落地阴影 */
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
  private animT = Math.random() * 10;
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
    this.animT += 1 / 60;
    const g = this.gfx;
    g.clear();
    const flash = this.hitFlash > 0;
    // 呼吸蠕动:横纵反向微缩放,让敌群看起来是活的
    const wob = Math.sin(this.animT * 7);
    const w = this.def.w * (1 + 0.07 * wob);
    const h = this.def.h * (1 - 0.07 * wob);
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(this.x, this.y + this.def.h / 2 + 1, this.def.w * 0.9, 3);
    g.fillStyle(flash ? C.fg(0) : this.def.color, 1);
    g.fillRoundedRect(this.x - w / 2, this.y - h / 2, w, h, 2);
    g.lineStyle(1, shade(this.def.color, -2), flash ? 0 : 1);
    g.strokeRoundedRect(this.x - w / 2, this.y - h / 2, w, h, 2);
    g.fillStyle(flash ? C.bg(0) : C.fg(0), 1);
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
