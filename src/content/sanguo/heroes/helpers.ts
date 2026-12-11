import { circleOverlap } from "../../../core/collision";
import type { CombatEnemy, CombatWorld, RamContext } from "../../../core/combat";
import type { ClassId } from "../../../core/types";
import { CLASSES } from "../classes";
import { C, mix, shade } from "../palette";

/**
 * 球体/棋子色由职业决定:单职业用职业色,多职业取各职业色 50/50 混合
 * 再压暗两档,与两个母职业的纯色都拉开区分度。
 */
export function classColor(ids: ClassId[]): number {
  const mixed = ids.map((id) => CLASSES[id].color).reduce((a, b) => mix(a, b));
  return ids.length > 1 ? shade(mixed, -2) : mixed;
}

export function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

/** 最近的 n 个存活敌人(可选排除,用于连锁/索敌) */
export function nearestEnemies(
  world: CombatWorld,
  x: number,
  y: number,
  n: number,
  exclude?: Set<CombatEnemy>,
): CombatEnemy[] {
  return world.enemies
    .filter((e) => e.alive && !exclude?.has(e))
    .sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2))
    .slice(0, n);
}

/** 撞击点系 AoE:范围内全体受伤 + 火光 */
export function aoeAt(
  world: CombatWorld,
  x: number,
  y: number,
  r: number,
  dmg: number,
  dirX = 0,
  dirY = 0,
  force = 120,
): void {
  for (const e of world.enemies) {
    if (!e.alive) continue;
    if (circleOverlap(x, y, r, e.x, e.y, e.radius)) {
      world.dealDamage(e, dmg, dirX, dirY, force);
    }
  }
  world.fx.hitCircle(x, y, r, C.orange(0));
  world.fx.burst(x, y, C.orange(0), 10, 80);
}

/** 以 (dirX,dirY) 为中轴的扇形弹幕 */
export function fanShots(
  world: CombatWorld,
  self: { x: number; y: number; stats: { dmg: number }; def: { color: number } },
  ctx: RamContext,
  n: number,
  spreadDeg: number,
  dmgMult: number,
): void {
  const base = Math.atan2(ctx.dirY, ctx.dirX);
  const speed = 170 * world.mods.projSpeedMult;
  for (let k = 0; k < n; k++) {
    const a = base + (n === 1 ? 0 : ((k / (n - 1) - 0.5) * (spreadDeg * Math.PI)) / 180);
    world.spawnProjectile(
      self.x,
      self.y,
      Math.cos(a) * speed,
      Math.sin(a) * speed,
      self.stats.dmg * dmgMult,
      self.def.color,
    );
  }
}
