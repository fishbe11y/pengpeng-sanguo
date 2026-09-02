import type { Mods } from "../../core/mods";
import type { BehaviorId } from "../../core/types";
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
  ): void;
  dealDamage(target: Enemy, dmg: number, dirX: number, dirY: number, force: number): void;
}

/** 一次吞噬撞击的上下文:伤害本身已在判定中结算,特效只做"附加效果" */
export interface RamContext {
  /** 撞击方向(蛇头冲向敌人,归一化) */
  dirX: number;
  dirY: number;
  /** 撞击点(敌人被吞时的位置) */
  impactX: number;
  impactY: number;
  /** 撞击瞬间的虚影半径 */
  phantomR: number;
}

export function nearestEnemy(world: CombatWorld, x: number, y: number, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = range * range;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export type RamEffect = (self: Unit, world: CombatWorld, ctx: RamContext) => void;

/**
 * 撞击特效注册表:蛇头吞噬敌人时,由当前蛇头的武将决定附加效果。
 * 虚影伤害与击退已在判定中统一结算;这里只做"每名武将独有的那一下"。
 */
export const RAM_EFFECTS: Record<BehaviorId, RamEffect> = {
  // 枪:贯穿 —— 沿撞击方向的胶囊范围全伤(5c 实现)
  spearThrust: () => {},
  // 骑:震波/击退强化(5c 实现)
  charge: () => {},
  // 弓:撞击箭雨(5c 实现)
  arrow: () => {},
  // 谋:撞击爆炸(5c 实现)
  fireball: () => {},
  // 医:治疗脉冲(5c 实现)
  heal: () => {},
};
