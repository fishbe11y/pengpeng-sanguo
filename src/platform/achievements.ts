import { mergeAchievementUnlock } from "../core/achievements";
import { platform } from "./index";

/**
 * 成就清单:id 一经上架即冻结,须与 Steamworks 后台建表一一对应(建表按本文件为准)。
 * 触发点:首次克复/到达第 10 关 → ArenaScene.levelClear;首杀渠帅 → ArenaScene boss 死亡;
 * 通关进 NG+ → ArenaScene.advanceAfterClear(won)。Web 构建下 unlockAchievement 为空实现。
 */
export const ACH = {
  FIRST_CLEAR: "first_clear",
  REACH_10: "reach_10",
  SLAY_BOSS: "slay_boss",
  CLEAR_GAME: "clear_game",
} as const;

export type AchievementId = (typeof ACH)[keyof typeof ACH];

/** 展示用文案:解锁 toast 与将来的成就页共用;Steam 后台描述按此填写 */
export const ACH_DEFS: Record<AchievementId, { name: string; desc: string }> = {
  first_clear: { name: "首战告捷", desc: "首次克复任意关卡" },
  reach_10: { name: "十关连捷", desc: "单周目克复第 10 关" },
  slay_boss: { name: "渠帅授首", desc: "斩杀黄巾渠帅" },
  clear_game: { name: "直捣黄龙", desc: "通关 25 关,进入 NG+" },
};

/** 记录成就解锁到本地进度;返回是否为首次解锁(调用方据此决定是否播演出) */
export function recordAchievementUnlocked(id: AchievementId): boolean {
  const { fresh, data } = mergeAchievementUnlock(platform.loadProgress(), id);
  if (fresh) platform.saveProgress(data);
  return fresh;
}
