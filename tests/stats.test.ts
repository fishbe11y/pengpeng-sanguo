import { describe, expect, it } from "vitest";
import { calculateStats } from "../src/core/stats";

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
});
