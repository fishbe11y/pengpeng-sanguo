import type { Mods } from "../../core/mods";
import type { CharacterDef, CharacterId, ClassId, Star } from "../../core/types";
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
 * 8 武将花名册。基础属性统一 100/10/75(原版 objects.lua:228-230),
 * 差异 = 职业乘数(main.lua:950-973)+ range(虚影上限,撞击流自定义)。
 * 购买合成后:Stage 2 起,队伍完全由商店购买/合成组建:
 * tier 即购买价格(1~4 金);lv3 为 3★ 数值加成,战斗特效类在 behaviors 内按 id 分支。
 */
export const ROSTER: CharacterDef[] = [
  {
    id: "guanping",
    name: "关平",
    classes: ["spear"],
    tier: 1,
    color: classColor(["spear"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 75 },
    lv3: { rangeMult: 1.4 },
    lv3Desc: "虚影上限 +40%",
  },
  {
    id: "huatuo",
    name: "华佗",
    classes: ["healer"],
    tier: 2,
    color: classColor(["healer"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 75 },
    lv3: { healMult: 2 },
    lv3Desc: "治疗脉冲 ×2",
  },
  {
    id: "zhangfei",
    name: "张飞",
    classes: ["spear", "cavalry"],
    tier: 3,
    color: classColor(["spear", "cavalry"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 75 },
    lv3: { rangeMult: 1.5 },
    lv3Desc: "震波范围 +50%",
  },
  {
    id: "zhaoyun",
    name: "赵云",
    classes: ["cavalry", "archer"],
    tier: 3,
    color: classColor(["cavalry", "archer"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 75 },
    lv3Desc: "撞击箭雨 10 枚",
  },
  {
    id: "huangzhong",
    name: "黄忠",
    classes: ["archer"],
    tier: 3,
    color: classColor(["archer"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 95, moveSpeed: 75 },
    lv3: { aspdMult: 1.5 },
    lv3Desc: "蓄力速度 +50%",
  },
  {
    id: "machao",
    name: "马超",
    classes: ["cavalry"],
    tier: 2,
    color: classColor(["cavalry"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 75 },
    lv3: { moveMult: 1.3, aspdMult: 1.25 },
    lv3Desc: "移速 +30%,蓄力 +25%",
  },
  {
    id: "zhugeliang",
    name: "诸葛亮",
    classes: ["strategist"],
    tier: 4,
    color: classColor(["strategist"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 85, moveSpeed: 75 },
    lv3: { rangeMult: 1.6 },
    lv3Desc: "虚影上限 +60%",
  },
  {
    id: "liubei",
    name: "刘备",
    classes: ["cavalry", "healer"],
    tier: 2,
    color: classColor(["cavalry", "healer"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 75 },
    lv3Desc: "光环:全队撞击伤害 +30%",
  },

  // ---- 批量一(v2.2):对照原版原型补齐,映射表见 docs/snkrx-heroes.md ----
  {
    id: "liaohua",
    name: "廖化",
    classes: ["spear"],
    tier: 1,
    color: classColor(["spear"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 75 },
    ramMult: 2,
    ramMult3: 3,
    lv3Desc: "撞击伤害 ×3",
  },
  {
    id: "ganning",
    name: "甘宁",
    classes: ["cavalry"],
    tier: 1,
    color: classColor(["cavalry"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 75 },
    lv3Desc: "连锁飞刀 6 枚",
  },
  {
    id: "fazheng",
    name: "法正",
    classes: ["strategist"],
    tier: 1,
    color: classColor(["strategist"]),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "爆裂 2 处",
  },
  {
    id: "weiyan",
    name: "魏延",
    classes: ["spear"],
    tier: 2,
    color: shade(classColor(["spear"]), -1),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 75 },
    lv3Desc: "扇形飞刀 8 枚",
  },
  {
    id: "huangyueying",
    name: "黄月英",
    classes: ["strategist"],
    tier: 2,
    color: shade(classColor(["strategist"]), -1),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "延时炸弹 2 枚",
  },
  {
    id: "sunshangxiang",
    name: "孙尚香",
    classes: ["archer"],
    tier: 2,
    color: shade(classColor(["archer"]), -1),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 75 },
    lv3Desc: "环形 6 连射",
  },
  {
    id: "jiangwei",
    name: "姜维",
    classes: ["spear", "archer"],
    tier: 2,
    color: shade(classColor(["spear", "archer"]), -1),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 60, moveSpeed: 75 },
    lv3Desc: "部署 2 座炮台",
  },
  {
    id: "xuchu",
    name: "许褚",
    classes: ["spear"],
    tier: 2,
    color: shade(classColor(["spear"]), -2),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 75 },
    lv3Desc: "眩晕 2 秒",
  },
  {
    id: "pangtong",
    name: "庞统",
    classes: ["strategist"],
    tier: 2,
    color: shade(classColor(["strategist"]), -2),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "爆裂 3 处",
  },
  {
    id: "lusu",
    name: "鲁肃",
    classes: ["strategist", "healer"],
    tier: 2,
    color: shade(classColor(["strategist", "healer"]), -1),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 75 },
    lv3Desc: "光环:全队蓄力 +50%",
  },
  {
    id: "diaochan",
    name: "貂蝉",
    classes: ["healer"],
    tier: 2,
    color: shade(classColor(["healer"]), -1),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 75 },
    lv3Desc: "受击 50% 转治疗",
  },
  {
    id: "simayi",
    name: "司马懿",
    classes: ["strategist"],
    tier: 3,
    color: shade(classColor(["strategist"]), -3),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "引力内爆 ×2",
  },
  {
    id: "taishici",
    name: "太史慈",
    classes: ["archer", "cavalry"],
    tier: 3,
    color: shade(classColor(["archer", "cavalry"]), -1),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 75 },
    lv3Desc: "强推箭 5 枚",
  },
  {
    id: "liru",
    name: "李儒",
    classes: ["strategist"],
    tier: 3,
    color: shade(classColor(["strategist"]), -4),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "禁咒 5 秒",
  },
  {
    id: "luxun",
    name: "陆逊",
    classes: ["strategist"],
    tier: 3,
    color: mix(classColor(["strategist"]), CLASSES.archer.color),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 75 },
    lv3Desc: "连环火山 6 处",
  },
  {
    id: "lvbu",
    name: "吕布",
    classes: ["cavalry"],
    tier: 4,
    color: shade(classColor(["cavalry"]), -2),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 75 },
    ramMult: 1.2,
    ramCrit: { chance: 0.3, mult: 4, chance3: 0.5 },
    lv3Desc: "暴击率 50%",
  },

  // ---- 批量二一(v2.3):召唤/诅咒/经济系,需我方虫兵/周期动作底座 ----
  {
    id: "mulu",
    name: "木鹿大王",
    classes: ["cavalry"],
    tier: 2,
    color: shade(classColor(["cavalry"]), -3),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 75 },
    lv3Desc: "每 2 秒放出虫兵",
  },
  {
    id: "shamoke",
    name: "沙摩柯",
    classes: ["cavalry"],
    tier: 2,
    color: shade(classColor(["cavalry"]), -4),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 75 },
    ramCrit: { chance: 0.25, mult: 2, chance3: 0.4 },
    lv3Desc: "暴击放出 3 虫兵",
  },
  {
    id: "panfeng",
    name: "潘凤",
    classes: ["archer"],
    tier: 2,
    color: shade(classColor(["archer"]), -2),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 75 },
    lv3Desc: "击杀放出 2 虫兵",
  },
  {
    id: "zhangbao",
    name: "张宝",
    classes: ["strategist"],
    tier: 1,
    color: shade(classColor(["strategist"]), -5),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "法球穿透 5 人",
  },
  {
    id: "zhangliang",
    name: "张梁",
    classes: ["strategist"],
    tier: 3,
    color: mix(classColor(["strategist"]), CLASSES.healer.color),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "诅咒 5 名敌人",
  },
  {
    id: "jushou",
    name: "沮授",
    classes: ["strategist"],
    tier: 3,
    color: mix(classColor(["strategist"]), CLASSES.spear.color),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "冰缓范围 55",
  },
  {
    id: "xushu",
    name: "徐庶",
    classes: ["strategist"],
    tier: 3,
    color: shade(classColor(["strategist"]), -6),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 75 },
    lv3Desc: "引力每 3.5 秒",
  },
  {
    id: "mizhu",
    name: "糜竺",
    classes: ["archer"],
    tier: 3,
    color: mix(classColor(["archer"]), CLASSES.healer.color),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 75 },
    lv3Desc: "金币伤害 ×0.5",
  },
  {
    id: "mifuren",
    name: "糜夫人",
    classes: ["healer"],
    tier: 3,
    color: shade(classColor(["healer"]), -2),
    stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 75 },
    lv3Desc: "3★ 附带神佑",
  },
];

/**
 * 英雄光环(常驻,非撞击特效):computeMods 聚合时按小队成员套用。
 * 原型对照:Squire(刘备)/ Chronomancer(鲁肃)/ Psykeeper(貂蝉)。
 */
export const AURAS: Partial<Record<CharacterId, (m: Mods, level: Star) => void>> = {
  liubei: (m, lv) => {
    m.ramDmgMult *= lv >= 3 ? 1.3 : 1.15;
  },
  lusu: (m, lv) => {
    m.chargeAuraMult *= lv >= 3 ? 1.5 : 1.2;
  },
  diaochan: (m, lv) => {
    m.healOnHurtPct += lv >= 3 ? 0.5 : 0.25;
  },
};

export const CHARACTER_BY_ID = Object.fromEntries(ROSTER.map((c) => [c.id, c])) as Record<
  CharacterId,
  CharacterDef
>;
