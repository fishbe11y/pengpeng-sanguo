import Phaser from "phaser";
import { CHARACTER_BY_ID, heroGlyph } from "../content/sanguo/characters";
import { ICON_KEYS } from "../content/sanguo/icons";
import { FONT_SIZES, familyFor } from "../game/text";
import { platformReady } from "../platform";
import { loadSettingsInto } from "../platform/settings";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    // game-icons 图标(CC BY 3.0):白色单色 SVG → 32×32 贴图;
    // 展示取整数分频(16/8)保证 nearest 采样不糊,运行时 tint 上色
    for (const key of ICON_KEYS) {
      this.load.svg(key, `icons/${key}.svg`, { width: 32, height: 32 });
    }
  }

  create(): void {
    // 用实际会用到的字形触发字体加载;加载完进主菜单(继续/新开在那里决定)
    // 圆内字(武将名末字 + 敌人 兵/贼/渠)会走 8/10px 档,必须并入 sample,
    // 否则这些字族不会被加载、首次绘制时静默回退到系统字体(2026-12-08 修复)
    const heroGlyphs = Object.values(CHARACTER_BY_ID)
      .map((c) => heroGlyph(c))
      .join("");
    const sample = `碰碰三国RX武将黄巾兵头目渠帅金币波全灭关平华佗张飞赵云黄忠马超诸葛亮刘备阵亡接管蛇首按重开移动历史最远出征重掷升级商店已购入通关设置新的征程继续音乐音效震屏伤害数字开返回暂停成就解锁首战告捷十连直捣龙十字键柄手0123456789+WASD/·×${heroGlyphs}贼`;
    // 三档点阵字族都要预加载(text.ts 的 familyFor 按字号选族)
    Promise.all(FONT_SIZES.map((s) => document.fonts.load(`${s}px "${familyFor(s)}"`, sample)))
      .then(() => document.fonts.ready)
      // Electron+Steam 模式:等主进程存档回灌进本地缓存后再读设置/进度
      .then(() => platformReady)
      .then(() => {
        loadSettingsInto();
        this.scene.start("menu");
      });
  }
}
