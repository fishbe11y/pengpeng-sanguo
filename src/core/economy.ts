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
}

export interface RunState {
  /** 1-25,25 关一循环 */
  level: number;
  ngPlus: number;
  gold: number;
  party: PartyMember[];
  shopLevel: number; // 1-5
  shopXp: number;
  /** 已出道具(③ 商店可升级/卖出;level 1-3,xp 为升档进度) */
  passives: { id: string; level: number; xp?: number }[];
  /** 商店锁定(自走棋语义,2026-09-13 起):lockedCards[i] 非 null = 该卡位锁定,
   *  重掷与跨轮次都保留该卡;买走即解锁。旧字段 shopLocked(整排锁)仅存档兼容保留 */
  shopLocked?: boolean;
  lockedCards: (CharacterId | null)[];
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
  return {
    level: 1,
    ngPlus: 0,
    gold: 3,
    party: [],
    shopLevel: 1,
    shopXp: 0,
    passives: [],
    lockedCards: [],
  };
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

/** 购买:新单位受上限限制;同名重复购买直接升级、不受上限(原版规则,
 *  buy_screen.lua 买同名即 +1 级:1→2→3 共 3 次 tier 消费;3★ 满级再买不消费)。原地修改 party。 */
export function applyBuy(
  party: PartyMember[],
  id: CharacterId,
  limit: number,
): { ok: boolean; reason?: BuyFailReason; leveledUp?: boolean } {
  const existing = party.find((m) => m.id === id);
  if (!existing) {
    if (party.length >= limit) return { ok: false, reason: "units" };
    party.push({ id, level: 1 });
    return { ok: true };
  }
  if (existing.level === 3) return { ok: false, reason: "max" };
  existing.level = (existing.level + 1) as Star;
  return { ok: true, leveledUp: true };
}

/** 卖价:1★=tier、2★=2×tier、3★=6×tier(buy_screen.lua:1285-1294) */
export function salePrice(m: PartyMember, tier: number): number {
  const base = m.level === 3 ? 6 : m.level === 2 ? 2 : 1;
  return base * tier;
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

/** 旧档迁移:补 passives 缺失字段(Stage 3 前无 passives,③ 前无 level/xp) */
export function migrateRun(raw: unknown): RunState | null {
  if (!raw || typeof raw !== "object") return null;
  const run = raw as RunState;
  if (!Array.isArray(run.passives)) run.passives = [];
  run.passives = run.passives.map((p) =>
    typeof p === "string" ? { id: p, level: 1, xp: 0 } : { id: p.id, level: p.level ?? 1, xp: p.xp ?? 0 },
  );
  if (typeof run.shopLocked !== "boolean") run.shopLocked = false;
  if (!Array.isArray(run.lockedCards)) run.lockedCards = [];
  run.lockedCards = run.lockedCards.map((c) => (typeof c === "string" ? c : null));
  return run;
}
