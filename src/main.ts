import Phaser from "phaser";
import { ArenaScene } from "./scenes/ArenaScene";
import { BootScene } from "./scenes/BootScene";
import { ShopScene } from "./scenes/ShopScene";

// 内部逻辑分辨率 480×270 + 整数像素渲染:SNKRX 的核心风格参数之一
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "app",
  width: 480,
  height: 270,
  backgroundColor: "#262626",
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, ShopScene, ArenaScene],
});

// 验证/调试用途:无头环境下手动泵动主循环
(window as unknown as Record<string, unknown>).__game = game;
