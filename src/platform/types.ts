import type { ProgressData } from "../core/achievements";
import type { RunState } from "../core/economy";
import type { SettingsData } from "../core/settings";

export type { ProgressData, SettingsData };

/**
 * 平台能力收口:Web(localStorage)/ 将来的 Electron+Steam(steamworks.js)
 * 各给一个实现,游戏代码只依赖本接口。
 */
export interface Platform {
  loadProgress(): ProgressData | null;
  saveProgress(data: ProgressData): void;
  /** Steam 成就桩;Web 构建下为空实现 */
  unlockAchievement(id: string): void;
  /** Steam Rich Presence;Web 构建下为空实现。传入一句话状态(如"征战 · 第 3 关") */
  setRichPresence(status: string): void;
  /** run 存档:roguelite 中断续玩 */
  loadRun(): RunState | null;
  saveRun(run: RunState): void;
  clearRun(): void;
  loadSettings(): SettingsData | null;
  saveSettings(data: SettingsData): void;
}
