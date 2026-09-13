import { describe, expect, it } from "vitest";
import { BASE_DEF, calculateStats, defMitigation } from "../src/core/stats";

const base = { hp: 100, dmg: 10, attackSpeed: 1, range: 50, moveSpeed: 60 };

describe("calculateStats", () => {
  it("乘数链连乘,缺省字段视为 1", () => {
    const out = calculateStats(base, [{ hp: 1.5 }, { hp: 0.5, dmg: 2 }]);
    expect(out.hp).toBeCloseTo(75);
    expect(out.dmg).toBeCloseTo(20);
    expect(out.attackSpeed).toBe(1);
    expect(out.range).toBe(50);
    expect(out.moveSpeed).toBe(60);
  });

  it("空乘数链返回等值拷贝(不修改原对象)", () => {
    const out = calculateStats(base, []);
    expect(out).toEqual(base);
    expect(out).not.toBe(base);
  });

  it("def 参与聚合;基础值缺失时乘数不凭空创造字段", () => {
    const withDef = calculateStats({ ...base, def: 25 }, [{ def: 1.25 }, { def: 0.8 }]);
    expect(withDef.def).toBeCloseTo(25); // 25 × 1.25 × 0.8
    const noDef = calculateStats(base, [{ def: 1.25 }]);
    expect(noDef.def).toBeUndefined();
  });
});

describe("def 减伤(原版 100/(100+def),objects.lua:340)", () => {
  it("BASE_DEF = 25 → 20% 减免;def 0 无减免;def 62.5(硬化 ×2.5)→ 38.5% 减免", () => {
    expect(BASE_DEF).toBe(25);
    expect(defMitigation(25)).toBeCloseTo(0.8);
    expect(defMitigation(0)).toBe(1);
    expect(defMitigation(25 * 2.5)).toBeCloseTo(100 / 162.5);
  });
});
