// (2026-12-08, docs chapter 65) Recheck 9: a town or island is crossed the way the test play walks
// (tools/diorama_room_walk.mjs walkRooms: walkingPhysics.advanceWalker frame by frame along the checker's path), to
// every area; the steps of slopes and stone stairs are walked from their foot (a curb on the slope's sides, the
// stairs' rails stop a body); the checker walks a step up as the walker does; 小さな／大きな size a town or island.
import test from 'node:test';
import assert from 'node:assert/strict';
import { walkTown } from '../tools/town_walk.mjs';
import { readTownLocal, townTitle, townScaleWord } from '../src/diorama/town.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { buildNavigation } from '../src/diorama/validate.js';
import { Kit, stairs } from '../src/diorama/kit.js';

const WALKS = [
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 2201],
  ['港と砂浜と灯台の岬と裏山がある島をまるごと', 'free', 2201],
  ['駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい', 'free', 7],
  ['駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい', 'free', 11],
];
for (const [text, mode, seed] of WALKS) {
  test(`town walk (ch.65): every area is reached on foot — ${text} (${seed})`, async () => {
    const w = await walkTown(text, mode, seed);
    assert.equal(w.layout, 'town');
    assert.ok(w.areas >= 5, `${w.areas} areas`);
    assert.deepEqual(w.missed, [], JSON.stringify(w.missed));
  });
}

test('checker (ch.65): a step up is only taken where the walker\'s body gets up it', () => {
  // ground 0.6 m high; beside it, across one edge, a cell 1.11 m and the next one 1.37 m (a slope's side, recheck 9)
  const box = (id, x0, z0, x1, z1, top) => ({ id, type: 'box', role: 'platform', pos: [(x0 + x1) / 2, (top - 2) / 2, (z0 + z1) / 2], size: [x1 - x0, top + 2, z1 - z0], rot: [0, 0, 0], color: '#888' });
  const objects = [box('g', -34.2525, 24, -20, 31.9999, 0.6), box('a', -28, 32, -26, 40, 1.11), box('b', -30, 32, -28, 40, 1.37)];
  const nav = buildNavigation(objects);
  let ups = 0;
  for (let i = 0; i < nav.nodes.length; i++) {
    const n = nav.nodes[i];
    if (Math.abs(n.h - 0.6) > 0.01) continue;
    for (const j of nav.neighbours(i)) {
      const m = nav.nodes[j];
      if (m.h < 0.7) continue;
      ups++;
      // never straight onto the 1.37 m cell, and onto the 1.11 m one only clear of the 1.37 m corner
      assert.ok(Math.abs(m.h - 1.11) < 0.01, `up to ${m.h} at ${m.x},${m.z}`);
      // (the spots sit as on island 2201: 0.0025 m off the cells' edges)
      const t = Math.max(0, Math.min(1, ((-28 - n.x) * (m.x - n.x) + (32 - n.z) * (m.z - n.z)) / ((m.x - n.x) ** 2 + (m.z - n.z) ** 2)));
      const gap = Math.hypot(n.x + (m.x - n.x) * t + 28, n.z + (m.z - n.z) * t - 32);
      assert.ok(gap > 0.5, `grazes the 1.37 m corner (${gap.toFixed(2)} m): ${n.x},${n.z} → ${m.x},${m.z}`);
    }
  }
  assert.ok(ups > 0, 'the 1.11 m cell is still stepped onto');
});

test('kit (ch.65): stairs with a guard stop a body on both sides from the second step; without it, no side colliders', () => {
  const count = guard => { const k = new Kit(); stairs(k, { width: 5, rise: 3, run: 6, color: '#888', guard }); return k.colliders.filter(c => !c.walk).length; };
  assert.equal(count(false), 0);
  assert.equal(count(true), 2 * (Math.ceil(3 / 0.3) - 1));
});

test('town size words (ch.65): 小さな is the village size, 大きな the big town; the card says it was followed', () => {
  assert.equal(townScaleWord('港と砂浜と灯台の岬と裏山がある小さな島をまるごと'), 'village');
  assert.equal(townScaleWord('港と神社と裏山がある大きな島をまるごと'), 'city');
  assert.equal(townScaleWord('港と砂浜の島をまるごと'), null);
  const f = readTownLocal('駅と商店街と学校と神社がある小さな町をまるごと');
  assert.equal(f.scale, 'village');
  assert.match(townTitle(f), /の町$/);
  const r = generateDiorama({ text: '港と砂浜と灯台の岬と裏山がある小さな島をまるごと', mode: 'free', seed: 2201 });
  assert.equal(r.plan.town.scale, 'village');
  const size = r.report.fidelity.items.find(i => i.kind === 'size');
  assert.equal(size.status, 'met', size.reason);
  assert.match(size.reason, /小さな島を作りました/);
  assert.equal(r.report.fidelity.met, r.report.fidelity.total);
});
