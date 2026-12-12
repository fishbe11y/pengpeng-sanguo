import { describe, expect, it } from "vitest";
import { AURAS, CHARACTER_BY_ID, ROSTER } from "../src/content/sanguo/characters";
import { PASSIVE_BY_ID, computeMods } from "../src/content/sanguo/passives";
import type { CombatEnemy, CombatUnit, CombatWorld, PassiveCombatWorld } from "../src/core/combat";
import { freshRun } from "../src/core/economy";
import { dispatchPassiveHook } from "../src/core/items";
import { baseMods } from "../src/core/mods";
import { Rng } from "../src/core/rng";
import { HERO_ON_KILL, HERO_PERIODICS, RAM_EFFECTS } from "../src/game/behaviors";

function makeUnit(id: string, overrides?: Partial<CombatUnit>): CombatUnit {
  const def = CHARACTER_BY_ID[id as keyof typeof CHARACTER_BY_ID];
  return {
    def,
    stats: { ...def.stats },
    level: 1,
    maxHp: def.stats.hp,
    alive: true,
    x: 100,
    y: 100,
    hp: def.stats.hp,
    blessing: false,
    ...overrides,
  };
}

function makeEnemy(overrides?: Partial<CombatEnemy>): CombatEnemy {
  return {
    def: { id: "huangjin", radius: 11 },
    maxHp: 40,
    radius: 11,
    alive: true,
    x: 120,
    y: 100,
    hp: 40,
    kx: 0,
    ky: 0,
    silenceT: 0,
    slowT: 0,
    curseT: 0,
    curseDmg: 0,
    wallSlamT: 0,
    wallSlamDmg: 0,
    stunT: 0,
    ...overrides,
  };
}

function makeMockPassiveWorld(overrides?: Partial<PassiveCombatWorld>) {
  const damaged: { target: CombatEnemy; dmg: number; force: number }[] = [];
  const knocked: { target: CombatEnemy; force: number }[] = [];
  const projectiles: { x: number; y: number; dmg: number; rawDmg?: boolean; pierce?: number }[] = [];
  const goldAdded: number[] = [];
  const hardens: number[] = [];
  const messages: string[] = [];

  const world: PassiveCombatWorld = {
    units: [],
    enemies: [],
    fx: {
      hitCircle: () => {},
      burst: () => {},
      slash: () => {},
      streak: () => {},
      damageText: () => {},
    },
    rng: new Rng(1),
    strategistCount: 0,
    lastStandApplied: false,
    queryEnemies: () => world.enemies,
    dealDamage: (target, dmg, _dx, _dy, force) => {
      damaged.push({ target, dmg, force });
    },
    knockEnemy: (target, _dx, _dy, force) => {
      knocked.push({ target, force });
    },
    spawnProjectile: (x, y, _vx, _vy, dmg, _color, opts) => {
      projectiles.push({ x, y, dmg, rawDmg: opts?.rawDmg, pierce: opts?.pierce });
    },
    addGold: (amount) => {
      goldAdded.push(amount);
    },
    triggerHarden: (duration) => {
      hardens.push(duration);
    },
    shake: () => {},
    message: (text) => {
      messages.push(text);
    },
    ...overrides,
  };
  return { world, damaged, knocked, projectiles, goldAdded, hardens, messages };
}

describe("核心修饰层修复与羁绊叠加", () => {
  it("遗志(yizhi)增加 deathEmpower,军师(junshi)增加 shopXpBonus,千斤(qianjin)减伤", () => {
    const run = freshRun();
    run.passives.push(
      { id: "yizhi", level: 1, xp: 0 },
      { id: "junshi", level: 1, xp: 0 },
      { id: "qianjin", level: 1, xp: 0 },
    );
    const m = computeMods(run);
    expect(m.deathEmpower).toBeCloseTo(0.06);
    expect(m.shopXpBonus).toBe(1);
    expect(m.incomingDmgMult).toBeCloseTo(0.85);
  });

  it("4 骑羁绊保留 2 骑的 +15% 移速加成并叠加撞击 ×2", () => {
    const run = freshRun();
    run.party = [
      { id: "machao", level: 1 },
      { id: "zhaoyun", level: 1 },
      { id: "ganning", level: 1 },
      { id: "lvbu", level: 1 },
    ];
    const m = computeMods(run);
    expect(m.moveMult).toBeCloseTo(1.15);
    expect(m.ramDmgMult).toBeCloseTo(2);
  });
});

describe("CombatHooks 锦囊统一派发管线", () => {
  it("撞墙系钩子(heavy_impact / tremor / fracture)按 pushSpd 正确派发", () => {
    const run = freshRun();
    run.passives.push(
      { id: "heavy_impact", level: 1, xp: 0 },
      { id: "tremor", level: 1, xp: 0 },
      { id: "fracture", level: 1, xp: 0 },
    );
    const e1 = makeEnemy({ x: 10, y: 100 });
    const e2 = makeEnemy({ x: 20, y: 100 });
    const { world, damaged, projectiles } = makeMockPassiveWorld({ enemies: [e1, e2] });

    dispatchPassiveHook(run, PASSIVE_BY_ID, "onEnemyWallSlam", world, e1, 10, 100, 200);
    // heavy_impact 对 e1 造成 200/25=8;tremor 对范围内 e1/e2 各造成 200/50=4
    expect(damaged.length).toBe(3);
    expect(damaged[0].dmg).toBeCloseTo(8);
    expect(damaged[1].dmg).toBeCloseTo(4);
    expect(damaged[2].dmg).toBeCloseTo(4);
    // fracture 产生 6 枚碎片弹
    expect(projectiles.length).toBe(6);
    expect(projectiles[0].dmg).toBeCloseTo(5);
  });

  it("受击钩子(porcupine_technique / kinetic_bomb)产生 8 刺弹与击退", () => {
    const run = freshRun();
    run.passives.push(
      { id: "porcupine_technique", level: 1, xp: 0 },
      { id: "kinetic_bomb", level: 1, xp: 0 },
    );
    const u = makeUnit("guanping", { x: 100, y: 100 });
    const e = makeEnemy({ x: 140, y: 100 });
    const { world, projectiles, knocked } = makeMockPassiveWorld({ units: [u], enemies: [e] });

    dispatchPassiveHook(run, PASSIVE_BY_ID, "onUnitHurt", world, u);
    expect(projectiles.length).toBe(8);
    expect(projectiles[0].pierce).toBe(2);
    expect(knocked.length).toBe(1);
    expect(knocked[0].force).toBe(150);
  });

  it("击杀钩子(ceremonial_dagger)发射等于死者最大生命的原始伤害追踪弹", () => {
    const run = freshRun();
    run.passives.push({ id: "ceremonial_dagger", level: 1, xp: 0 });
    const e = makeEnemy({ maxHp: 137.4 });
    const { world, projectiles } = makeMockPassiveWorld();

    dispatchPassiveHook(run, PASSIVE_BY_ID, "onEnemyKill", world, e);
    expect(projectiles.length).toBe(1);
    expect(projectiles[0].dmg).toBe(137);
    expect(projectiles[0].rawDmg).toBe(true);
  });

  it("阵亡钩子(hardening / last_stand):背水仅剩 1 人时回满血加属性且只触发一次", () => {
    const run = freshRun();
    run.passives.push({ id: "hardening", level: 1, xp: 0 }, { id: "last_stand", level: 1, xp: 0 });
    const dead = makeUnit("guanping", { hp: 0, alive: false });
    const survivor = makeUnit("zhangfei", { hp: 20, maxHp: 140 });
    const { world, hardens, messages } = makeMockPassiveWorld({ units: [survivor] });

    dispatchPassiveHook(run, PASSIVE_BY_ID, "onUnitDeath", world, dead);
    expect(hardens).toEqual([3]);
    expect(world.lastStandApplied).toBe(true);
    expect(survivor.hp).toBe(140);
    expect(survivor.stats.dmg).toBeCloseTo(12);
    expect(messages).toContain("背水一战!");

    // 再次触发不会重复叠加属性
    survivor.hp = 50;
    dispatchPassiveHook(run, PASSIVE_BY_ID, "onUnitDeath", world, dead);
    expect(survivor.hp).toBe(50);
    expect(survivor.stats.dmg).toBeCloseTo(12);
  });

  it("天罚(divine_punishment):无谋士时不造成伤害,有 2 名谋士时造成 20 点全屏伤害", () => {
    const run = freshRun();
    run.passives.push({ id: "divine_punishment", level: 1, xp: 0 });
    const e = makeEnemy();
    const noStrat = makeMockPassiveWorld({ enemies: [e], strategistCount: 0 });
    dispatchPassiveHook(run, PASSIVE_BY_ID, "onPeriodic5s", noStrat.world);
    expect(noStrat.damaged.length).toBe(0);

    const twoStrat = makeMockPassiveWorld({ enemies: [e], strategistCount: 2 });
    dispatchPassiveHook(run, PASSIVE_BY_ID, "onPeriodic5s", twoStrat.world);
    expect(twoStrat.damaged.length).toBe(1);
    expect(twoStrat.damaged[0].dmg).toBe(20);
  });
});

describe("英雄击杀钩子与确定性 RNG", () => {
  function makeMockCombatWorld(overrides?: Partial<CombatWorld>) {
    const critters: { x: number; y: number; dmg: number }[] = [];
    const gold: number[] = [];
    const damaged: CombatEnemy[] = [];
    const world: CombatWorld = {
      units: [],
      enemies: [],
      fx: {
        hitCircle: () => {},
        burst: () => {},
        slash: () => {},
        streak: () => {},
        damageText: () => {},
      },
      mods: baseMods(),
      rng: new Rng(42),
      spawnProjectile: () => {},
      dealDamage: (target) => {
        damaged.push(target);
      },
      delayedBlast: () => {},
      dotArea: () => {},
      empower: () => {},
      pullAt: () => {},
      deployTurret: () => {},
      deployCritter: (x, y, dmg) => {
        critters.push({ x, y, dmg });
      },
      deployBomb: () => {},
      deployHealTree: () => {},
      placeDecoy: () => {},
      healLowestUnit: () => {},
      blessLowestUnit: () => {},
      addGold: (amount) => {
        gold.push(amount);
      },
      ...overrides,
    };
    return { world, critters, gold, damaged };
  }

  it("潘凤(panfeng)与张绣(zhangxiu)击杀钩子从 ROSTER 自动派生并按星级生效", () => {
    const killed = makeEnemy({ x: 50, y: 60 });
    const pf1 = makeUnit("panfeng", { level: 1 });
    const pf3 = makeUnit("panfeng", { level: 3 });
    const zx1 = makeUnit("zhangxiu", { level: 1 });
    const zx3 = makeUnit("zhangxiu", { level: 3 });

    const { world, critters, gold } = makeMockCombatWorld();
    HERO_ON_KILL.panfeng?.(pf1, world, killed);
    HERO_ON_KILL.panfeng?.(pf3, world, killed);
    expect(critters).toHaveLength(3);

    HERO_ON_KILL.zhangxiu?.(zx1, world, killed);
    HERO_ON_KILL.zhangxiu?.(zx3, world, killed);
    expect(gold).toEqual([1, 2]);
  });

  it("法正(fazheng)同一种子下随机爆裂目标完全可复现", () => {
    const enemiesA = [
      makeEnemy({ x: 10, y: 10 }),
      makeEnemy({ x: 200, y: 200 }),
      makeEnemy({ x: 400, y: 400 }),
    ];
    const enemiesB = [
      makeEnemy({ x: 10, y: 10 }),
      makeEnemy({ x: 200, y: 200 }),
      makeEnemy({ x: 400, y: 400 }),
    ];
    const self = makeUnit("fazheng", { level: 1 });
    const ctx = { dirX: 1, dirY: 0, impactX: 100, impactY: 100, phantomR: 12, mult: 1 };

    const a = makeMockCombatWorld({ enemies: enemiesA, rng: new Rng(99) });
    const b = makeMockCombatWorld({ enemies: enemiesB, rng: new Rng(99) });
    RAM_EFFECTS.fazheng(self, a.world, ctx);
    RAM_EFFECTS.fazheng(self, b.world, ctx);
    expect(a.damaged.map((e) => e.x)).toEqual(b.damaged.map((e) => e.x));
  });
});

describe("单点 HeroSpec 派生一致性", () => {
  it("AURAS、RAM_EFFECTS、HERO_PERIODICS 与 ROSTER 保持严格一致", () => {
    const auraIds = ROSTER.filter((c) => c.aura).map((c) => c.id);
    expect(Object.keys(AURAS).sort()).toEqual(auraIds.sort());
    expect(auraIds.sort()).toEqual(["diaochan", "liubei", "lusu", "zhenmi"]);

    const periodicIds = ROSTER.filter((c) => c.periodic).map((c) => c.id);
    expect(Object.keys(HERO_PERIODICS).sort()).toEqual(periodicIds.sort());
    expect(periodicIds.sort()).toEqual([
      "dengai",
      "jushou",
      "mifuren",
      "mulu",
      "xunyu",
      "xushu",
      "zhangjiao",
      "zuoci",
    ]);

    for (const c of ROSTER) {
      expect(RAM_EFFECTS[c.id]).toBeTypeOf("function");
    }
  });
});
