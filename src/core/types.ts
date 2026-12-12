import type { KillEffect, PeriodicDef, RamEffect } from "./combat";
import type { Mods } from "./mods";

export type ClassId =
  | "spear"
  | "cavalry"
  | "archer"
  | "strategist"
  | "healer"
  | "forcer"
  | "psyker"
  | "mercenary"
  | "explorer";

export type CharacterId =
  | "guanping"
  | "zhangfei"
  | "zhaoyun"
  | "machao"
  | "huangzhong"
  | "zhugeliang"
  | "huatuo"
  | "liubei"
  | "liaohua"
  | "ganning"
  | "fazheng"
  | "weiyan"
  | "huangyueying"
  | "sunshangxiang"
  | "jiangwei"
  | "xuchu"
  | "pangtong"
  | "lusu"
  | "diaochan"
  | "simayi"
  | "taishici"
  | "liru"
  | "luxun"
  | "lvbu"
  | "mulu"
  | "shamoke"
  | "panfeng"
  | "zhangbao"
  | "zhangliang"
  | "jushou"
  | "xushu"
  | "mizhu"
  | "mifuren"
  | "zhouyu"
  | "jiaxu"
  | "tadun"
  | "yuji"
  | "zuoci"
  | "chengyu"
  | "xunyu"
  | "guanyu"
  | "huanggai"
  | "wuguotai"
  | "zhangxiu"
  | "zhenmi"
  | "dianwei"
  | "zhangjiao"
  | "caoren"
  | "dengai"
  | "dongfeng"
  | "xuyou"
  | "hucheer"
  | "xiahouyuan"
  | "guanlu";

export type EnemyId =
  | "huangjin"
  | "huangjinElite"
  | "huangjinBoss"
  | "critter"
  | "jifeng"
  | "zibao"
  | "sheshou"
  | "touhui"
  | "tiebi"
  | "chaomu";

/** 武将星级 1-3 */
export type Star = 1 | 2 | 3;

export interface StatBlock {
  hp: number;
  dmg: number;
  /** 撞击语义:虚影增长速度系数(原攻速) */
  attackSpeed: number;
  /** 撞击语义:虚影上限尺寸系数(原索敌半径) */
  range: number;
  /** px/秒 */
  moveSpeed: number;
  /** 减伤属性(原版 base_def 25,objects.lua:340);省略时按 25 兜底。
   *  减伤公式 dmg × 100/(100+def),职业乘数参与聚合(objects.lua:382-383) */
  def?: number;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  color: number;
  /** 该职业对单位属性的乘数,未给出的字段视为 1 */
  multipliers: Partial<StatBlock>;
}

export interface Lv3Bonus {
  /** 3★ 数值加成:直接乘进合成属性 */
  rangeMult?: number;
  aspdMult?: number;
  moveMult?: number;
  /** 治疗量倍率(治疗行为读取) */
  healMult?: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  classes: ClassId[];
  tier: 1 | 2 | 3 | 4;
  /** 单位本体颜色(由职业色生成,双职业取混合) */
  color: number;
  stats: StatBlock;
  /** 3★ 专属数值加成;撞击特效类按 id 在 behaviors 内分支 */
  lv3?: Lv3Bonus;
  /** 3★ 特效文案(商店展示用) */
  lv3Desc?: string;
  /** 撞击伤害倍率(本人交换结算乘;ramMult3 = 3★ 时的倍率) */
  ramMult?: number;
  ramMult3?: number;
  /** 撞击暴击:本人交换按概率打倍率(chance3 = 3★ 概率) */
  ramCrit?: { chance: number; mult: number; chance3?: number };
  /** 常驻光环（单点定义，computeMods 自动聚合） */
  aura?: (m: Mods, level: Star) => void;
  /** 蛇头撞击特效（单点定义，RAM_EFFECTS 自动派生） */
  onRam?: RamEffect;
  /** 周期性自动动作（单点定义，HERO_PERIODICS 自动派生） */
  periodic?: PeriodicDef;
  /** 击杀敌人触发钩子（单点定义，HERO_ON_KILL 自动派生） */
  onEnemyKill?: KillEffect;
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  hp: number;
  dmg: number;
  moveSpeed: number;
  /** 视觉矩形尺寸与碰撞半径(圆近似) */
  w: number;
  h: number;
  radius: number;
  gold: number;
  color: number;
}
