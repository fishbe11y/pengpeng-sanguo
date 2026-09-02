import type { CharacterDef, CharacterId, ClassId } from "../../core/types";
import { CLASSES } from "./classes";
import { mix, shade } from "./palette";

/**
 * 球体/头像色由职业决定:单职业用职业色,多职业取各职业色 50/50 混合
 * 再压暗两档,与两个母职业的纯色都拉开区分度。
 */
function classColor(ids: ClassId[]): number {
  const mixed = ids.map((id) => CLASSES[id].color).reduce((a, b) => mix(a, b));
  return ids.length > 1 ? shade(mixed, -2) : mixed;
}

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
    color: classColor(["spear"]),
    stats: { hp: 75, dmg: 10, attackSpeed: 0.7, range: 18, moveSpeed: 60 },
    behavior: "spearThrust",
    lv3: { rangeMult: 1.4 },
    lv3Desc: "虚影上限 +40%",
  },
  {
    id: "huatuo",
    name: "华佗",
    classes: ["healer"],
    tier: 2,
    color: classColor(["healer"]),
    stats: { hp: 60, dmg: 8, attackSpeed: 0.5, range: 80, moveSpeed: 60 },
    behavior: "heal",
    lv3: { healMult: 2 },
    lv3Desc: "治疗脉冲 ×2",
  },
  {
    id: "zhangfei",
    name: "张飞",
    classes: ["spear", "cavalry"],
    tier: 3,
    color: classColor(["spear", "cavalry"]),
    stats: { hp: 110, dmg: 13, attackSpeed: 0.6, range: 18, moveSpeed: 60 },
    behavior: "charge",
    lv3: { rangeMult: 1.5 },
    lv3Desc: "震波范围 +50%",
  },
  {
    id: "zhaoyun",
    name: "赵云",
    classes: ["cavalry", "archer"],
    tier: 3,
    color: classColor(["cavalry", "archer"]),
    stats: { hp: 95, dmg: 10, attackSpeed: 0.9, range: 75, moveSpeed: 60 },
    behavior: "arrow",
    lv3Desc: "撞击箭雨 10 枚",
  },
  {
    id: "huangzhong",
    name: "黄忠",
    classes: ["archer"],
    tier: 3,
    color: classColor(["archer"]),
    stats: { hp: 65, dmg: 12, attackSpeed: 0.85, range: 95, moveSpeed: 60 },
    behavior: "arrow",
    lv3: { aspdMult: 1.5 },
    lv3Desc: "蓄力速度 +50%",
  },
  {
    id: "machao",
    name: "马超",
    classes: ["cavalry"],
    tier: 2,
    color: classColor(["cavalry"]),
    stats: { hp: 90, dmg: 11, attackSpeed: 0.8, range: 20, moveSpeed: 60 },
    behavior: "charge",
    lv3: { moveMult: 1.3, aspdMult: 1.25 },
    lv3Desc: "移速 +30%,蓄力 +25%",
  },
  {
    id: "zhugeliang",
    name: "诸葛亮",
    classes: ["strategist"],
    tier: 4,
    color: classColor(["strategist"]),
    stats: { hp: 55, dmg: 16, attackSpeed: 0.5, range: 85, moveSpeed: 60 },
    behavior: "fireball",
    lv3: { rangeMult: 1.6 },
    lv3Desc: "虚影上限 +60%",
  },
  {
    id: "liubei",
    name: "刘备",
    classes: ["cavalry", "healer"],
    tier: 2,
    color: classColor(["cavalry", "healer"]),
    stats: { hp: 85, dmg: 8, attackSpeed: 0.55, range: 80, moveSpeed: 60 },
    behavior: "heal",
    lv3Desc: "光环:全队撞击伤害 +30%",
  },
];

export const CHARACTER_BY_ID = Object.fromEntries(ROSTER.map((c) => [c.id, c])) as Record<
  CharacterId,
  CharacterDef
>;
