import { getSteamBridge } from "./bridge";
import { createSteamPlatform, primeSavesFromMain } from "./steam";
import type { Platform } from "./types";
import { webPlatform } from "./web";

/**
 * 平台选择收口:游戏代码只 import 本文件的 platform。
 * Electron 壳内(preload 注入桥)走 steam 实现,否则 localStorage(web)。
 */
const bridge = getSteamBridge();

export const platform: Platform = bridge ? createSteamPlatform(bridge) : webPlatform;
export const isSteamPlatform = bridge !== null;

/** Electron 模式下等主进程存档回灌完成;BootScene 在读设置/存档前 await 它 */
export const platformReady: Promise<void> = bridge ? primeSavesFromMain(bridge) : Promise.resolve();
