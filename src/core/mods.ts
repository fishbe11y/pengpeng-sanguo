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
  /** 过关商店经验额外 +N(军师) */
  shopXpBonus: number;
  /** 过关金币倍率 */
  goldGainMult: number;
  /** 击杀额外掉金概率(佣兵羁绊,0-1) */
  goldDropChance: number;
  /** 击杀回复生命(最低血量单位) */
  killHeal: number;
  /** 每阵亡一名武将的全队伤害加成(遗志) */
  deathEmpower: number;
  /** 全队蓄力速度倍率(鲁肃光环) */
  chargeAuraMult: number;
  /** 受击转化为治疗的比例 0..0.5(貂蝉光环) */
  healOnHurtPct: number;
  // ---- ③ 道具池新增(数值锚定原版 main.lua passive_descriptions)----
  /** 敌人受到伤害 +(侵蚀) */
  enemyVuln: number;
  /** 敌人移速 -(缚时) */
  enemySlow: number;
  /** 敌人生成时最大生命 -(慑敌) */
  enemyHpCut: number;
  /** 弹幕伤害倍率(强弩) */
  projDmgMult: number;
  /** 爆炸/震波伤害倍率(震荡) */
  aoeDmgMult: number;
  /** 爆炸/震波范围倍率(扩域) */
  aoeRadiusMult: number;
  /** 蛇头转向时每秒发射的刺弹数(回旋) */
  turnShootRate: number;
  /** 我方受击时全体敌人受到的同额伤害比例(分担) */
  shareDmgPct: number;
  /** 刺杀:骑系蛇头暴击伤害倍率(0 = 未启用;普通撞击减半) */
  assassinCritMult: number;
  /** 精英生命低于该比例时直接斩杀(处决) */
  cullingPct: number;
  /** 撞击震晕概率(震慑,眩晕 2 秒) */
  stunChance: number;
  /** 撞击强力击退概率(冲撞) */
  kineticChance: number;
  // ---- ④ 召唤物/环绕弹 ----
  /** 环绕弹数量(灵珠) */
  orbCount: number;
  /** 环绕弹角速度倍率(环轨) */
  orbSpeedMult: number;
  /** 环绕半径倍率(灵视) */
  orbRangeMult: number;
  /** 环绕弹伤害倍率(灵噬) */
  orbDmgMult: number;
  /** 炮台布置间隔秒(天工,0 = 未启用) */
  turretInterval: number;
  /** 每次吞噬撞击放出的自爆体数(死士) */
  bombCountPerRam: number;
  /** 构造体消失时爆炸的伤害倍率(殉爆,0 = 未启用) */
  constructInstability: number;
  /** 构造体攻击重复一次(再装) */
  rearm: boolean;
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
    chargeAuraMult: 1,
    healOnHurtPct: 0,
    projSpeedMult: 1,
    interestCapBonus: 0,
    shopXpBonus: 0,
    goldGainMult: 1,
    goldDropChance: 0,
    killHeal: 0,
    deathEmpower: 0,
    enemyVuln: 0,
    enemySlow: 0,
    enemyHpCut: 0,
    projDmgMult: 1,
    aoeDmgMult: 1,
    aoeRadiusMult: 1,
    turnShootRate: 0,
    shareDmgPct: 0,
    assassinCritMult: 0,
    cullingPct: 0,
    stunChance: 0,
    kineticChance: 0,
    orbCount: 0,
    orbSpeedMult: 1,
    orbRangeMult: 1,
    orbDmgMult: 1,
    turretInterval: 0,
    bombCountPerRam: 0,
    constructInstability: 0,
    rearm: false,
  };
}
