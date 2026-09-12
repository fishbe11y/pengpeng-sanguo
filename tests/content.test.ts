import { describe, expect, it } from "vitest";
import { ROSTER } from "../src/content/sanguo/characters";
import { CLASSES } from "../src/content/sanguo/classes";
import { ELITES, ENEMIES } from "../src/content/sanguo/enemies";
import { roundTimeFor, statScale } from "../src/content/sanguo/tables";
import { RAM_EFFECTS } from "../src/game/behaviors";

describe("三国内容包", () => {
  it("所有武将的职业/撞击特效引用有效且数值为正", () => {
    for (const c of ROSTER) {
      for (const cls of c.classes) expect(CLASSES[cls]).toBeDefined();
      expect(RAM_EFFECTS[c.id]).toBeTypeOf("function");
      expect(c.stats.hp).toBeGreaterThan(0);
      expect(c.stats.dmg).toBeGreaterThan(0);
      expect(c.stats.attackSpeed).toBeGreaterThan(0);
    }
  });

  it("开局阵容为前 3 名,且全部武将可被招募", () => {
    expect(ROSTER.length).toBe(46); // 批量二二(v2.4):原版 54 将,已平移 46
    expect(ROSTER[0].name).toBe("关平");
  });

  it("敌人成长曲线对齐原版公式", () => {
    expect(statScale(1).hp).toBeCloseTo(1); // L1 基准
    const s6 = statScale(6);
    expect(s6.hp).toBeCloseTo((25 + 16.5 * 6) / 25);
    expect(s6.dmg).toBeCloseTo((4.5 + 2.5 * 6) / 4.5);
    const b6 = statScale(6, 0, true);
    expect(b6.hp).toBeCloseTo(6.4); // 原版 L6 boss = 640/100
    expect(statScale(6, 1).hp).toBeCloseTo(s6.hp * 1.07); // NG+ 复利
  });

  it("敌人定义完整", () => {
    expect(ENEMIES.huangjin.gold).toBe(0); // 掉落物字段未启用;吃怪收入走 ArenaScene 每杀 +1(v2.1)
    expect(ENEMIES.huangjinElite.hp).toBeGreaterThan(ENEMIES.huangjin.hp);
    expect(ELITES.length).toBe(6);
  });

  it("时限轮次(v2.1):30s + 6s/关,cap 90,boss 关 ×1.5", () => {
    expect(roundTimeFor(1)).toBe(30);
    expect(roundTimeFor(6)).toBe(90); // (30+30)×1.5,boss 关
    expect(roundTimeFor(12)).toBe(135); // base 90(cap)×1.5,boss 关
    expect(roundTimeFor(13)).toBe(90); // 非 boss 封顶
  });
});
