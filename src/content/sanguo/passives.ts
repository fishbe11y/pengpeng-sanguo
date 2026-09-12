import type { RunState } from "../../core/economy";
import type { Mods } from "../../core/mods";
import { baseMods } from "../../core/mods";
import type { Rng } from "../../core/rng";
import type { CharacterId, ClassId } from "../../core/types";
import { CHARACTER_BY_ID } from "./characters";

/**
 * 职业羁绊 + 被动池(三国内容包)。
 * 羁绊 = 按队伍职业计数激活的独特机制(参考原版"每职业一种 set 效果");
 * 被动 = 选中即从池移除,最多 8 个,1 级制(数值取原版 2 级档)。
 */

export interface PassiveDef {
  id: string;
  name: string;
  desc: string;
  apply: (m: Mods) => void;
}

export const PASSIVES: PassiveDef[] = [
  { id: "fengrui", name: "锋锐", desc: "伤害 +25%", apply: (m) => (m.dmgMult *= 1.25) },
  { id: "tiebi", name: "铁壁", desc: "受到伤害 -20%", apply: (m) => (m.incomingDmgMult *= 0.8) },
  { id: "jixing", name: "疾行", desc: "移速 +20%", apply: (m) => (m.moveMult *= 1.2) },
  { id: "liannu", name: "连弩", desc: "攻速 +20%", apply: (m) => (m.aspdMult *= 1.2) },
  { id: "yingyan", name: "鹰眼", desc: "暴击率 +10%", apply: (m) => (m.critChance += 0.1) },
  { id: "pojun", name: "破军", desc: "暴击伤害 ×3(基础 ×2)", apply: (m) => (m.critMult = 3) },
  { id: "jixue", name: "汲血", desc: "击杀回复 4 点生命", apply: (m) => (m.killHeal += 4) },
  { id: "bati", name: "霸体", desc: "体术伤害 +60%", apply: (m) => (m.ramDmgMult *= 1.6) },
  {
    id: "qianjin",
    name: "千斤",
    desc: "被击退距离 -50%",
    apply: (m) => (m.knockResist = Math.min(0.9, m.knockResist + 0.5)),
  },
  { id: "chongche", name: "冲车", desc: "击退力 +50%", apply: (m) => (m.knockDealtMult *= 1.5) },
  { id: "qihuang", name: "岐黄", desc: "治疗量 +35%", apply: (m) => (m.healMult *= 1.35) },
  { id: "tuna", name: "吐纳", desc: "每 10 秒回复 4% 最大生命", apply: (m) => (m.regenPct += 0.04) },
  { id: "huoxiao", name: "火硝", desc: "弹速 +35%", apply: (m) => (m.projSpeedMult *= 1.35) },
  { id: "shangdui", name: "商队", desc: "利息上限 +4", apply: (m) => (m.interestCapBonus += 4) },
  { id: "shuifu", name: "税赋", desc: "过关金币 +25%", apply: (m) => (m.goldGainMult *= 1.25) },
  { id: "junshi", name: "军师", desc: "每关过关额外 +1 商店经验", apply: () => {} },
  { id: "yizhi", name: "遗志", desc: "每阵亡一名武将,其余伤害 +6%", apply: () => {} },
  {
    id: "heavy_impact",
    name: "重击",
    desc: "被推开的敌人撞墙受反冲伤害",
    apply: () => {},
  },
  {
    id: "tremor",
    name: "震地",
    desc: "敌人撞墙时发生震波",
    apply: () => {},
  },
  {
    id: "fracture",
    name: "碎裂",
    desc: "敌人撞墙时碎成 6 枚碎片",
    apply: () => {},
  },
  {
    id: "porcupine_technique",
    name: "豪猪术",
    desc: "受击时向 8 方向发射刺弹",
    apply: () => {},
  },
  {
    id: "kinetic_bomb",
    name: "动力炸弹",
    desc: "受击时震开周围敌人",
    apply: () => {},
  },
  {
    id: "lueying",
    name: "掠影",
    desc: "攻速 +10%,移速 +10%",
    apply: (m) => {
      m.aspdMult *= 1.1;
      m.moveMult *= 1.1;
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

/** 聚合羁绊 + 被动 → 修饰层 */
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
    if (def) def.apply(m);
  }
  // 刘备光环:全队撞击伤害 +15%(3★ +30%)
  const lb = run.party.find((m) => m.id === "liubei");
  if (lb) m.ramDmgMult *= lb.level >= 3 ? 1.3 : 1.15;
  return m;
}

export function hasPassive(run: RunState, id: string): boolean {
  return run.passives.some((p) => p.id === id);
}

/** 从剩余池随机抽 n 个不重复被动(排除已拥有的) */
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
