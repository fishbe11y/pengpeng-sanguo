import type Phaser from "phaser";

/**
 * 圆形转场(简化自原作 TransitionEffect):
 * close = 黑圆扩张遮盖全屏,遮住后回调切换场景;
 * reveal = 新场景以全屏黑圆收缩揭开。
 */
export function circleTransition(scene: Phaser.Scene, x: number, y: number, onCovered: () => void): void {
  const g = scene.add.graphics().setDepth(100);
  const state = { r: 0 };
  scene.tweens.add({
    targets: state,
    r: 560,
    duration: 420,
    ease: "Quad.In",
    onUpdate: () => {
      g.clear();
      g.fillStyle(0x111111, 1);
      g.fillCircle(x, y, state.r);
    },
    onComplete: onCovered,
  });
}

export function circleReveal(scene: Phaser.Scene, x: number, y: number): void {
  const g = scene.add.graphics().setDepth(100);
  const state = { r: 560 };
  scene.tweens.add({
    targets: state,
    r: 0,
    duration: 420,
    delay: 80,
    ease: "Quad.Out",
    onUpdate: () => {
      g.clear();
      g.fillStyle(0x111111, 1);
      g.fillCircle(x, y, state.r);
    },
    onComplete: () => g.destroy(),
  });
}
