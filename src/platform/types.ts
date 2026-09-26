import type { RunState } from "../core/economy";

export interface ProgressData {
  bestWave: number;
  /** 已解锁成就 id 集(本地记录;Steam 上线后 activate 幂等对账) */
  achievements?: string[];
}

/** 玩家设置:主菜单可改,即时生效并持久化 */
export interface SettingsData {
  sfxVolume: number;
  bgmVolume: number;
  /** 一键静音(战斗中 M 键/暂停面板):压过两条音量,增益直接置 0 */
  muted: boolean;
  /** BGM 曲目索引(内置曲目表,循环切换) */
  bgmTrack: number;
  screenShake: boolean;
  damageNumbers: boolean;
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
  /** Steam Rich Presence;Web 构建下为空实现。传入一句话状态(如"征战 · 第 3 关") */
  setRichPresence(status: string): void;
  /** run 存档:roguelite 中断续玩 */
  loadRun(): RunState | null;
  saveRun(run: RunState): void;
  clearRun(): void;
  loadSettings(): SettingsData | null;
  saveSettings(data: SettingsData): void;
}
