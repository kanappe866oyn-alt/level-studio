// (2026-12-04, docs chapter 61 stage 4) a view down into the hall (from 4 m up, over its walls) for each scene of a
// SCENES file: tools/texture_compare_capture.mjs CAMS=
//   node tools/hall_cams.mjs <scenes.json> <out cams.json>
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
const [,, scenesPath, outPath] = process.argv;
const cams = {};
for (const [name, spec] of JSON.parse(fs.readFileSync(scenesPath, 'utf8'))) {
  const r = generateDiorama({ text: spec.text, mode: spec.mode, seed: spec.seed });
  const hall = r.plan.floorGraph?.rooms.find(m => m.role === 'hall' && !m.floor);
  if (!hall) continue;
  const flip = r.report.mirrored ? -1 : 1;
  const cx = hall.rects.reduce((s, q) => s + flip * (q[0] + q[2]) / 2, 0) / hall.rects.length, cz = hall.rects.reduce((s, q) => s + (q[1] + q[3]) / 2, 0) / hall.rects.length;
  cams[name] = [{ view: 'c-hall', at: [cx, 0.5, cz], face: [0, 1], dist: 7, up: 6 }];
}
fs.writeFileSync(outPath, JSON.stringify(cams, null, 1));
console.log(Object.keys(cams).length);
