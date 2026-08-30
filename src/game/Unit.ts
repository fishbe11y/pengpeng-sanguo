import type Phaser from "phaser";
import { CLASSES } from "../content/sanguo/classes";
import { C, hex } from "../content/sanguo/palette";
import { calculateStats } from "../core/stats";
import type { CharacterDef, StatBlock } from "../core/types";
import { makeText } from "./text";

export const UNIT_W = 12;
export const UNIT_H = 7;
export const UNIT_RADIUS = 5.5;

/**
 * 武将单位:职业色圆角矩形 + 头顶名字(风格移植自 SNKRX player.lua:1429 的绘制方式)。
 * 逻辑数据与视图在本类合一;移动/攻击由 ArenaScene 与 behaviors 驱动。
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
  isLeader = false;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;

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
    this.label = makeText(scene, x, y - 8, def.name, { color: hex(def.color) })
      .setOrigin(0.5, 1)
      .setDepth(4);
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
    g.fillStyle(flash ? C.fg(0) : this.def.color, 1);
    g.fillRoundedRect(this.x - UNIT_W / 2, this.y - UNIT_H / 2, UNIT_W, UNIT_H, 3);
    if (this.isLeader) {
      g.fillStyle(flash ? C.bg(0) : C.fg(0), 1);
      g.fillRect(this.x + UNIT_W / 2 - 2, this.y - 1, 2, 2);
    }
    if (this.hp < this.maxHp) {
      g.fillStyle(C.black(2), 1);
      g.fillRect(this.x - UNIT_W / 2, this.y - UNIT_H / 2 - 2, UNIT_W, 1);
      g.fillStyle(C.green(2), 1);
      g.fillRect(this.x - UNIT_W / 2, this.y - UNIT_H / 2 - 2, UNIT_W * (this.hp / this.maxHp), 1);
    }
    this.label.setPosition(Math.round(this.x), Math.round(this.y) - 8);
  }

  destroy(): void {
    this.gfx.destroy();
    this.label.destroy();
  }
}
