export interface Vec2 {
  x: number;
  y: number;
}

/**
 * 蛇头路径历史:第 i 个跟随单位的目标 = 沿蛇头走过的路径回退 i*spacing 处。
 * 视觉上等价于 SNKRX 的链式跟随,但为纯函数、可单测、无物理引擎依赖。
 */
export class PathHistory {
  private pts: Vec2[] = [];
  private readonly maxPoints = 4096;

  /** 蛇头每逻辑帧调用;移动距离小于 minDist 时合并,避免静止时路径无限增长 */
  push(p: Vec2, minDist = 0.75): void {
    const last = this.pts[this.pts.length - 1];
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < minDist) return;
    this.pts.push({ x: p.x, y: p.y });
    if (this.pts.length > this.maxPoints) this.pts.shift();
  }

  clear(): void {
    this.pts = [];
  }

  /** 沿路径从最新点向旧点回退 dist 距离;超出已记录长度时沿最旧段方向外推(保持待机队形间距) */
  sample(dist: number): Vec2 {
    const pts = this.pts;
    if (pts.length === 0) throw new Error("sample on empty path");
    let remaining = dist;
    for (let i = pts.length - 1; i > 0; i--) {
      const a = pts[i];
      const b = pts[i - 1];
      const seg = Math.hypot(a.x - b.x, a.y - b.y);
      if (remaining <= seg) {
        const t = seg === 0 ? 0 : remaining / seg;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
      remaining -= seg;
    }
    const a = pts[0];
    const b = pts[1] ?? a;
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const l = Math.hypot(dx, dy);
    if (l === 0) return { x: a.x, y: a.y };
    return { x: a.x + (dx / l) * remaining, y: a.y + (dy / l) * remaining };
  }
}
