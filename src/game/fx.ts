import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import { makeText } from "./text";

interface CircleFx {
  x: number;
  y: number;
  r0: number;
  grow: number;
  lw: number;
  fill: boolean;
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
  lw: number;
}

interface ParticleFx {
  x: number;
  y: number;
  px: number;
  py: number;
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
 * 原则:碎屑要"多、飞得远、带重力拖尾",画面永远不干净——这是原作观感的来源。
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
    this.circles.push({ x, y, r0: r * 0.4, grow: r * 0.8, lw: 1, fill: false, life: 0, ttl: 0.18, color });
  }

  /** 死亡冲击环:从尸体处快速扩张的粗环 */
  deathRing(x: number, y: number, color = C.fg(0)): void {
    this.circles.push({ x, y, r0: 3, grow: 20, lw: 2, fill: false, life: 0, ttl: 0.24, color });
  }

  /** 冲锋残影:沿反方向拖出一串渐隐的实心圆 */
  streak(x: number, y: number, dirX: number, dirY: number, len: number, color: number): void {
    for (let i = 1; i <= 4; i++) {
      const k = i / 4;
      this.circles.push({
        x: x - dirX * len * k,
        y: y - dirY * len * k,
        r0: 5 * (1 - k * 0.5),
        grow: -2,
        lw: 1,
        fill: true,
        life: 0,
        ttl: 0.16,
        color,
      });
    }
  }

  slash(x1: number, y1: number, x2: number, y2: number, color = C.fg(0)): void {
    this.lines.push({ x1, y1, x2, y2, life: 0, ttl: 0.12, color, lw: 2 });
  }

  burst(x: number, y: number, color: number, n = 18, speed = 80): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      this.parts.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 20, // 稍向上抛,再被重力拉下
        life: 0,
        ttl: 0.4 + Math.random() * 0.35,
        color: Math.random() < 0.3 ? C.fg(0) : color,
        size: 1 + Math.floor(Math.random() * 2.2),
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
      p.px = p.x;
      p.py = p.y;
      p.life += dt;
      p.vy += 90 * dt; // 重力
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
      const r = c.r0 + (c.grow * c.life) / c.ttl;
      if (c.fill) {
        g.fillStyle(c.color, k);
        g.fillCircle(c.x, c.y, Math.max(0.5, r));
      } else {
        g.lineStyle(c.lw, c.color, k);
        g.strokeCircle(c.x, c.y, r);
      }
    }
    for (const l of this.lines) {
      g.lineStyle(l.lw, l.color, 1 - l.life / l.ttl);
      g.lineBetween(l.x1, l.y1, l.x2, l.y2);
    }
    for (const p of this.parts) {
      const k = 1 - p.life / p.ttl;
      // 拖尾:从上一帧位置画到当前位置,位移过小退化为方块
      if (Math.abs(p.x - p.px) + Math.abs(p.y - p.py) < 1.5) {
        g.fillStyle(p.color, k);
        g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      } else {
        g.lineStyle(p.size, p.color, k);
        g.lineBetween(p.px, p.py, p.x, p.y);
      }
    }
    for (const m of this.markers) {
      // 旋转的菱形预警框
      const a = m.t * 4;
      const s = 9;
      const blink = Math.sin(m.t * 30) > 0 ? 1 : 0.35;
      g.lineStyle(1, C.red(0), blink);
      let lx = m.x + Math.cos(a) * s;
      let ly = m.y + Math.sin(a) * s;
      for (let i = 1; i <= 4; i++) {
        const ang = a + (Math.PI / 2) * i;
        const nx = m.x + Math.cos(ang) * s;
        const ny = m.y + Math.sin(ang) * s;
        g.lineBetween(lx, ly, nx, ny);
        lx = nx;
        ly = ny;
      }
    }
  }
}
