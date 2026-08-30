import type { ClassDef, ClassId } from "../../core/types";
import { C } from "./palette";

/** 首批 5 职业(兵种),职业色同时是单位本体色 */
export const CLASSES: Record<ClassId, ClassDef> = {
  spear: { id: "spear", name: "枪", color: C.red(0), multipliers: { hp: 1.15, dmg: 1.15 } },
  cavalry: {
    id: "cavalry",
    name: "骑",
    color: C.orange(0),
    multipliers: { hp: 1.3, dmg: 0.9, moveSpeed: 1.1 },
  },
  archer: {
    id: "archer",
    name: "弓",
    color: C.green(0),
    multipliers: { hp: 0.85, attackSpeed: 1.15, range: 1.2 },
  },
  strategist: {
    id: "strategist",
    name: "谋",
    color: C.blue(0),
    multipliers: { hp: 0.8, dmg: 1.3, attackSpeed: 0.85 },
  },
  healer: { id: "healer", name: "医", color: C.yellow(0), multipliers: { hp: 1.05, attackSpeed: 1.0 } },
};
