// (2026-11-24, docs chapter 49) walk forward from a generated stage's start, as test play does (same world, same physics,
// facing report.playLookAt), and count the metres gone in 3 s; also what stands within 6 m in front of the start.
//   node tools/diorama_start_walk.mjs '[["l8","古いお屋敷の中を、部屋をめぐって探索する","free",seed?]]'
import { generateDiorama } from '../src/diorama/generate.js';
import { createSpatialWorld, WALKING } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { resolvePlayStart } from '../src/core/playStart.js';

export function walkFromStart(result, seconds = 3) {
  const world = createSpatialWorld(result.objects);
  const [x, y, z] = resolvePlayStart(result.objects, world, result.report.playStart);
  const look = result.report.playLookAt;
  let dx = look[0] - x, dz = look[2] - z; const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
  let s = { x, y, z, vy: 0 };
  const dt = 1 / 60;
  // (2026-11-28, docs chapter 55) a walk that ends in lava / goo or falls more than 3 m is where test play sends the
  // player back to the start (the volcano demo measured 0 m in the exe that way): `fell` says after how many metres
  let fell = null;
  for (let t = 0; t < seconds; t += dt) {
    s = advanceWalker(world, s, dx * WALKING.speed * dt, dz * WALKING.speed * dt, dt);
    if (world.dangerous(s.x, s.z, s.y) || s.y < y - 3) { fell = +Math.hypot(s.x - x, s.z - z).toFixed(1); break; }
  }
  // the first thing in the way along the facing line (1 m steps up to 6 m, at chest height)
  // (following the floor: a step up is not in the way; anything a person cannot pass is)
  let blockedAt = null, h = y, what = null;
  for (let d = 0.5; d <= 6; d += 0.5) {
    const px = x + dx * d, pz = z + dz * d, f = world.floor(px, pz, h);
    if (f === -Infinity) { blockedAt = d; what = [...new Set(world.parts.filter(o => o.pos && Math.abs(o.pos[0] - px) < (o.size?.[0] || 1) / 2 + 1 && Math.abs(o.pos[2] - pz) < (o.size?.[2] || 1) / 2 + 1 && o.pos[1] + (o.size?.[1] || 0) / 2 > h + 0.6).map(o => { const parent = result.objects.find(q => o.id?.startsWith(q.id + '_')) ; return `${parent?.name || o.id}(${(o.size || []).map(v => +v.toFixed(1)).join('x')})`; }))].slice(0, 4); break; }
    h = f;
  }
  return { start: [x, y, z].map(v => +v.toFixed(1)), facing: [+dx.toFixed(2), +dz.toFixed(2)], metres: +Math.hypot(s.x - x, s.z - z).toFixed(1), fell, blockedAt, what };
}

// the reviewer's sentences (l1-l10, local reading), 3 seeds, first build and two presses
const SET = [['l1', '雪の駅でチーム戦', 'fps'], ['l2', '夜の港町、灯台を目印に一周', 'free'], ['l3', '溶岩の火山で頂上を目指す', 'athletic'], ['l4', '学校で旗を取り合う', 'fps'], ['l5', '噴水・市場・神社の城下町', 'free'], ['l6', 'お菓子の国のアスレチック', 'athletic'], ['l7', '港の倉庫街で銃撃戦', 'fps'], ['l8', '古いお屋敷を探索', 'free'], ['l9', '夜の遊園地で鬼ごっこ', 'free'], ['l10', '楽しいステージ', 'free']]
  .flatMap(([id, t, m]) => [11, 22, 33].flatMap(seed => [0, 1, 2].map(v => [id, t, m, seed, v])));
if (process.argv[1]?.endsWith('diorama_start_walk.mjs')) {
  const list = process.argv[2] === 'set' ? SET : JSON.parse(process.argv[2] || '[]');
  const rows = [];
  for (const [id, text, mode, seed, vary] of list) {
    const r = generateDiorama({ text, mode, ...(Number.isFinite(seed) ? { seed } : {}), ...(vary ? { vary } : {}) });
    const row = { id, seed: r.report.seed, vary: vary || 0, layout: r.report.layout, title: r.report.title, view: r.report.startView, ms: r.report.ms, ...walkFromStart(r) };
    rows.push(row); console.log(JSON.stringify(row));
  }
  // how many starts walk less than 3 m forward, and less than 5 m
  const short3 = rows.filter(r => r.metres < 3), short5 = rows.filter(r => r.metres < 5);
  console.log(JSON.stringify({ starts: rows.length, under3m: short3.length, under5m: short5.length, under3: short3.map(r => `${r.id}/${r.seed}/${r.vary}`), meanMetres: +(rows.reduce((a, r) => a + r.metres, 0) / rows.length).toFixed(1) }));
}
