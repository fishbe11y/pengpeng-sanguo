import Phaser from "phaser";
import { loadSettingsInto } from "../core/settings";
import { FONT_FAMILY, FONT_SIZE } from "../game/text";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  create(): void {
    // 用实际会用到的字形触发字体加载;加载完进主菜单(继续/新开在那里决定)
    const sample =
      "三国RX武将黄巾兵头目渠帅金币波全灭关平华佗张飞赵云黄忠马超诸葛亮刘备阵亡接管蛇首按重开移动历史最远出征重掷升级商店已购入通关设置新的征程继续音乐音效震屏伤害数字开返回0123456789+WASD/·×";
    document.fonts
      .load(`${FONT_SIZE}px "${FONT_FAMILY}"`, sample)
      .then(() => document.fonts.ready)
      .then(() => {
        loadSettingsInto();
        this.scene.start("menu");
      });
  }
}
