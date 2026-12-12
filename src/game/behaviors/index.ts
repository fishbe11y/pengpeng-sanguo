import { ROSTER } from "../../content/sanguo/characters";
import type { KillEffect, PeriodicDef, RamEffect } from "../../core/combat";
import type { CharacterId } from "../../core/types";

export type { CombatWorld, KillEffect, PeriodicDef, RamContext, RamEffect } from "../../core/combat";

/**
 * 撞击特效注册表(按武将索引):从 ROSTER 单点定义自动派生。
 * 改武将数值/光环/撞击特效统一只改 src/content/sanguo/heroes/tier*.ts 对应条目。
 */
export const RAM_EFFECTS: Record<CharacterId, RamEffect> = Object.fromEntries(
  ROSTER.map((c) => [c.id, c.onRam ?? (() => {})]),
) as Record<CharacterId, RamEffect>;

/**
 * 英雄周期动作(不依赖撞击,按各自冷却自动触发):从 ROSTER 单点定义自动派生。
 */
export const HERO_PERIODICS: Partial<Record<CharacterId, PeriodicDef>> = Object.fromEntries(
  ROSTER.flatMap((c) => (c.periodic ? [[c.id, c.periodic]] : [])),
) as Partial<Record<CharacterId, PeriodicDef>>;

/**
 * 英雄击杀触发钩子(如潘凤召虫兵、张绣掉金):从 ROSTER 单点定义自动派生。
 */
export const HERO_ON_KILL: Partial<Record<CharacterId, KillEffect>> = Object.fromEntries(
  ROSTER.flatMap((c) => (c.onEnemyKill ? [[c.id, c.onEnemyKill]] : [])),
) as Partial<Record<CharacterId, KillEffect>>;
