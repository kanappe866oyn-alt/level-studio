import { requestFixesPositions } from './assemblyClearance.js';
import { preservedGroundIntent } from './generatedGroundFit.js';
import { localRepairDisabled } from './localRepairSwitch.js';
import { shellFloor } from './stageShell.js';
import { isUpright, worldXZ } from './spatialGeometry.js';

// 敷地の決定: 用途の物と実寸から、必要な床の広さを決める。
// AIが選んだ床が、実際に置いた物に対して広すぎる（設備4点が160㎡に散らばる）とき、全ての物の外形＋人が使う余白で床を縮める。
// 物は一切動かさない。縮めるだけで広げない。寸法・広い余白・座標の指定、画像、起伏地形は対象外。
// 通路の板が縮めた床からはみ出すときは、床の内側へ切り詰める。切り詰められない物があれば縮めない。
const NO_MARGIN_ROLES = new Set(['wall']);
const CLIPPABLE = new Set(['path']);
// A path, or a flat walking strip (a thin corridor board), is cut at the new edge instead of deciding the floor's size.
const isStrip = o => CLIPPABLE.has(o.role) || (o.role === 'corridor' && Array.isArray(o.size) && o.size[1] <= .3);
const SKIP_ROLES = new Set(['ground', 'light']);
const MIN_SIDE = 6;
const GAIN = .85;

// The part of a polyline inside the box (Liang-Barsky per leg). null when the line leaves and comes back, which no single cut can express.
function clipPolyline(points, box) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]], d = [b[0] - a[0], b[2] - a[2]];
    let lo = 0, hi = 1;
    for (const [p, q] of [[-d[0], a[0] - box.minX], [d[0], box.maxX - a[0]], [-d[1], a[2] - box.minZ], [d[1], box.maxZ - a[2]]]) {
      if (Math.abs(p) < 1e-9) { if (q < 0) { hi = -1; break; } continue; }
      const r = q / p;
      if (p < 0) lo = Math.max(lo, r); else hi = Math.min(hi, r);
    }
    if (hi < lo - 1e-9) continue;
    const at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    const [s, e] = [at(lo), at(hi)];
    if (!out.length) out.push(s, e);
    else if (Math.hypot(out.at(-1)[0] - s[0], out.at(-1)[2] - s[2]) < 1e-6) out.push(e);
    else return null;
  }
  return out;
}

const num = values => values.every(Number.isFinite);
const vector = v => Array.isArray(v) && v.length === 3 && num(v);
const quarterTurn = yaw => Math.abs(Math.sin((yaw || 0) * 2)) < .01;

function corners(o) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => worldXZ(o, u * o.size[0] / 2, v * o.size[2] / 2));
}

function extentOf(list) {
  const points = list.flatMap(corners);
  return { minX: Math.min(...points.map(p => p[0])), maxX: Math.max(...points.map(p => p[0])), minZ: Math.min(...points.map(p => p[1])), maxZ: Math.max(...points.map(p => p[1])) };
}

function splinePoints(o) {
  return Array.isArray(o.points) ? o.points.filter(p => vector(p)).map(p => [p[0], p[2]]) : [];
}

// The walking margin follows the real size of what stands there: more room around a house than around a tool box.
export function siteMargin(contents) {
  const largest = Math.max(0, ...contents.filter(o => !NO_MARGIN_ROLES.has(o.role) && !isStrip(o)).map(o => Math.max(o.size[0], o.size[2])));
  return Math.min(4, Math.max(1.6, largest * .45));
}

export function fitSiteToContents(objects, { request = '', brief = {}, mode = 'free', hasImage = false, terrainCompilation } = {}) {
  const keep = reason => ({ objects, changes: [], report: { applied: false, reason } });
  if (mode !== 'free' || hasImage) return keep(hasImage ? 'reference-image' : 'non-free-mode');
  if (localRepairDisabled() || requestFixesPositions(request)) return keep('explicit-positions');
  const intent = preservedGroundIntent(request, brief);
  if (intent) return keep(intent);
  if (terrainCompilation || objects.some(o => o.terrainProfile || o.riverProfile || o.role === 'landform' || o.id === '__generated_terrain')) return keep('terrain-or-profile-domain');
  const ground = shellFloor(objects);
  if (!ground) return keep('no-flat-ground');
  const contents = objects.filter(o => o !== ground && !SKIP_ROLES.has(o.role));
  if (!contents.length) return keep('empty-contents');
  if (contents.some(o => !vector(o.pos) || !vector(o.size) || o.size.some(n => !(n > 0)) || (o.rot !== undefined && !vector(o.rot)) || o.customModelUrl)) return keep('invalid-geometry');

  const half = [ground.size[0] / 2, ground.size[2] / 2];
  const old = { minX: ground.pos[0] - half[0], maxX: ground.pos[0] + half[0], minZ: ground.pos[2] - half[1], maxZ: ground.pos[2] + half[1] };
  const outside = o => { const e = extentOf([o]); return e.minX < old.minX - .01 || e.maxX > old.maxX + .01 || e.minZ < old.minZ - .01 || e.maxZ > old.maxZ + .01; };
  // Things that stand beyond the floor (a pier and a boat on the water) do not need it; things that only reach over its edge keep the part that is on it.
  const away = o => o.type !== 'spline' && outside(o) && (o.pos[0] < old.minX || o.pos[0] > old.maxX || o.pos[2] < old.minZ || o.pos[2] > old.maxZ);
  const onFloor = contents.filter(o => !away(o));
  if (!onFloor.length) return keep('contents-outside-original-ground');

  // Boundary pieces need no walking margin outside them; a path board is clipped later, so it does not widen the floor.
  const placed = onFloor.filter(o => !isStrip(o) && o.type !== 'spline');
  const paths = onFloor.filter(o => isStrip(o) && o.type !== 'spline');
  const splines = onFloor.filter(o => o.type === 'spline');
  const margin = siteMargin(onFloor);
  const spread = [];
  const pad = (o, m) => { const e = extentOf([o]); return { minX: Math.max(old.minX, e.minX) - m, maxX: Math.min(old.maxX, e.maxX) + m, minZ: Math.max(old.minZ, e.minZ) - m, maxZ: Math.min(old.maxZ, e.maxZ) + m }; };
  for (const o of placed) spread.push(pad(o, NO_MARGIN_ROLES.has(o.role) ? .15 : margin));
  // A road or path line is cut at the new edge, so it does not decide the floor's size; one that cannot be cut keeps its own extent.
  const cuttable = splines.filter(o => isStrip(o) && Array.isArray(o.points) && o.points.length >= 2 && o.points.every(vector));
  for (const o of splines.filter(s => !cuttable.includes(s))) { const pts = splinePoints(o); if (pts.length) spread.push({ minX: Math.min(...pts.map(p => p[0])) - 1, maxX: Math.max(...pts.map(p => p[0])) + 1, minZ: Math.min(...pts.map(p => p[1])) - 1, maxZ: Math.max(...pts.map(p => p[1])) + 1 }); }
  const unclippable = paths.filter(o => !isUpright(o) || !quarterTurn(o.rot?.[1]));
  for (const o of unclippable) spread.push(pad(o, 0));
  if (!spread.length) return keep('only-paths');

  let box = { minX: Math.max(old.minX, Math.min(...spread.map(s => s.minX))), maxX: Math.min(old.maxX, Math.max(...spread.map(s => s.maxX))),
    minZ: Math.max(old.minZ, Math.min(...spread.map(s => s.minZ))), maxZ: Math.min(old.maxZ, Math.max(...spread.map(s => s.maxZ))) };
  // A floor smaller than a room a person can use is not a place: grow the sides symmetrically, but never past the original floor.
  for (const [lo, hi, from, to] of [['minX', 'maxX', old.minX, old.maxX], ['minZ', 'maxZ', old.minZ, old.maxZ]]) {
    const need = Math.min(MIN_SIDE, to - from) - (box[hi] - box[lo]);
    if (need > 0) { box[lo] = Math.max(from, box[lo] - need / 2); box[hi] = Math.min(to, box[hi] + need / 2); const rest = Math.min(MIN_SIDE, to - from) - (box[hi] - box[lo]); if (rest > 0) { if (box[lo] > from) box[lo] = Math.max(from, box[lo] - rest); else box[hi] = Math.min(to, box[hi] + rest); } }
  }
  const oldArea = (old.maxX - old.minX) * (old.maxZ - old.minZ), area = (box.maxX - box.minX) * (box.maxZ - box.minZ);
  if (area > oldArea * GAIN || oldArea - area < 12) return keep('already-fitted');

  // A path board that runs past the new edge is cut at the edge (it must stay long enough to walk).
  const clipped = new Map();
  for (const o of paths.filter(p => !unclippable.includes(p))) {
    const e = extentOf([o]);
    const next = { minX: Math.max(e.minX, box.minX), maxX: Math.min(e.maxX, box.maxX), minZ: Math.max(e.minZ, box.minZ), maxZ: Math.min(e.maxZ, box.maxZ) };
    if (next.minX === e.minX && next.maxX === e.maxX && next.minZ === e.minZ && next.maxZ === e.maxZ) continue;
    if (next.maxX - next.minX < 1 || next.maxZ - next.minZ < 1) return keep('path-would-vanish');
    const turned = Math.abs(Math.sin(o.rot?.[1] || 0)) > .5;
    const wx = next.maxX - next.minX, wz = next.maxZ - next.minZ;
    clipped.set(o.id, { ...o, pos: [(next.minX + next.maxX) / 2, o.pos[1], (next.minZ + next.maxZ) / 2], size: turned ? [wz, o.size[1], wx] : [wx, o.size[1], wz] });
  }
  for (const o of cuttable) {
    const cut = clipPolyline(o.points, box);
    if (cut === null) return keep('path-leaves-and-returns');
    if (cut.length === o.points.length && cut.every((p, i) => p.every((v, k) => Math.abs(v - o.points[i][k]) < 1e-6))) continue;
    const length = cut.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - cut[i - 1][0], p[2] - cut[i - 1][2]) : 0, 0);
    if (length < 2) return keep('path-would-vanish');
    const xs = cut.map(p => p[0]), zs = cut.map(p => p[2]);
    const wasLength = o.points.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - o.points[i - 1][0], p[2] - o.points[i - 1][2]) : 0, 0);
    clipped.set(o.id, { ...o, points: cut, pos: [(Math.min(...xs) + Math.max(...xs)) / 2, o.pos[1], (Math.min(...zs) + Math.max(...zs)) / 2],
      ...(Math.abs(o.size[2] - wasLength) < .05 ? { size: [o.size[0], o.size[1], length] } : {}) });
  }
  const fitted = { ...ground, pos: [(box.minX + box.maxX) / 2, ground.pos[1], (box.minZ + box.maxZ) / 2], size: [box.maxX - box.minX, ground.size[1], box.maxZ - box.minZ] };
  const before = { pos: [...ground.pos], size: [...ground.size] }, after = { pos: [...fitted.pos], size: [...fitted.size] };
  const result = objects.map(o => o === ground ? fitted : clipped.get(o.id) || o);
  return { objects: result, changes: [{ id: ground.id, kind: 'siteFit', reason: '置いた物の実寸と歩く余白から、広すぎる床を必要な広さに縮めた（物は動かしていない）', before, after,
    ...(clipped.size ? { clippedPaths: [...clipped.keys()] } : {}) }],
  report: { applied: true, margin: +margin.toFixed(2), areaBefore: +oldArea.toFixed(1), areaAfter: +area.toFixed(1), before, after, clippedPaths: [...clipped.keys()], contents: contents.length } };
}
