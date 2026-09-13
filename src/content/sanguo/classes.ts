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
};
