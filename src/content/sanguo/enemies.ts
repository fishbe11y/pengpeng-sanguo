import { C } from "./palette";

import type { EnemyDef } from "../../core/types";
/** 灰白色系敌人:让彩色武将在画面里跳出来(对齐原作 Seeker 的配色策略) */
export const ENEMIES: Record<"huangjin" | "huangjinElite" | "huangjinBoss" | "critter", EnemyDef> = {
  huangjin: {
    id: "huangjin",
    name: "黄巾兵",
    hp: 18,
    dmg: 6,
    moveSpeed: 40,
    w: 16,
    h: 16,
    radius: 8,
    gold: 0,
    color: C.white(-3),
  },
  huangjinElite: {
    id: "huangjinElite",
    name: "黄巾头目",
    hp: 95,
    dmg: 12,
    moveSpeed: 32,
    w: 30,
    h: 30,
    radius: 15,
    gold: 6,
    color: C.white(-6),
  },
  huangjinBoss: {
    // boss 关:大型头目(专属行为按关卡切换)
    id: "huangjinBoss",
    name: "黄巾渠帅",
    hp: 320,
    dmg: 14,
    moveSpeed: 30,
    w: 44,
    h: 44,
    radius: 22,
    gold: 0,
    color: C.white(-7),
  },
  /** 巢母死亡分裂出的自爆小怪 */
  critter: {
    id: "critter",
    name: "流寇",
    hp: 6,
    dmg: 4,
    moveSpeed: 75,
    w: 9,
    h: 9,
    radius: 4,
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

/** 6 精英:行为差异对齐原作,名字换皮 */
export const ELITES: EliteDef[] = [
  {
    id: "jifeng",
    name: "疾风贼",
    variant: "speed",
    hp: 14,
    dmg: 6,
    moveSpeed: 64,
    w: 16,
    h: 16,
    radius: 8,
    gold: 3,
    color: C.green(0),
    unlockLevel: 3,
  },
  {
    id: "zibao",
    name: "自爆贼",
    variant: "bomber",
    hp: 16,
    dmg: 8,
    moveSpeed: 40,
    w: 17,
    h: 17,
    radius: 9,
    gold: 3,
    color: C.blue(0),
    unlockLevel: 5,
  },
  {
    id: "sheshou",
    name: "射手贼",
    variant: "shooter",
    hp: 18,
    dmg: 7,
    moveSpeed: 30,
    w: 16,
    h: 16,
    radius: 8,
    gold: 4,
    color: C.white(-2),
    unlockLevel: 5,
  },
  {
    id: "touhui",
    name: "头槌贼",
    variant: "charger",
    hp: 26,
    dmg: 10,
    moveSpeed: 34,
    w: 20,
    h: 20,
    radius: 10,
    gold: 4,
    color: C.orange(0),
    unlockLevel: 7,
  },
  {
    id: "tiebi",
    name: "铁壁贼",
    variant: "tank",
    hp: 44,
    dmg: 8,
    moveSpeed: 24,
    w: 22,
    h: 22,
    radius: 11,
    gold: 4,
    color: C.yellow2(-2),
    unlockLevel: 9,
  },
  {
    id: "chaomu",
    name: "巢母",
    variant: "spawner",
    hp: 30,
    dmg: 6,
    moveSpeed: 26,
    w: 22,
    h: 22,
    radius: 11,
    gold: 5,
    color: C.purple(0),
    unlockLevel: 11,
  },
];
