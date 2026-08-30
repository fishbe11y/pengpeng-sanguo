import type { EnemyDef, EnemyId } from "../../core/types";
import { C } from "./palette";

/** 灰白色系敌人:让彩色武将在画面里跳出来(对齐原作 Seeker 的配色策略) */
export const ENEMIES: Record<EnemyId, EnemyDef> = {
  huangjin: {
    id: "huangjin",
    name: "黄巾兵",
    hp: 18,
    dmg: 6,
    moveSpeed: 34,
    w: 16,
    h: 16,
    radius: 8,
    gold: 1,
    color: C.fgAlt(0),
  },
  huangjinElite: {
    id: "huangjinElite",
    name: "黄巾头目",
    hp: 95,
    dmg: 12,
    moveSpeed: 26,
    w: 30,
    h: 30,
    radius: 15,
    gold: 6,
    color: C.fgAlt(-2),
  },
};
