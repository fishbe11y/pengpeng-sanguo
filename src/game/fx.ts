import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import { settings } from "../platform/settings";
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

/** 原地 swap-pop 压缩数组(瞬态特效无顺序要求,零 GC 分配) */
function compact<T>(arr: T[], keep: (item: T) => boolean): void {
  let i = 0;
  while (i < arr.length) {
    if (keep(arr[i])) {
      i++;
    } else {
      const last = arr.pop() as T;
      if (i < arr.length) arr[i] = last;
    }
  }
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

  /** 命中火花:沿击退方向的 3 条短斜线 + 小闪点(普攻反馈,方向感来源) */
  spark(x: number, y: number, dirX: number, dirY: number, color = C.fg(0)): void {
    const base = Math.atan2(dirY, dirX);
    for (let i = -1; i <= 1; i++) {
      const a = base + i * 0.45;
      const len = 5 + Math.random() * 3;
      this.lines.push({
        x1: x + Math.cos(a) * 2,
        y1: y + Math.sin(a) * 2,
        x2: x + Math.cos(a) * len,
        y2: y + Math.sin(a) * len,
        life: 0,
        ttl: 0.1,
        color,
        lw: 1,
      });
    }
    this.circles.push({ x, y, r0: 1, grow: 4, lw: 1, fill: true, life: 0, ttl: 0.1, color: C.white(0) });
  }

  /** 暴击爆裂:白闪 + 双层冲击环 + 大颗粒抛洒(与普通 burst 拉开两档量级) */
  critBurst(x: number, y: number, color = C.yellow(0)): void {
    this.circles.push({ x, y, r0: 2, grow: 13, lw: 3, fill: true, life: 0, ttl: 0.12, color: C.white(0) });
    this.circles.push({ x, y, r0: 5, grow: 26, lw: 2, fill: false, life: 0, ttl: 0.22, color });
    this.burst(x, y, color, 22, 115);
  }

  /** 蓄力满提示:蛇头金色扩散环 + 上蹿小粒子(虚影到达上限的瞬间) */
  chargeFull(x: number, y: number): void {
    this.circles.push({ x, y, r0: 6, grow: 20, lw: 2, fill: false, life: 0, ttl: 0.3, color: C.yellow(0) });
    for (let i = 0; i < 5; i++) {
      this.parts.push({
        x: x + (Math.random() - 0.5) * 8,
        y,
        px: x,
        py: y,
        vx: (Math.random() - 0.5) * 26,
        vy: -46 - Math.random() * 22,
        life: 0,
        ttl: 0.36,
        color: C.yellow(0),
        size: 1,
      });
    }
  }

  damageText(x: number, y: number, content: string, color = "#dadada", scale = 1): void {
    // 伤害/治疗飘字统一闸门:设置里可关(不受控的非战斗文本不走这里)
    if (!settings.damageNumbers) return;
    const t = makeText(this.scene, Math.round(x), Math.round(y), content, { color })
      .setOrigin(0.5, 1)
      .setDepth(6)
      .setScale(scale);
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
    compact(this.circles, (c) => c.life < c.ttl);
    compact(this.lines, (l) => l.life < l.ttl);
    compact(this.parts, (p) => p.life < p.ttl);
    compact(this.markers, (m) => m.t > 0);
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
      // 红色 X 交叉预警(对齐原作 SpawnMarker 的双圆角条交叉),闪烁
      const blink = Math.sin(m.t * 25) > 0 ? 1 : 0.35;
      g.lineStyle(4, C.red(0), blink * 0.9);
      g.lineBetween(m.x - 8, m.y - 8, m.x + 8, m.y + 8);
      g.lineBetween(m.x - 8, m.y + 8, m.x + 8, m.y - 8);
    }
  }
}
