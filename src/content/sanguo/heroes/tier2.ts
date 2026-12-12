import { circleOverlap } from "../../../core/collision";
import type { CharacterDef } from "../../../core/types";
import { CLASSES } from "../classes";
import { C, mix, shade } from "../palette";
import { aoeAt, classColor, fanShots, nearestEnemies } from "./helpers";

export const huatuo: CharacterDef = {
  id: "huatuo",
  name: "华佗",
  classes: ["healer"],
  tier: 2,
  color: classColor(["healer"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3: { healMult: 2 },
  lv3Desc: "治疗脉冲 ×2",
  // 华佗:治疗脉冲 —— 标准交换照常结算,之后全队按其伤害比例回血
  onRam: (self, world, ctx) => {
    const amount = Math.round(
      self.stats.dmg * 1.2 * ctx.mult * (self.def.lv3?.healMult ?? 1) * world.mods.healMult,
    );
    for (const u of world.units) {
      if (!u.alive || u.hp >= u.maxHp) continue;
      u.hp = Math.min(u.maxHp, u.hp + amount);
      world.fx.hitCircle(u.x, u.y, 8, C.green(0));
      world.fx.damageText(u.x, u.y - 10, `+${amount}`, "#8bbf40");
    }
  },
};

export const machao: CharacterDef = {
  id: "machao",
  name: "马超",
  classes: ["cavalry"],
  tier: 2,
  color: classColor(["cavalry"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  lv3: { moveMult: 1.3, aspdMult: 1.25 },
  lv3Desc: "移速 +30%,聚势 +25%",
  // 马超:击退连环 —— 大范围强推 + 撞墙标记
  onRam: (self, world, ctx) => {
    const r = ctx.phantomR * 2.2 * world.mods.aoeRadiusMult;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.4 * ctx.mult * world.mods.aoeDmgMult, ctx.dirX, ctx.dirY, 260);
        e.wallSlamT = 1.2;
        e.wallSlamDmg = self.stats.dmg * 0.5 * ctx.mult;
      }
    }
    world.fx.streak(ctx.impactX, ctx.impactY, ctx.dirX, ctx.dirY, 20, C.orange(0));
  },
};

export const liubei: CharacterDef = {
  id: "liubei",
  name: "刘备",
  classes: ["cavalry", "healer"],
  tier: 2,
  color: classColor(["cavalry", "healer"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "光环:全队撞击伤害 +30%",
  aura: (m, lv) => {
    m.ramDmgMult *= lv >= 3 ? 1.3 : 1.15;
  },
  onRam: () => {},
};

export const weiyan: CharacterDef = {
  id: "weiyan",
  name: "魏延",
  classes: ["spear", "explorer"],
  tier: 2,
  color: shade(classColor(["spear"]), -1),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  lv3Desc: "扇形飞刀 8 枚",
  onRam: (self, world, ctx) => {
    fanShots(world, self, ctx, self.level === 3 ? 8 : 5, 70, 0.6);
  },
};

export const huangyueying: CharacterDef = {
  id: "huangyueying",
  name: "黄月英",
  classes: ["strategist"],
  tier: 2,
  color: shade(classColor(["strategist"]), -1),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "延时炸弹 2 枚",
  onRam: (self, world, ctx) => {
    world.delayedBlast(ctx.impactX, ctx.impactY, 26, self.stats.dmg * 1.5, 0.8);
    if (self.level === 3) {
      const t = nearestEnemies(world, ctx.impactX, ctx.impactY, 1)[0];
      if (t) world.delayedBlast(t.x, t.y, 26, self.stats.dmg * 1.5, 1.2);
    }
  },
};

export const sunshangxiang: CharacterDef = {
  id: "sunshangxiang",
  name: "孙尚香",
  classes: ["archer", "explorer"],
  tier: 2,
  color: shade(classColor(["archer"]), -1),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "环形 6 连射",
  onRam: (self, world, ctx) => {
    if (self.level === 3) {
      const n = 6;
      const speed = 170 * world.mods.projSpeedMult;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        world.spawnProjectile(
          self.x,
          self.y,
          Math.cos(a) * speed,
          Math.sin(a) * speed,
          self.stats.dmg * 0.6,
          self.def.color,
        );
      }
      return;
    }
    const speed = 170 * world.mods.projSpeedMult;
    const px = -ctx.dirY;
    const py = ctx.dirX;
    for (const off of [-6, 6]) {
      world.spawnProjectile(
        self.x + px * off,
        self.y + py * off,
        ctx.dirX * speed,
        ctx.dirY * speed,
        self.stats.dmg * 0.7,
        self.def.color,
      );
    }
  },
};

export const jiangwei: CharacterDef = {
  id: "jiangwei",
  name: "姜维",
  classes: ["spear", "archer"],
  tier: 2,
  color: shade(classColor(["spear", "archer"]), -1),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 60, moveSpeed: 100 },
  lv3Desc: "部署 2 座炮台",
  onRam: (self, world, ctx) => {
    world.deployTurret(ctx.impactX, ctx.impactY, self.stats.dmg * 0.8, 10);
    if (self.level === 3) {
      world.deployTurret(self.x, self.y, self.stats.dmg * 0.8, 10);
    }
  },
};

export const xuchu: CharacterDef = {
  id: "xuchu",
  name: "许褚",
  classes: ["spear", "forcer"],
  tier: 2,
  color: shade(classColor(["spear"]), -2),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  lv3Desc: "眩晕 2 秒",
  onRam: (self, world, ctx) => {
    const r = ctx.phantomR + 10;
    const stun = self.level === 3 ? 2 : 1.2;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.7, ctx.dirX, ctx.dirY, 120);
        e.stunT = Math.max(e.stunT, stun);
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, r, C.yellow(0));
  },
};

export const pangtong: CharacterDef = {
  id: "pangtong",
  name: "庞统",
  classes: ["strategist", "psyker"],
  tier: 2,
  color: shade(classColor(["strategist"]), -2),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "爆裂 3 处",
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 3 : 2;
    const pool = nearestEnemies(world, ctx.impactX, ctx.impactY, 12);
    for (let k = 0; k < n && pool.length > 0; k++) {
      const t = pool.splice(world.rng.int(0, pool.length - 1), 1)[0];
      aoeAt(world, t.x, t.y, 30, self.stats.dmg * 1.5);
      t.slowT = Math.max(t.slowT, 2);
    }
  },
};

export const lusu: CharacterDef = {
  id: "lusu",
  name: "鲁肃",
  classes: ["strategist", "healer"],
  tier: 2,
  color: shade(classColor(["strategist", "healer"]), -1),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "光环:全队聚势 +50%",
  aura: (m, lv) => {
    m.chargeAuraMult *= lv >= 3 ? 1.5 : 1.2;
  },
  onRam: () => {},
};

export const diaochan: CharacterDef = {
  id: "diaochan",
  name: "貂蝉",
  classes: ["healer"],
  tier: 2,
  color: shade(classColor(["healer"]), -1),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "受击 50% 转治疗",
  aura: (m, lv) => {
    m.healOnHurtPct += lv >= 3 ? 0.5 : 0.25;
  },
  onRam: () => {},
};

export const mulu: CharacterDef = {
  id: "mulu",
  name: "木鹿大王",
  classes: ["cavalry"],
  tier: 2,
  color: shade(classColor(["cavalry"]), -3),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  lv3Desc: "每 2 秒放出虫兵",
  onRam: () => {},
  periodic: {
    interval: (lv) => (lv >= 3 ? 2 : 2.5),
    fire: (self, world) => {
      world.deployCritter(self.x, self.y, self.stats.dmg * 0.5, 12);
    },
  },
};

export const shamoke: CharacterDef = {
  id: "shamoke",
  name: "沙摩柯",
  classes: ["cavalry", "mercenary"],
  tier: 2,
  color: shade(classColor(["cavalry"]), -4),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  ramCrit: { chance: 0.25, mult: 2, chance3: 0.4 },
  lv3Desc: "暴击放出 3 虫兵",
  onRam: (self, world, ctx) => {
    if (!ctx.crit) return;
    const n = self.level === 3 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      world.deployCritter(self.x, self.y, self.stats.dmg * 0.5, 12);
    }
  },
};

export const panfeng: CharacterDef = {
  id: "panfeng",
  name: "潘凤",
  classes: ["archer"],
  tier: 2,
  color: shade(classColor(["archer"]), -2),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "击杀放出 2 虫兵",
  onRam: () => {},
  onEnemyKill: (self, world, killed) => {
    const count = self.level >= 3 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      world.deployCritter(killed.x, killed.y, self.stats.dmg * 0.5, 12);
    }
  },
};

export const yuji: CharacterDef = {
  id: "yuji",
  name: "于吉",
  classes: ["healer", "psyker"],
  tier: 2,
  color: mix(classColor(["healer"]), CLASSES.strategist.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "毒圈 6 秒",
  onRam: (self, world, ctx) => {
    world.dotArea(ctx.impactX, ctx.impactY, 30, self.stats.dmg, self.level === 3 ? 6 : 4);
  },
};

export const chengyu: CharacterDef = {
  id: "chengyu",
  name: "程昱",
  classes: ["strategist"],
  tier: 2,
  color: shade(classColor(["strategist"]), -8),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "爆裂 4 处",
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 4 : 3;
    const pool = nearestEnemies(world, ctx.impactX, ctx.impactY, 12);
    for (let k = 0; k < n && pool.length > 0; k++) {
      const t = pool.splice(world.rng.int(0, pool.length - 1), 1)[0];
      aoeAt(world, t.x, t.y, 22, self.stats.dmg);
    }
  },
};

export const dongfeng: CharacterDef = {
  id: "dongfeng",
  name: "董奉",
  classes: ["healer", "explorer"],
  tier: 2,
  color: shade(classColor(["healer"]), -5),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "治疗树双棵",
  onRam: (self, world, ctx) => {
    const heal = self.stats.dmg * 0.8;
    world.deployHealTree(ctx.impactX, ctx.impactY, heal, 8);
    if (self.level === 3) world.deployHealTree(self.x, self.y, heal, 8);
  },
};

export const hucheer: CharacterDef = {
  id: "hucheer",
  name: "胡车儿",
  classes: ["cavalry", "forcer"],
  tier: 2,
  color: mix(classColor(["cavalry"]), CLASSES.healer.color),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  lv3Desc: "自爆体 3 枚",
  onRam: (self, world) => {
    const n = self.level === 3 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      world.deployBomb(self.x, self.y, self.stats.dmg * 2, 6);
    }
  },
};

export const xiahouyuan: CharacterDef = {
  id: "xiahouyuan",
  name: "夏侯渊",
  classes: ["archer", "explorer"],
  tier: 2,
  color: shade(classColor(["archer"]), -4),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "猎刃 6 枚",
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 6 : 4;
    const critters = world.enemies.filter((e) => e.alive && e.def.id === "critter");
    const rest = nearestEnemies(world, ctx.impactX, ctx.impactY, n).filter((e) => e.def.id !== "critter");
    const targets = [...critters.slice(0, n), ...rest].slice(0, n);
    const speed = 180 * world.mods.projSpeedMult;
    for (const t of targets) {
      const a = Math.atan2(t.y - self.y, t.x - self.x);
      world.spawnProjectile(
        self.x,
        self.y,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        self.stats.dmg * 0.7,
        self.def.color,
        undefined,
        undefined,
        true,
      );
    }
  },
};
