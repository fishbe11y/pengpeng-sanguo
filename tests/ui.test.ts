import { describe, expect, it } from "vitest";
import { rectContains, rectFromCenter, wrapIndex } from "../src/game/ui";

describe("轻量 Canvas UI 盒模型原语", () => {
  it("rectFromCenter 按中心点计算左上角坐标", () => {
    expect(rectFromCenter(100, 50, 40, 20)).toEqual({ x: 80, y: 40, w: 40, h: 20 });
  });

  it("rectContains 边界闭区间判定准确", () => {
    const r = { x: 10, y: 20, w: 30, h: 40 };
    expect(rectContains(r, 10, 20)).toBe(true);
    expect(rectContains(r, 40, 60)).toBe(true);
    expect(rectContains(r, 9.9, 20)).toBe(false);
    expect(rectContains(r, 40.1, 60)).toBe(false);
  });

  it("wrapIndex 环形步进处理未选中与越界", () => {
    expect(wrapIndex(-1, 1, 4)).toBe(0);
    expect(wrapIndex(-1, -1, 4)).toBe(3);
    expect(wrapIndex(0, -1, 4)).toBe(3);
    expect(wrapIndex(3, 1, 4)).toBe(0);
    expect(wrapIndex(0, 1, 0)).toBe(-1);
  });
});
