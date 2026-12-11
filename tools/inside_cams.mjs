// (2026-12-04, docs chapter 61) close views inside a building for tools/texture_compare_capture.mjs CAMS=: per scene of
// a SCENES file, a view down the longest corridor (or across the hall) and a view of a window from inside a room.
//   node tools/inside_cams.mjs <scenes.json> <out cams.json>
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { buildingFacts } from '../src/diorama/buildingMeasure.js';
const [,, scenesPath, outPath] = process.argv;
const scenes = JSON.parse(fs.readFileSync(scenesPath, 'utf8'));
const cams = {};
for (const [name, spec] of scenes) {
  const r = generateDiorama({ text: spec.text, mode: spec.mode, seed: spec.seed });
  const F = buildingFacts(r);
  if (!F) continue;
  const list = [];
  const y = (F.rooms[0].floor || 0) * 3.6 + 1.5;
  // the corridor (or the hall): its longest straight run of rectangles in one row or column
  const hub = F.rooms.find(m => m.role === 'corridor') || F.rooms.find(m => m.role === 'hall');
  if (hub) {
    const xs = hub.rects.map(q => (q[0] + q[2]) / 2), zs = hub.rects.map(q => (q[1] + q[3]) / 2);
    const rows = new Map();
    hub.rects.forEach((q, i) => { const k = 'z' + zs[i]; rows.set(k, [...(rows.get(k) || []), i]); const k2 = 'x' + xs[i]; rows.set(k2, [...(rows.get(k2) || []), i]); });
    const [k, idx] = [...rows.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    const along = k[0] === 'z';
    const ends = idx.map(i => (along ? xs[i] : zs[i])).sort((a, b) => a - b);
    const fixed = along ? zs[idx[0]] : xs[idx[0]];
    const at = along ? [ends[0], y, fixed] : [fixed, y, ends[0]];
    const len = ends[ends.length - 1] - ends[0];
    list.push({ view: 'c-corridor', at, face: along ? [1, 0] : [0, 1], dist: Math.max(4, len), up: 0.1 });
  }
  // a window seen from inside: the first room (not the corridor) with an outer wall
  const room = F.rooms.find(m => m.role !== 'corridor' && m.role !== 'garden' && m.windows > 0 && m.outer.length);
  if (room) {
    const e = room.outer[0];
    const mid = (e.from + e.to) / 2;
    const at = e.nx ? [e.at, y + 0.2, mid] : [mid, y + 0.2, e.at];
    list.push({ view: 'c-window', at, face: [-e.nx, -e.nz], dist: 3.4, up: -0.2 });
  }
  cams[name] = list;
}
fs.writeFileSync(outPath, JSON.stringify(cams, null, 1));
console.log(Object.keys(cams).length, 'scenes');
