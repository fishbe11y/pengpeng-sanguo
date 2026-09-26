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
