import type { CharacterDef, CharacterId } from "../../core/types";
import { C } from "./palette";

/**
 * 8 武将花名册。Stage 2 起,队伍完全由商店购买/合成组建:
 * tier 即购买价格(1~4 金);lv3 为 3★ 数值加成,战斗特效类在 behaviors 内按 id 分支。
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
    lv3: { rangeMult: 1.4 },
    lv3Desc: "突刺范围 +40%",
  },
  {
    id: "huatuo",
    name: "华佗",
    classes: ["healer"],
    tier: 2,
    color: C.yellow(0),
    stats: { hp: 60, dmg: 8, attackSpeed: 0.5, range: 80, moveSpeed: 60 },
    behavior: "heal",
    lv3: { healMult: 2 },
    lv3Desc: "治疗量 ×2",
  },
  {
    id: "zhangfei",
    name: "张飞",
    classes: ["spear", "cavalry"],
    tier: 3,
    color: C.red(-1),
    stats: { hp: 110, dmg: 13, attackSpeed: 0.6, range: 18, moveSpeed: 60 },
    behavior: "charge",
    lv3Desc: "冲撞溅射:震波对目标周围造成一半伤害",
  },
  {
    id: "zhaoyun",
    name: "赵云",
    classes: ["cavalry", "archer"],
    tier: 3,
    color: C.orange(-1),
    stats: { hp: 95, dmg: 10, attackSpeed: 0.9, range: 75, moveSpeed: 60 },
    behavior: "arrow",
    lv3Desc: "额外射出两枚斜向箭",
  },
  {
    id: "huangzhong",
    name: "黄忠",
    classes: ["archer"],
    tier: 3,
    color: C.green(0),
    stats: { hp: 65, dmg: 12, attackSpeed: 0.85, range: 95, moveSpeed: 60 },
    behavior: "arrow",
    lv3: { aspdMult: 1.5 },
    lv3Desc: "攻速 +50%",
  },
  {
    id: "machao",
    name: "马超",
    classes: ["cavalry"],
    tier: 2,
    color: C.orange(0),
    stats: { hp: 90, dmg: 11, attackSpeed: 0.8, range: 20, moveSpeed: 60 },
    behavior: "charge",
    lv3: { moveMult: 1.3, aspdMult: 1.25 },
    lv3Desc: "移速 +30%,攻速 +25%",
  },
  {
    id: "zhugeliang",
    name: "诸葛亮",
    classes: ["strategist"],
    tier: 4,
    color: C.blue(0),
    stats: { hp: 55, dmg: 16, attackSpeed: 0.5, range: 85, moveSpeed: 60 },
    behavior: "fireball",
    lv3Desc: "火计范围 +60%",
  },
  {
    id: "liubei",
    name: "刘备",
    classes: ["cavalry", "healer"],
    tier: 2,
    color: C.orange(-2),
    stats: { hp: 85, dmg: 8, attackSpeed: 0.55, range: 80, moveSpeed: 60 },
    behavior: "heal",
    lv3: { healMult: 1.5 },
    lv3Desc: "治疗量 +50%",
  },
];

export const CHARACTER_BY_ID = Object.fromEntries(ROSTER.map((c) => [c.id, c])) as Record<
  CharacterId,
  CharacterDef
>;
