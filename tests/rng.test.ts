import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";

describe("Rng", () => {
  it("同种子产生一致序列", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("float/int 在界内", () => {
    const r = new Rng(7);
    for (let i = 0; i < 500; i++) {
      const f = r.float(3, 9);
      expect(f).toBeGreaterThanOrEqual(3);
      expect(f).toBeLessThan(9);
      const n = r.int(1, 6);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(6);
    }
  });

  it("weightedPick 尊重权重,权重 0 不会被选中", () => {
    const r = new Rng(99);
    const counts = { a: 0, b: 0 };
    for (let i = 0; i < 1000; i++) {
      const pick = r.weightedPick(["a", "b"] as const, (it) => (it === "a" ? 1 : 0));
      counts[pick]++;
    }
    expect(counts.b).toBe(0);
    expect(counts.a).toBe(1000);
  });
});
