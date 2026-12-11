import type { Mods } from "../../core/mods";
import type { CharacterDef, CharacterId, Star } from "../../core/types";
import { fazheng, ganning, guanping, liaohua, zhangbao } from "./heroes/tier1";
import {
  chengyu,
  diaochan,
  dongfeng,
  huangyueying,
  huatuo,
  hucheer,
  jiangwei,
  liubei,
  lusu,
  machao,
  mulu,
  panfeng,
  pangtong,
  shamoke,
  sunshangxiang,
  weiyan,
  xiahouyuan,
  xuchu,
  yuji,
} from "./heroes/tier2";
import {
  caoren,
  dengai,
  dianwei,
  guanlu,
  huangzhong,
  jiaxu,
  jushou,
  liru,
  luxun,
  mifuren,
  mizhu,
  simayi,
  tadun,
  taishici,
  xunyu,
  xushu,
  xuyou,
  zhangfei,
  zhangjiao,
  zhangliang,
  zhangxiu,
  zhaoyun,
  zhenmi,
  zuoci,
} from "./heroes/tier3";
import { guanyu, huanggai, lvbu, wuguotai, zhouyu, zhugeliang } from "./heroes/tier4";

/**
 * 54 武将总表（单点定义汇总）：每位武将的数据、光环、撞击特效、周期动作均在
 * `src/content/sanguo/heroes/tier*.ts` 内合并定义，此处保持原始 ROSTER 顺序并派生索引。
 */
export const ROSTER: CharacterDef[] = [
  guanping,
  huatuo,
  zhangfei,
  zhaoyun,
  huangzhong,
  machao,
  zhugeliang,
  liubei,
  liaohua,
  ganning,
  fazheng,
  weiyan,
  huangyueying,
  sunshangxiang,
  jiangwei,
  xuchu,
  pangtong,
  lusu,
  diaochan,
  simayi,
  taishici,
  liru,
  luxun,
  lvbu,
  mulu,
  shamoke,
  panfeng,
  zhangbao,
  zhangliang,
  jushou,
  xushu,
  mizhu,
  mifuren,
  zhouyu,
  jiaxu,
  tadun,
  yuji,
  zuoci,
  chengyu,
  xunyu,
  guanyu,
  huanggai,
  wuguotai,
  zhangxiu,
  zhenmi,
  dianwei,
  zhangjiao,
  caoren,
  dengai,
  dongfeng,
  xuyou,
  hucheer,
  xiahouyuan,
  guanlu,
];

/** 英雄光环(常驻,非撞击特效):从单点武将定义自动派生 */
export const AURAS: Partial<Record<CharacterId, (m: Mods, level: Star) => void>> = Object.fromEntries(
  ROSTER.flatMap((c) => (c.aura ? [[c.id, c.aura]] : [])),
) as Partial<Record<CharacterId, (m: Mods, level: Star) => void>>;

export const CHARACTER_BY_ID = Object.fromEntries(ROSTER.map((c) => [c.id, c])) as Record<
  CharacterId,
  CharacterDef
>;

/** 圆内字(美术方向 F1,2026-09-26 用户拍板):取名的末字(赵云→云、黄月英→英) */
export function heroGlyph(def: CharacterDef): string {
  return def.name.slice(-1);
}
