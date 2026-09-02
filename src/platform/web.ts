import type { RunState } from "../core/economy";
import type { Platform, ProgressData, SettingsData } from "./types";

const KEY = "sanguo-rx:progress";
const RUN_KEY = "sanguo-rx:run";
const SETTINGS_KEY = "sanguo-rx:settings";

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
  loadRun(): RunState | null {
    try {
      const raw = localStorage.getItem(RUN_KEY);
      if (!raw) return null;
      const run = JSON.parse(raw) as RunState;
      // 旧档迁移:Stage 3 前的存档没有 passives 字段
      if (!run.passives) run.passives = [];
      return run;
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
