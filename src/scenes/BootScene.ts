import Phaser from "phaser";
import { freshRun } from "../core/economy";
import { session } from "../core/session";
import { FONT_FAMILY, FONT_SIZE } from "../game/text";
import { webPlatform } from "../platform/web";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  create(): void {
    // 用实际会用到的字形触发字体加载;有 run 存档则续玩,否则开新档
    const sample =
      "三国RX武将黄巾兵头目渠帅金币波全灭关平华佗张飞赵云黄忠马超诸葛亮刘备阵亡接管蛇首按重开移动历史最远出征重掷升级商店已购入通关0123456789+WASD/·×";
    document.fonts
      .load(`${FONT_SIZE}px "${FONT_FAMILY}"`, sample)
      .then(() => document.fonts.ready)
      .then(() => {
        session.run = webPlatform.loadRun() ?? freshRun();
        this.scene.start("shop");
      });
  }
}
