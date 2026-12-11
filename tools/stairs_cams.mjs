// (2026-12-04, docs chapter 61 stage 2) close views of the stairs for tools/texture_compare_capture.mjs CAMS= (writes output/inside-outside-2026-12-04/cams-floors.json)
// close views of the stairs: from the corridor door into the stair room, and from the half landing up
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
const scenes = JSON.parse(fs.readFileSync('output/inside-outside-2026-12-04/scenes-floors.json', 'utf8'));
const cams = {};
for (const [name, spec] of scenes) {
  if (!/all$/.test(name)) continue;
  const r = generateDiorama({ text: spec.text, mode: spec.mode, seed: spec.seed });
  const fg = r.plan.floorGraph; const flip = r.report.mirrored ? -1 : 1;
  const st = fg.rooms.find(m => m.role === 'stairs' && !m.floor);
  if (!st) continue;
  const [a, b] = st.rects; // near, far cells
  const cx = q => flip * (q[0] + q[2]) / 2, cz = q => (q[1] + q[3]) / 2;
  const d = [cx(b) - cx(a), cz(b) - cz(a)].map(v => Math.sign(Math.round(v)));
  // looking into the stair room from 2 m outside its door, eye height; and looking down the corridor upstairs
  // (the two flights are 1 m either side of the middle, with a wall between: look up the flight from the landing,
  // both sides tried, the capture keeps the one it can see along)
  const pv = [-d[1], d[0]], nx = cx(a) - d[0] * 1.3, nz = cz(a) - d[1] * 1.3, fx = cx(b) + d[0] * 1.0, fz = cz(b) + d[1] * 1.0;
  cams[name] = [];
  for (const sv of [1, -1]) {
    cams[name].push({ view: `c-stairs${sv > 0 ? 'A' : 'B'}`, at: [fx + pv[0] * sv, 2.2, fz + pv[1] * sv], face: [-d[0], -d[1]], dist: Math.hypot(fx - nx, fz - nz), up: -0.5 });
    cams[name].push({ view: `c-well${sv > 0 ? 'A' : 'B'}`, at: [fx, 2.2, fz], face: [-d[0] - pv[0] * sv * 0.2, -d[1] - pv[1] * sv * 0.2], dist: Math.hypot(fx - nx, fz - nz), up: 3.2 });
  }
  const cor = fg.rooms.find(m => m.role === 'corridor' && m.floor === 1);
  if (cor) { const xs = cor.rects.map(q => flip * (q[0] + q[2]) / 2), zs = cor.rects.map(q => (q[1] + q[3]) / 2); const z = zs[0]; const row = cor.rects.filter((q, i) => zs[i] === z).map(q => flip * (q[0] + q[2]) / 2).sort((p, q) => p - q); if (row.length > 2) cams[name].push({ view: 'c-upper', at: [row[0], 3.75 + 1.5, z], face: [1, 0], dist: Math.min(20, row[row.length - 1] - row[0]), up: 0.1 }); }
}
fs.writeFileSync('output/inside-outside-2026-12-04/cams-floors.json', JSON.stringify(cams, null, 1));
console.log(JSON.stringify(cams).slice(0, 400));
