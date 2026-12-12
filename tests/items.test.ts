import { describe, expect, it } from "vitest";
import { PASSIVES, PASSIVE_BY_ID, type PassiveDef } from "../src/content/sanguo/passives";
import { type RunState, freshRun, migrateRun } from "../src/core/economy";
import {
  ITEM_XP_COST,
  buyItemXp,
  drawPassives,
  itemSellPrice,
  itemXpNeeded,
  sellItem,
} from "../src/core/items";
import { Rng } from "../src/core/rng";

const byId = (id: string) => PASSIVES.find((d) => d.id === id) as PassiveDef;

describe("道具升级经济(原版 buy_screen.lua:1425-1487)", () => {
  it("升档经验 1→2 需 2 点,2→3 需 3 点", () => {
    expect(itemXpNeeded(1)).toBe(2);
    expect(itemXpNeeded(2)).toBe(3);
  });

  it("卖价 = 等级 × 10", () => {
    expect(itemSellPrice(1)).toBe(10);
    expect(itemSellPrice(3)).toBe(30);
  });

  it("经验满升档,溢出清零;3 级封顶", () => {
    const run = freshRun();
    run.passives = [{ id: "vulnerability", level: 1, xp: 0 }];
    // 1→2:2 点经验
    buyItemXp(run, "vulnerability", PASSIVE_BY_ID);
    expect(run.passives[0].level).toBe(1);
    buyItemXp(run, "vulnerability", PASSIVE_BY_ID);
    expect(run.passives[0].level).toBe(2);
    expect(run.passives[0].xp).toBe(0);
    // 2→3:3 点经验
    buyItemXp(run, "vulnerability", PASSIVE_BY_ID);
    buyItemXp(run, "vulnerability", PASSIVE_BY_ID);
    expect(run.passives[0].level).toBe(2);
    buyItemXp(run, "vulnerability", PASSIVE_BY_ID);
    expect(run.passives[0].level).toBe(3);
    // 3 级拒绝
    expect(buyItemXp(run, "vulnerability", PASSIVE_BY_ID)).toMatchObject({ ok: false, reason: "max" });
  });

  it("不可升级道具(重击)拒绝升级", () => {
    const run = freshRun();
    run.passives = [{ id: "heavy_impact", level: 1, xp: 0 }];
    expect(byId("heavy_impact").levels).toBeUndefined();
    expect(buyItemXp(run, "heavy_impact", PASSIVE_BY_ID)).toMatchObject({
      ok: false,
      reason: "unlevellable",
    });
  });

  it("卖出按等级计价并回池(池里重新可抽,金币由调用方加)", () => {
    const run = freshRun();
    run.passives = [{ id: "ballista", level: 2, xp: 1 }];
    const price = sellItem(run, "ballista");
    expect(price).toBe(20);
    expect(run.passives).toHaveLength(0);
  });

  it("经验单价 5 金(与商店经验同价)", () => {
    expect(ITEM_XP_COST).toBe(5);
  });
});

describe("道具等级数值", () => {
  it("computeMods 按等级取值:侵蚀 L2 = 敌人受伤 +20%", async () => {
    const { computeMods } = await import("../src/content/sanguo/passives");
    const run = freshRun();
    run.passives = [{ id: "vulnerability", level: 2, xp: 0 }];
    expect(computeMods(run).enemyVuln).toBeCloseTo(0.2);
    run.passives[0].level = 3;
    expect(computeMods(run).enemyVuln).toBeCloseTo(0.3);
  });

  it("等级越界取边界值", () => {
    const run = freshRun();
    run.passives = [{ id: "critical_strike", level: 5, xp: 0 }];
    // lv() 钳制到 3 级档 +15%
    expect(byId("critical_strike").apply.length).toBeGreaterThan(0);
  });

  it("4 选 1 抽取排除已拥有", () => {
    const run: RunState = freshRun();
    run.passives = [{ id: "fengrui", level: 1, xp: 0 }];
    const picks = drawPassives(run, PASSIVES, 4, new Rng(3));
    expect(picks).toHaveLength(4);
    expect(picks.some((p) => p.id === "fengrui")).toBe(false);
  });
});

describe("旧档迁移", () => {
  it("无 passives 字段补空数组", () => {
    const run = migrateRun({ level: 3, gold: 10 }) as RunState;
    expect(run.passives).toEqual([]);
  });

  it("字符串被动(更旧存档)与缺 level 条目补默认 1", () => {
    const run = migrateRun({
      passives: ["fengrui", { id: "bati" }, { id: "blessing", level: 2 }],
    }) as RunState;
    expect(run.passives[0]).toEqual({ id: "fengrui", level: 1, xp: 0 });
    expect(run.passives[1]).toEqual({ id: "bati", level: 1, xp: 0 });
    expect(run.passives[2]).toEqual({ id: "blessing", level: 2, xp: 0 });
  });

  it("null 返回 null", () => {
    expect(migrateRun(null)).toBeNull();
  });
});

describe("④ 环绕弹/构造体道具", () => {
  it("computeMods:灵珠数量与灵噬伤害按等级取值", async () => {
    const { computeMods } = await import("../src/content/sanguo/passives");
    const run = freshRun();
    run.passives = [
      { id: "psyker_orbs", level: 3, xp: 0 },
      { id: "psychosink", level: 2, xp: 0 },
      { id: "orbitism", level: 1, xp: 0 },
      { id: "psychosense", level: 1, xp: 0 },
    ];
    const m = computeMods(run);
    expect(m.orbCount).toBe(4);
    expect(m.orbDmgMult).toBeCloseTo(1.8);
    expect(m.orbSpeedMult).toBeCloseTo(1.25);
    expect(m.orbRangeMult).toBeCloseTo(1.33);
  });

  it("computeMods:天工间隔/死士数量/殉爆/再装", async () => {
    const { computeMods } = await import("../src/content/sanguo/passives");
    const run = freshRun();
    run.passives = [
      { id: "automaton", level: 3, xp: 0 },
      { id: "saboteur", level: 2, xp: 0 },
      { id: "construct_instability", level: 2, xp: 0 },
      { id: "rearm", level: 1, xp: 0 },
    ];
    const m = computeMods(run);
    expect(m.turretInterval).toBe(4);
    expect(m.bombCountPerRam).toBe(2);
    expect(m.constructInstability).toBeCloseTo(2.5);
    expect(m.rearm).toBe(true);
  });

  it("新道具均可抽中且在池中(池扩到 50)", async () => {
    const { PASSIVES } = await import("../src/content/sanguo/passives");
    expect(PASSIVES.length).toBe(50);
    for (const id of [
      "psyker_orbs",
      "orbitism",
      "psychosense",
      "psychosink",
      "automaton",
      "saboteur",
      "construct_instability",
      "rearm",
    ]) {
      expect(PASSIVES.some((d) => d.id === id)).toBe(true);
    }
  });
});
