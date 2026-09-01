import type Phaser from "phaser";
import { C, shade } from "../content/sanguo/palette";
import type { EnemyDef } from "../core/types";

/**
 * 黄巾兵系敌人:灰白有机 blob(衬托彩色单位,对齐原作 Seeker 观感),
 * 呼吸蠕动 + 眼睛看向移动目标 + 落地阴影。
 */
export class Enemy {
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  kx = 0;
  ky = 0;
  hitFlash = 0;
  attackCd = 0;
  /** 受击后头顶血条显示 2 秒(对齐原作 show_hp) */
  showHpT = 0;
  dead = false;
  /** 移动方向(场景每步写入),眼睛看向这里 */
  lookX = 0;
  lookY = 0;
  // 蠕动/wander 相位(场景 wander 抖动也会读)
  animT = Math.random() * 10;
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
    const r = this.def.radius * (1 + 0.06 * Math.sin(this.animT * 6));
    // 双层软影子(接地感)
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(this.x, this.y + this.def.radius * 0.85 + 2, r * 2.1, 4);
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(this.x, this.y + this.def.radius * 0.85 + 1, r * 1.4, 3);
    // blob 主体:主圆 + 两个错位圆,产生生物感
    const body = flash ? C.fg(0) : this.def.color;
    const lumpA = this.animT * 1.7;
    g.fillStyle(body, 1);
    g.fillCircle(this.x, this.y, r);
    g.fillCircle(this.x + Math.cos(lumpA) * r * 0.5, this.y + Math.sin(lumpA) * r * 0.5, r * 0.55);
    g.fillCircle(
      this.x - Math.cos(lumpA * 0.9) * r * 0.5,
      this.y - Math.sin(lumpA * 0.9) * r * 0.5,
      r * 0.45,
    );
    g.lineStyle(1, shade(this.def.color, -3), flash ? 0 : 1);
    g.strokeCircle(this.x, this.y, r);
    // 眼睛看向移动方向
    g.fillStyle(flash ? C.bg(0) : C.bg(2), 1);
    const ex = Math.round(this.x + this.lookX * 2);
    const ey = Math.round(this.y + this.lookY * 2);
    g.fillRect(ex - 2, ey - 1, 1, 1);
    g.fillRect(ex + 1, ey - 1, 1, 1);
    if (this.showHpT > 0 && this.hp < this.maxHp) {
      const bw = this.def.radius * 2;
      g.fillStyle(C.black(2), 1);
      g.fillRect(this.x - bw / 2, this.y - this.def.radius - 4, bw, 1);
      g.fillStyle(C.red(2), 1);
      g.fillRect(this.x - bw / 2, this.y - this.def.radius - 4, bw * (this.hp / this.maxHp), 1);
    }
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
