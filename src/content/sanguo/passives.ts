import { circleOverlap } from "../../core/collision";
import type { PassiveHooks } from "../../core/combat";
import type { RunState } from "../../core/economy";
import type { Mods } from "../../core/mods";
import { baseMods } from "../../core/mods";
import type { Rng } from "../../core/rng";
import type { CharacterId, ClassId } from "../../core/types";
import { AURAS, CHARACTER_BY_ID } from "./characters";
import { CLASSES, SYNERGIES } from "./classes";
import { C, hex } from "./palette";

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
  /** 战斗事件钩子（单点定义，ArenaScene 通过 dispatchPassiveHook 统一派发） */
  hooks?: PassiveHooks;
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
    desc: "聚势 +20%",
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
    desc: "撞击伤害 +60%",
    apply: (m) => {
      m.ramDmgMult *= 1.6;
    },
  },
  {
    id: "qianjin",
    name: "千斤",
    desc: "受到伤害 -15%",
    apply: (m) => {
      m.incomingDmgMult *= 0.85;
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
  {
    id: "junshi",
    name: "军师",
    desc: "每关过关额外 +1 商店经验",
    apply: (m) => {
      m.shopXpBonus += 1;
    },
  },
  {
    id: "yizhi",
    name: "遗志",
    desc: "每阵亡一名武将,其余伤害 +6%",
    apply: (m) => {
      m.deathEmpower += 0.06;
    },
  },
  {
    id: "lueying",
    name: "掠影",
    desc: "聚势 +10%,移速 +10%",
    apply: (m) => {
      m.aspdMult *= 1.1;
      m.moveMult *= 1.1;
    },
  },
  // ---- 撞墙/受击反应系(② 原版平移,unlevellable_items)----
  {
    id: "heavy_impact",
    name: "重击",
    desc: "被推开的敌人撞墙受反冲伤害",
    apply: () => {},
    hooks: {
      onEnemyWallSlam: (world, e, cx, cy, pushSpd) => {
        world.dealDamage(e, pushSpd / 25, 0, 0, 0);
        world.fx.hitCircle(cx, cy, 8, C.orange(0));
      },
    },
  },
  {
    id: "tremor",
    name: "震地",
    desc: "敌人撞墙时发生震波",
    apply: () => {},
    hooks: {
      onEnemyWallSlam: (world, _e, cx, cy, pushSpd) => {
        for (const o of world.queryEnemies(cx, cy, 34)) {
          if (o.alive && circleOverlap(cx, cy, 30, o.x, o.y, o.radius)) {
            world.dealDamage(o, pushSpd / 50, (o.x - cx) / 30 || 0, 0, 60);
          }
        }
        world.fx.hitCircle(cx, cy, 30, C.orange(0));
      },
    },
  },
  {
    id: "fracture",
    name: "碎裂",
    desc: "敌人撞墙时碎成 6 枚碎片",
    apply: () => {},
    hooks: {
      onEnemyWallSlam: (world, _e, cx, cy, pushSpd) => {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          world.spawnProjectile(
            cx,
            cy,
            Math.cos(a) * 150,
            Math.sin(a) * 150,
            Math.max(4, pushSpd / 40),
            C.orange(0),
          );
        }
      },
    },
  },
  {
    id: "porcupine_technique",
    name: "豪猪术",
    desc: "受击时向 8 方向发射刺弹",
    apply: () => {},
    hooks: {
      onUnitHurt: (world, u) => {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          world.spawnProjectile(u.x, u.y, Math.cos(a) * 180, Math.sin(a) * 180, u.stats.dmg, u.def.color, {
            pierce: 2,
          });
        }
      },
    },
  },
  {
    id: "kinetic_bomb",
    name: "动力炸弹",
    desc: "受击时震开周围敌人",
    apply: () => {},
    hooks: {
      onUnitHurt: (world, u) => {
        for (const e of world.queryEnemies(u.x, u.y, 104)) {
          if (!e.alive) continue;
          if (circleOverlap(u.x, u.y, 96, e.x, e.y, e.radius)) {
            const d = Math.hypot(e.x - u.x, e.y - u.y) || 1;
            world.knockEnemy(e, (e.x - u.x) / d, (e.y - u.y) / d, 150);
          }
        }
        world.fx.hitCircle(u.x, u.y, 96, C.blue(0));
      },
    },
  },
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
    hooks: {
      onEnemyKill: (world, e) => {
        const a = world.rng.float(0, Math.PI * 2);
        world.spawnProjectile(
          e.x + Math.cos(a) * 8,
          e.y + Math.sin(a) * 8,
          Math.cos(a) * 250,
          Math.sin(a) * 250,
          Math.max(1, Math.round(e.maxHp)),
          C.red(0),
          { homing: true, ttl: 4, rawDmg: true },
        );
      },
    },
  },
  {
    id: "lucky_strike",
    name: "幸运",
    desc: "击杀敌人 8% 概率掉落 2 金",
    apply: () => {},
    hooks: {
      onEnemyKill: (world, e) => {
        if (world.rng.bool(0.08)) {
          world.addGold(2, e.x, e.y - e.def.radius - 12);
        }
      },
    },
  },
  {
    id: "last_stand",
    name: "背水",
    desc: "只剩一名武将时回满血,全属性 +20%",
    apply: () => {},
    hooks: {
      onUnitDeath: (world) => {
        if (world.lastStandApplied || world.units.length !== 1) return;
        world.lastStandApplied = true;
        const last = world.units[0];
        last.hp = last.maxHp;
        last.stats.dmg *= 1.2;
        last.stats.attackSpeed *= 1.2;
        last.stats.moveSpeed *= 1.2;
        world.message("背水一战!", hex(C.yellow(0)));
        world.fx.hitCircle(last.x, last.y, 18, C.yellow(0));
      },
    },
  },
  {
    id: "hardening",
    name: "硬化",
    desc: "武将阵亡后 3 秒内护甲 +150%",
    apply: () => {},
    hooks: {
      onUnitDeath: (world, u) => {
        const anchor = world.units[0] ?? u;
        world.triggerHarden(3, anchor.x, anchor.y);
      },
    },
  },
  {
    id: "divine_punishment",
    name: "天罚",
    desc: "每 5 秒对全体敌人造成 10×谋士数 伤害",
    apply: () => {},
    hooks: {
      onPeriodic5s: (world) => {
        if (world.strategistCount === 0) return;
        const targets = world.enemies.filter((e) => e.alive);
        if (targets.length === 0) return;
        world.shake(80, 0.004);
        for (const e of targets) {
          world.fx.slash(e.x, e.y - 20, e.x, e.y, C.blue(0));
          world.dealDamage(e, 10 * world.strategistCount, 0, 0, 0, { silent: true });
        }
      },
    },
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

/** 按档位求羁绊等级(1 起,0 = 未激活) */
export function synergyLevel(id: ClassId, count: number): number {
  const def = SYNERGIES.find((s) => s.id === id);
  if (!def) return 0;
  let lv = 0;
  for (let i = 0; i < def.thresholds.length; i++) {
    if (count >= def.thresholds[i]) lv = i + 1;
  }
  return lv;
}

/** 数每个职业的人数 */
export function countClasses(party: { id: CharacterId }[]): Record<ClassId, number> {
  const count = {} as Record<ClassId, number>;
  for (const id of Object.keys(CLASSES) as ClassId[]) count[id] = 0;
  for (const m of party) {
    for (const c of CHARACTER_BY_ID[m.id].classes) count[c] += 1;
  }
  return count;
}

/** 各职业羁绊等级(表驱动;0 = 未激活) */
export function computeSynergies(party: { id: CharacterId }[]): Record<ClassId, number> {
  const count = countClasses(party);
  const out = {} as Record<ClassId, number>;
  for (const id of Object.keys(CLASSES) as ClassId[]) out[id] = synergyLevel(id, count[id]);
  return out;
}

/** 战斗内羁绊 chips UI 数据:激活的职业 + 描述 */
export function synergyChips(run: RunState): { name: string; color: number; desc: string }[] {
  const syn = computeSynergies(run.party);
  return SYNERGIES.filter((s) => syn[s.id] > 0).map((s) => ({
    name: s.name,
    color: s.color,
    desc: s.chip(syn[s.id]),
  }));
}

/** 聚合羁绊 + 道具 → 修饰层(道具等级传入 apply) */
export function computeMods(run: RunState): Mods {
  const m = baseMods();
  const s = computeSynergies(run.party);
  // 行者羁绊依赖"激活羁绊总数",先数一遍再逐条 apply(表驱动)
  const activeCount = Object.values(s).filter((lv) => lv > 0).length;
  for (const def of SYNERGIES) {
    const lv = s[def.id];
    if (lv > 0) def.apply(m, lv, activeCount);
  }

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

export const PASSIVE_BY_ID: Record<string, PassiveDef> = Object.fromEntries(PASSIVES.map((p) => [p.id, p]));

/** 统一派发锦囊事件钩子，消除场景层散落的 hasPassive 分支 */
export function dispatchPassiveHook<K extends keyof PassiveHooks>(
  run: RunState,
  hook: K,
  ...args: Parameters<NonNullable<PassiveHooks[K]>>
): void {
  for (const entry of run.passives) {
    const fn = PASSIVE_BY_ID[entry.id]?.hooks?.[hook] as
      | ((...a: Parameters<NonNullable<PassiveHooks[K]>>) => void)
      | undefined;
    if (fn) fn(...args);
  }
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
