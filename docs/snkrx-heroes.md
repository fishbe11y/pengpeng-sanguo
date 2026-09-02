# 原版 SNKRX 英雄与伤害机制参考

> 对原仓库(V:\SNKRX,Lua/LÖVE)代码级调研的整理,作为战斗系统设计决策的参考。
> 所有结论均来自原代码,关键处标注 文件:行号。原版代码 MIT,机制可借鉴,素材不可用。

## 总览

- **54 个可玩英雄 + 3 个未启用**(Saboteur/Hunter/Illusionist 注释掉了;Lich/Launcher 代码完整但 tier 被注释)
- 英雄名单:`main.lua:275-333`;职业构成:`main.lua:455-513`;价格(tier 1-4,购买价=tier):`main.lua:1022-1079`
- 英雄等级 1-3(局内用商店经验升级,3★ 特效即 `self.level == 3` 分支)
- **19 个职业**:`explorer/psyker/warrior/mage/nuker/rogue/healer/enchanter/conjurer/curser/forcer/swarmer/voider/sorcerer/mercenary/ranger…`
- **职业不是攻击方式,是"属性包 + 羁绊"**:每个英雄有独立的攻击逻辑与硬编码冷却(2~8s)和索敌半径(`attack_sensor`,36~512px),职业只给乘数与羁绊计数

## 英雄全表(职业 / 价格 / 攻击机制)

### Tier 1
| 英雄 | 职业 | 攻击机制 |
|---|---|---|
| Vagrant | explorer, psyker | 直射弹 r96;3★ 每激活羁绊 +10% dmg/攻速;**撞击伤害 2 倍** |
| Swordsman | warrior | 近战 AoE r48,cd3,每命中一人 +15% dmg;3★ dmg×2 |
| Magician | mage | 随机敌人 AoE r96,cd2;3★ 每 12s 攻速 1.5 倍 6s |
| Archer | ranger | 穿透箭 r160,cd2;3★ 弹墙反弹 ×3 |
| Scout | rogue | 飞刀连锁 ×3(3★ ×6),r64,cd2 |
| Cleric | healer | 不攻击;每 8s 生成治疗球(3★ 4 个) |
| Arcanist | sorcerer | 慢速穿透法球(命中时每隔 0.8s 发射子弹) |

### Tier 2
| 英雄 | 职业 | 攻击机制 |
|---|---|---|
| Wizard | mage, nuker | 直射弹 r128,cd2,死亡 AoE r24;3★ 连锁 ×2 |
| Outlaw | warrior, rogue | 5 连扇形飞刀,cd3;3★ 追踪 |
| Elementor | mage, nuker | 随机敌人 AoE r128,cd7,2 倍伤害;3★ 减速 |
| Bomber | nuker, conjurer | 每 8s 放置炸弹,8s 后 2 倍 AoE 爆炸 |
| Sage | nuker, forcer | 引力慢速球(吸引敌人),cd9;3★ 内爆 3 倍 |
| Squire | warrior, enchanter | 不攻击;光环 +20% dmg/def(3★ +50% 全属性) |
| Dual Gunner | ranger, rogue | 平行双弹,cd2;3★ 每 5 发爆发 20 连射 |
| Sentry | ranger, conjurer | 每 7s 部署旋转炮塔 |
| Chronomancer | mage, enchanter | 不攻击;全体 +20% 攻速 |
| Spellblade | mage, rogue | 螺旋轨迹穿透飞刀 |
| Psykeeper | healer, psyker | 不攻击;受伤 25% 转化为治疗球;3★ 反弹 2 倍所受伤害 |
| Beastmaster | rogue, swarmer | 飞刀 10% 暴击;暴击时召唤己方 Critter |
| Barbarian | curser, warrior | AoE r48 + 眩晕 4s,cd8 |
| Jester | curser, rogue | 诅咒 6 敌 6s,死亡时爆出 4 飞刀 |
| Corruptor | ranger, swarmer | 箭 r160;击杀召唤 3 Critter |
| Host | swarmer | 不攻击;每 2s 生成 Critter |
| Carver | conjurer, healer | 不攻击;刻树产治疗球 |
| Miner | mercenary | 不攻击;捡金币时发射 4 追踪弹(3★ 8 发穿透) |
| Merchant | mercenary | 不攻击;纯经济(利息上限 +10) |
| Cryomancer | mage, voider | 自身周围持续 DotArea(冰缓) |
| Witch | sorcerer, voider | 弹墙持续毒圈 |
| Silencer | sorcerer, curser | 诅咒 5 敌:禁用特殊攻击 |
| Psychic | sorcerer, psyker | 随机敌人 AoE,cd3 |

### Tier 3
| 英雄 | 职业 | 攻击机制 |
|---|---|---|
| Stormweaver | enchanter | 不攻击;每 8s 给全队弹附加连锁闪电 |
| Cannoneer | ranger, nuker | 大口径炮 r128 → AoE r96 2 倍,cd6;3★ 7 连爆 |
| Plague Doctor | nuker, voider | 每 5s 丢持续毒圈(12s) |
| Juggernaut | forcer, warrior | AoE r128 巨力推开;**被推敌人撞墙吃 3 倍伤害** |
| Psykino | mage, psyker, forcer | 每 4s 引力场聚怪(无伤害) |
| Barrager | ranger, forcer | 3 箭大击退(7→14),cd4;3★ 每 3 轮 15 连射 |
| Engineer | conjurer | 每 8s 造炮台(3★ 双炮台) |
| Spellblade 之外的近战系 | — | — |
| Assassin | rogue, voider | 穿透飞刀 + 中毒(暴击 4 倍毒) |
| Lich(未启用) | mage | 冰球连锁 ×7,每跳 +10% 弹速 |
| Launcher(未启用) | curser, forcer | 诅咒:4s 后巨力推开,撞墙吃诅咒伤害(3★ 6 倍) |
| Bane | curser, voider | 诅咒死亡 → 虚空毒圈 |
| Infestor | curser, swarmer | 诅咒死亡 → 释放 Critter |
| Flagellant | psyker, enchanter | 不攻击;自伤换全队叠层 dmg |
| Artificer | sorcerer, conjurer | 每 6s 造 Automaton |
| Vulcanist | sorcerer, nuker | 在敌群质心放火山 AoE ×4 |
| Gambler | mercenary, sorcerer | 每 2s 对随机敌人造成 **2×持有金币** 伤害 |
| Usurer | curser, mercenary, voider | 无限债务毒诅咒;3★ 每 3 个诅咒 10 倍 |
| Warden | sorcerer, forcer | 力场护盾(挡敌人进入) |
| Thief | rogue, mercenary | 飞刀连锁 ×5;3★ 暴击 10 倍 + 掉金 |

### Tier 4(节选)
| 英雄 | 职业 | 攻击机制 |
|---|---|---|
| Blade | warrior, nuker | 向 r64 内每个敌人各射一枚,死亡 AoE r64 |
| Highlander | warrior | 近战 AoE r36(全场最短),cd4,**6 倍伤害** |
| Fairy | enchanter, healer | 治疗球 + 随机队友攻速 +100% |
| Priest | healer | 3 治疗球;3★ 一名队友"神佑"(免死满血) |
| Psykino / Corruptor / P.D. / Blade / Cannoneer | — | 见上 |

### 羁绊阈值与代表加成(`main.lua:1129-1139, 990-1010`)
- ranger/warrior/mage/nuker/rogue:3/6 人两档;其余职业 2/4 人
- ranger:8/16% 概率弹幕环;rogue:15/30% 暴击 ×4;mage:敌人 def -15/30%;forcer:击退 +25/50%;voider:毒伤 +%;mercenary:金币掉落;psyker:环绕弹;explorer:每激活羁绊 +15%

## 撞击/接触伤害规则(最关键参考,`player.lua:1462-1518`)

蛇身**每一节都是独立刚体**(9×9),碰撞入口统一在 `on_collision_enter`:

```lua
-- 蛇身 → 敌人:吃 self.dmg(该节自己的伤害),敌人被推开 25~35
-- vagrant / psykeeper 撞击伤害 2 倍
-- 敌人 → 蛇身:吃 other.dmg;若敌人正在头槌冲锋:(4 + floor(level/3)) × other.dmg
```

- **无冷却、无无敌帧**:靠物理反弹(敌人 restitution 0.5)自然隔开节奏
- 敌人基础伤害 `4.5 + 2.5×关卡`,所以接触互换是"有来有回"的实打实交换
- **推撞连锁**(`enemies.lua:414-428`):被推且速度 >60 的敌人撞到另一敌人,互吃 `推力/2` 与 `推力/4`
- **撞墙伤害**:被推入墙的敌人吃墙击伤害(Juggernaut 3 倍;道具 heavy_impact/tremor/fracture 各有变体)
- **头槌怪**(`enemies.lua:180-201`):76 距离内蓄力 2s(防御 ×3)→ 冲刺 0.75s,接触伤害放大
- **自爆怪 EnemyCritter**:接触即死,造成全额伤害
- **接触型友方单位**:Saboteur 冲过去自爆(2 倍 AoE)、Critter(1 血,撞 Seeker 互换)、猎宠冲撞

## 攻击数值模型(`objects.lua:226-388`)

- 单位基础:hp/dmg = `100/10 × 2^(星-1)`,移速 75,def 25
- 职业乘数**按职业逐个相乘**;`dmg = (基础 + 加法buff) × 职业乘数 × buff乘数`
- 攻速 = 冷却时间的除数;**射程不是通用属性**,是各英雄硬编码的索敌半径
- 伤害减免:`dmg × 100/(100+def)`
- 敌人:hp `25+16.5×关卡`,dmg `4.5+2.5×关卡`,移速 `70+3×关卡`;boss 独立表

## 弹幕形态清单(全部由单个 Projectile 类参数化,`player.lua:1970-2400`)

直射 / 穿透(pierce 计数)/ 连锁弹射(就近敌人,+25% 弹速每跳)/ 弹墙反弹 / 追踪(就近索敌转向)/ 击退弹 / 环绕弹(psyker 永久环绕)/ 螺旋弹(spellblade)/ 死亡 AoE / 引力漩涡(内爆)/ 母弹生子弹(arcanist)/ 持续毒圈 DotArea / 连锁闪电注入 / 诅咒载荷(死亡爆刀、虚空裂隙、禁咒、债务毒)/ 治疗球拾取 / 敌方直射弹 + 自爆雷达圈

## 对"撞击为主"设计最有参考价值的原版素材

1. **接触互换是全员被动**——可整体接管为"主输出",但原版没把它放主位(无倍率、无冷却是刻意保守)
2. **Forcer 生态**:击退放大、撞墙倍率、推撞连锁、引力聚怪——撞击流的"技能树"原型
3. **Warrior 近战 AoE**:短索敌 + 高倍率(眩晕/6 倍/斩杀叠加)——"撞击附魔"的倍率参考
4. **敌人侧已为撞击准备好**:头槌怪(反冲撞)、自爆怪、坦克(体积挡路)、push 怪
5. **蛇长 = 输出面**:每节独立伤害判定,越长接触面越大(原版是负担,撞击流里可以反转成"质量")
