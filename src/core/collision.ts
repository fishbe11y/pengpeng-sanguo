/**
 * 极简空间哈希:本作碰撞全部是圆,实体只插入自己圆心所在格,
 * 查询时扫描覆盖到的格并做精确圆检测。格尺寸默认 16px(单位直径量级)。
 */
export class SpatialHash<T> {
  private cells = new Map<number, T[]>();

  constructor(private readonly cell = 16) {}

  clear(): void {
    this.cells.clear();
  }

  private key(cx: number, cy: number): number {
    // 场景坐标非负且远小于 2048 格,直接拼接即可
    return cx * 4096 + cy;
  }

  insert(x: number, y: number, data: T): void {
    const k = this.key(Math.floor(x / this.cell), Math.floor(y / this.cell));
    const bucket = this.cells.get(k);
    if (bucket) bucket.push(data);
    else this.cells.set(k, [data]);
  }

  /** 返回圆心落在 (x,y,r) 覆盖格内的候选,精确检测由调用方完成 */
  query(x: number, y: number, r: number): T[] {
    const out: T[] = [];
    const x0 = Math.floor((x - r) / this.cell);
    const x1 = Math.floor((x + r) / this.cell);
    const y0 = Math.floor((y - r) / this.cell);
    const y1 = Math.floor((y + r) / this.cell);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.cells.get(this.key(cx, cy));
        if (bucket) out.push(...bucket);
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

export interface Knock {
  kx: number;
  ky: number;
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
