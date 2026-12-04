# 路线图(Roadmap)

状态:✅ 已完成 · 🔜 下一站 · 🕐 计划中。
每个阶段完成时在本文档补充"实际交付清单"并勾选。
原版机制细节的对照底稿(全部条目带原码行号)见 [snkrx-analysis.md](snkrx-analysis.md) 与 [snkrx-heroes.md](snkrx-heroes.md);内容补齐实施计划见 [plan-content-gaps.md](plan-content-gaps.md)。
**新会话开工前先读 [HANDOFF.md](HANDOFF.md)** —— 项目快照、工作方式与铁律、待办任务(T1-T6)、架构地图、设计红线都在那里。
各阶段的开发过程(为什么这么定、试过什么、哪里返工)见 [sessions/](sessions/README.md)。

---

## ✅ Stage 1 — 可玩垂直切片

- Vite + TypeScript(strict)+ Phaser 3;固定 60Hz 步长;480×270 像素渲染
- SNKRX 风格基建:13 色 + ColorRamp、代码绘制单位/敌人、棋盘格 + 星点背景
- 蛇形编队(路径历史跟随)、串珠间距、蛇头皇冠
- 战斗:5 职业攻击行为(枪/骑/弓/谋/医)、体术碰撞(双向伤害+推挤)、
  受击闪白、出手压扁、击杀顿帧、全局慢动作、碎屑雨、伤害数字、撞墙反馈
- 敌人:黄巾兵 blob(+头目),追击/分离/看向目标
- run 存档(localStorage)、全灭重开

## ✅ Stage 2 — 商店 + 关卡制

- 关卡制:原版 25 关 max_waves 表 + 波次公式;清空结算(金币表 + 利息)→ 圆形转场
- ShopScene:3 卡购买(点击/1/2/3)、同名 3 合 1 升星(属性 2^(星-1))、
  商店等级 Lv1-5 与卡池权重、重掷 2 金、右键卖单位(星级折价)、出征 Enter
- 经济切换:去除击杀掉金 → 过关结算 + 利息(对齐原作);开局 3 金
- 队伍上限 7(NG+ 递增至 12);合成不受上限
- 8 武将 3★ 专属特效;boss 关占位(每 6 关"黄巾渠帅")
- run 持久化:关页面自动续玩;NG+ 周目
- 队伍在商店背景游走预览;商店 UI 对齐原版构图(品阶徽章/大字/进度格)

## ✅ Stage 3 — Build 深度

实际交付:
- 职业羁绊 5 条(枪破阵/骑铁蹄×2级/弓齐射/谋奇谋/医悬壶),战斗内左上激活 chips
- 被动 18 个(1 级制,选中移出池,上限 8),每 3 关 4 选 1 + 重掷 5 金;商店面板锦囊一览
- 暴击系统(几率 ×2,破军 ×3;黄字大数字+白环+强震)
- 敌人 wander 抖动;治疗/弹速吃修饰层 Mods
- 6 精英变体(疾风/自爆/头槌/铁壁/射手/巢母)+ 敌方弹幕 + 流寇
- boss 专属行为 4 种(疾风/爆破/巢主/引力,按关卡切换)
- 被高速推飞的敌人互撞掉血
- 修复:商店惰性缓存文本在场景重进后失效自动重建

## ✅ Stage 4 — 手感与演出

- [x] 音效:程序合成 8-bit(Web Audio,零素材)12 种音色,同类 30ms 去重;BGM:A 小调五声 chiptune 循环(接口与 CC0 曲目一致,可整体替换)
- [x] 主菜单(标题 + 继续/新开 + 设置:音量×2/震屏/伤害数字,即时生效并持久化)
- [x] 过关结算三段弹字(克复 → 金币 → 商店经验)、boss 死亡演出(白闪 + "渠帅授首" + 深慢动作)
- [x] 震屏/伤害数字开关(4 处 shake 收口 `shakeFx`;飘字统一在 `FxLayer.damageText` 闸门)
- 验收:无声版与有声版对比,打击感明显分层(音色试听调优由用户完成)

## ✅ Stage 5 — 撞击核心战斗重做(设计转向)

> 设计讨论与决策记录见 `docs/design-ram.md`,原版机制参考见 `docs/snkrx-heroes.md`。
> 背景:近战攻击被撞击数值倒挂掩盖(撞击 0.5s vs 攻击 1.43s 同伤害),
> 且八向移动 + 追最近目标两个既有决定天然利好撞击;贪吃蛇身份要求"移动即攻击"。

- [x] 虚影系统:蛇头等大起步,持续移动 0.6s 后增长(增速=attackSpeed 映射),
  上限=range 映射;撞击重置;后退缩小;纯函数 `core/ram.ts` + 7 项测试
- [x] 撞击判定:虚影 ≥ 敌人体型 → 免伤吞噬(伤害×虚影倍率);否则蛇头接触互换;
  蛇身纯防御(只挨打不输出)
- [x] 轮换蛇头:每次吞噬后队首移到队尾,皇冠/面板/跟随槽位自动随动;
  队伍顺序 = 撞击连招顺序
- [x] 商店拖拽排序小队(与右键卖出并存)
- [x] 8 武将撞击特效:关平贯穿/张飞震波+撞墙3倍/马超强推+撞墙/赵云箭雨/
  诸葛亮爆裂/黄忠穿透标枪/华佗治疗脉冲/刘备全队光环(computeMods)
- [x] Projectile 支持穿透(pierce);lv3 文案全面改写为撞击语义
- 验收:等大怪连撞、大怪迂回蓄力、轮换节奏可感知;试听试玩由用户完成

## 📋 对比原版差距清单(除 Steam 上架外,Stage 6 前的选题池)

> 原版代码核对日期 2026-09;细节底稿见 snkrx-heroes.md / snkrx-analysis.md。

**内容层(与"撞了之后发生什么"直接相关,优先级高):**
1. ~~**道具池 84 vs 锦囊 18**~~ ✅ 已完成(③,池 50 个:商店点击升级 5金/经验、右键卖出回池,原版节奏;详见 plan-content-gaps.md)
2. ~~**L25 终局 boss**~~ ✅ 已完成(②,randomizer 行为轮盘 + 彩色变色预兆)
3. ~~**召唤物/环绕弹职业机制**~~ ✅ 已完成(④,灵珠/环轨/灵视/灵噬 环绕弹系 + 天工炮台/死士自爆体/殉爆/再装;天工/死士为自定,锚定原版 Sentry/Saboteur)
4. ~~**撞墙道具系**~~ ✅ 已完成(②,heavy_impact/tremor/fracture + 豪猪术/动力炸弹)

**系统层(小而值得):**
5. ~~战斗内暂停菜单;手柄在菜单/商店的导航~~ ✅ 已完成(2026-09-26。
   暂停浮层 ESC/P/Start:继续/震屏/伤害数字快捷开关/回主菜单(此前已有,本轮补 Start 键边沿);
   手柄:main.ts 补开 `input.gamepad`(此前战斗内摇杆代码因配置缺失实际拿不到输入,一并修复),
   GamepadNav 边沿检测(十字键/左摇杆同源),菜单顶部项 + 设置面板 6 行焦点导航(滑条左右调,
   A 确认 B 返回),商店十字键选卡 + A 买/X 重掷/Y 锁定/B 升级/Select 锦囊/Start 出征(接入时显示提示行);
   顺带修复设置面板"返回"按钮绘制位与点击热区错位(796f5ec 加曲目行时引入))
6. ~~商店卡锁定~~ ✅ 已完成(原版 locked_state:免费锁整排 3 张,跨轮次保留——攒钱买高价卡的窗口;重掷不保留、照常全换,锁定标记仍在 → 新卡成为新锁定对象。RunState 加 shopLocked/lockedCards,商店 L 键/按钮切换,回商店走 create 恢复分支)
7. ~~敌方弹幕误伤敌人 50%~~ ✅ 已完成(原版 enemies.lua:1097 `source=='shooter'` 限定:
   仅射手精英的弹幕命中其他敌人造成 50% 伤害并消失,静默无击退;boss 弹幕/精英死亡环不误伤。
   EnemyProjectile 加 source 标记,stepEnemyProjectiles 走 SpatialHash 判定)
8. ~~def 减伤属性~~ ✅ 已完成(原版公式 dmg × 100/(100+def),stats.ts 提供 defMitigation/BASE_DEF;
   StatBlock 加可选 def(缺省 25 = objects.lua base_def),CLASSES 补职业 def 乘数
   (枪1.25/骑0.8/弓0.9/谋0.75/医1.2),Unit 聚合;Enemy 加 defense 25,
   damageEnemy/damageUnit 统一走减伤(incomingDmgMult 与 def 相乘合并);
   硬化从 0.4 折算改为原版 +150% defense 语义(def ×2.5)。
   注意:敌方全体 def 25 → 玩家输出整体 ×0.8,原版对齐,平衡期再调)
9. ~~碰撞 v3:边沿触发 + 球-球弹性基础规则~~ ✅ 已完成(2026-09-13 拍板,设计稿 design-contact-v3.md:
   接触结算从 attackCd 0.8s/ramCd 0.5s 定时节拍改为"没贴→贴上"边沿触发,弹不开的大个靠
   CONTACT_REARM 1s 再武装保持磨血;敌-敌分离块加法线动量交换(质量∝半径²,弹性 0.8 占位),
   蛇能犁开的球群不再糊在蛇身上;蛇头交换的 ramCd 收招语义保留)

**数量差距(长期,模板已就绪):**
9. 英雄 54/54 ✅(批量一 v2.2 +16,批量二一 v2.3 +9,批量二二 v2.4 +13,批量三 v2.5 +8;原版 3 个未启用英雄未做:Hunter/Illusionist/Saboteur 已用三国武将等价覆盖,但 Lich/Launcher 式的复杂原型未含)
10. 职业 5/19、羁绊 5/19(原版羁绊阈值 3/6 或 2/4 两档)
11. 锦囊 18/84(见第 1 条)

## 🕐 Stage 6 — Steam 上架(下一站)

- [~] Electron + [steamworks.js](https://github.com/ceifa/steamworks.js) 壳 ✅(2026-09-26)
  - `electron/main.cjs` + `preload.cjs`:窗口(960×540 内容区,整数倍缩放沿用 main.ts 的 applyScale)、
    contextIsolation 隔离、preload 注入 `window.sanguoSteam` 桥;**纯 .cjs**(规避 package.json
    `type:module` 的 CJS/ESM 打包坑)
  - 平台层收口:游戏代码只 import `platform/index.ts` 的 `platform`(5 个消费文件换线);
    `steam.ts` 同步层复用 localStorage(写穿缓存),写操作异步镜像主进程;`bridge.ts` 是渲染层
    唯一 Electron 感知点,桥不存在自动回落 web 实现(浏览器/测试零感知)
  - 存档架构:主进程 = Steam Cloud(`sanguo-rx/<kind>.json` 动态文件)+ userData 文件双写;
    启动时回灌覆盖本地缓存(冲突策略 v1 = 主进程赢);steamworks.js 0.4 全同步 API
  - steamworks init 只在设了 `STEAM_APPID` 时进行(开发期可 `STEAM_APPID=480` 连测试应用,
    不设则完全不碰 Steamworks);打包版走 `restartAppIfNecessary` 标准启动样板
  - `--smoke` 自检:渲染层起后做 IPC 存档往返,打印 `ELECTRON_SMOKE {hasGame,hasBridge,roundtrip}`
    并退出(已验证全 true;userData 文件、Local Storage 均按预期落盘)
- [x] 成就 + Rich Presence 渲染侧接线(2026-09-26):`platform/achievements.ts` 定 id 表
  (first_clear/reach_10/slay_boss/clear_game,上架建表以该文件为准),接线到克复/杀渠帅/通关;
  Rich Presence 在三场景 create 上报;**本地成就系统完成(2026-09-26)**:解锁记录进 ProgressData
  (本地去重,重复不重播演出),解锁 toast 顶部弹出,全灭保存保留成就字段;Steam 后台建表 +
  真机验证待办
- [ ] 构建流水线:electron-builder 配置就绪(win nsis/mac dmg/linux AppImage,asarUnpack
  steamworks.js);steamcmd 上传脚本 + GitHub Actions 待 Steam partner 账号
- [ ] 商店页素材(截图/GIF/描述)、Steam Deck 验证
- 验收:Steam 后台看到成就解锁与云存档;Deck 上可玩
- **外部依赖(用户侧)**:Steamworks partner 账号 + 交费建 App(拿到真实 Appid 替换 STEAM_APPID
  默认值)、成就后台建表、最小美术包(胶囊图/头像,当前美术资产为零)

---

## 与原版的自定义差异(设计决策记录)

| 决策 | 原版做法 | 我们的取舍 | 原因 |
|---|---|---|---|
| 操控 | 坦克式转向(仅前进+左右转) | **八向自由移动**(用户拍板) | 上手直觉;转向/急停成为防御操作 |
| 输出核心 | 弹幕/技能为主,接触伤害是全员被动小磨血 | **撞击为主**:虚影吞噬免伤一击,蛇身纯防御不输出(用户拍板,Stage 5) | 贪吃蛇身份"移动即攻击";八向+追最近两个决定天然利好撞击 |
| 虚影判定 | 无(接触无冷却靠物理反弹) | 等大起步/直线移动蓄力/撞击重置/后退缩小;大体型敌人需迂回蓄力 | 用速度换免伤,攻防同源 |
| 蛇头轮换 | 蛇头固定(阵亡才顶替) | **撞过才轮换(v5,2026-09-26)**:虚影 ≥ 敌体型才换并清零;撞不过同一蛇头持续顶、蓄力保留;上限也顶不动靠带蓄力撞墙换头(自伤) | 蓄力从伤害倍率升格为轮换门槛,撞墙成主动换头策略;"养大一个头"有决策含量(设计稿 design-rotation-v5.md) |
| 敌人索敌 | 全员只追蛇头 | **追最近单位** | 八向直线走位下追头会退化为平行伴跑;追最近保证持续弹撞 |
| 伤害数字 | 无(仅暴击特效) | 有飘字,**可开关** | 中文玩家可读性 |
| 治疗 | 掉落治疗球拾取 | 华佗=撞击治疗脉冲;刘备=全队光环 | 职业身份平移进撞击体系 |
| 关内免费招募 | 无(全商店) | **已移除**(Stage 2 起全商店) | 与原版经济一致 |
| 字体 | 原版像素英文字体 | Fusion Pixel(8px → 12px → **10px 定稿**),三档 @font-face 可切 | 8px 难认,12px 点阵感弱;10px 平衡 |

## 技术债 / 已知事项

**数值待调优(Stage 5 上线后的首要事项,全部是拍脑袋初值):**
- 虚影骨架:蓄力阈值 0.6s、增速 18×攻速、上限公式(6+8+range×0.3)、吞噬倍率(1+0.75×倍数)
- 8 武将撞击特效倍率(贯穿 0.7×/震波 0.6×+撞墙 3×/箭雨 0.6×/爆裂 0.8×/标枪 1.4×……)
- 华佗轮值空转:轮到蛇头且全队满血时治疗脉冲等于空过一轮,是否加保底伤害待定
- 敌方弹幕在"直线蓄力"体系下的威胁度上升,难度曲线待实测(L15+ 可能偏难)
- boss 免伤吞噬门槛:虚影上限能吞 boss 的只有高 range 武将,是否给 boss 加"破甲缩小"机制待定

**工程债:**
- 商店场景的卡片/面板文本对象在场景关闭时依赖 create 重置引用——新增场景时记得同样重置(MenuScene 已遵守)
- `assets` 无占位管理:技能图标等美术资产仍为零,被动卡/锦囊均为文字表现;Steam 商店页素材依赖此项
- BGM 为程序化 chiptune 初版;若想换 CC0 曲目,替换 `game/audio.ts` 的 playBgm 即可
- 无头测试已知限制:IAB 面板可见时真实 rAF 与手动泵帧混流,转场 tween/场景队列会假死;E2E 前先隐藏面板,或绕过转场直启场景

### Phaser 3.90 字体渲染坑(踩坑记录)

- `TextureSource.setFilter` 与 `WebGLRenderer.setTextureFilter` 的 0/1 语义**相反**:`FilterMode` 枚举 NEAREST=0/LINEAR=1,而 `setTextureFilter` 里 `(filter === 0) ? gl.LINEAR : gl.NEAREST`——给纹理 `setFilter(NEAREST)` 实际会设成 gl.LINEAR 把字糊掉。**结论:pixelArt 下不要手动 setFilter**,antialias:false 时每次纹理刷新都会自动设回 NEAREST(TextureSource.js `if (!game.config.antialias) setFilter(1)`)
- 浏览器画布渲染文字永远开抗锯齿,像素字体会有半透明灰边;`makeText` 里对纹理 alpha 做阈值化(pixelate)解决,并包装 setText/setColor 在内容变化时重新阈值化
