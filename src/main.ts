import Phaser from "phaser";
import { playBgm, unlockAudio } from "./game/audio";
import { ArenaScene } from "./scenes/ArenaScene";
import { BootScene } from "./scenes/BootScene";
import { MenuScene } from "./scenes/MenuScene";
import { ShopScene } from "./scenes/ShopScene";

const BASE_W = 480;
const BASE_H = 270;

// 整数倍缩放:像素游戏的大忌是非整数拉伸(笔画粗细不一,字体发糊)。
// 按窗口尺寸取最大整数倍,窗口变化时重算。
function fitZoom(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / BASE_W, window.innerHeight / BASE_H)));
}

// 内部逻辑分辨率 480×270 + 整数像素渲染:SNKRX 的核心风格参数之一
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "app",
  width: BASE_W,
  height: BASE_H,
  backgroundColor: "#262626",
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.NONE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    zoom: fitZoom(),
  },
  scene: [BootScene, MenuScene, ShopScene, ArenaScene],
});

window.addEventListener("resize", () => {
  game.scale.setZoom(fitZoom());
  game.scale.refresh();
});

// 验证/调试用途:无头环境下手动泵动主循环
(window as unknown as Record<string, unknown>).__game = game;

// 音频解锁:首次用户手势后才能启动 AudioContext(自动播放策略)
const unlock = (): void => {
  unlockAudio();
  playBgm();
};
window.addEventListener("pointerdown", unlock);
window.addEventListener("keydown", unlock);
