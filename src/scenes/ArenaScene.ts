import Phaser from "phaser";
import { C, hex } from "../content/sanguo/palette";
import { PASSIVES } from "../content/sanguo/passives";
import { LEVELS_PER_LOOP, goldGainedFor, isBossLevel } from "../content/sanguo/tables";
import { type RunState, addShopXp, freshRun, interestOf } from "../core/economy";
import { drawPassives } from "../core/items";
import { session } from "../core/session";
import { ScreenShake } from "../core/shake";
import { VIEW_CENTER } from "../core/view";
import { ArenaHud } from "../game/arena/ArenaHud";
import { CombatSim, type MoveInput } from "../game/arena/CombatSim";
import { PassivePickOverlay } from "../game/arena/PassivePickOverlay";
import { PauseOverlay } from "../game/arena/PauseOverlay";
import { PerfHud } from "../game/arena/PerfHud";
import { sfx, toggleMuted } from "../game/audio";
import { drawBoardBackground } from "../game/background";
import { GamepadNav } from "../game/gamepad";
import { makeText } from "../game/text";
import { circleReveal, circleTransition } from "../game/transition";
import { platform } from "../platform";
import { ACH, type AchievementId, recordAchievementUnlocked } from "../platform/achievements";
import { settings } from "../platform/settings";

const FIXED = 1 / 60;

/** 战斗场景互斥阶段(取代旧版 paused/choosing/clearing/gameOver 4 布尔组合) */
export type ArenaPhase = "playing" | "paused" | "choosing" | "clearing" | "gameover";

/** 战斗场景:负责生命周期、输入采集、ArenaPhase 状态流转与子模块协调 */
export class ArenaScene extends Phaser.Scene {
  private run!: RunState;
  private phase: ArenaPhase = "playing";
  private sim!: CombatSim;
  private hud!: ArenaHud;
  private pauseUi!: PauseOverlay;
  private choiceUi!: PassivePickOverlay;
  private perfHud: PerfHud | null = null;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private pauseNav = new GamepadNav();
  private shake = new ScreenShake(8, 1.6);

  private acc = 0;
  private hitStop = 0;
  private slowAmount = 1;
  private slowT = 0;

  constructor() {
    super("arena");
  }

  create(): void {
    this.run = session.run ?? freshRun();
    platform.setRichPresence(`征战 · 第 ${this.run.level} 关`);
    this.phase = "playing";
    this.acc = 0;
    this.hitStop = 0;
    this.slowAmount = 1;
    this.slowT = 0;
    this.pauseNav = new GamepadNav();
    this.shake.reset();
    this.cameras.main.setScroll(0, 0);

    drawBoardBackground(this);
    this.hud = new ArenaHud(this);
    this.perfHud = PerfHud.isEnabled() ? new PerfHud(this) : null;
    this.pauseUi = new PauseOverlay(this, {
      onResume: () => this.setPaused(false),
      onReturnMenu: () => {
        this.phase = "clearing";
        platform.saveRun(this.run);
        circleTransition(this, VIEW_CENTER.x, VIEW_CENTER.y, () => this.scene.start("menu"));
      },
      onSettingsChanged: () => this.hud.updateTop(this.run, this.sim.roundT, this.sim.eaten),
    });
    this.choiceUi = new PassivePickOverlay(this);

    this.sim = new CombatSim(this, this.run, {
      onHudDirty: () => this.hud.updateTop(this.run, this.sim.roundT, this.sim.eaten),
      onPanelDirty: () => this.hud.markPanelDirty(),
      onShake: (trauma) => this.shakeFx(trauma),
      onSlowMo: (amount, dur) => this.slowMo(amount, dur),
      onHitStop: (dur) => {
        this.hitStop = Math.max(this.hitStop, dur);
      },
      onBossFlash: () => this.cameras.main.flash(180, 250, 245, 220),
      onPopup: (text, color, y, scale) => this.hud.popup(text, color, y, scale),
      onMessage: (text, color, y) => this.hud.message(text, color, y),
      onUnlockAch: (id) => this.unlockAch(id),
      onRoundEnd: () => this.levelClear(),
      onGameOver: () => this.endGame(),
    });

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.phase === "paused") {
        this.pauseUi.handleClick(p.x, p.y);
        return;
      }
      if (this.phase === "choosing" && p.leftButtonDown()) {
        const idx = this.choiceUi.hitIndex(p.x, p.y);
        if (idx >= 0) this.pickPassive(idx);
      }
    });

    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,R,ONE,TWO,THREE,FOUR,ESC,P,M") as Record<
        string,
        Phaser.Input.Keyboard.Key
      >;
    }

    // 开场 3-2-1 倒计时
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 700, () => {
        if (this.phase !== "playing") return;
        const t = makeText(this, 320, 165, String(3 - i), { color: hex(C.fg(0)) })
          .setOrigin(0.5)
          .setScale(3)
          .setDepth(21);
        this.tweens.add({ targets: t, alpha: 0, duration: 620, onComplete: () => t.destroy() });
      });
    }

    this.hud.message(`第 ${this.run.level} 关${isBossLevel(this.run.level) ? " · 头目" : ""}`, hex(C.fg(0)));
    this.hud.updateTop(this.run, this.sim.roundT, this.sim.eaten);
    circleReveal(this, VIEW_CENTER.x, VIEW_CENTER.y);
  }

  update(_time: number, delta: number): void {
    const pausePad = this.input.gamepad?.getPad(0) ?? null;
    if (
      (this.phase === "playing" || this.phase === "paused") &&
      (Phaser.Input.Keyboard.JustDown(this.keys.ESC) ||
        Phaser.Input.Keyboard.JustDown(this.keys.P) ||
        this.pauseNav.pressed(pausePad, 9))
    ) {
      sfx("ui");
      this.setPaused(this.phase !== "paused");
    }

    if (this.keys.M && Phaser.Input.Keyboard.JustDown(this.keys.M)) {
      const m = toggleMuted();
      this.hud.message(m ? "已静音" : "取消静音", hex(m ? C.red(0) : C.fgAlt(0)));
      this.hud.updateTop(this.run, this.sim.roundT, this.sim.eaten);
      if (this.phase === "paused") this.pauseUi.rebuild();
    }

    this.pauseUi.draw();

    if (this.phase === "gameover") {
      if (Phaser.Input.Keyboard.JustDown(this.keys.R)) {
        platform.clearRun();
        session.run = freshRun();
        this.scene.start("shop");
      }
      return;
    }

    const eff = delta / 1000;
    if (this.slowT > 0) {
      this.slowT -= eff;
      if (this.slowT <= 0) this.slowAmount = 1;
    } else if (this.slowAmount < 1) {
      this.slowAmount = Math.min(1, this.slowAmount + eff * 1.5);
    }

    const t0 = this.perfHud ? performance.now() : 0;
    this.acc = Math.min(this.acc + eff * this.slowAmount, 0.25);
    const move = this.sampleMoveInput();
    while (this.acc >= FIXED) {
      this.stepFixed(FIXED, move);
      this.acc -= FIXED;
    }
    const t1 = this.perfHud ? performance.now() : 0;

    if (this.phase === "playing" || this.phase === "clearing") {
      if (settings.screenShake) {
        const off = this.shake.step(eff);
        this.cameras.main.setScroll(off.x, off.y);
      } else {
        this.shake.reset();
        this.cameras.main.setScroll(0, 0);
      }
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    if (this.phase === "choosing") {
      const p = this.input.activePointer;
      this.choiceUi.updateHover(p.x, p.y);
      if (this.keys) {
        if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.pickPassive(0);
        if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.pickPassive(1);
        if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.pickPassive(2);
        if (Phaser.Input.Keyboard.JustDown(this.keys.FOUR)) this.pickPassive(3);
        if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.rerollPassives();
      }
      this.choiceUi.draw();
      return;
    }

    this.hud.drawPanel(this.run, this.sim.units, this.sim.phantom.r);
    this.sim.draw(this.phase === "playing" || this.phase === "clearing");
    if (this.perfHud) {
      const t2 = performance.now();
      this.perfHud.record(eff, t1 - t0, t2 - t1, this.sim.enemyCount, this.sim.projectileCount);
    }
  }

  private stepFixed(dt: number, move: MoveInput): void {
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.sim.stepFx(dt);
      return;
    }
    if (this.phase === "paused" || this.phase === "gameover") return;
    if (this.phase === "choosing") {
      this.sim.stepFx(dt);
      return;
    }
    this.sim.step(dt, move, this.phase === "clearing");
  }

  private sampleMoveInput(): MoveInput {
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
    return { ix, iy };
  }

  private setPaused(paused: boolean): void {
    this.phase = paused ? "paused" : "playing";
    if (paused) {
      this.shake.reset();
      this.cameras.main.setScroll(0, 0);
      this.pauseUi.open();
    } else {
      this.pauseUi.close();
    }
  }

  private slowMo(amount: number, dur: number): void {
    this.slowAmount = amount;
    this.slowT = dur;
  }

  private shakeFx(trauma: number): void {
    if (settings.screenShake) this.shake.add(trauma);
  }

  private unlockAch(id: AchievementId): void {
    const fresh = recordAchievementUnlocked(id);
    platform.unlockAchievement(id);
    if (fresh) this.hud.achToast(id);
  }

  private levelClear(): void {
    if (this.phase === "clearing" || this.phase === "gameover") return;
    this.phase = "clearing";
    const [lo, hi] = goldGainedFor(this.run.level);
    const income = Math.round(this.sim.rng.int(lo, hi) * this.sim.mods.goldGainMult);
    const interest = interestOf(this.run.gold, this.sim.mods.interestCapBonus);
    this.run.gold += income + interest;
    const xpGain = 1 + this.sim.mods.shopXpBonus;
    if (this.run.level % 2 === 0) addShopXp(this.run, xpGain);
    this.hud.updateTop(this.run, this.sim.roundT, this.sim.eaten);
    sfx("coin");
    this.hud.popup(`第 ${this.run.level} 关 克复`, hex(C.yellow(0)), 157, 2);
    this.unlockAch(ACH.FIRST_CLEAR);
    if (this.run.level >= 10) this.unlockAch(ACH.REACH_10);
    this.time.delayedCall(650, () => {
      sfx("coin");
      this.hud.popup(
        `金币 +${income}${interest > 0 ? ` · 利息 +${interest}` : ""}`,
        hex(C.yellow(0)),
        191,
        1,
      );
    });
    this.time.delayedCall(1300, () => {
      if (xpGain > 0) {
        sfx("ui");
        this.hud.popup(`商店经验 +${xpGain}`, hex(C.blue(0)), 215, 1);
      }
    });
    const won = this.run.level >= LEVELS_PER_LOOP;
    const pickAfter = this.run.level % 3 === 0 && this.run.passives.length < 8;
    this.time.delayedCall(2400, () => {
      if (pickAfter) this.openPassivePick();
      else this.advanceAfterClear(won);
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
      this.hud.message(`进入周目 NG+${ng} · 队伍上限 ${Math.min(7 + ng, 12)}`, hex(C.yellow(0)), 195);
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

  private openPassivePick(): void {
    this.phase = "choosing";
    this.shake.reset();
    this.cameras.main.setScroll(0, 0);
    const picks = drawPassives(this.run, PASSIVES, 4, this.sim.rng);
    sfx("starup");
    this.choiceUi.open(picks);
  }

  private pickPassive(i: number): void {
    const p = this.choiceUi.activeChoices[i];
    if (!p) return;
    this.run.passives.push({ id: p.id, level: 1 });
    this.sim.refreshMods();
    this.hud.markSynergyDirty();
    this.phase = "clearing";
    this.choiceUi.close();
    this.choiceUi.flashGot(p.name, () => this.advanceAfterClear(this.run.level >= LEVELS_PER_LOOP));
  }

  private rerollPassives(): void {
    if (this.run.gold < 5) {
      this.choiceUi.flashMsg("金币不足");
      return;
    }
    this.run.gold -= 5;
    this.hud.updateTop(this.run, this.sim.roundT, this.sim.eaten);
    this.choiceUi.setChoices(drawPassives(this.run, PASSIVES, 4, this.sim.rng));
  }

  private endGame(): void {
    if (this.phase === "gameover") return;
    this.phase = "gameover";
    this.shake.reset();
    this.cameras.main.setScroll(0, 0);
    const prev = platform.loadProgress();
    const best = Math.max(prev?.bestWave ?? 0, this.run.level);
    platform.saveProgress({ bestWave: best, achievements: prev?.achievements });
    platform.clearRun();
    this.hud.showGameOver(this.run, best);
  }
}
