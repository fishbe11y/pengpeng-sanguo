# 三国 RX(sanguo-rx)

三国题材的"贪吃蛇 Roguelite"——操控一队自动作战的三国武将,以蛇形编队迎战黄巾军波次。
本项目以 [SNKRX](https://github.com/a327ex/SNKRX) 的系统骨架为参考做 TypeScript 复刻,
在其上逐步长出自己的玩法与内容,最终目标具备 Steam 发行能力。

## 运行

```bash
npm install
npm run dev       # 开发服务器,浏览器打开 http://localhost:5173
npm test          # Vitest 单元测试(core 层 + 内容包校验)
npm run build     # 产物输出到 dist/(base='./',可静态部署或 file:// 直接打开)
```

操作:WASD / 方向键 / 手柄左摇杆移动;武将自动索敌攻击;全灭后按 R 重开。

## 玩法(Stage 1)

- 开局 3 名武将(关平 / 华佗 / 张飞)组成蛇形编队,每清 3 波一名新武将来投(共 8 名)
- 5 种职业:枪(突刺)、骑(冲撞)、弓(直射)、谋(火计 AoE)、医(治疗),职业色即单位色
- 每 5 波刷一个黄巾头目;敌人血量随波次缓慢成长
- 击杀掉金币,靠近蛇头时磁吸拾取
- 全灭后结算最高波次,经 `platform/web`(localStorage)持久化

## 架构

```
src/
  core/       纯逻辑,零 Phaser 依赖,全部可单测
              types / stats(数值乘数链) / formation(蛇形跟随) / collision(空间哈希) / rng
  content/    内容包 —— 换题材 = 换这个目录
              sanguo/palette(调色板+ColorRamp) / classes / characters / enemies
  platform/   平台能力收口 —— 上 Steam 只改这里
              types(Platform 接口) / web(localStorage 实现)
  scenes/     Phaser 场景:Boot(字体加载) / Arena(战斗)
  game/       表现层:Unit / Enemy / Projectile / GoldDrop / behaviors(行为注册表) / fx
```

三层边界:换题材只动 `content/`;上 Steam 只动 `platform/`;平衡调整只动 `core/` 与内容数值。

## 路线图

- [x] Stage 1 — 可玩垂直切片(当前状态)
- [ ] Stage 2 — 商店:抽卡 / 购买 / 同名武将合成升星
- [ ] Stage 3 — 升级三选一被动 + 职业羁绊乘数 + 关卡曲线(对应原作 level_to_* 表)
- [ ] Stage 4 — run 存档续玩 / 主菜单 / 音效
- [ ] Stage 5 — Electron + steamworks.js:成就 / 云存档 / Rich Presence / Steam 上架

## 风格与许可合规

- 视觉风格(480×270 逻辑分辨率、13 色调色板 + ColorRamp 明度坡道、代码绘制单位与敌人、
  22px 棋盘格背景)移植自 SNKRX 的 **MIT 许可代码**,声明见 `LICENSES/SNKRX-MIT.txt`;
  本项目未使用 SNKRX 的任何美术、音频或字体资产
- 中文像素字体:[Fusion Pixel Font](https://github.com/TakWolf/fusion-pixel-font)(OFL-1.1),
  许可文本见 `LICENSES/fusion-pixel-OFL.txt`
