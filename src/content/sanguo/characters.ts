import type { CharacterDef, CharacterId } from "../../core/types";
import { C } from "./palette";

/**
 * 首批 8 武将。ROSTER 顺序 = 开局与"每 3 波来投"的招募顺序:
 * 前 3 名开局上阵,其余随波次加入。
 */
export const ROSTER: CharacterDef[] = [
  {
    id: "guanping",
    name: "关平",
    classes: ["spear"],
    tier: 1,
    color: C.red(0),
    stats: { hp: 75, dmg: 10, attackSpeed: 0.7, range: 18, moveSpeed: 60 },
    behavior: "spearThrust",
  },
  {
    id: "huatuo",
    name: "华佗",
    classes: ["healer"],
    tier: 2,
    color: C.yellow(0),
    stats: { hp: 60, dmg: 8, attackSpeed: 0.5, range: 80, moveSpeed: 60 },
    behavior: "heal",
  },
  {
    id: "zhangfei",
    name: "张飞",
    classes: ["spear", "cavalry"],
    tier: 3,
    color: C.red(-1),
    stats: { hp: 110, dmg: 13, attackSpeed: 0.6, range: 18, moveSpeed: 60 },
    behavior: "charge",
  },
  {
    id: "zhaoyun",
    name: "赵云",
    classes: ["cavalry", "archer"],
    tier: 3,
    color: C.orange(-1),
    stats: { hp: 95, dmg: 10, attackSpeed: 0.9, range: 75, moveSpeed: 60 },
    behavior: "arrow",
  },
  {
    id: "huangzhong",
    name: "黄忠",
    classes: ["archer"],
    tier: 3,
    color: C.green(0),
    stats: { hp: 65, dmg: 12, attackSpeed: 0.85, range: 95, moveSpeed: 60 },
    behavior: "arrow",
  },
  {
    id: "machao",
    name: "马超",
    classes: ["cavalry"],
    tier: 2,
    color: C.orange(0),
    stats: { hp: 90, dmg: 11, attackSpeed: 0.8, range: 20, moveSpeed: 60 },
    behavior: "charge",
  },
  {
    id: "zhugeliang",
    name: "诸葛亮",
    classes: ["strategist"],
    tier: 4,
    color: C.blue(0),
    stats: { hp: 55, dmg: 16, attackSpeed: 0.5, range: 85, moveSpeed: 60 },
    behavior: "fireball",
  },
  {
    id: "liubei",
    name: "刘备",
    classes: ["cavalry", "healer"],
    tier: 2,
    color: C.orange(-2),
    stats: { hp: 85, dmg: 8, attackSpeed: 0.55, range: 80, moveSpeed: 60 },
    behavior: "heal",
  },
];

export const CHARACTER_BY_ID = Object.fromEntries(ROSTER.map((c) => [c.id, c])) as Record<
  CharacterId,
  CharacterDef
>;
