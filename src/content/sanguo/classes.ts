import type { Mods } from "../../core/mods";
import type { ClassDef, ClassId } from "../../core/types";
import { C } from "./palette";

/**
 * 首批 5 职业(兵种),职业色同时是单位本体色。
 * 乘数照抄原版 class_stat_multipliers(main.lua:950-973):
 * 枪=warrior / 骑=rogue(机动即蓄力) / 弓=ranger / 谋=mage / 医=healer。
 * def 乘数同表(def = 1.25 / 0.8 / 0.9 / 0.75 / 1.2)。
 */
export const CLASSES: Record<ClassId, ClassDef> = {
  spear: {
    id: "spear",
    name: "枪",
    color: C.red(0),
    // warrior:hp 1.4 / dmg 1.1 / aspd 0.9 / mvspd 0.9 / def 1.25
    multipliers: { hp: 1.4, dmg: 1.1, attackSpeed: 0.9, moveSpeed: 0.9, def: 1.25 },
  },
  cavalry: {
    id: "cavalry",
    name: "骑",
    color: C.orange(0),
    // rogue:hp 0.8 / dmg 1.3 / aspd 1.1 / mvspd 1.4 / def 0.8(机动 → 蓄力快、迂回快)
    multipliers: { hp: 0.8, dmg: 1.3, attackSpeed: 1.1, moveSpeed: 1.4, def: 0.8 },
  },
  archer: {
    id: "archer",
    name: "弓",
    color: C.green(0),
    // ranger:hp 1 / dmg 1.2 / aspd 1.5 / mvspd 1.2 / def 0.9
    multipliers: { hp: 1, dmg: 1.2, attackSpeed: 1.5, moveSpeed: 1.2, def: 0.9 },
  },
  strategist: {
    id: "strategist",
    name: "谋",
    color: C.blue(0),
    // mage:hp 0.6 / dmg 1.4 / aspd 1 / mvspd 1 / def 0.75
    multipliers: { hp: 0.6, dmg: 1.4, attackSpeed: 1, moveSpeed: 1, def: 0.75 },
  },
  healer: {
    id: "healer",
    name: "医",
    color: C.yellow(0),
    // healer:hp 1.2 / dmg 1 / aspd 0.5 / mvspd 1 / def 1.2
    multipliers: { hp: 1.2, dmg: 1, attackSpeed: 0.5, moveSpeed: 1, def: 1.2 },
  },
  // ---- 二批职业(v2.7,低耦合:全部复用现有 Mods 动词) --------------------
  forcer: {
    id: "forcer",
    name: "力",
    color: C.orange(-1),
    // forcer:hp 1.25 / dmg 1.1 / aspd 0.9 / mvspd 1 / def 1.2
    multipliers: { hp: 1.25, dmg: 1.1, attackSpeed: 0.9, moveSpeed: 1, def: 1.2 },
  },
  psyker: {
    id: "psyker",
    name: "灵",
    color: C.purple(0),
    // psyker:hp 1.5 / def 0.5,其余 1(特性全在羁绊:环绕弹)
    multipliers: { hp: 1.5, def: 0.5 },
  },
  mercenary: {
    id: "mercenary",
    name: "佣",
    color: C.yellow(-1),
    // mercenary:全 1(特性全在羁绊:击杀额外金)
    multipliers: {},
  },
  explorer: {
    id: "explorer",
    name: "行",
    color: C.green(-1),
    // explorer:mvspd 1.25,其余 1(特性全在羁绊:每激活羁绊+15%)
    multipliers: { moveSpeed: 1.25 },
  },
};

/** 羁绊定义(表驱动,对齐原版 class_descriptions 阈值 3/6 或 2/4) */
export interface SynergyDef {
  id: ClassId;
  name: string;
  color: number;
  /** 各档人数阈值;等级 = 满足的最高档 */
  thresholds: readonly number[];
  /** chip 描述(按档) */
  chip: (lv: number) => string;
  /** 聚合进 Mods;activeCount = 当前激活羁绊总数(行者用) */
  apply: (m: Mods, lv: number, activeCount: number) => void;
}

export const SYNERGIES: SynergyDef[] = [
  {
    id: "spear",
    name: "枪",
    color: C.red(0),
    thresholds: [2],
    chip: () => "破阵:冲力+50% 撞击+50%",
    apply: (m) => {
      m.knockDealtMult *= 1.5;
      m.ramDmgMult *= 1.5;
    },
  },
  {
    id: "cavalry",
    name: "骑",
    color: C.orange(0),
    thresholds: [2, 4],
    chip: (lv) => (lv >= 2 ? "铁蹄·双:移速+15% 撞击×2" : "铁蹄:移速+15%"),
    apply: (m, lv) => {
      m.moveMult *= 1.15;
      if (lv >= 2) m.ramDmgMult *= 2;
    },
  },
  {
    id: "archer",
    name: "弓",
    color: C.green(0),
    thresholds: [2],
    chip: () => "齐射:聚势+12% 弹速+25%",
    apply: (m) => {
      m.aspdMult *= 1.12;
      m.projSpeedMult *= 1.25;
    },
  },
  {
    id: "strategist",
    name: "谋",
    color: C.blue(0),
    thresholds: [1],
    chip: () => "奇谋:暴击率+10%",
    apply: (m) => {
      m.critChance += 0.1;
    },
  },
  {
    id: "healer",
    name: "医",
    color: C.yellow(0),
    thresholds: [2],
    chip: () => "悬壶:每 10s 回 6%",
    apply: (m) => {
      m.regenPct += 0.06;
    },
  },
  {
    id: "forcer",
    name: "力",
    color: C.orange(-1),
    thresholds: [2, 4],
    chip: (lv) => `力拨:冲力 +${lv >= 2 ? 50 : 25}%`,
    apply: (m, lv) => {
      m.knockDealtMult *= lv >= 2 ? 1.5 : 1.25;
    },
  },
  {
    id: "psyker",
    name: "灵",
    color: C.purple(0),
    thresholds: [2, 4],
    chip: (lv) => `灵珠:环绕弹 +${lv >= 2 ? 4 : 2}`,
    apply: (m, lv) => {
      m.orbCount += lv >= 2 ? 4 : 2;
    },
  },
  {
    id: "mercenary",
    name: "佣",
    color: C.yellow(-1),
    thresholds: [2, 4],
    chip: (lv) => `受金:击杀 ${lv >= 2 ? 16 : 8}% 概率 +1金`,
    apply: (m, lv) => {
      m.goldDropChance += lv >= 2 ? 0.16 : 0.08;
    },
  },
  {
    id: "explorer",
    name: "行",
    color: C.green(-1),
    thresholds: [2, 4],
    chip: (lv) => `游历:每激活羁绊 聚势/威力 +${lv >= 2 ? 20 : 15}%`,
    apply: (m, lv, activeCount) => {
      const bonus = (lv >= 2 ? 0.2 : 0.15) * activeCount;
      m.aspdMult *= 1 + bonus;
      m.dmgMult *= 1 + bonus;
    },
  },
];
