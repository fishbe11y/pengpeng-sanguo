import type Phaser from "phaser";
import { C, hex } from "../../content/sanguo/palette";
import { VIEW } from "../../core/view";
import { makeText } from "../text";

const FRAME_BUDGET_MS = 1000 / 60;
const WARN_MS = 12;

/**
 * 开发期轻量 Frame Budget 探针:仅在 URL 带 `?perf` 时启用,生产常态零创建零开销。
 * 每 0.25s 刷一次指数平滑后的 step / draw / total 耗时(对照 16.67ms 预算着色)。
 */
export class PerfHud {
  private readonly label: Phaser.GameObjects.Text;
  private stepMs = 0;
  private drawMs = 0;
  private totalMs = 0;
  private refreshT = 0;

  static isEnabled(): boolean {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).has("perf");
  }

  constructor(scene: Phaser.Scene) {
    this.label = makeText(scene, VIEW.W - 6, VIEW.H - 4, "", {
      color: hex(C.green(0)),
      size: 8,
    })
      .setOrigin(1, 1)
      .setDepth(40);
  }

  record(dt: number, stepMs: number, drawMs: number, enemies: number, projectiles: number): void {
    const a = 0.15;
    this.stepMs += (stepMs - this.stepMs) * a;
    this.drawMs += (drawMs - this.drawMs) * a;
    const total = stepMs + drawMs;
    this.totalMs += (total - this.totalMs) * a;
    this.refreshT += dt;
    if (this.refreshT < 0.25) return;
    this.refreshT = 0;
    const color =
      this.totalMs >= FRAME_BUDGET_MS
        ? hex(C.red(0))
        : this.totalMs >= WARN_MS
          ? hex(C.yellow(0))
          : hex(C.green(0));
    this.label
      .setColor(color)
      .setText(
        `S:${this.stepMs.toFixed(1)} D:${this.drawMs.toFixed(1)} T:${this.totalMs.toFixed(1)}ms E:${enemies} P:${projectiles}`,
      );
  }
}
