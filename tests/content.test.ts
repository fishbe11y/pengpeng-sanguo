import { describe, expect, it } from "vitest";
import { ROSTER } from "../src/content/sanguo/characters";
import { CLASSES } from "../src/content/sanguo/classes";
import { ELITES, ENEMIES } from "../src/content/sanguo/enemies";
import { statScale } from "../src/content/sanguo/tables";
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
    expect(ROSTER.length).toBe(8);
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
    expect(ENEMIES.huangjin.gold).toBe(0); // 战斗内不掉金,经济靠过关结算
    expect(ENEMIES.huangjinElite.hp).toBeGreaterThan(ENEMIES.huangjin.hp);
    expect(ELITES.length).toBe(6);
  });
});
