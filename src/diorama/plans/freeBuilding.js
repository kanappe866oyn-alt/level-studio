// Stage 4 (2026-11-16): the outside of one building, walked round and entered by its front door (free mode).
//   manor  — 洋館・お屋敷の外観: a two-storey house with a pitched roof in a walled garden; through the gate, up the drive
//            and in by the front door to the hall and its wings.
//   campus — 学校の校舎と校庭: a school building with a flat roof and a clock, the schoolyard, the school gate; in by the
//            entrance (昇降口) to the hall.
// The building is a shell: walls block, the doorway is open, the roof is looks only (no collider), so the overview shows
// the outside and the walk goes in. Its own check: from the gate one can walk in through the door to the hall.
//
// (2026-12-02, docs chapter 60 stage 3) put together from parts. A composition (配置) says where the building, its wings
// and the grounds' parts go: six for the school (校庭が横・校庭が前・L字・2棟と渡り廊下・コの字・校舎が前で校庭が奥) and six
// for the house (正面の庭・両翼・L字と横の庭・裏庭・横長と2つの庭・小さな館と果樹園). Each part has its own choices
// (the yard: a track or a football pitch, which play equipment and where, a gym, a pool; the garden: beds, roses, an
// orchard, a parterre, a pond with a gazebo, a hedge maze, a greenhouse). The first build draws the composition from its
// seed; each press of 「別の配置で作る」 takes the first build's composition + the press number (`first`: the first build's
// plan.variant), so the five builds of one sentence are five compositions. The front door always faces the gate, on a
// straight line from it (the walk from the gate goes straight in). No coordinates come from the AI.
import { building, lamp, tree, bench, planter, shade } from '../kit.js';
import { hashString } from '../rng.js';
import { flatIsland, terrainPiece } from './fpsMore.js';
import { basementOf } from '../vertical.js';
import { gate } from './freeMore.js';
import { statueFountain, slide, swing, jungleGym, seesaw } from '../kitParts.js';
import { pond } from '../kitMore.js';
import { SCENERY } from '../contents.js';
import { createRng } from '../rng.js';
import { planIndoorGraph } from './indoorGraph.js';
import { layoutSpineIn, addUpperFloors } from '../spineLayout.js';
import { roomGraph, rewriteGraph, layoutGraph } from '../floorGraph.js';
import { FLOOR_H, SLAB, askedFloors } from '../floors.js';

const W = 72, D = 52, GATE_Z = D / 2 - 5, X_IN = 31, Z_BACK = -21;
const FH = FLOOR_H; // (2026-12-04, docs chapter 61) one storey as inside (3.6 m before)

function windowsOn(k, theme, { x0, x1, z0, z1, floors, fh, style, door, band = theme.wall[0] }) {
  const glass = theme.mood === 'night' ? theme.glow : '#3f5a6e', m = theme.mood === 'night' ? { m: 'glow' } : undefined;
  for (let f = 0; f < floors; f++) {
    const y = f * fh + fh * 0.55;
    for (let x = x0 + 2; x <= x1 - 2; x += style === 'campus' ? 2.4 : 3.2) {
      if (f === 0 && Math.abs(x - door) < 2.2) continue;
      k.box([x, y, z1 + 0.22], style === 'campus' ? [1.9, 1.2, 0.08] : [1.0, 1.6, 0.08], glass, m);
      k.box([x, y, z0 - 0.22], style === 'campus' ? [1.9, 1.2, 0.08] : [1.0, 1.6, 0.08], glass, m);
    }
    for (let z = z0 + 2; z <= z1 - 2; z += 3.2) for (const x of [x0 - 0.22, x1 + 0.22]) k.box([x, y, z], [0.08, style === 'campus' ? 1.2 : 1.6, style === 'campus' ? 1.9 : 1.0], glass, m);
    if (f > 0) k.box([(x0 + x1) / 2, f * fh, z1 + 0.2], [x1 - x0 + 0.2, 0.18, 0.12], shade(band, 0.85));
  }
}

const MANOR_ROOFS = ['#4a5566', '#6a3a32', '#3e4650', '#5a4638'];
const MANOR_WALLS = ['#e6dcc6', '#d4c4a8', '#c9bfb2', '#b89a82'];

// ---- rectangles ----
const rect = (x0, z0, x1, z1) => ({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) });
const cxOf = r => (r.x0 + r.x1) / 2, czOf = r => (r.z0 + r.z1) / 2, wOf = r => r.x1 - r.x0, dOf = r => r.z1 - r.z0;
const grow = (r, m) => rect(r.x0 - m, r.z0 - m, r.x1 + m, r.z1 + m);
const inside = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- the compositions (配置) ----
// Each returns the building (main: the block one walks into, its door on its front face, +z; annexes: closed blocks
// joined to it; bridges: a corridor on pillars between two blocks) and where the grounds' parts go.
const CAMPUS = {
  // 校庭が横：the long building at the back on one side, the yard beside it, the gym behind the yard
  side: lr => {
    const BW = lr.pick([26, 30, 34]), x0 = -X_IN + lr.range(0, 2), z0 = Z_BACK + lr.range(0, 3);
    const main = rect(x0, z0, x0 + BW, z0 + 12);
    const yard = rect(main.x1 + 3, -8, X_IN, GATE_Z - 3);
    const gym = X_IN - main.x1 - 4 >= 10 ? rect(main.x1 + 4, Z_BACK, Math.min(X_IN, main.x1 + 20), Z_BACK + 9) : null;
    return { main, door: cxOf(main) + lr.pick([-6, 0, 6]), yard, gym, name: '校庭が横' };
  },
  // 校庭が前：a wide building across the back, the yard between it and the gate, the gym on the front corner
  front: lr => {
    const BW = lr.pick([36, 40, 44]), cx = lr.range(-3, 3);
    const main = rect(cx - BW / 2, Z_BACK, cx + BW / 2, Z_BACK + 11);
    const gymW = lr.pick([12, 14]);
    const gym = rect(X_IN - gymW, main.z1 + 5, X_IN, main.z1 + 15);
    const yard = rect(-X_IN + 2, main.z1 + 5, gym.x0 - 3, GATE_Z - 3);
    return { main, door: clamp(cx + lr.pick([-8, 0, 8]), gym.x0 - 30, gym.x0 - 6), yard, gym, name: '校庭が前' };
  },
  // L字：the building across the middle with a wing going back from one end; the yard behind it, the gym beside the wing
  ell: lr => {
    const cx = lr.pick([-6, -2]), main = rect(cx - 14, -4, cx + 14, 8);
    const wing = rect(main.x1 - 12, Z_BACK, main.x1, main.z0);
    const gz = lr.pick([-14, -10]);
    return { main, annexes: [wing], door: cxOf(main) + lr.pick([-6, 0, 6]), yard: rect(-X_IN + 1, Z_BACK + 1, wing.x0 - 4, main.z0 - 4), gym: rect(main.x1 + 4, gz, X_IN, gz + 12), name: 'L字の校舎' };
  },
  // 2棟と渡り廊下：a long block across the back and a block one walks into in front of it, joined by a corridor on
  // pillars; the yard on the front corner beside them, flower beds before the front block
  rows: lr => {
    const back = rect(-X_IN + 1, Z_BACK, lr.pick([18, 22]), Z_BACK + 10);
    const main = rect(-X_IN + 3, -5, lr.pick([6, 10]), 7);
    const bx = clamp(cxOf(main) + lr.pick([-8, 8]), main.x0 + 3, main.x1 - 3);
    return { main, annexes: [back], bridges: [rect(bx - 1.6, back.z1, bx + 1.6, main.z0)], door: main.x0 + lr.pick([8, 14, wOf(main) - 8]), yard: rect(main.x1 + 4, back.z1 + 4, X_IN, GATE_Z - 3), gym: null, beds: rect(-X_IN + 1, main.z1 + 4, main.x1, GATE_Z - 2), name: '2棟と渡り廊下' };
  },
  // コの字：the building near the gate on one side with a wing going back from each end, a court of beds between them,
  // the yard on the other side
  court: lr => {
    const main = rect(-X_IN + 3, 4, lr.pick([0, 4]), 16);
    const wings = [rect(main.x0, Z_BACK + lr.pick([1, 4]), main.x0 + 10, main.z0), rect(main.x1 - 10, Z_BACK + lr.pick([1, 4]), main.x1, main.z0)];
    return { main, annexes: wings, door: cxOf(main) + lr.pick([-4, 0, 4]), yard: rect(main.x1 + 5, Z_BACK + 1, X_IN, GATE_Z - 3), gym: null, beds: rect(main.x0 + 12, Math.max(wings[0].z0, wings[1].z0) + 1, main.x1 - 12, main.z0 - 1), name: 'コの字の校舎' };
  },
  // 校舎が前で校庭が奥：the building near the gate, the gym beside it, the yard behind both with a pool in its corner
  behind: lr => {
    const x0 = lr.pick([-4, 0]), main = rect(x0, 1, x0 + lr.pick([26, 28]), 13);
    const gym = rect(-X_IN, lr.pick([0, 3]), -X_IN + 14, 0);
    gym.z1 = gym.z0 + 11;
    const pool = rect(-X_IN + 1, Z_BACK + 1, -X_IN + 13, Z_BACK + 9);
    return { main, door: cxOf(main) + lr.pick([-6, 0, 6]), yard: rect(pool.x1 + 4, Z_BACK + 1, X_IN - 1, -5), gym, pool, name: '校舎が前で校庭が奥' };
  },
};
const MANOR = {
  // 正面の庭：the house at the back, a straight drive with hedges, a fountain beside it, the front lawns a garden
  front: lr => {
    const BW = lr.pick([22, 26, 30]), bx = lr.pick([-10, -6, 0, 6, 10]), z0 = Z_BACK + lr.range(0, 4);
    const main = rect(bx - BW / 2, z0, bx + BW / 2, z0 + 14);
    return { main, door: bx + lr.pick([0, -4, 4]), fountain: lr.pick([1, -1]), driveHedge: true, front: lr.pick(['beds', 'roses', 'orchard']), tower: lr.pick([1, -1]), name: '正面の庭' };
  },
  // 両翼：the house with a wing forward on each end; two fountains in the court between them, parterres in front
  wings: lr => {
    const BW = lr.pick([22, 26]), cx = lr.range(-4, 4), reach = lr.pick([-2, 1]);
    const main = rect(cx - BW / 2, Z_BACK, cx + BW / 2, Z_BACK + 13);
    return { main, annexes: [rect(main.x0 - 8, Z_BACK, main.x0, reach), rect(main.x1, Z_BACK, main.x1 + 8, reach)], door: cx, twinFountains: true, front: 'parterre', tower: 0, name: '両翼の館' };
  },
  // L字と横の庭：the house on one side with a wing forward, on the other side a garden with a pond and a gazebo
  ell: lr => {
    const x0 = lr.pick([-2, 2]), main = rect(x0, Z_BACK, x0 + lr.pick([20, 24]), Z_BACK + 13);
    const wing = rect(main.x1 - 8, main.z1, main.x1, main.z1 + lr.pick([8, 11]));
    return { main, annexes: [wing], door: main.x0 + 6, side: rect(-X_IN + 1, Z_BACK + 1, main.x0 - 5, GATE_Z - 3), front: 'lawn', tower: -1, name: 'L字の館と横の庭' };
  },
  // 裏庭：the house forward, near the gate; behind it the big garden (a hedge maze, a fountain, a greenhouse)
  back: lr => {
    const BW = lr.pick([24, 28]), cx = lr.range(-6, 6);
    const main = rect(cx - BW / 2, -7, cx + BW / 2, 6);
    return { main, door: cx + lr.pick([-4, 0, 4]), back: rect(-X_IN + 1, Z_BACK, X_IN - 1, main.z0 - 4), front: 'roses', tower: lr.pick([1, -1]), name: '裏庭のある館' };
  },
  // 奥に長い館と左右の庭：a narrow house running back from the drive, a tower at its back; a pond and a gazebo on one side,
  // a parterre on the other
  deep: lr => {
    const cx = lr.range(-3, 3), main = rect(cx - 8, Z_BACK, cx + 8, lr.pick([6, 9]));
    return { main, door: cx, pondSide: lr.pick([1, -1]), front: 'parterre', tower: 'back', name: '奥に長い館と左右の庭' };
  },
  // 小さな館と果樹園：a small house near the gate on one side; an orchard behind, a greenhouse and a kitchen garden beside
  small: lr => {
    const x0 = lr.pick([-29, -26]), main = rect(x0, 2, x0 + lr.pick([16, 18]), 14);
    return { main, door: cxOf(main), orchard: rect(-X_IN + 2, Z_BACK + 1, X_IN - 1, -4), greenhouse: rect(main.x1 + 5, 2, main.x1 + 17, 10), kitchen: rect(main.x1 + 20, 1, X_IN - 1, GATE_Z - 4), front: 'lawn', tower: 1, name: '小さな館と果樹園' };
  },
};
export const CAMPUS_COMPOSITIONS = Object.keys(CAMPUS);
export const MANOR_COMPOSITIONS = Object.keys(MANOR);

// the composition of this build: the first build's own draw (from its seed), a press the first build's + the press
// number (all five builds of a sentence differ); without the first build (a tool), the seed's draw + the press number
function chooseComposition(list, lr, vary, first) {
  const at = first ? list.indexOf(first) : -1;
  if (vary && at >= 0) return list[(at + vary) % list.length];
  const drawn = lr.int(0, list.length - 1);
  return list[(drawn + (vary || 0)) % list.length];
}

// ---- parts ----
// a closed block joined to the building (looks and a solid; nobody walks in)
function annex(k, theme, b, { floors, style, wall, roof, old }) {
  const H = floors * FH, w = wOf(b), d = dOf(b), cx = cxOf(b), cz = czOf(b);
  k.solid([cx, H / 2, cz], [w, H, d], wall);
  windowsOn(k, theme, { ...b, floors, fh: FH, style, door: 1e9, band: wall });
  if (style === 'campus') {
    k.box([cx, H + 0.2, cz], [w + 0.4, 0.4, d + 0.4], shade(wall, 0.85));
    k.box([cx, H + 0.7, b.z1 + 0.1], [w + 0.4, 0.6, 0.15], shade(wall, 0.9));
  } else k.part('gable', [cx, H + 2.2, cz], d > w ? [d + 1, 4.4, w + 1.2] : [w + 1, 4.4, d + 1.2], old ? shade(roof, 0.85) : roof, d > w ? { ry: Math.PI / 2 } : {});
}
// a corridor on pillars between two blocks, at the first floor (walked under)
function bridge(k, theme, b, wall) {
  const cx = cxOf(b), d = dOf(b);
  k.box([cx, FH + 1.3, czOf(b)], [wOf(b), 2.6, d + 0.4], wall);
  k.box([cx, FH + 2.8, czOf(b)], [wOf(b) + 0.4, 0.3, d + 0.6], shade(wall, 0.8));
  for (let z = b.z0 + 1; z <= b.z1 - 1 + 0.01; z += Math.max(2, (d - 2) / Math.max(1, Math.round((d - 2) / 3)))) for (const s of [-1, 1]) k.solid([cx + s * (wOf(b) / 2 - 0.25), FH / 2, z], [0.35, FH, 0.35], shade(wall, 0.9));
  for (const s of [-1, 1]) k.box([cx + s * (wOf(b) / 2 + 0.05), FH + 1.4, czOf(b)], [0.08, 1.0, d - 0.6], theme.mood === 'night' ? theme.glow : '#3f5a6e', theme.mood === 'night' ? { m: 'glow' } : undefined);
  k.tags?.add('bridge_corridor');
}
// the gym: a closed hall with a vaulted roof, its long side along the longer side of its plot
function gymHall(k, theme, wall, r) {
  const along = dOf(r) > wOf(r), L = along ? dOf(r) : wOf(r), Dp = along ? wOf(r) : dOf(r);
  k.at(cxOf(r), 0, czOf(r), along ? Math.PI / 2 : 0, kk => {
    kk.solid([0, 3.2, 0], [L, 6.4, Dp], shade(wall, 0.95));
    kk.part('cyl', [0, 6.4, 0], [Dp, L, 3.2], theme.roof[0], { rz: Math.PI / 2, seg: 16 });
    for (let x = -L / 2 + 2; x <= L / 2 - 2; x += 2.6) for (const s of [-1, 1]) kk.box([x, 4.6, s * (Dp / 2 + 0.05)], [1.6, 1.2, 0.08], '#4f6f88');
    kk.box([0, 1.4, Dp / 2 + 0.05], [3, 2.8, 0.1], shade(theme.wood, 0.6));
  });
  k.tags?.add('gym');
}
// a school pool: a deck, the water, lane ropes and a fence round it (walked round)
function pool(k, theme, r) {
  const cx = cxOf(r), cz = czOf(r), w = wOf(r), d = dOf(r);
  const deck = k.box([cx, 0.05, cz], [w, 0.1, d], '#d8d4cc'); deck.pat = 0;
  k.box([cx, 0.12, cz], [w - 2, 0.05, d - 2.4], theme.water || '#4fb8e0', { m: 'water' });
  for (let i = 1; i < 5; i++) k.box([cx, 0.16, r.z0 + 1.2 + i * (d - 2.4) / 5], [w - 2.2, 0.04, 0.08], i % 2 ? '#e8344e' : '#ffffff');
  for (const [p, s] of [[[cx, 0.75, r.z0], [w, 1.5, 0.08]], [[cx, 0.75, r.z1], [w, 1.5, 0.08]], [[r.x0, 0.75, cz], [0.08, 1.5, d]], [[r.x1, 0.75, cz], [0.08, 1.5, d]]]) k.solid(p, s, theme.metal, { m: 'glass' });
  k.tags?.add('pool');
}
// football goals at both ends of a pitch (with its lines)
function pitch(k, theme, r) {
  const cx = cxOf(r), cz = czOf(r), w = wOf(r) - 3, d = dOf(r) - 3;
  const line = (p, s) => { const b = k.box(p, s, '#f4f0e6'); b.pat = 0; };
  for (const s of [-1, 1]) { line([cx, 0.03, cz + s * d / 2], [w, 0.03, 0.16]); line([cx + s * w / 2, 0.03, cz], [0.16, 0.03, d]); }
  line([cx, 0.03, cz], [0.16, 0.03, d]);
  for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; line([cx + Math.cos(t) * 3, 0.03, cz + Math.sin(t) * 3], [0.8, 0.03, 0.16]); }
  for (const s of [-1, 1]) k.at(cx + s * (w / 2 - 0.6), 0, cz, s > 0 ? -Math.PI / 2 : Math.PI / 2, kk => {
    for (const x of [-1.8, 1.8]) kk.cyl([x, 1.1, 0], [0.1, 2.2, 0.1], '#ffffff');
    kk.cyl([0, 2.2, 0], [0.1, 3.7, 0.1], '#ffffff', { rz: Math.PI / 2 });
    kk.box([0, 1.1, -0.9], [3.6, 2.2, 0.03], '#e8e8e8', { m: 'glass' });
    kk.collider([0, 1.1, -0.5], [3.8, 2.2, 1.0], false);
  });
  k.tags?.add('football');
}
function track(k, r) {
  const cx = cxOf(r), cz = czOf(r), rx = wOf(r) / 2 - 1.5, rz = dOf(r) / 2 - 1.5;
  for (const f of [1, 0.85]) for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 2; const s = k.box([cx + Math.cos(t) * rx * f, 0.03, cz + Math.sin(t) * rz * f], [1.4 * f, 0.03, 0.18], '#f4f0e6', { ry: -t - Math.PI / 2 }); s.pat = 0; }
  k.tags?.add('track');
}
const EQUIPMENT = {
  bars: { w: 4.4, build: (k, t) => SCENERY.bars.build(k, t) },
  slide: { w: 5, build: (k, t, r) => slide(k, t, r) },
  swing: { w: 4.6, build: (k, t, r) => swing(k, t, r) },
  jungle_gym: { w: 4.6, build: (k, t, r) => jungleGym(k, t, r) },
  seesaw: { w: 4, build: (k, t, r) => seesaw(k, t, r) },
};
const EQUIPMENT_WORDS = { bars: /鉄棒/, slide: /すべり台|滑り台|すべりだい/, swing: /ブランコ|ぶらんこ/, jungle_gym: /ジャングルジム/, seesaw: /シーソー/ };
// a pavilion in the garden: six columns under a pointed roof (walked into)
function gazebo(k, theme, x, z, wall) {
  k.at(x, 0, z, 0, kk => {
    const f = kk.cyl([0, 0.06, 0], [4.6, 0.12, 4.6], shade(wall, 0.9), { seg: 6 }); f.pat = 0;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; kk.solid([Math.cos(a) * 2, 1.4, Math.sin(a) * 2], [0.25, 2.8, 0.25], '#f2efe8'); }
    kk.part('cone', [0, 3.5, 0], [5.4, 1.6, 5.4], shade(theme.roof[0], 0.9), { seg: 6 });
  });
  k.tags?.add('gazebo');
}
// a glasshouse: a glass hall with a glass gable roof on a low brick base
function greenhouse(k, theme, r) {
  const cx = cxOf(r), cz = czOf(r), w = wOf(r), d = dOf(r);
  k.solid([cx, 0.3, cz], [w, 0.6, d], '#a8604a');
  k.solid([cx, 1.7, cz], [w - 0.2, 2.2, d - 0.2], '#cfe8e0', { m: 'glass' });
  k.part('gable', [cx, 3.6, cz], [w, 1.6, d], '#d8f0e8', { m: 'glass' });
  for (let x = r.x0; x <= r.x1 + 0.01; x += w / 4) k.box([x, 1.9, r.z1 + 0.02], [0.1, 2.6, 0.06], '#f4f4f0');
  k.tags?.add('greenhouse');
}
// a parterre: low clipped hedges round square beds of flowers, paths between
function parterre(k, theme, r, rng) {
  const hedge = shade(theme.foliage?.[0] || '#4f7a3a', 0.85);
  const n = Math.max(1, Math.floor(wOf(r) / 6)), m = Math.max(1, Math.floor(dOf(r) / 6));
  const sx = wOf(r) / n, sz = dOf(r) / m;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const x = r.x0 + sx * (i + 0.5), z = r.z0 + sz * (j + 0.5), a = sx - 2.2, b = sz - 2.2;
    if (a < 2 || b < 2) continue;
    for (const s of [-1, 1]) { k.solid([x, 0.35, z + s * b / 2], [a, 0.7, 0.5], hedge, { m: 'leaf' }); k.solid([x + s * a / 2, 0.35, z], [0.5, 0.7, b], hedge, { m: 'leaf' }); }
    k.at(x, 0, z, (i + j) % 2 ? Math.PI / 2 : 0, kk => planter(kk, theme, rng, Math.min(a, b) - 1, 1.0));
  }
  k.tags?.add('parterre');
}
// a small hedge maze: rings of tall hedges with a gap in each, turning round (walked through)
function hedgeMaze(k, theme, r) {
  const hedge = shade(theme.foliage?.[2] || '#3f6a32', 0.9), cx = cxOf(r), cz = czOf(r);
  const rings = Math.min(3, Math.floor(Math.min(wOf(r), dOf(r)) / 4.4));
  for (let i = 1; i <= rings; i++) {
    const a = wOf(r) / 2 - (rings - i) * 2.2, b = dOf(r) / 2 - (rings - i) * 2.2, gap = 1.4;
    const sides = [[[cx, cz - b], [2 * a, 0.6], 'x'], [[cx + a, cz], [0.6, 2 * b], 'z'], [[cx, cz + b], [2 * a, 0.6], 'x'], [[cx - a, cz], [0.6, 2 * b], 'z']];
    const open = (i * 2 + 1) % 4;
    sides.forEach(([[x, z], [sx, sz], ax], s) => {
      if (s !== open) { k.solid([x, 0.9, z], [sx, 1.8, sz], hedge, { m: 'leaf' }); return; }
      const L = ax === 'x' ? sx : sz, half = (L - gap * 2) / 2;
      for (const t of [-1, 1]) { const off = t * (gap + half / 2); k.solid(ax === 'x' ? [x + off, 0.9, z] : [x, 0.9, z + off], ax === 'x' ? [half, 1.8, sz] : [sx, 1.8, half], hedge, { m: 'leaf' }); }
    });
  }
  k.tags?.add('hedge_maze');
}

function planGrounds(stage, { rng: layoutRng, vary = 0, text = '', first = null, contents = null, vertical = null } = {}, kind) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const campus = kind === 'campus';
  const map = flatIsland(8);
  // (2026-11-26, docs chapter 50) the manor's own looks from the sentence: 「丘の上」 raises the base, 「古い」 adds ivy and dead trees
  const hill = !campus && /丘|高台|山の上|山の中腹|崖の上/.test(text);
  const old = !campus && /古い|古びた|古ぼけ|廃|朽ち|苔|蔦|ツタ|荒れ|寂れ|さびれ|幽霊|ホラー|不気味/.test(text);
  // (2026-12-09, docs chapter 69) a basement under the building (地下室・地下2階): the words or the AI's names only
  const basementN = basementOf(vertical || []);
  const compId = chooseComposition(campus ? CAMPUS_COMPOSITIONS : MANOR_COMPOSITIONS, lr, vary, first?.comp);
  const C = (campus ? CAMPUS : MANOR)[compId](lr);
  // (2026-12-04, docs chapter 61 stage 3) the building on 4 m cells (its inside is laid out on them): the main block's
  // width and depth to whole cells (3 cells deep at least), the blocks joined to it on the same cells
  const G = 4;
  {
    const m = C.main, w = Math.max(4, Math.round(wOf(m) / G)) * G, d = Math.max(3, Math.round(dOf(m) / G)) * G;
    // (with a basement the building stands on the ground's 2 m cells, so the pit dug under it is its outline)
    const r0 = v => (basementN ? 2 * Math.round(v / 2) : Math.round(v));
    C.main = rect(r0(m.x0), r0(m.z0), r0(m.x0) + w, r0(m.z0) + d);
    const snap = v => C.main.x0 + Math.round((v - C.main.x0) / G) * G, snapZ = v => C.main.z0 + Math.round((v - C.main.z0) / G) * G;
    C.annexes = (C.annexes || []).map(a => rect(snap(a.x0), snapZ(a.z0), snap(a.x1), snapZ(a.z1))).filter(a => wOf(a) >= G && dOf(a) >= G);
  }
  const { main } = C;
  // the blocks one walks into: the main block and the ones joined to it along a whole cell or more; the rest stay closed
  // (touching or, after the snap, overlapping it: a block that overlaps is joined too, never a closed block in its rooms)
  const ovx = (a, b = main) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), ovz = (a, b = main) => Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  const touching = (a, b = main) => (ovx(a, b) >= 0 && ovz(a, b) >= G) || (ovz(a, b) >= 0 && ovx(a, b) >= G);
  // (2026-12-22, docs chapter 94) a corridor between two blocks (2棟と渡り廊下) is walked through: one 4 m cell wide on the
  // main block's cells, from the main block's back to the block behind it, which is walked into too (before, a corridor
  // on pillars ran into the closed block, a wall from inside)
  const links = [];
  for (const b of C.bridges || []) {
    const back = C.annexes.find(a => a.z1 <= main.z0 && ovx(a) >= G);
    if (!back) continue;
    const lo = Math.max(main.x0, back.x0), hi = Math.min(main.x1, back.x1) - G;
    const cx0 = clamp(main.x0 + Math.floor((cxOf(b) - main.x0) / G) * G, lo + G, hi - G);
    if (main.z0 - back.z1 >= G && cx0 >= lo && cx0 <= hi) links.push({ ...rect(cx0, back.z1, cx0 + G, main.z0), to: back });
  }
  const bridges = (C.bridges || []).filter((_, i) => !links[i]);
  const linked = links.map(l => l.to);
  const joined = C.annexes.filter(a => touching(a) || linked.includes(a)), annexes = C.annexes.filter(a => !joined.includes(a));
  const floors = askedFloors(text) || (campus ? lr.pick([2, 3, 3]) : lr.pick([2, 2, 3]));
  const { x0, x1, z0, z1 } = main, BW = wOf(main), BD = dOf(main), bx = cxOf(main), bz = czOf(main);
  // (the door in the middle of a cell of the front, not the end cells)
  const door = x0 + (clamp(Math.floor((C.door - x0) / G), 1, Math.round(BW / G) - 2) + 0.5) * G;
  const gateX = door;
  // (2026-11-26, docs chapter 51) the house's own roof and walls, not the world's; 「白い」「赤い屋根」… are kept
  const houseRoof = campus ? theme.roof[0] : /赤い屋根|赤屋根/.test(text) ? '#8a3a2e' : /青い屋根/.test(text) ? '#3e5a7a' : /黒い屋根/.test(text) ? '#2e3036' : MANOR_ROOFS[hashString(`roof|${text}`) % MANOR_ROOFS.length];
  const houseWall = campus ? theme.wall[0] : /白い|白亜|真っ白/.test(text) ? '#f1ede4' : /レンガ|煉瓦|赤い(洋館|お屋敷|屋敷)/.test(text) ? '#a8604a' : MANOR_WALLS[hashString(`wall|${text}`) % MANOR_WALLS.length];
  const wall = old ? shade(houseWall, 0.82) : houseWall;
  // the grounds' surfaces: the drive from the gate to the door, the forecourt, the lawns (house) or the yard (school)
  const drive = rect(door - 2, z1, door + 2, GATE_Z + 1);
  map.rect(drive.x0, drive.z0, drive.x1, drive.z1, { h: 0, s: 'path' }, c => !!c);
  map.rect(x0 - 1, z1, x1 + 1, z1 + 3, { h: 0, s: 'plaza' }, c => !!c);
  if (!campus) { map.rect(-W / 2 + 4, Z_BACK, drive.x0, GATE_Z - 1, { h: 0, s: 'grass' }, c => !!c); map.rect(drive.x1, Z_BACK, W / 2 - 4, GATE_Z - 1, { h: 0, s: 'grass' }, c => !!c); map.rect(drive.x0, z1 + 3, drive.x1, GATE_Z + 1, { h: 0, s: 'path' }, c => !!c); }
  if (C.yard) map.rect(C.yard.x0, C.yard.z0, C.yard.x1, C.yard.z1, { h: 0, s: 'ground' }, c => !!c);
  if (C.beds) map.rect(C.beds.x0, C.beds.z0, C.beds.x1, C.beds.z1, { h: 0, s: 'grass' }, c => !!c);
  // (with a basement the ground is drawn once the inside is laid out: the pit under the building is dug first)
  if (!basementN) terrainPiece(stage, map, campus ? '校庭と敷地' : '洋館の庭と敷地', hill ? { baseY: -12 } : {});
  // places taken (trees and the rest keep off them)
  const taken = [grow(main, 2.5), ...C.annexes.map(a => grow(a, 2.5)), ...bridges.map(b => grow(b, 1.5)), ...links.map(b => grow(b, 1.5)), rect(drive.x0 - 2, z1, drive.x1 + 2, GATE_Z + 2), rect(x0 - 1, z1, x1 + 1, z1 + 4)];
  const free = (x, z, m = 0) => Math.abs(x) < W / 2 - 6 && z > -D / 2 + 4 && z < GATE_Z - 1.5 && (Math.abs(x / (W / 2)) ** 8 + Math.abs(z / (D / 2)) ** 8 < 0.8) && taken.every(r => !inside(grow(r, m), x, z));
  const tower = C.tower ?? 0;
  const blocks = [main, ...joined, ...links];
  // the inside, on the blocks' cells (cell 0,0 at the footprint's corner): a school a corridor along the back of the main
  // block with its rooms in front, along the middle of each wing; a house its rooms round the hall (floorGraph.js) on the
  // outline. The front door opens into the entrance (昇降口・玄関) on the door's cell.
  const ox = Math.min(...blocks.map(b => b.x0)), oz = Math.min(...blocks.map(b => b.z0));
  const cellsIn = b => { const out = []; for (let c = Math.round((b.x0 - ox) / G); c < Math.round((b.x1 - ox) / G); c++) for (let r = Math.round((b.z0 - oz) / G); r < Math.round((b.z1 - oz) / G); r++) out.push([c, r]); return out; };
  const cells = new Set(blocks.flatMap(cellsIn).map(([c, r]) => `${c},${r}`));
  const mc0 = Math.round((x0 - ox) / G), mc1 = Math.round((x1 - ox) / G) - 1, mr0 = Math.round((z0 - oz) / G), mr1 = Math.round((z1 - oz) / G) - 1;
  const dc = Math.floor((door - ox) / G);
  const insideKind = campus ? 'school' : 'house';
  const ir = createRng(hashString(`inside|${lr.int(0, 1e9)}|${vary}`));
  let fp = null;
  if (campus) {
    const arms = [{ cells: Array.from({ length: mc1 - mc0 + 1 }, (_, i) => [mc0 + i, mr0]), normals: [[0, 1]], dir: [1, 0], depth: Math.min(2, mr1 - mr0) }];
    for (const l of links) {
      // the corridor through the link (no rooms beside it), then along the front of the block behind, its rooms behind it
      const lc = Math.round((l.x0 - ox) / G), lr0 = Math.round((l.z0 - oz) / G), lr1 = Math.round((l.z1 - oz) / G) - 1;
      arms.push({ cells: Array.from({ length: lr1 - lr0 + 1 }, (_, i) => [lc, lr1 - i]), normals: [], dir: [0, -1], depth: 1 });
      const b = l.to, bc0 = Math.round((b.x0 - ox) / G), bc1 = Math.round((b.x1 - ox) / G) - 1, br0 = Math.round((b.z0 - oz) / G), br1 = Math.round((b.z1 - oz) / G) - 1;
      // (the block behind holds the special rooms: 図書室・音楽室・理科室 …, buildingRules.js `special`)
      arms.push({ cells: Array.from({ length: bc1 - bc0 + 1 }, (_, i) => [bc0 + i, br1]), normals: [[0, -1]], dir: [1, 0], depth: Math.max(1, Math.min(2, br1 - br0)), special: true });
    }
    for (const b of joined) {
      if (linked.includes(b)) continue;
      const bc0 = Math.round((b.x0 - ox) / G), bc1 = Math.round((b.x1 - ox) / G) - 1, br0 = Math.round((b.z0 - oz) / G), br1 = Math.round((b.z1 - oz) / G) - 1;
      const mid = Math.floor((bc0 + bc1) / 2);
      if (b.z1 === main.z0) arms.push({ cells: Array.from({ length: br1 - br0 + 1 }, (_, i) => [mid, br1 - i]), normals: [[-1, 0], [1, 0]], dir: [0, -1], depth: Math.max(1, Math.min(2, Math.floor((bc1 - bc0) / 2))) });
      else if (b.z0 === main.z1) arms.push({ cells: Array.from({ length: br1 - br0 + 1 }, (_, i) => [mid, br0 + i]), normals: [[-1, 0], [1, 0]], dir: [0, 1], depth: Math.max(1, Math.min(2, Math.floor((bc1 - bc0) / 2))) });
    }
    fp = layoutSpineIn({ building: insideKind, contents, rng: ir, floors, cells, arms, entrance: Array.from({ length: mr1 - mr0 }, (_, i) => [dc, mr0 + 1 + i]), outDoor: { c: dc, r: mr1, dir: 's' }, ...(basementN ? { basement: basementN } : {}) });
  }
  if (!fp) {
    const cs = [...cells].map(k2 => k2.split(',').map(Number));
    const given = { mask: cells, c0: Math.min(...cs.map(x => x[0])), r0: Math.min(...cs.map(x => x[1])), cols: Math.max(...cs.map(x => x[0])) + 1, rows: Math.max(...cs.map(x => x[1])) + 1, door: [dc, mr1] };
    const g = rewriteGraph(roomGraph({ contents, text, free: true, rng: ir, stairs: floors > 1 || basementN > 0 }), ir);
    const laid = layoutGraph(g, ir, { given });
    fp = laid && (floors > 1 || basementN) ? addUpperFloors(laid, 'house', floors, ir, basementN) : laid;
    if (fp) fp.outDoor = { c: dc, r: mr1, dir: 's' };
  }
  // (2026-12-09, docs chapter 69) the pit under the building down to its lowest floor (the cellar's cells), then the ground
  if (basementN) {
    const lowN = fp?.lower?.length || 0;
    if (lowN) for (const m of fp.lower[0].rooms) for (const [c, r] of m.cells) map.rect(ox + c * G, oz + r * G, ox + (c + 1) * G, oz + (r + 1) * G, { h: -lowN * FLOOR_H, s: m.role === 'corridor' ? 'path' : 'plaza', noRail: true }, c2 => !!c2);
    terrainPiece(stage, map, campus ? '校庭と敷地' : '洋館の庭と敷地', { baseY: Math.min(hill ? -12 : -3, -lowN * FLOOR_H - 1.5) });
  }
  // (the walls stand as many storeys as the inside got: a house whose stairs found no place is one storey high)
  const floorsBuilt = fp?.floors || 1;
  const H = floorsBuilt * FLOOR_H - SLAB; // the walls' top (the roof's underside)
  // the building
  stage.piece(campus ? '校舎' : '洋館', 'landmark', k => {
    for (const a of annexes) annex(k, theme, a, { floors: floorsBuilt, style: campus ? 'campus' : 'manor', wall, roof: houseRoof, old });
    for (const b of bridges) bridge(k, theme, b, wall);
    // the doorway: a porch and a frame
    k.box([door, 2.9, z1 + 0.25], [3.2, 0.4, 0.3], shade(wall, 0.8));
    if (campus) {
      k.box([door, 3.4, z1 + 1.4], [6, 0.25, 3], shade(wall, 0.85));
      k.box([door, 4.1, z1 + 0.3], [3, 0.6, 0.1], '#ffffff'); k.box([door, 4.1, z1 + 0.36], [2.4, 0.16, 0.04], '#2f5a8a');
      k.tags?.add('school');
    } else {
      for (const s of [-1, 1]) k.cyl([door + s * 1.6, 1.8, z1 + 1.6], [0.4, 3.6, 0.4], shade(wall, 1.1), { seg: 10 });
      k.box([door, 3.75, z1 + 1.2], [4.2, 0.3, 3], shade(wall, 0.85));
      // an old house: ivy up the front and the sides
      if (old) {
        const ivy = shade(theme.foliage?.[2] || '#3f5f2a', 0.75);
        for (let i = 0; i < 7; i++) {
          const x = lr.range(x0 + 1, x1 - 1), h = lr.range(2, H * 0.85);
          if (Math.abs(x - door) < 2.4) continue;
          k.box([x, h / 2, z1 + 0.26], [lr.range(0.7, 1.6), h, 0.1], ivy, { m: 'leaf' });
        }
        for (const x of [x0 - 0.26, x1 + 0.26]) for (let i = 0; i < 2; i++) { const h = lr.range(2, H * 0.8); k.box([x, h / 2, lr.range(z0 + 1, z1 - 1)], [0.1, h, lr.range(0.8, 1.6)], ivy, { m: 'leaf' }); }
        k.tags?.add('ivy');
      }
      k.tags?.add('manor');
    }
    k.tags?.add('house');
  }, { label: campus ? `校舎（外観・昇降口から入れる・${C.name}）` : `洋館（外観・玄関から入れる・${C.name}）` });
  // (2026-12-04, docs chapter 61 stage 3) the roof: its own piece (the editor's 「見る階」 takes it off with the floors above);
  // a flat roof with a parapet and a clock over the entrance (school), a gable on each block with chimneys and a tower
  // above the roof (house)
  stage.piece('屋根', 'landmark', k => {
    for (const b of blocks) {
      const cx = cxOf(b), cz = czOf(b), w = wOf(b), d = dOf(b);
      k.box([cx, H + SLAB / 2, cz], [w + 0.4, SLAB, d + 0.4], shade(wall, 0.85));
      if (campus) for (const [p, sz] of [[[cx, H + SLAB + 0.3, b.z0 - 0.1], [w + 0.4, 0.6, 0.15]], [[cx, H + SLAB + 0.3, b.z1 + 0.1], [w + 0.4, 0.6, 0.15]], [[b.x0 - 0.1, H + SLAB + 0.3, cz], [0.15, 0.6, d + 0.4]], [[b.x1 + 0.1, H + SLAB + 0.3, cz], [0.15, 0.6, d + 0.4]]]) k.box(p, sz, shade(wall, 0.9));
      else k.part('gable', [cx, H + SLAB + 2.2, cz], d > w ? [d + 1.2, 4.4, w + 1] : [w + 1, 4.4, d + 1.2], old ? shade(houseRoof, 0.85) : houseRoof, d > w ? { ry: Math.PI / 2 } : {});
    }
    if (campus) {
      k.box([door, H + SLAB + 2, z1 - 1.6], [4, 4, 3.2], wall);
      k.cyl([door, H + SLAB + 2.4, z1 + 0.02], [2.4, 0.14, 2.4], '#f8f2e2', { rx: Math.PI / 2 });
      k.box([door, H + SLAB + 2.8, z1 + 0.12], [0.1, 0.9, 0.05], '#2a2a2a'); k.box([door + 0.3, H + SLAB + 2.4, z1 + 0.12], [0.7, 0.08, 0.05], '#2a2a2a');
    } else {
      for (const x of [x0 + 4, x1 - 4]) k.box([x, H + SLAB + 3.2, bz - 1], [1.2, 3, 1.2], shade(wall, 0.75));
      // a tower: on a front corner, or in the middle of the back, standing on the roof (nothing inside the rooms)
      if (tower) {
        const [tx, tz] = tower === 'back' ? [bx, z0 + 2] : [tower > 0 ? x1 - 2 : x0 + 2, z1 - 2];
        k.box([tx, H + SLAB + 1.5, tz], [4, 3, 4], shade(wall, 0.95));
        k.part('cone', [tx, H + SLAB + 3 + 2.6, tz], [5, 5.2, 5], old ? shade(houseRoof, 0.85) : houseRoof, { seg: 8 });
      }
    }
  }, { label: '屋根', roof: true });
  const districts = [];
  // the school's gym and pool
  if (C.gym) {
    taken.push(grow(C.gym, 2));
    stage.piece('体育館', 'building', k => gymHall(k, theme, wall, C.gym), { label: '体育館' });
    const front = dOf(C.gym) > wOf(C.gym) ? [C.gym.x0 - 2, 0, czOf(C.gym)] : [cxOf(C.gym), 0, C.gym.z1 + 2];
    districts.push({ id: 'gym', name: '体育館', p: front });
  }
  if (C.pool) {
    taken.push(grow(C.pool, 1.5));
    stage.piece('プール', 'dressing', k => pool(k, theme, C.pool), { label: 'プール' });
    districts.push({ id: 'pool', name: 'プール', p: [C.pool.x0 - 1.6, 0, czOf(C.pool)] });
  }
  const spawn = [gateX, 0, GATE_Z + 2];
  const inner = planIndoorGraph(stage, { rng: ir, contents, free: true, vary, text, inside: { fp, origin: [ox, oz], start: spawn, outerWall: wall } });
  // the gate
  stage.piece(campus ? '校門' : '門', 'entrance', k => { gate(k, theme, gateX, GATE_Z, 0); k.marker('spawn', [gateX, 0, GATE_Z + 2], campus ? '校門' : '門'); }, { label: campus ? '校門' : '門' });
  taken.push(rect(gateX - 5, GATE_Z - 3, gateX + 5, GATE_Z + 3));
  // the grounds
  let yardKind = null, equipment = [], gardenParts = [];
  if (campus) stage.piece('校庭', 'dressing', k => {
    const y = C.yard;
    taken.push(y);
    // the yard: a running track or a football pitch (a big yard); the play equipment in a row along one edge
    yardKind = wOf(y) >= 26 && dOf(y) >= 16 && lr.chance(0.5) ? 'pitch' : 'track';
    const edge = lr.pick(['back', 'side']);
    const asked = Object.keys(EQUIPMENT).filter(id => EQUIPMENT_WORDS[id].test(text));
    const rest = lr.shuffle(Object.keys(EQUIPMENT).filter(id => !asked.includes(id)));
    equipment = [...asked, ...rest].slice(0, Math.max(asked.length, lr.pick([2, 3, 4])));
    // the field keeps clear of the row of equipment
    const row = edge === 'back' ? rect(y.x0, y.z0, y.x1, y.z0 + 3.4) : rect(y.x1 - 3.4, y.z0, y.x1, y.z1);
    const field = edge === 'back' ? rect(y.x0, row.z1 + 0.6, y.x1, y.z1) : rect(y.x0, y.z0, row.x0 - 0.6, y.z1);
    if (yardKind === 'pitch') pitch(k, theme, field); else track(k, field);
    // (in a row from one end, stepping over the drive where the row crosses it)
    const L = edge === 'back' ? wOf(row) : dOf(row), start = edge === 'back' ? row.x0 : row.z0;
    let at = 2.5;
    const placed = [];
    for (const id of equipment) {
      const e = EQUIPMENT[id];
      let c = start + at + e.w / 2;
      if (edge === 'back' && Math.abs(c - door) < e.w / 2 + 3) { at = door + 3 - start; c = start + at + e.w / 2; }
      if (at + e.w > L - 1) continue;
      if (edge === 'back') k.at(c, 0, czOf(row), 0, kk => e.build(kk, theme, rng));
      else k.at(cxOf(row), 0, c, Math.PI / 2, kk => e.build(kk, theme, rng));
      placed.push(id);
      at += e.w + 1.4;
    }
    equipment = placed;
    // the flag pole on a corner of the yard
    const fx = edge === 'back' ? y.x1 - 1.5 : y.x0 + 1.5, fz = y.z1 - 1.5;
    k.cyl([fx, 4, fz], [0.12, 8, 0.12], theme.metal);
    k.box([fx + 0.7, 7.3, fz], [1.4, 0.9, 0.05], '#ffffff'); k.cyl([fx + 0.7, 7.3, fz + 0.02], [0.5, 0.04, 0.5], '#c8382a', { rx: Math.PI / 2 });
    // a court of flower beds (the court between the wings, the beds before the front block)
    if (C.beds) {
      taken.push(C.beds);
      for (let x = C.beds.x0 + 2; x < C.beds.x1 - 2; x += 4.5) for (let z = C.beds.z0 + 1.5; z < C.beds.z1 - 1; z += 3.5) if (Math.abs(x - door) > 3.5) k.at(x, 0, z, 0, kk => planter(kk, theme, rng, 2.8, 1.0));
    }
    // cherry trees along the yard's edges and the front fence
    const sakura = theme.tree === 'sakura' ? 'sakura' : lr.pick(['sakura', theme.tree]);
    for (let x = -W / 2 + 4; x < W / 2 - 4; x += 5) if (Math.abs(x - gateX) > 5) k.at(x, 0, GATE_Z + 1.2, 0, kk => tree(kk, theme, rng, sakura, 0.8));
    for (let z = y.z0 + 1; z <= y.z1 - 1; z += 4.5) for (const x of [y.x0 - 1.6, y.x1 + 1.6]) if (free(x, z, 0) && Math.abs(x) < W / 2 - 6) k.at(x, 0, z, 0, kk => tree(kk, theme, rng, sakura, 0.85));
    for (let x = x0 + 2; x < x1 - 2; x += 6) if (Math.abs(x - door) > 4 && free(x, z1 + 5.5)) k.at(x, 0, z1 + 5.5, 0, kk => tree(kk, theme, rng, 'sakura', 0.9));
    k.tags?.add('schoolyard');
    for (const s of [-1, 1]) k.at(door + s * 2.6, 0, z1 + 3, 0, kk => lamp(kk, theme));
  }, { label: '校庭' });
  else stage.piece('庭園', 'dressing', k => {
    const hedge = shade(theme.foliage?.[0] || '#4f7a3a', 0.9);
    const dead = old ? 'dead' : theme.tree;
    const treeAt = (x, z, kinds = ['round', theme.tree, 'cypress'], s = [0.8, 1.15]) => k.at(x, 0, z, lr.range(0, 6.28), kk => tree(kk, theme, rng, old && lr.chance(0.5) ? dead : lr.pick(kinds), lr.range(s[0], s[1])));
    const fountainAt = (fx, fz, benches = true) => {
      k.at(fx, 0, fz, 0, kk => statueFountain(kk, theme));
      taken.push(rect(fx - 4.5, fz - 4.5, fx + 4.5, fz + 4.5));
      // benches round it, facing it (none on the drive's side, where one walks in)
      if (benches) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const bxp = fx + Math.sin(a) * 4, bzp = fz + Math.cos(a) * 4; if (Math.abs(bxp - door) > 3.5) k.at(bxp, 0, bzp, a + Math.PI, kk => bench(kk, theme)); }
      gardenParts.push('fountain');
    };
    // (2026-11-26, docs chapter 50) hedges along the drive (the drive runs straight to the door)
    if (C.driveHedge) for (const s of [-1, 1]) for (let z = z1 + 5; z < GATE_Z - 3; z += 2.2) if (!(s === C.fountain && Math.abs(z - (z1 + GATE_Z) / 2) < 2.5)) k.solid([door + s * 4.2, 0.45, z], [0.9, 0.9, 1.8], hedge, { m: 'leaf' });
    if (C.driveHedge) taken.push(rect(door - 5, z1 + 4, door + 5, GATE_Z - 2));
    if (C.fountain) fountainAt(door + C.fountain * 10, (z1 + GATE_Z) / 2);
    if (C.twinFountains) { const fz = (z1 + Math.max(...C.annexes.map(a => a.z1))) / 2; for (const s of [-1, 1]) fountainAt(door + s * 7, fz, false); }
    // the side garden: a pond and a gazebo, roses round them
    if (C.side) {
      const r = C.side, px = cxOf(r), pz = r.z0 + 7;
      k.at(px, 0, pz, 0, kk => pond(kk, theme, rng, 4));
      gazebo(k, theme, px, r.z1 - 6, wall);
      taken.push(rect(px - 5.5, pz - 5.5, px + 5.5, pz + 5.5), rect(px - 3.5, r.z1 - 9.5, px + 3.5, r.z1 - 2.5));
      for (let z = pz + 6.5; z < r.z1 - 10; z += 3.4) for (const s of [-1, 1]) k.at(px + s * 4, 0, z, 0, kk => planter(kk, theme, rng, 2.4, 1.2));
      taken.push(rect(px - 6, pz + 5.5, px + 6, r.z1 - 9.5));
      gardenParts.push('pond', 'gazebo');
    }
    // the back garden: a hedge maze on one side, a fountain in the middle, a greenhouse on the other
    if (C.back) {
      const r = C.back, s = lr.pick([1, -1]);
      const maze = s > 0 ? rect(r.x0 + 1, r.z0 + 1, r.x0 + 15, r.z1 - 0.5) : rect(r.x1 - 15, r.z0 + 1, r.x1 - 1, r.z1 - 0.5);
      hedgeMaze(k, theme, maze);
      const gh = s > 0 ? rect(r.x1 - 13, r.z0 + 2, r.x1 - 2, r.z0 + 9) : rect(r.x0 + 2, r.z0 + 2, r.x0 + 13, r.z0 + 9);
      greenhouse(k, theme, gh);
      taken.push(grow(maze, 1.5), grow(gh, 1.5));
      fountainAt(clamp(bx, maze.x1 + 6, maze.x1 + 30), czOf(r), true);
      gardenParts.push('hedge_maze', 'greenhouse');
    }
    // the narrow house: a pond and a gazebo on one side of it, a parterre on the other
    if (C.pondSide) {
      const s = C.pondSide, sideOf = t => (t > 0 ? rect(x1 + 4, Z_BACK + 1, X_IN - 2, GATE_Z - 3) : rect(-X_IN + 2, Z_BACK + 1, x0 - 4, GATE_Z - 3));
      const pr = sideOf(s), px = cxOf(pr), pz = pr.z0 + 8;
      k.at(px, 0, pz, 0, kk => pond(kk, theme, rng, 4.2));
      gazebo(k, theme, px, pz + 12, wall);
      taken.push(rect(px - 6, pz - 6, px + 6, pz + 6), rect(px - 3.5, pz + 8.5, px + 3.5, pz + 15.5));
      const other = sideOf(-s), par = rect(other.x0, other.z0 + 2, other.x1, other.z1 - 2);
      if (wOf(par) > 7) { parterre(k, theme, par, rng); taken.push(par); gardenParts.push('parterre'); }
      gardenParts.push('pond', 'gazebo');
    }
    // the small house: an orchard, a greenhouse and a kitchen garden
    if (C.orchard) {
      for (let x = C.orchard.x0 + 2; x < C.orchard.x1 - 1; x += 4.2) for (let z = C.orchard.z0 + 2; z < C.orchard.z1 - 1; z += 4.2) k.at(x + lr.range(-0.4, 0.4), 0, z + lr.range(-0.4, 0.4), 0, kk => tree(kk, theme, rng, old && lr.chance(0.35) ? dead : 'round', 0.8));
      greenhouse(k, theme, C.greenhouse);
      for (let z = C.kitchen.z0 + 1.5; z < C.kitchen.z1 - 1; z += 2.6) k.at(cxOf(C.kitchen), 0, z, 0, kk => planter(kk, theme, rng, Math.min(8, wOf(C.kitchen) - 2), 1.0));
      taken.push(C.orchard, grow(C.greenhouse, 1.5), C.kitchen);
      fountainAt(door + 8, (z1 + GATE_Z) / 2 + 2, false);
      gardenParts.push('orchard', 'greenhouse', 'kitchen_garden');
    }
    // the front lawns: a parterre (both sides of the drive) or the garden of the first composition (beds, roses, orchard)
    if (C.front === 'parterre' && !C.pondSide) {
      const zTop = Math.max(z1, ...annexes.map(a => a.z1)) + 4;
      for (const r of [rect(-X_IN + 4, zTop, door - 4.5, GATE_Z - 3), rect(door + 4.5, zTop, X_IN - 4, GATE_Z - 3)]) if (wOf(r) > 7 && dOf(r) > 7) { parterre(k, theme, r, rng); taken.push(r); }
      gardenParts.push('parterre');
    }
    // the rest of the grounds: the front lawns' garden and trees round the house, on a 4.5 m grid kept off what is taken
    let i = 0;
    // (the grid's corner moves with every build, so a press does not put the trees on the same spots)
    const ox = lr.range(0, 4.5), oz = lr.range(0, 4.5);
    for (let z = -D / 2 + 3 + oz; z < GATE_Z - 1; z += 4.5) for (let x = -W / 2 + 4 + ox; x < W / 2 - 5; x += 4.5) {
      const jx = x + lr.range(-0.8, 0.8), jz = z + lr.range(-0.6, 0.6);
      if (!free(jx, jz)) continue;
      i++;
      const front = jz > z1 + 3;
      if (!front || C.front === 'parterre') { treeAt(jx, jz); continue; }
      // an open lawn: a tree here and there
      if (C.front === 'lawn') { if (i % 3 === 0) treeAt(jx, jz, ['round', theme.tree], [0.9, 1.2]); continue; }
      if (C.front === 'orchard') { k.at(jx, 0, jz, 0, kk => tree(kk, theme, rng, old && lr.chance(0.35) ? dead : 'round', 0.85)); continue; }
      if (C.front === 'roses') {
        if (i % 3 === 0) k.solid([jx, 0.55, jz], [2.6, 1.1, 0.9], shade(theme.foliage?.[1] || '#5f8a3a', 0.85), { m: 'leaf' });
        else k.at(jx, 0, jz, (i % 2) * Math.PI / 2, kk => planter(kk, theme, rng, 2.4, 1.2));
        continue;
      }
      // beds: flower beds in rows, a trimmed tree at every fourth spot
      if (i % 4 === 0) k.at(jx, 0, jz, 0, kk => tree(kk, theme, rng, old && lr.chance(0.5) ? dead : 'cypress', 0.9));
      else k.at(x, 0, z, 0, kk => planter(kk, theme, rng, 2.8, 1.0));
    }
    k.tags?.add('garden');
    for (const s of [-1, 1]) k.at(door + s * 2.6, 0, z1 + 3, 0, kk => lamp(kk, theme));
  }, { label: `庭園（${C.name}）` });
  // trees on the school's free ground (the corners the composition left), and a few houses beyond the walls
  if (campus) stage.piece('校庭のまわりの木', 'dressing', k => {
    const ox = lr.range(0, 5), oz = lr.range(0, 5);
    for (let z = -D / 2 + 4 + oz; z < GATE_Z - 3; z += 5) for (let x = -W / 2 + 5 + ox; x < W / 2 - 5; x += 5) if (free(x, z, 1)) k.at(x + lr.range(-0.6, 0.6), 0, z + lr.range(-0.6, 0.6), 0, kk => tree(kk, theme, rng, lr.pick(['round', theme.tree]), lr.range(0.75, 1.0)));
  }, { label: '校庭のまわりの木' });
  stage.piece('まわりの家', 'dressing', k => {
    const spots = [[-W / 2 + 6, GATE_Z - 4], [W / 2 - 6, GATE_Z - 4], [-W / 2 + 6, GATE_Z - 13], [W / 2 - 6, GATE_Z - 13], [-W / 2 + 6, -D / 2 + 8], [W / 2 - 6, -D / 2 + 8]];
    let n = 0;
    for (const [x, z] of spots) if (n < 2 && taken.every(r => !inside(grow(r, 3.5), x, z))) { k.at(x, 0, z, 0, kk => building(kk, theme, rng, { w: 5, d: 5, floors: 1 })); n++; }
  }, { label: 'まわりの家' });
  const hall = [door, 0, z1 - 2];
  if (campus) districts.push({ id: 'yard', name: '校庭', p: [cxOf(C.yard), 0, czOf(C.yard)] });
  else {
    const g = C.side ? [cxOf(C.side), 0, C.side.z1 - 3] : C.back ? [cxOf(C.back) + (bx > 0 ? -8 : 8), 0, C.back.z1 - 1] : C.orchard ? [C.greenhouse.x0 - 2, 0, czOf(C.greenhouse)] : C.pondSide ? [C.pondSide > 0 ? x1 + 3 : x0 - 3, 0, z1 - 2] : C.twinFountains ? [door + 3.5, 0, (z1 + Math.max(...C.annexes.map(a => a.z1))) / 2] : [door + (C.fountain ? -C.fountain : 1) * 7, 0, (z1 + GATE_Z) / 2];
    districts.push({ id: 'garden', name: '庭園', p: g });
    if (C.fountain) districts.push({ id: 'fountain', name: '噴水', p: [door + C.fountain * 6.5, 0, (z1 + GATE_Z) / 2] });
  }
  const yardWords = { track: 'トラック', pitch: 'サッカーのゴール' };
  const eqWords = { bars: '鉄棒', slide: 'すべり台', swing: 'ブランコ', jungle_gym: 'ジャングルジム', seesaw: 'シーソー' };
  const gardenWords = { lawn: '芝生の庭', beds: '花壇の庭', roses: 'バラの庭', orchard: '果樹の庭', parterre: '生け垣で囲んだ花壇', pond: '池', gazebo: 'あずまや', hedge_maze: '生け垣の迷路', greenhouse: '温室', kitchen_garden: '菜園', fountain: '噴水' };
  const gardenSay = [...new Set([...(C.front && C.front !== 'parterre' && !C.orchard ? [C.front] : []), ...gardenParts])].map(g => gardenWords[g]).filter(Boolean);
  return {
    map,
    // flat grounds round one building (as the indoor types): the levels check asks for one walkable height
    minLevels: 1,
    // (the landmark's top: above the front wall over the door, the clock (school) or the roof's ridge (house))
    anchors: { spawn, goal: inner.hall || hall, landmarkTop: [door, H + SLAB + (campus ? 2.4 : 3), campus ? z1 - 1.6 : bz] },
    districts: [{ id: 'gate', name: campus ? '校門' : '門', p: spawn }, { id: 'door', name: campus ? '昇降口' : '玄関', p: [door, 0, z1 + 2] }, ...inner.districts, ...districts],
    // (stage 3) the inside's own data (rooms on every floor, doors, stairs): the likeness yardstick reads it
    floorGraph: inner.floorGraph,
    variant: { comp: compId, building: `${Math.round(bx)},${door}`, wings: joined.length, floors: floorsBuilt, inside: inner.variant?.rules || '', ...(campus ? { yard: yardKind, equipment } : { garden: `${compId}:${C.front || ''}`, fountain: C.fountain || 0, tower, hill, old, parts: gardenParts }) },
    story: campus
      ? `${C.name}の学校。校門から校舎へ。昇降口から中に入ると廊下と教室があります。校庭には${yardWords[yardKind]}と${equipment.map(e => eqWords[e]).join('・') || '遊具'}${C.gym ? '、そばに体育館' : ''}${C.pool ? 'とプール' : ''}${bridges.length || links.length ? '。2つの校舎は渡り廊下でつながっています' : ''}。${floorsBuilt}階建ての校舎の上には時計。中は廊下に教室が並び、階段で上の階へ。`
      : `${hill ? '丘の上の' : ''}門をくぐり、まっすぐな道を${gardenSay.length ? gardenSay.join('・') + 'の横を' : ''}抜けて${old ? '蔦の絡む古い' : ''}洋館（${C.name}）の玄関へ。中に入ると玄関ホールから大広間と部屋へ${floorsBuilt > 1 ? '、階段で上の階へ' : ''}。${tower ? '塔のある' : ''}${floorsBuilt}階建ての外観を、庭から眺められます。`,
    customChecks: ({ at: atNode, search }) => {
      const s0 = search(atNode(spawn));
      const inside = s0.reached(atNode(hall));
      const rooms = inner.checkRooms({ at: atNode, search });
      return { checks: [{ id: 'enter', ok: inside, label: campus ? '校門から昇降口を通って校舎の中に入れる' : '門から玄関を通って建物の中に入れる', detail: inside ? '入れる' : '入れません' }, rooms], metrics: { enter: inside, floors: floorsBuilt } };
    },
  };
}
export const planManor = (stage, o) => planGrounds(stage, o, 'manor');
export const planCampus = (stage, o) => planGrounds(stage, o, 'campus');
