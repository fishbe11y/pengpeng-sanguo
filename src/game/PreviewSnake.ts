import type Phaser from "phaser";
import { PathHistory } from "../core/formation";
import type { CharacterDef, Star } from "../core/types";
import { Unit } from "./Unit";
import { UI, type UiRect } from "./ui";

export interface PreviewEntry {
  def: CharacterDef;
  level?: Star;
}

/**
 * 背景漫游预览蛇(主菜单与商店共用):
 * 蛇首在指定矩形区域内随机选点慢速游走,随从沿 PathHistory 串珠跟随。
 */
export class PreviewSnake {
  private units: Unit[] = [];
  private readonly path = new PathHistory();
  private target: { x: number; y: number };
  private timer = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly bounds: UiRect,
    private depth = 2,
    private readonly speed = 42,
  ) {
    this.target = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 };
  }

  rebuild(entries: PreviewEntry[], startX: number, startY: number): void {
    this.destroy();
    this.path.clear();
    const spacing = UI.spacing.follow;
    this.units = entries.map((e, i) => {
      const u = new Unit(this.scene, e.def, startX - i * spacing, startY, e.level ?? 1);
      u.depth = this.depth;
      return u;
    });
    if (this.units[0]) this.units[0].isLeader = true;
    this.path.push({ x: startX - spacing, y: startY });
    this.path.push({ x: startX, y: startY });
  }

  step(dt: number): void {
    if (this.units.length === 0) return;
    const leader = this.units[0];
    this.timer -= dt;
    const dx = this.target.x - leader.x;
    const dy = this.target.y - leader.y;
    const d = Math.hypot(dx, dy);
    if (d < 12 || this.timer <= 0) {
      this.target = {
        x: this.bounds.x + Math.random() * this.bounds.w,
        y: this.bounds.y + Math.random() * this.bounds.h,
      };
      this.timer = 2 + Math.random() * 3;
    } else {
      leader.x += (dx / d) * this.speed * dt;
      leader.y += (dy / d) * this.speed * dt;
    }
    this.path.push({ x: leader.x, y: leader.y });
    const spacing = UI.spacing.follow;
    const f = Math.min(1, dt * 10);
    for (let i = 1; i < this.units.length; i++) {
      const u = this.units[i];
      const target = this.path.sample(i * spacing);
      u.x += (target.x - u.x) * f;
      u.y += (target.y - u.y) * f;
    }
    for (const u of this.units) u.draw();
  }

  setDepth(v: number): void {
    this.depth = v;
    for (const u of this.units) u.depth = v;
  }

  destroy(): void {
    for (const u of this.units) u.destroy();
    this.units = [];
  }
}
