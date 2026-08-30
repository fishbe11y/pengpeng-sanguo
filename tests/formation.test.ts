import { describe, expect, it } from "vitest";
import { PathHistory } from "../src/core/formation";

describe("PathHistory", () => {
  it("沿直线路径回退取样", () => {
    const p = new PathHistory();
    for (let x = 0; x <= 20; x += 2) p.push({ x, y: 0 }, 0.5);
    expect(p.sample(6)).toEqual({ x: 14, y: 0 });
    expect(p.sample(0)).toEqual({ x: 20, y: 0 });
  });

  it("超出记录长度时沿最旧段方向外推", () => {
    const p = new PathHistory();
    for (let x = 0; x <= 10; x += 1) p.push({ x, y: 0 }, 0.5);
    // 最旧段方向为 -x,回退 15 = 用完 10 段长度后再外推 5
    expect(p.sample(15)).toEqual({ x: -5, y: 0 });
  });

  it("minDist 内的重复点被合并", () => {
    const p = new PathHistory();
    p.push({ x: 0, y: 0 }, 0.5);
    p.push({ x: 0.1, y: 0 }, 0.5);
    p.push({ x: 5, y: 0 }, 0.5);
    expect(p.sample(0.2)).toEqual({ x: 4.8, y: 0 });
  });

  it("拐角路径按折线长度取样", () => {
    const p = new PathHistory();
    p.push({ x: 0, y: 0 }, 0.5);
    p.push({ x: 10, y: 0 }, 0.5);
    p.push({ x: 10, y: 10 }, 0.5);
    // 回退 5 → 落在竖直段 (10, 5)
    expect(p.sample(5)).toEqual({ x: 10, y: 5 });
    // 回退 15 → 落在水平段 (5, 0)
    expect(p.sample(15)).toEqual({ x: 5, y: 0 });
  });
});
