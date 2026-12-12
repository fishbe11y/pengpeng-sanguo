import type Phaser from "phaser";
import { CLASSES } from "../content/sanguo/classes";
import { C } from "../content/sanguo/palette";
import { starMult } from "../core/economy";
import { type Mods, baseMods } from "../core/mods";
import { BASE_DEF, calculateStats } from "../core/stats";
import type { CharacterDef, Star, StatBlock } from "../core/types";
import { drawBrushBar } from "./brush";
import { HeroToken } from "./token";

export const UNIT_RADIUS = 12;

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
  /** 受击后头顶血条显示 2 秒(对齐原作 show_hp) */
  showHpT = 0;
  /** 上一帧位置(场景每帧写入):碰撞时求我方法向撞击速度用 */
  px = 0;
  py = 0;
  /** 撞击/受击压扁拉伸缩放(在固定步长内回弹至 1,静止时命中 HeroToken 脏检查跳过重绘) */
  sx = 1;
  sy = 1;
  /** 神佑(糜夫人 3★):下一次致死伤害免死并回满 */
  blessing = false;
  isLeader = false;
  private readonly gfx: Phaser.GameObjects.Graphics;
  /** 圆内字棋子(唯一模型,战斗态:压扁/闪白/蛇首色) */
  readonly token: HeroToken;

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
    this.gfx = scene.add.graphics().setDepth(3);
    this.token = new HeroToken(scene, def, x, y, {
      d: UNIT_RADIUS * 2,
      charSize: 12,
      depth: 3.2,
    });
  }

  get radius(): number {
    return UNIT_RADIUS;
  }

  /** 预览等场景需要调整单位渲染层级 */
  set depth(v: number) {
    this.gfx.setDepth(v);
    this.token.setDepth(v + 0.1);
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  get maxHp(): number {
    return this.stats.hp;
  }

  /** 触发瞬时压扁拉伸形变(面积近似守恒:sx × sy ≈ 1) */
  squash(sx: number, sy: number): void {
    this.sx = sx;
    this.sy = sy;
  }

  /** 帧率无关指数回弹到 1,接近 1 时归整以复用 HeroToken 脏缓存 */
  stepSquash(dt: number): void {
    if (this.sx === 1 && this.sy === 1) return;
    const k = 1 - Math.exp(-16 * dt);
    this.sx += (1 - this.sx) * k;
    this.sy += (1 - this.sy) * k;
    if (Math.abs(this.sx - 1) < 0.01 && Math.abs(this.sy - 1) < 0.01) {
      this.sx = 1;
      this.sy = 1;
    }
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    const flash = this.hitFlash > 0;
    const w = UNIT_RADIUS * 2;
    // 双层软影子(接地感)
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(this.x, this.y + UNIT_RADIUS * 0.9 + 2, w * 1.3, 4);
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(this.x, this.y + UNIT_RADIUS * 0.9 + 1, w * 0.8, 3);
    // 本体(圆内字棋子,HeroToken 唯一模型):闪白与压扁拉伸由 token 绘制(汉字保持 1:1 清晰)
    this.token.setLeader(this.isLeader);
    this.token.redraw(this.sx, this.sy, flash);
    this.token.position(this.x, this.y);
    if (this.showHpT > 0 && this.hp < this.maxHp) {
      const bw = UNIT_RADIUS * 2;
      drawBrushBar(g, this.x - bw / 2, this.y - UNIT_RADIUS - 5, bw, 2, this.hp / this.maxHp, C.green(2), {
        headPress: false,
      });
    }
  }

  destroy(): void {
    this.token.destroy();
    this.gfx.destroy();
  }
}
