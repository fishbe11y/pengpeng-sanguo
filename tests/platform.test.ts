import { describe, expect, it } from "vitest";
import { freshRun } from "../src/core/economy";
import { DEFAULT_SETTINGS } from "../src/core/settings";
import { platform } from "../src/platform";
import { ACH } from "../src/platform/achievements";
import type { SaveKind, SteamBridge } from "../src/platform/bridge";
import { createSteamPlatform } from "../src/platform/steam";
import { webPlatform } from "../src/platform/web";

/** node 环境(无 window / 无 localStorage)下选 web 平台 */
describe("platform 选择", () => {
  it("无桥环境回落 webPlatform", () => {
    expect(platform).toBe(webPlatform);
  });
});

/** 内存假桥:记录写入,读永远无档 */
function fakeBridge(): SteamBridge & {
  written: [SaveKind, string][];
  cleared: SaveKind[];
  achievements: string[];
  presence: string[];
} {
  const b = {
    written: [] as [SaveKind, string][],
    cleared: [] as SaveKind[],
    achievements: [] as string[],
    presence: [] as string[],
    readSave: () => Promise.resolve(null),
    writeSave: (kind: SaveKind, json: string) => {
      b.written.push([kind, json]);
      return Promise.resolve(true);
    },
    clearSave: (kind: SaveKind) => {
      b.cleared.push(kind);
      return Promise.resolve(true);
    },
    unlockAchievement: (id: string) => {
      b.achievements.push(id);
      return Promise.resolve(true);
    },
    setRichPresence: (status: string) => {
      b.presence.push(status);
      return Promise.resolve(true);
    },
  };
  return b;
}

describe("steam 平台(桥接镜像)", () => {
  it("读路径委托本地缓存(node 下为空)", () => {
    const p = createSteamPlatform(fakeBridge());
    expect(p.loadProgress()).toBeNull();
    expect(p.loadRun()).toBeNull();
    expect(p.loadSettings()).toBeNull();
  });

  it("写路径镜像到主进程桥", async () => {
    const bridge = fakeBridge();
    const p = createSteamPlatform(bridge);
    p.saveProgress({ bestWave: 7 });
    p.saveRun(freshRun());
    p.saveSettings({ ...DEFAULT_SETTINGS });
    p.clearRun();
    p.unlockAchievement(ACH.SLAY_BOSS);
    p.setRichPresence("征战 · 第 3 关");
    await Promise.resolve(); // flush fire-and-forget 的 promise
    expect(bridge.written.map(([k]) => k)).toEqual(["progress", "run", "settings"]);
    expect(JSON.parse(bridge.written[0][1])).toEqual({ bestWave: 7 });
    expect(bridge.cleared).toEqual(["run"]);
    expect(bridge.achievements).toEqual(["slay_boss"]);
    expect(bridge.presence).toEqual(["征战 · 第 3 关"]);
  });
});

describe("成就表", () => {
  it("id 唯一且符合 steamworks 命名(小写+下划线)", () => {
    const ids = Object.values(ACH);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9_]+$/);
  });
});
