// (2026-12-09, docs chapter 66) Recheck 9: an island looked like square blocks on a square sea plate, and its 灯台の岬
// was no cape. The island's outer corners are rounded, a sand shore waves round it, the sea is cut round (and fills the
// bays between blocks), and the lighthouse stands on a point out past the cape's block; every area is still walked to.
// The overview camera fits a long island (the cape's point out along the view) without running away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { walkTown } from '../tools/town_walk.mjs';
import { ISLAND_CASES } from '../tools/island_shape_check.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { shapeIsland } from '../src/diorama/plans/town.js';
import { TileMap } from '../src/diorama/terrain.js';
import { createRng } from '../src/diorama/rng.js';
import { fitView } from '../src/diorama/render/fitView.js';

const MARGIN = 28; // plans/town.js: the town's reported size is its blocks plus this all round

for (const [text, mode, seed] of ISLAND_CASES) {
  test(`island (ch.66): every area walked, lighthouse out on its point — ${text} (${seed})`, async () => {
    const w = await walkTown(text, mode, seed);
    assert.deepEqual(w.missed, [], JSON.stringify(w.missed));
    const r = generateDiorama({ text, mode, seed });
    assert.ok(r.report.checks.every(c => c.ok));
    const door = r.objects.find(o => /^灯台\d*・入口/.test(o.name));
    assert.ok(door, 'a lighthouse with an entrance');
    const [hw, hd] = r.plan.town.size.map(v => v / 2 - MARGIN);
    assert.ok(Math.abs(door.pos[0]) > hw || Math.abs(door.pos[2]) > hd, `lighthouse at ${door.pos} inside the blocks ±${hw}, ±${hd}`);
  });
}

test('island (ch.66): outer corners rounded, sand then sea round the land, nothing far out, a bay filled with sea', () => {
  // an L of three 40 m blocks: (0,0) (1,0) (0,1); the cell at (1,1) is a bay
  const S = 40, ext = 26, map = new TileMap(2 * S + 2 * ext + 56, 2 * S + 2 * ext + 56);
  const all = [[0, 0, 'harbor'], [1, 0, 'cape'], [0, 1, 'homes']].map(([gx, gy, kind]) => {
    const rect = { x0: -S + gx * S, z0: -S + gy * S, x1: gx * S, z1: (gy + 1) * S - S };
    return { gx, gy, kind, h: 0.6, rect, cx: (rect.x0 + rect.x1) / 2, cz: (rect.z0 + rect.z1) / 2, gates: {} };
  });
  for (const A of all) map.rect(A.rect.x0, A.rect.z0, A.rect.x1, A.rect.z1, { h: A.h, s: 'grass', blk: A.kind });
  shapeIsland(map, all, { rng: createRng(5) });
  const at = (x, z) => map.get(map.ci(x), map.cj(z));
  // the block (0,0)'s outer corner (-40,-40) is cut, a point well inside it stays
  assert.equal(at(-39, -39)?.blk, undefined);
  assert.equal(at(-30, -30)?.blk, 'harbor');
  // round the land: sand or water, and the map's far corners empty
  assert.ok(['sand', 'water'].includes(at(-S - 3, -20)?.s));
  assert.equal(at(-S - ext - 26, -S - ext - 26), null);
  // the bay at block (1,1) is sea, no hole in it
  assert.ok(['sand', 'water'].includes(at(S / 2, S / 2)?.s), JSON.stringify(at(S / 2, S / 2)));
  // the cape got a point with a lot for the lighthouse, out past its block
  const cape = all.find(A => A.kind === 'cape');
  assert.ok(cape.spit, 'cape point');
  const { lot } = cape.spit;
  assert.ok(lot.x0 >= cape.rect.x1 || lot.z1 <= cape.rect.z0 || lot.z0 >= cape.rect.z1, JSON.stringify(lot));
});

test('overview camera (ch.66): a long island seen along its length is fitted, not left far away', () => {
  const r = generateDiorama({ text: ISLAND_CASES[0][0], mode: ISLAND_CASES[0][1], seed: ISLAND_CASES[0][2] });
  const cam = new PerspectiveCamera(36, 2.68, 0.1, 5000);
  const v = fitView(r.report.camera, cam, 0.95);
  cam.position.set(...v.position); cam.lookAt(...v.target); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const p = new Vector3();
  for (const q of r.report.camera.points) { p.set(...q).project(cam); assert.ok(p.z < 1); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  // fills the frame (one side near the edge), nothing off it
  assert.ok(Math.max(x1 - x0, y1 - y0) > 1.5, JSON.stringify({ x0, x1, y0, y1 }));
  assert.ok(x0 >= -1.05 && x1 <= 1.05 && y0 >= -1.05 && y1 <= 1.05, JSON.stringify({ x0, x1, y0, y1 }));
});
