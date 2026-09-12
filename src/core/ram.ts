/**
 * 撞击核心:虚影(Phantom)状态机 + 连续交换结算(v2,见 docs/design-collision-v2.md)。
 * 移动即蓄力(速率 ∝ attackSpeed),静止保持,碰撞清零 —— 清零即攻击冷却。
 * 交换:ratio = 虚影/敌半径,≥1 免伤全额;<1 按缺口比例受击、按比例造成与击退。
 * 纯函数,便于 Vitest 覆盖;场景只负责喂入移动状态与渲染。
 */

/** 与蛇头等大的基础半径 */
export const PHANTOM_BASE = 6;
/** 增长速率系数:增速 = GROWTH_RATE × attackSpeed(px/s) */
export const GROWTH_RATE = 18;
/** 上限系数:上限 = PHANTOM_BASE + CAP_BASE + range × CAP_PER_RANGE */
export const CAP_BASE = 8;
export const CAP_PER_RANGE = 0.3;
/** 基础击退冲量(px/s),随交换倍率放大;飞行距离 ≈ 冲量/3 */
export const KNOCK_BASE = 150;

export interface PhantomState {
  /** 当前虚影半径 */
  r: number;
}

export function newPhantom(): PhantomState {
  return { r: PHANTOM_BASE };
}

/** 虚影上限:由 range 属性决定可吞噬的敌人大小 */
export function phantomCap(range: number): number {
  return PHANTOM_BASE + CAP_BASE + range * CAP_PER_RANGE;
}

/** 撞击伤害倍率:虚影越大伤害越高(2 倍大 = 1.75 倍伤),不封顶=超蓄奖励 */
export function phantomMult(phantomR: number): number {
  return 1 + (phantomR / PHANTOM_BASE - 1) * 0.75;
}

export interface ExchangeResult {
  /** ratio ≥ 1:免伤吞噬(轮换蛇头);< 1:亏损交换(不轮换) */
  win: boolean;
  /** 虚影半径 / 敌人半径 */
  ratio: number;
  /** 造成侧倍率 = phantomMult × (win ? 1 : ratio);击退冲量 = KNOCK_BASE × 此值 */
  dealtMult: number;
  /** 承受伤害(亏损侧):敌攻 × 缺口比例;头槌冲锋中 ×2。win 恒为 0 */
  takenDmg: number;
}

/**
 * 一次蛇头交换的完整判定(伤害/受击/击退三线共用同一 ratio)。
 * 例:敌攻 10、虚影比它小 10% → 受 10 × 0.1 = 1 伤、造成 0.9 × 基础。
 */
export function resolveExchange(
  phantomR: number,
  enemyRadius: number,
  enemyDmg: number,
  enemyCharging = false,
): ExchangeResult {
  const ratio = phantomR / enemyRadius;
  const win = ratio >= 1;
  const dealtMult = phantomMult(phantomR) * (win ? 1 : ratio);
  return {
    win,
    ratio,
    dealtMult,
    takenDmg: win ? 0 : enemyDmg * (1 - ratio) * (enemyCharging ? 2 : 1),
  };
}

/**
 * 撞击击退冲量(px/s):力度 × 击退加成 × 减抗,再除以体型质量。
 * 质量 = 敌人半径 / 蛇头基础半径 —— 半径越大越难推动:小怪被满蓄送飞,
 * 精英显著抗推,boss 几乎纹丝不动(配合高 knockResist)。
 * 飞行距离 ≈ 冲量 / 3(击退指数衰减到 5%/s)。
 */
export function knockForce(power: number, enemyRadius: number, knockDealtMult = 1, knockResist = 0): number {
  const mass = Math.max(enemyRadius, PHANTOM_BASE) / PHANTOM_BASE;
  return (power * knockDealtMult * (1 - knockResist)) / mass;
}

export interface PhantomInput {
  /** 本帧是否在移动(速度 > 阈值) */
  moving: boolean;
  /** 实际移动速度(px/s),低于 1 视为被击退/卡住,不计蓄力 */
  speed: number;
}

/** 推进虚影(每固定步调用):移动即蓄,方向无关,静止保持 */
export function updatePhantom(
  p: PhantomState,
  dt: number,
  input: PhantomInput,
  attackSpeed: number,
  range: number,
): void {
  if (input.moving && input.speed > 1) {
    p.r = Math.min(phantomCap(range), p.r + GROWTH_RATE * attackSpeed * dt);
  }
}
