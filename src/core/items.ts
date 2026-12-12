import type { PassiveHooks } from "./combat";
import type { RunState } from "./economy";
import type { Mods } from "./mods";
import type { Rng } from "./rng";

/** 锦囊/被动道具的纯逻辑最小结构（内容包只需满足此接口） */
export interface PassiveSpec {
  id: string;
  name: string;
  desc: string;
  /** 3 档升级数值;省略 = 1 级不可升级 */
  levels?: readonly [number, number, number];
  /** 聚合到 Mods;level 1..3(默认 1) */
  apply: (m: Mods, level: number) => void;
  /** 战斗事件钩子(统一派发,不依赖场景层分支) */
  hooks?: PassiveHooks;
}

/** 统一派发锦囊事件钩子，消除场景层散落的 hasPassive 分支 */
export function dispatchPassiveHook<K extends keyof PassiveHooks>(
  run: RunState,
  byId: Record<string, PassiveSpec>,
  hook: K,
  ...args: Parameters<NonNullable<PassiveHooks[K]>>
): void {
  for (const entry of run.passives) {
    const fn = byId[entry.id]?.hooks?.[hook] as
      | ((...a: Parameters<NonNullable<PassiveHooks[K]>>) => void)
      | undefined;
    if (fn) fn(...args);
  }
}

/** 从剩余池随机抽 n 个不重复道具(排除已拥有的) */
export function drawPassives<T extends PassiveSpec>(
  run: RunState,
  pool: readonly T[],
  n: number,
  rng: Rng,
): T[] {
  const remaining = pool.filter((d) => !run.passives.some((p) => p.id === d.id));
  const out: T[] = [];
  const bag = [...remaining];
  while (out.length < n && bag.length > 0) {
    const idx = Math.floor(rng.next() * bag.length);
    out.push(bag.splice(idx, 1)[0]);
  }
  return out;
}

// ---- 道具升级经济(原版 buy_screen.lua ItemCard:1425-1487)----

/** 每点道具经验 5 金(与商店经验同价) */
export const ITEM_XP_COST = 5;

/** 升级所需经验:1→2 级 2 点,2→3 级 3 点(buy_screen.lua:1425) */
export function itemXpNeeded(level: number): number {
  return level === 1 ? 2 : 3;
}

/** 卖出价:1/2/3 级 = 10/20/30 金(buy_screen.lua:1461-1462) */
export function itemSellPrice(level: number): number {
  return level * 10;
}

export type ItemXpFail = "missing" | "unlevellable" | "max";

/** 商店点击道具:+1 经验,满则升级(原地修改 run.passives) */
export function buyItemXp(
  run: RunState,
  id: string,
  byId: Record<string, PassiveSpec>,
): { ok: boolean; reason?: ItemXpFail; leveledUp?: boolean } {
  const entry = run.passives.find((p) => p.id === id);
  if (!entry) return { ok: false, reason: "missing" };
  const def = byId[id];
  if (!def?.levels) return { ok: false, reason: "unlevellable" };
  if (entry.level >= 3) return { ok: false, reason: "max" };
  entry.xp = (entry.xp ?? 0) + 1;
  let leveledUp = false;
  if (entry.xp >= itemXpNeeded(entry.level)) {
    entry.xp = 0;
    entry.level += 1;
    leveledUp = true;
  }
  return { ok: true, leveledUp };
}

/** 右键卖出:按等级返还金币并回池(从 run.passives 移除即回池) */
export function sellItem(run: RunState, id: string): number {
  const idx = run.passives.findIndex((p) => p.id === id);
  if (idx < 0) return 0;
  const price = itemSellPrice(run.passives[idx].level ?? 1);
  run.passives.splice(idx, 1);
  return price;
}
