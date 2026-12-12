import Phaser from "phaser";
import { CHARACTER_BY_ID } from "../../content/sanguo/characters";
import { ELITES, ENEMIES } from "../../content/sanguo/enemies";
import { C, hex } from "../../content/sanguo/palette";
import { PASSIVE_BY_ID, computeMods } from "../../content/sanguo/passives";
import { isBossLevel, roundTimeFor, statScale } from "../../content/sanguo/tables";
import {
  SpatialHash,
  ballImpact,
  circleOverlap,
  impactEnemy,
  knock,
  segmentCircleOverlap,
  stepKnock,
} from "../../core/collision";
import type { CombatWorld, PassiveCombatWorld } from "../../core/combat";
import type { RunState } from "../../core/economy";
import { PathHistory } from "../../core/formation";
import { dispatchPassiveHook } from "../../core/items";
import type { Mods } from "../../core/mods";
import {
  KNOCK_BASE,
  PHANTOM_BASE,
  canOverpower,
  knockForce,
  newPhantom,
  phantomCap,
  phantomMult,
  updatePhantom,
} from "../../core/ram";
import { Rng } from "../../core/rng";
import { BASE_DEF, defMitigation } from "../../core/stats";
import type { CharacterDef, EnemyDef } from "../../core/types";
import { VIEW } from "../../core/view";
import { ACH, type AchievementId } from "../../platform/achievements";
import { Construct } from "../Construct";
import { Enemy } from "../Enemy";
import { EnemyProjectile } from "../EnemyProjectile";
import { Projectile } from "../Projectile";
import { UNIT_RADIUS, Unit } from "../Unit";
import { sfx } from "../audio";
import { HERO_ON_KILL, HERO_PERIODICS, RAM_EFFECTS } from "../behaviors";
import { FxLayer } from "../fx";
import { UI } from "../ui";

const FOLLOW_SPACING = UI.spacing.follow;
const FOLLOW_CONVERGE = 30;
const MARGIN = 8;
const SPAWN_WARN = 1.1;
const REGEN_PERIOD = 10;
const BALL_ELASTIC = 0.8;
const IMPACT_BASE = 290;

const BOSS_KIND_BY_LEVEL: Record<number, string> = {
  6: "haste",
  12: "bomber",
  18: "spawner",
  24: "puller",
  25: "randomizer",
};

interface PendingSpawn {
  t: number;
  def: EnemyDef;
  x: number;
  y: number;
}

export interface MoveInput {
  ix: number;
  iy: number;
}

export interface CombatHost {
  onHudDirty(): void;
  onPanelDirty(): void;
  onShake(trauma: number): void;
  onSlowMo(amount: number, dur: number): void;
  onHitStop(dur: number): void;
  onBossFlash(): void;
  onPopup(text: string, color: string, y: number, scale: number): void;
  onMessage(text: string, color: string, y?: number): void;
  onUnlockAch(id: AchievementId): void;
  onRoundEnd(): void;
  onGameOver(): void;
}

/**
 * 战斗核心模拟器:
 * 持有全部实体、碰撞空间哈希、虚影状态机、波次刷怪与共享弹幕/构造体 Graphics 层。
 * 固定 60Hz step(dt) 推进逻辑,draw() 只做纯只读渲染(与刷新率/暂停彻底解耦)。
 */
export class CombatSim {
  readonly run: RunState;
  readonly rng = new Rng();
  readonly fx: FxLayer;
  mods: Mods;
  units: Unit[] = [];
  enemies: Enemy[] = [];
  roundTotal: number;
  roundT: number;
  eaten = 0;
  readonly phantom = newPhantom();

  private projectiles: Projectile[] = [];
  private enemyProjectiles: EnemyProjectile[] = [];
  private constructs: Construct[] = [];
  private pull: { x: number; y: number; t: number } | null = null;
  private blasts: { t: number; x: number; y: number; r: number; dmg: number }[] = [];
  private dots: { x: number; y: number; r: number; dps: number; t: number; tickT: number }[] = [];
  private decoy: { x: number; y: number; t: number } | null = null;
  private spawnQueue: PendingSpawn[] = [];

  private readonly hash = new SpatialHash<Enemy>();
  private readonly queryBuf: Enemy[] = [];
  private readonly aoeBuf: Enemy[] = [];
  private readonly path = new PathHistory();

  private readonly pullGfx: Phaser.GameObjects.Graphics;
  private readonly phantomGfx: Phaser.GameObjects.Graphics;
  private readonly orbGfx: Phaser.GameObjects.Graphics;
  private readonly constructGfx: Phaser.GameObjects.Graphics;
  private readonly projGfx: Phaser.GameObjects.Graphics;
  private readonly enemyProjGfx: Phaser.GameObjects.Graphics;

  private readonly world: CombatWorld;
  private readonly passiveWorld: PassiveCombatWorld;

  private betweenTimer = 2.2;
  private spawnT = 0;
  private wallCd = 0;
  private regenT = 0;
  private deaths = 0;
  private empowerMult = 1;
  private rotatedThisStep = false;
  private hardenT = 0;
  private lastStandApplied = false;
  private punishT = 5;
  private periodicT: Record<string, number> = {};
  private lastHeading = 0;
  private turnEmit = 0;
  private readonly strategistCount: number;
  private orbAngle = 0;
  private turretTimer = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    run: RunState,
    private readonly host: CombatHost,
  ) {
    this.run = run;
    this.mods = computeMods(run);
    this.roundTotal = roundTimeFor(run.level);
    this.roundT = this.roundTotal;
    this.strategistCount = run.party.filter((m) =>
      CHARACTER_BY_ID[m.id].classes.includes("strategist"),
    ).length;

    this.fx = new FxLayer(scene, 5);
    this.pullGfx = scene.add.graphics().setDepth(1);
    this.phantomGfx = scene.add.graphics().setDepth(2);
    this.orbGfx = scene.add.graphics().setDepth(3);
    this.constructGfx = scene.add.graphics().setDepth(3);
    this.projGfx = scene.add.graphics().setDepth(4);
    this.enemyProjGfx = scene.add.graphics().setDepth(4);

    const sim = this;
    this.world = {
      units: this.units,
      enemies: this.enemies,
      fx: this.fx,
      rng: this.rng,
      get mods() {
        return sim.mods;
      },
      spawnProjectile: (x, y, vx, vy, dmg, color, aoe, pierce, homing, spin) => {
        this.spawnPlayerProjectile(x, y, vx, vy, dmg, color, { aoe, pierce, homing, spin });
      },
      dealDamage: (target, dmg, dirX, dirY, force) =>
        this.damageEnemy(target as Enemy, dmg, dirX, dirY, force),
      delayedBlast: (x, y, r, dmg, delay) => {
        this.blasts.push({ t: delay, x, y, r, dmg });
      },
      dotArea: (x, y, r, dps, duration) => {
        this.dots.push({ x, y, r, dps, t: duration, tickT: 0.4 });
      },
      placeDecoy: (x, y, t) => {
        this.decoy = { x, y, t };
      },
      deployHealTree: (x, y, heal, lifetime) => {
        this.constructs.push(new Construct("healtree", x, y, heal, lifetime));
      },
      empower: (delta) => {
        this.empowerMult += delta;
      },
      pullAt: (x, y, t) => {
        this.pull = { x, y, t };
      },
      deployTurret: (x, y, dmg, lifetime) => {
        this.constructs.push(new Construct("turret", x, y, dmg, lifetime));
      },
      deployCritter: (x, y, dmg, lifetime) => {
        this.constructs.push(new Construct("critter", x, y, dmg, lifetime));
      },
      deployBomb: (x, y, dmg, lifetime) => {
        this.constructs.push(new Construct("bomb", x, y, dmg, lifetime));
      },
      healLowestUnit: (amount) => this.healLowest(amount),
      blessLowestUnit: () => this.blessLowestUnit(),
      addGold: (amount, x, y) => this.addGold(amount, x, y, 1),
    };

    this.passiveWorld = {
      units: this.units,
      enemies: this.enemies,
      fx: this.fx,
      rng: this.rng,
      get strategistCount() {
        return sim.strategistCount;
      },
      get lastStandApplied() {
        return sim.lastStandApplied;
      },
      set lastStandApplied(v: boolean) {
        sim.lastStandApplied = v;
      },
      queryEnemies: (x, y, r) => this.hash.query(x, y, r),
      dealDamage: (target, dmg, dirX, dirY, force, opts) =>
        this.damageEnemy(target as Enemy, dmg, dirX, dirY, force, opts),
      knockEnemy: (target, dirX, dirY, force) => knock(target as Enemy, dirX, dirY, force),
      spawnProjectile: (x, y, vx, vy, dmg, color, opts) => {
        this.spawnPlayerProjectile(x, y, vx, vy, dmg, color, opts);
      },
      addGold: (amount, x, y) => this.addGold(amount, x, y, 2),
      triggerHarden: (duration, x, y) => {
        this.hardenT = duration;
        this.fx.hitCircle(x, y, 14, C.white(-1));
      },
      shake: (trauma) => this.host.onShake(trauma),
      message: (text, color) => this.host.onMessage(text, color),
    };

    run.party.forEach((m, i) => {
      this.addUnit(CHARACTER_BY_ID[m.id], 320 - i * FOLLOW_SPACING, 180, m.level);
    });
    if (this.units[0]) this.units[0].isLeader = true;
    this.path.push({ x: 320 - FOLLOW_SPACING * 2, y: 180 });
    this.path.push({ x: 320 - FOLLOW_SPACING, y: 180 });
    this.path.push({ x: 320, y: 180 });

    if (isBossLevel(run.level)) {
      const t0 = this.betweenTimer + SPAWN_WARN;
      this.spawnQueue.push({ t: t0, def: ENEMIES.huangjinBoss, x: 320, y: 140 });
      this.fx.spawnMarker(320, 140, t0);
      this.host.onMessage("黄巾渠帅 出阵", hex(C.red(0)), 54);
      sfx("bossSpawn");
    }
  }

  get enemyCount(): number {
    return this.enemies.length;
  }

  get projectileCount(): number {
    return this.projectiles.length + this.enemyProjectiles.length;
  }

  /** 新增锦囊后立刻重算修饰层(world.mods 通过 getter 自动同步) */
  refreshMods(): void {
    this.mods = computeMods(this.run);
  }

  stepFx(dt: number): void {
    this.fx.step(dt);
  }

  step(dt: number, input: MoveInput, clearing: boolean): void {
    const leader = this.units[0];
    this.wallCd = Math.max(0, this.wallCd - dt);
    for (const u of this.units) {
      u.px = u.x;
      u.py = u.y;
    }
    if (leader) this.stepLeader(leader, dt, input);
    this.stepFollowers(dt);
    for (const u of this.units) {
      u.hitFlash = Math.max(0, u.hitFlash - dt);
      u.showHpT = Math.max(0, u.showHpT - dt);
      u.stepSquash(dt);
    }

    // 吐纳/悬壶:每 10s 按比例回血
    this.regenT += dt;
    if (this.regenT >= REGEN_PERIOD && this.mods.regenPct > 0) {
      this.regenT -= REGEN_PERIOD;
      for (const u of this.units) {
        if (u.alive && u.hp < u.maxHp) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * this.mods.regenPct);
        }
      }
    }

    // 道具计时:硬化(阵亡减伤窗口)与天罚(每 5s 全屏雷击)
    this.hardenT = Math.max(0, this.hardenT - dt);
    this.punishT -= dt;
    if (this.punishT <= 0) {
      this.punishT = 5;
      dispatchPassiveHook(this.run, PASSIVE_BY_ID, "onPeriodic5s", this.passiveWorld);
    }

    this.stepHeroPeriodics(dt);

    this.hash.clear();
    for (const e of this.enemies) {
      if (e.alive) this.hash.insert(e.x, e.y, e);
    }
    this.stepEnemies(dt);
    if (this.rotatedThisStep) {
      this.rotatedThisStep = false;
      this.rotateHead();
    }

    this.orbAngle += dt * 2.5 * this.mods.orbSpeedMult;
    this.stepOrbs();
    this.stepConstructs(dt);
    this.stepProjectiles(dt);
    this.stepEnemyProjectiles(dt);
    this.stepBlasts(dt);
    this.stepDotAreas(dt);
    this.stepDecoy(dt);
    this.stepPull(dt);
    this.stepSpawns(dt, clearing);
    this.fx.step(dt);
    if (this.units.length === 0) this.host.onGameOver();
  }

  /** 纯只读渲染(不推进任何时间/物理状态) */
  draw(showPhantom: boolean): void {
    this.drawPhantom(showPhantom);
    this.drawOrbs();

    this.constructGfx.clear();
    for (const c of this.constructs) c.draw(this.constructGfx);

    for (const u of this.units) u.draw();
    for (const e of this.enemies) {
      if (e.alive) e.draw();
    }

    this.projGfx.clear();
    for (const p of this.projectiles) p.draw(this.projGfx);

    this.enemyProjGfx.clear();
    for (const p of this.enemyProjectiles) p.draw(this.enemyProjGfx);

    this.drawPull();
    this.fx.draw();
  }

  private spawnPlayerProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    dmg: number,
    color: number,
    opts?: {
      aoe?: number;
      pierce?: number;
      homing?: boolean;
      spin?: number;
      ttl?: number;
      rawDmg?: boolean;
      playSfx?: boolean;
    },
  ): void {
    if (opts?.playSfx !== false) sfx("shoot");
    this.projectiles.push(
      new Projectile({
        x,
        y,
        vx,
        vy,
        dmg: opts?.rawDmg ? dmg : dmg * this.mods.projDmgMult,
        color,
        aoe: opts?.aoe,
        pierce: opts?.pierce,
        homing: opts?.homing,
        spin: opts?.spin,
        ttl: opts?.ttl,
      }),
    );
  }

  private addGold(amount: number, x: number, y: number, scale: number): void {
    this.run.gold += amount;
    this.fx.damageText(x, y, `+${amount}金`, hex(C.yellow(0)), scale);
    this.host.onHudDirty();
  }

  private stepLeader(leader: Unit, dt: number, input: MoveInput): void {
    let { ix, iy } = input;
    const il = Math.hypot(ix, iy);
    if (il > 1) {
      ix /= il;
      iy /= il;
    }
    const sp = leader.stats.moveSpeed;
    const vx = ix * sp + leader.kx;
    const vy = iy * sp + leader.ky;
    const speed = Math.hypot(vx, vy);
    leader.x += vx * dt;
    leader.y += vy * dt;
    stepKnock(leader, dt);

    if (this.clampUnit(leader) && this.wallCd <= 0) {
      this.wallCd = 0.5;
      leader.hitFlash = 0.3;
      leader.squash(0.84, 1.19);
      this.host.onShake(0.25);
      if (this.phantom.r > PHANTOM_BASE + 0.5) {
        this.phantom.r = PHANTOM_BASE;
        this.damageUnit(leader, leader.stats.dmg, 0, 0);
        this.rotatedThisStep = true;
        sfx("hit");
      }
    }
    this.path.push({ x: leader.x, y: leader.y });

    if (this.mods.turnShootRate > 0 && speed > 20) {
      const ang = Math.atan2(vy, vx);
      let d = ang - this.lastHeading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.lastHeading = ang;
      if (Math.abs(d) > 0.06) {
        this.turnEmit += dt * this.mods.turnShootRate;
        while (this.turnEmit >= 1) {
          this.turnEmit -= 1;
          const a = this.rng.float(0, Math.PI * 2);
          this.spawnPlayerProjectile(
            leader.x,
            leader.y,
            Math.cos(a) * 170,
            Math.sin(a) * 170,
            leader.stats.dmg,
            leader.def.color,
          );
        }
      }
    } else {
      this.turnEmit = 0;
    }

    const rBefore = this.phantom.r;
    updatePhantom(
      this.phantom,
      dt,
      { moving: il > 0 && speed > 20, speed },
      leader.stats.attackSpeed * this.mods.chargeAuraMult,
      leader.stats.range,
    );
    if (rBefore < phantomCap(leader.stats.range) && this.phantom.r >= phantomCap(leader.stats.range)) {
      this.fx.chargeFull(leader.x, leader.y);
    }
  }

  private stepFollowers(dt: number): void {
    const f = Math.min(1, dt * FOLLOW_CONVERGE);
    for (let i = 1; i < this.units.length; i++) {
      const u = this.units[i];
      const target = this.path.sample(i * FOLLOW_SPACING);
      u.x += (target.x - u.x) * f + u.kx * dt;
      u.y += (target.y - u.y) * f + u.ky * dt;
      stepKnock(u, dt);
    }
  }

  private stepEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      // 动画与 Boss 呼吸碰撞半径严格跟固定步长推进(不受显示器刷新率/暂停影响)
      e.animT += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.showHpT = Math.max(0, e.showHpT - dt);
      e.orbCd = Math.max(0, e.orbCd - dt);
      e.stunT = Math.max(0, e.stunT - dt);
      e.silenceT = Math.max(0, e.silenceT - dt);
      e.slowT = Math.max(0, e.slowT - dt);
      e.curseT = Math.max(0, e.curseT - dt);
      if (e.stunT > 0) {
        e.x += e.kx * dt;
        e.y += e.ky * dt;
        stepKnock(e, dt);
        continue;
      }

      if (e.bossKind === "randomizer") {
        const flicker = this.rng.pick(["green", "purple", "yellow", "blue"] as const);
        e.colorOverride = C[flicker](0);
        e.abilityT = Math.max(0, e.abilityT - dt);
        if (e.abilityT <= 0) {
          e.abilityT = 6;
          this.randomizerAttack(e);
        }
      }

      let target: Unit | null = null;
      let best = Number.POSITIVE_INFINITY;
      const solo = this.units.length <= 1;
      for (const u of this.units) {
        if (!solo && u.isLeader) continue;
        const d = (u.x - e.x) ** 2 + (u.y - e.y) ** 2;
        if (d < best) {
          best = d;
          target = u;
        }
      }

      if (target) {
        const dx = target.x - e.x;
        const dy = target.y - e.y;
        const l = Math.hypot(dx, dy) || 1;
        let ax = dx / l;
        let ay = dy / l;
        if (this.decoy) {
          const ddx = this.decoy.x - e.x;
          const ddy = this.decoy.y - e.y;
          const dl = Math.hypot(ddx, ddy) || 1;
          if (dl < 90) {
            ax = ddx / dl;
            ay = ddy / dl;
          }
        }
        e.lookX = ax;
        e.lookY = ay;
        if (l > (e.radius + target.radius) * 0.8) {
          const wob = Math.sin(e.animT * 3) * 0.3;
          const mx = ax + -ay * wob;
          const my = ay + ax * wob;
          const mv = e.slowT > 0 ? e.mvspd * 0.5 : e.mvspd;
          e.x += (mx * mv + e.kx) * dt;
          e.y += (my * mv + e.ky) * dt;
        } else {
          e.x += e.kx * dt;
          e.y += e.ky * dt;
        }

        const contact = l <= e.radius + target.radius;
        for (const u of this.units) {
          if (!circleOverlap(e.x, e.y, e.radius, u.x, u.y, u.radius)) continue;
          const ux = u.x - e.x;
          const uy = u.y - e.y;
          const ul = Math.hypot(ux, uy) || 1;
          const approach = Math.max(0, -(((u.x - u.px) * ux + (u.y - u.py) * uy) / ul) / dt);
          if (u.isLeader) {
            this.resolveHeadRam(u, e, -ux / ul, -uy / ul, approach);
          } else {
            this.damageUnit(u, e.dmg * (e.chargeT > 0 ? 2 : 1), 0, 0);
            impactEnemy(e, u, IMPACT_BASE + approach);
            e.hitFlash = 0.12;
            this.fx.burst(e.x, e.y, e.def.color, 4, 40);
            sfx("bounce");
          }
        }

        if (contact) {
          this.stepEnemyAbilities(e, target, dx / l, dy / l, l, dt);
        }
      }

      stepKnock(e, dt);

      const neighbors = this.hash.query(e.x, e.y, e.radius + 16, this.queryBuf);
      for (let i = 0; i < neighbors.length; i++) {
        const o = neighbors[i];
        if (o === e || !o.alive) continue;
        if (circleOverlap(e.x, e.y, e.radius, o.x, o.y, o.radius)) {
          const relSpd = Math.hypot(e.kx - o.kx, e.ky - o.ky);
          ballImpact(e, o, 0, BALL_ELASTIC);
          if (relSpd > 130) {
            const bowlDmg = Math.max(2, Math.round(relSpd / 20));
            this.damageEnemy(o, bowlDmg, 0, 0, 0, { silent: true });
          }
        }
      }

      e.wallSlamT = Math.max(0, e.wallSlamT - dt);
      const cx = Phaser.Math.Clamp(e.x, MARGIN + e.radius, VIEW.W - MARGIN - e.radius);
      const cy = Phaser.Math.Clamp(e.y, MARGIN + e.radius, VIEW.H - MARGIN - e.radius);
      const hitWall = cx !== e.x || cy !== e.y;
      const pushSpd = Math.hypot(e.kx, e.ky);
      if (hitWall && e.wallSlamT > 0) {
        e.wallSlamT = 0;
        this.damageEnemy(e, e.wallSlamDmg * 3, 0, 0, 0);
        this.fx.hitCircle(cx, cy, 10, C.orange(0));
      }
      if (hitWall && pushSpd > 100) {
        dispatchPassiveHook(
          this.run,
          PASSIVE_BY_ID,
          "onEnemyWallSlam",
          this.passiveWorld,
          e,
          cx,
          cy,
          pushSpd,
        );
      }
      e.x = cx;
      e.y = cy;
    }

    // 原地移除已死亡敌人(保持 world.enemies 引用不变)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        e.destroy();
        this.enemies.splice(i, 1);
      }
    }
  }

  private stepEnemyAbilities(
    e: Enemy,
    target: Unit,
    dirX: number,
    dirY: number,
    dist: number,
    dt: number,
  ): void {
    e.abilityT = Math.max(0, e.abilityT - dt);
    e.chargeCd = Math.max(0, e.chargeCd - dt);
    e.speedBuffT = Math.max(0, e.speedBuffT - dt);
    e.windupT = Math.max(0, e.windupT - dt);

    if (e.variant === "charger") {
      if (e.windupT > 0) {
        if (e.windupT - dt <= 0) {
          e.chargeDx = dirX;
          e.chargeDy = dirY;
          e.chargeT = 0.55;
          e.chargeCd = 4.5;
        }
      } else if (e.chargeT > 0) {
        e.chargeT -= dt;
        e.x += e.chargeDx * 230 * dt;
        e.y += e.chargeDy * 230 * dt;
      } else if (e.silenceT <= 0 && e.chargeCd <= 0 && dist < 110) {
        e.windupT = 0.5;
      }
    }

    if (e.variant === "shooter" && e.silenceT <= 0 && e.abilityT <= 0) {
      e.abilityT = 4;
      for (let k = 0; k < 3; k++) {
        const spread = (k - 1) * 0.18;
        const ca = Math.cos(spread);
        const sa = Math.sin(spread);
        this.spawnEnemyProjectile(
          e.x,
          e.y,
          (e.lookX * ca - e.lookY * sa) * 150,
          (e.lookX * sa + e.lookY * ca) * 150,
          e.dmg,
          e,
        );
      }
    }

    if (e.bossKind && e.silenceT <= 0 && e.abilityT <= 0) {
      this.fireBossAbility(e, target);
    }
  }

  private fireBossAbility(e: Enemy, target: Unit): void {
    switch (e.bossKind) {
      case "haste":
        e.abilityT = 8;
        for (const o of this.enemies) {
          if (o.alive && circleOverlap(e.x, e.y, 130, o.x, o.y, o.radius)) {
            o.speedBuffT = 3;
            this.fx.burst(o.x, o.y, C.green(0), 3, 40);
          }
        }
        this.fx.hitCircle(e.x, e.y, 130, C.green(0));
        break;
      case "bomber":
        e.abilityT = 5;
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          this.spawnEnemyProjectile(e.x, e.y, Math.cos(a) * 120, Math.sin(a) * 120, e.dmg);
        }
        this.fx.hitCircle(e.x, e.y, 30, C.orange(0));
        break;
      case "spawner":
        e.abilityT = 4.5;
        for (let k = 0; k < 2; k++) {
          this.spawnCritter(e.x + this.rng.float(-24, 24), e.y + this.rng.float(-24, 24));
        }
        this.fx.burst(e.x, e.y, C.purple(0), 8, 60);
        break;
      case "puller":
        e.abilityT = 7;
        this.pull = { x: target.x, y: target.y, t: 1.5 };
        break;
    }
  }

  private stepOrbs(): void {
    const count = Math.floor(this.mods.orbCount);
    const leader = this.units[0];
    if (count <= 0 || !leader) return;
    const radius = 14 * this.mods.orbRangeMult;
    const dmg = leader.stats.dmg * 0.5 * this.mods.orbDmgMult;
    for (let i = 0; i < count; i++) {
      const a = this.orbAngle + (i / count) * Math.PI * 2;
      const ox = leader.x + Math.cos(a) * radius;
      const oy = leader.y + Math.sin(a) * radius;
      const hits = this.hash.query(ox, oy, 21, this.queryBuf);
      for (let j = 0; j < hits.length; j++) {
        const e = hits[j];
        if (!e.alive || e.orbCd > 0) continue;
        if (circleOverlap(ox, oy, 3, e.x, e.y, e.radius)) {
          e.orbCd = 0.5;
          this.damageEnemy(e, dmg, Math.cos(a), Math.sin(a), 60);
        }
      }
    }
  }

  private stepConstructs(dt: number): void {
    const leader = this.units[0];
    if (leader && this.mods.turretInterval > 0) {
      this.turretTimer -= dt;
      if (this.turretTimer <= 0) {
        this.turretTimer = this.mods.turretInterval;
        this.constructs.push(new Construct("turret", leader.x, leader.y, leader.stats.dmg * 0.8, 10));
        this.fx.hitCircle(leader.x, leader.y, 12, C.blue(0));
        sfx("buy");
      }
    }
    for (let i = this.constructs.length - 1; i >= 0; i--) {
      const c = this.constructs[i];
      const res = c.step(this.world, dt, this.mods.rearm, this.mods.constructInstability);
      if (res) {
        if (res === "hit") sfx("hitCrit");
        this.constructs.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.opts.homing) this.steerHoming(p, dt);
      p.step(dt);
      if (!p.dead) {
        const mx = (p.px + p.x) * 0.5;
        const my = (p.py + p.y) * 0.5;
        const half = Math.hypot(p.x - p.px, p.y - p.py) * 0.5;
        const candidates = this.hash.query(mx, my, half + p.radius + 22, this.queryBuf);
        for (let j = 0; j < candidates.length; j++) {
          const e = candidates[j];
          if (!e.alive) continue;
          if (segmentCircleOverlap(p.px, p.py, p.x, p.y, e.x, e.y, p.radius + e.radius)) {
            if (p.aoe) {
              const aoeHits = this.hash.query(p.x, p.y, p.aoe, this.aoeBuf);
              for (let k = 0; k < aoeHits.length; k++) {
                const o = aoeHits[k];
                if (o.alive && circleOverlap(p.x, p.y, p.aoe, o.x, o.y, o.radius)) {
                  this.damageEnemy(o, p.dmg, p.vx, p.vy, 90);
                }
              }
              this.fx.hitCircle(p.x, p.y, p.aoe, C.orange(0));
              this.fx.burst(p.x, p.y, C.orange(0), 10, 80);
              p.dead = true;
              break;
            }
            if (p.alreadyHit(e)) continue;
            p.markHit(e);
            this.damageEnemy(e, p.dmg, p.vx, p.vy, 60);
            if (p.pierceLeft > 0) {
              p.pierceLeft--;
              continue;
            }
            p.dead = true;
            break;
          }
        }
      }
      if (!p.dead && (p.x < MARGIN || p.x > VIEW.W - MARGIN || p.y < MARGIN || p.y > VIEW.H - MARGIN)) {
        p.dead = true;
      }
      if (p.dead) this.projectiles.splice(i, 1);
    }
  }

  private steerHoming(p: Projectile, dt: number): void {
    let target: Enemy | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (d < best) {
        best = d;
        target = e;
      }
    }
    if (!target) return;
    const spd = Math.hypot(p.vx, p.vy) || 1;
    const f = Math.min(1, dt * 9);
    const nx = p.vx / spd + ((target.x - p.x) / Math.sqrt(best) - p.vx / spd) * f;
    const ny = p.vy / spd + ((target.y - p.y) / Math.sqrt(best) - p.vy / spd) * f;
    const nl = Math.hypot(nx, ny) || 1;
    p.vx = (nx / nl) * spd;
    p.vy = (ny / nl) * spd;
  }

  private stepBlasts(dt: number): void {
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.t -= dt;
      if (b.t > 0) continue;
      this.blasts.splice(i, 1);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - b.x, e.y - b.y) || 1;
        if (d < b.r + e.radius) {
          this.damageEnemy(e, b.dmg, (e.x - b.x) / d, (e.y - b.y) / d, 100);
        }
      }
      this.fx.hitCircle(b.x, b.y, b.r, C.orange(0));
      this.fx.burst(b.x, b.y, C.orange(0), 12, 90);
      this.host.onShake(0.34);
    }
  }

  private stepDotAreas(dt: number): void {
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i];
      d.t -= dt;
      d.tickT -= dt;
      if (d.tickT <= 0) {
        d.tickT = 0.4;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (circleOverlap(d.x, d.y, d.r, e.x, e.y, e.radius)) {
            this.damageEnemy(e, d.dps * 0.4, 0, 0, 0, { silent: true });
          }
        }
        this.fx.hitCircle(d.x, d.y, d.r, C.purple(0));
      }
      if (d.t <= 0) this.dots.splice(i, 1);
    }
  }

  private stepDecoy(dt: number): void {
    if (!this.decoy) return;
    this.decoy.t -= dt;
    if (this.decoy.t <= 0) {
      this.decoy = null;
      return;
    }
    this.fx.hitCircle(this.decoy.x, this.decoy.y, 10, C.fg(0));
  }

  private stepEnemyProjectiles(dt: number): void {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      p.step(dt);
      if (!p.dead) {
        for (const u of this.units) {
          if (!u.alive) continue;
          if (segmentCircleOverlap(p.px, p.py, p.x, p.y, u.x, u.y, p.radius + u.radius)) {
            const dx = u.x - p.x;
            const dy = u.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            this.damageUnit(u, p.dmg, dx / d, dy / d);
            p.dead = true;
            break;
          }
        }
      }
      if (!p.dead && p.source) {
        const mx = (p.px + p.x) * 0.5;
        const my = (p.py + p.y) * 0.5;
        const half = Math.hypot(p.x - p.px, p.y - p.py) * 0.5;
        const hits = this.hash.query(mx, my, half + p.radius + 22, this.queryBuf);
        for (let j = 0; j < hits.length; j++) {
          const o = hits[j];
          if (!o.alive || o === p.source) continue;
          if (segmentCircleOverlap(p.px, p.py, p.x, p.y, o.x, o.y, p.radius + o.radius)) {
            const dx = o.x - p.x;
            const dy = o.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            this.damageEnemy(o, p.dmg / 2, dx / d, dy / d, 0, { silent: true });
            p.dead = true;
            break;
          }
        }
      }
      if (!p.dead && (p.x < MARGIN || p.x > VIEW.W - MARGIN || p.y < MARGIN || p.y > VIEW.H - MARGIN)) {
        p.dead = true;
      }
      if (p.dead) this.enemyProjectiles.splice(i, 1);
    }
  }

  private stepPull(dt: number): void {
    if (!this.pull) return;
    this.pull.t -= dt;
    if (this.pull.t <= 0) {
      this.pull = null;
      return;
    }
    for (const u of this.units) {
      const dx = this.pull.x - u.x;
      const dy = this.pull.y - u.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 150) {
        u.x += (dx / d) * 85 * dt;
        u.y += (dy / d) * 85 * dt;
      }
    }
  }

  private spawnEnemyProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    dmg: number,
    source?: Enemy,
  ): void {
    sfx("shoot");
    this.enemyProjectiles.push(new EnemyProjectile(x, y, vx, vy, dmg, C.yellow2(0), source));
  }

  private randomizerAttack(boss: Enemy): void {
    const roll = this.rng.pick(["explode", "swarm", "force", "haste"] as const);
    if (roll === "explode") {
      const minions = this.enemies.filter((e) => e.alive && e !== boss);
      const victim = minions.length > 0 ? this.rng.pick(minions) : null;
      if (victim) {
        this.fx.slash(boss.x, boss.y, victim.x, victim.y, C.blue(0));
        this.fx.hitCircle(victim.x, victim.y, 30, C.blue(0));
        this.damageEnemy(victim, 10000, 0, 0, 0);
      }
    } else if (roll === "swarm") {
      for (let k = 0; k < 3; k++) {
        this.spawnCritter(boss.x + this.rng.float(-24, 24), boss.y + this.rng.float(-24, 24));
      }
      this.fx.burst(boss.x, boss.y, C.purple(0), 8, 60);
    } else if (roll === "force") {
      this.pull = { x: boss.x, y: boss.y, t: 1.5 };
    } else {
      boss.speedBuffT = 3;
      for (const o of this.enemies) {
        if (o.alive && circleOverlap(boss.x, boss.y, 130, o.x, o.y, o.radius)) {
          o.speedBuffT = 3;
          this.fx.burst(o.x, o.y, C.green(0), 3, 40);
        }
      }
    }
  }

  private spawnCritter(x: number, y: number): void {
    this.enemies.push(new Enemy(this.scene, ENEMIES.critter, x, y));
    this.fx.burst(x, y, C.white(-1), 4, 40);
  }

  private stepSpawns(dt: number, clearing: boolean): void {
    for (const s of this.spawnQueue) s.t -= dt;
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].t <= 0) {
      const s = this.spawnQueue.shift() as PendingSpawn;
      const scale = statScale(this.run.level, this.run.ngPlus, s.def.id === "huangjinBoss");
      const enemy = new Enemy(
        this.scene,
        s.def,
        s.x,
        s.y,
        scale.hp * (1 - Math.min(0.9, this.mods.enemyHpCut)),
      );
      enemy.dmg = s.def.dmg * scale.dmg;
      enemy.mvspd = s.def.moveSpeed * scale.mvspd * (1 - Math.min(0.9, this.mods.enemySlow));
      if ("variant" in s.def && typeof s.def.variant === "string") enemy.variant = s.def.variant;
      if (enemy.variant === "tank") enemy.knockResist = 0.6;
      if (s.def.id === "huangjinBoss") {
        enemy.knockResist = 0.8;
        enemy.bossKind = BOSS_KIND_BY_LEVEL[this.run.level] ?? "haste";
      }
      this.enemies.push(enemy);
      this.fx.burst(s.x, s.y, s.def.color, 6, 50);
    }
    if (clearing) return;
    if (this.betweenTimer > 0) {
      this.betweenTimer -= dt;
      return;
    }
    this.roundT -= dt;
    this.host.onHudDirty();
    if (this.roundT <= 0) {
      this.endRound();
      return;
    }
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    let aliveCount = 0;
    for (const e of this.enemies) {
      if (e.alive) aliveCount++;
    }
    if (aliveCount >= 70) {
      this.spawnT = 0.5;
      return;
    }
    this.spawnT = this.spawnInterval();
    this.spawnOne();
  }

  private spawnInterval(): number {
    const p = 1 - this.roundT / this.roundTotal;
    const t = 1.4 - 0.95 * p;
    return isBossLevel(this.run.level) ? t * 2 : t;
  }

  private spawnOne(): void {
    const p = 1 - this.roundT / this.roundTotal;
    const unlocked = ELITES.filter((d) => d.unlockLevel <= this.run.level);
    const eliteChance = p < 0.5 ? 0 : Math.min(0.04 + this.run.level * 0.012, 0.2);
    let def: EnemyDef = ENEMIES.huangjin;
    if (unlocked.length > 0 && this.rng.bool(eliteChance)) def = this.rng.pick(unlocked);
    const pos = this.findSpawnPos(this.units[0]);
    this.spawnQueue.push({ t: SPAWN_WARN, def, x: pos.x, y: pos.y });
    this.fx.spawnMarker(pos.x, pos.y, SPAWN_WARN);
  }

  private endRound(): void {
    this.spawnQueue = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.dead = true;
      this.fx.burst(e.x, e.y, e.def.color, 5, 40);
    }
    this.host.onRoundEnd();
  }

  private findSpawnPos(leader: Unit | undefined): { x: number; y: number } {
    for (let tries = 0; tries < 12; tries++) {
      const x = this.rng.float(MARGIN + 20, VIEW.W - MARGIN - 20);
      const y = this.rng.float(MARGIN + 20, VIEW.H - MARGIN - 20);
      if (!leader || Math.hypot(x - leader.x, y - leader.y) > 70) return { x, y };
    }
    return {
      x: this.rng.float(MARGIN + 20, VIEW.W - MARGIN - 20),
      y: this.rng.float(MARGIN + 20, VIEW.H - MARGIN - 20),
    };
  }

  private damageEnemy(
    e: Enemy,
    dmg: number,
    dirX: number,
    dirY: number,
    force: number,
    opts?: { assassin?: boolean; silent?: boolean; forceCrit?: boolean },
  ): void {
    if (!e.alive) return;
    let amount = dmg * this.empowerMult * (1 + this.mods.enemyVuln);
    let crit = false;
    if (this.mods.critChance > 0 && this.rng.bool(this.mods.critChance)) {
      crit = true;
      amount *= opts?.assassin ? this.mods.assassinCritMult : this.mods.critMult;
    } else if (opts?.assassin) {
      amount *= 0.5;
    }
    if (opts?.forceCrit) crit = true;
    amount = Math.max(1, Math.round(amount));
    amount = Math.max(1, Math.round(amount * defMitigation(e.defense)));
    e.hp -= amount;
    e.hitFlash = 0.1;
    e.showHpT = 2;
    knock(e, dirX, dirY, knockForce(force, e.radius, this.mods.knockDealtMult, e.knockResist));
    this.fx.damageText(
      e.x,
      e.y - e.def.radius - 4,
      crit ? `${amount}!` : String(amount),
      crit ? hex(C.yellow(0)) : undefined,
      crit ? 2 : 1,
    );
    this.fx.burst(e.x, e.y, e.def.color, crit ? 9 : 5, crit ? 70 : 50);
    this.fx.spark(e.x, e.y, dirX, dirY, crit ? C.yellow(0) : e.def.color);
    if (crit) {
      sfx("hitCrit");
      this.host.onShake(0.5);
      this.fx.critBurst(e.x, e.y, C.yellow(0));
    } else if (!opts?.silent) {
      sfx("hit");
    }

    if (
      e.hp > 0 &&
      this.mods.cullingPct > 0 &&
      e.def.id === "huangjinElite" &&
      e.hp <= e.maxHp * this.mods.cullingPct
    ) {
      e.hp = 0;
      this.fx.damageText(e.x, e.y - e.def.radius - 12, "斩!", hex(C.red(0)), 2);
    }

    if (e.hp <= 0) {
      this.handleEnemyDeath(e, opts?.silent);
    }
  }

  private handleEnemyDeath(e: Enemy, silent?: boolean): void {
    e.dead = true;
    this.eaten += 1;
    this.run.gold += 1;
    if (this.mods.goldDropChance > 0 && this.rng.bool(this.mods.goldDropChance)) {
      this.run.gold += 1;
      this.fx.damageText(e.x, e.y - e.def.radius - 12, "金", hex(C.yellow(0)), 1);
    }
    this.host.onHudDirty();

    // 诅咒死亡(张梁=爆弹 / 贾诩=虚空爆 / 蹋顿=放虫兵)
    if (e.curseT > 0 && e.curseDmg > 0) {
      if (e.curseKind === "void") {
        for (const o of this.enemies) {
          if (o.alive && circleOverlap(e.x, e.y, 40, o.x, o.y, o.radius)) {
            this.damageEnemy(o, e.curseDmg * 1.5, 0, 0, 60);
          }
        }
        this.fx.hitCircle(e.x, e.y, 40, C.purple(0));
        this.fx.burst(e.x, e.y, C.purple(0), 14, 90);
      } else if (e.curseKind === "critter") {
        for (let k = 0; k < 2; k++) {
          this.constructs.push(new Construct("critter", e.x, e.y, e.curseDmg * 0.5, 12));
        }
      } else {
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2;
          this.spawnPlayerProjectile(
            e.x,
            e.y,
            Math.cos(a) * 160,
            Math.sin(a) * 160,
            e.curseDmg * 0.6,
            C.purple(0),
          );
        }
      }
    }

    // 英雄击杀钩子(潘凤召虫兵、张绣掉金等,从 ROSTER 单点派生)
    for (const u of this.units) {
      if (!u.alive) continue;
      HERO_ON_KILL[u.def.id]?.(u, this.world, e);
    }

    const boss = e.def.id === "huangjinBoss";
    const elite = e.def.id === "huangjinElite";
    if (!silent) sfx(boss ? "bossDie" : "death");
    this.host.onHitStop(boss ? 0.12 : elite ? 0.09 : 0.045);
    if (boss || elite) this.host.onSlowMo(0.4, 0.6);
    this.fx.deathRing(e.x, e.y, C.fg(0));
    this.fx.burst(e.x, e.y, e.def.color, boss ? 40 : elite ? 30 : 18, boss ? 130 : elite ? 110 : 85);
    this.host.onShake(boss ? 0.85 : elite ? 0.5 : 0.25);
    if (boss) {
      this.host.onBossFlash();
      this.host.onPopup("渠帅授首", hex(C.red(0)), 155, 3);
      this.host.onSlowMo(0.35, 0.9);
      this.host.onUnlockAch(ACH.SLAY_BOSS);
    }

    if (e.variant === "bomber") {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        this.spawnEnemyProjectile(e.x, e.y, Math.cos(a) * 130, Math.sin(a) * 130, e.dmg);
      }
    }
    if (e.variant === "spawner") {
      for (let k = 0; k < 3; k++) {
        this.spawnCritter(e.x + this.rng.float(-14, 14), e.y + this.rng.float(-14, 14));
      }
    }
    if (this.mods.killHeal > 0) this.healLowest(this.mods.killHeal);
    dispatchPassiveHook(this.run, PASSIVE_BY_ID, "onEnemyKill", this.passiveWorld, e);
  }

  private onRamHitProcs(e: Enemy): void {
    if (this.mods.stunChance > 0 && this.rng.bool(this.mods.stunChance)) {
      e.stunT = 2;
      this.fx.hitCircle(e.x, e.y, 12, C.yellow(0));
    }
    const head = this.units[0];
    if (head && this.mods.kineticChance > 0 && this.rng.bool(this.mods.kineticChance)) {
      const d = Math.hypot(e.x - head.x, e.y - head.y) || 1;
      const dx = (e.x - head.x) / d;
      const dy = (e.y - head.y) / d;
      knock(e, dx, dy, knockForce(400, e.radius, this.mods.knockDealtMult, e.knockResist));
      this.fx.streak(e.x, e.y, dx, dy, 16, C.orange(0));
    }
  }

  private stepHeroPeriodics(dt: number): void {
    for (const m of this.run.party) {
      const def = HERO_PERIODICS[m.id as keyof typeof HERO_PERIODICS];
      if (!def) continue;
      const owner = this.units.find((u) => u.def.id === m.id);
      if (!owner || !owner.alive) continue;
      const key = m.id;
      this.periodicT[key] = (this.periodicT[key] ?? def.interval(m.level as 1 | 2 | 3)) - dt;
      if (this.periodicT[key] <= 0) {
        this.periodicT[key] = def.interval(m.level as 1 | 2 | 3);
        def.fire(owner, this.world, m.level as 1 | 2 | 3);
      }
    }
  }

  private blessLowestUnit(): void {
    let target: Unit | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const u of this.units) {
      if (!u.alive) continue;
      const r = u.hp / u.maxHp;
      if (r < best) {
        best = r;
        target = u;
      }
    }
    if (target) {
      target.blessing = true;
      this.fx.hitCircle(target.x, target.y, 10, C.yellow(0));
    }
  }

  private damageUnit(u: Unit, dmg: number, dirX: number, dirY: number): void {
    if (!u.alive) return;
    const def = (u.stats.def ?? BASE_DEF) * (this.hardenT > 0 ? 2.5 : 1);
    const amount = Math.max(1, Math.round(dmg * defMitigation(def) * this.mods.incomingDmgMult));
    if (u.blessing && amount >= u.hp) {
      u.blessing = false;
      u.hp = u.maxHp;
      u.hitFlash = 0.12;
      u.squash(1.22, 0.82);
      this.fx.damageText(u.x, u.y - 12, "神佑!", hex(C.yellow(0)), 2);
      sfx("heal");
      return;
    }
    u.hp -= amount;
    u.hitFlash = 0.12;
    u.squash(0.82, 1.22);
    u.showHpT = 2;
    if (this.mods.healOnHurtPct > 0 && u.hp > 0) {
      const heal = Math.round(amount * this.mods.healOnHurtPct);
      if (heal > 0) u.hp = Math.min(u.maxHp, u.hp + heal);
    }
    knock(u, dirX, dirY, 40 * (1 - this.mods.knockResist));
    this.fx.damageText(u.x, u.y - 10, String(amount), hex(C.red(0)));
    if (this.mods.shareDmgPct > 0) {
      for (const e of this.enemies) {
        if (e.alive) this.damageEnemy(e, amount * this.mods.shareDmgPct, 0, 0, 0, { silent: true });
      }
    }
    dispatchPassiveHook(this.run, PASSIVE_BY_ID, "onUnitHurt", this.passiveWorld, u);
    sfx("hit");
    this.host.onShake(0.34);
    if (u.hp <= 0) {
      sfx("death");
      this.host.onSlowMo(0.3, 0.9);
      this.fx.burst(u.x, u.y, u.def.color, 16, 90);
      u.destroy();
      const idx = this.units.indexOf(u);
      if (idx >= 0) this.units.splice(idx, 1);
      this.deaths += 1;
      this.empowerMult = 1 + this.deaths * this.mods.deathEmpower;
      dispatchPassiveHook(this.run, PASSIVE_BY_ID, "onUnitDeath", this.passiveWorld, u);
      this.host.onPanelDirty();
      if (idx === 0 && this.units[0]) {
        this.units[0].isLeader = true;
        this.host.onMessage(`${this.units[0].def.name} 接管蛇首`, hex(C.fgAlt(0)));
      } else {
        this.host.onMessage(`${u.def.name} 阵亡`, hex(C.red(0)));
      }
    }
  }

  private rotateHead(): void {
    if (this.units.length < 2) return;
    const head = this.units.shift() as Unit;
    head.isLeader = false;
    this.units.push(head);
    this.units[0].isLeader = true;
    this.host.onPanelDirty();
    sfx("ui");
  }

  private resolveHeadRam(head: Unit, e: Enemy, hitX: number, hitY: number, approach: number): void {
    const impactR = this.phantom.r;
    const wasBig = impactR > PHANTOM_BASE + 0.5;
    const overpowered = canOverpower(impactR, e.radius);
    if (overpowered) {
      this.phantom.r = PHANTOM_BASE;
      this.rotatedThisStep = true;
    }
    const assassin = this.mods.assassinCritMult > 0 && head.def.classes.includes("cavalry");
    const rc = head.def.ramCrit;
    const critChance = rc ? (head.level === 3 ? (rc.chance3 ?? rc.chance) : rc.chance) : 0;
    const heroCrit = rc !== undefined && critChance > 0 && this.rng.bool(critChance);
    const mult = phantomMult(impactR);
    let dealt =
      head.stats.dmg *
      mult *
      this.mods.ramDmgMult *
      (head.def.ramMult
        ? head.level === 3
          ? (head.def.ramMult3 ?? head.def.ramMult)
          : head.def.ramMult
        : 1);
    if (heroCrit && rc) dealt *= rc.mult;
    this.damageEnemy(e, dealt, hitX, hitY, 0, { assassin, forceCrit: heroCrit });
    this.onRamHitProcs(e);
    impactEnemy(e, head, (KNOCK_BASE + approach) * mult * this.mods.knockDealtMult);
    head.squash(wasBig ? 1.26 : 1.18, wasBig ? 0.79 : 0.85);
    sfx(wasBig ? "hitCrit" : "hit");
    this.host.onShake(wasBig ? 0.42 : 0.25);
    this.triggerRamEffect(head, e, hitX, hitY, impactR, mult, heroCrit);
    if (overpowered && this.mods.bombCountPerRam > 0) {
      for (let k = 0; k < this.mods.bombCountPerRam; k++) {
        const a = this.rng.float(0, Math.PI * 2);
        this.constructs.push(
          new Construct("bomb", e.x + Math.cos(a) * 6, e.y + Math.sin(a) * 6, head.stats.dmg * 0.8, 6),
        );
      }
    }
  }

  private triggerRamEffect(
    head: Unit,
    e: Enemy,
    dirX: number,
    dirY: number,
    impactR: number,
    mult = 1,
    crit = false,
  ): void {
    RAM_EFFECTS[head.def.id](head, this.world, {
      dirX,
      dirY,
      impactX: e.x,
      impactY: e.y,
      phantomR: impactR,
      mult,
      crit,
      gold: this.run.gold,
    });
  }

  private healLowest(amount: number): void {
    let target: Unit | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const u of this.units) {
      if (!u.alive) continue;
      const r = u.hp / u.maxHp;
      if (r < best) {
        best = r;
        target = u;
      }
    }
    if (target && target.hp < target.maxHp) {
      target.hp = Math.min(target.maxHp, target.hp + amount);
      sfx("heal");
      this.fx.damageText(target.x, target.y - 10, `+${Math.round(amount)}`, "#8bbf40");
    }
  }

  private addUnit(def: CharacterDef, x: number, y: number, level: 1 | 2 | 3 = 1): void {
    this.units.push(new Unit(this.scene, def, x, y, level, this.mods));
  }

  private clampUnit(u: Unit): boolean {
    const nx = Phaser.Math.Clamp(u.x, MARGIN + UNIT_RADIUS, VIEW.W - MARGIN - UNIT_RADIUS);
    const ny = Phaser.Math.Clamp(u.y, MARGIN + UNIT_RADIUS, VIEW.H - MARGIN - UNIT_RADIUS);
    const hit = nx !== u.x || ny !== u.y;
    u.x = nx;
    u.y = ny;
    return hit;
  }

  private drawPhantom(show: boolean): void {
    const g = this.phantomGfx;
    g.clear();
    const head = this.units[0];
    if (!show || !head || this.phantom.r <= PHANTOM_BASE + 0.5) return;
    g.fillStyle(head.def.color, 0.15);
    g.fillCircle(head.x, head.y, this.phantom.r);
    g.lineStyle(1, head.def.color, 0.55);
    g.strokeCircle(head.x, head.y, this.phantom.r);
  }

  private drawOrbs(): void {
    const g = this.orbGfx;
    g.clear();
    const count = Math.floor(this.mods.orbCount);
    const leader = this.units[0];
    if (count <= 0 || !leader) return;
    const radius = 14 * this.mods.orbRangeMult;
    for (let i = 0; i < count; i++) {
      const a = this.orbAngle + (i / count) * Math.PI * 2;
      const ox = leader.x + Math.cos(a) * radius;
      const oy = leader.y + Math.sin(a) * radius;
      g.fillStyle(C.purple(0), 0.5);
      g.fillCircle(ox, oy, 4);
      g.fillStyle(C.blue(0), 1);
      g.fillCircle(ox, oy, 2.5);
    }
  }

  private drawPull(): void {
    this.pullGfx.clear();
    if (!this.pull) return;
    this.pullGfx.lineStyle(2, C.yellow(0), 0.75);
    this.pullGfx.strokeCircle(this.pull.x, this.pull.y, 150);
    const k = 1 - this.pull.t / 1.5;
    this.pullGfx.lineStyle(1, C.yellow(0), 0.5);
    this.pullGfx.strokeCircle(this.pull.x, this.pull.y, 20 + 120 * k);
  }
}
