import type { StatBlock } from "./types";

const KEYS = ["hp", "dmg", "attackSpeed", "range", "moveSpeed"] as const;

/**
 * 合成最终属性:基础值 × 各乘数链(职业 → 以后的羁绊/被动/buff)。
 * 结构对齐 SNKRX objects.lua:226 的 Unit:calculate_stats。
 */
export function calculateStats(base: StatBlock, multipliers: Partial<StatBlock>[]): StatBlock {
  const out = { ...base };
  for (const m of multipliers) {
    for (const k of KEYS) {
      const v = m[k];
      if (v !== undefined) out[k] = out[k] * v;
    }
  }
  return out;
}
