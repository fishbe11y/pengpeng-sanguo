export interface ProgressData {
  bestWave: number;
  /** 已解锁成就 id 集(本地记录;Steam 上线后 activate 幂等对账) */
  achievements?: string[];
}

/**
 * 成就解锁合并(纯函数):去重 + 保留 bestWave。
 * fresh=true 时 data 为应写入的新进度;false 时原样返回。
 */
export function mergeAchievementUnlock(
  prev: ProgressData | null,
  id: string,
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
