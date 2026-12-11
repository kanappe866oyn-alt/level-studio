// (2026-12-08, docs chapter 65) Recheck 9's smaller fixes: one throne room / gym in a mirrored building, a building's own
// look (buildingRules.js BUILDING_LOOKS), the resume card's title, the refusal said with the chosen room's name, a forest
// as wide as the place chosen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { applyEdit, roomOf } from '../src/diorama/regenerate.js';
import { readEditLocal } from '../src/diorama/editWords.js';
import { BUILDING_LOOKS } from '../src/diorama/buildingRules.js';
import { oneOf } from '../src/diorama/floorGraph.js';
import { draftTitle } from '../src/core/draftStorage.js';

test('a mirrored building has one throne room (recheck 9: 西の玉座の間・東の玉座の間)', () => {
  for (const [text, mode, seed] of [['お城の中を探検する', 'free', 2104], ['お城の中', 'free', 2112], ['お城の中を散策する', 'free', 103], ['お城の中で撃ち合う', 'fps', 8]]) {
    const r = generateDiorama({ text, mode, seed });
    const rooms = r.plan.floorGraph.rooms.filter(m => oneOf(m));
    const names = rooms.map(m => m.name);
    assert.equal(names.filter(n => /玉座/.test(n)).length, 1, `${text} ${seed}: ${names}`);
    assert.ok(names.every(n => !/^(西|東)の/.test(n)), names.join(','));
    assert.ok(r.report.checks.every(c => c.ok), text);
  }
});

test('a hospital and a mansion no longer look alike: own walls and grounds (a car park in front of the hospital)', () => {
  const wallOf = r => r.objects.flatMap(o => o.diorama?.parts || []).filter(p => p.g === 'box' && p.s[1] > 2.5 && p.s[1] < 3.4).map(p => p.c);
  const mansion = generateDiorama({ text: 'お屋敷の中を探検する', mode: 'free', seed: 2101 });
  const hospital = generateDiorama({ text: '病院の中を探検する', mode: 'free', seed: 2103 });
  assert.ok(wallOf(hospital).includes(BUILDING_LOOKS.hospital.wall));
  assert.ok(wallOf(mansion).includes(BUILDING_LOOKS.house.wall));
  assert.ok(hospital.objects.some(o => o.name === '駐車場'));
  assert.ok(!mansion.objects.some(o => o.name === '駐車場'));
  assert.ok(generateDiorama({ text: '学校の中を探検する', mode: 'free', seed: 2102 }).objects.some(o => o.name === '校庭'));
});

test('the resume card is titled by the stage headline', () => {
  assert.equal(draftTitle({ project: { metadata: { theme: '', design_rationale: { diorama: { title: '学校と校庭' } } } } }), '学校と校庭');
  assert.equal(draftTitle({ project: { metadata: { theme: '空の島' } } }), '空の島');
  assert.equal(draftTitle({ project: { metadata: {} } }), 'テーマ未設定のステージ');
});

test('edits: the refusal names the chosen room; a forest grows with the place chosen', () => {
  const text = '学校と校庭', seed = 2105;
  const r = generateDiorama({ text, mode: 'free', seed });
  const session = { report: r.report, plan: r.plan, request: { text, seed, layout: r.report.layout } };
  const lib = r.objects.find(o => o.name === '図書室');
  const R = roomOf(r.objects, r.plan, lib);
  if (R?.room.role === 'hall') {
    const out = applyEdit({ objects: r.objects, session, selection: { id: lib.id, point: [lib.pos[0], 0, lib.pos[2]] }, reading: readEditLocal('この部屋を保健室に'), serial: 1 });
    assert.equal(out.ok, false);
    assert.match(out.reason, /「図書室」/);
    assert.doesNotMatch(out.reason, /大広間・ホール/);
  }
  const ground = r.objects.find(o => o.diorama?.kind === 'terrain');
  const forest = applyEdit({ objects: r.objects, session, selection: { id: ground.id, point: [-20, 0, 15] }, reading: readEditLocal('ここに森を足して'), serial: 2 });
  assert.ok(forest.ok, forest.reason);
  const trees = forest.objects.filter(o => !r.objects.includes(o) && /森/.test(o.name)).reduce((n, o) => n + (o.diorama.models?.length || 0), 0);
  assert.ok(trees >= 20, `${trees} trees`);
});
