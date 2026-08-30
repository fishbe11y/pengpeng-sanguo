import { describe, expect, it } from "vitest";
import { SpatialHash, circleOverlap, knock, stepKnock } from "../src/core/collision";

describe("SpatialHash", () => {
  it("查询返回覆盖格内的候选", () => {
    const h = new SpatialHash<string>(16);
    h.insert(10, 10, "a");
    h.insert(100, 100, "b");
    h.insert(20, 12, "c");
    const r = h.query(12, 12, 12);
    expect(r).toContain("a");
    expect(r).toContain("c");
    expect(r).not.toContain("b");
  });

  it("clear 后不再返回候选", () => {
    const h = new SpatialHash<string>(16);
    h.insert(10, 10, "a");
    h.clear();
    expect(h.query(10, 10, 16)).toEqual([]);
  });
});

describe("circleOverlap", () => {
  it("判定相切/相交/分离", () => {
    expect(circleOverlap(0, 0, 5, 8, 0, 5)).toBe(true);
    expect(circleOverlap(0, 0, 5, 10, 0, 5)).toBe(true);
    expect(circleOverlap(0, 0, 5, 11, 0, 5)).toBe(false);
  });
});

describe("击退冲量", () => {
  it("方向归一化后施加冲量", () => {
    const e = { kx: 0, ky: 0 };
    knock(e, 3, 4, 100);
    expect(e.kx).toBeCloseTo(60);
    expect(e.ky).toBeCloseTo(80);
  });

  it("每秒衰减到 5%", () => {
    const e = { kx: 100, ky: 0 };
    stepKnock(e, 1);
    expect(e.kx).toBeCloseTo(5);
  });
});
