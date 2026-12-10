import { describe, expect, it } from "vitest";
import { C, luminance } from "../src/content/sanguo/palette";
import { BOARD_COLOR } from "../src/game/background";
import { type BrushGraphics, drawBrushBar, drawBrushButton } from "../src/game/brush";
import { UI } from "../src/game/ui";

interface DrawOp {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  alpha: number;
}

class MockBrushCanvas implements BrushGraphics {
  readonly ops: DrawOp[] = [];
  private curColor = 0;
  private curAlpha = 1;

  fillStyle(color: number, alpha = 1): void {
    this.curColor = color;
    this.curAlpha = alpha;
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    this.ops.push({ x, y, w, h, color: this.curColor, alpha: this.curAlpha });
  }
}

describe("luminance hierarchy (experiment 1)", () => {
  it("keeps strict bottom-up luminance order from board to cards and accents", () => {
    const lBoard = luminance(BOARD_COLOR.base);
    const lRiver = luminance(BOARD_COLOR.river);
    const lPanel = luminance(UI.color.panelBg);
    const lBtn = luminance(UI.color.btnBg);
    const lCard = luminance(UI.color.cardBg);
    const lChip = luminance(UI.color.chipBg);
    const lHover = luminance(UI.color.cardBgHover);
    const lBorder = luminance(UI.color.border);

    expect(lBoard).toBeLessThan(lRiver);
    expect(lRiver).toBeLessThan(lPanel);
    expect(lPanel).toBeLessThan(lBtn);
    expect(lBtn).toBeLessThan(lCard);
    expect(lCard).toBeLessThan(lChip);
    expect(lChip).toBeLessThan(lHover);
    expect(lHover).toBeLessThan(lBorder);
  });
});

describe("pixel brushstroke primitives (experiment 2)", () => {
  it("draws integer-aligned brush bars with monotonic pigment coverage and feibai split", () => {
    const pigmentColor = C.green(0);
    const trackColor = 0x090806;
    const rimColor = 0x4a3d2a;

    const countPigmentPixels = (ratio: number): Set<string> => {
      const g = new MockBrushCanvas();
      drawBrushBar(g, 24, 68, 64, 3, ratio, pigmentColor);
      const px = new Set<string>();
      for (const op of g.ops) {
        expect(Number.isInteger(op.x)).toBe(true);
        expect(Number.isInteger(op.y)).toBe(true);
        expect(Number.isInteger(op.w)).toBe(true);
        expect(Number.isInteger(op.h)).toBe(true);
        expect(op.w).toBeGreaterThan(0);
        expect(op.h).toBeGreaterThan(0);
        if (op.color === trackColor || op.color === rimColor) continue;
        for (let dx = 0; dx < op.w; dx++) {
          for (let dy = 0; dy < op.h; dy++) {
            px.add(`${op.x + dx},${op.y + dy}`);
          }
        }
      }
      return px;
    };

    expect(countPigmentPixels(0).size).toBe(0);
    // 极低残血(0.5%)仍保底显示,避免活单位空条误判为阵亡
    expect(countPigmentPixels(0.005).size).toBeGreaterThan(0);

    const p25 = countPigmentPixels(0.25);
    const p50 = countPigmentPixels(0.5);
    const p75 = countPigmentPixels(0.75);
    const p100 = countPigmentPixels(1);
    expect(p25.size).toBeLessThan(p50.size);
    expect(p50.size).toBeLessThan(p75.size);
    expect(p75.size).toBeLessThan(p100.size);

    // 验证起笔顿锋(4px 高) > 腰部提锋(2px 高) 与 尾端飞白中空断口
    const colHeight = (colX: number): number => {
      let n = 0;
      for (let y = 66; y <= 72; y++) {
        if (p100.has(`${colX},${y}`)) n++;
      }
      return n;
    };
    expect(colHeight(24 + 2)).toBe(4); // 起笔顿笔(向上顿出 1px)
    expect(colHeight(24 + 40)).toBe(2); // 腰部提笔收窄
    expect(p100.has(`${24 + 62},68`)).toBe(false); // 上毫飞白断口
    expect(p100.has(`${24 + 63},68`)).toBe(true); // 尾端飞白断续墨点
  });

  it("keeps button brushstroke borders deterministic, seed-varied, and clear of label safe zones", () => {
    const fill = UI.color.btnBg;
    const border = UI.color.seal;

    const renderBtn = (
      w: number,
      h: number,
      opts: { primary?: boolean; compact?: boolean; seed: number },
    ) => {
      const g = new MockBrushCanvas();
      drawBrushButton(g, 100, 200, w, h, { fill, border, ...opts });
      return g.ops;
    };

    // 同一 seed 跨帧完全确定(零随机闪烁),不同 seed 飞白位置错开
    const frameA = renderBtn(130, 28, { primary: true, seed: 3 });
    const frameB = renderBtn(130, 28, { primary: true, seed: 3 });
    const otherSeed = renderBtn(130, 28, { primary: false, seed: 0 });
    expect(frameA).toEqual(frameB);
    expect(frameA).not.toEqual(otherSeed);

    // 主按钮(130×28,文字 scale 2 占高 24px):中央文字区 [x+16..x+w-16, y+3..y+h-3] 严禁任何描边像素穿字
    for (const op of frameA) {
      expect(op.w).toBeGreaterThan(0);
      expect(op.h).toBeGreaterThan(0);
      if (op.color === fill) continue;
      for (let dx = 0; dx < op.w; dx++) {
        for (let dy = 0; dy < op.h; dy++) {
          const px = op.x + dx;
          const py = op.y + dy;
          const inTextZone = px >= 100 + 16 && px < 100 + 130 - 16 && py >= 200 + 3 && py < 200 + 28 - 3;
          expect(inTextZone).toBe(false);
        }
      }
    }

    // 紧凑锁定按钮(64×16,文字 12px):中央文字区 [x+14..x+w-14, y+2..y+h-2] 同样严禁穿字
    const lockOps = renderBtn(64, 16, { compact: true, seed: 10 });
    for (const op of lockOps) {
      if (op.color === fill) continue;
      for (let dx = 0; dx < op.w; dx++) {
        for (let dy = 0; dy < op.h; dy++) {
          const px = op.x + dx;
          const py = op.y + dy;
          const inTextZone = px >= 100 + 14 && px < 100 + 64 - 14 && py >= 200 + 2 && py < 200 + 16 - 2;
          expect(inTextZone).toBe(false);
        }
      }
    }
  });
});
