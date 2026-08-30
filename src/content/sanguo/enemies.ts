import type { EnemyDef, EnemyId } from "../../core/types";
import { C } from "./palette";

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  huangjin: {
    id: "huangjin",
    name: "黄巾兵",
    hp: 18,
    dmg: 6,
    moveSpeed: 34,
    w: 18,
    h: 7,
    radius: 9,
    gold: 1,
    color: C.yellow2(0),
  },
  huangjinElite: {
    id: "huangjinElite",
    name: "黄巾头目",
    hp: 95,
    dmg: 12,
    moveSpeed: 26,
    w: 34,
    h: 14,
    radius: 16,
    gold: 6,
    color: C.yellow2(-2),
  },
};
