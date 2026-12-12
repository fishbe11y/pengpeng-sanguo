import Phaser from "phaser";
import { C, hex } from "../../content/sanguo/palette";
import { synergyChips } from "../../content/sanguo/passives";
import type { RunState } from "../../core/economy";
import { PHANTOM_BASE, phantomCap } from "../../core/ram";
import { VIEW } from "../../core/view";
import { ACH_DEFS, type AchievementId } from "../../platform/achievements";
import { settings } from "../../platform/settings";
import type { Unit } from "../Unit";
import { drawBrushBar } from "../brush";
import { makeText } from "../text";
import { HeroToken } from "../token";
import { UI, drawPanel } from "../ui";

/**
 * 羁绊 chip 几何(竖排标签形制):
 * 2px 竖条 + 3px 间隙 + 12px 单字 + 2px 右衬 = 19px。
 */
const SYNERGY_CHIP_W = 19;
const SYNERGY_CHIP_GAP = 3;

interface SynergyChip {
  name: string;
  color: number;
  desc: string;
}

/**
 * 战斗 HUD 与浮字管理:
 * 顶部波次/金币、左上羁绊+武将面板(脏标记缓存,不再每帧重算羁绊)、
 * 弹字/成就 toast/全灭结算遮罩。
 */
export class ArenaHud {
  private readonly hudWave: Phaser.GameObjects.Text;
  private readonly hudGold: Phaser.GameObjects.Text;
  private readonly panelGfx: Phaser.GameObjects.Graphics;
  private panelTexts: Phaser.GameObjects.Text[] = [];
  private panelTokens: HeroToken[] = [];
  private panelSig = "";
  private synTexts: Phaser.GameObjects.Text[] = [];
  private cachedChips: SynergyChip[] = [];
  private cachedPanelW = 96;
  private synDirty = true;
  private achToasts = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.hudWave = makeText(scene, 8, 6, "", { color: hex(C.fg(0)), size: 12 }).setDepth(10);
    this.hudGold = makeText(scene, VIEW.W - 8, 6, "", { color: hex(C.yellow(0)), size: 12 })
      .setOrigin(1, 0)
      .setDepth(10);
    this.panelGfx = scene.add.graphics().setDepth(9);
    makeText(scene, VIEW.W - 8, VIEW.H - 8, "WASD/方向键/左摇杆 移动 · M 静音 · ESC 暂停", {
      color: hex(C.fgAlt(0)),
      size: 12,
    })
      .setOrigin(1, 1)
      .setDepth(10)
      .setAlpha(0.55);
  }

  markSynergyDirty(): void {
    this.synDirty = true;
  }

  markPanelDirty(): void {
    this.panelSig = "";
  }

  updateTop(run: RunState, roundT: number, eaten: number): void {
    const secs = Math.max(0, Math.ceil(roundT));
    this.hudWave.setText(`第 ${run.level} 关 · 剩 ${secs}s · 吃 ${eaten}`);
    this.hudGold.setText(`金币 ${run.gold}${settings.muted ? " · 已静音" : ""}`);
  }

  /** 左上信息面板:仅在羁绊/队伍结构变更时重建 Text 与 Token,常规帧只更新位置与血条 */
  drawPanel(run: RunState, units: readonly Unit[], phantomR: number): void {
    if (this.synDirty) {
      this.synDirty = false;
      this.cachedChips = synergyChips(run);
      const chipsW =
        this.cachedChips.length === 0
          ? 0
          : this.cachedChips.length * SYNERGY_CHIP_W + (this.cachedChips.length - 1) * SYNERGY_CHIP_GAP;
      this.cachedPanelW = Math.max(96, chipsW + 12);
      for (const t of this.synTexts) t.destroy();
      this.synTexts = this.cachedChips.map((c) =>
        makeText(this.scene, 0, 0, c.name, { color: hex(c.color) }).setDepth(10),
      );
    }

    this.panelGfx.clear();
    drawPanel(this.panelGfx, 0, 30, this.cachedPanelW, 22 + units.length * 26 + 8);

    let x = 6;
    for (let i = 0; i < this.cachedChips.length; i++) {
      const c = this.cachedChips[i];
      this.panelGfx.fillStyle(c.color, 0.1);
      this.panelGfx.fillRect(x, 35, SYNERGY_CHIP_W, 13);
      this.panelGfx.fillStyle(c.color, 1);
      this.panelGfx.fillRect(x, 35, 2, 13);
      this.synTexts[i].setPosition(x + 5, 36);
      x += SYNERGY_CHIP_W + SYNERGY_CHIP_GAP;
    }

    const sig = units.map((u) => `${u.def.id}:${u.level}`).join(",");
    if (sig !== this.panelSig) {
      for (const t of this.panelTexts) t.destroy();
      for (const t of this.panelTokens) t.destroy();
      this.panelTexts = units.map((u) =>
        makeText(this.scene, 0, 0, u.level > 1 ? `${u.def.name}·${u.level}` : u.def.name, {
          color: hex(C.fg(0)),
        }).setDepth(10),
      );
      this.panelTokens = units.map(
        (u) => new HeroToken(this.scene, u.def, 10, 0, { d: 16, charSize: 10, depth: 10.2 }),
      );
      this.panelSig = sig;
    }

    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const y = 52 + i * 26;
      this.panelTokens[i].position(12, y + 11).setLeader(u.isLeader);
      this.panelTexts[i].setPosition(24, y + 2).setColor(u.isLeader ? hex(C.yellow(0)) : hex(C.fg(0)));
      drawBrushBar(this.panelGfx, 24, y + 16, 64, 3, u.hp / u.maxHp, C.green(0));
      if (u.isLeader) {
        const cap = phantomCap(u.stats.range);
        const ratio = Phaser.Math.Clamp((phantomR - PHANTOM_BASE) / Math.max(1, cap - PHANTOM_BASE), 0, 1);
        drawBrushBar(this.panelGfx, 24, y + 21, 64, 2, ratio, C.yellow(0), { headPress: false });
      }
    }
  }

  message(text: string, color: string, y = 26): void {
    const t = makeText(this.scene, 320, y, text, { color }).setOrigin(0.5, 0.5).setDepth(10);
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      y: y - 6,
      delay: 900,
      duration: 500,
      onComplete: () => t.destroy(),
    });
  }

  /** 居中大字弹出(结算/演出用):轻微放大后渐隐 */
  popup(text: string, color: string, y: number, scale: number): void {
    const t = makeText(this.scene, 320, y, text, { color }).setOrigin(0.5).setDepth(21).setScale(scale);
    this.scene.tweens.add({
      targets: t,
      scale: scale * 1.12,
      duration: 120,
      yoyo: true,
      ease: "Quad.Out",
    });
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      delay: 1100,
      duration: 400,
      onComplete: () => t.destroy(),
    });
  }

  /** 成就解锁 toast:顶部居中淡入淡出,同帧多枚错位堆叠 */
  achToast(id: AchievementId): void {
    const y = 10 + this.achToasts * 14;
    this.achToasts++;
    const t = makeText(this.scene, 320, y, `成就解锁 · ${ACH_DEFS[id].name}`, { color: hex(C.yellow(0)) })
      .setOrigin(0.5)
      .setDepth(31)
      .setAlpha(0);
    this.scene.tweens.add({ targets: t, alpha: 1, y: y + 3, duration: 250, ease: "Quad.Out" });
    this.scene.tweens.add({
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

  showGameOver(run: RunState, bestWave: number): void {
    const g = this.scene.add.graphics().setDepth(20);
    g.fillStyle(UI.color.modalBg, UI.panel.alphaModal);
    g.fillRect(0, 0, VIEW.W, VIEW.H);
    makeText(this.scene, 320, 145, "全 灭", { color: hex(C.fg(0)) })
      .setOrigin(0.5)
      .setScale(3)
      .setDepth(21);
    makeText(this.scene, 320, 185, `倒在第 ${run.level} 关 · 金币 ${run.gold}`, {
      color: hex(C.fg(0)),
    })
      .setOrigin(0.5)
      .setDepth(21);
    makeText(this.scene, 320, 201, `历史最远 第 ${bestWave} 关`, { color: hex(C.fgAlt(0)) })
      .setOrigin(0.5)
      .setDepth(21);
    makeText(this.scene, 320, 229, "按 R 重新开始", { color: hex(C.yellow(0)) })
      .setOrigin(0.5)
      .setDepth(21);
  }
}
