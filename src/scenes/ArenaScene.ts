import Phaser from "phaser";
import { ROSTER } from "../content/sanguo/characters";
import { ENEMIES } from "../content/sanguo/enemies";
import { C, hex } from "../content/sanguo/palette";
import { SpatialHash, circleOverlap, knock, stepKnock } from "../core/collision";
import { PathHistory } from "../core/formation";
import { Rng } from "../core/rng";
import type { CharacterDef, EnemyDef } from "../core/types";
import { Enemy } from "../game/Enemy";
import { GoldDrop } from "../game/GoldDrop";
import { Projectile } from "../game/Projectile";
import { UNIT_RADIUS, Unit } from "../game/Unit";
import { BEHAVIORS } from "../game/behaviors";
import type { CombatWorld } from "../game/behaviors";
import { FxLayer } from "../game/fx";
import { makeText } from "../game/text";
import { webPlatform } from "../platform/web";

const FIXED = 1 / 60;
const FOLLOW_SPACING = 14; // 串珠式:圆与圆之间留 2px 空隙,每节独立可辨(对齐原作)
const FOLLOW_CONVERGE = 30; // 跟随收敛率:越高行进时链越不拉伸(落后量≈速度/收敛率)
const MARGIN = 8;
const SPAWN_WARN = 1.1; // 对齐原作 SpawnMarker 的 1.125s 预警时长
const START_UNITS = 5;
const RECRUIT_EVERY = 3;

interface PendingSpawn {
  t: number;
  def: EnemyDef;
  x: number;
  y: number;
}

/** 战斗场景,对应 SNKRX 的 arena.lua(单屏竞技场 + 波次刷怪) */
export class ArenaScene extends Phaser.Scene {
  private units: Unit[] = [];
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private golds: GoldDrop[] = [];
  private readonly hash = new SpatialHash<Enemy>();
  private readonly path = new PathHistory();
  private readonly rng = new Rng();
  private fx!: FxLayer;
  private world!: CombatWorld;
  private wave = 0;
  private gold = 0;
  private recruitIdx = START_UNITS;
  private betweenTimer = 2.2; // 首波等待 3-2-1 倒计时
  private spawnQueue: PendingSpawn[] = [];
  private gameOver = false;
  private acc = 0;
  private hitStop = 0;
  private slowAmount = 1;
  private slowT = 0;
  private wallCd = 0;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private hudWave!: Phaser.GameObjects.Text;
  private hudGold!: Phaser.GameObjects.Text;
  private panelGfx!: Phaser.GameObjects.Graphics;
  private panelTexts: Phaser.GameObjects.Text[] = [];
  private panelSig = "";

  constructor() {
    super("arena");
  }

  create(): void {
    // scene.restart 后全部状态复位
    this.units = [];
    this.enemies = [];
    this.projectiles = [];
    this.golds = [];
    this.spawnQueue = [];
    this.path.clear();
    this.wave = 0;
    this.gold = 0;
    this.recruitIdx = START_UNITS;
    this.betweenTimer = 2.2; // 首波等待 3-2-1 倒计时
    this.gameOver = false;
    this.acc = 0;
    this.hitStop = 0;
    this.slowAmount = 1;
    this.slowT = 0;
    this.wallCd = 0;

    this.drawBackground();
    this.fx = new FxLayer(this, 5);
    this.world = {
      units: this.units,
      enemies: this.enemies,
      fx: this.fx,
      spawnProjectile: (x, y, vx, vy, dmg, color, aoe) => {
        this.projectiles.push(new Projectile(this, { x, y, vx, vy, dmg, color, aoe }));
      },
      dealDamage: (target, dmg, dirX, dirY, force) => this.damageEnemy(target, dmg, dirX, dirY, force),
    };

    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,R") as Record<string, Phaser.Input.Keyboard.Key>;
    }

    for (let i = 0; i < START_UNITS; i++) {
      this.addUnit(ROSTER[i], 240 - i * FOLLOW_SPACING, 135);
    }
    this.units[0].isLeader = true;
    // 预置虚拟路径历史(蛇头"从左往右走来"),待机时队伍在蛇头左侧保持间距
    this.path.push({ x: 240 - FOLLOW_SPACING * 2, y: 135 });
    this.path.push({ x: 240 - FOLLOW_SPACING, y: 135 });
    this.path.push({ x: 240, y: 135 });

    this.hudWave = makeText(this, 6, 4, "", { color: hex(C.fg(0)) }).setDepth(10);
    this.hudGold = makeText(this, 92, 4, "", { color: hex(C.yellow(0)) }).setDepth(10);
    this.panelGfx = this.add.graphics().setDepth(9);
    this.panelTexts = [];
    this.panelSig = "";
    // 开场 3-2-1 倒计时,结束后才刷第一波(对齐原作每关开场)
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 700, () => {
        if (this.gameOver) return;
        const t = makeText(this, 240, 120, String(3 - i), { color: hex(C.fg(0)) })
          .setOrigin(0.5)
          .setScale(3)
          .setDepth(21);
        this.tweens.add({ targets: t, alpha: 0, duration: 620, onComplete: () => t.destroy() });
      });
    }
    makeText(this, 474, 264, "WASD/方向键/左摇杆 移动", { color: hex(C.fgAlt(0)) })
      .setOrigin(1, 1)
      .setDepth(10)
      .setAlpha(0.55);
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.gameOver) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.scene.restart();
      return;
    }
    const eff = delta / 1000;
    // 全局慢动作(对齐原作 slow(amount, duration)):到期后线性恢复
    if (this.slowT > 0) {
      this.slowT -= eff;
      if (this.slowT <= 0) this.slowAmount = 1;
    } else if (this.slowAmount < 1) {
      this.slowAmount = Math.min(1, this.slowAmount + eff * 1.5);
    }
    this.acc = Math.min(this.acc + eff * this.slowAmount, 0.25);
    while (this.acc >= FIXED) {
      this.step(FIXED);
      this.acc -= FIXED;
    }
    // 左侧小队面板(竖排):职业色块 + 名字 + 血条 + 冷却线;名字随面板,不挂蛇身
    this.panelGfx.clear();
    const sig = this.units.map((u) => u.def.id).join(",");
    if (sig !== this.panelSig) {
      for (const t of this.panelTexts) t.destroy();
      this.panelTexts = this.units.map((u) =>
        makeText(this, 0, 0, u.def.name, { color: hex(C.fg(0)) }).setDepth(10),
      );
      this.panelSig = sig;
    }
    // 半透明底板:单位/敌人从面板下穿过时保持文字可读
    this.panelGfx.fillStyle(0x1a1a1a, 0.55);
    this.panelGfx.fillRect(0, 19, 51, this.units.length * 13 + 6);
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      const y = 22 + i * 13;
      this.panelGfx.fillStyle(u.def.color, 1);
      this.panelGfx.fillRect(5, y + 1, 5, 5);
      if (u.isLeader) {
        this.panelGfx.fillStyle(C.fg(0), 1);
        this.panelGfx.fillRect(1, y + 2, 2, 2); // 蛇头白点标记
      }
      this.panelTexts[i].setPosition(13, y).setColor(u.isLeader ? hex(C.yellow(0)) : hex(C.fg(0)));
      this.panelGfx.fillStyle(C.black(2), 1);
      this.panelGfx.fillRect(13, y + 9, 36, 1);
      this.panelGfx.fillStyle(C.green(2), 1);
      this.panelGfx.fillRect(13, y + 9, 36 * Math.max(0, u.hp / u.maxHp), 1);
      // cd 待机时会减到负数(出手即刻就绪),显示必须钳制在 0~1,否则行动条超长
      const cdRatio = Phaser.Math.Clamp(1 - u.cd * u.stats.attackSpeed, 0, 1);
      this.panelGfx.fillStyle(C.fg(0), 0.85);
      this.panelGfx.fillRect(13, y + 11, 36 * cdRatio, 1);
    }
    for (const u of this.units) u.draw();
    for (const e of this.enemies) {
      if (e.alive) e.draw();
    }
    for (const p of this.projectiles) p.draw();
    for (const g of this.golds) g.draw();
    this.fx.draw();
  }

  private step(dt: number): void {
    // 击杀顿帧:短暂冻结全场(特效照常走),对齐原作的打击顿挫
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.fx.step(dt);
      return;
    }
    const leader = this.units[0];
    this.wallCd = Math.max(0, this.wallCd - dt);
    if (leader) this.stepLeader(leader, dt);
    this.stepFollowers(dt);
    for (const u of this.units) {
      u.hitFlash = Math.max(0, u.hitFlash - dt);
      u.attackFlash = Math.max(0, u.attackFlash - dt);
      u.showHpT = Math.max(0, u.showHpT - dt);
      u.ramCd = Math.max(0, u.ramCd - dt);
      u.cd -= dt;
      if (u.cd <= 0 && BEHAVIORS[u.def.behavior](u, this.world)) {
        u.cd = 1 / u.stats.attackSpeed;
        u.attackFlash = 0.12;
      }
    }
    this.hash.clear();
    for (const e of this.enemies) {
      if (e.alive) this.hash.insert(e.x, e.y, e);
    }
    this.stepEnemies(dt);
    this.stepProjectiles(dt);
    this.stepGolds(dt);
    this.stepSpawns(dt);
    this.fx.step(dt);
    if (this.units.length === 0 && !this.gameOver) this.endGame();
  }

  private stepLeader(leader: Unit, dt: number): void {
    let ix = 0;
    let iy = 0;
    const k = this.keys;
    if (k) {
      if (k.A.isDown || k.LEFT.isDown) ix -= 1;
      if (k.D.isDown || k.RIGHT.isDown) ix += 1;
      if (k.W.isDown || k.UP.isDown) iy -= 1;
      if (k.S.isDown || k.DOWN.isDown) iy += 1;
    }
    const pad = this.input.gamepad?.getPad(0);
    if (pad && pad.axes.length > 1) {
      const ax = pad.axes[0].getValue();
      const ay = pad.axes[1].getValue();
      if (Math.abs(ax) > 0.15) ix += ax;
      if (Math.abs(ay) > 0.15) iy += ay;
    }
    const il = Math.hypot(ix, iy);
    if (il > 1) {
      ix /= il;
      iy /= il;
    }
    const sp = leader.stats.moveSpeed;
    leader.x += (ix * sp + leader.kx) * dt;
    leader.y += (iy * sp + leader.ky) * dt;
    stepKnock(leader, dt);
    // 撞墙反馈:闪白 + 轻震(对齐原作,带 0.5s 节流)
    if (this.clampUnit(leader) && this.wallCd <= 0) {
      this.wallCd = 0.5;
      leader.hitFlash = 0.3;
      this.cameras.main.shake(60, 0.003);
    }
    this.path.push({ x: leader.x, y: leader.y });
  }

  private stepFollowers(dt: number): void {
    for (let i = 1; i < this.units.length; i++) {
      const u = this.units[i];
      const target = this.path.sample(i * FOLLOW_SPACING);
      const f = Math.min(1, dt * FOLLOW_CONVERGE);
      u.x += (target.x - u.x) * f + u.kx * dt;
      u.y += (target.y - u.y) * f + u.ky * dt;
      stepKnock(u, dt);
    }
  }

  private stepEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.attackCd = Math.max(0, e.attackCd - dt);
      e.showHpT = Math.max(0, e.showHpT - dt);
      // 索敌最近单位:八向移动下蛇身沿蛇头轨迹直线回放,只追蛇头会变成"平行伴跑"
      // 永远撞不到身体;追最近让每一节都可能接敌,配合蛇身推挤形成持续弹撞
      // (原版坦克转向走弧线,身体会抽到追头者,所以原版追蛇头成立)
      let target: Unit | null = null;
      let best = Number.POSITIVE_INFINITY;
      for (const u of this.units) {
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
        e.lookX = dx / l;
        e.lookY = dy / l;
        if (l > (e.radius + target.radius) * 0.8) {
          e.x += ((dx / l) * e.def.moveSpeed + e.kx) * dt;
          e.y += ((dy / l) * e.def.moveSpeed + e.ky) * dt;
        } else {
          e.x += e.kx * dt;
          e.y += e.ky * dt;
        }
        if (circleOverlap(e.x, e.y, e.radius, target.x, target.y, target.radius)) {
          // 敌人攻击单位:0.8s 一跳
          if (e.attackCd <= 0) {
            e.attackCd = 0.8;
            this.damageUnit(target, e.def.dmg, dx / l, dy / l);
          }
          // 蛇身体术:独立 0.5s 冷却,撞击有可感知的反馈(对齐原作碰撞互伤 player.lua:1506-1517)
          if (target.ramCd <= 0) {
            target.ramCd = 0.5;
            target.attackFlash = 0.12;
            this.damageEnemy(e, target.stats.dmg, -dx / l, -dy / l, 150);
          }
        }
      }
      // 蛇身推挤:任何一节蛇身贴着敌人都会把它顶开,蛇能"犁"开人群
      // (原作为 box2d 持续碰撞,玩家碰敌人即互相推)
      for (const u of this.units) {
        const dx = e.x - u.x;
        const dy = e.y - u.y;
        const d = Math.hypot(dx, dy) || 1;
        const min = e.radius + u.radius;
        if (d < min) {
          const push = (min - d) / d;
          e.x += dx * push * 0.5;
          e.y += dy * push * 0.5;
          e.kx += (dx / d) * 120 * dt;
          e.ky += (dy / d) * 120 * dt;
        }
      }
      stepKnock(e, dt);
      // 同伴分离:查询半径必须覆盖"边缘相触"(圆心距可达两倍半径),否则敌人会堆成一坨
      for (const o of this.hash.query(e.x, e.y, e.radius + 16)) {
        if (o === e || !o.alive) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d = Math.hypot(dx, dy);
        const min = e.radius + o.radius - 2;
        if (d > 0.01 && d < min) {
          const push = ((min - d) / d) * 0.35;
          e.x += dx * push;
          e.y += dy * push;
        }
      }
      e.x = Phaser.Math.Clamp(e.x, MARGIN + e.radius, 480 - MARGIN - e.radius);
      e.y = Phaser.Math.Clamp(e.y, MARGIN + e.radius, 270 - MARGIN - e.radius);
    }
    // 原地移除已死亡标记的敌人(死亡特效/金币已在 damageEnemy 里结算)。
    // 注意必须原地 splice 而不是重新赋值:world.enemies 持有同一数组引用。
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        e.destroy();
        this.enemies.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dt: number): void {
    const alive: Projectile[] = [];
    for (const p of this.projectiles) {
      p.step(dt);
      if (!p.dead) {
        for (const e of this.hash.query(p.x, p.y, p.radius + 18)) {
          if (!e.alive) continue;
          if (circleOverlap(p.x, p.y, p.radius, e.x, e.y, e.radius)) {
            if (p.aoe) {
              for (const o of this.hash.query(p.x, p.y, p.aoe)) {
                if (o.alive && circleOverlap(p.x, p.y, p.aoe, o.x, o.y, o.radius)) {
                  this.damageEnemy(o, p.dmg, p.vx, p.vy, 90);
                }
              }
              this.fx.hitCircle(p.x, p.y, p.aoe, C.orange(0));
              this.fx.burst(p.x, p.y, C.orange(0), 10, 80);
            } else {
              this.damageEnemy(e, p.dmg, p.vx, p.vy, 60);
            }
            p.dead = true;
            break;
          }
        }
      }
      if (!p.dead && (p.x < MARGIN || p.x > 480 - MARGIN || p.y < MARGIN || p.y > 270 - MARGIN)) {
        p.dead = true;
      }
      if (!p.dead) alive.push(p);
      else p.destroy();
    }
    this.projectiles = alive;
  }

  private stepGolds(dt: number): void {
    const leader = this.units[0] ?? null;
    const alive: GoldDrop[] = [];
    for (const g of this.golds) {
      const r = g.step(dt, leader);
      if (r === "collect") {
        this.gold++;
        this.updateHud();
      }
      if (r === null) alive.push(g);
      else g.destroy();
    }
    this.golds = alive;
  }

  private stepSpawns(dt: number): void {
    for (const s of this.spawnQueue) s.t -= dt;
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].t <= 0) {
      const s = this.spawnQueue.shift() as PendingSpawn;
      const hpScale = Math.min(2.5, 1 + 0.06 * (this.wave - 1));
      this.enemies.push(new Enemy(this, s.def, s.x, s.y, hpScale));
      this.fx.burst(s.x, s.y, s.def.color, 6, 50);
    }
    if (this.enemies.length === 0 && this.spawnQueue.length === 0) {
      this.betweenTimer -= dt;
      if (this.betweenTimer <= 0) this.startWave();
    }
  }

  private startWave(): void {
    this.wave++;
    this.updateHud();
    this.message(`第 ${this.wave} 波`, hex(C.fg(0)));
    if (this.wave % RECRUIT_EVERY === 0 && this.recruitIdx < ROSTER.length) {
      const def = ROSTER[this.recruitIdx++];
      const leader = this.units[0];
      if (leader) this.addUnit(def, leader.x, leader.y);
      this.message(`武将来投:${def.name}`, hex(C.yellow(0)), 40);
    }
    const count = Math.min(5 + this.wave * 2, 40);
    const leader = this.units[0];
    for (let i = 0; i < count; i++) {
      // 每 5 波刷一个黄巾头目压轴
      const elite = this.wave >= 5 && this.wave % 5 === 0 && i === count - 1;
      const def = elite ? ENEMIES.huangjinElite : ENEMIES.huangjin;
      const pos = this.findSpawnPos(leader);
      const t = SPAWN_WARN + i * 0.08;
      this.spawnQueue.push({ t, def, x: pos.x, y: pos.y });
      this.fx.spawnMarker(pos.x, pos.y, t);
    }
    this.betweenTimer = 1;
  }

  private findSpawnPos(leader: Unit | undefined): { x: number; y: number } {
    for (let tries = 0; tries < 12; tries++) {
      const x = this.rng.float(MARGIN + 20, 480 - MARGIN - 20);
      const y = this.rng.float(MARGIN + 20, 270 - MARGIN - 20);
      if (!leader || Math.hypot(x - leader.x, y - leader.y) > 70) return { x, y };
    }
    return {
      x: this.rng.float(MARGIN + 20, 480 - MARGIN - 20),
      y: this.rng.float(MARGIN + 20, 270 - MARGIN - 20),
    };
  }

  private damageEnemy(e: Enemy, dmg: number, dirX: number, dirY: number, force: number): void {
    if (!e.alive) return;
    const amount = Math.max(1, Math.round(dmg));
    e.hp -= amount;
    e.hitFlash = 0.1;
    e.showHpT = 2;
    knock(e, dirX, dirY, force);
    this.fx.damageText(e.x, e.y - e.def.radius - 4, String(amount));
    this.fx.burst(e.x, e.y, e.def.color, 5, 50);
    if (e.hp <= 0) {
      e.dead = true;
      const elite = e.def.id === "huangjinElite";
      this.hitStop = elite ? 0.09 : 0.045;
      if (elite) this.slowMo(0.4, 0.6);
      this.fx.deathRing(e.x, e.y, C.fg(0));
      this.fx.burst(e.x, e.y, e.def.color, elite ? 30 : 18, elite ? 110 : 85);
      for (let i = 0; i < e.def.gold; i++) {
        const a = Math.random() * Math.PI * 2;
        this.golds.push(new GoldDrop(this, e.x, e.y, Math.cos(a) * 40, Math.sin(a) * 40));
      }
      this.cameras.main.shake(elite ? 130 : 70, elite ? 0.006 : 0.003);
    }
  }

  private damageUnit(u: Unit, dmg: number, dirX: number, dirY: number): void {
    if (!u.alive) return;
    const amount = Math.max(1, Math.round(dmg));
    u.hp -= amount;
    u.hitFlash = 0.12;
    u.showHpT = 2;
    knock(u, dirX, dirY, 40);
    this.fx.damageText(u.x, u.y - 10, String(amount), hex(C.red(0)));
    this.cameras.main.shake(60, 0.004);
    if (u.hp <= 0) {
      this.slowMo(0.3, 0.9); // 玩家单位阵亡全场慢动作(对齐原作 slow(0.25,1))
      this.fx.burst(u.x, u.y, u.def.color, 16, 90);
      u.destroy();
      const idx = this.units.indexOf(u);
      if (idx >= 0) this.units.splice(idx, 1);
      if (idx === 0 && this.units[0]) {
        this.units[0].isLeader = true;
        this.message(`${this.units[0].def.name} 接管蛇首`, hex(C.fgAlt(0)));
      } else {
        this.message(`${u.def.name} 阵亡`, hex(C.red(0)));
      }
    }
  }

  /** 全局慢动作:amount 为冻结比例,dur 秒后线性恢复 */
  private slowMo(amount: number, dur: number): void {
    this.slowAmount = amount;
    this.slowT = dur;
  }

  private addUnit(def: CharacterDef, x: number, y: number): void {
    this.units.push(new Unit(this, def, x, y));
  }

  private clampUnit(u: Unit): boolean {
    const nx = Phaser.Math.Clamp(u.x, MARGIN + UNIT_RADIUS, 480 - MARGIN - UNIT_RADIUS);
    const ny = Phaser.Math.Clamp(u.y, MARGIN + UNIT_RADIUS, 270 - MARGIN - UNIT_RADIUS);
    const hit = nx !== u.x || ny !== u.y;
    u.x = nx;
    u.y = ny;
    return hit;
  }

  private message(text: string, color: string, y = 26): void {
    const t = makeText(this, 240, y, text, { color }).setOrigin(0.5, 0.5).setDepth(10);
    this.tweens.add({
      targets: t,
      alpha: 0,
      y: y - 6,
      delay: 900,
      duration: 500,
      onComplete: () => t.destroy(),
    });
  }

  private updateHud(): void {
    this.hudWave.setText(`第 ${this.wave} 波`);
    this.hudGold.setText(`金币 ${this.gold}`);
  }

  private endGame(): void {
    this.gameOver = true;
    const best = Math.max(webPlatform.loadProgress()?.bestWave ?? 0, this.wave);
    webPlatform.saveProgress({ bestWave: best });
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x1a1a1a, 0.78);
    g.fillRect(0, 0, 480, 270);
    makeText(this, 240, 100, "全 灭", { color: hex(C.fg(0)) })
      .setOrigin(0.5)
      .setScale(3)
      .setDepth(21);
    makeText(this, 240, 140, `到达第 ${this.wave} 波 · 金币 ${this.gold}`, { color: hex(C.fg(0)) })
      .setOrigin(0.5)
      .setDepth(21);
    makeText(this, 240, 156, `历史最佳 第 ${best} 波`, { color: hex(C.fgAlt(0)) })
      .setOrigin(0.5)
      .setDepth(21);
    makeText(this, 240, 184, "按 R 重新开始", { color: hex(C.yellow(0)) })
      .setOrigin(0.5)
      .setDepth(21);
  }

  private drawBackground(): void {
    const g = this.add.graphics().setDepth(0);
    // 近黑的深灰棋盘格:压暗环境,让彩色单位跳出来(对齐原作对比度策略)
    g.fillStyle(0x232323, 1);
    for (let i = 0; i < Math.ceil(480 / 22); i++) {
      for (let j = 0; j < Math.ceil(270 / 22); j++) {
        if ((i + j) % 2 === 0) g.fillRect(i * 22, j * 22, 22, 22);
      }
    }
    // 暗星点:15px 网格(对齐原作星星行距)
    g.fillStyle(0x2a2a2a, 1);
    for (let x = 0; x < 480; x += 15) {
      for (let y = 0; y < 270; y += 15) {
        g.fillRect(x + 7, y + 7, 1, 1);
      }
    }
    // 四周墙
    g.lineStyle(1, C.fgAlt(0), 0.4);
    g.strokeRect(1, 1, 478, 268);
  }
}
