// (2026-12-04, docs chapter 61 stage 4) How often the indoor walk repeats itself: the big hall in the middle with the
// same rug and long table, and the same things round the building (planters along the front and two trees). Written
// before the stage changed any code; measured on the indoor walks (free mode) of the fixed requests, 5 builds each as
// the editor makes them (first + 4 presses).
//   hall      present: a room the plan calls the hall (ground floor); central: its middle in the middle third of the
//             building both ways; rug: a flat floor cover of 8 m² or more in its furniture piece (the big coloured rug)
//   looks     per request, how many different hall furnishings (the furniture piece's colliders and rug as a signature)
//             and how many different outsides ('建物のまわり' piece: its tags and number of parts) the 5 builds have
//   node tools/hall_repeat_eval.mjs OUT=output/inside-outside-2026-12-04/stage4/hall-before.json
import fs from 'node:fs';
import path from 'node:path';
import { INTERIOR_PROMPTS } from './diorama_interior_prompts.mjs';
import { LIKENESS_PROMPTS } from './building_likeness_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';

const list = [...INTERIOR_PROMPTS.map((p, i) => ({ ...p, seed: measuringSeed(i) })), ...LIKENESS_PROMPTS].filter(p => p.group === 'indoor-free');
const fid = r => (r.report?.fidelity ? (r.report.fidelity.met || 0) + 0.5 * (r.report.fidelity.partial || 0) : 0);
function measure(r) {
  const fg = r.plan.floorGraph;
  const all = fg.rooms.filter(m => !m.floor).flatMap(m => m.rects);
  const bx0 = Math.min(...all.map(q => q[0])), bx1 = Math.max(...all.map(q => q[2])), bz0 = Math.min(...all.map(q => q[1])), bz1 = Math.max(...all.map(q => q[3]));
  const hall = fg.rooms.find(m => m.role === 'hall' && !m.floor);
  let central = false, share = 0;
  if (hall) {
    const cx = hall.rects.reduce((s, q) => s + (q[0] + q[2]) / 2, 0) / hall.rects.length, cz = hall.rects.reduce((s, q) => s + (q[1] + q[3]) / 2, 0) / hall.rects.length;
    const fx = (cx - bx0) / (bx1 - bx0), fz = (cz - bz0) / (bz1 - bz0);
    const x = r.report.mirrored ? 1 - fx : fx;
    central = x > 1 / 3 && x < 2 / 3 && fz > 1 / 3 && fz < 2 / 3;
    share = +(hall.rects.length / all.length).toFixed(2);
  }
  const hallFurn = hall ? r.objects.find(o => o.name === `${hall.name}の家具`) : null;
  const rug = !!hallFurn?.diorama.parts.some(p => p.g === 'box' && p.s[1] <= 0.03 && p.s[0] * p.s[2] >= 8);
  const hallLook = hallFurn ? `${(hallFurn.diorama.colliders || []).length}|${hallFurn.diorama.parts.filter(p => p.g === 'box' && p.s[1] <= 0.03 && p.s[0] * p.s[2] >= 8).map(p => p.c).join(',')}|${(hallFurn.diorama.tags || []).join(',')}` : 'none';
  const out = r.objects.filter(o => o.name === '建物のまわり' || /^建物のまわり/.test(o.name || ''));
  const outsideLook = out.length ? out.map(o => `${(o.diorama.tags || []).join('+')}:${o.diorama.parts.length}`).join(';') : 'none';
  return { hall: !!hall, central, share, rug, hallLook, outsideLook, outsideTags: [...new Set(out.flatMap(o => o.diorama.tags || []))] };
}
const rows = [];
for (const p of list) {
  const seeds = [p.seed]; for (let i = 1; i < 5; i++) seeds.push(editorSeed({ variation: true, previousSeed: seeds[i - 1] }));
  let first = null; const builds = [];
  for (let i = 0; i < 5; i++) {
    const r = generateDiorama({ text: p.text, mode: p.intent, seed: seeds[i], ...(i ? { vary: i, keepMet: first.fid, firstLayout: first.layout, firstStage: first.stage } : {}) });
    if (!i) first = { fid: fid(r), layout: r.report.layout, stage: { objects: r.objects, plan: r.plan } };
    if (!r.plan.floorGraph) { builds.push(null); continue; }
    builds.push(measure(r));
  }
  const b = builds.filter(Boolean);
  const row = { id: p.id, text: p.text, central: b.filter(x => x.central).length, rug: b.filter(x => x.rug).length, hall: b.filter(x => x.hall).length, hallLooks: new Set(b.map(x => x.hallLook)).size, outsideLooks: new Set(b.map(x => x.outsideLook)).size, outsideTags: [...new Set(b.flatMap(x => x.outsideTags))], builds: b.length };
  rows.push(row);
  console.log(`${p.id} hall ${row.hall}/${row.builds} central ${row.central} rug ${row.rug} hallLooks ${row.hallLooks} outsideLooks ${row.outsideLooks} [${row.outsideTags}]`);
}
const sum = k => rows.reduce((s, r) => s + r[k], 0), n = sum('builds');
const summary = { requests: rows.length, builds: n, hall: `${sum('hall')}/${n}`, centralHall: `${sum('central')}/${n}`, bigRug: `${sum('rug')}/${n}`, hallLooksPerRequest: +(sum('hallLooks') / rows.length).toFixed(2), outsideLooksPerRequest: +(sum('outsideLooks') / rows.length).toFixed(2), outsideKinds: [...new Set(rows.flatMap(r => r.outsideTags))] };
console.log(JSON.stringify(summary));
if (process.env.OUT) { fs.mkdirSync(path.dirname(process.env.OUT), { recursive: true }); fs.writeFileSync(process.env.OUT, JSON.stringify({ summary, rows }, null, 1)); }
