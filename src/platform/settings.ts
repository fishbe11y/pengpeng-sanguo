import { DEFAULT_SETTINGS, type SettingsData, mergeSettings } from "../core/settings";
import { platform } from "./index";

export type { SettingsData };

/** 全局设置运行时单例;BootScene 调 loadSettingsInto 初始化,各处修改后调 saveSettings */
export const settings: SettingsData = { ...DEFAULT_SETTINGS };

export function loadSettingsInto(prefill?: Partial<SettingsData>): SettingsData {
  Object.assign(settings, mergeSettings(prefill ?? platform.loadSettings()));
  return settings;
}

export function saveSettings(): void {
  platform.saveSettings({ ...settings });
}
