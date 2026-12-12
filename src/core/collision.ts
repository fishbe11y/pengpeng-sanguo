/**
 * 极简空间哈希:本作碰撞全部是圆,实体只插入自己圆心所在格,
 * 查询时扫描覆盖到的格并做精确圆检测。格尺寸默认 16px(单位直径量级)。
 */
export class SpatialHash<T> {
  private cells = new Map<number, T[]>();
  private pool: T[][] = [];

  constructor(private readonly cell = 16) {}

  clear(): void {
    for (const bucket of this.cells.values()) {
      bucket.length = 0;
      this.pool.push(bucket);
    }
    this.cells.clear();
  }

  private key(cx: number, cy: number): number {
    // 偏移 +2048 规避负格坐标(如 x-r < 0)造成的哈希冲突
    return (cx + 2048) * 4096 + (cy + 2048);
  }

  insert(x: number, y: number, data: T): void {
    const k = this.key(Math.floor(x / this.cell), Math.floor(y / this.cell));
    const bucket = this.cells.get(k);
    if (bucket) {
      bucket.push(data);
    } else {
      const fresh = this.pool.pop() ?? [];
      fresh.push(data);
      this.cells.set(k, fresh);
    }
  }

  /** 返回圆心落在 (x,y,r) 覆盖格内的候选,精确检测由调用方完成;传入 out 可零分配复用 */
  query(x: number, y: number, r: number, out: T[] = []): T[] {
    out.length = 0;
    const x0 = Math.floor((x - r) / this.cell);
    const x1 = Math.floor((x + r) / this.cell);
    const y0 = Math.floor((y - r) / this.cell);
    const y1 = Math.floor((y + r) / this.cell);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.cells.get(this.key(cx, cy));
        if (bucket) {
          for (let i = 0; i < bucket.length; i++) out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}

export function circleOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const rr = ar + br;
  return dx * dx + dy * dy <= rr * rr;
}

/** 可参与球-球碰撞的最小接口(Unit / Enemy 均满足) */
export interface Ball {
  x: number;
  y: number;
  kx: number;
  ky: number;
  readonly radius: number;
}

/**
 * 统一球-球碰撞(v4 底层规则,敌我无差别):位置分离 + 法线分离冲量。
 * 质量 ∝ 半径²,"撞击力度与后退距离"由球体大小通过质量分配决定:
 * 轻球被弹飞,重球几乎不动 —— boss 撞不开时冲量全给对方,无需任何特判。
 * impactSpeed = 注入的最小分离速度(px/s),0 = 纯物理(只交换既有接近速度),
 * 玩法层用蓄力等放大它;elastic 为恢复系数。
 */
export function ballImpact(a: Ball, b: Ball, impactSpeed = 0, elastic = 0.8): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 0.01;
  const nx = dx / d;
  const ny = dy / d;
  const ma = a.radius * a.radius;
  const mb = b.radius * b.radius;
  const total = ma + mb;
  // 位置分离:把重叠按质量反比推开(重球让轻球),保证碰撞后真正脱离
  const overlap = a.radius + b.radius - d;
  if (overlap > 0) {
    const push = overlap / d;
    a.x -= dx * push * (mb / total);
    a.y -= dy * push * (mb / total);
    b.x += dx * push * (ma / total);
    b.y += dy * push * (ma / total);
  }
  // 法线冲量:互相接近的部分 + 注入的撞击速度,按换算质量分配
  const vn = (b.kx - a.kx) * nx + (b.ky - a.ky) * ny;
  const closing = Math.max(0, -vn) + impactSpeed;
  if (closing > 0) {
    const j = ((1 + elastic) * closing) / (1 / ma + 1 / mb);
    a.kx -= (nx * j) / ma;
    a.ky -= (ny * j) / ma;
    b.kx += (nx * j) / mb;
    b.ky += (ny * j) / mb;
  }
}

export interface Knock {
  kx: number;
  ky: number;
}

/**
 * v4.1 敌-我碰撞:冲量与位置分离都只作用于敌人 —— 蛇是操控体,不被撞退不被顶动。
 * 撞退速度 = impactSpeed ÷ 线性体型质量(半径/massBase):大个顶得少但顶得动,
 * boss 不再纹丝不动;impactSpeed 由玩法层给(撞退数值 + 蓄力 × 撞击速度)。
 * 同时把敌人分离出重叠,保证下一帧不再贴合 —— "碰到即撞击"无需记忆/滞回状态。
 */
export function impactEnemy(e: Ball, u: Ball, impactSpeed: number, massBase = 12): void {
  const dx = u.x - e.x;
  const dy = u.y - e.y;
  const d = Math.hypot(dx, dy) || 0.01;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = e.radius + u.radius - d;
  if (overlap > 0) {
    e.x -= nx * overlap;
    e.y -= ny * overlap;
  }
  const v = impactSpeed / (Math.max(e.radius, massBase) / massBase);
  e.kx -= nx * v;
  e.ky -= ny * v;
}

/** 施加击退冲量:(dirX,dirY) 会被归一化,force 单位 px/s */
export function knock(e: Knock, dirX: number, dirY: number, force: number): void {
  const l = Math.hypot(dirX, dirY);
  if (l === 0) return;
  e.kx += (dirX / l) * force;
  e.ky += (dirY / l) * force;
}

/** 冲量指数衰减:每秒衰减到 5% */
export function stepKnock(e: Knock, dt: number): void {
  const d = 0.05 ** dt;
  e.kx *= d;
  e.ky *= d;
}

/**
 * 线段-圆扫掠重叠检测(防高速弹幕穿模):点到线段最短距离平方 <= r²,零分配零开方。
 */
export function segmentCircleOverlap(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  r: number,
): boolean {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) {
    const dx = cx - ax;
    const dy = cy - ay;
    return dx * dx + dy * dy <= r * r;
  }
  let t = ((cx - ax) * abx + (cy - ay) * aby) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = ax + abx * t - cx;
  const dy = ay + aby * t - cy;
  return dx * dx + dy * dy <= r * r;
}
