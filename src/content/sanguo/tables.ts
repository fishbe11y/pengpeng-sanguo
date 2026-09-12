/** 三国内容包的关卡/商店数值表,数值照搬 SNKRX(main.lua / arena.lua) */

/** 商店各等级的四档 tier 权重(main.lua:1631-1637 level_to_shop_odds) */
export const SHOP_ODDS: number[][] = [
  [70, 20, 10, 0],
  [50, 30, 15, 5],
  [25, 45, 20, 10],
  [10, 25, 45, 20],
  [5, 15, 30, 50],
];

/** 各关波数上限,25 关一循环(arena.lua:180-191 level_to_max_waves) */
export const MAX_WAVES: number[] = [
  2, 3, 4, 3, 4, 4, 5, 5, 5, 5, 5, 7, 6, 6, 7, 7, 8, 10, 8, 8, 10, 12, 14, 16, 25,
];

/** 过关金币区间 [下限,上限](main.lua:1487-1513 level_to_gold_gained) */
export const GOLD_GAINED: Array<[number, number]> = [
  [3, 3],
  [3, 3],
  [5, 6],
  [4, 5],
  [5, 8],
  [8, 10],
  [8, 10],
  [12, 14],
  [14, 18],
  [10, 13],
  [12, 15],
  [18, 20],
  [10, 14],
  [12, 16],
  [14, 18],
  [12, 12],
  [12, 12],
  [20, 24],
  [8, 12],
  [10, 14],
  [20, 28],
  [32, 32],
  [36, 36],
  [48, 48],
  [100, 100],
];

export const LEVELS_PER_LOOP = 25;

export function maxWavesFor(level: number): number {
  return MAX_WAVES[(level - 1) % LEVELS_PER_LOOP];
}

/**
 * 时限制每关时长(秒):v2.1"吃吃吃"轮次(Brotato 式连续刷怪)的占位数值。
 * base = 30 + 6/关(cap 90),boss 关 ×1.5;平衡期再调。
 */
export function roundTimeFor(level: number): number {
  const base = Math.min(30 + (level - 1) * 6, 90);
  return isBossLevel(level) ? Math.round(base * 1.5) : base;
}

export function goldGainedFor(level: number): [number, number] {
  return GOLD_GAINED[(level - 1) % LEVELS_PER_LOOP];
}

/** 每 6 关一个 boss 关(原版 (level%25)%6==0 刷 boss;此处用放大精英占位) */
export function isBossLevel(level: number): boolean {
  return level % 6 === 0 || level === 25; // 25 关 randomizer 终局 boss(原版 level_to_boss[25])
}

// ---- 敌人成长曲线(照抄原版 objects.lua:250-268,站在巨人肩膀上)----

/** Seeker 每关系数 y 表(原版 25 关一循环) */
const SEEKER_Y = [0, 1, 3, 3, 4, 6, 5, 6, 9, 7, 8, 12, 10, 11, 15, 12, 13, 18, 16, 17, 21, 17, 20, 24, 25];
/** Boss 每关系数 y 表(原版 boss 分支) */
const BOSS_Y = [0, 0, 3, 0, 0, 6, 0, 0, 9, 0, 0, 12, 0, 0, 18, 0, 0, 40, 0, 0, 32, 0, 0, 64, 90];

export interface StatScale {
  hp: number;
  dmg: number;
  mvspd: number;
}

/**
 * 相对 L1 的成长比例。NG+ 采用原版 1.07/周目 的复利系数。
 * 非boss:hp=25+16.5y / dmg=4.5+2.5y / mvspd=70+3y(objects.lua:262-266,L1 基准 25/4.5/70)
 * boss:hp=100+90y / dmg=12+2y / mvspd=35+1.5y(objects.lua:237-247)
 */
export function statScale(level: number, ngPlus = 0, boss = false): StatScale {
  const idx = (((level - 1) % 25) + 25) % 25;
  const ng = Math.pow(1.07, ngPlus); // 原版周目复利系数
  if (boss) {
    const y = BOSS_Y[idx];
    return {
      hp: (ng * (100 + 90 * y)) / 100,
      dmg: (ng * (12 + 2 * y)) / 12,
      mvspd: (35 + 1.5 * y) / 35,
    };
  }
  const y = SEEKER_Y[idx];
  return {
    hp: (ng * (25 + 16.5 * y)) / 25,
    dmg: (ng * (4.5 + 2.5 * y)) / 4.5,
    mvspd: Math.min(1, (70 + 3 * y) / 70),
  };
}
