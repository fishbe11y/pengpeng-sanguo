import type Phaser from "phaser";
import { C, hex, shade } from "../content/sanguo/palette";
import type { EnemyDef } from "../core/types";
import { drawBrushBar } from "./brush";
import { makeText } from "./text";
import { drawTokenInnerRing, glyphSizeForRadius } from "./token";

/**
 * 黄巾兵系敌人:灰白有机 blob(衬托彩色单位,对齐原作 Seeker 观感),
 * 呼吸蠕动 + 眼睛看向移动目标 + 落地阴影。
 * 精英变体/boss 的行为参数挂在本类上,由场景驱动。
 */
export class Enemy {
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  kx = 0;
  ky = 0;
  hitFlash = 0;
  /** 受击后头顶血条显示 2 秒(对齐原作 show_hp) */
  showHpT = 0;
  dead = false;
  /** 移动方向(场景每步写入),眼睛看向这里 */
  lookX = 0;
  lookY = 0;
  // 蠕动/wander 相位(场景 wander 抖动也会读)
  animT = Math.random() * 10;
  /** 精英变体/行为参数(场景按变体驱动) */
  variant?: string;
  bossKind?: string;
  knockResist = 0;
  /** def 减伤(原版 base_def 25 全体适用,objects.lua:340);未来谋士诅咒可降此值。
   *  命名 defense 以避开 EnemyDef def 字段 */
  defense = 25;
  /** 禁咒(李儒):无法启动新技能 */
  silenceT = 0;
  /** 减速(庞统):移速减半 */
  slowT = 0;
  /** 诅咒(张梁/贾诩/蹋顿):死亡时按 curseKind 爆发,curseDmg 为施加者伤害 */
  curseT = 0;
  curseDmg = 0;
  curseKind?: "bomb" | "void" | "critter";
  speedBuffT = 0;
  chargeT = 0;
  chargeCd = 2;
  windupT = 0;
  abilityT = 2;
  chargeDx = 0;
  chargeDy = 0;
  /** 撞墙标记(张飞震波/马超强推):期间撞墙吃 wallSlamDmg */
  wallSlamT = 0;
  wallSlamDmg = 0;
  /** 震慑道具:眩晕期间不索敌不攻击(场景递减) */
  stunT = 0;
  /** 环绕弹单敌命中冷却(防机关枪) */
  orbCd = 0;
  /** randomizer boss 变色提示 */
  colorOverride?: number;
  /** 实例化后的实际数值(关卡成长曲线在刷怪时写入) */
  dmg: number;
  mvspd: number;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly sceneRef: Phaser.Scene;
  /** 圆内字(F1):懒创建,随单位移动;受击/充能白身帧隐藏 */
  private charText: Phaser.GameObjects.Text | null = null;

  constructor(
    scene: Phaser.Scene,
    readonly def: EnemyDef,
    x: number,
    y: number,
    hpScale = 1,
  ) {
    this.hp = Math.round(def.hp * hpScale);
    this.maxHp = this.hp;
    this.dmg = def.dmg;
    this.mvspd = def.moveSpeed;
    this.x = x;
    this.y = y;
    this.sceneRef = scene;
    this.gfx = scene.add.graphics().setDepth(2);
  }

  /** 圆内字:boss 渠 / 精英变体 贼 / 杂兵 兵 */
  private get glyph(): string {
    if (this.def.id === "huangjinBoss") return "渠";
    if (this.variant) return "贼";
    return "兵";
  }

  /** 碰撞半径:boss 会呼吸(±9%,周期约 3s)——判定随之涨缩,玩家需按时机切入 */
  get radius(): number {
    if (this.def.id !== "huangjinBoss") return this.def.radius;
    return this.def.radius * (1 + 0.09 * Math.sin(this.animT * 2.1));
  }

  get alive(): boolean {
    return !this.dead && this.hp > 0;
  }

  /** 有效移速(疾风渠帅的加速 buff) */
  get speed(): number {
    return this.mvspd * (this.speedBuffT > 0 ? 1.6 : 1);
  }

  draw(): void {
    this.animT += 1 / 60;
    const g = this.gfx;
    g.clear();
    const flash = this.hitFlash > 0;
    const charging = this.windupT > 0 || this.chargeT > 0;
    const r = this.radius * (1 + 0.03 * Math.sin(this.animT * 6));
    // 双层软影子(接地感)
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(this.x, this.y + this.def.radius * 0.85 + 2, r * 2.1, 4);
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(this.x, this.y + this.def.radius * 0.85 + 1, r * 1.4, 3);
    // blob 主体:充能/冲锋中画成白色(对齐原作 headbutter);randomizer 彩虹变色
    const body = flash || charging ? C.fg(0) : (this.colorOverride ?? this.def.color);
    const lumpA = this.animT * 1.7;
    g.fillStyle(body, 1);
    g.fillCircle(this.x, this.y, r);
    g.fillCircle(this.x + Math.cos(lumpA) * r * 0.5, this.y + Math.sin(lumpA) * r * 0.5, r * 0.55);
    g.fillCircle(
      this.x - Math.cos(lumpA * 0.9) * r * 0.5,
      this.y - Math.sin(lumpA * 0.9) * r * 0.5,
      r * 0.45,
    );
    if (!flash && !charging) {
      g.lineStyle(1, shade(body, -3), 1);
      g.strokeCircle(this.x, this.y, r);
    }
    // 圆内字(F1,2026-09-26):内圈环 + 兵/贼/渠,墨字;中心眼睛随之退役(字即脸);
    // 受击/充能白身帧略去,白色团身本身就是预警
    drawTokenInnerRing(g, this.x, this.y, r, r, body, -60);
    if (!flash && !charging && this.def.radius >= 8) {
      const fs = glyphSizeForRadius(this.def.radius);
      this.charText ??= makeText(this.sceneRef, this.x, this.y, this.glyph, {
        color: hex(C.black(2)),
        size: fs,
      });
      this.charText
        .setVisible(true)
        .setOrigin(0.5)
        .setPosition(Math.round(this.x), Math.round(this.y) - 1)
        .setDepth(this.gfx.depth + 0.1);
    } else {
      this.charText?.setVisible(false);
    }
    // 疾风 buff:头顶绿色小三角
    if (this.speedBuffT > 0) {
      g.fillStyle(C.green(0), 1);
      g.fillRect(Math.round(this.x) - 1, Math.round(this.y) - r - 5, 3, 2);
    }
    // 震慑:头顶黄色星点
    if (this.stunT > 0) {
      g.fillStyle(C.yellow(0), 1);
      for (let k = 0; k < 3; k++) {
        g.fillRect(Math.round(this.x) - 5 + k * 4, Math.round(this.y) - r - 6, 2, 2);
      }
    }
    if (this.showHpT > 0 && this.hp < this.maxHp) {
      const bw = this.def.radius * 2;
      const bh = this.def.radius >= 20 ? 3 : 2;
      drawBrushBar(
        g,
        this.x - bw / 2,
        this.y - this.def.radius - (bh + 3),
        bw,
        bh,
        this.hp / this.maxHp,
        C.red(2),
        { headPress: bh >= 3 },
      );
    }
  }

  destroy(): void {
    this.charText?.destroy();
    this.gfx.destroy();
  }
}
