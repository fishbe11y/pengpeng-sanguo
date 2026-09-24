# T6 可选增强:开发计划(锦囊池 / 职业羁绊 / BGM)

> 2026-09-13。T6 三项的推进计划与现状。已完成部分标 ✅,后续按需领取。

## 0. 已完成 ✅

### 0.1 羁绊表驱动重构 + 4 个低耦合职业(v2.7)

- `classes.ts` 新增 `SYNERGIES` 表:每职业一条 `{ id, thresholds, chip, apply }`,
  阈值沿用原版(2/4 或 1);`computeSynergies`/`synergyChips`/`computeMods` 全部改表驱动,
  新增职业只需在表里加一行,不再动场景代码
- 二批 4 职业(全部复用现有 Mods 动词,零新机制):

| 职业 | 原版 | 阈值 | 羁绊效果 | 属性乘数 |
|---|---|---|---|---|
| 力 力士 | forcer | 2/4 | 击退 +25/50% | hp1.25 dmg1.1 aspd0.9 def1.2 |
| 灵 灵士 | psyker | 2/4 | 环绕弹 +2/+4 | hp1.5 def0.5 |
| 佣 佣兵 | mercenary | 2/4 | 击杀 8/16% 概率额外 +1金 | 全 1 |
| 行 行者 | explorer | 2/4 | 每激活羁绊 攻速/伤害 +15/20% | mvspd1.25 |

- 25 将挂第二职业(双职业封顶,不动原有兵种主职业):
  - 力(6):许褚/典韦/吕布/关羽/曹仁/胡车儿
  - 灵(7):诸葛亮/司马懿/庞统/于吉/左慈/管辂/张角
  - 佣(6):甘宁/张绣/许攸/糜竺/沙摩柯/蹋顿
  - 行(6):孙尚香/魏延/徐庶/邓艾/夏侯渊/董奉
- 平衡注意(占位):挂第二职业 = 双份属性乘数链(原版语义),这批武将属性整体变化;
  平衡期统一盯

### 0.2 BGM 曲目表 + 换曲功能 ✅

- **版权结论:FC(NES)游戏原声受版权保护,不可用**;采用"FC 风格程序合成"路线
  (现有 WebAudio chiptune 引擎扩展,零素材零授权,天然无缝循环)
- `audio.ts`:`BgmTrack` 曲目表(旋律/根音/bpm/音色),内置 3 首——出征(Am 战歌 96)、
  市集(Dm 慢板 76)、凯旋(C 宫快板 118);`setBgmTrack()` 切曲即生效
- `settings.bgmTrack` 持久化(坏档回落 0);主菜单设置面板加"曲目"行,点击循环,
  后续接 ogg CC0 曲走同一接口(加曲目 = 表里加一项)

## 1. 职业扩充后续批次(目标 16,剩 7 个)

原版玩家职业 16 个(mini_boss/enemy_critter/seeker 为敌人职业不算);现有 9,剩 7。
按机制依赖从低到高排批:

| 批 | 职业(三国名) | 原版效果 | 机制依赖 | 预估 |
|---|---|---|---|---|
| 三 | 军师 enchanter | 全队伤害 +15/25% | dmgMult(已有) | 0.5 天/批 |
| 三 | 毒士 voider | DoT +20/40% | dotMult 新 Mods 字段,毒圈入口乘一次 | |
| 三 | 巧匠 conjurer | 召唤物伤害/持续 +25/50% | constructMult 新字段,Construct 读 | |
| 三 | 驭虫 swarmer | 我方虫兵命中 +1/+3 | critter hp/dmg 阈值,Construct 参数 | |
| 四 | 术士 nuker | 范围伤害/体积 +15/25% | "范围"语义需映射到撞击(虚影上限?),先设计 | 1-2 天/批 |
| 四 | 咒师 curser | 诅咒目标上限 +1/+3 | 诅咒系统单敌 → 多目标,中改 | |
| 四 | 方士 sorcerer | 每 N 次攻击重复一次(4/3/2) | 周期动作层挂 proc,中高 | |

- 每批流程:职业乘数 + SYNERGIES 一行 + 武将归属 6-8 人 + content 测试,节奏同二批
- 武将归属原则:贴人设、双职业封顶、每职业 6-8 人;批次三的归属建议在实施时定

## 2. 锦囊池 50 → 74(分两批,目标先不碰 84)

模板齐全(PassiveDef:levels + apply),原版 id 直接搬运或三国化改名。

### 批一:纯数值类(~10 个,半天)

speed_3 / damage_4 / shoot_5 / death_6 / lasting_7 / defensive_stance / offensive_stance /
berserking / unwavering_stance / unrelenting_stance——全部是 apply() 一行乘数。
注意与羁绊数值互乘的关系,平衡期一起调。

### 批二:复用现有动词(~14 个,一天)

resonance(弹幕环)/ call_of_the_void / seeping / deceleration / annihilation /
malediction / hextouch / whispers_of_doom / magnetism / insurance / dividends /
psycholeak / taunt / awakening——映射到现有 Mods 字段(critMult/knockDealtMult/
goldGainMult/orbCount 等),个别需要小字段。

### 批三(缓):新机制(~10 个)

- strike 家族(noxious/infesting/burning/healing/stunning/silencing/lightning/blunt/
  explosive/divine_machine):需要通用"命中触发"钩子(damageEnemy 已有 opts 插桩点),
  做成一张 proc 表可一次全收
- 场地类(freezing_field/burning_field/gravity_field):dotArea 加种类
- 召唤/再现类(meat_shield/hive/baneling_burst/chronomancy/flying_daggers/ultimatum/
  echo_barrage/unleash/reinforce/payback/enchanted/homing_barrage/divine_blessing):
  逐个评估,平衡期按需求领

## 3. 回归与验收

- 每批:vitest + typecheck + 无头冒烟(羁绊用队伍探针验 Mods 聚合;锦囊用 drawPassives 探针)
- 平衡期统一盯:双职业武将属性、 mercenary 收入、行者加成随羁绊数的曲线
