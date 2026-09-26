import type { RunState } from "../core/economy";
import type { SaveKind, SteamBridge } from "./bridge";
import type { Platform, ProgressData, SettingsData } from "./types";
import { PROGRESS_KEY, RUN_KEY, SETTINGS_KEY, webPlatform } from "./web";

/**
 * Electron+Steam 壳的平台实现。
 * 同步层复用 localStorage(Electron 是 Chromium,天然可用):接口是同步的,读全走本地缓存;
 * 写操作"写穿"——先落 localStorage 保证即时持久,再异步镜像给主进程(Steam Cloud + 文件)。
 * 主进程在启动时把云端/文件存档回灌进 localStorage(见 primeSavesFromMain),
 * 所以 Electron 环境下 localStorage 是缓存而非真相源。
 */
export function createSteamPlatform(bridge: SteamBridge): Platform {
  const sync = webPlatform;
  const mirror = (kind: SaveKind, json: string): void => {
    void bridge.writeSave(kind, json).catch(() => {});
  };
  return {
    loadProgress: () => sync.loadProgress(),
    saveProgress: (data: ProgressData) => {
      sync.saveProgress(data);
      mirror("progress", JSON.stringify(data));
    },
    unlockAchievement: (id: string) => {
      void bridge.unlockAchievement(id).catch(() => {});
    },
    setRichPresence: (status: string) => {
      void bridge.setRichPresence(status).catch(() => {});
    },
    loadRun: () => sync.loadRun(),
    saveRun: (run: RunState) => {
      sync.saveRun(run);
      mirror("run", JSON.stringify(run));
    },
    clearRun: () => {
      sync.clearRun();
      void bridge.clearSave("run").catch(() => {});
    },
    loadSettings: () => sync.loadSettings(),
    saveSettings: (data: SettingsData) => {
      sync.saveSettings(data);
      mirror("settings", JSON.stringify(data));
    },
  };
}

const LOCAL_KEYS: Record<SaveKind, string> = {
  progress: PROGRESS_KEY,
  run: RUN_KEY,
  settings: SETTINGS_KEY,
};

/**
 * 启动回灌:主进程侧存档(云端/文件)无条件覆盖本地缓存。
 * 只在 Electron 壳内有意义;文件不存在或 IPC 失败时保持本地原样(首次启动/无 Steam 均安全)。
 * 冲突策略 v1 = 主进程侧赢(浏览器档与 Electron 档互不相通,跨设备靠 Steam Cloud)。
 */
export async function primeSavesFromMain(bridge: SteamBridge): Promise<void> {
  const kinds: SaveKind[] = ["progress", "run", "settings"];
  await Promise.all(
    kinds.map(async (kind) => {
      try {
        const raw = await bridge.readSave(kind);
        if (typeof raw === "string" && raw.length > 0) {
          localStorage.setItem(LOCAL_KEYS[kind], raw);
        }
      } catch {
        // 主进程不可达/无档:保持本地
      }
    }),
  );
}
