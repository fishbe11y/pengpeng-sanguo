import { describe, expect, it } from "vitest";
import {
  KNOCK_BASE,
  PHANTOM_BASE,
  knockForce,
  newPhantom,
  phantomCap,
  phantomMult,
  updatePhantom,
} from "../src/core/ram";

const input = (speed = 60) => ({ moving: true, speed });

describe("phantom 虚影状态机(v2:移动即蓄,碰撞清零)", () => {
  it("移动立即蓄力,无死区", () => {
    const p = newPhantom();
    for (let i = 0; i < 30; i++) updatePhantom(p, 1 / 60, input(), 1, 30);
    expect(p.r).toBeGreaterThan(PHANTOM_BASE); // 0.5s 已增长(v1 有 0.6s 阈值)
  });

  it("增长速率 = 18 × attackSpeed", () => {
    const p = newPhantom();
    updatePhantom(p, 1, input(), 1, 95);
    expect(p.r).toBeCloseTo(PHANTOM_BASE + 18, 5);
  });

  it("增长受上限钳制", () => {
    const p = newPhantom();
    for (let i = 0; i < 60 * 30; i++) updatePhantom(p, 1 / 60, input(), 1, 30);
    expect(p.r).toBeCloseTo(phantomCap(30), 5);
  });

  it("后退也是蓄力(卸力已删除),方向不影响速率", () => {
    const p = newPhantom();
    updatePhantom(p, 1, input(60), 1, 95);
    const forward = p.r;
    p.r = PHANTOM_BASE;
    updatePhantom(p, 1, input(60), 1, 95); // v1 中 -vx 会缩回,v2 一视同仁
    expect(p.r).toBeCloseTo(forward, 5);
  });

  it("静止保持当前值,不衰减", () => {
    const p = newPhantom();
    p.r = 30;
    for (let i = 0; i < 120; i++) updatePhantom(p, 1 / 60, { moving: false, speed: 0 }, 1, 95);
    expect(p.r).toBe(30);
  });

  it("attackSpeed 越高增长越快", () => {
    const slow = newPhantom();
    const fast = newPhantom();
    for (let i = 0; i < 180; i++) {
      updatePhantom(slow, 1 / 60, input(), 0.5, 95);
      updatePhantom(fast, 1 / 60, input(), 1.5, 95);
    }
    expect(fast.r).toBeGreaterThan(slow.r);
  });

  it("倍率:等大 1 倍,2 倍大 1.75 倍,不封顶", () => {
    expect(phantomMult(PHANTOM_BASE)).toBe(1);
    expect(phantomMult(PHANTOM_BASE * 2)).toBeCloseTo(1.75);
    expect(phantomMult(PHANTOM_BASE * 7)).toBeGreaterThan(5); // 诸葛亮满蓄的超蓄奖励
  });
});

describe("knockForce 击退质量(v2.2:力度 ÷ 体型)", () => {
  it("等大基础:满力度 150 冲量(飞行 ≈ 50px)", () => {
    expect(knockForce(KNOCK_BASE, 6)).toBeCloseTo(150, 5);
  });

  it("体型越大越难推:精英 r15 ×0.4,boss r22 ×0.27", () => {
    expect(knockForce(KNOCK_BASE, 15)).toBeCloseTo(60, 5);
    expect(knockForce(KNOCK_BASE, 22)).toBeCloseTo(150 / (22 / 6), 3);
    expect(knockForce(KNOCK_BASE, 8)).toBeCloseTo(112.5, 5);
  });

  it("boss 高抗性叠加后几乎纹丝不动(满蓄 ×3 也只有 ≈25 冲量,飞行 ≈8px)", () => {
    const v = knockForce(KNOCK_BASE * 3, 22, 1, 0.8);
    expect(v).toBeLessThan(30);
  });

  it("半径小于蛇头的小怪不额外放大", () => {
    expect(knockForce(300, 4)).toBe(300);
  });
});
