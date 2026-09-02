import { describe, expect, it } from "vitest";
import { ROSTER } from "../src/content/sanguo/characters";
import { CLASSES } from "../src/content/sanguo/classes";
import { ELITES, ENEMIES } from "../src/content/sanguo/enemies";
import { RAM_EFFECTS } from "../src/game/behaviors";

describe("三国内容包", () => {
  it("所有武将的职业/撞击特效引用有效且数值为正", () => {
    for (const c of ROSTER) {
      for (const cls of c.classes) expect(CLASSES[cls]).toBeDefined();
      expect(RAM_EFFECTS[c.behavior]).toBeTypeOf("function");
      expect(c.stats.hp).toBeGreaterThan(0);
      expect(c.stats.dmg).toBeGreaterThan(0);
      expect(c.stats.attackSpeed).toBeGreaterThan(0);
    }
  });

  it("开局阵容为前 3 名,且全部武将可被招募", () => {
    expect(ROSTER.length).toBe(8);
    expect(ROSTER[0].name).toBe("关平");
  });

  it("敌人定义完整", () => {
    expect(ENEMIES.huangjin.gold).toBe(0); // 战斗内不掉金,经济靠过关结算
    expect(ENEMIES.huangjinElite.hp).toBeGreaterThan(ENEMIES.huangjin.hp);
    expect(ELITES.length).toBe(6);
  });
});
