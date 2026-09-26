import { describe, expect, it } from "vitest";
import { mergeAchievementUnlock } from "../src/core/achievements";
import { ACH, ACH_DEFS } from "../src/platform/achievements";
import type { ProgressData } from "../src/platform/types";

describe("成就解锁合并(纯函数)", () => {
  it("无进度时首次解锁:fresh 且 bestWave 保留为 0", () => {
    const { fresh, data } = mergeAchievementUnlock(null, ACH.FIRST_CLEAR);
    expect(fresh).toBe(true);
    expect(data).toEqual({ bestWave: 0, achievements: ["first_clear"] });
  });

  it("已有进度:追加成就且保留 bestWave 与既有成就", () => {
    const prev: ProgressData = { bestWave: 12, achievements: [ACH.FIRST_CLEAR] };
    const { fresh, data } = mergeAchievementUnlock(prev, ACH.SLAY_BOSS);
    expect(fresh).toBe(true);
    expect(data).toEqual({ bestWave: 12, achievements: ["first_clear", "slay_boss"] });
  });

  it("重复解锁去重:原进度原样返回", () => {
    const prev: ProgressData = { bestWave: 12, achievements: [ACH.FIRST_CLEAR] };
    const { fresh, data } = mergeAchievementUnlock(prev, ACH.FIRST_CLEAR);
    expect(fresh).toBe(false);
    expect(data).toBe(prev);
  });

  it("无 achievements 字段的旧档按空集处理", () => {
    const prev: ProgressData = { bestWave: 5 };
    const { fresh, data } = mergeAchievementUnlock(prev, ACH.REACH_10);
    expect(fresh).toBe(true);
    expect(data).toEqual({ bestWave: 5, achievements: ["reach_10"] });
  });
});

describe("成就表完备性", () => {
  it("每个成就 id 都有展示文案", () => {
    for (const id of Object.values(ACH)) {
      const def = ACH_DEFS[id];
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.desc.length).toBeGreaterThan(0);
    }
  });
});
