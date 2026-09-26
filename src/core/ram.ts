/**
 * 撞击核心:虚影(Phantom)状态机(v2,见 docs/design-collision-v2.md)+ 统一碰撞的
 * 蓄力输入(v4,见 docs/design-contact-v4.md)。
 * 移动即蓄力(速率 ∝ attackSpeed),静止保持,碰撞清零 —— 清零即攻击冷却。
 * v4 起伤害与冲量倍率 = phantomMult(蓄力越大越猛),输赢交换公式已删除;
 * 击退分配统一走 collision.ballImpact(质量 ∝ 半径²)。
 * 纯函数,便于 Vitest 覆盖;场景只负责喂入移动状态与渲染。
 */

/** 与蛇头等大的基础半径 */
export const PHANTOM_BASE = 12;
/** 增长速率系数:增速 = GROWTH_RATE × attackSpeed(px/s) */
export const GROWTH_RATE = 24;
/** 上限系数:上限 = PHANTOM_BASE + CAP_BASE + range × CAP_PER_RANGE */
export const CAP_BASE = 10;
export const CAP_PER_RANGE = 0.3;
/** 基础撞击速度(px/s):球-球碰撞的基准分离速度,蓄力按 phantomMult 放大 */
export const KNOCK_BASE = 200;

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

/**
 * 撞过判定(v5,见 docs/design-rotation-v5.md):虚影半径 ≥ 敌人半径才算"撞过"。
 * 撞过 → 清零蓄力并轮换蛇头;撞不过 → 蛇头不换、蓄力保留(继续长大),
 * 虚影上限也撞不过的(近战 vs boss)靠带蓄力撞墙换头(自伤代价)。
 */
export function canOverpower(impactR: number, enemyRadius: number): boolean {
  return impactR >= enemyRadius;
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
