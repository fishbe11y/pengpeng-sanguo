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

export function goldGainedFor(level: number): [number, number] {
  return GOLD_GAINED[(level - 1) % LEVELS_PER_LOOP];
}

/** 每 6 关一个 boss 关(原版 (level%25)%6==0 刷 boss;此处用放大精英占位) */
export function isBossLevel(level: number): boolean {
  return level % 6 === 0;
}
