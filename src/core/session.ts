import type { RunState } from "./economy";

/** 当前 run 的进程内单例:ShopScene 与 ArenaScene 通过它传递状态 */
export const session: { run: RunState | null } = { run: null };
