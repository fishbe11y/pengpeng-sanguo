import type { Mods } from "./mods";
import type { Rng } from "./rng";
import type { Lv3Bonus } from "./types";

/** 纯逻辑层的最小单位视图（Unit 类满足此接口，core/content 层不依赖 Phaser） */
export interface CombatUnit {
  readonly def: {
    readonly id: string;
    readonly name: string;
    readonly color: number;
    readonly lv3?: Lv3Bonus;
  };
  readonly stats: {
    hp: number;
    dmg: number;
    attackSpeed: number;
    range: number;
    moveSpeed: number;
    def?: number;
  };
  readonly level: 1 | 2 | 3;
  readonly maxHp: number;
  readonly alive: boolean;
  x: number;
  y: number;
  hp: number;
  blessing: boolean;
}

/** 纯逻辑层的最小敌人视图（Enemy 类满足此接口） */
export interface CombatEnemy {
  readonly def: {
    readonly id: string;
    readonly radius: number;
  };
  readonly maxHp: number;
  readonly radius: number;
  readonly alive: boolean;
  x: number;
  y: number;
  hp: number;
  kx: number;
  ky: number;
  silenceT: number;
  slowT: number;
  curseT: number;
  curseDmg: number;
  curseKind?: "bomb" | "void" | "critter";
  wallSlamT: number;
  wallSlamDmg: number;
  stunT: number;
}

/** 行为与锦囊可调用的最小特效视图（FxLayer 满足此接口） */
export interface CombatFx {
  hitCircle(x: number, y: number, r: number, color: number): void;
  burst(x: number, y: number, color: number, count?: number, speed?: number): void;
  slash(x1: number, y1: number, x2: number, y2: number, color: number): void;
  streak(x: number, y: number, dx: number, dy: number, len: number, color: number): void;
  damageText(x: number, y: number, text: string, color: string, scale?: number): void;
}

/** 武将撞击特效与周期动作共享的世界接口（CombatSim 实现） */
export interface CombatWorld {
  units: CombatUnit[];
  enemies: CombatEnemy[];
  fx: CombatFx;
  readonly mods: Mods;
  readonly rng: Rng;
  spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    dmg: number,
    color: number,
    aoe?: number,
    pierce?: number,
    homing?: boolean,
    spin?: number,
  ): void;
  dealDamage(target: CombatEnemy, dmg: number, dirX: number, dirY: number, force: number): void;
  /** 延时爆点:delay 秒后在 (x,y) 炸开 r 半径 */
  delayedBlast(x: number, y: number, r: number, dmg: number, delay: number): void;
  /** 持续毒圈:duration 秒内每 0.4s 对圈内敌人结算 dps×tick */
  dotArea(x: number, y: number, r: number, dps: number, duration: number): void;
  /** 全队撞击伤害永久叠层 */
  empower(delta: number): void;
  /** 引力场:t 秒内把周围敌人吸向 (x,y) */
  pullAt(x: number, y: number, t: number): void;
  /** 部署炮台 */
  deployTurret(x: number, y: number, dmg: number, lifetime: number): void;
  /** 放出我方虫兵 */
  deployCritter(x: number, y: number, dmg: number, lifetime: number): void;
  /** 放出自爆体 */
  deployBomb(x: number, y: number, dmg: number, lifetime: number): void;
  /** 治疗树 */
  deployHealTree(x: number, y: number, heal: number, lifetime: number): void;
  /** 幻影诱敌 */
  placeDecoy(x: number, y: number, t: number): void;
  /** 治疗当前血量最低的武将 */
  healLowestUnit(amount: number): void;
  /** 给血量最低的武将施加"神佑":下一次致死伤害免死满血 */
  blessLowestUnit(): void;
  /** 增加金币并弹出飘字提示 */
  addGold(amount: number, x: number, y: number): void;
}

/** 一次蛇头撞击的上下文 */
export interface RamContext {
  dirX: number;
  dirY: number;
  impactX: number;
  impactY: number;
  phantomR: number;
  mult: number;
  crit?: boolean;
  gold?: number;
}

export type RamEffect = (self: CombatUnit, world: CombatWorld, ctx: RamContext) => void;

export type KillEffect = (self: CombatUnit, world: CombatWorld, killed: CombatEnemy) => void;

export interface PeriodicDef {
  interval: (level: 1 | 2 | 3) => number;
  fire: (self: CombatUnit, world: CombatWorld, level: 1 | 2 | 3) => void;
}

/** 锦囊战斗钩子可调用的世界接口（消灭 ArenaScene 中散落的 hasPassive 分支） */
export interface PassiveCombatWorld {
  readonly units: CombatUnit[];
  readonly enemies: CombatEnemy[];
  readonly fx: CombatFx;
  readonly rng: Rng;
  readonly strategistCount: number;
  lastStandApplied: boolean;
  queryEnemies(x: number, y: number, r: number): CombatEnemy[];
  dealDamage(
    target: CombatEnemy,
    dmg: number,
    dirX: number,
    dirY: number,
    force: number,
    opts?: { silent?: boolean },
  ): void;
  knockEnemy(target: CombatEnemy, dirX: number, dirY: number, force: number): void;
  spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    dmg: number,
    color: number,
    opts?: { pierce?: number; homing?: boolean; ttl?: number; rawDmg?: boolean; playSfx?: boolean },
  ): void;
  addGold(amount: number, x: number, y: number): void;
  triggerHarden(duration: number, x: number, y: number): void;
  shake(trauma: number): void;
  message(text: string, color: string): void;
}

/** 锦囊事件钩子集合：按事件名注册，ArenaScene 统一派发 */
export interface PassiveHooks {
  onEnemyWallSlam?: (
    world: PassiveCombatWorld,
    e: CombatEnemy,
    cx: number,
    cy: number,
    pushSpd: number,
  ) => void;
  onEnemyKill?: (world: PassiveCombatWorld, e: CombatEnemy) => void;
  onUnitHurt?: (world: PassiveCombatWorld, u: CombatUnit) => void;
  onUnitDeath?: (world: PassiveCombatWorld, u: CombatUnit) => void;
  onPeriodic5s?: (world: PassiveCombatWorld) => void;
}
