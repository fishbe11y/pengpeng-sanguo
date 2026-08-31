import type { RunState } from "../core/economy";

export interface ProgressData {
  bestWave: number;
}

/**
 * 平台能力收口:Web(localStorage)/ 将来的 Electron+Steam(steamworks.js)
 * 各给一个实现,游戏代码只依赖本接口。
 */
export interface Platform {
  loadProgress(): ProgressData | null;
  saveProgress(data: ProgressData): void;
  /** Steam 成就桩;Web 构建下为空实现 */
  unlockAchievement(id: string): void;
  /** run 存档:roguelite 中断续玩 */
  loadRun(): RunState | null;
  saveRun(run: RunState): void;
  clearRun(): void;
}
