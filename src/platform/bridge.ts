/**
 * preload 暴露在 window.sanguoSteam 上的 IPC 桥(electron/preload.cjs contextBridge)。
 * 渲染层唯一的 Electron 感知点:桥不存在(纯浏览器/node 测试)时平台层回落 web 实现。
 */
export type SaveKind = "progress" | "run" | "settings";

export interface SteamBridge {
  /** 读主进程侧存档原始 JSON;无档/null 失败均返回 null */
  readSave(kind: SaveKind): Promise<string | null>;
  /** 写主进程侧存档(Steam Cloud + userData 文件镜像) */
  writeSave(kind: SaveKind, json: string): Promise<boolean>;
  clearSave(kind: SaveKind): Promise<boolean>;
  unlockAchievement(id: string): Promise<boolean>;
  setRichPresence(status: string): Promise<boolean>;
}

function isBridge(v: unknown): v is SteamBridge {
  if (!v || typeof v !== "object") return false;
  const b = v as Record<string, unknown>;
  const fns = ["readSave", "writeSave", "clearSave", "unlockAchievement", "setRichPresence"];
  return fns.every((k) => typeof b[k] === "function");
}

/** Electron 壳内返回桥,否则 null;node(测试)环境无 window 也安全 */
export function getSteamBridge(): SteamBridge | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { sanguoSteam?: unknown };
  return isBridge(w.sanguoSteam) ? w.sanguoSteam : null;
}
