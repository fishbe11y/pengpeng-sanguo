import { describe, expect, it } from "vitest";
import { SpatialHash, ballImpact, circleOverlap, impactEnemy, knock, stepKnock } from "../src/core/collision";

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

describe("impactEnemy 敌-我碰撞(v4.1:冲量只给敌人)", () => {
  const ball = (x: number, y: number, r: number) => ({ x, y, kx: 0, ky: 0, radius: r });

  it("蛇不被撞退:单位位置与冲量不动,敌人被分离出重叠并撞退", () => {
    const head = ball(0, 0, 6);
    const e = ball(11, 0, 6); // 重叠 1px,敌在单位右侧
    impactEnemy(e, head, 150);
    expect(head.x).toBe(0);
    expect(head.kx).toBe(0);
    expect(e.x).toBeCloseTo(12, 5); // 被推离到恰好相切(远离单位方向)
    expect(e.kx).toBeCloseTo(150, 0); // 等大质量:全额撞退
  });

  it("线性体型:boss(r20)顶得动但只拿 12/20 的撞退,不再完全撞不动", () => {
    const head = ball(0, 0, 8);
    const boss = ball(25, 0, 20);
    impactEnemy(boss, head, 270);
    expect(boss.kx).toBeCloseTo((270 * 12) / 20, 0); // ≈ 108,可见位移
    expect(head.kx).toBe(0);
  });

  it("impactSpeed 0 时只做位置分离(贴着但不撞退)", () => {
    const u = ball(0, 0, 6);
    const e = ball(11, 0, 6);
    impactEnemy(e, u, 0);
    expect(e.kx).toBe(0);
    expect(e.x).toBeCloseTo(12, 5);
  });
});

describe("ballImpact 敌-敌对撞(v4.1:仅敌-敌使用,对称物理)", () => {
  it("等大球对撞:冲量平分,分离到恰好相切", () => {
    const a = { x: 0, y: 0, kx: 0, ky: 0, radius: 6 };
    const b = { x: 11, y: 0, kx: 0, ky: 0, radius: 6 };
    ballImpact(a, b, 150);
    expect(a.kx).toBeCloseTo(-135, 0);
    expect(b.kx).toBeCloseTo(135, 0);
    expect(b.x - a.x).toBeCloseTo(12, 5);
  });
});
