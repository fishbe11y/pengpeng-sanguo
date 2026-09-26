# 交接文档:剩余计划与工作方式(新会话从这里开始)

> 写于 2026-09-12。用途:内容层已全部追平原版,当前会话上下文过长,后续任务
> 换新会话执行。本文档自足:不读历史对话也能开工。领任务前先通读 §1-§2。

## 1. 项目快照

- **项目**:`V:\sanguo-rx` — **《碰碰三国》**(2026-09-26 定名,原"三国 RX")— 三国题材贪吃蛇
  Roguelite(SNKRX 系统骨架复刻,目标 Steam 上架;打包 productName=pengpeng-sanguo)
- **原版参考**:`V:\SNKRX`(a327ex/SNKRX,Lua/LÖVE,代码 MIT,**素材不可用**)——只读,机制对照全靠它
- **技术栈**:Vite 7 + TypeScript strict + Phaser 3.90 + Vitest(node env,无 Phaser)+ Biome
- **当前状态**(2026-09-12,最新提交 `4d11757`):
  - 内容层已追平原版:**54/54 武将**、时限轮次制刷怪(Brotato 式)、50 锦囊(商店可购买升级)、
    L25 终局 boss、撞墙道具族、25 关/NG+ 循环、4 选 1 商店经济(经济数值原版对齐)
  - 核心战斗 v2.2:连续蓄力交换(虚拟 ratio ≥1 免伤吞噬,<1 按缺口比例受击)+ 击退质量项
    (力度÷体型半径)+ 每次碰撞轮换蛇头 + 台球擦杆(带蓄力撞墙自伤轮换)+ boss 呼吸碰撞盒
  - Steam 上架推进中(T5):平台层收口 + Electron 壳已冒烟;成就本地系统(去重记录 + 解锁 toast)
    完成;菜单/商店/暂停手柄导航完成(input.gamepad 已开,实机手柄验证待做)
  - 测试 80 全绿(`npx vitest run`);typecheck 干净
- **总账文档**:`docs/ROADMAP.md`(差距清单、设计决策记录、技术债、踩坑记录,都很全)

## 2. 工作方式与铁律(新会话必读)

**环境(每条 Bash 命令都要):**
- Shell 是 Git Bash on Windows;node 走 fnm,**每条命令加前缀**
  `eval "$(fnm env --shell bash)" && fnm use`,否则 node/npx 不存在
- shell cwd 每条命令重置回 `V:\SNKRX`,进项目用 `cd V:/sanguo-rx && …`
- 常用:`npm run dev -- --port 5199 --strictPort`(dev server)/ `npx tsc --noEmit` /
  `npx vitest run` / `npx biome check --write src tests`
- Biome 有**基线遗留报错**(非新代码引入,不要顺手修坏):ShopScene noForEach/noAssignInExpressions、
  ArenaScene noUnusedTemplateLiteral(重掷按钮)、tables.ts Math.pow、MenuScene/economy.test noNonNullAssertion

**方法论(历次验证有效):**
- 一切按原版(`docs/snkrx-heroes.md` / `snkrx-analysis.md` 有代码行号对照),差异化只做小的创意优化;
  大决策先写设计稿(docs/ 下)给用户拍板,再实施
- 每完成一个可玩切片就 commit(中文提交信息,写清机制与验证方式)
- 数值初值全部是占位,标注"占位,平衡期再调"即可,不要陷进调数值
- **无头冒烟**(验收流程的一部分):
  - 用 browser-use 的 control-browser(IAB);先 `visibility.set(false)` 停 rAF,再用
    `window.__game.loop.step(t)` 手工泵帧(t 单调 += 16.6)
  - 流程:menu.scene.start("shop") → 注入 `shop.run.party.push(...)` → shop.scene.start("arena")
    → 泵 ~700 帧穿过转场;不要走 saveRun 路径
  - **铁律:动 localStorage 前先备份到 `window.__smokeBackup`,结束后原样恢复**——之前清掉过用户存档
  - 已知坑:敌人 attackCd 0.8s 节拍会让"第二次交换"在探针窗口内不触发(等待 >0.8s);
    蛇头轮换奇偶性会换掉探针对象;`Enemy.radius` 是只读 getter(赋值静默失败)
  - IAB evaluate 不能动态 import;验证服务端代码用 `fetch("/src/...")` 取文本

## 3. 待办任务(按建议顺序,可独立领取)

### T1 — 商店卡锁定(原版 locked_state)
- 位置:`ShopScene.ts`(rollCards/buyCard 区域);原版对照 `V:\SNKRX\buy_screen.lua` 的 locked_state
- 语义:花费 1 金锁定 1-3 张卡,下次重掷(R)保留;重掷价随商店等级?以原版代码为准
- 注意:卡片重绘有 sig-check 机制(`itemSig`/卡片 sig),锁定态要进 sig

### T2 — def 减伤属性
- 原版:`dmg × 100/(100+def)`,职业乘数含 def(《snkrx-heroes.md》§数值模型)
- 我们:`incomingDmgMult` 近似,`classes.ts` 职业乘数表省略了 def
- 做法:StatBlock 加 def,calculateStats 聚合,`damageUnit` 里 incomingDmgMult 与 def 公式合并;
  敌人 def 25(原版 objects.lua),我们的敌人有没有 def 需核对

### T3 — 敌方弹幕误伤敌人 50%(原版 enemies.lua:1097)
- `EnemyProjectile` 命中判定:命中敌人时造成 50% 伤害;挤压战局的调味,小 diff

### T4 — 平衡期(用户实际游玩 + 反馈驱动,不是一次性任务)
占位数值清单(全部待调,代码里有"占位"注释):
- 时限:`roundTimeFor` 30s+6s/关(cap 90,boss×1.5);刷怪间隔 1.4→0.45s;场面 70 封顶
- 经济:每杀 1 金(v2.1 起,收入比旧版略高);吃计数 HUD
- 击退质量:`knockForce` 半径/6 基准、boss knockResist 0.8;小怪击退略缩,嫌不够爽提基准到 8
- 新 46 将特效数值全是初值;谋士数量偏多(暴击堆叠)待观察
- 重点盯:免伤线 ratio≥1 是否太松(备选回调 ≥1+斜率);击退漂移蓄力已解耦,"受击蓄力"留作技能位
- 华佗轮值空转已由"亏损交换也触发特效(×ratio)"部分缓解,实测定

### T5 — Stage 6:Steam 上架(ROADMAP 已有清单,展开如下)
> **进度(2026-09-26):平台层 + Electron 壳已完成并冒烟验证。** 剩余待办按依赖顺序:
> 1. ~~平台层~~ ✅ `platform/index.ts` 收口选平台(`steam.ts` 桥接 + web 回退);存档 = Steam Cloud +
>    userData 文件双写,启动回灌;成就 id 表在 `platform/achievements.ts`(建表以它为准),接线到
>    克复/杀渠帅/通关;Rich Presence 三场景已报
> 2. ~~Electron 壳~~ ✅ `electron/main.cjs`+`preload.cjs`(纯 .cjs,规避 type:module 打包坑);
>    `npm run electron:start|pack|dist`;`--smoke` 自检模式;steamworks init 只在设 `STEAM_APPID` 时
>    (开发期 `STEAM_APPID=480` 连 Steam 测试应用,不设则纯本地文件存档)
> 3. ~~成就本地化~~ ✅ 解锁记录去重存 ProgressData.achievements、解锁 toast(ACH_DEFS 文案)、
>    ArenaScene.unlockAch 统一入口(本地 fresh 播演出,Steam 侧每次转发幂等对账);剩 Steam 后台建表 + 联调
> 4. **用户侧外部依赖(当前阻塞项)**:Steamworks partner 账号 + 建 App(真实 appid)→ 成就后台建表
>    (按 achievements.ts)→ 设 STEAM_APPID 联调云存档/成就/Rich Presence 真机验证
> 5. steamcmd 上传脚本 + GitHub Actions(要 appid 与 secrets)
> 6. ~~菜单/商店手柄导航~~ ✅(2026-09-26;input.gamepad 已开 + GamepadNav 边沿检测;真手柄实测待做)
> 7. 商店页素材:最小美术包(胶囊图/头像)是硬门槛,美术资产目前为零
> 8. Steam Deck 验证(1280×800、性能、10px 字体可读性)

### T6 — 可选增强(已定位为**上架后免费更新计划**,不阻塞上架)
- 锦囊 50→84(原版余量还有 34 个;模板齐全,纯内容搬运,计划见 docs/plan-t6.md)
- 职业/羁绊扩充(表驱动重构已完成;剩 7 职业分两批)
- BGM 曲目扩充

## 4. 架构地图(30 秒上手)

| 文件 | 职责 |
|---|---|
| `src/core/ram.ts` | 虚影状态机 + resolveExchange 交换公式 + knockForce 击退质量(纯函数,有测试) |
| `src/core/mods.ts` | 全局修饰层(羁绊/锦囊/光环聚合结果),字段都带注释 |
| `src/core/collision.ts` | SpatialHash、circleOverlap、knock(冲量+指数衰减,飞行距离≈冲量/3) |
| `src/core/economy.ts` | RunState、freshRun、金币/利息、锦囊购买升级 sellItem、migrateRun |
| `src/core/tables.ts` | 关卡/商店数值表(原版对齐)+ roundTimeFor 时限轮次(占位) |
| `src/content/sanguo/characters.ts` | 54 将定义 + AURAS 光环表(computeMods 聚合) |
| `src/content/sanguo/passives.ts` | 50 锦囊池 + computeMods 聚合 + 4 选 1 抽取 |
| `src/game/behaviors/index.ts` | RAM_EFFECTS(54 将撞击特效)+ HERO_PERIODICS(周期动作)+ CombatWorld 接口 |
| `src/game/Construct.ts` | 召唤物:turret 炮台 / bomb 自爆体 / critter 虫兵 / healtree 治疗树 |
| `src/game/token.ts` | **HeroToken 武将棋子唯一模型**(F1 圆内字):身份色圆+内圈环+名末字;战斗/商店/侧栏/拖拽共用 |
| `src/game/Projectile.ts` | 弹幕(穿透/追踪/spin 螺旋/aoe) |
| `src/game/Enemy.ts` | 敌人 + 精英/boss 行为参数(silenceT/slowT/curseT/wallSlamT 等状态) |
| `src/scenes/ArenaScene.ts` | 战斗主场景:时限轮次刷怪、交换结算、特效钩子、毒圈/爆点/幻影 |
| `src/scenes/ShopScene.ts` | 商店:买卡/合成/升星、锦囊升级卖出、拖拽排序、出征 |
| `src/platform/` | 平台收口:`index.ts` 选平台(游戏代码只 import 它);`web.ts` localStorage;`steam.ts` 桥接实现;`bridge.ts` window.sanguoSteam 桥类型;`achievements.ts` 成就 id 表 |
| `electron/` | 壳:main.cjs(窗口/IPC/Steam Cloud+文件双写/`--smoke` 自检)+ preload.cjs(桥);steamworks init 仅设 STEAM_APPID 时 |
| `docs/` | ROADMAP(总账)/ design-ram + design-collision-v2(战斗演进)/ snkrx-heroes(原版对照) |

## 5. 设计红线(拍板过的,不要回退)

- 撞击是唯一输出,蛇身纯防御;轮换蛇头规则 **v5 修订(2026-09-26,design-rotation-v5,用户拍板)**:
  撞过(虚影 ≥ 敌体型,canOverpower)才轮换并清零蓄力;撞不过不换人、蓄力保留继续长大;
  上限也撞不过的(近战 vs boss)靠带蓄力撞墙换头(自伤代价=策略出口)。v2.1"每次碰撞都轮换"退役
- **修订(2026-09-14,design-contact-v4,用户拍板)**:v4 统一物理碰撞——交换公式
  (ratio 输赢/蛇头受击)删除,蛇头=武器不掉接触伤,蛇身=血条;接触零计时器
  (碰到了就是撞击,敌被弹开走回即天然节拍);冲量只给敌人(蛇不被撞退),
  敌-我撞退线性体型(半径/6,boss 顶得动但顶不多);敌优先咬蛇身(只剩头才咬头);
  敌-敌互撞掉血降级为技能拓展位
- 华佗等所有英雄不豁免交换:标准交换(按其属性)+ 撞后特效,无特例分支
- 击退与体型挂钩(knockForce),boss 几乎推不动;台球动量层(飞行态/库边/袋口)= 未来英雄技能,不进基础规则
- **修订(2026-09-13,设计稿 design-contact-v3)**:碰撞 v3——接触结算改边沿触发 +
  持续接触 1s 再武装(attackCd/ramCd 定时节拍退役),球-球弹性动量交换进基础规则
  (恢复系数 BALL_ELASTIC 0.8 占位);"飞行态/库边/袋口"技能层边界不变
- 击退漂移不计蓄力;"受击蓄力"留作未来技能位
- 刷怪是时限轮次(Brotato 式),不是原版波次制——这是拍板的差异化
- 撞墙:带蓄力撞墙=自伤+清零+轮换;等大滑墙不罚
- 文字/像素字体 10px Fusion Pixel 已定稿,别动 makeText 的阈值化逻辑
- **圆内字 F1(2026-09-26,用户拍板)**:战斗单位与敌人去盔饰/眼睛,改"内圈环 + 居中字"象棋风;
  武将取名末字(heroGlyph),蛇首黄字;敌人 兵/贼(精英变体)/渠(boss)按档配字,8/10/12px 按半径分档;
  商店卡/侧栏头像保留纹章系统(drawPortrait);居中对齐用前进宽度(textAlign center),墨迹包围盒公式有语义坑已弃用
- **基准分辨率 v6(2026-09-26,用户拍板)**:480×270 → 640×360(core/view.ts 收口),
  720p/1080p/4K 全整数倍铺满;战场面积 +44%,刷怪密度/时限数值待试玩重调
