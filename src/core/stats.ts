import type { StatBlock } from "./types";

const KEYS = ["hp", "dmg", "attackSpeed", "range", "moveSpeed", "def"] as const;

/** 原版单位基础 def(objects.lua:340 base_def = 25) */
export const BASE_DEF = 25;

/** def 减伤系数:伤害 × 100/(100+def)(原版公式,SNKRX 通用) */
export function defMitigation(def: number): number {
  return 100 / (100 + def);
}

/**
 * 合成最终属性:基础值 × 各乘数链(职业 → 以后的羁绊/被动/buff)。
 * 结构对齐 SNKRX objects.lua:226 的 Unit:calculate_stats。
 * 基础值缺失的字段(如可选 def)按 1 处理,不被乘数凭空创造。
 */
export function calculateStats(base: StatBlock, multipliers: Partial<StatBlock>[]): StatBlock {
  const out = { ...base };
  for (const m of multipliers) {
    for (const k of KEYS) {
      const v = m[k];
      if (v !== undefined && out[k] !== undefined) {
        (out as Record<string, number>)[k] = (out as Record<string, number>)[k] * v;
      }
    }
  }
  return out;
}
