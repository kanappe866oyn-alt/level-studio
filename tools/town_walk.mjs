// (2026-12-08, docs chapter 65) Cross a whole town or island the way the test play walks (tools/diorama_room_walk.mjs
// walkRooms: walkingPhysics.advanceWalker frame by frame along the checker's path) from the start to every area.
// Recheck 9 found steps the checker let through (0.77 m and 0.85 m on island seed 2201): this is the test-play side.
//   node tools/town_walk.mjs                       (the cases below)
//   CASES='[["…の島をまるごと","free",2201]]' OUT=output/…/walk.json node tools/town_walk.mjs
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';

export const TOWN_WALK_CASES = [
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 2201],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 1912795489],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 7],
  // (2026-12-10, docs chapter 71) recheck 10: seed 8 fell into the sea off the road by the bay (4/5); 31 for one more
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 8],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 31],
  ['駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい', 'free', 7],
];

export async function walkTown(text, mode, seed) {
  // (CASES='[]' keeps the room-walk tool's own list from running when it is imported)
  process.env.CASES ??= '[]';
  const { walkRooms } = await import('./diorama_room_walk.mjs');
  const r = generateDiorama({ text, mode, seed });
  const t0 = Date.now();
  const rows = walkRooms(r);
  return { text, mode, seed, title: r.report.title, layout: r.report.layout, checks: r.report.checks.map(c => `${c.id}:${c.ok}`).join(','), areas: rows.length, walked: rows.filter(x => x.ok).length, missed: rows.filter(x => !x.ok), ms: Date.now() - t0 };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const cases = process.env.TOWN_CASES ? JSON.parse(process.env.TOWN_CASES) : TOWN_WALK_CASES;
  const out = [];
  for (const [text, mode, seed] of cases) {
    const w = await walkTown(text, mode, seed);
    out.push(w);
    console.log(`${text} (${mode}, ${seed}) ${w.walked}/${w.areas}`, w.missed.map(x => `${x.room}:${x.why || x.left + 'm'}${x.fell ? '(落ちた)' : ''}`).join(' '));
  }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
}
