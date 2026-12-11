// (2026-11-26, docs chapter 50) reproduce the third recheck's findings (AI 0 calls: saved readings only)
//   node tools/fix50_repro.mjs house|manor|a6|l3|l11|modes|all
import fs from 'node:fs';
import { generateDiorama, fidelityScore } from '../src/diorama/generate.js';
import { generateJoined } from '../src/diorama/join.js';
import { joinAreas } from '../src/diorama/join.js';
import { editorSeed } from '../src/diorama/seeds.js';
import { createSpatialWorld, WALKING } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { resolvePlayStart } from '../src/core/playStart.js';

const which = process.argv[2] || 'all';
const SEEDS = [11, 22, 33];
const out = [];
const log = (...a) => { const s = a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); out.push(s); console.log(s); };

// the editor's way of pressing 「別の配置で作る」: the next seed from the previous one, vary 1..n, keepMet from the first
function presses({ text, mode, blueprint, seed, n = 4 }) {
  const first = generateDiorama({ text, mode, seed, ...(blueprint ? { blueprint } : {}) });
  const list = [first];
  let s = first.report.seed;
  for (let v = 1; v <= n; v++) {
    s = editorSeed({ variation: true, previousSeed: s });
    list.push(generateDiorama({ text, mode, seed: s, vary: v, ...(blueprint ? { blueprint } : {}), keepMet: fidelityScore(first.report), firstLayout: first.report.layout, firstStage: { objects: first.objects, plan: first.plan } }));
  }
  return list;
}

// --- 1. the house sentences: inside (mansion) or outside (manor), and the headline
export const HOUSE_SET = [
  ['外観', '森の中の古い洋館'], ['外観', '湖のほとりの中くらいのお屋敷'], ['外観', '丘の上の古いお屋敷'], ['外観', 'お屋敷の外観と庭を見て、玄関から入る'],
  ['屋内', '古いお屋敷の中を、部屋をめぐって探索する'], ['屋内', '洋館の中を探索するホラー'], ['屋内', '古いお屋敷を探索'],
  // other wordings (the request asks for about ten)
  ['外観', '霧の中に建つ洋館'], ['外観', '雪の中のお屋敷'], ['外観', '街の中心にある大きな洋館'], ['外観', '夜の洋館'], ['外観', 'バラ園のあるお屋敷'],
  ['外観', '山の中腹に建つ古い洋館と庭'], ['外観', '森の奥の洋館の庭を歩く'],
  ['屋内', '洋館に入って中を歩き回る'], ['屋内', 'お屋敷の部屋を巡る'], ['屋内', '洋館の館内を探検する'], ['屋内', '屋敷の内部を歩く'], ['屋内', '森の中の洋館の中を探索する'],
];
function house() {
  log('## house');
  let wrong = 0;
  for (const [want, text] of HOUSE_SET) {
    const r = generateDiorama({ text, mode: 'free', seed: 11 }).report;
    const got = r.layout === 'manor' ? '外観' : r.layout === 'mansion' ? '屋内' : r.layout;
    if (got !== want) wrong++;
    log(JSON.stringify({ text, want, got, layout: r.layout, title: r.title, theme: r.themeId, ok: got === want }));
  }
  log(JSON.stringify({ house: HOUSE_SET.length, wrong }));
}

// --- 2. the manor's grounds: walk straight from the gate (into the hall?), how empty the grounds are, how much a press moves
function walkTo(result, target, seconds = 14) {
  const world = createSpatialWorld(result.objects);
  const [x, y, z] = resolvePlayStart(result.objects, world, result.report.playStart);
  let s = { x, y, z, vy: 0 };
  const dt = 1 / 60;
  let stuck = 0, last = [x, z];
  for (let t = 0; t < seconds; t += dt) {
    let dx = target[0] - s.x, dz = target[2] - s.z; const n = Math.hypot(dx, dz); if (n < 0.6) break; dx /= n; dz /= n;
    s = advanceWalker(world, s, dx * WALKING.speed * dt, dz * WALKING.speed * dt, dt);
    if (Math.hypot(s.x - last[0], s.z - last[1]) < 0.001) { if (++stuck > 30) break; } else stuck = 0;
    last = [s.x, s.z];
  }
  return { from: [x, z].map(v => +v.toFixed(1)), end: [s.x, s.z].map(v => +v.toFixed(1)), metres: +Math.hypot(s.x - x, s.z - z).toFixed(1), left: +Math.hypot(target[0] - s.x, target[2] - s.z).toFixed(1) };
}
const partBoxes = o => (o.diorama?.parts || []).map(p => ({ x: o.pos[0] + p.p[0], z: o.pos[2] + p.p[2], y: o.pos[1] + p.p[1], sx: p.s?.[0] || 0.5, sz: p.s?.[2] || 0.5, sy: p.s?.[1] || 0.5, g: p.g }));
export function groundsMeasure(result) {
  const terrain = result.objects.find(o => o.diorama?.kind === 'terrain');
  const others = result.objects.filter(o => o !== terrain);
  const boxes = others.flatMap(partBoxes).filter(b => b.sy > 0.15 || b.y > 0.3);
  const ground = terrain.diorama.parts.filter(p => p.p[1] + terrain.pos[1] + (p.s?.[1] || 0) / 2 > -0.2);
  const tx0 = terrain.pos[0] - terrain.size[0] / 2 + 5, tx1 = terrain.pos[0] + terrain.size[0] / 2 - 5, tz0 = terrain.pos[2] - terrain.size[2] / 2 + 5, tz1 = terrain.pos[2] + terrain.size[2] / 2 - 5;
  let cells = 0, empty = 0;
  for (let x = tx0; x < tx1; x += 2) for (let z = tz0; z < tz1; z += 2) {
    const cx = x + 1, cz = z + 1;
    // only the cells on the grounds' top (not the island's sides)
    if (!ground.some(p => Math.abs(terrain.pos[0] + p.p[0] - cx) <= (p.s?.[0] || 0) / 2 && Math.abs(terrain.pos[2] + p.p[2] - cz) <= (p.s?.[2] || 0) / 2)) continue;
    cells++;
    if (!boxes.some(b => Math.abs(b.x - cx) < b.sx / 2 + 1.6 && Math.abs(b.z - cz) < b.sz / 2 + 1.6)) empty++;
  }
  return { cells, empty, emptyShare: +(empty / Math.max(1, cells)).toFixed(2) };
}
export function samePlaces(a, b) {
  const key = o => partBoxes(o).map(p => `${Math.round(p.x)},${Math.round(p.z)}`);
  const pick = r => new Set(r.objects.filter(o => /^庭園/.test(o.name) || o.name === '洋館').flatMap(key));
  const A = pick(a), B = pick(b);
  let same = 0; for (const k of A) if (B.has(k)) same++;
  return +(same / Math.max(1, A.size)).toFixed(2);
}
function manor() {
  log('## manor');
  for (const text of ['お屋敷の外観と庭を見て、玄関から入る', '丘の上の古いお屋敷', '森の中の古い洋館']) for (const seed of SEEDS) {
    const list = presses({ text, mode: 'free', seed, n: 2 });
    list.forEach((r, v) => {
      if (r.report.layout !== 'manor') { log(JSON.stringify({ text, seed, vary: v, layout: r.report.layout })); return; }
      const hall = r.plan.anchors.goal;
      const w = walkTo(r, hall);
      log(JSON.stringify({ text, seed, vary: v, layout: r.report.layout, title: r.report.title, checks: `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`, walkToHall: w, reachedHall: w.left < 1.5, grounds: groundsMeasure(r), sameAsFirst: v ? samePlaces(list[0], r) : null, baseHeight: +r.objects.find(o => o.diorama?.kind === 'terrain').size[1].toFixed(1), variant: r.plan.variant }));
    });
  }
}

// --- 3. a6 (お菓子の国, AI reading sa13): the fidelity of the first build and four presses
function a6() {
  log('## a6');
  const bps = JSON.parse(fs.readFileSync('output/skeleton-2026-11-18/stage2-ai/blueprints.json', 'utf8'));
  const ai = JSON.parse(fs.readFileSync('output/recheck-2026-11-24/ai-wait/blueprints.json', 'utf8'));
  for (const [k, bp] of [['sa13', bps.sa13], ['a6@3.5', ai['a6@gemini-3.5-flash-lite']]]) for (const seed of SEEDS) {
    const list = presses({ text: 'お菓子の国のアスレチック', mode: 'athletic', blueprint: bp, seed });
    log(JSON.stringify({ k, seed, fid: list.map(r => `${r.report.fidelity?.met}/${r.report.fidelity?.total}`), items: list[0].report.fidelity?.items?.map(i => `${i.label || i.value}:${i.status}`), layouts: list.map(r => r.report.layout) }));
  }
}

// --- 4. l3 (local): the ground's size against the course's on each press
export function groundFit(r) {
  const terrain = r.objects.find(o => o.diorama?.kind === 'terrain');
  const rest = r.objects.filter(o => o !== terrain && o.size && o.pos);
  const xs = rest.flatMap(o => [o.pos[0] - o.size[0] / 2, o.pos[0] + o.size[0] / 2]), zs = rest.flatMap(o => [o.pos[2] - o.size[2] / 2, o.pos[2] + o.size[2] / 2]);
  const course = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs));
  const ground = terrain.size[0] * terrain.size[2];
  return { ground: terrain.size.map(v => Math.round(v)), course: [Math.round(Math.max(...xs) - Math.min(...xs)), Math.round(Math.max(...zs) - Math.min(...zs))], ratio: +(ground / course).toFixed(2) };
}
function l3() {
  log('## l3');
  for (const seed of SEEDS) {
    const list = presses({ text: '溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック', mode: 'athletic', seed });
    list.forEach((r, v) => log(JSON.stringify({ seed, vary: v, layout: r.report.layout, shape: r.report.skeleton?.shape, ...groundFit(r) })));
  }
}

// --- 5. l11 (joined): the headline and the second stage's type on each press
function l11() {
  log('## l11');
  const text = '森を抜けて村に入り、村から丘の上の城へ向かう冒険';
  for (const seed of SEEDS) {
    const areas = joinAreas(text, { mode: 'free' }).areas || joinAreas(text, { mode: 'free' });
    let s = seed;
    for (let v = 0; v <= 2; v++) {
      if (v) s = editorSeed({ variation: true, previousSeed: s });
      const r = generateJoined({ text, mode: 'free', seed: s, areas: Array.isArray(areas) ? areas : areas.areas, blueprints: [], ...(v ? { vary: v } : {}) });
      log(JSON.stringify({ seed, vary: v, title: r?.report?.title, stages: r?.report?.joined?.stages?.map(x => `${x.layout}:${x.title}`) }));
    }
  }
}

// --- 6. house sentences outside the free mode
export const MODE_SET = [['fps', '洋館で撃ち合う'], ['fps', '洋館で撃ち合うチーム戦'], ['fps', 'お屋敷の中で銃撃戦'], ['athletic', 'お屋敷の屋根に登る'], ['athletic', 'お屋敷の屋根に登るアスレチック'], ['athletic', '洋館の中を跳んで進む']];
function modes() {
  log('## modes');
  for (const [mode, text] of MODE_SET) {
    const r = generateDiorama({ text, mode, seed: 11 }).report;
    log(JSON.stringify({ mode, text, layout: r.layout, layoutName: r.layoutName, title: r.title, theme: r.themeId, checks: `${r.checks.filter(c => c.ok).length}/${r.checks.length}` }));
  }
}

if (process.argv[1]?.endsWith('fix50_repro.mjs')) {
  const all = { house, manor, a6, l3, l11, modes };
  for (const [k, f] of Object.entries(all)) if (which === 'all' || which === k) f();
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, out.join('\n') + '\n');
}
