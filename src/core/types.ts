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

export type EnemyId = "huangjin" | "huangjinElite";

export type BehaviorId = "spearThrust" | "charge" | "arrow" | "fireball" | "heal";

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

export interface CharacterDef {
  id: CharacterId;
  name: string;
  classes: ClassId[];
  tier: 1 | 2 | 3 | 4;
  /** 单位本体颜色(主职业色) */
  color: number;
  stats: StatBlock;
  behavior: BehaviorId;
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
