import { C } from "../../content/sanguo/palette";
import { circleOverlap } from "../../core/collision";
import type { Mods } from "../../core/mods";
import type { CharacterId } from "../../core/types";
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
    pierce?: number,
    homing?: boolean,
    spin?: number,
  ): void;
  dealDamage(target: Enemy, dmg: number, dirX: number, dirY: number, force: number): void;
  /** 延时爆点:delay 秒后在 (x,y) 炸开 r 半径(黄月英炸弹/陆逊火山/司马懿内爆) */
  delayedBlast(x: number, y: number, r: number, dmg: number, delay: number): void;
  /** 持续毒圈:duration 秒内每 0.4s 对圈内敌人结算 dps×tick(于吉/左慈) */
  dotArea(x: number, y: number, r: number, dps: number, duration: number): void;
  /** 全队撞击伤害永久叠层(典韦:自损换增伤) */
  empower(delta: number): void;
  /** 引力场:t 秒内把周围敌人吸向 (x,y)(司马懿/徐庶,复用 boss puller 机制) */
  pullAt(x: number, y: number, t: number): void;
  /** 部署炮台(姜维;天工道具同款构造体) */
  deployTurret(x: number, y: number, dmg: number, lifetime: number): void;
  /** 放出我方虫兵:冲向最近敌人接触造成单发伤害后消散(木鹿/沙摩柯/潘凤) */
  deployCritter(x: number, y: number, dmg: number, lifetime: number): void;
  /** 放出自爆体:冲向最近敌人,接触 2×AoE 爆炸(胡车儿/死士) */
  deployBomb(x: number, y: number, dmg: number, lifetime: number): void;
  /** 治疗树:放置后每 2.5s 治疗最低血武将 heal 点(董奉) */
  deployHealTree(x: number, y: number, heal: number, lifetime: number): void;
  /** 幻影:t 秒内 90px 内的敌人改追该点(管辂) */
  placeDecoy(x: number, y: number, t: number): void;
  /** 治疗当前血量最低的武将(糜夫人) */
  healLowestUnit(amount: number): void;
  /** 给血量最低的武将施加"神佑":下一次致死伤害免死满血(糜夫人 3★) */
  blessLowestUnit(): void;
}

/** 一次蛇头交换的上下文:交换本体(伤害/受击/击退)已在判定中结算,特效只做"附加效果" */
export interface RamContext {
  /** 撞击方向(蛇头冲向敌人,归一化) */
  dirX: number;
  dirY: number;
  /** 撞击点(敌人被吞时的位置) */
  impactX: number;
  impactY: number;
  /** 撞击瞬间的虚影半径 */
  phantomR: number;
  /** 交换倍率:吞噬 = 1,亏损交换 = ratio;特效伤害/治疗统一乘(v2) */
  mult: number;
  /** 本次交换是否打出英雄专属暴击(沙摩柯:暴击召唤) */
  crit?: boolean;
  /** 小队当前金币(糜竺:金币=伤害) */
  gold?: number;
}

export type RamEffect = (self: Unit, world: CombatWorld, ctx: RamContext) => void;

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

/** 最近的 n 个存活敌人(可选排除,用于连锁/索敌) */
function nearestEnemies(world: CombatWorld, x: number, y: number, n: number, exclude?: Set<Enemy>): Enemy[] {
  return world.enemies
    .filter((e) => e.alive && !exclude?.has(e))
    .sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2))
    .slice(0, n);
}

/** 撞击点系 AoE:范围内全体受伤 + 火光 */
function aoeAt(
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
function fanShots(
  world: CombatWorld,
  self: Unit,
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

/**
 * 撞击特效注册表(按武将索引):蛇头每次交换都触发"每名武将独有的那一下"
 * (亏损交换 ×ctx.mult)。交换本体伤害与击退已在判定中统一结算;
 * 倍率原型见 docs/snkrx-heroes.md。华佗同规则:标准交换 + 撞后治疗。
 */
export const RAM_EFFECTS: Record<CharacterId, RamEffect> = {
  // 关平:贯穿 —— 沿撞击方向的胶囊范围内全部受伤
  guanping: (self, world, ctx) => {
    const reach = ctx.phantomR * 2.5 + 10;
    const ex = self.x + ctx.dirX * reach;
    const ey = self.y + ctx.dirY * reach;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (distToSegment(e.x, e.y, self.x, self.y, ex, ey) < ctx.phantomR + e.radius) {
        world.dealDamage(e, self.stats.dmg * 0.7 * ctx.mult, ctx.dirX, ctx.dirY, 120);
      }
    }
    world.fx.slash(self.x, self.y, ex, ey, C.yellow(0));
  },

  // 华佗:治疗脉冲 —— 标准交换照常结算,之后全队按其伤害比例回血
  huatuo: (self, world, ctx) => {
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

  // 张飞:震波 —— 撞击点 AoE,被震敌人撞墙吃 3 倍(Juggernaut 原型)
  zhangfei: (self, world, ctx) => {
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

  // 赵云:撞击箭雨 —— 环形 6 箭(3★ 10 枚)
  zhaoyun: (self, world, ctx) => {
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

  // 黄忠:标枪 —— 高伤害穿透直线弹
  huangzhong: (self, world, ctx) => {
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

  // 马超:击退连环 —— 大范围强推 + 撞墙标记
  machao: (self, world, ctx) => {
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

  // 诸葛亮:爆裂 —— 撞击点爆炸
  zhugeliang: (self, world, ctx) => {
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

  // 刘备:光环 —— 无撞击特效,光环加成在 computeMods 中生效
  liubei: () => {},

  // ---- 批量一(v2.2):原型对照见 docs/snkrx-heroes.md ----

  // 廖化(Vagrant):无撞击特效 —— 撞击伤害 ×2/×3 走 def.ramMult 交换结算
  liaohua: () => {},

  // 甘宁(Scout):连锁飞刀 ×3(3★ ×6)—— 追踪弹各自锁定最近的敌人
  ganning: (self, world, ctx) => {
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

  // 法正(Magician):撞击后对随机敌人爆裂 ×1.2(3★ 2 处)
  fazheng: (self, world, ctx) => {
    const n = self.level === 3 ? 2 : 1;
    const pool = nearestEnemies(world, ctx.impactX, ctx.impactY, 12);
    for (let k = 0; k < n && pool.length > 0; k++) {
      const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      aoeAt(world, t.x, t.y, 24, self.stats.dmg * 1.2);
    }
  },

  // 魏延(Outlaw):扇形 5 刀(3★ 8 刀)
  weiyan: (self, world, ctx) => {
    fanShots(world, self, ctx, self.level === 3 ? 8 : 5, 70, 0.6);
  },

  // 黄月英(Bomber):撞击点延时炸弹 0.8s 后 ×1.5 爆炸(3★ 追加一枚锁敌)
  huangyueying: (self, world, ctx) => {
    world.delayedBlast(ctx.impactX, ctx.impactY, 26, self.stats.dmg * 1.5, 0.8);
    if (self.level === 3) {
      const t = nearestEnemies(world, ctx.impactX, ctx.impactY, 1)[0];
      if (t) world.delayedBlast(t.x, t.y, 26, self.stats.dmg * 1.5, 1.2);
    }
  },

  // 孙尚香(Dual Gunner):平行双弹(3★ 环形 6 连射)
  sunshangxiang: (self, world, ctx) => {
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

  // 姜维(Sentry):撞击处部署炮台(3★ 两座)
  jiangwei: (self, world, ctx) => {
    world.deployTurret(ctx.impactX, ctx.impactY, self.stats.dmg * 0.8, 10);
    if (self.level === 3) {
      world.deployTurret(self.x, self.y, self.stats.dmg * 0.8, 10);
    }
  },

  // 许褚(Barbarian):震慑 AoE + 眩晕 1.2s(3★ 2s)
  xuchu: (self, world, ctx) => {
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

  // 庞统(Elementor):随机 2 敌大爆裂 ×1.5 + 减速(3★ 3 处)
  pangtong: (self, world, ctx) => {
    const n = self.level === 3 ? 3 : 2;
    const pool = nearestEnemies(world, ctx.impactX, ctx.impactY, 12);
    for (let k = 0; k < n && pool.length > 0; k++) {
      const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      aoeAt(world, t.x, t.y, 30, self.stats.dmg * 1.5);
      t.slowT = Math.max(t.slowT, 2);
    }
  },

  // 鲁肃(Chronomancer):无撞击特效 —— 蓄力光环走 AURAS
  lusu: () => {},

  // 貂蝉(Psykeeper):无撞击特效 —— 受击转化治疗走 AURAS + damageUnit 钩子
  diaochan: () => {},

  // 司马懿(Sage):撞击点引力场 1.2s,结束时内爆(3★ ×2)
  simayi: (self, world, ctx) => {
    world.pullAt(ctx.impactX, ctx.impactY, 1.2);
    world.delayedBlast(ctx.impactX, ctx.impactY, 24, self.stats.dmg * (self.level === 3 ? 2 : 1), 1.2);
  },

  // 太史慈(Barrager):3 连强推箭,被推者撞墙吃标记 3 倍(3★ 5 箭)
  taishici: (self, world, ctx) => {
    fanShots(world, self, ctx, self.level === 3 ? 5 : 3, 30, 0.9);
    // 沿撞击方向的窄 capsule:强推 + 撞墙标记(Juggernaut 语义)
    const reach = ctx.phantomR * 2.5 + 20;
    const ex = self.x + ctx.dirX * reach;
    const ey = self.y + ctx.dirY * reach;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (distToSegment(e.x, e.y, self.x, self.y, ex, ey) < ctx.phantomR + e.radius) {
        e.wallSlamT = Math.max(e.wallSlamT, 1.2);
        e.wallSlamDmg = self.stats.dmg * 0.5;
        world.dealDamage(e, self.stats.dmg * 0.3, ctx.dirX, ctx.dirY, 300);
      }
    }
  },

  // 李儒(Silencer):禁咒 —— 撞击点周围敌人 3s 内无法施放特殊攻击(3★ 5s)
  liru: (self, world, ctx) => {
    const dur = self.level === 3 ? 5 : 3;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (circleOverlap(ctx.impactX, ctx.impactY, 30, e.x, e.y, e.radius)) {
        e.silenceT = Math.max(e.silenceT, dur);
      }
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, 30, C.purple(0));
  },

  // 陆逊(Vulcanist):敌群质心连环火山 4 处(3★ 6 处),间隔 0.35s
  luxun: (self, world, ctx) => {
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

  // 吕布(Assassin):无撞击特效 —— 撞击暴击走 def.ramCrit 交换结算
  lvbu: () => {},

  // ---- 批量二一(v2.3):召唤/诅咒/经济系 ----

  // 沙摩柯(Beastmaster):撞击暴击时放出 2 虫兵(3★ 3 只)
  shamoke: (self, world, ctx) => {
    if (!ctx.crit) return;
    const n = self.level === 3 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      world.deployCritter(self.x, self.y, self.stats.dmg * 0.5, 12);
    }
  },

  // 张宝(Arcanist):慢速穿透法球(命中后继续穿行 3 名敌人,3★ 5 名)
  zhangbao: (self, world, ctx) => {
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

  // 张梁(Jester):诅咒周围 3 敌(3★ 5),被诅咒者死亡时爆出 4 枚弹
  zhangliang: (self, world, ctx) => {
    const n = self.level === 3 ? 5 : 3;
    for (const e of nearestEnemies(world, ctx.impactX, ctx.impactY, n)) {
      e.curseT = Math.max(e.curseT, 6);
      e.curseDmg = self.stats.dmg;
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, 34, C.purple(0));
  },

  // 糜竺(Gambler):撞击对随机敌人造成 持有金币×0.3 伤害(3★ ×0.5)
  mizhu: (self, world, ctx) => {
    const t = nearestEnemies(world, ctx.impactX, ctx.impactY, 1)[0];
    if (!t || !ctx.gold) return;
    const dmg = Math.round(ctx.gold * (self.level === 3 ? 0.5 : 0.3));
    world.dealDamage(t, Math.max(1, dmg), ctx.dirX, ctx.dirY, 80);
    world.fx.damageText(t.x, t.y - 20, String(Math.max(1, dmg)), "#ffd94a", 2);
  },

  // 木鹿大王(Host):无撞击特效 —— 定期放虫兵走 HERO_PERIODICS
  mulu: () => {},
  // 潘凤(Corruptor):无撞击特效 —— 击杀召唤挂 damageEnemy 死亡钩子
  panfeng: () => {},
  // 沮授(Cryomancer):无撞击特效 —— 周身冰缓走 HERO_PERIODICS
  jushou: () => {},
  // 徐庶(Psykino):无撞击特效 —— 定期引力场走 HERO_PERIODICS
  xushu: () => {},
  // 糜夫人(Priest):无撞击特效 —— 定期治疗/神佑走 HERO_PERIODICS
  mifuren: () => {},

  // ---- 批量二二(v2.4):毒圈/诅咒分支/螺旋弹/自损/经济系 ----

  // 周瑜(Spellblade):螺旋三连穿透火刀(3★ 5 枚)
  zhouyu: (self, world, ctx) => {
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

  // 贾诩(Bane):诅咒周围敌人,毒爆死亡 —— 毒圈内 AoE ×1.5(3★ ×2)
  jiaxu: (self, world, ctx) => {
    for (const e of nearestEnemies(world, ctx.impactX, ctx.impactY, 4)) {
      e.curseT = Math.max(e.curseT, 6);
      e.curseDmg = self.stats.dmg * (self.level === 3 ? 2 : 1.5);
      e.curseKind = "void";
    }
    world.fx.hitCircle(ctx.impactX, ctx.impactY, 40, C.purple(0));
  },

  // 蹋顿(Infestor):诅咒敌人,死亡放出虫兵(3★ 3 只)
  tadun: (self, world, ctx) => {
    for (const e of nearestEnemies(world, ctx.impactX, ctx.impactY, self.level === 3 ? 4 : 2)) {
      e.curseT = Math.max(e.curseT, 6);
      e.curseDmg = self.stats.dmg;
      e.curseKind = "critter";
    }
  },

  // 于吉(Witch):撞击点持续毒圈 ×1.0/s(3★ 6 秒)
  yuji: (self, world, ctx) => {
    world.dotArea(ctx.impactX, ctx.impactY, 30, self.stats.dmg, self.level === 3 ? 6 : 4);
  },

  // 左慈(Plague Doctor):定期在随机敌人脚下放毒圈 —— 走 HERO_PERIODICS
  zuoci: () => {},

  // 程昱(Psychic):随机 3 处爆裂 ×1.0(3★ 4 处)
  chengyu: (self, world, ctx) => {
    const n = self.level === 3 ? 4 : 3;
    const pool = nearestEnemies(world, ctx.impactX, ctx.impactY, 12);
    for (let k = 0; k < n && pool.length > 0; k++) {
      const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      aoeAt(world, t.x, t.y, 22, self.stats.dmg);
    }
  },

  // 荀彧(Artificer):定期造炮台 —— 走 HERO_PERIODICS
  xunyu: () => {},

  // 关羽(Highlander):撞击伤害 ×2(3★ ×2.5)+ 撞击点横扫 AoE
  guanyu: (self, world, ctx) => {
    aoeAt(world, ctx.impactX, ctx.impactY, ctx.phantomR + 8, self.stats.dmg * 0.5, ctx.dirX, ctx.dirY, 150);
    world.fx.slash(
      self.x,
      self.y,
      self.x + ctx.dirX * (ctx.phantomR * 2),
      self.y + ctx.dirY * (ctx.phantomR * 2),
      C.yellow(0),
    );
  },

  // 黄盖(Blade):向视野内每个敌人各射一枚(3★ 伤害 ×1.5)
  huanggai: (self, world, ctx) => {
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

  // 吴国太(Fairy):撞击治疗全队 0.8×dmg(3★ 1.2×)
  wuguotai: (self, world, ctx) => {
    const amount = Math.round(self.stats.dmg * (self.level === 3 ? 1.2 : 0.8) * world.mods.healMult);
    for (const u of world.units) {
      if (!u.alive || u.hp >= u.maxHp) continue;
      u.hp = Math.min(u.maxHp, u.hp + amount);
      world.fx.hitCircle(u.x, u.y, 8, C.green(0));
      world.fx.damageText(u.x, u.y - 10, `+${amount}`, "#8bbf40");
    }
  },

  // 张绣(Thief):追踪飞刀 5 连 + 击杀掉金(死亡钩子,3★ +2 金)
  zhangxiu: (self, world, ctx) => {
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

  // 典韦(Flagellant):每次交换自损 4% 上限生命,换全队永久撞伤 +5%(3★ +10%)
  dianwei: (self, world, ctx) => {
    const cost = Math.max(1, Math.round(self.maxHp * 0.04));
    if (self.hp > cost) self.hp -= cost;
    world.empower(self.level === 3 ? 0.1 : 0.05);
    world.fx.damageText(self.x, self.y - 10, `-${cost}`, "#e05050", 1);
  },

  // 甄宓(Merchant):无撞击特效 —— 利息上限光环走 AURAS
  zhenmi: () => {},

  // ---- 批量三(v2.5):凑齐 54 将 ----

  // 张角(Stormweaver):无撞击特效 —— 连锁闪电走 HERO_PERIODICS
  zhangjiao: () => {},
  // 邓艾(Miner):无撞击特效 —— 定期追踪矿镐走 HERO_PERIODICS
  dengai: () => {},

  // 曹仁(Warden):力场 —— 撞击时把周围敌人推离(无伤害),3★ 范围 60
  caoren: (self, world, ctx) => {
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

  // 董奉(Carver):撞击点种下治疗树,8 秒内每 2.5s 治疗最低血武将(3★ 双棵)
  dongfeng: (self, world, ctx) => {
    const heal = self.stats.dmg * 0.8;
    world.deployHealTree(ctx.impactX, ctx.impactY, heal, 8);
    if (self.level === 3) world.deployHealTree(self.x, self.y, heal, 8);
  },

  // 许攸(Usurer):对随机敌人造成 伤害×3×场上被诅咒数(3★ ×5)
  xuyou: (self, world, ctx) => {
    const t = nearestEnemies(world, ctx.impactX, ctx.impactY, 8);
    if (t.length === 0) return;
    const cursedCount = world.enemies.filter((e) => e.alive && e.curseT > 0).length;
    const target = t[Math.floor(Math.random() * t.length)];
    const mult = self.level === 3 ? 5 : 3;
    world.dealDamage(target, self.stats.dmg * mult * Math.max(1, cursedCount), ctx.dirX, ctx.dirY, 60);
    world.fx.damageText(target.x, target.y - 20, "债!", "#ffd94a", 2);
  },

  // 胡车儿(Saboteur):撞击放出 2 枚自爆体,冲向敌人 2×AoE 爆炸(3★ 3 枚)
  hucheer: (self, world) => {
    const n = self.level === 3 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      world.deployBomb(self.x, self.y, self.stats.dmg * 2, 6);
    }
  },

  // 夏侯渊(Hunter):追踪猎刃 4 枚,优先锁定自爆怪/虫兵(3★ 6 枚)
  xiahouyuan: (self, world, ctx) => {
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

  // 管辂(Illusionist):撞击点留下幻影,3 秒内附近敌人改追幻影(3★ 4 秒)
  guanlu: (self, world, ctx) => {
    world.placeDecoy(ctx.impactX, ctx.impactY, self.level === 3 ? 4 : 3);
  },
};

/**
 * 英雄周期动作(不依赖撞击,按各自冷却自动触发):
 * 木鹿大王(Host 每 2s 生成 Critter)/ 沮授(Cryomancer 周身冰缓)/
 * 徐庶(Psykino 定期引力聚怪)/ 糜夫人(Priest 定期治疗+神佑)。
 */
export interface PeriodicDef {
  interval: (level: 1 | 2 | 3) => number;
  fire: (self: Unit, world: CombatWorld, level: 1 | 2 | 3) => void;
}

export const HERO_PERIODICS: Partial<Record<CharacterId, PeriodicDef>> = {
  // 木鹿大王(Host):定期放出虫兵(原版每 2s 一只)
  mulu: {
    interval: (lv) => (lv >= 3 ? 2 : 2.5),
    fire: (self, world) => {
      world.deployCritter(self.x, self.y, self.stats.dmg * 0.5, 12);
    },
  },
  // 沮授(Cryomancer):周身冰缓——附近敌人持续减速
  jushou: {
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
  // 徐庶(Psykino):定期在敌群质心放引力场(无伤害,聚怪给撞击创造机会)
  xushu: {
    interval: (lv) => (lv >= 3 ? 3.5 : 5),
    fire: (self, world) => {
      const alive = world.enemies.filter((e) => e.alive);
      if (alive.length === 0) return;
      const cx = alive.reduce((s, e) => s + e.x, 0) / alive.length;
      const cy = alive.reduce((s, e) => s + e.y, 0) / alive.length;
      world.pullAt(cx, cy, 1.2);
    },
  },
  // 糜夫人(Priest):定期治疗最低血武将,3★ 附带神佑(免死满血一次)
  mifuren: {
    interval: () => 6,
    fire: (self, world, lv) => {
      world.healLowestUnit(self.maxHp * (lv >= 3 ? 0.2 : 0.15));
      if (lv >= 3) world.blessLowestUnit();
    },
  },
  // 左慈(Plague Doctor):定期在随机敌人脚下放毒圈
  zuoci: {
    interval: (lv) => (lv >= 3 ? 4 : 5),
    fire: (self, world) => {
      const pool = world.enemies.filter((e) => e.alive);
      if (pool.length === 0) return;
      const t = pool[Math.floor(Math.random() * pool.length)];
      world.dotArea(t.x, t.y, 30, self.stats.dmg, 4);
    },
  },
  // 荀彧(Artificer):定期造炮台(原版 Automaton)
  xunyu: {
    interval: (lv) => (lv >= 3 ? 4.5 : 6),
    fire: (self, world) => {
      world.deployTurret(self.x, self.y, self.stats.dmg * 0.8, 10);
    },
  },
  // 张角(Stormweaver):连锁闪电 —— 随机敌人起跳,逐跳 ×0.7 跳向最近未命中者
  zhangjiao: {
    interval: (lv) => (lv >= 3 ? 6 : 8),
    fire: (self, world, lv) => {
      const jumps = lv >= 3 ? 5 : 3;
      const pool = world.enemies.filter((e) => e.alive);
      if (pool.length === 0) return;
      let cur: Enemy | null = pool[Math.floor(Math.random() * pool.length)];
      const hit = new Set<Enemy>([cur]);
      let dmg = self.stats.dmg * 1.2;
      for (let k = 0; k < jumps && cur; k++) {
        world.dealDamage(cur, dmg, 0, 0, 40);
        world.fx.streak(cur.x, cur.y - 20, 0, 20, 14, C.yellow(0));
        dmg *= 0.7;
        let next: Enemy | null = null;
        let best = Number.POSITIVE_INFINITY;
        for (const o of world.enemies) {
          if (!o.alive || hit.has(o)) continue;
          const d = (o.x - cur.x) ** 2 + (o.y - cur.y) ** 2;
          if (d < best && d < 130 * 130) {
            best = d;
            next = o;
          }
        }
        cur = next;
        if (cur) hit.add(cur);
      }
      world.fx.burst(self.x, self.y, C.yellow(0), 6, 50);
    },
  },
  // 邓艾(Miner):定期对最近敌人发射追踪矿镐
  dengai: {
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
