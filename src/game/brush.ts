import { shade } from "../content/sanguo/palette";

/**
 * 最小像素画布契约(兼容 Phaser.GameObjects.Graphics,同时允许 Vitest 在纯 Node 下光栅化校验)。
 */
export interface BrushGraphics {
  fillStyle(color: number, alpha?: number): unknown;
  fillRect(x: number, y: number, width: number, height: number): unknown;
}

export interface BrushBarOpts {
  /** 底轨墨色(缺省 0x090806 玄墨) */
  trackColor?: number;
  /** 底轨透明度(缺省 0.78) */
  trackAlpha?: number;
  /** 是否在起笔处向上顿出 1px 锋头(h>=3 默认开,紧凑双排条可关) */
  headPress?: boolean;
}

export interface BrushButtonOpts {
  /** 牌面实底色 */
  fill: number;
  fillAlpha?: number;
  /** 笔触主色(暗金/青蓝/朱红) */
  border: number;
  borderAlpha?: number;
  /** 主行动点(如"出征"):加重顿角与印章式双竖笔 */
  primary?: boolean;
  /** 紧凑小按钮(如 64×16"锁定"):中段让出上下文字净空 */
  compact?: boolean;
  /** 悬停/锁定激活态:墨色饱满分毫回填 */
  active?: boolean;
  /** 确定性微变种子:错开相邻按钮的按提与飞白位置,避免模板复制感且 60fps 零抖动 */
  seed?: number;
}

/**
 * 像素飞白墨迹计量条(血条 / 蓄力条)。
 *
 * 笔法拆为固定整数矩形段(零逐像素循环、零堆分配):
 * 起笔斜切藏锋 + 顿笔加厚 → 行笔中锋 + 腰部提锋收窄 → 收笔飞白分叉枯丝 + 矿物亮脊。
 */
export function drawBrushBar(
  g: BrushGraphics,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: number,
  opts: BrushBarOpts = {},
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.max(4, Math.round(w));
  const ih = Math.max(2, Math.round(h));
  const trackColor = opts.trackColor ?? 0x090806;
  const trackAlpha = opts.trackAlpha ?? 0.78;
  const headPress = opts.headPress ?? ih >= 3;

  // 行笔提锋窗口:中后段微收 1px,破除死板尺规矩形感
  const waist0 = Math.floor(iw * (ih >= 3 ? 0.56 : 0.64));
  const waist1 = Math.floor(iw * (ih >= 3 ? 0.74 : 0.78));

  // 1. 暗墨底槽(同样带斜起笔、腰部提笔与尾端枯墨,空血时也是笔迹而非黑框)
  const trackBodyEnd = Math.max(2, iw - 3);
  g.fillStyle(trackColor, trackAlpha);
  g.fillRect(ix, iy + 1, 1, ih - 1);
  g.fillRect(ix + 1, iy, trackBodyEnd - 1, ih - 1);
  const tw1 = Math.min(trackBodyEnd, waist0) - 1;
  if (tw1 > 0) g.fillRect(ix + 1, iy + ih - 1, tw1, 1);
  const wResume = Math.max(1, waist1);
  const tw2 = trackBodyEnd - wResume;
  if (tw2 > 0) g.fillRect(ix + wResume, iy + ih - 1, tw2, 1);

  if (iw >= 6) {
    g.fillStyle(trackColor, trackAlpha * 0.72);
    g.fillRect(ix + iw - 3, iy, 1, 1);
    g.fillRect(ix + iw - 1, iy, 1, 1);
    g.fillRect(ix + iw - 3, iy + ih - 1, 2, 1);
  }
  if (iw >= 8) {
    g.fillStyle(0x4a3d2a, 0.24);
    g.fillRect(ix + 2, iy + ih, iw - 6, 1);
  }

  // 2. 彩墨笔触填充(存活单位保底 1px,归零彻底不画)
  const clamped = ratio <= 0 ? 0 : ratio >= 1 ? 1 : ratio;
  if (clamped <= 0) return;
  const fillW = Math.max(1, Math.round(iw * clamped));

  if (fillW <= 3) {
    g.fillStyle(color, 1);
    g.fillRect(ix, iy + (fillW === 1 ? 1 : 0), fillW, fillW === 1 ? ih - 1 : ih);
    return;
  }

  const tailW = iw >= 14 && fillW >= 8 ? 4 : fillW >= 5 ? 2 : 0;
  const solidEnd = fillW - tailW;

  g.fillStyle(color, 1);
  // 起笔斜锋 + 顿笔
  g.fillRect(ix, iy + 1, 1, ih - 1);
  if (headPress) {
    g.fillRect(ix + 1, iy - 1, Math.min(3, solidEnd - 1), 1);
  }
  // 行笔中锋 + 提按下腹
  g.fillRect(ix + 1, iy, solidEnd - 1, ih - 1);
  const fw1 = Math.min(solidEnd, waist0) - 1;
  if (fw1 > 0) g.fillRect(ix + 1, iy + ih - 1, fw1, 1);
  const fw2 = solidEnd - wResume;
  if (fw2 > 0) g.fillRect(ix + wResume, iy + ih - 1, fw2, 1);

  // 收笔飞白:上下毫分叉、中路留空 + 断续飞白墨点
  const tx = ix + solidEnd;
  if (tailW === 4) {
    g.fillStyle(color, 0.95);
    g.fillRect(tx, iy, 2, 1);
    g.fillStyle(color, 0.68);
    g.fillRect(tx + 3, iy, 1, 1);
    if (ih >= 3) {
      g.fillStyle(color, 0.84);
      g.fillRect(tx, iy + 1, 1, 1);
    }
    g.fillStyle(color, 0.82);
    g.fillRect(tx, iy + ih - 1, 2, 1);
    g.fillStyle(color, 0.45);
    g.fillRect(tx + 2, iy + ih - 1, 1, 1);
  } else if (tailW === 2) {
    g.fillStyle(color, 0.92);
    g.fillRect(tx, iy, 1, ih - 1);
    g.fillStyle(color, 0.68);
    g.fillRect(tx + 1, iy + ih - 1, 1, 1);
  }

  // 中锋矿物亮脊
  if (solidEnd >= 6) {
    g.fillStyle(shade(color, 6), 0.42);
    g.fillRect(ix + 2, iy + (ih >= 3 ? 1 : 0), solidEnd - 4, 1);
  }
}

/**
 * 像素飞白笔触按钮框(刻版正交骨架 + 四笔按提顿折 + 对角飞白枯丝)。
 *
 * 与面板的刻版双线框共享正交矩形轮廓(不画弯曲弧线,避免与像素风打架),
 * 但用起顿粗细(2px→1px)与对角飞白区分"可击发的行动器物"与"静态容器"。
 * 中段严格限高在上下外沿 2px(紧凑态 1px)内,绝不侵入按钮 24px/12px 文字净空。
 */
export function drawBrushButton(
  g: BrushGraphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: BrushButtonOpts,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.max(16, Math.round(w));
  const ih = Math.max(12, Math.round(h));
  const compact = opts.compact ?? ih < 22;
  const primary = opts.primary ?? false;
  const active = opts.active ?? false;
  const c = opts.border;
  const a = opts.borderAlpha ?? 0.72;
  const s = Math.abs(Math.trunc(opts.seed ?? 0));
  const shiftA = (s * 5) % 7;
  const shiftB = ((s + 3) * 7) % 7;

  // 1. 切角漆底(内缩 1px,让外沿飞白断口直接透出沉底玄墨)
  g.fillStyle(opts.fill, opts.fillAlpha ?? 1);
  g.fillRect(ix + 1, iy + 1, iw - 2, ih - 2);

  // 2. 上横笔(左上起笔顿锋 → 中段提笔 → 右上飞白 → 右上横折顿角)
  const topPressW = Math.min(iw - 14, Math.floor(iw * (primary ? 0.52 : 0.4)) + shiftA);
  const feibaiTopX = Math.max(ix + topPressW + 2, ix + iw - (compact ? 13 : 22) - (shiftB >> 1));

  if (!compact) {
    // 左上起笔露锋 1px
    g.fillStyle(c, a * 0.55);
    g.fillRect(ix - 1, iy + 1, 1, 1);
  }
  g.fillStyle(c, a);
  g.fillRect(ix, iy, topPressW, 1);
  // 上横第二行加厚腹(紧凑按钮仅在左肩 6px 加厚,避开居中文字)
  const topBellyW = compact ? Math.min(5, topPressW - 1) : Math.max(4, Math.floor(topPressW * 0.78));
  g.fillStyle(c, a * (primary ? 0.92 : 0.78));
  g.fillRect(ix + 1, iy + 1, topBellyW, 1);

  // 上横中段 1px 提锋
  const topMidW = feibaiTopX - (ix + topPressW);
  if (topMidW > 0) {
    g.fillStyle(c, a * 0.9);
    g.fillRect(ix + topPressW, iy, topMidW, 1);
  }

  // 右上飞白段(feibaiTopX .. ix + iw - 4)
  const topRightKnotX = ix + iw - 4;
  drawHorizontalFeibai(g, feibaiTopX, topRightKnotX, iy, iy + 1, c, a, compact, active);

  // 右上横折顿角
  g.fillStyle(c, Math.min(1, a * 1.08));
  g.fillRect(topRightKnotX, iy, 4, 1);
  g.fillRect(ix + iw - 2, iy + 1, 2, compact ? 2 : 3);
  if (primary && !compact) {
    g.fillStyle(c, a * 0.65);
    g.fillRect(ix + iw - 2, iy - 1, 1, 1);
  }

  // 3. 下横笔(对角平衡:左下虚接飞白 → 中段渐按 → 右下重按顿收)
  const botY = iy + ih - 1;
  g.fillStyle(c, a);
  g.fillRect(ix, botY, 4, 1);
  g.fillRect(ix, iy + ih - (compact ? 3 : 4), 2, compact ? 2 : 3);

  const feibaiBotEnd = Math.min(ix + iw - 12, ix + (compact ? 14 : 23) + (shiftA >> 1));
  drawHorizontalFeibai(g, ix + 4, feibaiBotEnd, botY, botY - 1, c, a, compact, active);

  g.fillStyle(c, a);
  g.fillRect(feibaiBotEnd, botY, ix + iw - feibaiBotEnd, 1);

  const botPressW = compact ? 6 : Math.min(iw - 14, Math.floor(iw * (primary ? 0.56 : 0.44)) + shiftB);
  g.fillStyle(c, a * (primary ? 0.92 : 0.8));
  g.fillRect(ix + iw - 1 - botPressW, botY - 1, botPressW, 1);
  g.fillStyle(c, Math.min(1, a * 1.08));
  g.fillRect(ix + iw - 2, iy + ih - (compact ? 3 : 4), 2, compact ? 2 : 3);
  if (!compact) {
    g.fillStyle(c, a * 0.5);
    g.fillRect(ix + iw, botY - 1, 1, 1);
  }

  // 4. 左竖笔(上重 2px → 中段 1px → 下端枯墨细丝 + 单点 1px 气口接入左下角)
  const leftThickH = Math.max(3, Math.floor(ih * 0.44) + (shiftA % 3));
  const leftTailEnd = iy + ih - (compact ? 3 : 4);
  g.fillStyle(c, a);
  g.fillRect(ix, iy + 1, 2, Math.min(ih - 4, leftThickH));
  const leftThinTop = iy + 1 + leftThickH;
  const leftBreathY = compact ? leftTailEnd : Math.max(leftThinTop, leftTailEnd - 1);
  if (leftBreathY > leftThinTop) {
    const midH = Math.ceil((leftBreathY - leftThinTop) * 0.6);
    g.fillStyle(c, a * 0.84);
    g.fillRect(ix, leftThinTop, 1, midH);
    const dryH = leftBreathY - (leftThinTop + midH);
    if (dryH > 0) {
      g.fillStyle(c, a * (active ? 0.72 : 0.46));
      g.fillRect(ix, leftThinTop + midH, 1, dryH);
    }
  }
  if (active && leftTailEnd > leftBreathY) {
    g.fillStyle(c, a * 0.6);
    g.fillRect(ix, leftBreathY, 1, leftTailEnd - leftBreathY);
  }

  // 5. 右竖笔(上端横折后留 1px 气口 + 枯墨起丝 → 下半重按 2px 接入右下顿锋)
  const rightKnotBottom = iy + (compact ? 3 : 4);
  const rightStart = compact || active ? rightKnotBottom : rightKnotBottom + 1;
  const rightThickY = iy + Math.floor(ih * 0.46) - (shiftB % 2);
  if (rightThickY > rightStart) {
    const dryH = Math.max(1, Math.floor((rightThickY - rightStart) * 0.45));
    g.fillStyle(c, a * (active ? 0.72 : 0.48));
    g.fillRect(ix + iw - 1, rightStart, 1, dryH);
    const midH = rightThickY - (rightStart + dryH);
    if (midH > 0) {
      g.fillStyle(c, a * 0.84);
      g.fillRect(ix + iw - 1, rightStart + dryH, 1, midH);
    }
  }
  const rightBottomKnotTop = iy + ih - (compact ? 3 : 4);
  if (rightBottomKnotTop > Math.max(rightStart, rightThickY)) {
    const ry = Math.max(rightStart, rightThickY);
    g.fillStyle(c, a);
    g.fillRect(ix + iw - 2, ry, 2, rightBottomKnotTop - ry);
  }

  // 6. 顿角矿物提亮锋脊
  const hi = shade(c, 6);
  g.fillStyle(hi, a * 0.36);
  g.fillRect(ix + 2, iy, Math.min(8, Math.max(3, Math.floor(topPressW * 0.3))), 1);
  g.fillRect(
    ix + iw - 2 - Math.min(8, Math.max(3, Math.floor(botPressW * 0.3))),
    botY,
    Math.min(8, Math.max(3, Math.floor(botPressW * 0.3))),
    1,
  );

  // 7. 主行动点(出征):印章式双竖飞白内框(只走左右两侧,绝不画横线穿字)
  if (primary && !compact && ih >= 22) {
    drawSealVerticalStroke(g, ix + 5, iy + 4, ih - 8, c, a * (active ? 0.82 : 0.58), true);
    drawSealVerticalStroke(g, ix + iw - 7, iy + 4, ih - 8, c, a * (active ? 0.82 : 0.58), false);
  }
}

function drawHorizontalFeibai(
  g: BrushGraphics,
  x0: number,
  x1: number,
  outerY: number,
  innerY: number,
  color: number,
  alpha: number,
  compact: boolean,
  active: boolean,
): void {
  const span = x1 - x0;
  if (span <= 0) return;
  if (active) {
    // 激活态墨气回填,仅留 1px 呼吸断口
    g.fillStyle(color, alpha * 0.62);
    g.fillRect(x0, outerY, span, 1);
    if (span >= 4) {
      g.fillStyle(color, alpha * 0.92);
      g.fillRect(x0 + 1, outerY, Math.max(1, span - 3), 1);
    }
    return;
  }
  if (span <= 5 || compact) {
    // 紧凑按钮:枯墨细丝不断成虚线,仅在折角前留 1px 气口
    const w = Math.max(1, span - 1);
    g.fillStyle(color, alpha * 0.54);
    g.fillRect(x0, outerY, w, 1);
    return;
  }
  // 飞白非虚线:主毫气脉不断而墨色渐枯,副毫在内行分叉错落,仅收锋折角前留 1px 气口
  const leadW = Math.max(2, Math.floor(span * 0.58));
  g.fillStyle(color, alpha * 0.68);
  g.fillRect(x0, outerY, leadW, 1);
  const tailX = x0 + leadW + 1;
  const tailW = x1 - 1 - tailX;
  if (tailW > 0) {
    g.fillStyle(color, alpha * 0.48);
    g.fillRect(tailX, outerY, tailW, 1);
  }
  if (span >= 9) {
    g.fillStyle(color, alpha * 0.36);
    g.fillRect(x0 + 1, innerY, Math.min(4, leadW), 1);
    if (tailW >= 2) {
      g.fillStyle(color, alpha * 0.28);
      g.fillRect(tailX, innerY, Math.min(2, tailW), 1);
    }
  }
}

function drawSealVerticalStroke(
  g: BrushGraphics,
  x: number,
  y: number,
  h: number,
  color: number,
  alpha: number,
  leftSide: boolean,
): void {
  if (h < 8) return;
  // 起笔 2px 顿头 → 1px 中锋 → 1px 飞白断口 → 1px 尾点
  const stemX = leftSide ? x : x + 1;
  g.fillStyle(color, alpha);
  g.fillRect(x, y, 2, 3);
  const skipY = y + h - 4;
  if (skipY > y + 3) {
    g.fillStyle(color, alpha * 0.85);
    g.fillRect(stemX, y + 3, 1, skipY - (y + 3));
  }
  g.fillStyle(color, alpha * 0.72);
  g.fillRect(stemX, y + h - 2, 1, 2);
}
