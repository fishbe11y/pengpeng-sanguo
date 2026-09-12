# 内容补齐实施计划(差距清单 → 四步走)

> 依据:`ROADMAP.md` 差距清单(f3f8f48);数值一律以原版为锚(`snkrx-heroes.md`)。
> 顺序已获用户认可:①暂停 → ②撞墙道具族 + L25 终局 boss → ③道具池商店化 → ④召唤物/环绕弹。
> 每步独立 commit + 测试 + 无头冒烟(隐藏面板)。

## 0. ✅ 合星机制已对齐原版(56547b3)

- 原版:商店**重复购买同名英雄直接升级**(1→2→3,每次花 tier 金),到 3★ 共 3×tier
- 我们:重复购买累积,**2 张同名合成升星**(economy.ts applyBuy),到 3★ 共 5×tier;README"3 合 1"表述不准,实为 2+2
- 用户拍板"都先按原版来":applyBuy 已改为买同名直接 +1 级(3 次 tier 到 3★),删 s1/s2 副本计数,README 修正

## 1. ✅ 战斗内暂停菜单(3c73220)

- ESC / P(手柄 Start)→ 复用 choosing 的暂停通道 → 浮层:继续 / 设置 / 回主菜单(自动 saveRun)
- 原版参照 main.lua:1844-1862(慢动作过渡进暂停,按钮式浮层)
- 触点:ArenaScene(新增 paused 标志,step 顶部短路);复用 makeText/面板绘制
- 验收:已通过 —— 冻结/开关持久化/恢复/回主菜单+存档 无头全链路验证;ESC/P 呼出,浮层含震屏/伤害数字快捷开关

## 2. ✅ 撞墙道具族 + L25 终局 boss

### 新锦囊(受击反应系,平移自原版道具)
| 道具 | 原版效果(出处) | 撞击体系落点 |
|---|---|---|
| porcupine_technique | 受击向 8 方向发射刺弹(pierce 1000, ricochet 2, dmg=self.dmg)player.lua:1641-1652 | 蛇身任意节受击触发,弹从受击节位置发射 |
| kinetic_bomb | 受击击退周围 r96 敌人(推力 30-50)player.lua:1633-1639 | 蛇身任意节受击触发击退脉冲 |
| heavy_impact | 被推敌人撞墙吃推力伤害 enemies.lua:385-389 | wallSlam 伤害对全体蛇身推撞生效(现在只有张飞/马超) |
| tremor | 敌人撞墙时 AoE push_force/2 enemies.lua:391-397 | 撞墙点对周围敌人 AoE |
| fracture | 敌人撞墙碎裂 6 弹 enemies.lua:399-408 | 撞墙点向 6 方向弹幕 |

- 触点:damageUnit 新增受击钩子(`onUnitDamaged`);敌人撞墙段(已有 wallSlam)扩展道具分支
- 钩子为全局性:拥有道具 = 全队生效(与原版一致)

### L25 终局 boss randomizer
- isBossLevel:25 也返回 true(原版 level_to_boss[25]='randomizer',main.lua:1577)
- bossKind "randomizer":每 6s 随机施放 爆炸/召唤/力场/加速 之一(enemies.lua:112-140);
  原版"爆炸"是秒杀自家小怪,我们改为对蛇头位置的大 AoE(撞击体系下更直接);
  变色提示(每 0.07s 随机色)照抄,给玩家"要变招了"的预兆
- L25 通关演出:advanceAfterClear 已有"通关"大字,无需改
- 已知:原版 L25 曲线假设 12 人满编+道具,低人数队伍会速冻(记入技术债,平衡期处理)

## 3. 道具池商店化(最大工程,可再分两步)

### 池扩展:18 → ~40
- 保留现有 18 个(语义不变)
- 平移原版撞击/受击/经济系:heavy_impact、tremor、fracture、porcupine_technique、kinetic_bomb、
  malediction(诅咒增伤)、hextouch(闪电注入)、lightning_strike、divine_punishment、
  hive(蛇身周期出流寇)、baneling_burst、blunt_arrow(撞击击退弹)、meat_shield(蛇身减伤)……
- 每个新道具 = 一条 PASSIVES 定义 + apply(mods) 或事件钩子;按"撞后发生什么"优先排序

### 商店购买与升级
- 商店左侧新增道具卡区(原版布局:4 列网格,buy_screen.lua:391-399),3~4 张在售
- 购买花费 = 道具 tier;重复购买 = 道具升级(原版 ItemCard 带 xp/level,部分 unlevellable)
- 4 选 1 保留为免费获取途径;商店等级影响道具品阶权重(与单位卡同规则)
- 存档:run.passives 增加 level 字段(默认 1,旧档迁移补 1)

### 触点
- passives.ts(池+apply)、ShopScene(道具卡区 UI/热区/购买)、mods.ts(新字段)、
  ArenaScene(事件钩子:受击/撞墙/击杀)、tables.ts(道具权重)

## 4. 召唤物/环绕弹(最后)

- **环绕弹**(psyker_orbs / orbitism):每节蛇身挂 1 颗环绕弹(半径 ~14 旋转),
  接触敌人造成 dmg×0.5,psyker 系羁绊强化数量/伤害;实现 = Unit 挂 Orb 子对象,复用碰撞
- **召唤物**:道具触发的自动炮台(站桩射击最近敌人,寿命 8~12s,原版 Sentry/Automaton 原型)
  与自爆构造体(冲向最近敌人爆炸,原版 Saboteur);新 Construct 类,复用 Enemy 的移动/碰撞原语
- 定位:撞击是主输出,召唤物/环绕弹是"放置型支援",不抢节奏

## 验收总则

- 每步:typecheck + 全测试 + 无头冒烟;新道具逐个有测试(mods/钩子路径)
- 数值:凡原版有的照抄并标注出处;新造数值(如道具金价)标注"自定,待调"
- 全部完成后:玩法内容覆盖率对原版 ~85%(英雄数除外),进 Stage 6 Steam
