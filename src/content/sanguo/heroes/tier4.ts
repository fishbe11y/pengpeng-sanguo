import { circleOverlap } from "../../../core/collision";
import type { CharacterDef } from "../../../core/types";
import { C, shade } from "../palette";
import { aoeAt, classColor, nearestEnemies } from "./helpers";

export const zhugeliang: CharacterDef = {
  id: "zhugeliang",
  name: "诸葛亮",
  classes: ["strategist", "psyker"],
  tier: 4,
  color: classColor(["strategist"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 85, moveSpeed: 100 },
  lv3: { rangeMult: 1.6 },
  lv3Desc: "虚影上限 +60%",
  // 诸葛亮:爆裂 —— 撞击点爆炸
  onRam: (self, world, ctx) => {
    const r = 20 * world.mods.aoeRadiusMult;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, r, e.x, e.y, e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.8 * ctx.mult * world.mods.aoeDmgMult, ctx.dirX, ctx.dirY, 100);
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, r, C.orange(0));
    world.fx.burst(ctx.impactX, ctx.impactY, C.orange(0), 14, 100);
  },
};

export const lvbu: CharacterDef = {
  id: "lvbu",
  name: "吕布",
  classes: ["cavalry", "forcer"],
  tier: 4,
  color: shade(classColor(["cavalry"]), -2),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  ramMult: 1.2,
  ramCrit: { chance: 0.3, mult: 4, chance3: 0.5 },
  lv3Desc: "暴击率 50%",
  // 吕布(Assassin):撞击暴击走 ramCrit 交换结算
  onRam: () => {},
};

export const zhouyu: CharacterDef = {
  id: "zhouyu",
  name: "周瑜",
  classes: ["strategist"],
  tier: 4,
  color: shade(classColor(["strategist"]), -7),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 75, moveSpeed: 100 },
  lv3Desc: "螺旋火刀 5 枚",
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 5 : 3;
    const speed = 150 * world.mods.projSpeedMult;
    for (let k = 0; k < n; k++) {
      const a = Math.atan2(ctx.dirY, ctx.dirX) + (k - (n - 1) / 2) * 0.5;
      world.spawnProjectile(
        self.x,
        self.y,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        self.stats.dmg * 0.9,
        C.orange(0),
        undefined,
        2,
        undefined,
        3.2,
      );
    }
  },
};

export const guanyu: CharacterDef = {
  id: "guanyu",
  name: "关羽",
  classes: ["spear", "forcer"],
  tier: 4,
  color: shade(classColor(["spear"]), -3),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  ramMult: 2,
  lv3Desc: "撞击伤害 ×2.5",
  onRam: (self, world, ctx) => {
    aoeAt(world, ctx.impactX, ctx.impactY, ctx.phantomR + 8, self.stats.dmg * 0.5, ctx.dirX, ctx.dirY, 150);
    world.fx.slash(
      self.x,
      self.y,
      self.x + ctx.dirX * (ctx.phantomR * 2),
      self.y + ctx.dirY * (ctx.phantomR * 2),
      C.yellow(0),
    );
  },
};

export const huanggai: CharacterDef = {
  id: "huanggai",
  name: "黄盖",
  classes: ["spear"],
  tier: 4,
  color: shade(classColor(["spear"]), -4),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  lv3Desc: "齐射伤害 ×1.5",
  onRam: (self, world, ctx) => {
    const mult = self.level === 3 ? 1.5 : 1;
    const targets = nearestEnemies(world, ctx.impactX, ctx.impactY, 12);
    const speed = 180 * world.mods.projSpeedMult;
    for (const t of targets) {
      const a = Math.atan2(t.y - self.y, t.x - self.x);
      world.spawnProjectile(
        self.x,
        self.y,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        self.stats.dmg * 0.8 * mult,
        self.def.color,
      );
    }
  },
};

export const wuguotai: CharacterDef = {
  id: "wuguotai",
  name: "吴国太",
  classes: ["healer"],
  tier: 4,
  color: shade(classColor(["healer"]), -3),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 80, moveSpeed: 100 },
  lv3Desc: "全队治疗 ×1.2",
  onRam: (self, world) => {
    const amount = Math.round(self.stats.dmg * (self.level === 3 ? 1.2 : 0.8) * world.mods.healMult);
    for (const u of world.units) {
      if (!u.alive || u.hp >= u.maxHp) continue;
      u.hp = Math.min(u.maxHp, u.hp + amount);
      world.fx.hitCircle(u.x, u.y, 8, C.green(0));
      world.fx.damageText(u.x, u.y - 10, `+${amount}`, "#8bbf40");
    }
  },
};
