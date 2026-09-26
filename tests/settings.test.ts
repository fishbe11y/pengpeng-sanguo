import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings } from "../src/core/settings";

describe("mergeSettings", () => {
  it("空档/坏档回落默认值", () => {
    expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings("junk" as unknown as Record<string, never>)).toEqual(DEFAULT_SETTINGS);
  });

  it("合法字段保留", () => {
    expect(
      mergeSettings({ sfxVolume: 0.3, bgmVolume: 0.9, screenShake: false, damageNumbers: false }),
    ).toEqual({
      sfxVolume: 0.3,
      bgmVolume: 0.9,
      muted: DEFAULT_SETTINGS.muted,
      bgmTrack: DEFAULT_SETTINGS.bgmTrack,
      screenShake: false,
      damageNumbers: false,
    });
    expect(mergeSettings({ bgmTrack: 2 }).bgmTrack).toBe(2);
    expect(mergeSettings({ bgmTrack: -1 }).bgmTrack).toBe(DEFAULT_SETTINGS.bgmTrack);
    expect(mergeSettings({ muted: true }).muted).toBe(true);
    expect(mergeSettings({ muted: "yes" } as never).muted).toBe(DEFAULT_SETTINGS.muted);
  });

  it("缺失字段回落默认,非法类型不透传", () => {
    expect(mergeSettings({ screenShake: false })).toEqual({
      ...DEFAULT_SETTINGS,
      screenShake: false,
    });
    expect(mergeSettings({ sfxVolume: "loud" } as never).sfxVolume).toBe(DEFAULT_SETTINGS.sfxVolume);
  });

  it("音量钳制在 0..1,非数字回落默认", () => {
    expect(mergeSettings({ sfxVolume: 1.7 }).sfxVolume).toBe(1);
    expect(mergeSettings({ sfxVolume: -3 }).sfxVolume).toBe(0);
    expect(mergeSettings({ bgmVolume: Number.NaN }).bgmVolume).toBe(DEFAULT_SETTINGS.bgmVolume);
    expect(mergeSettings({ bgmVolume: "loud" } as never).bgmVolume).toBe(DEFAULT_SETTINGS.bgmVolume);
  });

  it("不污染默认值对象", () => {
    mergeSettings({ sfxVolume: 0, bgmVolume: 0, screenShake: false, damageNumbers: false });
    expect(DEFAULT_SETTINGS.sfxVolume).toBe(0.8);
    expect(DEFAULT_SETTINGS.screenShake).toBe(true);
  });
});
