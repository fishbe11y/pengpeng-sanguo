import { C } from "../../content/sanguo/palette";
import { circleOverlap } from "../../core/collision";
import type { Mods } from "../../core/mods";
import type { BehaviorId } from "../../core/types";
import type { Enemy } from "../Enemy";
import type { Unit } from "../Unit";
import type { FxLayer } from "../fx";

/** 行为层与场景解耦的最小接口:ArenaScene 提供实现,行为只依赖本接口 */
export interface CombatWorld {
  units: Unit[];
  enemies: Enemy[];
  fx: FxLayer;
  mods: Mods;
  spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    dmg: number,
    color: number,
    aoe?: number,
  ): void;
  dealDamage(target: Enemy, dmg: number, dirX: number, dirY: number, force: number): void;
}

function nearestEnemy(world: CombatWorld, x: number, y: number, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = range * range;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function dirTo(fromX: number, fromY: number, toX: number, toY: number): { x: number; y: number } {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

export type AttackBehavior = (self: Unit, world: CombatWorld) => boolean;

/** 攻击行为注册表:返回 true 表示本次攻击已出手(重置冷却) */
export const BEHAVIORS: Record<BehaviorId, AttackBehavior> = {
  // 枪:向目标方向短程突刺,穿透路径上的敌人
  spearThrust(self, world) {
    const t = nearestEnemy(world, self.x, self.y, self.stats.range);
    if (!t) return false;
    const d = dirTo(self.x, self.y, t.x, t.y);
    const reach = Math.min(self.stats.range - 3, Math.hypot(t.x - self.x, t.y - self.y) + 3);
    const px = self.x + d.x * reach;
    const py = self.y + d.y * reach;
    let hit = false;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(px, py, 9, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg, d.x, d.y, 70);
        hit = true;
      }
    }
    if (hit) {
      // 扇形三连斩:主斩 + 两侧短斩,读作一记横扫
      world.fx.slash(self.x, self.y, px, py);
      for (const spread of [-0.4, 0.4]) {
        const ca = Math.cos(spread);
        const sa = Math.sin(spread);
        const fx2 = d.x * ca - d.y * sa;
        const fy2 = d.x * sa + d.y * ca;
        world.fx.slash(
          self.x + fx2 * 2,
          self.y + fy2 * 2,
          self.x + fx2 * reach * 0.7,
          self.y + fy2 * reach * 0.7,
        );
      }
      world.fx.hitCircle(px, py, 5);
    }
    return hit;
  },

  // 骑:冲撞,大倍率击退,自身向前突进并拖出残影;张飞 3★ 附带溅射震波
  charge(self, world) {
    const t = nearestEnemy(world, self.x, self.y, self.stats.range + 14);
    if (!t) return false;
    const d = dirTo(self.x, self.y, t.x, t.y);
    world.dealDamage(t, self.stats.dmg * 1.2, d.x, d.y, 140);
    if (self.level === 3 && self.def.id === "zhangfei") {
      for (const o of world.enemies) {
        if (o === t || !o.alive) continue;
        if (circleOverlap(t.x, t.y, 24, o.x, o.y, o.radius)) {
          world.dealDamage(o, self.stats.dmg * 0.6, d.x, d.y, 100);
        }
      }
      world.fx.hitCircle(t.x, t.y, 24, C.orange(0));
    }
    self.kx += d.x * 150;
    self.ky += d.y * 150;
    world.fx.slash(self.x, self.y, t.x, t.y);
    world.fx.streak(self.x, self.y, d.x, d.y, 14, self.def.color);
    return true;
  },

  // 弓:直线箭;赵云 3★ 额外两枚斜向箭
  arrow(self, world) {
    const t = nearestEnemy(world, self.x, self.y, self.stats.range);
    if (!t) return false;
    const d = dirTo(self.x, self.y, t.x, t.y);
    const speed = 170 * world.mods.projSpeedMult;
    const shoot = (spread: number) => {
      const ca = Math.cos(spread);
      const sa = Math.sin(spread);
      world.spawnProjectile(
        self.x,
        self.y,
        (d.x * ca - d.y * sa) * speed,
        (d.x * sa + d.y * ca) * speed,
        self.stats.dmg,
        self.def.color,
      );
    };
    shoot(0);
    if (self.level === 3 && self.def.id === "zhaoyun") {
      shoot(-0.22);
      shoot(0.22);
    }
    return true;
  },

  // 谋:火计,范围伤害;诸葛亮 3★ 范围 +60%
  fireball(self, world) {
    const t = nearestEnemy(world, self.x, self.y, self.stats.range);
    if (!t) return false;
    const d = dirTo(self.x, self.y, t.x, t.y);
    const aoe = self.level === 3 && self.def.id === "zhugeliang" ? 22 : 14;
    const speed = 115 * world.mods.projSpeedMult;
    world.spawnProjectile(self.x, self.y, d.x * speed, d.y * speed, self.stats.dmg * 1.2, C.orange(0), aoe);
    return true;
  },

  // 医:周期治疗血量比例最低的友军
  heal(self, world) {
    let target: Unit | null = null;
    let bestRatio = 1;
    for (const u of world.units) {
      if (!u.alive) continue;
      const ratio = u.hp / u.maxHp;
      if (ratio < 1 && ratio < bestRatio) {
        bestRatio = ratio;
        target = u;
      }
    }
    if (!target) return false;
    const healM = (self.def.lv3?.healMult ?? 1) * world.mods.healMult;
    const amount = Math.round(self.stats.dmg * 1.6 * healM);
    target.hp = Math.min(target.maxHp, target.hp + amount);
    world.fx.hitCircle(target.x, target.y, 9, C.green(0));
    world.fx.damageText(target.x, target.y - 10, `+${amount}`, "#8bbf40");
    return true;
  },
};
