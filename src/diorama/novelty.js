// (2026-12-09, docs chapter 70, E) Compared with the stages made before: a build that looks like one the person has
// already made is built again another way. Plain data and pure functions, so the editor, the tools and the tests use the
// same code; the archive itself is kept by core/stageMemory.js (localStorage, in the browser and in the exe).
//   stageFingerprint  a small number print of a built stage, read with the yardsticks that already exist:
//                     skeleton    the 12 x 12 picture of the walked floor (skeletonMeasure.js), as 144 letters
//                     rooms       the graph of rooms (plan.floorGraph: rooms, doors, depth from the entrance, dead ends,
//                                 floors), the numbers interiorMeasure.js / buildingMeasure.js read
//                     buildings   how many buildings stand, and where (a 3 x 3 picture of the stage's box)
//                     flow        the flow of play (keys, doors, switches: kinds and places, in order)
//                     look        the pieces of each look group (lookMeasure.js groupOf) and the colours (6 hues, lightness)
//                     It is never the stage itself: about 300 bytes.
//   stageSimilarity   how alike two prints are (0..1), the skeleton weighed most
//   stageCell         the print's cell on a few axes of difference (MAP-Elites, made small): how much of the box is
//                     walked, how many heights, how many buildings, the first kind of flow, the main hue
//   chooseNovel       the choice: among the builds that pass every check and keep what the first build kept of the
//                     request, an empty cell first, then the one least like the stages made before
// Nothing here changes a stage: a build is chosen among whole builds of generateDiorama.
import { stageFloor, skeletonSignature, skeletonSimilarity, SIG } from './skeletonMeasure.js';
import { groupOf, LOOK_GROUPS } from './lookMeasure.js';

export const PRINT_VERSION = 1;
// two prints this alike (or more) are "the same stage again" (calibrated in chapter 70 stage 1, output/novelty-*)
export const SAME_STAGE = 0.7;
const WEIGHTS = { skeleton: 0.35, rooms: 0.15, buildings: 0.15, flow: 0.1, look: 0.25 };
const BUILDING_KINDS = new Set(['building', 'landmark', 'entrance']);
const isDio = o => o?.role === 'diorama' && o.diorama;

// ---- the skeleton, as letters: '.' nothing, 'B' a building, a..h height class x part/most walked, upper = stacked
const encodeCell = c => {
  if (!c) return '.';
  if (c === 5) return 'B';
  const v = c % 100, h = Math.floor(v / 10), f = v % 10;
  const ch = String.fromCharCode(97 + Math.max(0, Math.min(3, h - 1)) * 2 + (f >= 2 ? 1 : 0));
  return c >= 100 ? ch.toUpperCase() : ch;
};
const decodeCell = ch => {
  if (ch === '.') return 0;
  if (ch === 'B') return 5;
  const low = ch.toLowerCase(), n = low.charCodeAt(0) - 97;
  return (Math.floor(n / 2) + 1) * 10 + (n % 2) + 1 + (ch !== low ? 100 : 0);
};
export const encodeSkeleton = grid => grid.map(encodeCell).join('');
export const decodeSkeleton = s => ({ grid: [...String(s || '').padEnd(SIG * SIG, '.')].slice(0, SIG * SIG).map(decodeCell) });

// ---- colours: hue (6 bins) and lightness of the parts, weighed by their size (capped, so the ground is not all)
function hexHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d < 0.06) return { h: -1, l };
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, l };
}
const r2 = v => Math.round(v * 100) / 100;

export function stageFingerprint(result) {
  const { objects = [], plan = {}, report = {} } = result || {};
  const floor = stageFloor({ objects, plan, nav: result?.nav || null });
  const sig = skeletonSignature(floor);
  const used = sig.grid.filter(Boolean);
  const heights = new Set(used.filter(c => c !== 5).map(c => Math.floor((c % 100) / 10)));
  // the rooms (indoor, buildings with grounds, towns: plan.floorGraph)
  let rooms = null;
  const fg = plan.floorGraph;
  if (fg?.rooms?.length) {
    const n = fg.rooms.length, nb = fg.rooms.map(() => new Set());
    for (const [a, b] of fg.doorPairs || []) if (a >= 0 && b >= 0 && a !== b && a < n && b < n) { nb[a].add(b); nb[b].add(a); }
    const start = Math.max(0, fg.rooms.findIndex(m => m.role === 'entrance' || m.role === 'spawn'));
    const steps = new Array(n).fill(Infinity); steps[start] = 0;
    const q = [start];
    for (let i = 0; i < q.length; i++) for (const j of nb[q[i]]) if (steps[j] === Infinity) { steps[j] = steps[q[i]] + 1; q.push(j); }
    rooms = { n, doors: (fg.doorPairs || []).length, depth: Math.max(0, ...steps.filter(Number.isFinite)), ends: nb.filter(s => s.size === 1).length, floors: fg.floors || 1 };
  }
  // the buildings, where they stand in the walked box (3 x 3)
  const b = sig.box;
  let place = 0, count = 0;
  const groups = Object.fromEntries(LOOK_GROUPS.map(g => [g, 0]));
  const hue = new Array(6).fill(0);
  let grey = 0, light = 0, weight = 0;
  for (const o of objects.filter(isDio)) {
    if (o.diorama.kind === 'marker') continue;
    if (BUILDING_KINDS.has(o.diorama.kind)) {
      count++;
      if (b) {
        const gx = Math.max(0, Math.min(2, Math.floor(((o.pos[0] / 2) - b.x0) / (b.w / 3)))), gz = Math.max(0, Math.min(2, Math.floor(((o.pos[2] / 2) - b.z0) / (b.d / 3))));
        place |= 1 << (gz * 3 + gx);
      }
    }
    const g = groupOf(o);
    if (g) groups[g]++;
    for (const p of o.diorama.parts || []) {
      const c = hexHsl(p.c);
      if (!c) continue;
      const w = Math.min(40, Math.max(0.05, (p.s?.[0] || 1) * (p.s?.[1] || 1) * (p.s?.[2] || 1)));
      weight += w; light += c.l * w;
      if (c.h < 0) grey += w; else hue[Math.floor(c.h / 60) % 6] += w;
    }
  }
  const steps = report.flow?.steps || [];
  return {
    v: PRINT_VERSION,
    mode: report.mode || plan.mode || null,
    layout: report.layout || null,
    skeleton: encodeSkeleton(sig.grid),
    fill: r2(used.length / (SIG * SIG)),
    levels: heights.size,
    rooms,
    buildings: { n: count, at: place },
    flow: { kinds: steps.map(s => s.kind).join('>'), places: steps.map(s => `${s.opener || ''}/${s.door || ''}`).join('>') },
    look: { groups, hue: hue.map(h => r2(weight ? h / weight : 0)), grey: r2(weight ? grey / weight : 0), light: r2(weight ? light / weight : 0) },
  };
}

// ---- how alike two prints are
const near = (a, b) => 1 - Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1);
const bits = n => { let c = 0; for (let x = n; x; x &= x - 1) c++; return c; };
function partsSimilarity(a, b) {
  const out = {};
  out.skeleton = skeletonSimilarity(decodeSkeleton(a.skeleton), decodeSkeleton(b.skeleton));
  out.rooms = !a.rooms && !b.rooms ? 1 : !a.rooms || !b.rooms ? 0
    : ['n', 'doors', 'depth', 'ends', 'floors'].reduce((s, k) => s + near(a.rooms[k] || 0, b.rooms[k] || 0), 0) / 5;
  const ba = a.buildings || { n: 0, at: 0 }, bb = b.buildings || { n: 0, at: 0 };
  const union = bits(ba.at | bb.at);
  out.buildings = !ba.n && !bb.n ? 1 : 0.5 * near(ba.n, bb.n) + 0.5 * (union ? bits(ba.at & bb.at) / union : 1);
  const fa = a.flow || {}, fb = b.flow || {};
  out.flow = (fa.kinds || '') !== (fb.kinds || '') ? 0 : !fa.kinds ? 1 : fa.places === fb.places ? 1 : 0.5;
  const ga = a.look?.groups || {}, gb = b.look?.groups || {};
  const ta = LOOK_GROUPS.reduce((s, g) => s + (ga[g] || 0), 0) || 1, tb = LOOK_GROUPS.reduce((s, g) => s + (gb[g] || 0), 0) || 1;
  const groupSim = 1 - LOOK_GROUPS.reduce((s, g) => s + Math.abs((ga[g] || 0) / ta - (gb[g] || 0) / tb), 0) / 2;
  const ha = [...(a.look?.hue || []), a.look?.grey || 0], hb = [...(b.look?.hue || []), b.look?.grey || 0];
  // Stored bins are rounded independently: their sum can be 0.99 or 1.01.
  // Compare normalized distributions, not their rounded total mass. Variation
  // distance also gives exactly 1 for an identical print (including no colour).
  const massA = ha.reduce((s,v)=>s+v,0), massB = hb.reduce((s,v)=>s+v,0);
  const hueSim = !massA && !massB ? 1 : !massA || !massB ? 0 : 1 - Math.min(1,
    Array.from({length:Math.max(ha.length,hb.length)},(_,i)=>Math.abs((ha[i]||0)/massA-(hb[i]||0)/massB)).reduce((s,v)=>s+v,0)/2);
  out.look = 0.4 * groupSim + 0.4 * hueSim + 0.2 * near((a.look?.light || 0) * 10, (b.look?.light || 0) * 10);
  return out;
}
export function stageSimilarity(a, b, { parts = false } = {}) {
  if (!a || !b || a.mode !== b.mode) return parts ? { total: 0 } : 0;
  const p = partsSimilarity(a, b);
  // (a part neither stage has, rooms or a flow, says nothing about them: it is left out, not counted as alike)
  const skip = { rooms: !a.rooms && !b.rooms, flow: !a.flow?.kinds && !b.flow?.kinds };
  const used = Object.entries(WEIGHTS).filter(([k]) => !skip[k]);
  const total = used.reduce((s, [k, w]) => s + w * p[k], 0) / used.reduce((s, [, w]) => s + w, 0);
  return parts ? { total, ...p } : total;
}

// ---- the cells (the axes of difference)
const bin = (v, cuts) => cuts.filter(c => v >= c).length;
export function stageCell(fp) {
  if (!fp) return '';
  const hue = fp.look?.hue || [];
  const main = (fp.look?.grey || 0) > Math.max(...hue, 0) ? 'g' : String(hue.indexOf(Math.max(...hue)));
  return [fp.mode, `f${bin(fp.fill, [0.3, 0.55])}`, `h${Math.min(3, fp.levels || 0)}`, `b${bin(fp.buildings?.n || 0, [1, 4])}`, `p${(fp.flow?.kinds || '-').split('>')[0] || '-'}`, `c${main}`].join('|');
}
export const AXES = [
  { id: 'f', label: '歩ける広さ' }, { id: 'h', label: '高さの段' }, { id: 'b', label: '建物の数' }, { id: 'p', label: '遊びの流れ' }, { id: 'c', label: '主な色' },
];

// the nearest stage made before (same mode), and how many of them share a print's cell
export function nearestPast(fp, archive = []) {
  let best = { sim: 0, at: -1 };
  archive.forEach((e, i) => { const s = stageSimilarity(fp, e.fp); if (s > best.sim) best = { sim: s, at: i }; });
  return best;
}
export const cellCount = (cell, archive = []) => archive.filter(e => e.cell === cell).length;

// Choose among the builds (the first is the one made as before): only a build that passes every check and keeps at least
// what the first kept of the request (`score`, fidelityScore) may take its place; an empty cell first, then the least alike.
export function chooseNovel(candidates, archive) {
  const [first] = candidates;
  const fit = candidates.filter(c => c === first || (c.ok && c.score >= first.score));
  const rank = c => [cellCount(c.cell, archive) ? 1 : 0, c.near.sim];
  return fit.reduce((best, c) => { const [a, b] = rank(c), [x, y] = rank(best); return a < x || (a === x && b < y - 1e-9) ? c : best; }, first);
}

// The line on the result card (one line, only when the build was changed)
export function noveltyLine(n) {
  if (!n?.changed) return '';
  const was = Math.round(n.before * 100), now = Math.round(n.after * 100);
  return `前に作ったステージと似ていたので、組み方を変えました（似ている度 ${was}% → ${now}%）`;
}
