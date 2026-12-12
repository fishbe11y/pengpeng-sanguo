import { segmentCircleOverlap } from "../../../core/collision";
import type { CharacterDef } from "../../../core/types";
import { C, shade } from "../palette";
import { aoeAt, classColor, nearestEnemies } from "./helpers";

export const guanping: CharacterDef = {
  id: "guanping",
  name: "关平",
  classes: ["spear"],
  tier: 1,
  color: classColor(["spear"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  lv3: { rangeMult: 1.4 },
  lv3Desc: "虚影上限 +40%",
  // 关平:贯穿 —— 沿撞击方向的胶囊范围内全部受伤
  onRam: (self, world, ctx) => {
    const reach = ctx.phantomR * 2.5 + 10;
    const ex = self.x + ctx.dirX * reach;
    const ey = self.y + ctx.dirY * reach;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (segmentCircleOverlap(self.x, self.y, ex, ey, e.x, e.y, ctx.phantomR + e.radius)) {
        world.dealDamage(e, self.stats.dmg * 0.7 * ctx.mult, ctx.dirX, ctx.dirY, 120);
      }
    }
    world.fx.slash(self.x, self.y, ex, ey, C.yellow(0));
  },
};

export const liaohua: CharacterDef = {
  id: "liaohua",
  name: "廖化",
  classes: ["spear"],
  tier: 1,
  color: classColor(["spear"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 18, moveSpeed: 100 },
  ramMult: 2,
  ramMult3: 3,
  lv3Desc: "撞击伤害 ×3",
  // 廖化(Vagrant):撞击伤害 ×2/×3 走 ramMult 交换结算
  onRam: () => {},
};

export const ganning: CharacterDef = {
  id: "ganning",
  name: "甘宁",
  classes: ["cavalry", "mercenary"],
  tier: 1,
  color: classColor(["cavalry"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 20, moveSpeed: 100 },
  lv3Desc: "连锁飞刀 6 枚",
  // 甘宁(Scout):连锁飞刀 ×3(3★ ×6)—— 追踪弹各自锁定最近的敌人
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 6 : 3;
    const targets = nearestEnemies(world, ctx.impactX, ctx.impactY, n);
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

export const fazheng: CharacterDef = {
  id: "fazheng",
  name: "法正",
  classes: ["strategist"],
  tier: 1,
  color: classColor(["strategist"]),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "爆裂 2 处",
  // 法正(Magician):撞击后对随机敌人爆裂 ×1.2(3★ 2 处)
  onRam: (self, world, ctx) => {
    const n = self.level === 3 ? 2 : 1;
    const pool = nearestEnemies(world, ctx.impactX, ctx.impactY, 12);
    for (let k = 0; k < n && pool.length > 0; k++) {
      const t = pool.splice(world.rng.int(0, pool.length - 1), 1)[0];
      aoeAt(world, t.x, t.y, 24, self.stats.dmg * 1.2);
    }
  },
};

export const zhangbao: CharacterDef = {
  id: "zhangbao",
  name: "张宝",
  classes: ["strategist"],
  tier: 1,
  color: shade(classColor(["strategist"]), -5),
  stats: { hp: 100, dmg: 10, attackSpeed: 1, range: 70, moveSpeed: 100 },
  lv3Desc: "法球穿透 5 人",
  // 张宝(Arcanist):慢速穿透法球(命中后继续穿行 3 名敌人,3★ 5 名)
  onRam: (self, world, ctx) => {
    const speed = 90 * world.mods.projSpeedMult;
    world.spawnProjectile(
      self.x,
      self.y,
      ctx.dirX * speed,
      ctx.dirY * speed,
      self.stats.dmg * 1.1,
      self.def.color,
      undefined,
      self.level === 3 ? 5 : 3,
    );
  },
};
