import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import { makeText } from "./text";

interface CircleFx {
  x: number;
  y: number;
  r: number;
  life: number;
  ttl: number;
  color: number;
}

interface LineFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  ttl: number;
  color: number;
}

interface ParticleFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  color: number;
  size: number;
}

interface MarkerFx {
  x: number;
  y: number;
  t: number;
}

/**
 * 命中特效层,对应 SNKRX 的 HitCircle/HitParticle/hitfx 与刷怪 SpawnMarker:
 * 单个 Graphics 承载全部瞬态图形,数字/文案走短命 Text。
 */
export class FxLayer {
  private circles: CircleFx[] = [];
  private lines: LineFx[] = [];
  private parts: ParticleFx[] = [];
  private markers: MarkerFx[] = [];
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    depth = 5,
  ) {
    this.gfx = scene.add.graphics().setDepth(depth);
  }

  hitCircle(x: number, y: number, r: number, color = C.fg(0)): void {
    this.circles.push({ x, y, r, life: 0, ttl: 0.18, color });
  }

  slash(x1: number, y1: number, x2: number, y2: number, color = C.fg(0)): void {
    this.lines.push({ x1, y1, x2, y2, life: 0, ttl: 0.1, color });
  }

  burst(x: number, y: number, color: number, n = 6, speed = 45): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.parts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0,
        ttl: 0.25 + Math.random() * 0.2,
        color,
        size: 1 + Math.round(Math.random()),
      });
    }
  }

  /** 刷怪预警红框,持续到 t 归零(与场景实际生成时刻对齐) */
  spawnMarker(x: number, y: number, t: number): void {
    this.markers.push({ x, y, t });
  }

  damageText(x: number, y: number, content: string, color = "#dadada"): void {
    const t = makeText(this.scene, Math.round(x), Math.round(y), content, { color })
      .setOrigin(0.5, 1)
      .setDepth(6);
    this.scene.tweens.add({
      targets: t,
      y: t.y - 7,
      alpha: 0,
      duration: 480,
      onComplete: () => t.destroy(),
    });
  }

  step(dt: number): void {
    for (const c of this.circles) c.life += dt;
    for (const l of this.lines) l.life += dt;
    for (const p of this.parts) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const m of this.markers) m.t -= dt;
    this.circles = this.circles.filter((c) => c.life < c.ttl);
    this.lines = this.lines.filter((l) => l.life < l.ttl);
    this.parts = this.parts.filter((p) => p.life < p.ttl);
    this.markers = this.markers.filter((m) => m.t > 0);
  }

  draw(): void {
    const g = this.gfx;
    g.clear();
    for (const c of this.circles) {
      const k = 1 - c.life / c.ttl;
      g.lineStyle(1, c.color, k);
      g.strokeCircle(c.x, c.y, c.r * (0.5 + (0.5 * c.life) / c.ttl));
    }
    for (const l of this.lines) {
      g.lineStyle(1, l.color, 1 - l.life / l.ttl);
      g.lineBetween(l.x1, l.y1, l.x2, l.y2);
    }
    for (const p of this.parts) {
      g.fillStyle(p.color, 1 - p.life / p.ttl);
      g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    for (const m of this.markers) {
      g.lineStyle(1, C.red(0), Math.sin(m.t * 30) > 0 ? 1 : 0.35);
      g.strokeRect(m.x - 9, m.y - 9, 18, 18);
    }
  }
}
