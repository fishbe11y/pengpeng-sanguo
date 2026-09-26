import { platform } from "../platform";
import type { SettingsData } from "../platform/types";

export const DEFAULT_SETTINGS: SettingsData = {
  sfxVolume: 0.8,
  bgmVolume: 0.5,
  muted: false,
  bgmTrack: 0,
  screenShake: true,
  damageNumbers: true,
};

/** 音量字段:仅接受有限数字,否则回落默认(坏档对抗),再钳制到 0..1 */
function pickVolume(v: unknown, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(1, Math.max(0, v));
}

/** 存档合并:逐字段校验类型与范围,缺失/非法字段回落默认值(可对抗旧档/坏档) */
export function mergeSettings(raw: Partial<SettingsData> | null | undefined): SettingsData {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_SETTINGS };
  return {
    sfxVolume: pickVolume(raw.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    bgmVolume: pickVolume(raw.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
    muted: typeof raw.muted === "boolean" ? raw.muted : DEFAULT_SETTINGS.muted,
    bgmTrack:
      typeof raw.bgmTrack === "number" && Number.isFinite(raw.bgmTrack) && raw.bgmTrack >= 0
        ? Math.floor(raw.bgmTrack)
        : DEFAULT_SETTINGS.bgmTrack,
    screenShake: typeof raw.screenShake === "boolean" ? raw.screenShake : DEFAULT_SETTINGS.screenShake,
    damageNumbers:
      typeof raw.damageNumbers === "boolean" ? raw.damageNumbers : DEFAULT_SETTINGS.damageNumbers,
  };
}

/** 全局设置单例;BootScene 调 loadSettings 完成初始化,各处改完调 saveSettings */
export const settings: SettingsData = { ...DEFAULT_SETTINGS };

export function loadSettingsInto(prefill?: Partial<SettingsData>): SettingsData {
  Object.assign(settings, mergeSettings(prefill ?? platform.loadSettings()));
  return settings;
}

export function saveSettings(): void {
  platform.saveSettings({ ...settings });
}
