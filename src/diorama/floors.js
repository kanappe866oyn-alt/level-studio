// (2026-12-04, docs chapter 61 stage 2) How many storeys a building walked inside has, and the heights they share.
//   floorsOf   the words first (「3階建て」「三階建ての」「平屋」; 「2階」「二階」 named → at least 2), else the kind's range
//              (buildingRules.js floors) from the seed; a kind without a range has one floor. At most 4.
//   FLOOR_H    one storey, slab top to slab top; SLAB its thickness (the floor above is the ceiling below: its underside
//              is at FLOOR_H - SLAB = 3.45 m, where the ceiling of chapter 59 hangs, above a jump's head 3.18 m)
import { BUILDING_RULES } from './buildingRules.js';

export const FLOOR_H = 3.75, SLAB = 0.3;
const NUM = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '１': 1, '２': 2, '３': 3, '４': 4, '５': 5 };
const num = s => NUM[s] ?? Number(s);
export function askedFloors(text = '') {
  const t = String(text || '');
  if (/平屋/.test(t)) return 1;
  const m = /([0-9０-９一二三四五]+)\s*階建/.exec(t);
  if (m) return Math.max(1, Math.min(4, num(m[1]) || 1));
  if (/[2２二]階|上の階|階段/.test(t)) return 2;
  return 0;
}
export function floorsOf({ building, text = '', rng }) {
  const asked = askedFloors(text);
  if (asked) return asked;
  const range = BUILDING_RULES[building]?.floors;
  return range ? rng.int(range[0], range[1]) : 1;
}
// (2026-12-09, docs chapter 69) a floor's name: 0 = 1階, 1 = 2階 …, -1 = 地下1階, -2 = 地下2階
export const floorName = f => (f < 0 ? `地下${-f}階` : `${f + 1}階`);
