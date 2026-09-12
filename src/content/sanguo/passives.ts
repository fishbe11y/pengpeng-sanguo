import type { RunState } from "../../core/economy";
import type { Mods } from "../../core/mods";
import { baseMods } from "../../core/mods";
import type { Rng } from "../../core/rng";
import type { CharacterId, ClassId } from "../../core/types";
import { AURAS, CHARACTER_BY_ID } from "./characters";

/**
 * 职业羁绊 + 道具池(三国内容包)。
 * 羁绊 = 按队伍职业计数激活的独特机制(参考原版"每职业一种 set 效果");
 * 道具 = 过关 4 选 1 获取,商店内可花金升级/卖出(对齐原版 ItemCard,main.lua:1693 / buy_screen.lua:1425-1487)。
 * 可升级道具有 1/2/3 级数值(levels),其余为不可升级(unlevellable_items 语义)。
 */

export interface PassiveDef {
  id: string;
  name: string;
  desc: string;
  /** 1/2/3 级数值(原版 ts(lvl,a,b,c));缺省 = 不可升级 */
  levels?: readonly [number, number, number];
  apply: (m: Mods, level: number) => void;
}

/** 取道具当前等级数值 */
export function lv(level: number, vals: readonly [number, number, number]): number {
  return vals[Math.min(3, Math.max(1, level)) - 1];
}

export const PASSIVES: PassiveDef[] = [
  // ---- 基础属性系(自定,Stage 3 首批)----
  {
    id: "fengrui",
    name: "锋锐",
    desc: "伤害 +25%",
    apply: (m) => {
      m.dmgMult *= 1.25;
    },
  },
  {
    id: "tiebi",
    name: "铁壁",
    desc: "受到伤害 -20%",
    apply: (m) => {
      m.incomingDmgMult *= 0.8;
    },
  },
  {
    id: "jixing",
    name: "疾行",
    desc: "移速 +20%",
    apply: (m) => {
      m.moveMult *= 1.2;
    },
  },
  {
    id: "liannu",
    name: "连弩",
    desc: "攻速 +20%",
    apply: (m) => {
      m.aspdMult *= 1.2;
    },
  },
  {
    id: "yingyan",
    name: "鹰眼",
    desc: "暴击率 +10%",
    apply: (m) => {
      m.critChance += 0.1;
    },
  },
  {
    id: "pojun",
    name: "破军",
    desc: "暴击伤害 ×3(基础 ×2)",
    apply: (m) => {
      m.critMult = 3;
    },
  },
  {
    id: "jixue",
    name: "汲血",
    desc: "击杀回复 4 点生命",
    apply: (m) => {
      m.killHeal += 4;
    },
  },
  {
    id: "bati",
    name: "霸体",
    desc: "体术伤害 +60%",
    apply: (m) => {
      m.ramDmgMult *= 1.6;
    },
  },
  {
    id: "qianjin",
    name: "千斤",
    desc: "被击退距离 -50%",
    apply: (m) => {
      m.knockResist = Math.min(0.9, m.knockResist + 0.5);
    },
  },
  {
    id: "chongche",
    name: "冲车",
    desc: "击退力 +50%",
    apply: (m) => {
      m.knockDealtMult *= 1.5;
    },
  },
  {
    id: "qihuang",
    name: "岐黄",
    desc: "治疗量 +35%",
    apply: (m) => {
      m.healMult *= 1.35;
    },
  },
  {
    id: "tuna",
    name: "吐纳",
    desc: "每 10 秒回复 4% 最大生命",
    apply: (m) => {
      m.regenPct += 0.04;
    },
  },
  {
    id: "huoxiao",
    name: "火硝",
    desc: "弹速 +35%",
    apply: (m) => {
      m.projSpeedMult *= 1.35;
    },
  },
  {
    id: "shangdui",
    name: "商队",
    desc: "利息上限 +4",
    apply: (m) => {
      m.interestCapBonus += 4;
    },
  },
  {
    id: "shuifu",
    name: "税赋",
    desc: "过关金币 +25%",
    apply: (m) => {
      m.goldGainMult *= 1.25;
    },
  },
  { id: "junshi", name: "军师", desc: "每关过关额外 +1 商店经验", apply: () => {} },
  { id: "yizhi", name: "遗志", desc: "每阵亡一名武将,其余伤害 +6%", apply: () => {} },
  {
    id: "lueying",
    name: "掠影",
    desc: "攻速 +10%,移速 +10%",
    apply: (m) => {
      m.aspdMult *= 1.1;
      m.moveMult *= 1.1;
    },
  },
  // ---- 撞墙/受击反应系(② 原版平移,unlevellable_items)----
  { id: "heavy_impact", name: "重击", desc: "被推开的敌人撞墙受反冲伤害", apply: () => {} },
  { id: "tremor", name: "震地", desc: "敌人撞墙时发生震波", apply: () => {} },
  { id: "fracture", name: "碎裂", desc: "敌人撞墙时碎成 6 枚碎片", apply: () => {} },
  { id: "porcupine_technique", name: "豪猪术", desc: "受击时向 8 方向发射刺弹", apply: () => {} },
  { id: "kinetic_bomb", name: "动力炸弹", desc: "受击时震开周围敌人", apply: () => {} },
  // ---- ③ 敌人削弱系(原版数值 main.lua:1306-1400)----
  {
    id: "vulnerability",
    name: "侵蚀",
    desc: "敌人受到伤害 +10/20/30%",
    levels: [0.1, 0.2, 0.3],
    apply: (m, lvl) => {
      m.enemyVuln += lv(lvl, [0.1, 0.2, 0.3]);
    },
  },
  {
    id: "temporal_chains",
    name: "缚时",
    desc: "敌人移速 -10/20/30%",
    levels: [0.1, 0.2, 0.3],
    apply: (m, lvl) => {
      m.enemySlow += lv(lvl, [0.1, 0.2, 0.3]);
    },
  },
  {
    id: "intimidation",
    name: "慑敌",
    desc: "敌人生成时最大生命 -10/20/30%",
    levels: [0.1, 0.2, 0.3],
    apply: (m, lvl) => {
      m.enemyHpCut += lv(lvl, [0.1, 0.2, 0.3]);
    },
  },
  {
    id: "culling_strike",
    name: "处决",
    desc: "精英生命低于 10/20/30% 时直接斩杀",
    levels: [0.1, 0.2, 0.3],
    apply: (m, lvl) => {
      m.cullingPct += lv(lvl, [0.1, 0.2, 0.3]);
    },
  },
  // ---- ③ 暴击/治疗/弹幕系 ----
  {
    id: "critical_strike",
    name: "会心",
    desc: "暴击率 +5/10/15%",
    levels: [0.05, 0.1, 0.15],
    apply: (m, lvl) => {
      m.critChance += lv(lvl, [0.05, 0.1, 0.15]);
    },
  },
  {
    id: "blessing",
    name: "赐福",
    desc: "治疗量 +10/20/30%",
    levels: [1.1, 1.2, 1.3],
    apply: (m, lvl) => {
      m.healMult *= lv(lvl, [1.1, 1.2, 1.3]);
    },
  },
  {
    id: "ballista",
    name: "强弩",
    desc: "弹幕伤害 +20/35/50%",
    levels: [1.2, 1.35, 1.5],
    apply: (m, lvl) => {
      m.projDmgMult *= lv(lvl, [1.2, 1.35, 1.5]);
    },
  },
  {
    id: "amplify",
    name: "震荡",
    desc: "爆炸/震波伤害 +20/35/50%",
    levels: [1.2, 1.35, 1.5],
    apply: (m, lvl) => {
      m.aoeDmgMult *= lv(lvl, [1.2, 1.35, 1.5]);
    },
  },
  {
    id: "magnify",
    name: "扩域",
    desc: "爆炸/震波范围 +20/35/50%",
    levels: [1.2, 1.35, 1.5],
    apply: (m, lvl) => {
      m.aoeRadiusMult *= lv(lvl, [1.2, 1.35, 1.5]);
    },
  },
  // ---- ③ 撞击事件系("撞了之后发生什么")----
  {
    id: "ouroboros_technique_r",
    name: "回旋",
    desc: "蛇头转向时每秒发射 2/3/4 枚刺弹",
    levels: [2, 3, 4],
    apply: (m, lvl) => {
      m.turnShootRate += lv(lvl, [2, 3, 4]);
    },
  },
  {
    id: "crucio",
    name: "分担",
    desc: "我方受击时,全体敌人受同额 20/30/40% 伤害",
    levels: [0.2, 0.3, 0.4],
    apply: (m, lvl) => {
      m.shareDmgPct += lv(lvl, [0.2, 0.3, 0.4]);
    },
  },
  {
    id: "assassination",
    name: "刺杀",
    desc: "骑系蛇头普通撞击减半,暴击 ×8/10/12",
    levels: [8, 10, 12],
    apply: (m, lvl) => {
      m.assassinCritMult = lv(lvl, [8, 10, 12]);
    },
  },
  {
    id: "stunning_strike",
    name: "震慑",
    desc: "撞击 8/16/24% 概率震晕敌人 2 秒",
    levels: [0.08, 0.16, 0.24],
    apply: (m, lvl) => {
      m.stunChance += lv(lvl, [0.08, 0.16, 0.24]);
    },
  },
  {
    id: "kinetic_strike",
    name: "冲撞",
    desc: "撞击 10/20/30% 概率强力击退",
    levels: [0.1, 0.2, 0.3],
    apply: (m, lvl) => {
      m.kineticChance += lv(lvl, [0.1, 0.2, 0.3]);
    },
  },
  // ---- ③ 击杀/生存/经济系(unlevellable,原版同名单)----
  {
    id: "ceremonial_dagger",
    name: "献祭匕",
    desc: "击杀敌人时射出伤害=其最大生命的追踪匕首",
    apply: () => {},
  },
  {
    id: "lucky_strike",
    name: "幸运",
    desc: "击杀敌人 8% 概率掉落 2 金",
    apply: () => {},
  },
  {
    id: "last_stand",
    name: "背水",
    desc: "只剩一名武将时回满血,全属性 +20%",
    apply: () => {},
  },
  {
    id: "hardening",
    name: "硬化",
    desc: "武将阵亡后 3 秒内我方受伤 -60%",
    apply: () => {},
  },
  {
    id: "divine_punishment",
    name: "天罚",
    desc: "每 5 秒对全体敌人造成 10×谋士数 伤害",
    apply: () => {},
  },
  // ---- ④ 环绕弹系(psyker 原型,数值照抄原版 main.lua)----
  {
    id: "psyker_orbs",
    name: "灵珠",
    desc: "环绕弹 +1/2/4 颗,绕蛇头旋转,接触造成 50% 伤害",
    levels: [1, 2, 4],
    apply: (m, lvl) => {
      m.orbCount += lv(lvl, [1, 2, 4]);
    },
  },
  {
    id: "orbitism",
    name: "环轨",
    desc: "环绕弹转速 +25/50/75%",
    levels: [1.25, 1.5, 1.75],
    apply: (m, lvl) => {
      m.orbSpeedMult *= lv(lvl, [1.25, 1.5, 1.75]);
    },
  },
  {
    id: "psychosense",
    name: "灵视",
    desc: "环绕半径 +33/66/99%",
    levels: [1.33, 1.66, 1.99],
    apply: (m, lvl) => {
      m.orbRangeMult *= lv(lvl, [1.33, 1.66, 1.99]);
    },
  },
  {
    id: "psychosink",
    name: "灵噬",
    desc: "环绕弹伤害 +40/80/120%",
    levels: [1.4, 1.8, 2.2],
    apply: (m, lvl) => {
      m.orbDmgMult *= lv(lvl, [1.4, 1.8, 2.2]);
    },
  },
  // ---- ④ 构造体系(天工/死士为自定,锚定原版 Sentry 7s 部署/Saboteur 冲撞自爆 2×AoE;殉爆/再装数值照抄)----
  {
    id: "automaton",
    name: "天工",
    desc: "每 8/6/4 秒在蛇头处布置炮台,自动射击最近敌人",
    levels: [8, 6, 4],
    apply: (m, lvl) => {
      m.turretInterval = lv(lvl, [8, 6, 4]);
    },
  },
  {
    id: "saboteur",
    name: "死士",
    desc: "吞噬撞击放出 1/2/3 枚自爆体,冲向最近敌人爆炸",
    levels: [1, 2, 3],
    apply: (m, lvl) => {
      m.bombCountPerRam += lv(lvl, [1, 2, 3]);
    },
  },
  {
    id: "construct_instability",
    name: "殉爆",
    desc: "构造体消失时爆炸,造成 100/150/200% 伤害",
    levels: [2, 2.5, 3],
    apply: (m, lvl) => {
      m.constructInstability = lv(lvl, [2, 2.5, 3]);
    },
  },
  {
    id: "rearm",
    name: "再装",
    desc: "构造体攻击重复一次",
    apply: (m) => {
      m.rearm = true;
    },
  },
];

/** 羁绊激活状态 */
export interface SynergyState {
  spear: boolean; // 枪 2:击退+50%、体术+50%
  cavalry1: boolean; // 骑 2:移速+15%
  cavalry2: boolean; // 骑 4:体术 ×2
  archer: boolean; // 弓 2:攻速+12%、弹速+25%
  strategist: boolean; // 谋 1:暴击率+10%
  healer: boolean; // 医 2:每 10s 回 6%
}

export const CLASS_NAMES: Record<ClassId, string> = {
  spear: "枪",
  cavalry: "骑",
  archer: "弓",
  strategist: "谋",
  healer: "医",
};

export function computeSynergies(party: { id: CharacterId }[]): SynergyState {
  const count: Record<ClassId, number> = { spear: 0, cavalry: 0, archer: 0, strategist: 0, healer: 0 };
  for (const m of party) {
    for (const c of CHARACTER_BY_ID[m.id].classes) count[c] += 1;
  }
  return {
    spear: count.spear >= 2,
    cavalry1: count.cavalry >= 2,
    cavalry2: count.cavalry >= 4,
    archer: count.archer >= 2,
    strategist: count.strategist >= 1,
    healer: count.healer >= 2,
  };
}

/** 战斗内羁绊 chips UI 数据:激活的职业 + 描述 */
export function synergyChips(run: RunState): { name: string; color: number; desc: string }[] {
  const s = computeSynergies(run.party);
  const chips: { name: string; color: number; desc: string }[] = [];
  if (s.spear) chips.push({ name: "枪", color: 0xe91d39, desc: "破阵:击退+50% 体术+50%" });
  if (s.cavalry2) chips.push({ name: "骑", color: 0xf07021, desc: "铁蹄·双:体术 ×2" });
  else if (s.cavalry1) chips.push({ name: "骑", color: 0xf07021, desc: "铁蹄:移速+15%" });
  if (s.archer) chips.push({ name: "弓", color: 0x8bbf40, desc: "齐射:攻速+12% 弹速+25%" });
  if (s.strategist) chips.push({ name: "谋", color: 0x019bd6, desc: "奇谋:暴击率+10%" });
  if (s.healer) chips.push({ name: "医", color: 0xfacf00, desc: "悬壶:每 10s 回 6%" });
  return chips;
}

/** 聚合羁绊 + 道具 → 修饰层(道具等级传入 apply) */
export function computeMods(run: RunState): Mods {
  const m = baseMods();
  const s = computeSynergies(run.party);
  if (s.spear) {
    m.knockDealtMult *= 1.5;
    m.ramDmgMult *= 1.5;
  }
  if (s.cavalry1) m.moveMult *= 1.15;
  if (s.cavalry2) m.ramDmgMult *= 2;
  if (s.archer) {
    m.aspdMult *= 1.12;
    m.projSpeedMult *= 1.25;
  }
  if (s.strategist) m.critChance += 0.1;
  if (s.healer) m.regenPct += 0.06;

  for (const p of run.passives) {
    const def = PASSIVES.find((d) => d.id === p.id);
    if (def) def.apply(m, p.level ?? 1);
  }
  // 英雄光环(刘备/鲁肃/貂蝉等,定义在 characters.ts AURAS)
  for (const mem of run.party) {
    const aura = AURAS[mem.id as CharacterId];
    if (aura) aura(m, mem.level);
  }
  return m;
}

export function hasPassive(run: RunState, id: string): boolean {
  return run.passives.some((p) => p.id === id);
}

/** 从剩余池随机抽 n 个不重复道具(排除已拥有的) */
export function drawPassives(run: RunState, n: number, rng: Rng): PassiveDef[] {
  const remaining = PASSIVES.filter((d) => !run.passives.some((p) => p.id === d.id));
  const out: PassiveDef[] = [];
  const pool = [...remaining];
  while (out.length < n && pool.length > 0) {
    const idx = Math.floor(rng.next() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

// ---- 道具升级经济(原版 buy_screen.lua ItemCard:1425-1487)----

/** 每点道具经验 5 金(与商店经验同价) */
export const ITEM_XP_COST = 5;

/** 升级所需经验:1→2 级 2 点,2→3 级 3 点(buy_screen.lua:1425) */
export function itemXpNeeded(level: number): number {
  return level === 1 ? 2 : 3;
}

/** 卖出价:1/2/3 级 = 10/20/30 金(buy_screen.lua:1461-1462) */
export function itemSellPrice(level: number): number {
  return level * 10;
}

export type ItemXpFail = "missing" | "unlevellable" | "max";

/** 商店点击道具:+1 经验,满则升级(原地修改 run.passives) */
export function buyItemXp(
  run: RunState,
  id: string,
): { ok: boolean; reason?: ItemXpFail; leveledUp?: boolean } {
  const entry = run.passives.find((p) => p.id === id);
  if (!entry) return { ok: false, reason: "missing" };
  const def = PASSIVES.find((d) => d.id === id);
  if (!def?.levels) return { ok: false, reason: "unlevellable" };
  if (entry.level >= 3) return { ok: false, reason: "max" };
  entry.xp = (entry.xp ?? 0) + 1;
  let leveledUp = false;
  if (entry.xp >= itemXpNeeded(entry.level)) {
    entry.xp = 0;
    entry.level += 1;
    leveledUp = true;
  }
  return { ok: true, leveledUp };
}

/** 右键卖出:按等级返还金币并回池(从 run.passives 移除即回池) */
export function sellItem(run: RunState, id: string): number {
  const idx = run.passives.findIndex((p) => p.id === id);
  if (idx < 0) return 0;
  const price = itemSellPrice(run.passives[idx].level ?? 1);
  run.passives.splice(idx, 1);
  return price;
}
