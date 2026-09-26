import { C } from "./palette";

import type { EnemyDef } from "../../core/types";

/**
 * 敌人基础值 = 原版成长曲线的 L1 基准(objects.lua:250-268):
 * Seeker L1 = hp 25 / dmg 4.5 / mvspd 70;boss 基准 = 100/12/35。
 * 实际刷怪时按关卡用 tables.ts 的 statScale() 施加原版成长曲线。
 */
export const ENEMIES: Record<"huangjin" | "huangjinElite" | "huangjinBoss" | "critter", EnemyDef> = {
  huangjin: {
    id: "huangjin",
    name: "黄巾兵",
    hp: 25,
    dmg: 4.5,
    moveSpeed: 93,
    w: 16,
    h: 16,
    radius: 11,
    gold: 0,
    color: C.white(-3),
  },
  huangjinElite: {
    id: "huangjinElite",
    name: "黄巾头目",
    hp: 120,
    dmg: 9,
    moveSpeed: 80,
    w: 30,
    h: 30,
    radius: 20,
    gold: 6,
    color: C.white(-6),
  },
  huangjinBoss: {
    // boss 关:大型头目(专属行为按关卡切换);基准 100/12/35,L6 = 原版 640/24/44
    id: "huangjinBoss",
    name: "黄巾渠帅",
    hp: 100,
    dmg: 12,
    moveSpeed: 47,
    w: 44,
    h: 44,
    radius: 29,
    gold: 0,
    color: C.white(-7),
  },
  /** 巢母死亡分裂出的自爆小怪(原版 EnemyCritter:dmg = 2×敌人) */
  critter: {
    id: "critter",
    name: "流寇",
    hp: 6,
    dmg: 9,
    moveSpeed: 100,
    w: 9,
    h: 9,
    radius: 5,
    gold: 0,
    color: C.white(-1),
  },
};

/** 精英变体行为类型(对齐原作 6 精英) */
export type EnemyVariant = "speed" | "bomber" | "charger" | "tank" | "shooter" | "spawner";

export interface EliteDef extends EnemyDef {
  variant: EnemyVariant;
  /** 解锁关卡(从此关起出现在精英池) */
  unlockLevel: number;
}

/** 6 精英:行为差异对齐原作,名字换皮;基础值按 L1 曲线相对黄巾兵的倍率 */
export const ELITES: EliteDef[] = [
  {
    id: "jifeng",
    name: "疾风贼",
    variant: "speed",
    hp: 20,
    dmg: 4.5,
    moveSpeed: 113,
    w: 16,
    h: 16,
    radius: 11,
    gold: 3,
    color: C.green(0),
    unlockLevel: 3,
  },
  {
    id: "zibao",
    name: "自爆贼",
    variant: "bomber",
    hp: 13,
    dmg: 5.5,
    moveSpeed: 73,
    w: 17,
    h: 17,
    radius: 12,
    gold: 3,
    color: C.blue(0),
    unlockLevel: 5,
  },
  {
    id: "sheshou",
    name: "射手贼",
    variant: "shooter",
    hp: 25,
    dmg: 4.5,
    moveSpeed: 67,
    w: 16,
    h: 16,
    radius: 11,
    gold: 4,
    color: C.white(-2),
    unlockLevel: 5,
  },
  {
    id: "touhui",
    name: "头槌贼",
    variant: "charger",
    hp: 38,
    dmg: 6.5,
    moveSpeed: 73,
    w: 20,
    h: 20,
    radius: 13,
    gold: 4,
    color: C.orange(0),
    unlockLevel: 7,
  },
  {
    id: "tiebi",
    name: "铁壁贼",
    variant: "tank",
    hp: 75,
    dmg: 5.5,
    moveSpeed: 56,
    w: 22,
    h: 22,
    radius: 15,
    gold: 4,
    color: C.yellow2(-2),
    unlockLevel: 9,
  },
  {
    id: "chaomu",
    name: "巢母",
    variant: "spawner",
    hp: 50,
    dmg: 4.5,
    moveSpeed: 61,
    w: 22,
    h: 22,
    radius: 15,
    gold: 5,
    color: C.purple(0),
    unlockLevel: 11,
  },
];
