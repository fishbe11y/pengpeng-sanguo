import { C } from "../../content/sanguo/palette";
import { circleOverlap } from "../../core/collision";
import type { Mods } from "../../core/mods";
import type { CharacterId } from "../../core/types";
import type { Enemy } from "../Enemy";
import type { Unit } from "../Unit";
import type { FxLayer } from "../fx";

/** 行为层与场景解耦的最小接口:ArenaScene 提供实现,行为只依赖本接口 */
export interface CombatWorld {
  units: Unit[];
  enemies: Enemy[];
  fx: FxLayer;
  mods: Mods;
  spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    dmg: number,
    color: number,
    aoe?: number,
    pierce?: number,
  ): void;
  dealDamage(target: Enemy, dmg: number, dirX: number, dirY: number, force: number): void;
}

/** 一次蛇头交换的上下文:交换本体(伤害/受击/击退)已在判定中结算,特效只做"附加效果" */
export interface RamContext {
  /** 撞击方向(蛇头冲向敌人,归一化) */
  dirX: number;
  dirY: number;
  /** 撞击点(敌人被吞时的位置) */
  impactX: number;
  impactY: number;
  /** 撞击瞬间的虚影半径 */
  phantomR: number;
  /** 交换倍率:吞噬 = 1,亏损交换 = ratio;特效伤害/治疗统一乘(v2) */
  mult: number;
}

export type RamEffect = (self: Unit, world: CombatWorld, ctx: RamContext) => void;

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

/**
 * 撞击特效注册表(按武将索引):蛇头每次交换都触发"每名武将独有的那一下"
 * (亏损交换 ×ctx.mult)。交换本体伤害与击退已在判定中统一结算;
 * 倍率原型见 docs/snkrx-heroes.md。华佗同规则:标准交换 + 撞后治疗。
 */
export const RAM_EFFECTS: Record<CharacterId, RamEffect> = {
  // 关平:贯穿 —— 沿撞击方向的胶囊范围内全部受伤
  guanping: (self, world, ctx) => {
    const reach = ctx.phantomR * 2.5 + 10;
    const ex = self.x + ctx.dirX * reach;
    const ey = self.y + ctx.dirY * reach;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (distToSegment(e.x, e.y, self.x, self.y, ex, ey) < ctx.phantomR + e.radius) {
        world.dealDamage(e, self.stats.dmg * 0.7 * ctx.mult, ctx.dirX, ctx.dirY, 120);
      }
    }
    world.fx.slash(self.x, self.y, ex, ey, C.yellow(0));
  },

  // 华佗:治疗脉冲 —— 标准交换照常结算,之后全队按其伤害比例回血
  huatuo: (self, world, ctx) => {
    const amount = Math.round(
      self.stats.dmg * 1.2 * ctx.mult * (self.def.lv3?.healMult ?? 1) * world.mods.healMult,
    );
    for (const u of world.units) {
      if (!u.alive || u.hp >= u.maxHp) continue;
      u.hp = Math.min(u.maxHp, u.hp + amount);
      world.fx.hitCircle(u.x, u.y, 8, C.green(0));
      world.fx.damageText(u.x, u.y - 10, `+${amount}`, "#8bbf40");
    }
  },

  // 张飞:震波 —— 撞击点 AoE,被震敌人撞墙吃 3 倍(Juggernaut 原型)
  zhangfei: (self, world, ctx) => {
    const r = (ctx.phantomR + 12) * (self.level === 3 ? 1.5 : 1) * world.mods.aoeRadiusMult;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.6 * ctx.mult * world.mods.aoeDmgMult, ctx.dirX, ctx.dirY, 220);
        e.wallSlamT = 1.5;
        e.wallSlamDmg = self.stats.dmg * ctx.mult;
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, r, C.orange(0));
    world.fx.burst(ctx.impactX, ctx.impactY, C.orange(0), 12, 90);
  },

  // 赵云:撞击箭雨 —— 环形 6 箭(3★ 10 枚)
  zhaoyun: (self, world, ctx) => {
    const n = self.level === 3 ? 10 : 6;
    const speed = 170 * world.mods.projSpeedMult;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      world.spawnProjectile(
        ctx.impactX,
        ctx.impactY,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        self.stats.dmg * 0.6 * ctx.mult,
        self.def.color,
      );
    }
  },

  // 黄忠:标枪 —— 高伤害穿透直线弹
  huangzhong: (self, world, ctx) => {
    const speed = 200 * world.mods.projSpeedMult;
    world.spawnProjectile(
      self.x,
      self.y,
      ctx.dirX * speed,
      ctx.dirY * speed,
      self.stats.dmg * 1.4 * ctx.mult,
      self.def.color,
      undefined,
      3,
    );
  },

  // 马超:击退连环 —— 大范围强推 + 撞墙标记
  machao: (self, world, ctx) => {
    const r = ctx.phantomR * 2.2 * world.mods.aoeRadiusMult;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.4 * ctx.mult * world.mods.aoeDmgMult, ctx.dirX, ctx.dirY, 260);
        e.wallSlamT = 1.2;
        e.wallSlamDmg = self.stats.dmg * 0.5 * ctx.mult;
      }
    }
    world.fx.streak(ctx.impactX, ctx.impactY, ctx.dirX, ctx.dirY, 20, C.orange(0));
  },

  // 诸葛亮:爆裂 —— 撞击点爆炸
  zhugeliang: (self, world, ctx) => {
    const r = 20 * world.mods.aoeRadiusMult;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.8 * ctx.mult * world.mods.aoeDmgMult, ctx.dirX, ctx.dirY, 100);
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, r, C.orange(0));
    world.fx.burst(ctx.impactX, ctx.impactY, C.orange(0), 14, 100);
  },

  // 刘备:光环 —— 无撞击特效,光环加成在 computeMods 中生效
  liubei: () => {},
};
