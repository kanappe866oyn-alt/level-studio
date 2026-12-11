// (2026-11-28, docs chapter 55) Fixes from the sixth recheck (0.1.85, textures): town floors and walls, trims and the
// panelled facilities' tops, the volcano demo's start.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NATURE, natureFamily, materialKey } from '../src/diorama/render/geometry.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { walkFromStart } from '../tools/diorama_start_walk.mjs';

const VOLCANO = '溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック';

test('town floors are the own 1 m slabs with a photo grain; their sides and trims are the cut stone with deep joints', () => {
  assert.equal(NATURE.stone.own, 'stone');
  assert.equal(NATURE.stone.grain, 'Concrete034');
  assert.equal(NATURE.stone.tile, 2);
  assert.equal(NATURE.stoneSide.file, 'Bricks113A');
  assert.equal(NATURE.trim.file, 'Bricks113A');
  // the photos dropped in this chapter are named by no family and are not shipped
  const named = JSON.stringify(NATURE);
  for (const gone of ['PavingStones128', 'Tiles143']) {
    assert.ok(!named.includes(gone), gone);
    assert.ok(!fs.existsSync(`public/textures/ambientcg/${gone}_Color.jpg`), gone);
  }
});

test('the lake rim of the forest village wears the trim stone; toy islands keep their own picture', () => {
  const r = generateDiorama({ text: '森の中の湖のほとりの村', mode: 'free', seed: 1012 });
  const rims = r.objects.flatMap(o => o.diorama?.parts || []).filter(p => p.g === 'box' && Math.abs(p.s[1] - 0.55) < 1e-6 && Math.min(p.s[0], p.s[2]) === 0.3);
  assert.ok(rims.length >= 20);
  for (const p of rims) { assert.equal(p.tx, 'trim'); assert.equal(natureFamily(p).id, 'trim'); assert.match(materialKey(p), /\|ntrim$/); }
  const toy = generateDiorama({ text: 'おもちゃ工場で跳び回るアスレチック', mode: 'athletic', seed: 1009 });
  assert.ok(!toy.objects.flatMap(o => o.diorama?.parts || []).some(p => p.tx === 'trim'));
});

test('the canyon dam (a panelled facility in the open) has grass and soil tops; its walls stay panels', () => {
  const r = generateDiorama({ text: '赤い峡谷の台地を歩く', mode: 'free', seed: 1013 });
  const parts = r.objects.flatMap(o => o.diorama?.parts || []);
  assert.ok(parts.filter(p => p.tx === 'grass').length >= 10);
  assert.ok(parts.filter(p => p.tx === 'ground').length >= 10);
  assert.ok(parts.filter(p => p.tx === 'panel').length >= 10);
});

test('the volcano demo start faces its course and a straight walk does not end in the lava', () => {
  for (const seed of [435573165, 1, 2, 3]) {
    const r = generateDiorama({ text: VOLCANO, mode: 'athletic', seed });
    const w = walkFromStart(r);
    assert.equal(w.fell, null, `${seed} ${JSON.stringify(w)}`);
    assert.ok(w.metres >= 5, `${seed} ${JSON.stringify(w)}`);
  }
  // seed 435573165 leaves the start plaza east, toward its first checkpoint
  const r = generateDiorama({ text: VOLCANO, mode: 'athletic', seed: 435573165 });
  const [x, , z] = r.report.playStart, [lx, , lz] = r.report.playLookAt;
  assert.ok(Math.abs(Math.atan2(lz - z, lx - x)) < 0.05, JSON.stringify(r.report.playLookAt));
});
