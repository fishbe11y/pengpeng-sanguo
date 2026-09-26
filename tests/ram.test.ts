import { describe, expect, it } from "vitest";
import {
  KNOCK_BASE,
  PHANTOM_BASE,
  canOverpower,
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

  it("增长速率 = 24 × attackSpeed(v6)", () => {
    const p = newPhantom();
    updatePhantom(p, 1, input(), 1, 95);
    expect(p.r).toBeCloseTo(PHANTOM_BASE + 24, 5);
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

describe("knockForce 击退质量(v2.2:力度 ÷ 体型;v6 半径 ×4/3)", () => {
  it("等大基础:满力度 200 冲量(飞行 ≈ 67px)", () => {
    expect(knockForce(KNOCK_BASE, 10)).toBeCloseTo(200, 5);
  });

  it("体型越大越难推:精英 r20 ×0.6,boss r29 ×0.69,杂兵 r11 钳满", () => {
    expect(knockForce(KNOCK_BASE, 20)).toBeCloseTo(120, 5);
    expect(knockForce(KNOCK_BASE, 29)).toBeCloseTo(200 / (29 / 12), 3);
    expect(knockForce(KNOCK_BASE, 11)).toBe(200); // 杂兵 r11 < 蛇头 r12:质量钳制为 1
  });

  it("boss 高抗性叠加后几乎纹丝不动(满蓄 ×3 也只有 ≈33 冲量,飞行 ≈11px)", () => {
    const v = knockForce(KNOCK_BASE * 3, 29, 1, 0.8);
    expect(v).toBeLessThan(50);
  });

  it("半径小于蛇头的小怪不额外放大", () => {
    expect(knockForce(300, 5)).toBe(300);
  });
});

describe("canOverpower 撞过判定(v5 轮换门控;v6 数值)", () => {
  it("虚影 ≥ 敌体型才算撞过(等大即撞过)", () => {
    expect(canOverpower(10, 5)).toBe(true);
    expect(canOverpower(11, 11)).toBe(true);
  });

  it("体型小撞不过:近战上限(range20 → 26)顶不动 boss(29)", () => {
    expect(canOverpower(26, 29)).toBe(false);
    // 远程高 range(上限 46)吃得下 boss
    expect(canOverpower(48, 29)).toBe(true);
  });

  it("蓄力成长后可翻盘:8 顶不过头目 20,涨到 20 就能撞过", () => {
    expect(canOverpower(10, 20)).toBe(false);
    expect(canOverpower(20, 20)).toBe(true);
  });
});
