# SNKRX 原版技术分析(复刻参考底稿)

> 分析基于原仓库最终状态(commit `6b93a64`,2022-06-11)。
> 本文是移植工作的对照底稿:机制条目均带 `文件:行号`,可回查 `V:\SNKRX` 原码。
> 移植进度对照见 [ROADMAP.md](ROADMAP.md);与原版的刻意差异见其"自定义差异"一节。

## 1. 项目概况

- 作者 a327ex;LÖVE 11.3 + Lua;约 2.2 万行(自研引擎约 1.07 万 + 游戏逻辑约 1.16 万)
- Steam 商业游戏(AppId 915310),仓库为开源版:**代码 MIT,美术/音频/字体资产独立授权不可复用**
- 最终状态为"维护归档":最后几次提交均为 bugfix(2022-06)
- 视觉风格溯源:`shared.lua:1` 注明是 "JUGGLRX's visual style"——作者的 house style;
  `JUGGLRX-prototype` 仓库本身无许可证,不可抄,但所需风格参数全在 SNKRX 的 MIT 代码里

## 2. 引擎与架构

自研引擎 `engine/`(BOOM 框架形态),游戏层不区分引擎/游戏边界、一切全局:

| 模块 | 职责 |
|---|---|
| `engine/init.lua` | `engine_run()` 完全替换 `love.run`:固定步长主循环(accumulator,fixed_dt=刷新率)、事件泵、`steam.runCallbacks()`,创建全局 `input/random/trigger/camera/mouse` |
| `engine/game/object.lua` | 全项目唯一类系统:`Object:extend()`(单继承+super)+ `:implement()`(mixin) |
| `engine/game/group.lua` | 对象组 + box2d 物理世界封装(8 个碰撞类别) |
| `engine/game/trigger.lua` | 定时器/tween:`t:cooldown/every/after/tween`,贯穿全项目的"软状态机" |
| `engine/game/hitfx.lua` | 受击/出手反馈:弹簧缩放 + 闪白 |
| `engine/game/physics.lua` | 碰撞体/传感器/碰撞回调封装 |
| `engine/graphics/*` | 富文本标签(`[fg]`/`[wavy]`)、相机、canvas、ColorRamp、动画 |
| `engine/external/*` | binser(序列化)、mlib(几何)、ripple(音频)、**luasteam**(Steam 绑定) |

游戏层(数字为行数):

| 文件 | 职责 |
|---|---|
| `main.lua` (2144) | 入口 + **全部数值策划表**(武将属性/职业羁绊/被动池/关卡曲线)+ Options UI |
| `arena.lua` (1213) | 战斗场景:波次/刷怪/结算/成就触发/转场 |
| `player.lua` (4000) | 单位系统:蛇形跟随 + **54 英雄的巨型 if/elseif 攻击分支** + 投射物/召唤物 |
| `buy_screen.lua` (2082) | 商店:卡片/合成/商店等级/重掷/卖单位/教程 |
| `enemies.lua` (1103) | 单个 Seeker 类按 flag 分支出 5 boss + 6 精英;地雷/敌弹/Critter |
| `objects.lua` (446) | **Unit mixin(174-392):属性合成核心** + SpawnMarker/HP 条 |
| `shared.lua` (878) | 调色板 + ColorRamp + 棋盘格/星空背景 + 转场 + tooltip |
| `mainmenu.lua` (213) | 主菜单(背景是 AI 自动打怪的 demo 蛇) |

代码风格特征:一切挂 `_G` 全局;字符串驱动"伪子类"(`self.character == 'swordsman'` 分支);
trigger 定时器替代状态机;声明式数值表;注释极少、存在超长单行乘数链。

## 3. 视觉风格规格(本项目已复刻)

| 元素 | 参数 | 原码位置 |
|---|---|---|
| 分辨率 | 480×270 逻辑分辨率,nearest 整数放大 | `conf.lua` / `engine/init.lua` |
| 调色板 | 13 基础色(fg #dadada、bg #303030、red #e91d39、yellow #facf00、blue #019bd6、green #8bbf40、orange #f07021、purple #8e559e、blue2 #4778ba、yellow2 #f59f10 等) | `shared.lua:3-17` |
| ColorRamp | 每色 ±10 级明度坡道,步长 0.025,全部 UI/文字/特效从坡道取色 | `shared.lua:4-21` |
| 单位 | 代码绘制圆角矩形(约 12×7,圆角 3),职业色填充,无贴图 | `player.lua:1429-1456` |
| 敌人 | 代码绘制矩形/圆(Seeker 18×7),灰白色系衬托彩色单位 | `enemies.lua:344+` |
| 背景 | 22px 交错棋盘格(#303030/#2e2e2e)+ 15px 网格暗星点 | `shared.lua:56-75` |
| 阴影 | 独立 shadow canvas + shader,单位脚下软影 | `shared.lua:44-47` |
| 字体 | 8px 像素字体 ×2(FatPixelFont/PixulBrush,资产不可复用) | `shared.lua:42-43` |
| 线条 | `line_style = "rough"`(手绘抖动线) | `engine/init.lua:86` |

## 4. 数值体系

- 玩家基础:`base_hp = 100 × 2^(level-1)`,`base_dmg = 10 × 2^(level-1)`(level = 星级 1-3)——
  **同名 3 合 1 升星,属性每星翻倍**(`objects.lua:227-229`)
- 合成链:最终属性 = 基础 × 职业乘数 × buff 乘数(`objects.lua:366-388`);
  防御公式 `def≥0: dmg×100/(100+def)`,`def<0: dmg×(2-100/(100+def))`(`objects.lua:219-223`)
- 星级:3 个 1★ = 2★,3 个 2★ = 3★(卡片进度点 1/3/9);3★ 解锁角色专属特效
  (`player.lua` 各角色 `self.level == 3` 分支,共 76 处)
- 队伍上限:`clamp(7 + NG+ + loop, 7, 12)`(`buy_screen.lua:49`)

## 5. 职业与羁绊(Stage 3 移植源)

- **54 武将 → 16 职业**,每将 1-3 职(`main.lua:455 character_classes`);
  品阶 tier1-4 即价格 1-4 金(tier1 八人 / tier2 十七 / tier3 十六 / tier4 十一,`main.lua:1012-1080`)
- **16 职业**:warrior/ranger/mage/rogue/healer/nuker/conjurer/enchanter/psyker/curser/forcer/swarmer/voider/sorcerer/mercenary/explorer
- 羁绊激活阈值 `class_set_numbers`(`main.lua:1178`):warrior/ranger/mage/nuker/rogue = 3/6 人,
  多数职业 2/4,sorcerer 2/4/6,explorer 1
- 羁绊效果 = 全队属性乘数(`class_stat_multipliers`,main.lua:952)+ 特殊机制
  (rogue:暴击 15/30%×2 倍;curser:上诅咒;enchanter:全场增益……)
- 计数按**单位个数**不含星级(`main.lua:1088 get_number_of_units_per_class`)
- 转向触发技:持续同向转 1s 触发 ouroboros 技(`player.lua:882-905`)

## 6. 关卡循环与刷怪

- `level_to_max_waves`(arena.lua:180-191):L1-3: 2,3,4 / L4-7: 3,4,4,5 / L8-12: 5,5,5,5,7 /
  L13-18: 6,6,7,7,8,10 / L19-25: 8,8,10,12,14,16,25;26 关起 %25 循环
- 波次数量:普通波 `8+(wave+min(loop×12,200)-1)×2`,分散波同式(loop×6);
  是否分散由 `level_to_distributed_enemies_chance`(0→50%)决定
- 6 种分散阵型:'4'/'4+4'/'4+4+4'/'2x4'/'3x4'/'4x2',权重 20/20/10/15/10/15(arena.lua:1036)
- 出生点:场地 0.8 倍内框,4 角 + 中心 5 点;SpawnMarker 红色 X(两条 24×6 圆角条交叉,
  闪烁渐慢 ×0.85,1.125s);出生防重叠检查(arena.lua:1139)
- 防蹲角:刷怪被挡 ≥4 次则四角强制补刷(arena.lua:287-322)
- boss 关:`(level%25)%6==0` → 中央刷 boss,胜利条件为杀 boss(arena.lua:108-148);
  boss 映射:6=speed_booster,12=exploder,18=swarmer,24=forcer,25=randomizer
- 过关:`wave > max_waves && 无敌 && 不在刷怪` → "arena clear!" → 结算 →
  `level%3==0` 时先被动 4 选 1 → 圆形转场进商店
- 通关:`level%25==0` → won → NG+1(上限 6);此后可 loop 无尽(arena.lua:426-484)

## 7. 商店与经济(Stage 2 已移植)

- 3 卡;价格 = tier;卡面:品阶徽章/大字名/职业图标/拥有进度点(1★=1、2★=3、3★=9 点)
- 卡池:`level_to_shop_odds[shop_level]`(main.lua:1631):Lv1 {70,20,10,0} →
  Lv5 {5,15,30,50};商店等级 1-5,5 金买 1 XP,需求 3/4/5/6,右键 10 金降级;偶数关自动 +1 XP
- 重掷 2 金(R);锁定可跨战斗保留;关内被动重掷平时 5 金
- 卖价:1★=tier、2★=2×tier、3★=6×tier,+副本折价;右键卖
- 经济:开局 3 金;过关 `level_to_gold_gained` 表(L1 {3,3} → L25 {100,100})+
  利息 `min(floor(g/5),5)`(+merchant 额外 10);**战斗内默认不掉金**
  (仅 mercenary 类 8/16% 掉落、thief 3★ 暴击 +1)
- 结算演出:三段弹字"gold gained → interest → total"

## 8. 战斗细节清单

- **无伤害数字**(仅暴击专属:白圈 rs12 渐变 + 双高速粒子 + 强震 + 音效,enemies.lua:452-457)
- **无通用受击无敌帧**(例外:magician 施法、敌人在被推飞时 push_invulnerable、Critter 出生 0.5s)
- 攻击无前后摇:冷却到期 + 传感器内有敌即触发
- 索敌:追**蛇头**(taunt 被动可改);蛇身碰撞互伤:敌人吃 self.dmg 被推 25-35,玩家受 other.dmg
- HP 条:头顶条**受击显示 2s**;底部 CharacterHP 常显条(色块+血条+冷却线);
  冷却线选项 `cooldown_snake`
- 撞墙:leader 弹簧震动 + 音效,followers 按 i×10.6/v 延迟回放
- 慢动作系统:`slow(amount, duration)` 全局缓动,音乐 pitch 同步;玩家死亡/boss 死亡触发
- 玩家阵亡:leader 死 → 第一个 follower 接任并重算队列;全灭 → 战败画面(波浪字+慢放+相机回中)
- 敌人间:被高速推飞的 Seeker 撞同类互伤(push_force/4 与 /2)(enemies.lua:372-421)
- 蛇身跟随:leader 每 0.01s 记录位置到 256 长度历史栈,follower 落在路径 10.4×序号处
  (player.lua:1399-1421)——与本项目路径历史法同构
- 相机:固定中心 + 速度随动(水平±24/垂直±8)+ 转向倾斜 ±π/256 + shake/spring_shake
- 移动:坦克式转向,1.66π rad/s 恒定转速,无惯性;鼠标模式用左右转逼近鼠标
- 治疗球:拾取治疗全场血量比例最低单位 20% max_hp;healer 类 15/30% 概率额外掉落

## 9. 敌人图鉴(Stage 3 移植源)

基础 Seeker:14×6 矩形,steering 追蛇头 + wander(50,100,20) 抖动 + 分离力(16),
被推时关闭转向、阻尼恢复;颜色灰白系。

| 精英 | 行为要点 |
|---|---|
| speed_booster(绿) | 128px 传感器每 8s 给 4 个敌人加速(闪电链表现);限时自爆;死亡再加速一次 |
| exploder(蓝) | 死亡掉 ExploderMine(蜂鸣后环形弹幕);限时自爆 |
| headbutter(橙) | 距玩家<76 且冷却好:2s 充能变白 → 300 冲量冲锋 0.75s,期间 def×3 |
| tank(黄) | hp×(1.25+0.1L),移速×0.35,每 3-5s 把 64px 内最近友军推向玩家 |
| shooter(白) | 每 4-6s 三连发 EnemyProjectile(弹速 140+3.5L,上限 300) |
| spawner(紫) | 死亡生成 5-8 个 EnemyCritter(自爆小怪) |

| boss | 行为要点 |
|---|---|
| speed_booster(6 关) | 同精英加速光环 |
| exploder(12 关) | 每 4s 杀一个随机 Seeker 并放地雷 |
| swarmer(18 关) | 每 4s 杀一个随机 Seeker 并生成 4-6 Critter |
| forcer(24 关) | 每 6s 在敌群质心生成牵引圈,2s 吸聚后向玩家炸开 |
| randomizer(25 关) | 每 0.07s 随机变色;每 6s 随机四招(环弹/召唤/牵引/加速),以牺牲附近 Seeker 为代价 |

诅咒系统(curse):launcher/jester/bane/infestor/silencer/usurer 六系延时减益,
层数引爆(usurer 3 层 50×dmg;whispers_of_doom 4/3/2 层 100/150/200)。

## 10. 存档 / 成就 / Steam

- `state.txt`(binser→table.tostring):设置/成就标志/NG+ 解锁/窗口状态
- `run_v4.txt`:整局中断续玩(level/loop/gold/units/passives/shop_level/shop_xp/…)
- luasteam:成就(`setAchievement/storeStats`)、Rich Presence、`requestCurrentStats`;
  生命周期 `init/runCallbacks/shutdown`(engine/init.lua)

## 11. 移植状态对照

| 原版系统 | 本项目状态 |
|---|---|
| 主循环/固定步长/像素渲染 | ✅ Stage 1 |
| 调色板 + ColorRamp + 棋盘格 + 代码绘制单位 | ✅ Stage 1 |
| 蛇形跟随(路径历史)/死亡接任 | ✅ Stage 1 |
| 单位反馈(hfx 闪白/弹簧/震屏/顿帧/慢动作) | ✅ Stage 1-2 |
| 关卡制 25 关表 + 波次公式 + 结算 + NG+ | ✅ Stage 2 |
| 商店 3 卡/合成/商店等级/重掷/卖/经济表 | ✅ Stage 2 |
| 职业羁绊/被动 4 选 1 | 🔜 Stage 3 |
| 6 精英 + 5 boss 行为/暴击/DOT/诅咒/敌方弹幕 | 🔜 Stage 3 |
| 音频/主菜单/结算演出 | 🕐 Stage 4 |
| Steam 壳(成就/云存档/RP) | 🕐 Stage 5 |
| 刻意差异(八向移动/追最近/伤害飘字/直接治疗/状态栏) | 见 ROADMAP 决策记录 |
