/**
 * 修饰层聚合(Mods):羁绊 + 被动 + 其他加成统一折进这组乘数,
 * 战斗侧只读 Mods,不关心来源。
 */
export interface Mods {
  dmgMult: number;
  hpMult: number;
  aspdMult: number;
  moveMult: number;
  /** 暴击率 0..1 */
  critChance: number;
  /** 暴击伤害倍率(基础 2) */
  critMult: number;
  /** 体术(蛇身撞击)伤害倍率 */
  ramDmgMult: number;
  /** 击退力倍率 */
  knockDealtMult: number;
  /** 受击退减免 0..0.9 */
  knockResist: number;
  /** 受到伤害倍率(0.8 = 减伤 20%) */
  incomingDmgMult: number;
  /** 治疗量倍率 */
  healMult: number;
  /** 每 10 秒回复的最大生命比例(0.04 = 4%) */
  regenPct: number;
  /** 投射物速度倍率 */
  projSpeedMult: number;
  /** 利息上限额外 +N */
  interestCapBonus: number;
  /** 过关金币倍率 */
  goldGainMult: number;
  /** 击杀回复生命(最低血量单位) */
  killHeal: number;
  /** 每阵亡一名武将的全队伤害加成(遗志) */
  deathEmpower: number;
}

export function baseMods(): Mods {
  return {
    dmgMult: 1,
    hpMult: 1,
    aspdMult: 1,
    moveMult: 1,
    critChance: 0,
    critMult: 2,
    ramDmgMult: 1,
    knockDealtMult: 1,
    knockResist: 0,
    incomingDmgMult: 1,
    healMult: 1,
    regenPct: 0,
    projSpeedMult: 1,
    interestCapBonus: 0,
    goldGainMult: 1,
    killHeal: 0,
    deathEmpower: 0,
  };
}
