import Phaser from "phaser";
import { FONT_FAMILY } from "../game/text";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  create(): void {
    // 用实际会用到的字形触发字体加载,完成后进入战斗场景
    const sample =
      "三国RX武将黄巾兵头目金币波全灭关平华佗张飞赵云黄忠马超诸葛亮刘备来投阵亡接管蛇首按重开移动历史最佳0123456789+WASD/";
    document.fonts
      .load(`8px "${FONT_FAMILY}"`, sample)
      .then(() => document.fonts.ready)
      .then(() => this.scene.start("arena"));
  }
}
