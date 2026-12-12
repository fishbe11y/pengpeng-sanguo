import type Phaser from "phaser";
import { C, hex } from "../../content/sanguo/palette";
import type { PassiveDef } from "../../content/sanguo/passives";
import { VIEW } from "../../core/view";
import { makeText, wrapText } from "../text";
import { UI, type UiRect, rectContains, rectFromCenter } from "../ui";

const CHOICE = { cx0: 95, gap: 150, w: 120, h: 92, y: 145 } as const;
const CARD_RECTS: readonly UiRect[] = [0, 1, 2, 3].map((i) =>
  rectFromCenter(CHOICE.cx0 + i * CHOICE.gap, CHOICE.y + CHOICE.h / 2, CHOICE.w, CHOICE.h),
);

/**
 * 军师锦囊 4 选 1 覆盖层:卡片绘制、悬停检测、点击命中共用同一份 CARD_RECTS。
 */
export class PassivePickOverlay {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private texts: Phaser.GameObjects.Text[] = [];
  private choices: PassiveDef[] = [];
  private hoverIndex = -1;

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(30).setVisible(false);
  }

  get activeChoices(): readonly PassiveDef[] {
    return this.choices;
  }

  open(choices: PassiveDef[]): void {
    this.choices = choices;
    this.hoverIndex = -1;
    this.gfx.setVisible(true);
    this.rebuildUi();
    const hint = makeText(this.scene, 320, 285, "点击或按 1-4 选择 · R 重掷 [5金]", {
      color: hex(C.fgAlt(0)),
    })
      .setOrigin(0.5)
      .setDepth(31);
    this.scene.time.delayedCall(2400, () => hint.destroy());
  }

  setChoices(choices: PassiveDef[]): void {
    this.choices = choices;
    this.rebuildUi();
  }

  close(): void {
    this.choices = [];
    this.hoverIndex = -1;
    this.gfx.setVisible(false).clear();
    for (const t of this.texts) t.destroy();
    this.texts = [];
  }

  updateHover(px: number, py: number): void {
    this.hoverIndex = -1;
    for (let i = 0; i < this.choices.length; i++) {
      if (rectContains(CARD_RECTS[i], px, py)) {
        this.hoverIndex = i;
        break;
      }
    }
  }

  hitIndex(px: number, py: number): number {
    for (let i = 0; i < this.choices.length; i++) {
      if (rectContains(CARD_RECTS[i], px, py)) return i;
    }
    return -1;
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    g.fillStyle(0x000000, 0.76);
    g.fillRect(0, 0, VIEW.W, VIEW.H);
    for (let i = 0; i < this.choices.length; i++) {
      const r = CARD_RECTS[i];
      const hov = this.hoverIndex === i;
      g.fillStyle(hov ? UI.color.cardBgHover : UI.color.cardBg, 1);
      g.fillRoundedRect(r.x, r.y, r.w, r.h, UI.card.radius);
      g.lineStyle(1, hov ? C.gold(3) : UI.color.border, hov ? 1 : 0.55);
      g.strokeRoundedRect(r.x, r.y, r.w, r.h, UI.card.radius);
      g.lineStyle(1, UI.color.border, UI.panel.insetAlpha);
      g.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    }
  }

  flashGot(name: string, onDone: () => void): void {
    const t = makeText(this.scene, 320, 165, `锦囊:${name}`, { color: hex(C.green(0)) })
      .setOrigin(0.5)
      .setDepth(31)
      .setScale(2);
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 800, duration: 400, onComplete: () => t.destroy() });
    this.scene.time.delayedCall(700, onDone);
  }

  flashMsg(text: string): void {
    const t = makeText(this.scene, 320, 241, text, { color: hex(C.red(0)) })
      .setOrigin(0.5)
      .setDepth(31);
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 600, duration: 300, onComplete: () => t.destroy() });
  }

  private rebuildUi(): void {
    for (const t of this.texts) t.destroy();
    this.texts = [];
    this.texts.push(
      makeText(this.scene, 320, 105, "军 师 锦 囊", { color: hex(C.yellow(0)) })
        .setOrigin(0.5)
        .setScale(2)
        .setDepth(31),
    );
    for (let i = 0; i < this.choices.length; i++) {
      const p = this.choices[i];
      const cx = CHOICE.cx0 + i * CHOICE.gap;
      this.texts.push(
        makeText(this.scene, cx, 165, p.name, { color: hex(C.green(0)) })
          .setOrigin(0.5)
          .setDepth(31)
          .setScale(2),
      );
      const desc = makeText(this.scene, cx, 192, p.desc, { color: hex(C.fg(0)) })
        .setOrigin(0.5)
        .setDepth(31);
      wrapText(desc, 108);
      this.texts.push(desc);
      this.texts.push(
        makeText(this.scene, cx, 220, String(i + 1), { color: hex(C.fgAlt(0)) })
          .setOrigin(0.5)
          .setDepth(31),
      );
    }
    this.texts.push(
      makeText(this.scene, 320, 246, "重掷 [5金]  (R)", { color: hex(C.yellow(0)) })
        .setOrigin(0.5)
        .setDepth(31),
    );
  }
}
