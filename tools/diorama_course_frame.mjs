// The overview of the assembled courses (2026-11-22, docs chapter 46, stage 3): for the 25 athletic requests of
// tools/diorama_skeleton_prompts.mjs, the first build and four presses (as PRESSES=1), each assembled course's
//   fill     the share of the framed ground (the overview camera's bounds, x by z) taken by the course's own pieces
//            (its sections, plateau dressing, centre piece, start and goal: their footprint's bounding box)
//   stray    a scenery islet more than 12 m from the nearest part of any piece on the course (an islet off on its own)
// Local reading, 0 AI calls.   node tools/diorama_course_frame.mjs   OUT=output/place-2026-11-22/frame-after
import fs from 'node:fs';
import path from 'node:path';
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';

const out = path.resolve(process.env.OUT || 'output/place-2026-11-22/frame');
fs.mkdirSync(out, { recursive: true });
const seeds = (() => { const s = [measuringSeed(0)]; for (let i = 1; i < 5; i++) s.push(editorSeed({ variation: true, previousSeed: s[i - 1] })); return s; })();
const rows = [];
for (const p of SKELETON_PROMPTS.filter(q => q.intent === 'athletic')) {
  for (let i = 0; i < 5; i++) {
    const r = generateDiorama({ text: p.text, mode: 'athletic', seed: seeds[i], ...(i ? { vary: i } : {}) });
    if (r.report.layout !== 'assembled') continue;
    const b = r.report.camera.bounds;
    const dio = r.objects.filter(o => o.role === 'diorama' && o.diorama && !['terrain', 'scenery', 'backdrop'].includes(o.diorama.kind));
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const o of dio) for (const [a, k] of [[0, 0], [2, 1]]) { lo[k] = Math.min(lo[k], o.pos[a] - o.size[a] / 2); hi[k] = Math.max(hi[k], o.pos[a] + o.size[a] / 2); }
    const course = Math.max(0, Math.min(hi[0], b.max[0]) - Math.max(lo[0], b.min[0])) * Math.max(0, Math.min(hi[1], b.max[2]) - Math.max(lo[1], b.min[2]));
    const frame = (b.max[0] - b.min[0]) * (b.max[2] - b.min[2]);
    // the islet's gap to the nearest part of any other piece standing on the course (plateau props and rims, sections,
    // gates, the centre piece), in metres beyond the islet's own footprint
    const islet = r.objects.find(o => o.name === '景色の小島');
    let dist = null;
    if (islet) for (const o of dio) for (const q of o.diorama.parts || []) {
      const x = o.pos[0] + q.p[0], z = o.pos[2] + q.p[2];
      const g = Math.hypot(Math.max(0, Math.abs(x - islet.pos[0]) - islet.size[0] / 2), Math.max(0, Math.abs(z - islet.pos[2]) - islet.size[2] / 2));
      if (dist === null || g < dist) dist = g;
    }
    rows.push({ id: p.id, press: i, fill: +(course / frame).toFixed(2), frame: [Math.round(b.max[0] - b.min[0]), Math.round(b.max[2] - b.min[2])], islet: !!islet, isletGap: dist === null ? null : Math.round(dist), stray: dist !== null && dist > 12 });
  }
}
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const summary = { builds: rows.length, fillMedian: med(rows.map(r => r.fill)), fillMin: Math.min(...rows.map(r => r.fill)), stray: rows.filter(r => r.stray).length, islets: rows.filter(r => r.islet).length };
fs.writeFileSync(path.join(out, 'frame.json'), JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary));
