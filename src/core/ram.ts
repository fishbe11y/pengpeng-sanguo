/**
 * 撞击核心:虚影(Phantom)状态机。
 * 虚影 = 蛇头的攻击判定圈:等大起步,持续移动 X 秒后开始增长,
 * 后退时缩回,撞击(吞噬判定)后重置为等大 —— 重置即攻击冷却。
 * 纯函数,便于 Vitest 覆盖;场景只负责喂入移动状态与渲染。
 */

/** 与蛇头等大的基础半径 */
export const PHANTOM_BASE = 6;
/** 持续移动该秒数后虚影才开始增长 */
export const GROWTH_DELAY = 0.6;
/** 增长速率系数:增速 = GROWTH_RATE × attackSpeed(px/s) */
export const GROWTH_RATE = 18;
/** 上限系数:上限 = PHANTOM_BASE + CAP_BASE + range × CAP_PER_RANGE */
export const CAP_BASE = 8;
export const CAP_PER_RANGE = 0.3;
/** 后退衰减速率 = GROWTH_RATE × DECAY_MULT(按 average attackSpeed=1 计) */
export const DECAY_MULT = 2;

export interface PhantomState {
  /** 当前虚影半径 */
  r: number;
  /** 已连续移动时长(超过 GROWTH_DELAY 后开始增长) */
  moveT: number;
  /** 移动朝向(用于判定"向后移动") */
  headingX: number;
  headingY: number;
}

export function newPhantom(): PhantomState {
  return { r: PHANTOM_BASE, moveT: 0, headingX: 1, headingY: 0 };
}

/** 虚影上限:由 range 属性决定可吞噬的敌人大小 */
export function phantomCap(range: number): number {
  return PHANTOM_BASE + CAP_BASE + range * CAP_PER_RANGE;
}

/** 撞击伤害倍率:虚影越大伤害越高(2 倍大 = 1.75 倍伤) */
export function phantomMult(phantomR: number): number {
  return 1 + (phantomR / PHANTOM_BASE - 1) * 0.75;
}

/** 吞噬闸门:虚影需比敌人体型大一圈才免伤 */
export function canEngulf(phantomR: number, enemyRadius: number): boolean {
  return phantomR >= enemyRadius + 2;
}

export interface PhantomInput {
  /** 本帧是否在移动(速度 > 阈值) */
  moving: boolean;
  /** 本帧移动方向(归一化) */
  vx: number;
  vy: number;
  /** 实际移动速度(px/s),用于区分"移动"与"被击退" */
  speed: number;
}

/**
 * 推进虚影状态机(每固定步调用)。
 * 朝向 = 有显著移动时的移动方向;"向后移动" = 速度与朝向点积 < -0.3,此时持续缩小。
 */
export function updatePhantom(
  p: PhantomState,
  dt: number,
  input: PhantomInput,
  attackSpeed: number,
  range: number,
): void {
  const cap = phantomCap(range);
  const movingBackward = input.moving && input.vx * p.headingX + input.vy * p.headingY <= -0.3;

  if (movingBackward) {
    p.r = Math.max(PHANTOM_BASE, p.r - GROWTH_RATE * DECAY_MULT * dt);
    p.moveT = 0;
  } else if (input.moving) {
    if (input.speed > 1) {
      // 朝向跟手(有显著位移才更新,避免被击退带偏)
      const l = Math.hypot(input.vx, input.vy) || 1;
      p.headingX = input.vx / l;
      p.headingY = input.vy / l;
    }
    p.moveT += dt;
    if (p.moveT >= GROWTH_DELAY) {
      p.r = Math.min(cap, p.r + GROWTH_RATE * attackSpeed * dt);
    }
  }
  p.r = Math.min(p.r, cap);
}
