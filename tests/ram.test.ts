import { describe, expect, it } from "vitest";
import { PHANTOM_BASE, canEngulf, newPhantom, phantomCap, phantomMult, updatePhantom } from "../src/core/ram";

const input = (vx: number, vy: number, speed = 60) => ({ moving: true, vx, vy, speed });

describe("phantom 虚影状态机", () => {
  it("初始等大,未到阈值不增长", () => {
    const p = newPhantom();
    for (let i = 0; i < 30; i++) updatePhantom(p, 1 / 60, input(1, 0), 1, 30);
    expect(p.r).toBe(PHANTOM_BASE); // 0.5s < 0.6s 阈值
  });

  it("持续移动超过阈值后开始增长", () => {
    const p = newPhantom();
    for (let i = 0; i < 120; i++) updatePhantom(p, 1 / 60, input(1, 0), 1, 30); // 2s
    expect(p.r).toBeGreaterThan(PHANTOM_BASE);
    expect(p.r).toBeLessThanOrEqual(phantomCap(30));
  });

  it("增长受上限钳制", () => {
    const p = newPhantom();
    for (let i = 0; i < 60 * 30; i++) updatePhantom(p, 1 / 60, input(1, 0), 1, 30); // 30s
    expect(p.r).toBeCloseTo(phantomCap(30), 5);
  });

  it("后退时缩回等大并清零移动计时", () => {
    const p = newPhantom();
    p.r = 20;
    p.headingX = 1;
    p.headingY = 0;
    for (let i = 0; i < 120; i++) updatePhantom(p, 1 / 60, input(-1, 0), 1, 30); // 反向走 2s
    expect(p.r).toBe(PHANTOM_BASE);
    expect(p.moveT).toBe(0);
  });

  it("attackSpeed 越高增长越快", () => {
    const slow = newPhantom();
    const fast = newPhantom();
    for (let i = 0; i < 180; i++) {
      updatePhantom(slow, 1 / 60, input(1, 0), 0.5, 95);
      updatePhantom(fast, 1 / 60, input(1, 0), 1.5, 95);
    }
    expect(fast.r).toBeGreaterThan(slow.r);
  });

  it("倍率:等大 1 倍,2 倍大 1.75 倍", () => {
    expect(phantomMult(PHANTOM_BASE)).toBe(1);
    expect(phantomMult(PHANTOM_BASE * 2)).toBeCloseTo(1.75);
  });

  it("吞噬闸门:虚影需比敌人大一圈", () => {
    expect(canEngulf(10, 8)).toBe(true);
    expect(canEngulf(9, 8)).toBe(false);
    expect(canEngulf(24, 22)).toBe(true); // boss 22
  });
});
