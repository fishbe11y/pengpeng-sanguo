import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import { circleOverlap } from "../core/collision";
import type { CombatEnemy, CombatUnit } from "../core/combat";
import type { CombatWorld } from "./behaviors";

export type ConstructKind = "turret" | "bomb" | "critter" | "healtree";

function nearestEnemy(enemies: CombatEnemy[], x: number, y: number): CombatEnemy | null {
  let best: CombatEnemy | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/**
 * 召唤物(④):天工炮台 / 死士自爆体。
 * 定位是"放置型支援",不抢撞击的输出节奏;敌人不索敌构造体,构造体也无生命值。
 * 天工 = 原版 Sentry"每 7s 部署旋转炮塔"原型;死士 = 原版 Saboteur"冲过去自爆 2×AoE"原型。
 */
export class Construct {
  x: number;
  y: number;
  dead = false;
  private life: number;
  private shootCd = 0.6;
  private animT = Math.random() * 10;
  private aimX = 1;
  private aimY = 0;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    readonly kind: ConstructKind,
    x: number,
    y: number,
    readonly dmg: number,
    lifetime: number,
  ) {
    this.x = x;
    this.y = y;
    this.life = lifetime;
    this.gfx = scene.add.graphics().setDepth(3);
  }

  /** @returns "expired" 寿命耗尽 / "hit" 自爆命中 / null 仍在场 */
  step(world: CombatWorld, dt: number, rearm: boolean, instabilityMult: number): "expired" | "hit" | null {
    this.life -= dt;
    this.animT += dt;
    if (this.life <= 0) {
      if (instabilityMult > 0) this.explode(world, this.dmg * instabilityMult);
      return "expired";
    }
    if (this.kind === "turret") {
      this.shootCd -= dt;
      if (this.shootCd <= 0) {
        const target = nearestEnemy(world.enemies, this.x, this.y);
        if (target) {
          this.shootCd = 1.2;
          const d = Math.hypot(target.x - this.x, target.y - this.y) || 1;
          const vx = ((target.x - this.x) / d) * 200;
          const vy = ((target.y - this.y) / d) * 200;
          this.aimX = (target.x - this.x) / d;
          this.aimY = (target.y - this.y) / d;
          world.spawnProjectile(this.x, this.y, vx, vy, this.dmg, C.blue(0));
          // 再装填:重复一次攻击(原版 rearm 语义)
          if (rearm) world.spawnProjectile(this.x, this.y, vx, vy, this.dmg, C.blue(0));
          world.fx.burst(this.x, this.y, C.blue(0), 2, 30);
        }
      }
      return null;
    }
    if (this.kind === "healtree") {
      // 治疗树(董奉/Carver):每 2.5s 治疗最低血武将(原版刻树产治疗球)
      this.shootCd -= dt;
      if (this.shootCd <= 0) {
        this.shootCd = 2.5;
        let target: CombatUnit | null = null;
        let best = Number.POSITIVE_INFINITY;
        for (const u of world.units) {
          if (!u.alive || u.hp >= u.maxHp) continue;
          const r = u.hp / u.maxHp;
          if (r < best) {
            best = r;
            target = u;
          }
        }
        if (target) {
          target.hp = Math.min(target.maxHp, target.hp + this.dmg);
          world.fx.hitCircle(target.x, target.y, 8, C.green(0));
          world.fx.damageText(target.x, target.y - 10, `+${Math.round(this.dmg)}`, "#8bbf40");
        }
      }
      return null;
    }
    if (this.kind === "critter") {
      // 虫兵(原版 Critter):冲向最近敌人,接触造成单发伤害后消散(无 AoE)
      const target = nearestEnemy(world.enemies, this.x, this.y);
      if (target) {
        const d = Math.hypot(target.x - this.x, target.y - this.y) || 1;
        this.aimX = (target.x - this.x) / d;
        this.aimY = (target.y - this.y) / d;
        this.x += this.aimX * 140 * dt;
        this.y += this.aimY * 140 * dt;
        if (circleOverlap(this.x, this.y, 5, target.x, target.y, target.radius)) {
          world.dealDamage(target, this.dmg, this.aimX, this.aimY, 60);
          world.fx.burst(this.x, this.y, C.green(0), 6, 50);
          return "hit";
        }
      }
      return null;
    }
    // 自爆体:冲向最近敌人,接触爆炸
    const target = nearestEnemy(world.enemies, this.x, this.y);
    if (target) {
      const d = Math.hypot(target.x - this.x, target.y - this.y) || 1;
      this.aimX = (target.x - this.x) / d;
      this.aimY = (target.y - this.y) / d;
      this.x += this.aimX * 150 * dt;
      this.y += this.aimY * 150 * dt;
      if (circleOverlap(this.x, this.y, 6, target.x, target.y, target.radius)) {
        this.explode(world, this.dmg);
        return "hit";
      }
    }
    return null;
  }

  /** AoE 爆炸(接触/殉爆共用),范围吃扩域、伤害吃震荡 */
  private explode(world: CombatWorld, dmg: number): void {
    const r = 24 * world.mods.aoeRadiusMult;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(this.x, this.y, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, dmg * world.mods.aoeDmgMult, 0, 0, 120);
      }
    }
    world.fx.hitCircle(this.x, this.y, r, C.orange(0));
    world.fx.burst(this.x, this.y, C.orange(0), 10, 80);
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    if (this.kind === "turret") {
      // 方块底座 + 炮管线,寿命末端闪烁
      const blink = this.life < 2 && Math.floor(this.animT * 6) % 2 === 0;
      g.fillStyle(blink ? C.fg(0) : C.blue(0), 1);
      g.fillRect(this.x - 4, this.y - 4, 8, 8);
      g.lineStyle(1, C.fg(0), 1);
      g.lineBetween(this.x, this.y, this.x + this.aimX * 8, this.y + this.aimY * 8);
    } else if (this.kind === "healtree") {
      // 治疗树:绿色十字小树,寿命末端闪烁
      const blink = this.life < 2 && Math.floor(this.animT * 6) % 2 === 0;
      g.fillStyle(blink ? C.fg(0) : C.green(0), 1);
      g.fillRect(this.x - 1.5, this.y - 6, 3, 12);
      g.fillRect(this.x - 5, this.y - 2, 10, 3);
    } else if (this.kind === "critter") {
      // 我方虫兵:绿色小 blob(与敌方灰白 critter 区分),寿命末端闪烁
      const blink = this.life < 2 && Math.floor(this.animT * 6) % 2 === 0;
      const r = 4 + Math.sin(this.animT * 10) * 1;
      g.fillStyle(blink ? C.fg(0) : C.green(0), 1);
      g.fillCircle(this.x, this.y, r);
      g.fillStyle(C.bg(2), 1);
      g.fillCircle(this.x + this.aimX * 2, this.y + this.aimY * 2, 1.5);
    } else {
      const r = 5 + Math.sin(this.animT * 12) * 1.5;
      g.fillStyle(C.red(0), 1);
      g.fillCircle(this.x, this.y, r);
      g.fillStyle(C.orange(0), 1);
      g.fillCircle(this.x, this.y, r * 0.5);
    }
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
