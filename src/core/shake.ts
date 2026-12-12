/**
 * Trauma² 平滑震屏模型(纯逻辑,零 Phaser/DOM 依赖):
 * - 每次受击/暴击/死亡累加 trauma ∈ [0, 1],线性衰减;
 * - 振幅 = trauma² × maxOffset,让轻重击自然分层;
 * - 偏移采用双非整倍频率正弦叠加平滑采样并取整像素,避免白噪声乱抖与像素字发糊;
 * - 2D 像素棋盘刻意不施加镜头旋转(roll),保持 640×360 像素栅格锐利。
 */
export class ScreenShake {
  trauma = 0;
  private t = 0;
  readonly offset = { x: 0, y: 0 };

  constructor(
    readonly maxOffset = 8,
    readonly decay = 1.6,
  ) {}

  add(amount: number): void {
    if (amount <= 0) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  reset(): void {
    this.trauma = 0;
    this.offset.x = 0;
    this.offset.y = 0;
  }

  /** 推进震屏并返回当前整像素偏移(复用内部 offset 对象,零分配) */
  step(dt: number): { readonly x: number; readonly y: number } {
    if (this.trauma <= 0) {
      this.offset.x = 0;
      this.offset.y = 0;
      return this.offset;
    }
    this.t += dt;
    const amp = this.trauma * this.trauma * this.maxOffset;
    const nx = Math.sin(this.t * 47) * 0.65 + Math.sin(this.t * 89 + 1.3) * 0.35;
    const ny = Math.sin(this.t * 53 + 2.1) * 0.65 + Math.sin(this.t * 97 + 0.7) * 0.35;
    this.offset.x = Math.round(amp * nx) || 0;
    this.offset.y = Math.round(amp * ny) || 0;
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
    return this.offset;
  }
}
