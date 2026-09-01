import type { Rng } from "./rng";
import type { CharacterDef, CharacterId, Star } from "./types";

/**
 * 经济与商店纯逻辑:抽卡 / 购买合成 / 卖价 / 利息 / 商店经验。
 * 全部可单测;对齐 SNKRX buy_screen.lua / arena.lua 的规则(出处见各函数注释)。
 */

export type { Star };

export interface PartyMember {
  id: CharacterId;
  /** 星级 1-3;属性倍率 2^(星级-1) */
  level: Star;
  /** 未合成的 1★ 副本数(凑满 2 个与本体合成 2★) */
  s1: number;
  /** 未合成的 2★ 副本数 */
  s2: number;
}

export interface RunState {
  /** 1-25,25 关一循环 */
  level: number;
  ngPlus: number;
  gold: number;
  party: PartyMember[];
  shopLevel: number; // 1-5
  shopXp: number;
  /** 已选被动(Stage 3);旧档迁移时补空 */
  passives: { id: string; level: number }[];
}

export const MAX_UNITS_BASE = 7;
export const REROLL_COST = 2;
export const XP_COST = 5;
/** 商店 Lv1→2 需 3 XP,之后 4/5/6;Lv5 封顶 */
export const XP_TO_LEVEL = [0, 3, 4, 5, 6];

export function maxUnits(run: RunState): number {
  return Math.min(MAX_UNITS_BASE + run.ngPlus, 12);
}

export function freshRun(): RunState {
  return { level: 1, ngPlus: 0, gold: 3, party: [], shopLevel: 1, shopXp: 0, passives: [] };
}

/** 星级属性倍率:2^(星级-1)(objects.lua:227-229) */
export function starMult(level: Star): number {
  return 2 ** (level - 1);
}

/** 按 shop_odds 四档权重抽 tier,再在 tier 内随机武将(buy_screen.lua:351) */
export function drawCardId(roster: CharacterDef[], odds: number[], rng: Rng): CharacterId {
  const tier = rng.weightedPick([1, 2, 3, 4] as const, (t) => odds[t - 1] ?? 0);
  const pool = roster.filter((c) => c.tier === tier);
  return rng.pick(pool).id;
}

export type BuyFailReason = "max" | "units";

/** 购买:新单位受上限限制;同名走合成,不受上限(buy_screen.lua:273-322)。
 *  合成:3 个 1★ = 2★,3 个 2★ = 3★;3★ 满级再买不消费。原地修改 party。 */
export function applyBuy(
  party: PartyMember[],
  id: CharacterId,
  limit: number,
): { ok: boolean; reason?: BuyFailReason; leveledUp?: boolean } {
  const existing = party.find((m) => m.id === id);
  if (!existing) {
    if (party.length >= limit) return { ok: false, reason: "units" };
    party.push({ id, level: 1, s1: 0, s2: 0 });
    return { ok: true };
  }
  if (existing.level === 3) return { ok: false, reason: "max" };
  if (existing.level === 1) {
    existing.s1 += 1;
    if (existing.s1 >= 2) {
      existing.level = 2;
      existing.s1 -= 2;
      return { ok: true, leveledUp: true };
    }
    return { ok: true };
  }
  existing.s2 += 1;
  if (existing.s2 >= 2) {
    existing.level = 3;
    existing.s2 -= 2;
    return { ok: true, leveledUp: true };
  }
  return { ok: true };
}

/** 卖价:1★=tier、2★=2×tier、3★=6×tier,未合成副本折价(buy_screen.lua:1285-1294) */
export function salePrice(m: PartyMember, tier: number): number {
  const base = m.level === 3 ? 6 : m.level === 2 ? 2 : 1;
  return base * tier + m.s1 * tier + m.s2 * tier * 2;
}

/** 利息:每 5 金 1 利,上限 5 + 被动加成(arena.lua:969) */
export function interestOf(gold: number, capBonus = 0): number {
  return Math.min(Math.floor(gold / 5), 5 + capBonus);
}

/** 商店经验:满需求升 1 级,Lv5 封顶;原地修改 */
export function addShopXp(run: RunState, n = 1): void {
  run.shopXp += n;
  while (run.shopLevel < 5 && run.shopXp >= XP_TO_LEVEL[run.shopLevel]) {
    run.shopXp -= XP_TO_LEVEL[run.shopLevel];
    run.shopLevel += 1;
  }
  if (run.shopLevel >= 5) run.shopXp = Math.min(run.shopXp, 1);
}

export function xpProgress(run: RunState): number {
  if (run.shopLevel >= 5) return 1;
  return Math.min(1, run.shopXp / XP_TO_LEVEL[run.shopLevel]);
}
