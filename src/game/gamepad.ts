/**
 * 手柄导航辅助:Phaser 的 Gamepad.Button 没有 JustDown,方向边沿自己记上一帧。
 * 十字键(12-15)与左摇杆(axes 0/1,阈值 0.5)都映射为方向,回中后才允许再次触发。
 */
export class GamepadNav {
  private prevBtn = new Map<number, boolean>();
  private heldH = 0;
  private heldV = 0;

  /** 按键按下边沿(上一帧未按、本帧按下) */
  pressed(pad: Pad | null, index: number): boolean {
    const btn = pad?.buttons[index] as { pressed?: boolean } | undefined;
    const cur = !!btn?.pressed;
    const was = this.prevBtn.get(index) ?? false;
    this.prevBtn.set(index, cur);
    return cur && !was;
  }

  /** 水平方向:-1 左 / 1 右 / 0 无(含按住保持不重复触发) */
  horizontal(pad: Pad | null): -1 | 0 | 1 {
    const v = axisDir(pad, 0, "left", "right");
    if (v === 0) {
      this.heldH = 0;
      return 0;
    }
    if (this.heldH === v) return 0;
    this.heldH = v;
    return v;
  }

  /** 垂直方向:-1 上 / 1 下 / 0 无(含按住保持不重复触发) */
  vertical(pad: Pad | null): -1 | 0 | 1 {
    const v = axisDir(pad, 1, "up", "down");
    if (v === 0) {
      this.heldV = 0;
      return 0;
    }
    if (this.heldV === v) return 0;
    this.heldV = v;
    return v;
  }
}

/** 最小 duck 类型,测试里可塞假 pad;Phaser 的 pad.left 等是 boolean getter */
export interface Pad {
  buttons: { pressed?: boolean }[];
  axes: { getValue(): number }[];
  left?: boolean;
  right?: boolean;
  up?: boolean;
  down?: boolean;
}

function axisDir(pad: Pad | null, axisIndex: number, neg: keyof Pad, pos: keyof Pad): -1 | 0 | 1 {
  if (!pad) return 0;
  if (pad[neg]) return -1;
  if (pad[pos]) return 1;
  const ax = pad.axes[axisIndex];
  if (!ax) return 0;
  const v = ax.getValue();
  if (v < -0.5) return -1;
  if (v > 0.5) return 1;
  return 0;
}
