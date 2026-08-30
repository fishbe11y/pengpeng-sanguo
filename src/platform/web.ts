import type { Platform, ProgressData } from "./types";

const KEY = "sanguo-rx:progress";

export const webPlatform: Platform = {
  loadProgress(): ProgressData | null {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as ProgressData) : null;
    } catch {
      return null;
    }
  },
  saveProgress(data: ProgressData): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // 隐私模式等场景下不可写,静默忽略
    }
  },
  unlockAchievement(): void {
    // Web 构建无成就系统
  },
};
