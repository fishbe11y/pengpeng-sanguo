# 碰碰三国(pengpeng-sanguo)

三国题材的"贪吃蛇 Roguelite":操控一队自动作战的三国武将,以串珠式蛇形编队迎战黄巾军,
在关卡之间通过商店购买、合成武将、升级商店来组建阵容。25 关一循环,通关进入 NG+ 周目。

本项目以 [SNKRX](https://github.com/a327ex/SNKRX) 的系统骨架为参考做 TypeScript 复刻,
在其上替换为三国题材与自己的玩法,最终目标具备 Steam 发行能力。
策划案总览见 [docs/README.md](docs/README.md)，路线图见 [docs/03-roadmap.md](docs/03-roadmap.md)。

## 运行

```bash
npm install
npm run dev       # 开发服务器,浏览器打开 http://localhost:5173
npm test          # Vitest 单元测试(core 经济/跟随/碰撞/内容包)
npm run build     # 产物输出到 dist/(base='./',可静态部署或 file:// 直接打开)
```

Node 版本要求 ≥ 22.12(仓库带 `.node-version`,fnm/nvm 会自动切换)。

## 截图

**战斗** — 蛇头持续移动蓄力,虚影吞下体型更小的敌人;每次吞噬后轮换到下一位武将。

![战斗](docs/images/battle.png)

**商店** — 三选一买将、同名合成升星、锦囊与出征。

![商店](docs/images/shop.png)

## 当前玩法(Stage 6:上架准备中)

- **关卡制**:25 关一循环;**限时轮次**——每关 30s + 6s/关(boss 关 ×1.5),
  时限内连续刷怪(间隔从 1.4s 加速到 0.45s),吃多少算多少,时间到余敌溃散;
  结算金币(原版数值表)与利息(每 5 金 1 利,上限 5)
- **商店**:3 张卡,价格 = 品阶(1~4 金);重复购买同名直接升级(3 次到 3★,原版规则),属性每星翻倍;
  商店等级 Lv1-5(5 金买经验,偶数关自动 +1)决定卡池品阶权重;重掷 2 金;右键卖武将
- **队伍**:上限 8;54 名武将、5 职业(枪/骑/弓/谋/医),
  职业色即单位色;**拖拽小队格子 = 调整撞击轮换顺序**
- **撞击战斗(核心)**:蛇头自带会成长的"虚影"判定圈——持续直线移动即蓄力,
  撞击时虚影吞下比它小的敌人(免伤一击),打大体型敌人则需要迂回蓄力;
  后退会缩小虚影。每次吞噬后蛇头轮换到下一位武将,各自的撞击特效依次触发
  (关平贯穿 / 张飞震波撞墙 / 马超击退连环 / 赵云箭雨 / 诸葛亮爆裂 /
  黄忠标枪 / 华佗治疗脉冲 / 刘备全队撞击光环)
- **蛇身**:纯防御——挨打、弹开、犁开人群,不造成伤害;蛇头未蓄力时接触互换
- **NG+**:第 25 关通关后 +1,敌人同步成长
- **羁绊**:职业计数激活(枪破阵/骑铁蹄/弓齐射/谋奇谋/医悬壶),战斗内左上 chips 显示
- **锦囊(被动)**:每 3 关 4 选 1,50 种(伤害/汲血/再生/经济/召唤……),
  商店内可花金币升级、右键卖出回池,构筑第二维度
- **敌人深度**:6 精英变体(疾风/自爆/头槌/铁壁/射手/巢母)、敌方弹幕、
  boss 关行为按关卡切换(群体加速/弹幕环/召唤流寇/引力圈)
- **主菜单**:继续/新的征程/设置(音量、震屏、伤害数字);程序合成 8-bit 音效 + chiptune BGM

## 操作

| 场景 | 按键 |
|---|---|
| 战斗移动 | WASD / 方向键 / 手柄左摇杆(移动即攻击:直线冲锋蓄力,转向/后退清虚影) |
| 商店买卡 | 鼠标左键 或 1 / 2 / 3 |
| 商店重掷 / 锁定 / 升级商店 | R / L / E |
| 军师锦囊 / 静音 | C / M |
| 排序 / 卖武将 | 队伍格上左键拖拽 / 右键 |
| 出征 | Enter |
| 全灭后重开 | R |

## 架构

```
src/
  core/       纯逻辑,零 Phaser 依赖,全部可单测
              economy(抽卡/合成/卖价/利息/商店经验) / stats(数值乘数链)
              formation(蛇形跟随) / collision(空间哈希) / rng / session(run 单例)
  content/    内容包 —— 换题材 = 换这个目录
              sanguo/palette(ColorRamp) / classes / characters(含 3★ 特效)
              enemies / tables(关卡/商店/经济数值表)
  platform/   平台能力收口 —— 上 Steam 只改这里
              types(Platform 接口) / web(localStorage:进度 + run 存档)
  scenes/     Boot(字体加载与档位路由) / Shop(商店) / Arena(战斗)
  game/       表现层:Unit / Enemy / Projectile / GoldDrop / behaviors(行为注册表)
              fx(粒子/斩击/冲击环) / transition(圆形转场) / text
```

三层边界:**换题材只动 `content/`;上 Steam 只动 `platform/`;平衡调整只动 `core/` 与内容数值。**

## 文档

- [docs/README.md](docs/README.md) — 策划案总览（One-Pager 与文档目录）
- [docs/01-gameplay.md](docs/01-gameplay.md) — 核心玩法与战斗系统（撞击/虚影/轮换/流派与属性定义）
- [docs/02-ui-ux.md](docs/02-ui-ux.md) — UI/UX 与视觉规范（尺寸/颜色/间距的唯一依据）
- [docs/03-roadmap.md](docs/03-roadmap.md) — 版本路线图、阶段交付记录与差异决策
- [docs/reference/](docs/reference/) — SNKRX 原版参考底稿（`snkrx-analysis.md` / `snkrx-heroes.md`）

## 风格与许可合规

- 视觉风格(13 色 + ColorRamp、代码绘制单位与敌人、棋盘格背景)移植自 SNKRX 的
  **MIT 许可代码**,声明见 `LICENSES/SNKRX-MIT.txt`;本项目未使用 SNKRX 的任何美术、
  音频或字体资产
- 中文像素字体:[Fusion Pixel Font](https://github.com/TakWolf/fusion-pixel-font)(OFL-1.1),
  见 `LICENSES/fusion-pixel-OFL.txt`
- 职业图标:原用 [game-icons.net](https://game-icons.net/)(CC BY 3.0),现已改为纯文字标签,
  声明保留在 `LICENSES/game-icons.txt`
- **本项目自身代码未授权复用**(保留所有权利)。仓库公开用于展示与交流,
  未经许可请勿直接用于商业项目;其中来自 SNKRX 的部分仍遵循其 MIT 许可。
