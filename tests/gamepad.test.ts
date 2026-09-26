import { describe, expect, it } from "vitest";
import { GamepadNav, type Pad } from "../src/game/gamepad";

/** 构造假 pad:按钮按下集合 + 左摇杆(横/纵两轴) */
function makePad(pressed: number[] = [], ax = 0, ay = 0): Pad {
  return {
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })),
    axes: [{ getValue: () => ax }, { getValue: () => ay }],
  };
}

describe("GamepadNav 边沿检测", () => {
  it("按键:按下沿触发一次,按住不重复,松开再按才触发", () => {
    const nav = new GamepadNav();
    expect(nav.pressed(makePad([0]), 0)).toBe(true);
    expect(nav.pressed(makePad([0]), 0)).toBe(false);
    expect(nav.pressed(makePad([]), 0)).toBe(false);
    expect(nav.pressed(makePad([0]), 0)).toBe(true);
  });

  it("摇杆:越过阈值触发,按住保持不重复,回中后可再触发", () => {
    const nav = new GamepadNav();
    expect(nav.vertical(makePad([], 0, 0.9))).toBe(1);
    expect(nav.vertical(makePad([], 0, 0.9))).toBe(0);
    expect(nav.vertical(makePad([], 0, 0.2))).toBe(0);
    expect(nav.vertical(makePad([], 0, -0.9))).toBe(-1);
    expect(nav.horizontal(makePad([], 0.9))).toBe(1);
    expect(nav.horizontal(makePad([], 0.9))).toBe(0);
    expect(nav.horizontal(makePad([], -0.9))).toBe(-1);
  });

  it("十字键与摇杆同源:任一方向源都走同一边沿状态", () => {
    const nav = new GamepadNav();
    // 十字键 down(button 13)按下
    expect(nav.vertical({ ...makePad([13]), down: true } as Pad)).toBe(1);
    expect(nav.vertical({ ...makePad([13]), down: true } as Pad)).toBe(0);
    // 摇杆同方向:十字键仍按住时不再触发
    expect(nav.vertical({ ...makePad([13]), down: true } as Pad)).toBe(0);
  });

  it("无 pad 稳定返回 0/false", () => {
    const nav = new GamepadNav();
    expect(nav.pressed(null, 0)).toBe(false);
    expect(nav.horizontal(null)).toBe(0);
    expect(nav.vertical(null)).toBe(0);
  });
});
