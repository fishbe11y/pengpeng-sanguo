import type Phaser from "phaser";
import { C } from "../content/sanguo/palette";
import type { CharacterDef, CharacterId } from "../core/types";

/**
 * 武将符号纹章层(设计源:docs/design-hero-symbols.md):
 * 帽(头饰)+ 脸(发际/眉/眼/嘴/胡须)+ 件(武器/法器)三类程序化像素符号,
 * 让 54 将的球体在卡片/面板/场上均有身份特征。
 * 表情系统(mood)参考 Q 版大头脸画法:浓眉 + 眼型 + 嘴型按武将气质分五类,
 * 女将加腮红,老将白眉。所有画法以场上单位 r=6 为基准网格,头像按 k = r/6 缩放。
 */

type G = Phaser.GameObjects.Graphics;

export type HatId =
  | "jinguan"
  | "lvjin"
  | "kui"
  | "fengchi"
  | "lunjin"
  | "huangjin"
  | "daoguan"
  | "cha"
  | "yuling"
  | "shufa"
  | "douli"
  | "none";

export type FaceId = "changran" | "nuran" | "duanran" | "baimei" | "hongchun" | "none";

/** 表情气质:猛将斜怒眉环眼 / 谋士平眉细眼 / 老将白眉 / 女将闭目腮红 / 少年圆眼 */
export type MoodId = "fierce" | "shrewd" | "veteran" | "lady" | "young";

export type PropId =
  | "qiang"
  | "shemao"
  | "gong"
  | "yushan"
  | "shuangjian"
  | "huaji"
  | "qinglong"
  | "shuangji"
  | "feidao"
  | "hulu"
  | "fu"
  | "qian"
  | "du"
  | "bing"
  | "chong"
  | "ling"
  | "huo"
  | "dun"
  | "shu"
  | "shan"
  | "axe"
  | "gao"
  | "shumiao"
  | "muyuan"
  | "bagua"
  | "none";

export interface Sigil {
  head: HatId;
  face?: FaceId;
  mood?: MoodId;
  prop?: PropId;
}

/** 54 将纹章映射;Record 强制与花名册同步(漏人/改名直接编译报错) */
export const SIGILS: Record<CharacterId, Sigil> = {
  guanping: { head: "kui", mood: "young", prop: "qiang" },
  huatuo: { head: "shufa", face: "duanran", mood: "veteran", prop: "hulu" },
  zhangfei: { head: "kui", face: "nuran", mood: "fierce", prop: "shemao" },
  zhaoyun: { head: "fengchi", mood: "young", prop: "gong" },
  huangzhong: { head: "kui", face: "baimei", mood: "veteran", prop: "gong" },
  machao: { head: "fengchi", mood: "young" },
  zhugeliang: { head: "lunjin", mood: "shrewd", prop: "yushan" },
  liubei: { head: "none", face: "duanran", mood: "young", prop: "shuangjian" },
  liaohua: { head: "shufa", face: "duanran", mood: "veteran" },
  ganning: { head: "yuling", mood: "fierce", prop: "feidao" },
  fazheng: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "shu" },
  weiyan: { head: "kui", face: "nuran", mood: "fierce", prop: "feidao" },
  huangyueying: { head: "cha", mood: "lady", prop: "muyuan" },
  sunshangxiang: { head: "cha", face: "hongchun", mood: "lady", prop: "gong" },
  jiangwei: { head: "fengchi", face: "duanran", mood: "young", prop: "qiang" },
  xuchu: { head: "kui", face: "nuran", mood: "fierce" },
  pangtong: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "hulu" },
  lusu: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "shan" },
  diaochan: { head: "cha", face: "hongchun", mood: "lady" },
  simayi: { head: "lunjin", face: "changran", mood: "shrewd" },
  taishici: { head: "fengchi", face: "duanran", mood: "young", prop: "gong" },
  liru: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "du" },
  luxun: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "huo" },
  lvbu: { head: "jinguan", face: "duanran", mood: "fierce", prop: "huaji" },
  mulu: { head: "yuling", mood: "fierce", prop: "chong" },
  shamoke: { head: "yuling", face: "nuran", mood: "fierce", prop: "ling" },
  panfeng: { head: "douli", face: "duanran", mood: "fierce", prop: "axe" },
  zhangbao: { head: "huangjin", mood: "shrewd", prop: "fu" },
  zhangliang: { head: "huangjin", face: "nuran", mood: "fierce" },
  jushou: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "bing" },
  xushu: { head: "lunjin", face: "duanran", mood: "shrewd" },
  mizhu: { head: "shufa", face: "duanran", mood: "shrewd", prop: "qian" },
  mifuren: { head: "cha", face: "hongchun", mood: "lady" },
  zhouyu: { head: "lunjin", face: "duanran", mood: "young", prop: "huo" },
  jiaxu: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "du" },
  tadun: { head: "yuling", mood: "fierce" },
  yuji: { head: "daoguan", face: "baimei", mood: "veteran", prop: "fu" },
  zuoci: { head: "daoguan", mood: "shrewd", prop: "fu" },
  chengyu: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "shu" },
  xunyu: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "shu" },
  guanyu: { head: "lvjin", face: "changran", mood: "fierce", prop: "qinglong" },
  huanggai: { head: "kui", face: "baimei", mood: "veteran" },
  wuguotai: { head: "cha", face: "baimei", mood: "veteran" },
  zhangxiu: { head: "shufa", face: "duanran", mood: "young", prop: "qiang" },
  zhenmi: { head: "cha", face: "hongchun", mood: "lady", prop: "qian" },
  dianwei: { head: "kui", face: "nuran", mood: "fierce", prop: "shuangji" },
  zhangjiao: { head: "huangjin", face: "changran", mood: "shrewd", prop: "fu" },
  caoren: { head: "kui", face: "duanran", mood: "fierce", prop: "dun" },
  dengai: { head: "douli", face: "duanran", mood: "young", prop: "gao" },
  dongfeng: { head: "shufa", face: "duanran", mood: "young", prop: "shumiao" },
  xuyou: { head: "lunjin", face: "duanran", mood: "shrewd", prop: "qian" },
  hucheer: { head: "yuling", mood: "fierce", prop: "feidao" },
  xiahouyuan: { head: "kui", face: "duanran", mood: "fierce", prop: "gong" },
  guanlu: { head: "daoguan", mood: "shrewd", prop: "bagua" },
};

/**
 * 基准网格画笔:x/y/w/h 为以球心为原点的连续坐标(允许 .5 居中),按 k=r/6
 * 缩放后对"边缘"取整(而非对起点+宽度分别取整),奇数宽度的居中元素
 * 在任意缩放下保持视觉居中,消除右漂。
 */
function painter(g: G, ox: number, oy: number, r: number) {
  const k = r / 6;
  return (x: number, y: number, w: number, h: number, color: number, alpha = 1) => {
    const x0 = ox + Math.round(x * k);
    const x1 = ox + Math.round((x + w) * k);
    const y0 = oy + Math.round(y * k);
    const y1 = oy + Math.round((y + h) * k);
    g.fillStyle(color, alpha);
    g.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  };
}

const BLACK = C.black(2);

/** 深色墨:球色过暗时换米色,保证可见(五官/发际/髻通用) */
function inkOn(ball: number): number {
  const r = (ball >> 16) & 0xff;
  const g = (ball >> 8) & 0xff;
  const b = ball & 0xff;
  return r + g + b > 300 ? BLACK : C.fgAlt(0);
}

export function drawHat(g: G, id: HatId, cx: number, cy: number, r: number, ball: number): void {
  if (id === "none") return;
  const p = painter(g, cx, cy, r);
  const beige = C.fgAlt(0);
  const yellow = C.yellow(0);
  switch (id) {
    case "jinguan": // 束发金冠:冠座 + 三尖
      p(-2.5, -9, 5, 2, yellow);
      p(-2, -10, 1, 1, yellow);
      p(0, -10, 1, 1, yellow);
      p(2, -10, 1, 1, yellow);
      break;
    case "lvjin": // 绿锦巾
      p(-3.5, -6, 7, 2, C.green(0));
      p(-1.5, -8, 2, 2, C.green(0));
      break;
    case "kui": // 盔缨:盔带 + 红缨
      p(-3.5, -6, 7, 2, beige);
      p(0, -9, 1, 3, C.red(0));
      break;
    case "fengchi": // 凤翅盔:盔带 + 两侧翅羽
      p(-3.5, -6, 7, 2, beige);
      p(-5, -5, 1, 2, C.yellow2(0));
      p(4, -5, 1, 2, C.yellow2(0));
      break;
    case "lunjin": // 纶巾:巾带 + 前顶巾包
      p(-3.5, -6, 7, 2, beige);
      p(-1.5, -8, 2, 2, beige);
      break;
    case "huangjin": // 黄巾:巾带 + 侧结
      p(-3.5, -6, 7, 2, yellow);
      p(-2, -8, 2, 2, yellow);
      break;
    case "daoguan": // 道冠:高冠 + 冠座
      p(-1, -9, 2, 3, C.fg(0));
      p(-2, -6, 4, 1, beige);
      break;
    case "cha": // 步摇:发髻 + 横簪 + 垂珠
      p(-1, -7, 2, 2, inkOn(ball));
      p(0, -9, 3, 1, yellow);
      p(3, -8, 1, 1, C.red(0));
      break;
    case "yuling": // 雉翎:额带 + 双翎
      p(-3.5, -6, 7, 1, beige);
      p(0, -9, 1, 3, C.red(0));
      p(2, -8, 1, 2, yellow);
      break;
    case "shufa": // 束髻
      p(-1, -8, 2, 2, inkOn(ball));
      break;
    case "douli": // 斗笠:笠尖 + 笠檐
      p(-1.5, -8, 3, 1, C.yellow2(0));
      p(-2.5, -7, 5, 1, C.yellow2(0));
      break;
  }
}

/**
 * 面部表情层:发际 + 眉 + 眼(白眼底+瞳孔)+ 嘴 + 胡须(+ 腮红)。
 * full=false 时只画胡须(小尺寸降级,8~11px 头像用)。
 */
export function drawFace(
  g: G,
  id: FaceId,
  mood: MoodId,
  cx: number,
  cy: number,
  r: number,
  ball: number,
  full: boolean,
): void {
  const p = painter(g, cx, cy, r);
  const ink = inkOn(ball);
  const white = C.white(0);
  const sclera = C.fg(0); // 眼白:亮球暗球上都比纯白稳
  const red = C.red(0);
  // 老将白眉白须,其余按球色取墨色
  const facial = id === "baimei" || mood === "veteran" ? white : ink;

  if (!full) {
    // 小尺寸降级:只保留胡须轮廓
    if (id === "changran") {
      p(-2.5, 1, 5, 1, facial);
      p(-1.5, 2, 3, 1, facial);
    } else if (id === "nuran") {
      p(-3.5, 0, 7, 1, facial);
      p(-2.5, 1, 5, 1, facial);
    } else if (id === "duanran" || id === "baimei") {
      p(-2.5, 1, 5, 1, facial);
    }
    return;
  }

  // 发际线:帽下露出的头发弧
  p(-3.5, -5, 7, 1, facial);
  p(-4.5, -4, 9, 1, facial);
  // 眉:猛将向心斜怒眉,其余平浓眉
  if (mood === "fierce") {
    p(-4, -4, 1, 1, facial);
    p(-3, -3, 2, 1, facial);
    p(1, -3, 2, 1, facial);
    p(3, -4, 1, 1, facial);
  } else {
    p(-3, -3, 2, 1, facial);
    p(1, -3, 2, 1, facial);
  }
  // 眼:白眼底 + 深瞳孔,与墨色眉毛明确区分
  if (mood === "lady") {
    // 闭目:低垂眼线
    p(-2, 0, 1, 1, ink);
    p(1, 0, 1, 1, ink);
  } else if (mood === "shrewd" || mood === "veteran") {
    // 细眼:扁眼白 + 内侧瞳
    p(-3, -1, 2, 1, sclera);
    p(1, -1, 2, 1, sclera);
    p(-2, -1, 1, 1, ink);
    p(1, -1, 1, 1, ink);
  } else {
    // 猛将/少年:圆眼白 + 底部瞳
    p(-3, -1, 2, 2, sclera);
    p(1, -1, 2, 2, sclera);
    p(-2, 0, 1, 1, ink);
    p(1, 0, 1, 1, ink);
  }
  // 腮红(女将)
  if (mood === "lady") {
    p(-4, 0, 2, 1, red, 0.45);
    p(2, 0, 2, 1, red, 0.45);
  }
  // 嘴:有胡须者被胡须覆盖;无胡须画嘴,红唇者画笑口
  if (id === "hongchun") {
    p(-2, 2, 1, 1, red);
    p(-1, 3, 2, 1, red);
    p(1, 2, 1, 1, red);
  } else if (id === "none") {
    p(-1, 2, 2, 1, ink);
  }
  // 胡须
  if (id === "changran") {
    p(-2.5, 1, 5, 1, facial);
    p(-1.5, 2, 3, 1, facial);
    p(0, 4, 1, 2, facial);
  } else if (id === "nuran") {
    p(-3.5, 0, 7, 1, facial);
    p(-2.5, 1, 5, 1, facial);
    p(0, 2, 1, 1, facial);
  } else if (id === "duanran") {
    p(-2.5, 1, 5, 1, facial);
  } else if (id === "baimei") {
    p(-2.5, 1, 5, 1, facial);
    p(-1.5, 2, 3, 1, facial);
  }
}

/** 挂件锚点:球右下缘外一格 */
function drawProp(g: G, id: PropId, cx: number, cy: number, r: number): void {
  if (id === "none" || id === undefined) return;
  const p = painter(g, cx + r + 2, cy, r);
  const yellow = C.yellow(0);
  const beige = C.fgAlt(0);
  const green = C.green(0);
  switch (id) {
    case "qiang": // 长枪
      p(1, -3, 1, 7, yellow);
      p(1, -5, 1, 2, C.white(0));
      break;
    case "shemao": // 蛇矛:杆 + 弯钩尖
      p(1, -2, 1, 6, yellow);
      p(1, -4, 1, 2, C.white(0));
      p(0, -4, 1, 1, C.white(0));
      break;
    case "gong": // 弓:C 形弓臂 + 弦
      p(0, -3, 1, 1, green);
      p(1, -2, 1, 1, green);
      p(2, -1, 1, 3, green);
      p(1, 2, 1, 1, green);
      p(0, 3, 1, 1, green);
      p(0, -2, 1, 5, C.white(0));
      break;
    case "yushan": // 羽扇
      p(0, -2, 4, 3, C.white(0));
      p(1, 1, 1, 2, beige);
      break;
    case "shuangjian": // 双股剑
      p(0, -3, 1, 6, yellow);
      p(2, -3, 1, 6, yellow);
      break;
    case "huaji": // 方天画戟:杆 + 侧刃 + 红缨
      p(1, -4, 1, 8, yellow);
      p(2, -4, 1, 2, C.white(0));
      p(0, -1, 1, 2, C.red(0));
      break;
    case "qinglong": // 青龙刀:长杆 + 宽刃
      p(0, -1, 1, 6, yellow);
      p(1, -3, 2, 2, green);
      p(3, -2, 1, 1, green);
      break;
    case "shuangji": // 双铁戟
      p(0, -2, 1, 5, beige);
      p(2, -2, 1, 5, beige);
      break;
    case "feidao": // 飞刀
      p(1, -2, 1, 3, C.white(0));
      p(1, 1, 1, 1, beige);
      break;
    case "hulu": // 葫芦
      p(0, 0, 3, 2, C.orange(0));
      p(1, -2, 1, 2, C.orange(0));
      break;
    case "fu": // 符咒:黄符纸 + 红纹
      p(0, -2, 3, 5, yellow);
      p(0, -1, 3, 1, C.red(0));
      break;
    case "qian": // 钱串
      p(0, -1, 2, 2, yellow);
      p(1, 0, 2, 2, C.yellow2(0));
      break;
    case "du": // 毒瓶
      p(0, -2, 2, 3, C.purple(0));
      p(1, 1, 1, 1, green);
      break;
    case "bing": // 冰晶
      p(1, -3, 1, 5, C.blue2(0));
      p(0, -1, 3, 1, C.blue2(0));
      p(1, -1, 1, 1, C.white(0));
      break;
    case "chong": // 虫
      p(0, -1, 3, 2, green);
      p(3, -1, 1, 1, green);
      break;
    case "ling": // 蛮铃
      p(0, -1, 3, 3, yellow);
      p(1, 2, 1, 1, C.red(0));
      break;
    case "huo": // 火焰
      p(0, 0, 3, 2, C.red(0));
      p(1, -2, 1, 2, C.orange(0));
      p(2, -1, 1, 1, yellow);
      break;
    case "dun": // 盾
      p(0, -2, 3, 4, beige);
      p(1, -2, 1, 4, BLACK);
      break;
    case "shu": // 卷轴
      p(1, -1, 3, 3, beige);
      p(0, -2, 1, 5, C.yellow2(0));
      break;
    case "shan": // 折扇
      p(0, -1, 4, 2, yellow);
      p(2, -1, 1, 2, C.yellow2(0));
      break;
    case "axe": // 大斧
      p(1, -2, 1, 6, yellow);
      p(2, -1, 2, 2, beige);
      break;
    case "gao": // 矿镐
      p(1, -2, 1, 6, yellow);
      p(0, -2, 3, 1, beige);
      p(0, -1, 1, 1, beige);
      break;
    case "shumiao": // 树苗
      p(1, -1, 1, 4, green);
      p(0, -2, 1, 1, green);
      p(2, -2, 1, 1, green);
      break;
    case "muyuan": // 木鸢
      p(1, -1, 2, 2, green);
      p(3, -1, 1, 1, green);
      p(0, -2, 1, 2, green);
      break;
    case "bagua": // 卦盘
      p(0, -2, 4, 4, C.white(0));
      p(1, -1, 1, 1, BLACK);
      p(2, 0, 1, 1, BLACK);
      break;
  }
}

export interface SigilOpts {
  /** 画面部(胡须),8px 以上头像都开 */
  face?: boolean;
  /** 全表情(发际/眉/眼/嘴/腮红),仅 d≥12 的大头像开 */
  full?: boolean;
  /** 画挂件(武器/法器),默认 false */
  prop?: boolean;
}

/**
 * 绘制纹章层,顺序:脸 → 帽(压住发际)→ 件。
 * 场上单位(r=6)只画帽;小头像加胡须;大头像(card/d≥12)加全表情与挂件。
 */
export function drawSigil(
  g: G,
  def: CharacterDef,
  cx: number,
  cy: number,
  r: number,
  opts: SigilOpts = {},
): void {
  const sigil = SIGILS[def.id];
  if (!sigil) return;
  if (opts.face) {
    drawFace(g, sigil.face ?? "none", sigil.mood ?? "young", cx, cy, r, def.color, opts.full === true);
  }
  drawHat(g, sigil.head, cx, cy, r, def.color);
  if (opts.prop && sigil.prop) drawProp(g, sigil.prop, cx, cy, r);
}
