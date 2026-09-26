import type Phaser from "phaser";
import { heroGlyph } from "../content/sanguo/characters";
import { CLASSES } from "../content/sanguo/classes";
import { C, hex, shade } from "../content/sanguo/palette";
import { starMult } from "../core/economy";
import { type Mods, baseMods } from "../core/mods";
import { BASE_DEF, calculateStats } from "../core/stats";
import type { CharacterDef, Star, StatBlock } from "../core/types";
import { makeText } from "./text";

export const UNIT_RADIUS = 10;

/**
 * 武将单位:原版式小圆单位,紧密相连成一条蛇;
 * 脚下阴影 + 受击闪白 + 攻击瞬间压扁拉伸(对应原作 hfx.hit / hfx.shoot)。
 * 圆内字 = 名的末字(F1 象棋风:内圈环 + 居中字,蛇首黄字)。
 */
export class Unit {
  readonly stats: StatBlock;
  /** 星级 1-3;属性倍率 2^(星-1),3★ 附带 lv3 加成 */
  readonly level: Star;
  x: number;
  y: number;
  hp: number;
  kx = 0;
  ky = 0;
  hitFlash = 0;
  attackFlash = 0;
  /** 受击后头顶血条显示 2 秒(对齐原作 show_hp) */
  showHpT = 0;
  /** 上一帧位置(场景每帧写入):碰撞时求我方法向撞击速度用 */
  px = 0;
  py = 0;
  /** 神佑(糜夫人 3★):下一次致死伤害免死并回满 */
  blessing = false;
  isLeader = false;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly sceneRef: Phaser.Scene;
  /** 圆内字(F1):懒创建,随单位移动;受击闪白帧隐藏 */
  private charText: Phaser.GameObjects.Text | null = null;

  constructor(
    scene: Phaser.Scene,
    readonly def: CharacterDef,
    x: number,
    y: number,
    level: Star = 1,
    mods: Mods = baseMods(),
  ) {
    this.level = level;
    // 星级倍率作用在基础 hp/dmg 上,再过职业乘数链(对齐 objects.lua:227-229);
    // def 缺省 25(原版 base_def,objects.lua:340),经职业乘数聚合
    const m = starMult(level);
    const base = {
      ...def.stats,
      hp: def.stats.hp * m,
      dmg: def.stats.dmg * m,
      def: def.stats.def ?? BASE_DEF,
    };
    this.stats = calculateStats(
      base,
      def.classes.map((c) => CLASSES[c].multipliers),
    );
    if (level === 3 && def.lv3) {
      const b = def.lv3;
      if (b.rangeMult) this.stats.range *= b.rangeMult;
      if (b.aspdMult) this.stats.attackSpeed *= b.aspdMult;
      if (b.moveMult) this.stats.moveSpeed *= b.moveMult;
    }
    // 被动/羁绊修饰层
    this.stats.hp *= mods.hpMult;
    this.stats.dmg *= mods.dmgMult;
    this.stats.attackSpeed *= mods.aspdMult;
    this.stats.moveSpeed *= mods.moveMult;
    this.hp = this.stats.hp;
    this.x = x;
    this.y = y;
    this.sceneRef = scene;
    this.gfx = scene.add.graphics().setDepth(3);
  }

  get radius(): number {
    return UNIT_RADIUS;
  }

  /** 预览等场景需要调整单位渲染层级 */
  set depth(v: number) {
    this.gfx.setDepth(v);
    this.charText?.setDepth(v + 0.1);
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
    // 圆内字(美术方向 F1,2026-09-26 用户拍板):内圈环 + 名末字,蛇首黄字;
    // 8px 原生点阵字号塞进 12px 圆;受击闪白帧略去以免糊
    g.lineStyle(1, shade(this.def.color, -70), flash ? 0 : 1);
    g.strokeEllipse(this.x, this.y, w - 2, h - 2);
    if (!flash) {
      this.charText ??= makeText(this.sceneRef, this.x, this.y, heroGlyph(this.def), {
        color: hex(C.fg(0)),
        size: 8,
      });
      this.charText
        .setVisible(true)
        .setOrigin(0.5)
        .setPosition(Math.round(this.x), Math.round(this.y) - 1)
        .setDepth(this.gfx.depth + 0.1)
        .setColor(hex(this.isLeader ? C.yellow(0) : C.fg(0)));
    } else {
      this.charText?.setVisible(false);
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
    this.charText?.destroy();
    this.gfx.destroy();
  }
}
