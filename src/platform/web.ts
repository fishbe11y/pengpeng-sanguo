import { type RunState, migrateRun } from "../core/economy";
import type { Platform, ProgressData, SettingsData } from "./types";

export const PROGRESS_KEY = "sanguo-rx:progress";
export const RUN_KEY = "sanguo-rx:run";
export const SETTINGS_KEY = "sanguo-rx:settings";

export const webPlatform: Platform = {
  loadProgress(): ProgressData | null {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      return raw ? (JSON.parse(raw) as ProgressData) : null;
    } catch {
      return null;
    }
  },
  saveProgress(data: ProgressData): void {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(data));
    } catch {
      // 隐私模式等场景下不可写,静默忽略
    }
  },
  unlockAchievement(): void {
    // Web 构建无成就系统
  },
  setRichPresence(): void {
    // Web 构建无 Rich Presence
  },
  loadRun(): RunState | null {
    try {
      const raw = localStorage.getItem(RUN_KEY);
      if (!raw) return null;
      // 旧档迁移(缺失字段补默认)集中在 economy.migrateRun
      return migrateRun(JSON.parse(raw));
    } catch {
      return null;
    }
  },
  saveRun(run: RunState): void {
    try {
      localStorage.setItem(RUN_KEY, JSON.stringify(run));
    } catch {
      // 同上
    }
  },
  clearRun(): void {
    try {
      localStorage.removeItem(RUN_KEY);
    } catch {
      // 同上
    }
  },
  loadSettings(): SettingsData | null {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? (JSON.parse(raw) as SettingsData) : null;
    } catch {
      return null;
    }
  },
  saveSettings(data: SettingsData): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(data));
    } catch {
      // 同上
    }
  },
};
