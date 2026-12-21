// (2026-12-22, docs chapter 92) An island said alone (「無人島から脱出する」「南の島を冒険する」「灯台のある小さな島」) is the
// island of chapter 66 (sea all round, rounded coast, sand, the cape), not the lake town: its stage is no longer the lake
// village's twin (novelty.js stageSimilarity under SAME_STAGE), it is walked to every area, and the other island words
// keep their types (湖の島 the lake town, 島めぐり the island hopping, 浮き島 the sky course, 島の洞窟 the cave, a flow
// with a way back the lake town of chapter 73).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { islandAlone, readTownLocal } from '../src/diorama/town.js';
import { stageFingerprint, stageSimilarity, SAME_STAGE } from '../src/diorama/novelty.js';
import { measuringSeed } from '../src/diorama/seeds.js';
import { walkTown } from '../tools/town_walk.mjs';

test('island words (ch.92): one island alone, not a lake island, a peninsula, many islands or a floating one', () => {
  for (const t of ['無人島から脱出する', '南の島を冒険する', '灯台のある小さな島', '孤島で宝探し', '島を探検する']) assert.ok(islandAlone(t), t);
  for (const t of ['湖の島に塔が建つ町を散歩', '半島の先の灯台', '小島を橋でつなぐ島めぐり', '三つの島を橋で行き来できる漁村', '空に浮かぶ浮き島', '島根の町', '川の中の島']) assert.ok(!islandAlone(t), t);
  // an island said alone is the small island; a deserted one has no houses
  assert.equal(readTownLocal('南の島を冒険する').scale, 'village');
  assert.equal(readTownLocal('大きな島を冒険する').scale, 'city');
  assert.equal(readTownLocal('無人島から脱出する').wild, true);
});

test('island types (ch.92): the island of chapter 66 for one island; the other words keep their types', () => {
  const layout = (text, mode = 'free') => generateDiorama({ text, mode, seed: 3 }).report.layout;
  for (const t of ['無人島から脱出する', '南の島を冒険する', '灯台のある小さな島']) assert.equal(layout(t), 'town', t);
  assert.equal(layout('湖の島に塔が建つ町を散歩'), 'lake');
  assert.equal(layout('湖のほとりの小さな村を散歩する'), 'lake');
  assert.equal(layout('小島を橋でつなぐ島めぐりを散歩'), 'islands');
  assert.equal(layout('島の洞窟を探検する'), 'cave');
  assert.equal(layout('半島の先の灯台'), 'harbor');
  assert.equal(layout('森の島で鍵を探して扉を開け、奥まで行くと近道がある'), 'lake');
  assert.notEqual(layout('無人島で撃ち合い', 'fps'), 'town');
  assert.notEqual(layout('南の島のアスレチック', 'athletic'), 'town');
});

test('island stage (ch.92): sea all round, no houses on a deserted island, its own headline, not the lake village\'s twin', () => {
  const lake = generateDiorama({ text: '湖のほとりの小さな村を散歩する', seed: measuringSeed(126) });
  for (const [text, i] of [['南の島を冒険する', 114], ['無人島から脱出する', 115]]) {
    const r = generateDiorama({ text, seed: measuringSeed(i) });
    assert.equal(r.plan.town.island, true, text);
    assert.ok(r.objects.some(o => o.name === '島の地面'), text);
    const sim = stageSimilarity(stageFingerprint(r), stageFingerprint(lake));
    assert.ok(sim < SAME_STAGE, `${text}: ${sim}`);
    assert.ok(r.report.checks.every(c => c.ok), r.report.checks.filter(c => !c.ok).map(c => c.id).join(','));
  }
  const wild = generateDiorama({ text: '無人島から脱出する', seed: 2 });
  assert.ok(!wild.plan.town.areas.some(a => ['homes', 'shops', 'market', 'onsen', 'harbor'].includes(a.kind)), JSON.stringify(wild.plan.town.areas.map(a => a.kind)));
  assert.equal(wild.report.title, '無人島');
  assert.equal(generateDiorama({ text: '南の島を冒険する', seed: 2 }).report.title, '南の島');
});

for (const [text, seed] of [['無人島から脱出する', 7], ['南の島を冒険する', 12], ['灯台のある小さな島', 2201]]) {
  test(`island walk (ch.92): every area is reached on foot — ${text} (${seed})`, async () => {
    const w = await walkTown(text, 'free', seed);
    assert.equal(w.layout, 'town');
    assert.ok(w.areas >= 4, `${w.areas} areas`);
    assert.deepEqual(w.missed, [], JSON.stringify(w.missed));
  });
}
