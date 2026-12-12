import type Phaser from "phaser";
import { heroGlyph } from "../content/sanguo/characters";
import { C, shade, tokenCharColor } from "../content/sanguo/palette";
import type { CharacterDef } from "../core/types";
import { makeText } from "./text";

export interface HeroTokenOpts {
  /** 棋子直径(px) */
  d: number;
  /** 名末字字号(原生点阵档:8/10/12) */
  charSize: number;
  depth?: number;
}

/** F1 圆内字字号分档(原生点阵 8/10/12px):敌我棋子共用同一分档规则 */
export function glyphSizeForRadius(radius: number): 8 | 10 | 12 {
  return radius >= 18 ? 12 : radius >= 10 ? 10 : 8;
}

/** F1 棋子内圈环绘制:敌我棋子共用同一笔触与缩放公式 */
export function drawTokenInnerRing(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  bodyColor: number,
  darken = -70,
): void {
  g.lineStyle(1, shade(bodyColor, darken), 1);
  if (rx === ry) {
    g.strokeCircle(x, y, Math.max(rx - 1.5, 3));
  } else {
    g.strokeEllipse(x, y, Math.max(rx * 2 - 2, 4), Math.max(ry * 2 - 2, 4));
  }
}

/**
 * 武将棋子(F1 圆内字)——唯一模型:身份色圆 + 外描边 + 内圈环 + 名末字。
 * 所有出现武将形象的地方共用本组件:
 * - 战斗单位(Unit 内嵌):每帧 redraw(sx, sy, flash) 传压扁拉伸与受击闪白
 * - 商店卡/英雄栏/侧栏/拖拽幽灵:静态宿主,构造后 position 即可
 */
export class HeroToken {
  readonly gfx: Phaser.GameObjects.Graphics;
  readonly charText: Phaser.GameObjects.Text;
  private def: CharacterDef;
  private opts: HeroTokenOpts;
  private leader = false;
  /** 脏标记缓存:常规帧无形变/闪白变化时跳过 Graphics 清空与重绘 */
  private drawnDefId = "";
  private drawnSx = Number.NaN;
  private drawnSy = Number.NaN;
  private drawnFlash = false;

  constructor(scene: Phaser.Scene, def: CharacterDef, x: number, y: number, opts: HeroTokenOpts) {
    this.def = def;
    this.opts = opts;
    this.gfx = scene.add.graphics();
    this.charText = makeText(scene, 0, 0, heroGlyph(def), {
      color: tokenCharColor(def.color, false),
      size: opts.charSize,
    }).setOrigin(0.5);
    this.redraw();
    this.position(x, y);
    if (opts.depth !== undefined) this.setDepth(opts.depth);
  }

  /** 更换武将(拖拽幽灵复用同一实例时) */
  setDef(def: CharacterDef): this {
    this.def = def;
    this.charText.setText(heroGlyph(def)).setColor(tokenCharColor(def.color, this.leader));
    this.redraw();
    return this;
  }

  setLeader(leader: boolean): this {
    this.leader = leader;
    this.charText.setColor(tokenCharColor(this.def.color, leader));
    return this;
  }

  get isLeader(): boolean {
    return this.leader;
  }

  /** 重绘本体;战斗单位传压扁拉伸与受击闪白(闪白时环/字隐藏,白身即预警) */
  redraw(sx = 1, sy = 1, flash = false): void {
    if (
      this.drawnDefId === this.def.id &&
      this.drawnSx === sx &&
      this.drawnSy === sy &&
      this.drawnFlash === flash
    ) {
      return;
    }
    this.drawnDefId = this.def.id;
    this.drawnSx = sx;
    this.drawnSy = sy;
    this.drawnFlash = flash;
    const g = this.gfx;
    g.clear();
    g.fillStyle(flash ? C.fg(0) : this.def.color, 1);
    g.fillEllipse(0, 0, this.opts.d * sx, this.opts.d * sy);
    g.lineStyle(1, shade(this.def.color, -2), flash ? 0 : 1);
    g.strokeEllipse(0, 0, this.opts.d * sx, this.opts.d * sy);
    if (!flash) {
      drawTokenInnerRing(g, 0, 0, (this.opts.d * sx) / 2, (this.opts.d * sy) / 2, this.def.color);
    }
    this.charText.setVisible(!flash);
  }

  position(x: number, y: number): this {
    this.gfx.setPosition(Math.round(x), Math.round(y));
    this.charText.setPosition(Math.round(x), Math.round(y) - 1);
    return this;
  }

  setDepth(v: number): this {
    this.gfx.setDepth(v);
    this.charText.setDepth(v + 0.1);
    return this;
  }

  setVisible(v: boolean): this {
    this.gfx.setVisible(v);
    this.charText.setVisible(v);
    return this;
  }

  destroy(): void {
    this.gfx.destroy();
    this.charText.destroy();
  }
}
