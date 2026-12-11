// docs chapter 46: place words reach the assembled skeletons' parts, presses change the whole look, wide courses are
// framed on their plateaus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { stageTags } from '../src/diorama/tags.js';
import { placesIn, placeShown } from '../src/diorama/placeWords.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';

const pressSeeds = () => { const s = [measuringSeed(0)]; for (let i = 1; i < 5; i++) s.push(editorSeed({ variation: true, previousSeed: s[i - 1] })); return s; };

test('place words are read from a request', () => {
  assert.deepEqual(placesIn('港の倉庫街で銃撃戦').map(q => q.id), ['harbor', 'warehouse']);
  assert.deepEqual(placesIn('止まった電車が並ぶ車両基地で撃ち合い').map(q => q.id), ['station']);
  assert.deepEqual(placesIn('夜市の屋台が並ぶ通りで撃ち合い').map(q => q.id), ['market']);
  assert.deepEqual(placesIn('桜の咲く城下町を散歩したい').map(q => q.id), []);
});

test('a harbour request keeps its harbour on the presses (cranes, quay, containers)', () => {
  const seeds = pressSeeds();
  for (const i of [1, 2]) {
    const r = generateDiorama({ text: '港の倉庫街で銃撃戦', mode: 'fps', seed: seeds[i], vary: i });
    assert.equal(r.report.layout, 'assembled');
    const tags = stageTags(r.objects, r.report.layout, r.report.themeId);
    assert.ok(placeShown('harbor', tags) && placeShown('warehouse', tags), `press ${i}: ${[...tags].join(',')}`);
    assert.ok(r.objects.some(o => /港のクレーン/.test(o.name)), 'the docks cranes stand in the water');
    assert.ok(r.report.checks.every(c => c.ok));
  }
});

test('the five builds of one FPS sentence differ in rim, floor and use of height', () => {
  const seeds = pressSeeds();
  const looks = seeds.map((seed, i) => generateDiorama({ text: '廃工場でチーム戦', mode: 'fps', seed, ...(i ? { vary: i } : {}) }).plan.variant.look);
  const combos = new Set(looks.map(l => `${l.edge}|${l.floor}|${l.heightUse}`));
  assert.equal(combos.size, 5);
  // (2026-12-10, docs chapter 72) a sentence that says no water gets no water rim: the cliff and the wall both come
  assert.deepEqual([...new Set(looks.map(l => l.edge))].sort(), ['cliff', 'wall']);
});

test('a type keeps its automatic cover walls as before (no style)', () => {
  const r = generateDiorama({ text: '港の倉庫街で銃撃戦', mode: 'fps', seed: measuringSeed(0) });
  assert.equal(r.report.layout, 'docks');
  const walls = r.objects.filter(o => /射線を切る壁/.test(o.name));
  for (const w of walls) assert.equal(w.diorama.parts.length, 3);
});

test('an assembled course is framed on its plateaus, not the whole lattice', () => {
  const seeds = pressSeeds();
  const r = generateDiorama({ text: 'お菓子の国のアスレチック', mode: 'athletic', seed: seeds[3], vary: 3 });
  const terrain = r.objects.find(o => o.diorama?.kind === 'terrain');
  const b = r.report.camera.bounds;
  assert.ok(b.max[0] - b.min[0] < terrain.size[0] - 10, `${b.max[0] - b.min[0]} vs ${terrain.size[0]}`);
  assert.ok(r.objects.some(o => o.name === '台地の縁飾り'));
});
