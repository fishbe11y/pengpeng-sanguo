import type Phaser from "phaser";
import { CLASSES } from "../content/sanguo/classes";
import { C, shade } from "../content/sanguo/palette";
import { calculateStats } from "../core/stats";
import type { CharacterDef, StatBlock } from "../core/types";
import { makeText } from "./text";

export const UNIT_RADIUS = 6;
/** 名字牌胶囊的固定高度;宽度由名字长度自适应 */
const UNIT_H = 12;
const TEXT_PAD = 8;

function labelColorFor(bg: number): string {
  const lum = ((bg >> 16) & 0xff) * 0.299 + ((bg >> 8) & 0xff) * 0.587 + (bg & 0xff) * 0.114;
  return lum > 140 ? "#303030" : "#dadada";
}

/**
 * 武将单位:名字嵌在职业色胶囊内部,宽度随名字自适应;
 * 脚下阴影 + 受击闪白 + 攻击瞬间压扁拉伸(对应原作 hfx.hit / hfx.shoot)。
 */
export class Unit {
  readonly stats: StatBlock;
  readonly bodyW: number;
  x: number;
  y: number;
  hp: number;
  kx = 0;
  ky = 0;
  cd: number;
  hitFlash = 0;
  attackFlash = 0;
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
    this.label = makeText(scene, x, y, def.name, { color: labelColorFor(def.color) })
      .setOrigin(0.5, 0.5)
      .setDepth(4);
    this.bodyW = Math.max(16, Math.ceil(this.label.width) + TEXT_PAD);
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
    const sx = this.attackFlash > 0 ? 1.15 : 1;
    const sy = this.attackFlash > 0 ? 0.85 : 1;
    const w = this.bodyW * sx;
    const h = UNIT_H * sy;
    // 落地影子(接地感)
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(this.x, this.y + UNIT_H / 2 + 1, w * 0.9, 3);
    // 本体 + 深色描边
    g.fillStyle(flash ? C.fg(0) : this.def.color, 1);
    g.fillRoundedRect(this.x - w / 2, this.y - h / 2, w, h, 5);
    g.lineStyle(1, shade(this.def.color, -2), flash ? 0 : 1);
    g.strokeRoundedRect(this.x - w / 2, this.y - h / 2, w, h, 5);
    if (this.isLeader) {
      g.fillStyle(flash ? C.bg(0) : C.fg(0), 1);
      g.fillRect(this.x + w / 2 - 3, this.y - 1, 2, 2);
    }
    if (this.hp < this.maxHp) {
      g.fillStyle(C.black(2), 1);
      g.fillRect(this.x - this.bodyW / 2, this.y + UNIT_H / 2 + 2, this.bodyW, 1);
      g.fillStyle(C.green(2), 1);
      g.fillRect(this.x - this.bodyW / 2, this.y + UNIT_H / 2 + 2, this.bodyW * (this.hp / this.maxHp), 1);
    }
    this.label.setPosition(Math.round(this.x), Math.round(this.y));
  }

  destroy(): void {
    this.gfx.destroy();
    this.label.destroy();
  }
}
