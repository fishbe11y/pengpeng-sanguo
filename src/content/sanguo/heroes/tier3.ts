import { circleOverlap, segmentCircleOverlap } from "../../../core/collision";
import type { CharacterDef } from "../../../core/types";
import { CLASSES } from "../classes";
import { C, mix, shade } from "../palette";
import { classColor, fanShots, nearestEnemies } from "./helpers";

export const zhangfei: CharacterDef = {
  id: "zhangfei",
  name: "张飞",
  classes: ["spear", "cavalry"],
  tier: 3,
  color: classColor(["spear", "cavalry"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  lv3: { rangeMult: 1.5 },
  lv3Desc: "震波范围 +50%",
  // 张飞:震波 —— 撞击点 AoE,被震敌人撞墙吃 3 倍(Juggernaut 原型)
  onRam: (self, world, ctx) => {
    const r = (ctx.phantomR + 12) * (self.level === 3 ? 1.5 : 1) * world.mods.aoeRadiusMult;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.6 * ctx.mult * world.mods.aoeDmgMult, ctx.dirX, ctx.dirY, 220);
        e.wallSlamT = 1.5;
        e.wallSlamDmg = self.stats.dmg * ctx.mult;
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, r, C.orange(0));
    world.fx.burst(ctx.impactX, ctx.impactY, C.orange(0), 12, 90);
  },
};

export const zhaoyun: CharacterDef = {
  id: "zhaoyun",
  name: "赵云",
  classes: ["cavalry", "archer"],
  tier: 3,
  color: classColor(["cavalry", "archer"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "撞击箭雨 10 枚",
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 10 : 6;
    const speed = 170 * world.mods.projSpeedMult;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      world.spawnProjectile(
        ctx.impactX,
        ctx.impactY,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        self.stats.dmg * 0.6 * ctx.mult,
        self.def.color,
      );
    }
  },
};

export const huangzhong: CharacterDef = {
  id: "huangzhong",
  name: "黄忠",
  classes: ["archer"],
  tier: 3,
  color: classColor(["archer"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 95, moveSpeed: 100 },
  lv3: { aspdMult: 1.5 },
  lv3Desc: "聚势速度 +50%",
  onRam: (self, world, ctx) => {
    const speed = 200 * world.mods.projSpeedMult;
    world.spawnProjectile(
      self.x,
      self.y,
      ctx.dirX * speed,
      ctx.dirY * speed,
      self.stats.dmg * 1.4 * ctx.mult,
      self.def.color,
      undefined,
      3,
    );
  },
};

export const simayi: CharacterDef = {
  id: "simayi",
  name: "司马懿",
  classes: ["strategist", "psyker"],
  tier: 3,
  color: shade(classColor(["strategist"]), -3),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "引力内爆 ×2",
  onRam: (self, world, ctx) => {
    world.pullAt(ctx.impactX, ctx.impactY, 1.2);
    world.delayedBlast(ctx.impactX, ctx.impactY, 24, self.stats.dmg * (self.level === 3 ? 2 : 1), 1.2);
  },
};

export const taishici: CharacterDef = {
  id: "taishici",
  name: "太史慈",
  classes: ["archer", "cavalry"],
  tier: 3,
  color: shade(classColor(["archer", "cavalry"]), -1),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "强推箭 5 枚",
  onRam: (self, world, ctx) => {
    fanShots(world, self, ctx, self.level === 3 ? 5 : 3, 30, 0.9);
    const reach = ctx.phantomR * 2.5 + 20;
    const ex = self.x + ctx.dirX * reach;
    const ey = self.y + ctx.dirY * reach;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (segmentCircleOverlap(self.x, self.y, ex, ey, e.x, e.y, ctx.phantomR + e.radius)) {
        e.wallSlamT = Math.max(e.wallSlamT, 1.2);
        e.wallSlamDmg = self.stats.dmg * 0.5;
        world.dealDamage(e, self.stats.dmg * 0.3, ctx.dirX, ctx.dirY, 300);
      }
    }
  },
};

export const liru: CharacterDef = {
  id: "liru",
  name: "李儒",
  classes: ["strategist"],
  tier: 3,
  color: shade(classColor(["strategist"]), -4),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "禁咒 5 秒",
  onRam: (self, world, ctx) => {
    const dur = self.level === 3 ? 5 : 3;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, 30, e.x, e.y, e.radius)) {
        e.silenceT = Math.max(e.silenceT, dur);
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, 30, C.purple(0));
  },
};

export const luxun: CharacterDef = {
  id: "luxun",
  name: "陆逊",
  classes: ["strategist"],
  tier: 3,
  color: mix(classColor(["strategist"]), CLASSES.archer.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "连环火山 6 处",
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 6 : 4;
    const alive = world.enemies.filter((e) => e.alive);
    let cx = ctx.impactX;
    let cy = ctx.impactY;
    if (alive.length > 0) {
      cx = alive.reduce((s, e) => s + e.x, 0) / alive.length;
      cy = alive.reduce((s, e) => s + e.y, 0) / alive.length;
    }
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      world.delayedBlast(
        cx + Math.cos(a) * 14,
        cy + Math.sin(a) * 14,
        24,
        self.stats.dmg * 0.8,
        0.35 + k * 0.35,
      );
    }
  },
};

export const zhangliang: CharacterDef = {
  id: "zhangliang",
  name: "张梁",
  classes: ["strategist"],
  tier: 3,
  color: mix(classColor(["strategist"]), CLASSES.healer.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "诅咒 5 名敌人",
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 5 : 3;
    for (const e of nearestEnemies(world, ctx.impactX, ctx.impactY, n)) {
      e.curseT = Math.max(e.curseT, 6);
      e.curseDmg = self.stats.dmg;
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, 34, C.purple(0));
  },
};

export const jushou: CharacterDef = {
  id: "jushou",
  name: "沮授",
  classes: ["strategist"],
  tier: 3,
  color: mix(classColor(["strategist"]), CLASSES.spear.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "冰缓范围 55",
  onRam: () => {},
  periodic: {
    interval: () => 1,
    fire: (self, world, lv) => {
      const r = lv >= 3 ? 55 : 40;
      for (const e of world.enemies) {
        if (e.alive && circleOverlap(self.x, self.y, r, e.x, e.y, e.radius)) {
          e.slowT = Math.max(e.slowT, 1.2);
        }
      }
      world.fx.hitCircle(self.x, self.y, r, C.blue(0));
    },
  },
};

export const xushu: CharacterDef = {
  id: "xushu",
  name: "徐庶",
  classes: ["strategist", "explorer"],
  tier: 3,
  color: shade(classColor(["strategist"]), -6),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "引力每 3.5 秒",
  onRam: () => {},
  periodic: {
    interval: (lv) => (lv >= 3 ? 3.5 : 5),
    fire: (_self, world) => {
      const alive = world.enemies.filter((e) => e.alive);
      if (alive.length === 0) return;
      const cx = alive.reduce((s, e) => s + e.x, 0) / alive.length;
      const cy = alive.reduce((s, e) => s + e.y, 0) / alive.length;
      world.pullAt(cx, cy, 1.2);
    },
  },
};

export const mizhu: CharacterDef = {
  id: "mizhu",
  name: "糜竺",
  classes: ["archer", "mercenary"],
  tier: 3,
  color: mix(classColor(["archer"]), CLASSES.healer.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "金币伤害 ×0.5",
  onRam: (self, world, ctx) => {
    const t = nearestEnemies(world, ctx.impactX, ctx.impactY, 1)[0];
    if (!t || !ctx.gold) return;
    const dmg = Math.round(ctx.gold * (self.level === 3 ? 0.5 : 0.3));
    world.dealDamage(t, Math.max(1, dmg), ctx.dirX, ctx.dirY, 80);
    world.fx.damageText(t.x, t.y - 20, String(Math.max(1, dmg)), "#ffd94a", 2);
  },
};

export const mifuren: CharacterDef = {
  id: "mifuren",
  name: "糜夫人",
  classes: ["healer"],
  tier: 3,
  color: shade(classColor(["healer"]), -2),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "3★ 附带神佑",
  onRam: () => {},
  periodic: {
    interval: () => 6,
    fire: (self, world, lv) => {
      world.healLowestUnit(self.maxHp * (lv >= 3 ? 0.2 : 0.15));
      if (lv >= 3) world.blessLowestUnit();
    },
  },
};

export const jiaxu: CharacterDef = {
  id: "jiaxu",
  name: "贾诩",
  classes: ["strategist"],
  tier: 3,
  color: mix(classColor(["strategist"]), CLASSES.cavalry.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "毒爆伤害 ×2",
  onRam: (self, world, ctx) => {
    for (const e of nearestEnemies(world, ctx.impactX, ctx.impactY, 4)) {
      e.curseT = Math.max(e.curseT, 6);
      e.curseDmg = self.stats.dmg * (self.level === 3 ? 2 : 1.5);
      e.curseKind = "void";
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, 40, C.purple(0));
  },
};

export const tadun: CharacterDef = {
  id: "tadun",
  name: "蹋顿",
  classes: ["cavalry", "mercenary"],
  tier: 3,
  color: mix(classColor(["cavalry"]), CLASSES.spear.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  lv3Desc: "诅咒死亡放 3 虫兵",
  onRam: (self, world, ctx) => {
    for (const e of nearestEnemies(world, ctx.impactX, ctx.impactY, self.level === 3 ? 4 : 2)) {
      e.curseT = Math.max(e.curseT, 6);
      e.curseDmg = self.stats.dmg;
      e.curseKind = "critter";
    }
  },
};

export const zuoci: CharacterDef = {
  id: "zuoci",
  name: "左慈",
  classes: ["strategist", "psyker"],
  tier: 3,
  color: mix(classColor(["strategist"]), CLASSES.healer.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "毒圈每 4 秒",
  onRam: () => {},
  periodic: {
    interval: (lv) => (lv >= 3 ? 4 : 5),
    fire: (self, world) => {
      const pool = world.enemies.filter((e) => e.alive);
      if (pool.length === 0) return;
      const t = world.rng.pick(pool);
      world.dotArea(t.x, t.y, 30, self.stats.dmg, 4);
    },
  },
};

export const xunyu: CharacterDef = {
  id: "xunyu",
  name: "荀彧",
  classes: ["strategist"],
  tier: 3,
  color: mix(classColor(["strategist"]), CLASSES.archer.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "炮台每 4.5 秒",
  onRam: () => {},
  periodic: {
    interval: (lv) => (lv >= 3 ? 4.5 : 6),
    fire: (self, world) => {
      world.deployTurret(self.x, self.y, self.stats.dmg * 0.8, 10);
    },
  },
};

export const zhangxiu: CharacterDef = {
  id: "zhangxiu",
  name: "张绣",
  classes: ["cavalry", "mercenary"],
  tier: 3,
  color: shade(classColor(["cavalry"]), -5),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "击杀 +2 金",
  onRam: (self, world, ctx) => {
    const targets = nearestEnemies(world, ctx.impactX, ctx.impactY, 5);
    const speed = 180 * world.mods.projSpeedMult;
    for (const t of targets) {
      const a = Math.atan2(t.y - self.y, t.x - self.x);
      world.spawnProjectile(
        self.x,
        self.y,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        self.stats.dmg * 0.6,
        self.def.color,
        undefined,
        undefined,
        true,
      );
    }
  },
  onEnemyKill: (self, world, killed) => {
    const gold = self.level >= 3 ? 2 : 1;
    world.addGold(gold, killed.x, killed.y - killed.def.radius - 20);
  },
};

export const zhenmi: CharacterDef = {
  id: "zhenmi",
  name: "甄宓",
  classes: ["healer"],
  tier: 3,
  color: shade(classColor(["healer"]), -4),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "利息上限 +20",
  aura: (m, lv) => {
    m.interestCapBonus += lv >= 3 ? 20 : 10;
  },
  onRam: () => {},
};

export const dianwei: CharacterDef = {
  id: "dianwei",
  name: "典韦",
  classes: ["spear", "forcer"],
  tier: 3,
  color: shade(classColor(["spear"]), -5),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  lv3Desc: "每次叠层 +10%",
  onRam: (self, world) => {
    const cost = Math.max(1, Math.round(self.maxHp * 0.04));
    if (self.hp > cost) self.hp -= cost;
    world.empower(self.level === 3 ? 0.1 : 0.05);
    world.fx.damageText(self.x, self.y - 10, `-${cost}`, "#e05050", 1);
  },
};

export const zhangjiao: CharacterDef = {
  id: "zhangjiao",
  name: "张角",
  classes: ["strategist", "psyker"],
  tier: 3,
  color: mix(classColor(["strategist"]), CLASSES.spear.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "连锁闪电 5 跳",
  onRam: () => {},
  periodic: {
    interval: (lv) => (lv >= 3 ? 6 : 8),
    fire: (self, world, lv) => {
      const jumps = lv >= 3 ? 5 : 3;
      const pool = world.enemies.filter((e) => e.alive);
      if (pool.length === 0) return;
      let cur = world.rng.pick(pool);
      const hit = new Set([cur]);
      let dmg = self.stats.dmg * 1.2;
      for (let k = 0; k < jumps && cur; k++) {
        world.dealDamage(cur, dmg, 0, 0, 40);
        world.fx.streak(cur.x, cur.y - 20, 0, 20, 14, C.yellow(0));
        dmg *= 0.7;
        let next = null;
        let best = Number.POSITIVE_INFINITY;
        for (const o of world.enemies) {
          if (!o.alive || hit.has(o)) continue;
          const d = (o.x - cur.x) ** 2 + (o.y - cur.y) ** 2;
          if (d < best && d < 130 * 130) {
            best = d;
            next = o;
          }
        }
        cur = next as typeof cur;
        if (cur) hit.add(cur);
      }
      world.fx.burst(self.x, self.y, C.yellow(0), 6, 50);
    },
  },
};

export const caoren: CharacterDef = {
  id: "caoren",
  name: "曹仁",
  classes: ["spear", "forcer"],
  tier: 3,
  color: shade(classColor(["spear"]), -6),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  lv3Desc: "力场推离范围 60",
  onRam: (self, world, ctx) => {
    const r = self.level === 3 ? 60 : 45;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        const d = Math.hypot(e.x - ctx.impactX, e.y - ctx.impactY) || 1;
        world.dealDamage(e, 0, (e.x - ctx.impactX) / d, (e.y - ctx.impactY) / d, 280);
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, r, C.blue(0));
  },
};

export const dengai: CharacterDef = {
  id: "dengai",
  name: "邓艾",
  classes: ["archer", "explorer"],
  tier: 3,
  color: shade(classColor(["archer"]), -3),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "矿镐每 3 秒 2 发",
  onRam: () => {},
  periodic: {
    interval: (lv) => (lv >= 3 ? 3 : 4),
    fire: (self, world, lv) => {
      const n = lv >= 3 ? 2 : 1;
      const targets = world.enemies
        .filter((e) => e.alive)
        .sort(
          (a, b) => (a.x - self.x) ** 2 + (a.y - self.y) ** 2 - ((b.x - self.x) ** 2 + (b.y - self.y) ** 2),
        )
        .slice(0, n);
      for (const t of targets) {
        const a = Math.atan2(t.y - self.y, t.x - self.x);
        world.spawnProjectile(
          self.x,
          self.y,
          Math.cos(a) * 150,
          Math.sin(a) * 150,
          self.stats.dmg * 0.8,
          self.def.color,
          undefined,
          undefined,
          true,
        );
      }
    },
  },
};

export const xuyou: CharacterDef = {
  id: "xuyou",
  name: "许攸",
  classes: ["strategist", "mercenary"],
  tier: 3,
  color: shade(classColor(["strategist"]), -9),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "债务伤害 ×5/诅咒",
  onRam: (self, world, ctx) => {
    const t = nearestEnemies(world, ctx.impactX, ctx.impactY, 8);
    if (t.length === 0) return;
    const cursedCount = world.enemies.filter((e) => e.alive && e.curseT > 0).length;
    const target = world.rng.pick(t);
    const mult = self.level === 3 ? 5 : 3;
    world.dealDamage(target, self.stats.dmg * mult * Math.max(1, cursedCount), ctx.dirX, ctx.dirY, 60);
    world.fx.damageText(target.x, target.y - 20, "债!", "#ffd94a", 2);
  },
};

export const guanlu: CharacterDef = {
  id: "guanlu",
  name: "管辂",
  classes: ["strategist", "psyker"],
  tier: 3,
  color: shade(classColor(["strategist"]), -10),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "幻影 4 秒",
  onRam: (self, world, ctx) => {
    world.placeDecoy(ctx.impactX, ctx.impactY, self.level === 3 ? 4 : 3);
  },
};
