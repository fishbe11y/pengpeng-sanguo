export type ClassId = "spear" | "cavalry" | "archer" | "strategist" | "healer";

export type CharacterId =
  | "guanping"
  | "zhangfei"
  | "zhaoyun"
  | "machao"
  | "huangzhong"
  | "zhugeliang"
  | "huatuo"
  | "liubei";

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

export type BehaviorId = "spearThrust" | "charge" | "arrow" | "fireball" | "heal";

/** 武将星级 1-3 */
export type Star = 1 | 2 | 3;

export interface StatBlock {
  hp: number;
  dmg: number;
  /** 攻击次数/秒 */
  attackSpeed: number;
  /** 索敌/攻击半径 px */
  range: number;
  /** px/秒 */
  moveSpeed: number;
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
  /** 单位本体颜色(主职业色) */
  color: number;
  stats: StatBlock;
  behavior: BehaviorId;
  /** 3★ 专属数值加成;战斗特效类(溅射/多箭等)在 behaviors 内按 id 分支 */
  lv3?: Lv3Bonus;
  /** 3★ 特效文案(商店展示用) */
  lv3Desc?: string;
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
