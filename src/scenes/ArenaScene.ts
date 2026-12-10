import Phaser from "phaser";
import { CHARACTER_BY_ID } from "../content/sanguo/characters";
import { ELITES, ENEMIES } from "../content/sanguo/enemies";
import { C, hex } from "../content/sanguo/palette";
import {
  type PassiveDef,
  computeMods,
  drawPassives,
  hasPassive,
  synergyChips,
} from "../content/sanguo/passives";
import {
  LEVELS_PER_LOOP,
  goldGainedFor,
  isBossLevel,
  roundTimeFor,
  statScale,
} from "../content/sanguo/tables";
import { recordAchievementUnlocked } from "../core/achievements";
import { SpatialHash, ballImpact, circleOverlap, impactEnemy, knock, stepKnock } from "../core/collision";
import { type RunState, addShopXp, freshRun, interestOf } from "../core/economy";
import { PathHistory } from "../core/formation";
import { type Mods, baseMods } from "../core/mods";
import {
  KNOCK_BASE,
  PHANTOM_BASE,
  canOverpower,
  knockForce,
  newPhantom,
  phantomCap,
  phantomMult,
  updatePhantom,
} from "../core/ram";
import { Rng } from "../core/rng";
import { session } from "../core/session";
import { saveSettings, settings } from "../core/settings";
import { BASE_DEF, defMitigation } from "../core/stats";
import type { CharacterDef, EnemyDef } from "../core/types";
import { VIEW, VIEW_CENTER } from "../core/view";
import { Construct } from "../game/Construct";
import { Enemy } from "../game/Enemy";
import { EnemyProjectile } from "../game/EnemyProjectile";
import { Projectile } from "../game/Projectile";
import { UNIT_RADIUS, Unit } from "../game/Unit";
import { sfx, toggleMuted } from "../game/audio";
import { drawBoardBackground } from "../game/background";
import { HERO_PERIODICS, RAM_EFFECTS } from "../game/behaviors";
import type { CombatWorld } from "../game/behaviors";
import { drawBrushBar } from "../game/brush";
import { FxLayer } from "../game/fx";
import { GamepadNav } from "../game/gamepad";
import { makeText, wrapText } from "../game/text";
import { HeroToken } from "../game/token";
import { circleReveal, circleTransition } from "../game/transition";
import { UI, drawPanel } from "../game/ui";
import { platform } from "../platform";
import { ACH, ACH_DEFS, type AchievementId } from "../platform/achievements";

const FIXED = 1 / 60;
const FOLLOW_SPACING = UI.spacing.follow; // 串珠式:圆与圆之间留 2px 空隙,每节独立可辨(对齐原作)
const FOLLOW_CONVERGE = 30; // 跟随收敛率:越高行进时链越不拉伸(落后量≈速度/收敛率)
const MARGIN = 8;
const SPAWN_WARN = 1.1; // 对齐原作 SpawnMarker 的 1.125s 预警时长
const REGEN_PERIOD = 10;
/**
 * 羁绊 chip 几何(2026-12-08 竖排标签形制)。
 * 羁绊名都是单字,所以宽度是常量 —— 标签 = 2px 竖条 + 3px 间隙 + 12px 字 + 2px 右衬 = 19。
 * 面板宽度由 `synergyChipsWidth` 派生,绘制与布局共用同一常量,避免"画一套、算一套"。
 */
const SYNERGY_CHIP_W = 19;
const SYNERGY_CHIP_GAP = 3;
/** chips 行总宽(不含左右各 6px 衬边),供面板宽度自适应 */
function synergyChipsWidth(run: RunState): number {
  const n = synergyChips(run).length;
  return n === 0 ? 0 : n * SYNERGY_CHIP_W + (n - 1) * SYNERGY_CHIP_GAP;
}
/** v4.1 球-球弹性:敌-敌法线动量交换的恢复系数(1 = 完全弹性;占位,太散可调低) */
const BALL_ELASTIC = 0.8;
/** v4.1 敌咬蛇身的基准撞退数值:撞退距离 ∝ (此值 + 撞击速度) ÷ 体型(占位) */
const IMPACT_BASE = 290;

interface PendingSpawn {
  t: number;
  def: EnemyDef;
  x: number;
  y: number;
}

/** 军师锦囊 4 选 1:卡片几何。绘制/悬停/点击三处共用,判定必须等于画面(480 时代曾错位) */
const CHOICE = { cx0: 95, gap: 150, w: 120, h: 92, y: 145 } as const;

/** 暂停面板开关行 y(震屏/伤害数字/静音):点击区与下划线由此派生,禁止两份手写 */
const PAUSE_ROWS = [152, 174, 196] as const;

/** 战斗场景,对应 SNKRX 的 arena.lua:关卡制(清空 max_waves 波过关进商店) */
export class ArenaScene extends Phaser.Scene {
  private run!: RunState;
  private mods: Mods = baseMods();
  private units: Unit[] = [];
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private enemyProjectiles: EnemyProjectile[] = [];
  private pull: { x: number; y: number; t: number } | null = null;
  /** 延时爆点队列(黄月英炸弹/陆逊火山/司马懿内爆,world.delayedBlast) */
  private blasts: { t: number; x: number; y: number; r: number; dmg: number }[] = [];
  /** 持续毒圈队列(于吉/左慈,world.dotArea):每 0.4s 对圈内敌人结算 */
  private dots: { x: number; y: number; r: number; dps: number; t: number; tickT: number }[] = [];
  /** 幻影诱敌(管辂):附近敌人改追该点 */
  private decoy: { x: number; y: number; t: number } | null = null;
  private pullGfx!: Phaser.GameObjects.Graphics;
  private readonly hash = new SpatialHash<Enemy>();
  private readonly path = new PathHistory();
  private readonly rng = new Rng();
  private fx!: FxLayer;
  private world!: CombatWorld;
  private betweenTimer = 2.2; // 开局 3-2-1 倒计时(期间不计时不刷怪)
  /** v2.1 吃吃吃轮次:本关时限 / 剩余 / 刷怪计时 / 已吃数 */
  private roundTotal = 30;
  private roundT = 30;
  private spawnT = 0;
  private eaten = 0;
  private spawnQueue: PendingSpawn[] = [];
  private gameOver = false;
  private clearing = false;
  private choosing = false;
  private choices: PassiveDef[] = [];
  private acc = 0;
  private hitStop = 0;
  private slowAmount = 1;
  private slowT = 0;
  /** 顶部成就 toast 并发数(错位堆叠用) */
  private achToasts = 0;
  /** 手柄 Start 键边沿(暂停开关) */
  private pauseNav = new GamepadNav();
  private wallCd = 0;
  private regenT = 0;
  private deaths = 0;
  private empowerMult = 1;
  /** 虚影:蛇头的攻击判定圈,随移动蓄力 */
  private phantom = newPhantom();
  private rotatedThisStep = false;
  /** ③ 道具钩子状态:硬化计时/背水触发锁/天罚计时/回旋弹幕 */
  private hardenT = 0;
  private lastStandApplied = false;
  private punishT = 5;
  /** 英雄周期动作冷却表(按武将 id) */
  private periodicT: Record<string, number> = {};
  private lastHeading = 0;
  private turnEmit = 0;
  private strategistCount = 0;
  /** ④ 环绕弹/构造体:全局旋转角 / 构造体列表 / 炮台布置计时 */
  private orbAngle = 0;
  private orbGfx!: Phaser.GameObjects.Graphics;
  private constructs: Construct[] = [];
  private turretTimer = 0;
  private paused = false;
  private pauseGfx!: Phaser.GameObjects.Graphics;
  private pauseTexts: Phaser.GameObjects.Text[] = [];
  private phantomGfx!: Phaser.GameObjects.Graphics;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private hudWave!: Phaser.GameObjects.Text;
  private hudGold!: Phaser.GameObjects.Text;
  private panelGfx!: Phaser.GameObjects.Graphics;
  private panelTexts: Phaser.GameObjects.Text[] = [];
  private panelTokens: HeroToken[] = [];
  private panelSig = "";
  private synSig = "";
  private synTexts: Phaser.GameObjects.Text[] = [];
  private choiceGfx!: Phaser.GameObjects.Graphics;
  private choiceTexts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super("arena");
  }

  create(): void {
    // session.run 由商店/启动流程写入
    this.run = session.run ?? freshRun();
    platform.setRichPresence(`征战 · 第 ${this.run.level} 关`);
    this.mods = computeMods(this.run);
    // scene.restart 后全部状态复位
    this.units = [];
    this.enemies = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.pull = null;
    this.blasts = [];
    this.dots = [];
    this.decoy = null;
    this.achToasts = 0;
    this.spawnQueue = [];
    this.path.clear();
    this.betweenTimer = 2.2;
    this.roundTotal = roundTimeFor(this.run.level);
    this.roundT = this.roundTotal;
    this.spawnT = 0;
    this.eaten = 0;
    this.gameOver = false;
    this.clearing = false;
    this.choosing = false;
    this.acc = 0;
    this.hitStop = 0;
    this.slowAmount = 1;
    this.slowT = 0;
    this.wallCd = 0;
    this.regenT = 0;
    this.deaths = 0;
    this.empowerMult = 1;
    this.phantom = newPhantom();
    this.rotatedThisStep = false;
    this.hardenT = 0;
    this.lastStandApplied = false;
    this.punishT = 5;
    this.periodicT = {};
    this.lastHeading = 0;
    this.turnEmit = 0;
    this.orbAngle = 0;
    for (const c of this.constructs) c.destroy();
    this.constructs = [];
    this.turretTimer = 0;
    this.strategistCount = this.run.party.filter((m) =>
      CHARACTER_BY_ID[m.id].classes.includes("strategist"),
    ).length;
    this.paused = false;
    this.pauseTexts = [];
    this.choiceTexts = [];

    this.drawBackground();
    this.fx = new FxLayer(this, 5);
    this.phantomGfx = this.add.graphics().setDepth(2);
    this.orbGfx = this.add.graphics().setDepth(3);
    this.world = {
      units: this.units,
      enemies: this.enemies,
      fx: this.fx,
      mods: this.mods,
      spawnProjectile: (x, y, vx, vy, dmg, color, aoe, pierce, homing, spin) => {
        sfx("shoot");
        // 强弩:弹幕伤害全局倍率(所有世界弹统一入口)
        this.projectiles.push(
          new Projectile(this, {
            x,
            y,
            vx,
            vy,
            dmg: dmg * this.mods.projDmgMult,
            color,
            aoe,
            pierce,
            homing,
            spin,
          }),
        );
      },
      dealDamage: (target, dmg, dirX, dirY, force) => this.damageEnemy(target, dmg, dirX, dirY, force),
      // 延时爆点(黄月英/陆逊/司马懿):到点对圆内敌人结算,方向由圆心外推
      delayedBlast: (x, y, r, dmg, delay) => {
        this.blasts.push({ t: delay, x, y, r, dmg });
      },
      // 持续毒圈(于吉/左慈):圈内敌人周期掉血
      dotArea: (x, y, r, dps, duration) => {
        this.dots.push({ x, y, r, dps, t: duration, tickT: 0.4 });
      },
      // 幻影(管辂):t 秒内附近敌人改追该点
      placeDecoy: (x, y, t) => {
        this.decoy = { x, y, t };
      },
      // 治疗树(董奉):放置后周期治疗最低血武将
      deployHealTree: (x, y, heal, lifetime) => {
        this.constructs.push(new Construct(this, "healtree", x, y, heal, lifetime));
      },
      // 永久增伤叠层(典韦自损流)
      empower: (delta) => {
        this.empowerMult += delta;
      },
      pullAt: (x, y, t) => {
        this.pull = { x, y, t };
      },
      deployTurret: (x, y, dmg, lifetime) => {
        this.constructs.push(new Construct(this, "turret", x, y, dmg, lifetime));
      },
      deployCritter: (x, y, dmg, lifetime) => {
        this.constructs.push(new Construct(this, "critter", x, y, dmg, lifetime));
      },
      deployBomb: (x, y, dmg, lifetime) => {
        this.constructs.push(new Construct(this, "bomb", x, y, dmg, lifetime));
      },
      healLowestUnit: (amount) => this.healLowest(amount),
      blessLowestUnit: () => this.blessLowestUnit(),
    };

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.paused) {
        this.handlePauseClick(p.x, p.y);
        return;
      }
      if (!this.choosing || !p.leftButtonDown()) return;
      this.choices.forEach((_, i) => {
        const cx = CHOICE.cx0 + i * CHOICE.gap;
        if (Math.abs(p.x - cx) < CHOICE.w / 2 && p.y > CHOICE.y && p.y < CHOICE.y + CHOICE.h) {
          this.pickPassive(i);
        }
      });
    });
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,R,ONE,TWO,THREE,FOUR,ESC,P,M") as Record<
        string,
        Phaser.Input.Keyboard.Key
      >;
    }

    // 队伍由 run.party 组建(商店购买/合成的结果),顺序即蛇身顺序
    this.run.party.forEach((m, i) => {
      this.addUnit(CHARACTER_BY_ID[m.id], 320 - i * FOLLOW_SPACING, 180, m.level);
    });
    if (this.units[0]) this.units[0].isLeader = true;
    // 预置虚拟路径历史(蛇头"从左往右走来"),待机时队伍在蛇头左侧保持间距
    this.path.push({ x: 320 - FOLLOW_SPACING * 2, y: 180 });
    this.path.push({ x: 320 - FOLLOW_SPACING, y: 180 });
    this.path.push({ x: 320, y: 180 });

    this.hudWave = makeText(this, 8, 6, "", { color: hex(C.fg(0)), size: 12 }).setDepth(10);
    this.hudGold = makeText(this, VIEW.W - 8, 6, "", { color: hex(C.yellow(0)), size: 12 })
      .setOrigin(1, 0)
      .setDepth(10);
    this.panelGfx = this.add.graphics().setDepth(9);
    this.panelTexts = [];
    this.panelSig = "";
    this.synSig = "";
    this.synTexts = [];
    this.choiceGfx = this.add.graphics().setDepth(30).setVisible(false);
    this.pauseGfx = this.add.graphics().setDepth(30);
    this.pullGfx = this.add.graphics().setDepth(1);
    // 开场 3-2-1 倒计时,结束后才刷第一波(对齐原作每关开场)
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 700, () => {
        if (this.gameOver || this.clearing || this.choosing) return;
        const t = makeText(this, 320, 165, String(3 - i), { color: hex(C.fg(0)) })
          .setOrigin(0.5)
          .setScale(3)
          .setDepth(21);
        this.tweens.add({ targets: t, alpha: 0, duration: 620, onComplete: () => t.destroy() });
      });
    }
    makeText(this, VIEW.W - 8, VIEW.H - 8, "WASD/方向键/左摇杆 移动 · M 静音 · ESC 暂停", {
      color: hex(C.fgAlt(0)),
      size: 12,
    })
      .setOrigin(1, 1)
      .setDepth(10)
      .setAlpha(0.55);
    this.message(`第 ${this.run.level} 关${isBossLevel(this.run.level) ? " · 头目" : ""}`, hex(C.fg(0)));
    if (isBossLevel(this.run.level)) {
      // boss 关:开场刷放大头目(呼吸碰撞盒,按时机切入),时限内小怪持续供应
      const t0 = this.betweenTimer + SPAWN_WARN;
      this.spawnQueue.push({ t: t0, def: ENEMIES.huangjinBoss, x: 320, y: 140 });
      this.fx.spawnMarker(320, 140, t0);
      this.message("黄巾渠帅 出阵", hex(C.red(0)), 54);
      sfx("bossSpawn");
    }
    this.updateHud();
    circleReveal(this, VIEW_CENTER.x, VIEW_CENTER.y);
  }

  update(_time: number, delta: number): void {
    // 暂停开关:选牌/结算/全灭时不允许(键盘 ESC/P 或手柄 Start)
    const pausePad = this.input.gamepad?.getPad(0) ?? null;
    if (
      !this.choosing &&
      !this.gameOver &&
      !this.clearing &&
      (Phaser.Input.Keyboard.JustDown(this.keys.ESC) ||
        Phaser.Input.Keyboard.JustDown(this.keys.P) ||
        this.pauseNav.pressed(pausePad, 9))
    ) {
      this.togglePause();
    }
    // M 全局静音(暂停中也可切)
    if (this.keys.M && Phaser.Input.Keyboard.JustDown(this.keys.M)) {
      const m = toggleMuted();
      this.message(m ? "已静音" : "取消静音", hex(m ? C.red(0) : C.fgAlt(0)));
      this.updateHud();
      if (this.paused) this.rebuildPause();
    }
    this.drawPause();
    if (this.gameOver) {
      // 全灭后 R:清档重开,回到商店(对应原作死亡回主菜单重开)
      if (Phaser.Input.Keyboard.JustDown(this.keys.R)) {
        platform.clearRun();
        session.run = freshRun();
        this.scene.start("shop");
      }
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
    // 被动 4 选 1 覆盖层(暂停中)
    if (this.choosing) {
      const p = this.input.activePointer;
      this.hoverChoice = -1;
      this.choices.forEach((_, i) => {
        const cx = CHOICE.cx0 + i * CHOICE.gap;
        if (Math.abs(p.x - cx) < CHOICE.w / 2 && p.y > CHOICE.y && p.y < CHOICE.y + CHOICE.h) {
          this.hoverChoice = i;
        }
      });
      const kb = this.keys;
      if (kb) {
        if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.pickPassive(0);
        if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.pickPassive(1);
        if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.pickPassive(2);
        if (Phaser.Input.Keyboard.JustDown(this.keys.FOUR)) this.pickPassive(3);
        if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.rerollPassives();
      }
      this.drawPassiveOverlay();
      return;
    }
    // 左上信息面板(竖排):羁绊 chips 行 + 武将行(棋子 + 名字 + 血条)共用一块底板
    // 宽度自适应 chips:满 5 羁绊时 chips 比默认 96 更宽,固定宽会让标签压在框外
    this.panelGfx.clear();
    const panelW = Math.max(96, synergyChipsWidth(this.run) + 12);
    drawPanel(this.panelGfx, 0, 30, panelW, 22 + this.units.length * 26 + 8);
    this.drawSynergyChips();
    const sig = this.units.map((u) => `${u.def.id}:${u.level}`).join(",");
    if (sig !== this.panelSig) {
      for (const t of this.panelTexts) t.destroy();
      for (const t of this.panelTokens) t.destroy();
      this.panelTexts = this.units.map((u) =>
        makeText(this, 0, 0, u.level > 1 ? `${u.def.name}·${u.level}` : u.def.name, {
          color: hex(C.fg(0)),
        }).setDepth(10),
      );
      this.panelTokens = this.units.map(
        (u) => new HeroToken(this, u.def, 10, 0, { d: 16, charSize: 10, depth: 10.2 }),
      );
      this.panelSig = sig;
    }
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      const y = 52 + i * 26;
      this.panelTokens[i].position(12, y + 11).setLeader(u.isLeader);
      this.panelTexts[i].setPosition(24, y + 2).setColor(u.isLeader ? hex(C.yellow(0)) : hex(C.fg(0)));
      // 血条:像素飞白墨迹横杠(起笔顿锋 + 腰部提笔 + 尾端飞白枯丝)
      drawBrushBar(this.panelGfx, 24, y + 16, 64, 3, u.hp / u.maxHp, C.green(0));
      // 蛇头行显示虚影蓄力条(紧凑 2px 飞白锋芒,关闭向上顿笔以免贴近上方血条)
      if (u.isLeader) {
        const cap = phantomCap(u.stats.range);
        const ratio = Phaser.Math.Clamp(
          (this.phantom.r - PHANTOM_BASE) / Math.max(1, cap - PHANTOM_BASE),
          0,
          1,
        );
        drawBrushBar(this.panelGfx, 24, y + 21, 64, 2, ratio, C.yellow(0), { headPress: false });
      }
    }
    this.drawPhantom();
    this.drawOrbs();
    for (const c of this.constructs) c.draw();
    for (const u of this.units) u.draw();
    for (const e of this.enemies) {
      if (e.alive) e.draw();
    }
    for (const p of this.projectiles) p.draw();
    for (const p of this.enemyProjectiles) p.draw();
    this.drawPull();
    this.fx.draw();
  }

  /** ④ 环绕弹:小蓝珠绕蛇头(位置纯几何,无状态) */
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

  /** 引力渠帅的引力圈 */
  private drawPull(): void {
    this.pullGfx.clear();
    if (!this.pull) return;
    this.pullGfx.lineStyle(2, C.yellow(0), 0.75);
    this.pullGfx.strokeCircle(this.pull.x, this.pull.y, 150);
    const k = 1 - this.pull.t / 1.5;
    this.pullGfx.lineStyle(1, C.yellow(0), 0.5);
    this.pullGfx.strokeCircle(this.pull.x, this.pull.y, 20 + 120 * k);
  }

  /** 羁绊 chips:面板首行,纯"色块+文字"(8px 图标不可辨认已移除);只在集合变化时重建文本 */
  private drawSynergyChips(): void {
    const chips = synergyChips(this.run);
    const sig = chips.map((c) => c.name).join(",");
    if (sig !== this.synSig) {
      for (const t of this.synTexts) t.destroy();
      this.synTexts = chips.map((c) => makeText(this, 0, 0, c.name, { color: hex(c.color) }).setDepth(10));
      this.synSig = sig;
    }
    let x = 6;
    for (const c of chips) {
      const idx = chips.indexOf(c);
      const w = SYNERGY_CHIP_W;
      // 竖排标签形制(2026-12-08):左侧 2px 身份色竖条 + 文字,底板压一层极淡的同色
      // ——比原来的 4×10 色块更像"标签",也跟面板的双线框语汇一致
      this.panelGfx.fillStyle(c.color, 0.1);
      this.panelGfx.fillRect(x, 35, w, 13);
      this.panelGfx.fillStyle(c.color, 1);
      this.panelGfx.fillRect(x, 35, 2, 13);
      this.synTexts[idx].setPosition(x + 5, 36);
      x += w + SYNERGY_CHIP_GAP;
    }
  }

  private step(dt: number): void {
    // 击杀顿帧 / 被动选择:短暂冻结全场(特效照常走)
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.fx.step(dt);
      return;
    }
    if (this.paused) return; // 暂停:全场冻结
    if (this.choosing) {
      this.fx.step(dt);
      return;
    }
    const leader = this.units[0];
    this.wallCd = Math.max(0, this.wallCd - dt);
    for (const u of this.units) {
      u.px = u.x;
      u.py = u.y;
    }
    if (leader) this.stepLeader(leader, dt);
    this.stepFollowers(dt);
    for (const u of this.units) {
      u.hitFlash = Math.max(0, u.hitFlash - dt);
      u.attackFlash = Math.max(0, u.attackFlash - dt);
      u.showHpT = Math.max(0, u.showHpT - dt);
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
      this.divinePunishment();
    }
    // 英雄周期动作(木鹿/沮授/徐庶/糜夫人)
    this.stepHeroPeriodics(dt);
    this.hash.clear();
    for (const e of this.enemies) {
      if (e.alive) this.hash.insert(e.x, e.y, e);
    }
    this.stepEnemies(dt);
    // 本帧若有吞噬,轮换蛇头(多次吞噬也只轮一位)
    if (this.rotatedThisStep) {
      this.rotatedThisStep = false;
      this.rotateHead();
    }
    // ④ 环绕弹与构造体(hash 已重建,索敌/碰撞可用)
    this.orbAngle += dt * 2.5 * this.mods.orbSpeedMult;
    this.stepOrbs();
    this.stepConstructs(dt);
    this.stepProjectiles(dt);
    this.stepEnemyProjectiles(dt);
    this.stepBlasts(dt);
    this.stepDotAreas(dt);
    this.stepDecoy(dt);
    this.stepPull(dt);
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
    const vx = ix * sp + leader.kx;
    const vy = iy * sp + leader.ky;
    const speed = Math.hypot(vx, vy);
    leader.x += vx * dt;
    leader.y += vy * dt;
    stepKnock(leader, dt);
    // 撞墙反馈:闪白 + 轻震(对齐原作,带 0.5s 节流)
    if (this.clampUnit(leader) && this.wallCd <= 0) {
      this.wallCd = 0.5;
      leader.hitFlash = 0.3;
      this.shakeFx(60, 0.003);
      // 台球擦杆(v2.1):带蓄力撞墙 = 浪费一杆,吃自身攻击伤害 + 清零 + 轮换;
      // 等大(未蓄)滑墙是撤退手段,不罚
      if (this.phantom.r > PHANTOM_BASE + 0.5) {
        this.phantom.r = PHANTOM_BASE;
        this.damageUnit(leader, leader.stats.dmg, 0, 0);
        this.rotatedThisStep = true;
        sfx("hit");
      }
    }
    this.path.push({ x: leader.x, y: leader.y });
    // 回旋道具:蛇头转向时按速率发射刺弹(原版 ouroboros_technique_r)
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
          this.world.spawnProjectile(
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
    // 虚影蓄力:移动即蓄、方向无关,碰撞清零(v2);
    // 击退漂移不算蓄力(v2.1);鲁肃光环:全队蓄力 ×chargeAuraMult
    const rBefore = this.phantom.r;
    updatePhantom(
      this.phantom,
      dt,
      { moving: il > 0 && speed > 20, speed },
      leader.stats.attackSpeed * this.mods.chargeAuraMult,
      leader.stats.range,
    );
    // 蓄力到顶瞬间:蛇头金色扩散环提示(撞击满伤就绪)
    if (rBefore < phantomCap(leader.stats.range) && this.phantom.r >= phantomCap(leader.stats.range)) {
      this.fx.chargeFull(leader.x, leader.y);
    }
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
      e.showHpT = Math.max(0, e.showHpT - dt);
      e.orbCd = Math.max(0, e.orbCd - dt);
      // 震慑:眩晕中只吃击退惯性,不索敌不攻击不施法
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
      // randomizer 终局 boss:彩虹变色预兆,能力轮盘独立于接触(原版 enemies.lua:112-140)
      if (e.bossKind === "randomizer") {
        const flicker = this.rng.pick(["green", "purple", "yellow", "blue"] as const);
        e.colorOverride = C[flicker](0);
        e.abilityT = Math.max(0, e.abilityT - dt);
        if (e.abilityT <= 0) {
          e.abilityT = 6;
          this.randomizerAttack(e);
        }
      }
      // 规则③(v4):敌优先攻击蛇身 —— 蛇头是武器只负责撞击输出,蛇身才是血条;
      // 只剩蛇头一人时才咬头。仍取最近的一节,八向移动下蛇身沿轨迹回放,每节都可能接敌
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
        // 幻影诱敌(管辂):附近敌人改朝幻影位置移动(眼睛也看向幻影),脱离真实小队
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
          // wander 抖动:追击途中叠加侧向正弦摆动(对齐原作 steering wander)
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
        // 与追咬目标的接触(供精英/boss 技能判定)
        const contact = l <= e.radius + target.radius;
        // v4.1 伤害层:碰到了就是撞击 —— 每对重叠直接结算,无记忆无滞回。
        // 敌人必被撞退(位置分离 + 冲量都只给敌人),撞退距离走多远、走回来多久
        // 就是天然的"再撞间隔";蛇完全不被撞退
        for (const u of this.units) {
          if (!circleOverlap(e.x, e.y, e.radius, u.x, u.y, u.radius)) continue;
          const ux = u.x - e.x;
          const uy = u.y - e.y;
          const ul = Math.hypot(ux, uy) || 1;
          // 撞击速度:我方这一帧朝敌人的法向速度(操控撞击的"速度"输入)
          const approach = Math.max(0, -(((u.x - u.px) * ux + (u.y - u.py) * uy) / ul) / dt);
          if (u.isLeader) {
            // 规则②:蛇头撞谁谁掉血,蓄力放大伤害与撞退,蛇头自身不掉血不被弹
            this.resolveHeadRam(u, e, -ux / ul, -uy / ul, approach);
          } else {
            // 规则③:敌咬蛇身 = 一击 + 敌被撞退;方向传 0 = 蛇身不吃击退
            this.damageUnit(u, e.dmg * (e.chargeT > 0 ? 2 : 1), 0, 0);
            impactEnemy(e, u, IMPACT_BASE + approach);
            // 弹开反馈:白闪 + 碎屑 + 闷响,让"弹"在混战里可读
            e.hitFlash = 0.12;
            this.fx.burst(e.x, e.y, e.def.color, 4, 40);
            sfx("bounce");
          }
        }
        if (contact) {
          // 精英/boss 技能(对齐原作 6 精英 + 5 boss,由场景驱动 Enemy 上的参数)
          e.abilityT = Math.max(0, e.abilityT - dt);
          e.chargeCd = Math.max(0, e.chargeCd - dt);
          e.speedBuffT = Math.max(0, e.speedBuffT - dt);
          e.windupT = Math.max(0, e.windupT - dt);
          if (e.variant === "charger") {
            // 头槌贼:充能 0.5s(变白瞪大)→ 0.55s 直线冲锋
            if (e.windupT > 0) {
              if (e.windupT - dt <= 0) {
                e.chargeDx = dx / l;
                e.chargeDy = dy / l;
                e.chargeT = 0.55;
                e.chargeCd = 4.5;
              }
            } else if (e.chargeT > 0) {
              e.chargeT -= dt;
              e.x += e.chargeDx * 230 * dt;
              e.y += e.chargeDy * 230 * dt;
            } else if (e.silenceT <= 0 && e.chargeCd <= 0 && l < 110) {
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
        }
      }
      stepKnock(e, dt);
      // 敌-敌:同一条碰撞规则(分离 + 法线动量交换,质量 ∝ 半径²)。
      // 查询半径必须覆盖"边缘相触"(圆心距可达两倍半径),否则敌人会堆成一坨。
      // 互撞掉血已降级为技能拓展位,基础层纯物理(v4)
      for (const o of this.hash.query(e.x, e.y, e.radius + 16)) {
        if (o === e || !o.alive) continue;
        if (circleOverlap(e.x, e.y, e.radius, o.x, o.y, o.radius)) {
          ballImpact(e, o, 0, BALL_ELASTIC);
        }
      }
      // 撞墙后果:wallSlam 标记(张飞/马超)吃 3 倍;道具系对高速被推的敌人生效
      // (heavy_impact 反冲 / tremor 震波 / fracture 碎裂,原版 enemies.lua:375-408)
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
        if (hasPassive(this.run, "heavy_impact")) {
          this.damageEnemy(e, pushSpd / 25, 0, 0, 0);
          this.fx.hitCircle(cx, cy, 8, C.orange(0));
        }
        if (hasPassive(this.run, "tremor")) {
          for (const o of this.hash.query(cx, cy, 34)) {
            if (o.alive && circleOverlap(cx, cy, 30, o.x, o.y, o.radius)) {
              this.damageEnemy(o, pushSpd / 50, (o.x - cx) / 30 || 0, 0, 60);
            }
          }
          this.fx.hitCircle(cx, cy, 30, C.orange(0));
        }
        if (hasPassive(this.run, "fracture")) {
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            this.world.spawnProjectile(
              cx,
              cy,
              Math.cos(a) * 150,
              Math.sin(a) * 150,
              Math.max(4, pushSpd / 40),
              C.orange(0),
            );
          }
        }
      }
      e.x = cx;
      e.y = cy;
    }
    // 原地移除已死亡标记的敌人(死亡特效已在 damageEnemy 里结算)。
    // 注意必须原地 splice 而不是重新赋值:world.enemies 持有同一数组引用。
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        e.destroy();
        this.enemies.splice(i, 1);
      }
    }
  }

  /** ④ 环绕弹:绕蛇头旋转,接触造成 50%×灵噬 伤害(单敌 0.5s 冷却防机关枪) */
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
      for (const e of this.hash.query(ox, oy, 21)) {
        if (!e.alive || e.orbCd > 0) continue;
        if (circleOverlap(ox, oy, 3, e.x, e.y, e.radius)) {
          e.orbCd = 0.5;
          this.damageEnemy(e, dmg, Math.cos(a), Math.sin(a), 60);
        }
      }
    }
  }

  /** ④ 构造体:天工定时布置炮台;自爆体冲向敌人;寿命尽移除(殉爆在 Construct 内结算) */
  private stepConstructs(dt: number): void {
    const leader = this.units[0];
    if (leader && this.mods.turretInterval > 0) {
      this.turretTimer -= dt;
      if (this.turretTimer <= 0) {
        this.turretTimer = this.mods.turretInterval;
        this.constructs.push(new Construct(this, "turret", leader.x, leader.y, leader.stats.dmg * 0.8, 10));
        this.fx.hitCircle(leader.x, leader.y, 12, C.blue(0));
        sfx("buy");
      }
    }
    for (let i = this.constructs.length - 1; i >= 0; i--) {
      const c = this.constructs[i];
      const res = c.step(this.world, dt, this.mods.rearm, this.mods.constructInstability);
      if (res) {
        if (res === "hit") sfx("hitCrit");
        c.destroy();
        this.constructs.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dt: number): void {
    const alive: Projectile[] = [];
    for (const p of this.projectiles) {
      if (p.opts.homing) this.steerHoming(p, dt);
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
              p.dead = true;
              break;
            }
            // 穿透弹:每个敌人一次飞行只吃一次,穿透次数耗尽才消失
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
      if (!p.dead) alive.push(p);
      else p.destroy();
    }
    this.projectiles = alive;
  }

  /** 追踪弹转向:保持初速,朝最近敌人偏转(献祭匕) */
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
    const f = Math.min(1, dt * 9); // 转向收敛率:太快变直线,太慢打不中
    const nx = p.vx / spd + ((target.x - p.x) / Math.sqrt(best) - p.vx / spd) * f;
    const ny = p.vy / spd + ((target.y - p.y) / Math.sqrt(best) - p.vy / spd) * f;
    const nl = Math.hypot(nx, ny) || 1;
    p.vx = (nx / nl) * spd;
    p.vy = (ny / nl) * spd;
  }

  /** 延时爆点:到点对圆内敌人结算,方向由爆心外推 */
  private stepBlasts(dt: number): void {
    for (const b of this.blasts) b.t -= dt;
    const due = this.blasts.filter((b) => b.t <= 0);
    this.blasts = this.blasts.filter((b) => b.t > 0);
    for (const b of due) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - b.x, e.y - b.y) || 1;
        if (d < b.r + e.radius) {
          this.damageEnemy(e, b.dmg, (e.x - b.x) / d, (e.y - b.y) / d, 100);
        }
      }
      this.fx.hitCircle(b.x, b.y, b.r, C.orange(0));
      this.fx.burst(b.x, b.y, C.orange(0), 12, 90);
      this.shakeFx(70, 0.004);
    }
  }

  /** 持续毒圈(于吉/左慈):每 0.4s 一跳,圈内敌人吃 dps×tick */
  private stepDotAreas(dt: number): void {
    for (const d of this.dots) {
      d.t -= dt;
      d.tickT -= dt;
      if (d.tickT > 0) continue;
      d.tickT = 0.4;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (circleOverlap(d.x, d.y, d.r, e.x, e.y, e.radius)) {
          this.damageEnemy(e, d.dps * 0.4, 0, 0, 0, { silent: true });
        }
      }
      this.fx.hitCircle(d.x, d.y, d.r, C.purple(0));
    }
    this.dots = this.dots.filter((d) => d.t > 0);
  }

  /** 幻影计时与渲染:渐隐的白色虚影圆 */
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
    const alive: EnemyProjectile[] = [];
    for (const p of this.enemyProjectiles) {
      p.step(dt);
      if (!p.dead) {
        for (const u of this.units) {
          if (!u.alive) continue;
          const dx = u.x - p.x;
          const dy = u.y - p.y;
          if (circleOverlap(p.x, p.y, p.radius, u.x, u.y, u.radius)) {
            const d = Math.hypot(dx, dy) || 1;
            this.damageUnit(u, p.dmg, dx / d, dy / d);
            p.dead = true;
            break;
          }
        }
      }
      // 射手弹幕误伤敌人 50%(原版 enemies.lua:1097,source=='shooter' 限定;
      // boss/死亡环弹幕不误伤)。弹消失,伤害静默、不击退(原版 other:hit 无 knock)
      if (!p.dead && p.source) {
        for (const o of this.hash.query(p.x, p.y, p.radius + 20)) {
          if (!o.alive || o === p.source) continue;
          if (circleOverlap(p.x, p.y, p.radius, o.x, o.y, o.radius)) {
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
      if (!p.dead) alive.push(p);
      else p.destroy();
    }
    this.enemyProjectiles = alive;
  }

  /** 引力渠帅:引力圈持续拉扯范围内的武将 */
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
    this.enemyProjectiles.push(new EnemyProjectile(this, x, y, vx, vy, dmg, C.yellow2(0), source));
  }

  /** randomizer 终局 boss:每 6s 随机 爆炸/召唤/力场/加速(原版 enemies.lua:116-140,爆炸改指向玩家) */
  private randomizerAttack(boss: Enemy): void {
    const roll = this.rng.pick(["explode", "swarm", "force", "haste"] as const);
    if (roll === "explode") {
      // 原版语义(enemies.lua:116-123):引爆一只自己的小怪,拒绝玩家击杀收益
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
    this.enemies.push(new Enemy(this, ENEMIES.critter, x, y));
    this.fx.burst(x, y, C.white(-1), 4, 40);
  }

  private stepSpawns(dt: number): void {
    for (const s of this.spawnQueue) s.t -= dt;
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].t <= 0) {
      const s = this.spawnQueue.shift() as PendingSpawn;
      // 原版成长曲线(objects.lua:250-268):hp/dmg/mvspd 按关卡与 NG+ 缩放
      const scale = statScale(this.run.level, this.run.ngPlus, s.def.id === "huangjinBoss");
      // 慑敌/缚时:生成时削减敌人生命与移速
      const enemy = new Enemy(this, s.def, s.x, s.y, scale.hp * (1 - Math.min(0.9, this.mods.enemyHpCut)));
      enemy.dmg = s.def.dmg * scale.dmg;
      enemy.mvspd = s.def.moveSpeed * scale.mvspd * (1 - Math.min(0.9, this.mods.enemySlow));
      if ("variant" in s.def) enemy.variant = (s.def as { variant?: string }).variant;
      if (enemy.variant === "tank") enemy.knockResist = 0.6;
      if (s.def.id === "huangjinBoss") enemy.knockResist = 0.8; // boss 几乎推不动(体型质量外再叠抗性)
      if (s.def.id === "huangjinBoss") {
        // boss 行为按关卡切换:6 疾风 / 12 爆破 / 18 巢主 / 24 引力
        enemy.bossKind =
          (
            { 6: "haste", 12: "bomber", 18: "spawner", 24: "puller", 25: "randomizer" } as Record<
              number,
              string
            >
          )[this.run.level] ?? "haste";
      }
      this.enemies.push(enemy);
      this.fx.burst(s.x, s.y, s.def.color, 6, 50);
    }
    if (this.clearing) return;
    if (this.betweenTimer > 0) {
      this.betweenTimer -= dt;
      return;
    }
    // v2.1 吃吃吃:时限倒数 + 连续刷怪(不设波次,看时限内能吃多少)
    this.roundT -= dt;
    this.updateHud();
    if (this.roundT <= 0) {
      this.endRound();
      return;
    }
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    if (this.enemies.filter((e) => e.alive).length >= 70) {
      this.spawnT = 0.5; // 场面封顶(原作同款上限),稍后再刷
      return;
    }
    this.spawnT = this.spawnInterval();
    this.spawnOne();
  }

  /** 刷怪间隔:随轮次进度从 1.4s 加速到 0.45s;boss 关压力减半 */
  private spawnInterval(): number {
    const p = 1 - this.roundT / this.roundTotal;
    const t = 1.4 - 0.95 * p;
    return isBossLevel(this.run.level) ? t * 2 : t;
  }

  /** 连续刷一只;精英只在轮次后半段混入(v2.1:慢慢开始刷稍大的精英怪) */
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

  /** 时限到:余敌溃散(不计击杀不落金),进结算 */
  private endRound(): void {
    this.spawnQueue = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.dead = true;
      this.fx.burst(e.x, e.y, e.def.color, 5, 40);
    }
    this.levelClear();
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

  /** 玩家来源伤害统一入口:暴击 / 遗志加成 / 汲血 */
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
    if (this.mods.critChance > 0 && Math.random() < this.mods.critChance) {
      crit = true;
      // 刺杀:骑系蛇头暴击走专属倍率(×8/10/12),未暴击普撞减半
      amount *= opts?.assassin ? this.mods.assassinCritMult : this.mods.critMult;
    } else if (opts?.assassin) {
      amount *= 0.5;
    }
    if (opts?.forceCrit) crit = true;
    amount = Math.max(1, Math.round(amount));
    // def 减伤:×100/(100+def)(原版 base_def 25 全体适用,objects.lua:340)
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
    // 命中火花:沿击退方向;暴击换成大爆裂(与普击拉开量级)
    this.fx.spark(e.x, e.y, dirX, dirY, crit ? C.yellow(0) : e.def.color);
    if (crit) {
      sfx("hitCrit");
      this.shakeFx(120, 0.006);
      this.fx.critBurst(e.x, e.y, C.yellow(0));
    } else if (!opts?.silent) {
      sfx("hit");
    }
    // 处决:精英生命线斩杀(对精英即 huangjinElite 系,boss 除外)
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
      e.dead = true;
      // 吃吃吃(v2.1):吃 = 收入,每只 1 金(占位值,平衡期再调)
      this.eaten += 1;
      this.run.gold += 1;
      // 佣兵羁绊:概率额外 +1 金(原版 mercenary 掉金语义折算)
      if (this.mods.goldDropChance > 0 && this.rng.bool(this.mods.goldDropChance)) {
        this.run.gold += 1;
        this.fx.damageText(e.x, e.y - e.def.radius - 12, "金", hex(C.yellow(0)), 1);
      }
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
            this.constructs.push(new Construct(this, "critter", e.x, e.y, e.curseDmg * 0.5, 12));
          }
        } else {
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2;
            this.world.spawnProjectile(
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
      // 潘凤(Corruptor):击杀敌人时放出虫兵(3★ 2 只)
      const pf = this.run.party.find((m) => m.id === "panfeng");
      if (pf) {
        const pu = this.units.find((x) => x.def.id === "panfeng");
        if (pu && pu.alive) {
          for (let k = 0; k < (pf.level >= 3 ? 2 : 1); k++) {
            this.constructs.push(new Construct(this, "critter", e.x, e.y, pu.stats.dmg * 0.5, 12));
          }
        }
      }
      // 张绣(Thief):击杀掉金(3★ +2 金)
      const zx = this.run.party.find((m) => m.id === "zhangxiu");
      if (zx) {
        const gold = zx.level >= 3 ? 2 : 1;
        this.run.gold += gold;
        this.fx.damageText(e.x, e.y - e.def.radius - 20, `+${gold}金`, hex(C.yellow(0)), 1);
        this.updateHud();
      }
      const boss = e.def.id === "huangjinBoss";
      const elite = e.def.id === "huangjinElite";
      if (!opts?.silent) sfx(boss ? "bossDie" : "death");
      this.hitStop = boss ? 0.12 : elite ? 0.09 : 0.045;
      if (boss || elite) this.slowMo(0.4, 0.6);
      this.fx.deathRing(e.x, e.y, C.fg(0));
      this.fx.burst(e.x, e.y, e.def.color, boss ? 40 : elite ? 30 : 18, boss ? 130 : elite ? 110 : 85);
      this.shakeFx(boss ? 250 : elite ? 130 : 70, boss ? 0.01 : elite ? 0.006 : 0.003);
      if (boss) {
        // boss 死亡演出:白闪 + 居中大字 + 深慢动作
        this.cameras.main.flash(180, 250, 245, 220);
        this.popup("渠帅授首", hex(C.red(0)), 155, 3);
        this.slowMo(0.35, 0.9);
        this.unlockAch(ACH.SLAY_BOSS);
      }
      // 精英死亡留场效果:自爆弹幕环 / 巢母分裂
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
      // 幸运:击杀 8% 掉 2 金(原版为攻击标记掉落,简化为击杀判定,金额自定)
      if (hasPassive(this.run, "lucky_strike") && Math.random() < 0.08) {
        this.run.gold += 2;
        this.fx.damageText(e.x, e.y - e.def.radius - 12, "+2金", hex(C.yellow(0)), 2);
        this.updateHud();
      }
      // 献祭匕:射出伤害=死者最大生命的追踪匕首(原版 enemies.lua:646-655 dmg=max_hp)
      if (hasPassive(this.run, "ceremonial_dagger")) {
        const a = this.rng.float(0, Math.PI * 2);
        sfx("shoot");
        this.projectiles.push(
          new Projectile(this, {
            x: e.x + Math.cos(a) * 8,
            y: e.y + Math.sin(a) * 8,
            vx: Math.cos(a) * 250,
            vy: Math.sin(a) * 250,
            dmg: Math.max(1, Math.round(e.maxHp)),
            color: C.red(0),
            homing: true,
            ttl: 4,
          }),
        );
      }
    }
  }

  /** 撞击附加概率道具:震慑(眩晕 2s)/ 冲撞(强力击退) */
  private onRamHitProcs(e: Enemy): void {
    if (this.mods.stunChance > 0 && this.rng.bool(this.mods.stunChance)) {
      e.stunT = 2;
      this.fx.hitCircle(e.x, e.y, 12, C.yellow(0));
    }
    if (this.mods.kineticChance > 0 && this.rng.bool(this.mods.kineticChance)) {
      const d = Math.hypot(e.x - this.units[0].x, e.y - this.units[0].y) || 1;
      knock(
        e,
        (e.x - this.units[0].x) / d,
        (e.y - this.units[0].y) / d,
        knockForce(400, e.radius, this.mods.knockDealtMult, e.knockResist),
      );
      this.fx.streak(e.x, e.y, (e.x - this.units[0].x) / d, (e.y - this.units[0].y) / d, 16, C.orange(0));
    }
  }

  /** 天罚道具:每 5s 对全体敌人造成 10×谋士数 伤害(原版 player.lua:940-961) */
  /** 英雄周期动作(木鹿/沮授/徐庶/糜夫人):按各自冷却自动触发,不依赖撞击 */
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

  /** 神佑(糜夫人 3★):给血量比例最低的武将挂免死标记 */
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

  private divinePunishment(): void {
    if (!hasPassive(this.run, "divine_punishment") || this.strategistCount === 0) return;
    const targets = this.enemies.filter((e) => e.alive);
    if (targets.length === 0) return;
    this.shakeFx(80, 0.004);
    for (const e of targets) {
      this.fx.slash(e.x, e.y - 20, e.x, e.y, C.blue(0));
      this.damageEnemy(e, 10 * this.strategistCount, 0, 0, 0, { silent: true });
    }
  }

  private damageUnit(u: Unit, dmg: number, dirX: number, dirY: number): void {
    if (!u.alive) return;
    // def 减伤(×100/(100+def))与 incomingDmgMult 修饰合并;
    // 硬化 = 原版 +150% defense(def ×2.5,objects.lua buff_def 语义)
    const def = (u.stats.def ?? BASE_DEF) * (this.hardenT > 0 ? 2.5 : 1);
    const amount = Math.max(1, Math.round(dmg * defMitigation(def) * this.mods.incomingDmgMult));
    // 神佑(糜夫人 3★):下一次致死伤害免死并回满
    if (u.blessing && amount >= u.hp) {
      u.blessing = false;
      u.hp = u.maxHp;
      u.hitFlash = 0.12;
      this.fx.damageText(u.x, u.y - 12, "神佑!", hex(C.yellow(0)), 2);
      sfx("heal");
      return;
    }
    u.hp -= amount;
    u.hitFlash = 0.12;
    u.showHpT = 2;
    // 貂蝉光环:受伤的一部分转化为治疗(不溢出)
    if (this.mods.healOnHurtPct > 0 && u.hp > 0) {
      const heal = Math.round(amount * this.mods.healOnHurtPct);
      if (heal > 0) u.hp = Math.min(u.maxHp, u.hp + heal);
    }
    knock(u, dirX, dirY, 40 * (1 - this.mods.knockResist));
    this.fx.damageText(u.x, u.y - 10, String(amount), hex(C.red(0)));
    // 分担:我方受击时全体敌人吃同额比例伤害(原版 crucio)
    if (this.mods.shareDmgPct > 0) {
      for (const e of this.enemies) {
        if (e.alive) this.damageEnemy(e, amount * this.mods.shareDmgPct, 0, 0, 0, { silent: true });
      }
    }
    // 受击反应道具:豪猪术(8 向刺弹)/ 动力炸弹(震开周围敌人)
    if (hasPassive(this.run, "porcupine_technique")) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        this.world.spawnProjectile(
          u.x,
          u.y,
          Math.cos(a) * 180,
          Math.sin(a) * 180,
          u.stats.dmg,
          u.def.color,
          undefined,
          2,
        );
      }
    }
    if (hasPassive(this.run, "kinetic_bomb")) {
      for (const e of this.hash.query(u.x, u.y, 104)) {
        if (!e.alive) continue;
        if (circleOverlap(u.x, u.y, 96, e.x, e.y, e.radius)) {
          const d = Math.hypot(e.x - u.x, e.y - u.y) || 1;
          knock(e, (e.x - u.x) / d, (e.y - u.y) / d, 150);
        }
      }
      this.fx.hitCircle(u.x, u.y, 96, C.blue(0));
    }
    sfx("hit");
    this.shakeFx(60, 0.004);
    if (u.hp <= 0) {
      sfx("death");
      this.slowMo(0.3, 0.9); // 玩家单位阵亡全场慢动作(对齐原作 slow(0.25,1))
      this.fx.burst(u.x, u.y, u.def.color, 16, 90);
      u.destroy();
      const idx = this.units.indexOf(u);
      if (idx >= 0) this.units.splice(idx, 1);
      this.deaths += 1;
      this.empowerMult = 1 + this.deaths * this.mods.deathEmpower;
      // 硬化:阵亡后 3 秒我方减伤窗口
      if (hasPassive(this.run, "hardening")) {
        this.hardenT = 3;
        this.fx.hitCircle(this.units[0]?.x ?? u.x, this.units[0]?.y ?? u.y, 14, C.white(-1));
      }
      // 背水:只剩最后一名武将时回满血 + 全属性 20%(每次阵容只触发一次)
      if (!this.lastStandApplied && this.units.length === 1 && hasPassive(this.run, "last_stand")) {
        this.lastStandApplied = true;
        const last = this.units[0];
        last.hp = last.maxHp;
        last.stats.dmg *= 1.2;
        last.stats.attackSpeed *= 1.2;
        last.stats.moveSpeed *= 1.2;
        this.message("背水一战!", hex(C.yellow(0)));
        this.fx.hitCircle(last.x, last.y, 18, C.yellow(0));
      }
      if (idx === 0 && this.units[0]) {
        this.units[0].isLeader = true;
        this.message(`${this.units[0].def.name} 接管蛇首`, hex(C.fgAlt(0)));
      } else {
        this.message(`${u.def.name} 阵亡`, hex(C.red(0)));
      }
    }
  }

  /** 轮换蛇头:吞噬后队首移到队尾,下一位顶上(面板/跟随槽位自动随数组顺序更新) */
  private rotateHead(): void {
    if (this.units.length < 2) return;
    const head = this.units.shift() as Unit;
    head.isLeader = false;
    this.units.push(head);
    this.units[0].isLeader = true;
    this.panelSig = ""; // 强制面板按新顺序重建
    sfx("ui");
  }

  /**
   * v5 蛇头撞击:撞谁谁掉血;蛇头自身不掉血不被弹(操控体,冲量只给敌人)。
   * 轮换条件 = 撞过(v5,canOverpower:虚影 ≥ 敌体型):撞过才清零蓄力并轮换;
   * 撞不过 → 蛇头不换、蓄力保留继续长大,上限也撞不过的靠带蓄力撞墙换头(自伤代价)。
   * 撞退 = (撞退数值 + 撞击速度 approach) × 蓄力倍率 ÷ 线性体型(半径/6):
   * boss 顶得动但顶不多,满蓄高速撞击能把 boss 推出一个身位。
   * (hitX, hitY) = 蛇头指向敌人的单位向量。
   */
  private resolveHeadRam(head: Unit, e: Enemy, hitX: number, hitY: number, approach: number): void {
    const impactR = this.phantom.r;
    const wasBig = impactR > PHANTOM_BASE + 0.5;
    const overpowered = canOverpower(impactR, e.radius);
    if (overpowered) {
      // 撞过:蓄力清零(清零即攻击冷却)+ 轮换蛇头
      this.phantom.r = PHANTOM_BASE;
      this.rotatedThisStep = true;
    }
    // 刺杀道具:骑系蛇头的撞击走刺客结算(普撞减半,暴击 ×8/10/12)
    const assassin = this.mods.assassinCritMult > 0 && head.def.classes.includes("cavalry");
    // 英雄专属倍率/暴击(廖化 ×2 / 吕布暴击,def.ramMult / def.ramCrit)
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
    // force=0:击退统一由下方 impactEnemy 结算,damageEnemy 不再自带 knockForce
    this.damageEnemy(e, dealt, hitX, hitY, 0, { assassin, forceCrit: heroCrit });
    this.onRamHitProcs(e);
    // 撞退:蛇不会被撞退,冲量只给敌人;线性体型 —— boss 不再完全撞不动
    impactEnemy(e, head, (KNOCK_BASE + approach) * mult * this.mods.knockDealtMult);
    sfx(wasBig ? "hitCrit" : "hit");
    this.shakeFx(wasBig ? 90 : 45, wasBig ? 0.005 : 0.003);
    // 轮换已按"撞过"门控(见方法头注释);v2.1 的无条件轮换退役
    // 撞击特效:每次碰撞都触发,倍率 = 蓄力倍率(华佗治疗同规则,见设计稿"统一底层")
    this.triggerRamEffect(head, e, hitX, hitY, impactR, mult, heroCrit);
    // 死士:吞噬级撞击(撞过:虚影 ≥ 敌半径)放出自爆体,从撞击点冲向下一个目标
    if (overpowered && this.mods.bombCountPerRam > 0) {
      for (let k = 0; k < this.mods.bombCountPerRam; k++) {
        const a = this.rng.float(0, Math.PI * 2);
        this.constructs.push(
          new Construct(this, "bomb", e.x + Math.cos(a) * 6, e.y + Math.sin(a) * 6, head.stats.dmg * 0.8, 6),
        );
      }
    }
  }

  /** 蛇头武将的撞击特效(交换本体伤害已在 resolveHeadExchange 中结算) */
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

  /** 暂停浮层(原版 ESC 暂停,main.lua:1844-1862):继续 / 快捷开关 / 回主菜单 */
  private togglePause(): void {
    sfx("ui");
    this.paused = !this.paused;
    this.rebuildPause();
  }

  private rebuildPause(): void {
    for (const t of this.pauseTexts) t.destroy();
    this.pauseTexts = [];
    this.drawPause();
    if (!this.paused) return;
    this.pauseTexts.push(
      makeText(this, 320, 122, "已 暂 停", { color: hex(C.fg(0)) })
        .setOrigin(0.5)
        .setScale(2)
        .setDepth(31),
    );
    const rows: { label: string; value: string; color: number; y: number }[] = [
      {
        label: "震屏",
        value: settings.screenShake ? "开" : "关",
        color: settings.screenShake ? C.green(0) : C.red(0),
        y: PAUSE_ROWS[0],
      },
      {
        label: "伤害数字",
        value: settings.damageNumbers ? "开" : "关",
        color: settings.damageNumbers ? C.green(0) : C.red(0),
        y: PAUSE_ROWS[1],
      },
      {
        label: "静音",
        value: settings.muted ? "开" : "关",
        color: settings.muted ? C.red(0) : C.green(0),
        y: PAUSE_ROWS[2],
      },
    ];
    for (const row of rows) {
      this.pauseTexts.push(makeText(this, 190, row.y, row.label, { color: hex(C.fg(0)) }).setDepth(31));
      this.pauseTexts.push(
        makeText(this, 450, row.y, row.value, { color: hex(row.color) })
          .setOrigin(1, 0)
          .setDepth(31),
      );
    }
    this.pauseTexts.push(
      makeText(this, 320, 224, "继 续 [ESC/Start]", { color: hex(C.yellow(0)) })
        .setOrigin(0.5)
        .setDepth(31),
    );
    this.pauseTexts.push(
      makeText(this, 320, 246, "回主菜单", { color: hex(C.fgAlt(0)) })
        .setOrigin(0.5)
        .setDepth(31),
    );
  }

  private drawPause(): void {
    const g = this.pauseGfx;
    g.clear();
    if (!this.paused) return;
    g.fillStyle(0x000000, 0.74);
    g.fillRect(0, 0, VIEW.W, VIEW.H);
    drawPanel(g, 160, 105, 320, 160, { modal: true, borderAlpha: 0.55 });
    // 三个快捷开关的可点区域下划线(行 y+13,与行文字同一常量派生)
    g.lineStyle(1, UI.color.border, 0.3);
    for (const ry of PAUSE_ROWS) g.lineBetween(180, ry + 13, 460, ry + 13);
  }

  private handlePauseClick(x: number, y: number): void {
    const inPanel = x >= 160 && x <= 480;
    const row = inPanel ? PAUSE_ROWS.findIndex((ry) => y >= ry - 6 && y <= ry + 16) : -1;
    if (row === 0) {
      settings.screenShake = !settings.screenShake;
      saveSettings();
      sfx("ui");
      this.rebuildPause();
      return;
    }
    if (row === 1) {
      settings.damageNumbers = !settings.damageNumbers;
      saveSettings();
      sfx("ui");
      this.rebuildPause();
      return;
    }
    if (row === 2) {
      toggleMuted();
      sfx("ui");
      this.updateHud();
      this.rebuildPause();
      return;
    }
    if (x >= 200 && x <= 440 && y >= 240 && y <= 262) {
      this.paused = false;
      this.pauseGfx.clear();
      for (const t of this.pauseTexts) t.destroy();
      this.pauseTexts = [];
      platform.saveRun(this.run);
      circleTransition(this, VIEW_CENTER.x, VIEW_CENTER.y, () => this.scene.start("menu"));
    }
  }

  /** 虚影渲染:蛇头周围的半透明判定圈,只在蓄力后可见 */
  private drawPhantom(): void {
    const g = this.phantomGfx;
    g.clear();
    const head = this.units[0];
    if (!head || this.gameOver || this.choosing) return;
    if (this.phantom.r <= PHANTOM_BASE + 0.5) return;
    g.fillStyle(head.def.color, 0.15);
    g.fillCircle(head.x, head.y, this.phantom.r);
    g.lineStyle(1, head.def.color, 0.55);
    g.strokeCircle(head.x, head.y, this.phantom.r);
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

  /** 全局慢动作:amount 为冻结比例,dur 秒后线性恢复 */
  private slowMo(amount: number, dur: number): void {
    this.slowAmount = amount;
    this.slowT = dur;
  }

  /** 震屏统一入口,设置里可关 */
  private shakeFx(duration: number, intensity: number): void {
    if (settings.screenShake) this.cameras.main.shake(duration, intensity);
  }

  /** 居中大字弹出(结算/演出用):轻微放大后渐隐 */
  private popup(text: string, color: string, y: number, scale: number): void {
    const t = makeText(this, 320, y, text, { color }).setOrigin(0.5).setDepth(21).setScale(scale);
    this.tweens.add({
      targets: t,
      scale: scale * 1.12,
      duration: 120,
      yoyo: true,
      ease: "Quad.Out",
    });
    this.tweens.add({ targets: t, alpha: 0, delay: 1100, duration: 400, onComplete: () => t.destroy() });
  }

  /** 成就:本地记录去重 → 首次解锁播 toast;Steam 侧每次都转发(activate 幂等,跨环境对账) */
  private unlockAch(id: AchievementId): void {
    const fresh = recordAchievementUnlocked(id);
    platform.unlockAchievement(id);
    if (fresh) this.achToast(id);
  }

  /** 成就解锁 toast:顶部居中淡入淡出,同帧多枚错位堆叠 */
  private achToast(id: AchievementId): void {
    const y = 10 + this.achToasts * 14;
    this.achToasts++;
    const t = makeText(this, 320, y, `成就解锁 · ${ACH_DEFS[id].name}`, { color: hex(C.yellow(0)) })
      .setOrigin(0.5)
      .setDepth(31)
      .setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, y: y + 3, duration: 250, ease: "Quad.Out" });
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 2200,
      duration: 400,
      onComplete: () => {
        t.destroy();
        this.achToasts--;
      },
    });
  }

  /** 过关结算:三段错峰弹字(克复 → 金币 → 商店经验),之后接被动/转场 */
  private levelClear(): void {
    this.clearing = true;
    const [lo, hi] = goldGainedFor(this.run.level);
    const income = Math.round(this.rng.int(lo, hi) * this.mods.goldGainMult);
    const interest = interestOf(this.run.gold, this.mods.interestCapBonus);
    this.run.gold += income + interest;
    let xpGain = 1;
    if (hasPassive(this.run, "junshi")) xpGain += 1;
    if (this.run.level % 2 === 0) addShopXp(this.run, xpGain);
    this.updateHud();
    sfx("coin");
    this.popup(`第 ${this.run.level} 关 克复`, hex(C.yellow(0)), 157, 2);
    this.unlockAch(ACH.FIRST_CLEAR);
    if (this.run.level >= 10) this.unlockAch(ACH.REACH_10);
    this.time.delayedCall(650, () => {
      sfx("coin");
      this.popup(`金币 +${income}${interest > 0 ? ` · 利息 +${interest}` : ""}`, hex(C.yellow(0)), 191, 1);
    });
    this.time.delayedCall(1300, () => {
      if (xpGain > 0) {
        sfx("ui");
        this.popup(`商店经验 +${xpGain}`, hex(C.blue(0)), 215, 1);
      }
    });
    const won = this.run.level >= LEVELS_PER_LOOP;
    const pickAfter = this.run.level % 3 === 0 && this.run.passives.length < 8;
    this.time.delayedCall(2400, () => {
      if (pickAfter) {
        this.openPassivePick();
      } else {
        this.advanceAfterClear(won);
      }
    });
  }

  private advanceAfterClear(won: boolean): void {
    if (won) {
      this.run.ngPlus += 1;
      this.run.level = 1;
      const ng = this.run.ngPlus;
      this.unlockAch(ACH.CLEAR_GAME);
      const t = makeText(this, 320, 155, "通 关", { color: hex(C.yellow(0)) })
        .setOrigin(0.5)
        .setScale(3)
        .setDepth(21);
      this.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 500 });
      this.message(`进入周目 NG+${ng} · 队伍上限 ${Math.min(7 + ng, 12)}`, hex(C.yellow(0)), 195);
      this.time.delayedCall(1900, () => {
        platform.saveRun(this.run);
        circleTransition(this, VIEW_CENTER.x, VIEW_CENTER.y, () => this.scene.start("shop"));
      });
    } else {
      this.run.level += 1;
      platform.saveRun(this.run);
      circleTransition(this, VIEW_CENTER.x, VIEW_CENTER.y, () => this.scene.start("shop"));
    }
  }

  /** 被动 4 选 1:暂停全场,点击或 1-4 选,R 重掷(5 金) */
  private openPassivePick(): void {
    this.choosing = true;
    this.choices = drawPassives(this.run, 4, this.rng);
    sfx("starup");
    this.choiceGfx.setVisible(true);
    this.rebuildChoiceUi();
    const hint = makeText(this, 320, 285, "点击或按 1-4 选择 · R 重掷 [5金]", {
      color: hex(C.fgAlt(0)),
    })
      .setOrigin(0.5)
      .setDepth(31);
    this.time.delayedCall(2400, () => hint.destroy());
  }

  private rebuildChoiceUi(): void {
    for (const t of this.choiceTexts) t.destroy();
    this.choiceTexts = [];
    const title = makeText(this, 320, 105, "军 师 锦 囊", { color: hex(C.yellow(0)) })
      .setOrigin(0.5)
      .setScale(2)
      .setDepth(31);
    this.choiceTexts.push(title);
    this.choices.forEach((p, i) => {
      const cx = 95 + i * 150;
      this.choiceTexts.push(
        makeText(this, cx, 165, p.name, { color: hex(C.green(0)) })
          .setOrigin(0.5)
          .setDepth(31)
          .setScale(2),
      );
      this.choiceTexts.push(
        makeText(this, cx, 192, p.desc, { color: hex(C.fg(0)) })
          .setOrigin(0.5)
          .setDepth(31),
      );
      wrapText(this.choiceTexts[this.choiceTexts.length - 1], 108);
      this.choiceTexts.push(
        makeText(this, cx, 220, String(i + 1), { color: hex(C.fgAlt(0)) })
          .setOrigin(0.5)
          .setDepth(31),
      );
    });
    this.choiceTexts.push(
      makeText(this, 320, 246, `重掷 [5金]  (R)`, { color: hex(C.yellow(0)) })
        .setOrigin(0.5)
        .setDepth(31),
    );
  }

  private pickPassive(i: number): void {
    const p = this.choices[i];
    if (!p) return;
    this.run.passives.push({ id: p.id, level: 1 });
    this.mods = computeMods(this.run); // 新被动立即生效
    this.endChoice();
    this.flashPassiveGot(p.name);
  }

  private endChoice(): void {
    this.choosing = false;
    this.choiceGfx.setVisible(false).clear();
    for (const t of this.choiceTexts) t.destroy();
    this.choiceTexts = [];
  }

  private rerollPassives(): void {
    if (this.run.gold < 5) {
      this.flashPassiveMsg("金币不足");
      return;
    }
    this.run.gold -= 5;
    this.choices = drawPassives(this.run, 4, this.rng);
    this.rebuildChoiceUi();
  }

  private flashPassiveGot(name: string): void {
    const t = makeText(this, 320, 165, `锦囊:${name}`, { color: hex(C.green(0)) })
      .setOrigin(0.5)
      .setDepth(31)
      .setScale(2);
    this.tweens.add({ targets: t, alpha: 0, delay: 800, duration: 400, onComplete: () => t.destroy() });
    this.time.delayedCall(700, () => this.advanceAfterClear(this.run.level >= LEVELS_PER_LOOP));
  }

  private flashPassiveMsg(text: string): void {
    const t = makeText(this, 320, 241, text, { color: hex(C.red(0)) })
      .setOrigin(0.5)
      .setDepth(31);
    this.tweens.add({ targets: t, alpha: 0, delay: 600, duration: 300, onComplete: () => t.destroy() });
  }

  private drawPassiveOverlay(): void {
    this.choiceGfx.clear();
    this.choiceGfx.fillStyle(0x000000, 0.76);
    this.choiceGfx.fillRect(0, 0, VIEW.W, VIEW.H);
    const hot = this.hoverChoice;
    this.choices.forEach((_p, i) => {
      const cx = CHOICE.cx0 + i * CHOICE.gap;
      const hov = hot === i;
      const x = cx - CHOICE.w / 2;
      this.choiceGfx.fillStyle(hov ? UI.color.cardBgHover : UI.color.cardBg, 1);
      this.choiceGfx.fillRoundedRect(x, CHOICE.y, CHOICE.w, CHOICE.h, UI.card.radius);
      this.choiceGfx.lineStyle(1, hov ? C.gold(3) : UI.color.border, hov ? 1 : 0.55);
      this.choiceGfx.strokeRoundedRect(x, CHOICE.y, CHOICE.w, CHOICE.h, UI.card.radius);
      this.choiceGfx.lineStyle(1, UI.color.border, UI.panel.insetAlpha);
      this.choiceGfx.strokeRect(x + 2, CHOICE.y + 2, CHOICE.w - 4, CHOICE.h - 4);
    });
  }

  private hoverChoice = -1;

  private addUnit(def: CharacterDef, x: number, y: number, level: 1 | 2 | 3 = 1): void {
    this.units.push(new Unit(this, def, x, y, level, this.mods));
  }

  private clampUnit(u: Unit): boolean {
    const nx = Phaser.Math.Clamp(u.x, MARGIN + UNIT_RADIUS, VIEW.W - MARGIN - UNIT_RADIUS);
    const ny = Phaser.Math.Clamp(u.y, MARGIN + UNIT_RADIUS, VIEW.H - MARGIN - UNIT_RADIUS);
    const hit = nx !== u.x || ny !== u.y;
    u.x = nx;
    u.y = ny;
    return hit;
  }

  private message(text: string, color: string, y = 26): void {
    const t = makeText(this, 320, y, text, { color }).setOrigin(0.5, 0.5).setDepth(10);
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
    const secs = Math.max(0, Math.ceil(this.roundT));
    this.hudWave.setText(`第 ${this.run.level} 关 · 剩 ${secs}s · 吃 ${this.eaten}`);
    this.hudGold.setText(`金币 ${this.run.gold}${settings.muted ? " · 已静音" : ""}`);
  }

  private endGame(): void {
    this.gameOver = true;
    // 全灭也保留成就记录(saveProgress 是整写,漏字段会丢成就)
    const prev = platform.loadProgress();
    const best = Math.max(prev?.bestWave ?? 0, this.run.level);
    platform.saveProgress({ bestWave: best, achievements: prev?.achievements });
    platform.clearRun();
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(UI.color.modalBg, UI.panel.alphaModal);
    g.fillRect(0, 0, VIEW.W, VIEW.H);
    makeText(this, 320, 145, "全 灭", { color: hex(C.fg(0)) })
      .setOrigin(0.5)
      .setScale(3)
      .setDepth(21);
    makeText(this, 320, 185, `倒在第 ${this.run.level} 关 · 金币 ${this.run.gold}`, {
      color: hex(C.fg(0)),
    })
      .setOrigin(0.5)
      .setDepth(21);
    makeText(this, 320, 201, `历史最远 第 ${best} 关`, { color: hex(C.fgAlt(0)) })
      .setOrigin(0.5)
      .setDepth(21);
    makeText(this, 320, 229, "按 R 重新开始", { color: hex(C.yellow(0)) })
      .setOrigin(0.5)
      .setDepth(21);
  }

  private drawBackground(): void {
    drawBoardBackground(this);
  }
}
