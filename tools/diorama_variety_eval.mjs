// Stage-6 yardstick (2026-11-16): are five builds of the same request (as 「別の配置で作る」 makes them: the same reading,
// the seed chain of App.jsx handleDioramaGenerate) told apart by their shape?
//   plan     a top-down map on a 2 m grid of the highest standing surface (terrain, roofs, walls, platforms; heights in
//            1 m steps, from the walk's own geometry): the share of cells that differ between two builds
//   centre   how far the landmark / asked centre piece moved (m)
//   hash     the geometry hash (as tools/diorama_baseline.mjs): any change of shape
// A pair counts as different when its plans differ in at least PLAN_MIN of the cells or the centre piece moved at least
// CENTRE_MIN; a request passes when all ten pairs of its five builds are different. Pictures: tools/diorama_variety_shots.mjs.
//   node tools/diorama_variety_eval.mjs   OUT=output/stage6-2026-11-16/eval   IDS=v01,v07
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { STAGE6_PROMPTS } from './diorama_stage6_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';

export const PLAN_MIN = 0.12, CENTRE_MIN = 6;
const geometryOf = objects => createHash('sha1').update(JSON.stringify(objects.map(o => [o.name, o.pos, o.size, o.diorama && { kind: o.diorama.kind, parts: o.diorama.parts, colliders: o.diorama.colliders }]))).digest('hex').slice(0, 12);
// the seed chain of 「別の配置で作る」
export const nextSeed = s => (s * 7919 + 104729) % 2147483647;
// the top-down height map (2 m cells, the stage's terrain bounds), one character per cell
function topMap(objects) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) if (o.diorama?.kind === 'terrain') { x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2); z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2); }
  const world = createSpatialWorld(objects);
  const rows = [];
  for (let z = z0 + 1; z < z1; z += 2) {
    let row = '';
    for (let x = x0 + 1; x < x1; x += 2) { const h = world.floor(x, z, 200); row += Number.isFinite(h) ? String.fromCharCode(48 + Math.max(0, Math.min(60, Math.round(h + 10)))) : ' '; }
    rows.push(row);
  }
  return rows.join(String.fromCharCode(10));
}
const centreOf = r => { const l = r.objects.find(o => o.role === 'diorama' && o.diorama?.kind === 'landmark'); return l ? [l.pos[0], l.pos[2]] : null; };
const planDiff = (a, b) => {
  const ra = a.split('\n'), rb = b.split('\n');
  const rows = Math.max(ra.length, rb.length), cols = Math.max(...ra.map(r => r.length), ...rb.map(r => r.length));
  let diff = 0;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) if ((ra[i] || '')[j] !== (rb[i] || '')[j]) diff++;
  return diff / Math.max(1, rows * cols);
};
export function varietyOf(text, n = 5, extra = {}) {
  const builds = [];
  let seed = null;
  for (let i = 0; i < n; i++) {
    // as the app: the k-th press carries vary k (App.jsx handleDioramaGenerate), the first build none
    const r = generateDiorama({ text, ...extra, ...(seed !== null ? { seed } : {}), ...(i ? { vary: i } : {}) });
    builds.push({ seed: r.report.seed, layout: r.report.layout, theme: r.report.themeId, map: topMap(r.objects), centre: centreOf(r), hash: geometryOf(r.objects), clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, ms: r.report.ms, skeleton: r.report.skeleton, mirrored: r.report.mirrored });
    seed = nextSeed(r.report.seed);
  }
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = builds[i], b = builds[j];
    const plan = +planDiff(a.map, b.map).toFixed(3);
    const moved = a.centre && b.centre ? +Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]).toFixed(1) : 0;
    pairs.push({ i, j, plan, moved, sameHash: a.hash === b.hash, different: a.layout !== b.layout || plan >= PLAN_MIN || moved >= CENTRE_MIN });
  }
  return { builds, pairs, distinct: pairs.every(p => p.different), minPlan: Math.min(...pairs.map(p => p.plan)), differentPairs: pairs.filter(p => p.different).length, hashes: new Set(builds.map(b => b.hash)).size };
}

if (import.meta.url === `file:///${(process.argv[1] || '').replace(/\\/g, '/')}`) {
  const out = path.resolve(process.env.OUT || 'output/stage6-2026-11-16/eval');
  fs.mkdirSync(out, { recursive: true });
  const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
  const rows = [];
  for (const p of STAGE6_PROMPTS.filter(p => !ids || ids.has(p.id))) {
    const v = varietyOf(p.text);
    rows.push({ id: p.id, text: p.text, ...v });
    console.log(p.id, v.builds.map(b => b.layout).join(','), `pairs ${v.differentPairs}/10`, `minPlan ${v.minPlan}`, `hashes ${v.hashes}`, v.builds.every(b => b.clean) ? '' : 'NOT CLEAN', `${Math.max(...v.builds.map(b => b.ms))}ms`);
  }
  const summary = { at: new Date().toISOString(), requests: rows.length, distinct: rows.filter(r => r.distinct).length, pairs: rows.reduce((n, r) => n + r.differentPairs, 0), allClean: rows.every(r => r.builds.every(b => b.clean)) };
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, rows }, null, 1));
  console.log(JSON.stringify(summary));
}
