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

// Scale.NONE 下 Phaser 的 setZoom/refresh 不会重排画布样式(实测 zoom 卡在启动值、
// autoCenter 偏移也不随窗口更新,窗口变小后画布被推出视口产生滚动条)。
// 缩放与居中全部自己接管:整数倍 + 视口内居中,配合 html/body overflow:hidden 兜底。
function applyScale(): void {
  const z = fitZoom();
  const c = game.canvas;
  if (!c) return;
  c.style.width = `${BASE_W * z}px`;
  c.style.height = `${BASE_H * z}px`;
  c.style.marginLeft = `${Math.max(0, Math.floor((window.innerWidth - BASE_W * z) / 2))}px`;
  c.style.marginTop = `${Math.max(0, Math.floor((window.innerHeight - BASE_H * z) / 2))}px`;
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
  input: {
    // 手柄:菜单/商店导航与战斗内摇杆都依赖此项(不开 this.input.gamepad 为 undefined)
    gamepad: true,
  },
  scale: {
    mode: Phaser.Scale.NONE,
    autoCenter: Phaser.Scale.NO_CENTER,
    zoom: fitZoom(),
  },
  scene: [BootScene, MenuScene, ShopScene, ArenaScene],
});

game.events.once("ready", applyScale);
window.addEventListener("resize", applyScale);

// 验证/调试用途:无头环境下手动泵动主循环
(window as unknown as Record<string, unknown>).__game = game;

// 音频解锁:首次用户手势后才能启动 AudioContext(自动播放策略)
const unlock = (): void => {
  unlockAudio();
  playBgm();
};
window.addEventListener("pointerdown", unlock);
window.addEventListener("keydown", unlock);
