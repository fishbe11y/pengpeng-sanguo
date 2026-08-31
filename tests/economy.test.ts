import { describe, expect, it } from "vitest";
import { ROSTER } from "../src/content/sanguo/characters";
import { GOLD_GAINED, MAX_WAVES, SHOP_ODDS } from "../src/content/sanguo/tables";
import {
  MAX_UNITS_BASE,
  type PartyMember,
  addShopXp,
  applyBuy,
  drawCardId,
  freshRun,
  interestOf,
  salePrice,
} from "../src/core/economy";
import { Rng } from "../src/core/rng";

describe("applyBuy 合成", () => {
  it("买新单位入队;超上限拦截", () => {
    const party: PartyMember[] = [];
    expect(applyBuy(party, "guanping", 2).ok).toBe(true);
    expect(applyBuy(party, "huatuo", 2).ok).toBe(true);
    const r = applyBuy(party, "zhangfei", 2);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("units");
  });

  it("已有 1 副本时再买一本 → 合成 2★(共 3 个 1★)", () => {
    const party: PartyMember[] = [{ id: "guanping", level: 1, s1: 1, s2: 0 }];
    applyBuy(party, "guanping", 7);
    expect(party[0].level).toBe(2);
    expect(party[0].s1).toBe(0);
    expect(party.length).toBe(1);
  });

  it("2★ + 两个 2★ 副本 → 3★(共 9 个 1★)", () => {
    const party: PartyMember[] = [{ id: "zhangfei", level: 2, s1: 0, s2: 0 }];
    applyBuy(party, "zhangfei", 7);
    expect(party[0].level).toBe(2);
    expect(party[0].s2).toBe(1);
    applyBuy(party, "zhangfei", 7);
    expect(party[0].level).toBe(3);
  });

  it("3★ 满级再买被拒", () => {
    const party: PartyMember[] = [{ id: "guanping", level: 3, s1: 0, s2: 0 }];
    const r = applyBuy(party, "guanping", 7);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("max");
  });

  it("合成不受队伍上限限制(仅新单位受限)", () => {
    const party: PartyMember[] = [{ id: "guanping", level: 1, s1: 1, s2: 0 }];
    const limit = MAX_UNITS_BASE; // 视为已满员
    expect(party.length <= limit).toBe(true);
    const r = applyBuy(party, "guanping", limit - 999);
    expect(r.ok).toBe(true);
    expect(party[0].level).toBe(2);
  });
});

describe("商店抽卡", () => {
  it("同种子确定性,且抽出的武将合法", () => {
    const a = drawCardId(ROSTER, SHOP_ODDS[0], new Rng(7));
    const b = drawCardId(ROSTER, SHOP_ODDS[0], new Rng(7));
    expect(a).toBe(b);
    expect(ROSTER.some((c) => c.id === a)).toBe(true);
  });

  it("Lv5 卡池能抽出 4 费武将(统计)", () => {
    const rng = new Rng(99);
    const tiers = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const id = drawCardId(ROSTER, SHOP_ODDS[4], rng);
      tiers.add(ROSTER.find((c) => c.id === id)!.tier);
    }
    expect(tiers.has(4)).toBe(true);
    expect(tiers.has(1)).toBe(true); // 5% 权重不至于为零
  });
});

describe("卖价与利息", () => {
  it("卖价:星级倍率 + 未合成副本折价", () => {
    expect(salePrice({ id: "guanping", level: 1, s1: 0, s2: 0 }, 1)).toBe(1);
    expect(salePrice({ id: "zhangfei", level: 2, s1: 0, s2: 0 }, 3)).toBe(6);
    expect(salePrice({ id: "zhangfei", level: 3, s1: 0, s2: 0 }, 3)).toBe(18);
    expect(salePrice({ id: "guanping", level: 1, s1: 2, s2: 1 }, 1)).toBe(1 + 2 + 2);
  });

  it("利息:每 5 金 1 利,上限 5", () => {
    expect(interestOf(0)).toBe(0);
    expect(interestOf(24)).toBe(4);
    expect(interestOf(25)).toBe(5);
    expect(interestOf(100)).toBe(5);
  });
});

describe("商店经验", () => {
  it("满需求升 1 级,溢出结转,Lv5 封顶", () => {
    const run = freshRun();
    expect(run.shopLevel).toBe(1);
    addShopXp(run, 3);
    expect(run.shopLevel).toBe(2);
    expect(run.shopXp).toBe(0);
    addShopXp(run, 100);
    expect(run.shopLevel).toBe(5);
    expect(run.shopXp).toBeLessThanOrEqual(1);
  });
});

describe("关卡表", () => {
  it("25 关一循环,数值区间合法", () => {
    expect(MAX_WAVES.length).toBe(25);
    expect(GOLD_GAINED.length).toBe(25);
    expect(MAX_WAVES[0]).toBe(2);
    expect(MAX_WAVES[24]).toBe(25);
    for (const [lo, hi] of GOLD_GAINED) expect(lo).toBeLessThanOrEqual(hi);
  });
});
