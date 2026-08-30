import type Phaser from "phaser";
import { CLASSES } from "../content/sanguo/classes";
import { C, shade } from "../content/sanguo/palette";
import { calculateStats } from "../core/stats";
import type { CharacterDef, StatBlock } from "../core/types";

export const UNIT_RADIUS = 6;

/**
 * 武将单位:原版式小圆单位,紧密相连成一条蛇;
 * 脚下阴影 + 受击闪白 + 攻击瞬间压扁拉伸(对应原作 hfx.hit / hfx.shoot)。
 * 名字由 ArenaScene 的蛇头名牌统一显示,不在每个单位上绘制。
 */
export class Unit {
  readonly stats: StatBlock;
  x: number;
  y: number;
  hp: number;
  kx = 0;
  ky = 0;
  cd: number;
  hitFlash = 0;
  attackFlash = 0;
  /** 受击后头顶血条显示 2 秒(对齐原作 show_hp) */
  showHpT = 0;
  /** 蛇身体术冷却:碰到敌人时造成碰撞伤害的节流 */
  ramCd = 0;
  isLeader = false;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    readonly def: CharacterDef,
    x: number,
    y: number,
  ) {
    this.stats = calculateStats(
      def.stats,
      def.classes.map((c) => CLASSES[c].multipliers),
    );
    this.hp = this.stats.hp;
    this.x = x;
    this.y = y;
    this.cd = 1 / this.stats.attackSpeed;
    this.gfx = scene.add.graphics().setDepth(3);
  }

  get radius(): number {
    return UNIT_RADIUS;
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  get maxHp(): number {
    return this.stats.hp;
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    const flash = this.hitFlash > 0;
    // 攻击瞬间的压扁拉伸
    const sx = this.attackFlash > 0 ? 1.2 : 1;
    const sy = this.attackFlash > 0 ? 0.8 : 1;
    const w = UNIT_RADIUS * 2 * sx;
    const h = UNIT_RADIUS * 2 * sy;
    // 双层软影子(接地感)
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(this.x, this.y + UNIT_RADIUS * 0.9 + 2, w * 1.3, 4);
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(this.x, this.y + UNIT_RADIUS * 0.9 + 1, w * 0.8, 3);
    // 本体 + 深色描边
    g.fillStyle(flash ? C.fg(0) : this.def.color, 1);
    g.fillEllipse(this.x, this.y, w, h);
    g.lineStyle(1, shade(this.def.color, -2), flash ? 0 : 1);
    g.strokeEllipse(this.x, this.y, w, h);
    if (this.isLeader) {
      g.fillStyle(flash ? C.bg(0) : C.fg(0), 1);
      g.fillRect(Math.round(this.x) + UNIT_RADIUS - 3, Math.round(this.y) - 1, 2, 2);
      // 皇冠:三尖金冠,蛇头的身份标识
      const top = Math.round(this.y - h / 2);
      const cx = Math.round(this.x);
      g.fillStyle(C.yellow(0), 1);
      g.fillRect(cx - 2, top - 3, 5, 2);
      g.fillRect(cx - 2, top - 4, 1, 1);
      g.fillRect(cx, top - 4, 1, 1);
      g.fillRect(cx + 2, top - 4, 1, 1);
    }
    if (this.showHpT > 0 && this.hp < this.maxHp) {
      const bw = UNIT_RADIUS * 2;
      g.fillStyle(C.black(2), 1);
      g.fillRect(this.x - bw / 2, this.y - UNIT_RADIUS - 3, bw, 1);
      g.fillStyle(C.green(2), 1);
      g.fillRect(this.x - bw / 2, this.y - UNIT_RADIUS - 3, bw * (this.hp / this.maxHp), 1);
    }
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
