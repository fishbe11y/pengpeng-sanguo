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

## 3. ✅ 道具池商店化

### 池扩展:23 → 42(已实现)
- 保留现有 23 个(18 自定 + ② 的 5 个撞墙族,均不可升级)
- 新增 19 个原版锚定道具(数值出处 main.lua:1306-1400):
  - 敌人削弱系(可升级):侵蚀 vulnerability(受伤 +10/20/30%)、缚时 temporal_chains(移速 -10/20/30%)、慑敌 intimidation(生成生命 -10/20/30%)、处决 culling_strike(精英 10/20/30% 斩杀线)
  - 暴击/治疗/弹幕系(可升级):会心 critical_strike、赐福 blessing、强弩 ballista(弹幕伤害,作用于 spawnProjectile 统一入口)、震荡 amplify / 扩域 magnify(作用于张飞/马超/诸葛亮撞击 AoE)
  - 撞击事件系(可升级):回旋 ouroboros_technique_r(蛇头转向发射 2/3/4 弹/秒)、分担 crucio(受击反弹全敌 20/30/40%)、刺杀 assassination(骑系蛇头普撞减半/暴击 ×8/10/12)、震慑 stunning_strike(眩晕 2s)、冲撞 kinetic_strike(强推)
  - 击杀/生存/经济系(不可升级):献祭匕 ceremonial_dagger(匕首伤害=死者最大生命,enemies.lua:646-655)、幸运 lucky_strike(8% 掉 2 金,金额自定)、背水 last_stand、硬化 hardening(-60% 受伤 3s,原版 +150% defense 折算)、天罚 divine_punishment(每 5s 全敌 10×谋士数,player.lua:940-961)
- hive/baneling_burst/meat_shield 依赖"我方流寇"系统,顺延到 ④;诅咒系(malediction/hextouch)无 curser 职业,不做

### 升级与卖出(原版精确对齐 buy_screen.lua:1425-1487)
- 原版商店**不出售道具**,只经营已拥有道具:左键 5 金 +1 经验,1→2 级需 2 经验、2→3 级需 3 经验;右键卖出返 10/20/30 金回池(移除即回池)
- 道具来源保持过关 4 选 1(level 1 入手);不可升级 = `levels` 字段缺失(unlevellable_items 同名单逻辑)
- 存档:run.passives 带 level/xp;economy.migrateRun 统一迁移旧档(缺字段补 1/0,字符串条目兼容)

### 触点(已实现)
- passives.ts(池+apply(m,level)+升级经济)、ShopScene(卡片压缩 + 底部 8 格道具条 + 悬停提示 + 点击/右键)、
  mods.ts(12 个新字段)、ArenaScene(天罚计时/眩晕/处决/幸运/献祭匕/分担/背水/硬化/回旋/慑敌缚时刷怪削减)、
  Projectile(homing 追踪)、Enemy(stunT)
- 已知偏差:幸运简化为击杀判定(原版为攻击标记掉落);刺杀只作用于蛇头接触伤害(撞击特效全额)

## 4. ✅ 召唤物/环绕弹

### 环绕弹(psyker 系,数值照抄原版 main.lua)
- 灵珠 psyker_orbs:+1/2/4 颗环绕弹,绕蛇头旋转(基础半径 14、角速度 2.5rad/s,自定),
  接触造成蛇头 50% 伤害(单敌 0.5s 命中冷却防机关枪)
- 环轨 orbitism:转速 +25/50/75%;灵视 psychosense:半径 +33/66/99%;灵噬 psychosink:伤害 +40/80/120%

### 构造体(新 game/Construct 类,敌人不索敌、无生命)
- 天工 automaton(自定,锚定原版 Sentry"每 7s 部署炮塔"):每 8/6/4 秒在蛇头处布置炮台,
  每 1.2s 射击最近敌人(伤害=蛇头×0.8),寿命 10s
- 死士 saboteur(自定,锚定原版 Saboteur"冲撞自爆 2×AoE"):每次吞噬撞击放出 1/2/3 枚自爆体,
  冲向最近敌人接触爆炸(伤害=蛇头×0.8,r24)
- 殉爆 construct_instability(原版数值 100/150/200%):构造体寿命耗尽时爆炸
- 再装 rearm(不可升级,原版语义):构造体攻击重复一次(炮台双发)
- 爆炸范围吃扩域、伤害吃震荡,弹幕伤害吃强弩(走 spawnProjectile 统一入口)

### 顺延/挂起
- 我方流寇系(hive/baneling_burst/meat_shield/infesting_strike)需要敌方 AI 可索敌友方单位,
  在撞击体系下价值存疑,挂起待平衡期评估
- 定位原则:召唤物/环绕弹是"放置型支援",不抢撞击的输出节奏

## 验收总则

- 每步:typecheck + 全测试 + 无头冒烟;新道具逐个有测试(mods/钩子路径)
- 数值:凡原版有的照抄并标注出处;新造数值(如道具金价)标注"自定,待调"
- 全部完成后:玩法内容覆盖率对原版 ~85%(英雄数除外),进 Stage 6 Steam
