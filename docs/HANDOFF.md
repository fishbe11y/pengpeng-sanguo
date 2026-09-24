# 交接文档:剩余计划与工作方式(新会话从这里开始)

> 写于 2026-09-12。用途:内容层已全部追平原版,当前会话上下文过长,后续任务
> 换新会话执行。本文档自足:不读历史对话也能开工。领任务前先通读 §1-§2。

## 1. 项目快照

- **项目**:`V:\sanguo-rx` — 三国题材贪吃蛇 Roguelite(SNKRX 系统骨架复刻,目标 Steam 上架)
- **原版参考**:`V:\SNKRX`(a327ex/SNKRX,Lua/LÖVE,代码 MIT,**素材不可用**)——只读,机制对照全靠它
- **技术栈**:Vite 7 + TypeScript strict + Phaser 3.90 + Vitest(node env,无 Phaser)+ Biome
- **当前状态**(2026-09-12,最新提交 `4d11757`):
  - 内容层已追平原版:**54/54 武将**、时限轮次制刷怪(Brotato 式)、50 锦囊(商店可购买升级)、
    L25 终局 boss、撞墙道具族、25 关/NG+ 循环、4 选 1 商店经济(经济数值原版对齐)
  - 核心战斗 v2.2:连续蓄力交换(虚拟 ratio ≥1 免伤吞噬,<1 按缺口比例受击)+ 击退质量项
    (力度÷体型半径)+ 每次碰撞轮换蛇头 + 台球擦杆(带蓄力撞墙自伤轮换)+ boss 呼吸碰撞盒
  - 测试 66 全绿(`npx vitest run`);typecheck 干净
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
1. **平台层**:新建 `src/platform/steam.ts` 实现与 `platform/web.ts` 相同的 Platform 接口
   (存档/设置/进度已在接口里抽象好);Electron 主进程按 platform 选择注入
2. **壳**:`electron/` 目录 + electron-builder;`npm run build`(vite build)产物由 Electron 加载,
   注意 Phaser 的 pixelArt/antialias 配置在 Electron 下行为一致
3. **steamworks.js**:成就(后台建成就表 → `unlockAchievement` 接到过关/杀 boss/通关)、
   云存档(Auto-Cloud 配 `sanguo-rx:*` 存档键,或改走 Remote Storage)、Rich Presence(当前关卡)
4. **构建流水线**:vite build → electron 打包(win/mac/linux)→ steamcmd 上传脚本;
   可选 GitHub Actions(注意 steamcmd 需要账号密钥,走 secrets)
5. **手柄**:菜单/商店手柄导航(ROADMAP 系统层第 5 条遗留);战斗内 WASD+手柄已支持
6. **商店页素材**:截图/GIF/描述;美术资产目前为零(锦囊/武将均文字+程序绘制),
   上架前需要最小美术包(头像/图标/胶囊图)
7. **Steam Deck 验证**:1280×800 横屏、性能、文字可读性(像素字体 10px 已定稿)
- 验收:Steam 后台看到成就解锁与云存档;Deck 上可玩

### T6 — 可选增强(锦上添花,随时可插队)
- 锦囊 50→84(原版余量还有 34 个;模板齐全,纯内容搬运)
- 职业/羁绊扩充(现在 5 职业,原版 19;羁绊阈值 3/6 或 2/4)
- BGM 换 CC0 曲目(替换 `game/audio.ts` 的 playBgm)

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
| `src/game/Projectile.ts` | 弹幕(穿透/追踪/spin 螺旋/aoe) |
| `src/game/Enemy.ts` | 敌人 + 精英/boss 行为参数(silenceT/slowT/curseT/wallSlamT 等状态) |
| `src/scenes/ArenaScene.ts` | 战斗主场景:时限轮次刷怪、交换结算、特效钩子、毒圈/爆点/幻影 |
| `src/scenes/ShopScene.ts` | 商店:买卡/合成/升星、锦囊升级卖出、拖拽排序、出征 |
| `src/platform/web.ts` | 平台抽象(localStorage 存档);Stage 6 在旁边加 steam.ts |
| `docs/` | ROADMAP(总账)/ design-ram + design-collision-v2(战斗演进)/ snkrx-heroes(原版对照) |

## 5. 设计红线(拍板过的,不要回退)

- 撞击是唯一输出,蛇身纯防御;每次碰撞都轮换蛇头(输赢都换)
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
