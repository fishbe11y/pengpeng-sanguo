import { platform } from "../platform";
import type { AchievementId } from "../platform/achievements";
import type { ProgressData } from "../platform/types";

/**
 * 成就解锁合并(纯函数):去重 + 保留 bestWave。
 * fresh=true 时 data 为应写入的新进度;false 时原样返回。
 */
export function mergeAchievementUnlock(
  prev: ProgressData | null,
  id: AchievementId,
): { fresh: boolean; data: ProgressData } {
  const list = prev?.achievements ?? [];
  if (list.includes(id)) {
    return { fresh: false, data: prev ?? { bestWave: 0 } };
  }
  return {
    fresh: true,
    data: { bestWave: prev?.bestWave ?? 0, achievements: [...list, id] },
  };
}

/** 记录成就解锁到本地进度;返回是否为首次解锁(调用方据此决定是否播演出) */
export function recordAchievementUnlocked(id: AchievementId): boolean {
  const { fresh, data } = mergeAchievementUnlock(platform.loadProgress(), id);
  if (fresh) platform.saveProgress(data);
  return fresh;
}
