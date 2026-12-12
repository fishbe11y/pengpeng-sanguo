import { describe, expect, it } from "vitest";
import { ScreenShake } from "../src/core/shake";

describe("ScreenShake (trauma²)", () => {
  it("trauma 累加并钳制在 [0, 1],非正数忽略", () => {
    const s = new ScreenShake(8, 1.5);
    s.add(-0.2);
    s.add(0);
    expect(s.trauma).toBe(0);
    s.add(0.4);
    s.add(0.9);
    expect(s.trauma).toBe(1);
  });

  it("振幅按 trauma² 非线性缩放且输出为整像素", () => {
    const low = new ScreenShake(10, 0);
    const high = new ScreenShake(10, 0);
    low.add(0.25);
    high.add(1);
    let maxLow = 0;
    let maxHigh = 0;
    for (let i = 0; i < 60; i++) {
      const a = low.step(1 / 60);
      const b = high.step(1 / 60);
      expect(Number.isInteger(a.x)).toBe(true);
      expect(Number.isInteger(a.y)).toBe(true);
      expect(Number.isInteger(b.x)).toBe(true);
      expect(Number.isInteger(b.y)).toBe(true);
      maxLow = Math.max(maxLow, Math.abs(a.x), Math.abs(a.y));
      maxHigh = Math.max(maxHigh, Math.abs(b.x), Math.abs(b.y));
    }
    expect(maxLow).toBeLessThanOrEqual(1);
    expect(maxHigh).toBeGreaterThanOrEqual(6);
  });

  it("按 decay 衰减归零后 offset 回到 (0, 0)", () => {
    const s = new ScreenShake(8, 2);
    s.add(0.5);
    for (let i = 0; i < 20; i++) s.step(1 / 60);
    expect(s.trauma).toBe(0);
    expect(s.step(1 / 60)).toEqual({ x: 0, y: 0 });
  });

  it("reset 立刻清零 trauma 与偏移", () => {
    const s = new ScreenShake(8, 1);
    s.add(1);
    s.step(1 / 60);
    s.reset();
    expect(s.trauma).toBe(0);
    expect(s.offset).toEqual({ x: 0, y: 0 });
  });
});
