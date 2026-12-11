// (2026-12-09, docs chapter 69) High places and underground: a tower climbed inside up to its roof, a basement (B1, B2)
// under a building, a cave with a mouth on the outside ground, a road along a cliff top. The reading names kinds only
// (地下がある, 塔を上る); the code places every floor, stair and passage. Every floor and basement room is reached with
// the test play's own walk; sentences without up/down words keep their old shape (tools/same_shape_check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { readVerticalWords, verticalAsked, verticalView, basementOf, VERTICAL_IDS } from '../src/diorama/vertical.js';
import { readBlueprint, blueprintPrompt } from '../src/diorama/ai.js';
import { floorName } from '../src/diorama/floors.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';

test('vertical words: kinds only, and words that mean something else are left alone', () => {
  assert.deepEqual(readVerticalWords('地下室のあるお屋敷'), ['basement']);
  assert.ok(readVerticalWords('地下2階まであるお城').includes('basement2'));
  assert.ok(readVerticalWords('塔の中を上って屋上へ').includes('tower'));
  assert.ok(readVerticalWords('洞窟を探検する').includes('cave'));
  assert.ok(readVerticalWords('崖の上の道を歩く').includes('cliff_path'));
  assert.deepEqual(readVerticalWords('時計塔の中'), []);
  assert.deepEqual(readVerticalWords('五重塔の上まで'), []);
  assert.deepEqual(readVerticalWords('地下施設で撃ち合う').includes('basement'), false);
  assert.deepEqual(readVerticalWords('海辺の町を散歩する'), []);
  assert.equal(basementOf(['basement']), 1);
  assert.equal(basementOf(['basement2']), 2);
  assert.equal(basementOf([]), 0);
});

test('the reading picks the type: cave, tower inside, cliff road; other modes are unchanged', () => {
  assert.equal(verticalView('洞窟を探検する', 'free', null), 'cave');
  assert.equal(verticalView('塔の中を上って屋上へ', 'free', null), 'mansion');
  assert.equal(verticalView('崖の上の道を歩く', 'free', null), 'valley');
  assert.equal(verticalView('洞窟を探検する', 'fps', 'arena'), 'arena');
});

test('the AI names vertical kinds only; unknown kinds are dropped; no coordinates are asked for', () => {
  assert.deepEqual(readBlueprint({ vertical: ['basement', 'elevator', 'tower', 'basement'] }).vertical, ['basement', 'tower']);
  assert.equal(readBlueprint({ vertical: [] }).vertical, undefined);
  const prompt = blueprintPrompt('地下のある屋敷');
  assert.match(prompt, /vertical/);
  for (const id of VERTICAL_IDS) assert.ok(prompt.includes(id));
  assert.deepEqual(verticalAsked({ text: '古いお屋敷', blueprint: { vertical: ['basement'] } }), ['basement']);
});

test('floor names go below the ground', () => {
  assert.equal(floorName(-2), '地下2階');
  assert.equal(floorName(-1), '地下1階');
  assert.equal(floorName(0), '1階');
  assert.equal(floorName(3), '4階');
});

const CASES = [
  ['塔の中を上って屋上へ', 'free', 1, 'mansion'],
  ['地下2階まであるお城の中を探検する', 'free', 5, 'mansion'],
  ['地下室のあるお屋敷', 'free', 3, 'manor'],
  ['洞窟を探検する', 'free', 5, 'cave'],
  ['崖の上の道を歩く', 'free', 16, 'valley'],
];

for (const [text, mode, seed, layout] of CASES) {
  test(`every room is reached with the test play's own walk: ${text}`, () => {
    const r = generateDiorama({ text, mode, seed });
    assert.equal(r.report.layout, layout);
    const rows = walkRooms(r);
    assert.ok(rows.length > 0);
    assert.deepEqual(rows.filter(x => !x.ok).map(x => x.room), []);
  });
}

test('basement floors, a roof deck and a cave ceiling are marked for 見る階', () => {
  const castle = generateDiorama({ text: '地下2階まであるお城の中を探検する', mode: 'free', seed: 5 });
  const floors = new Set(castle.objects.map(o => o.diorama?.floor).filter(f => f !== undefined));
  assert.ok(floors.has(-1) && floors.has(-2));
  assert.ok(castle.objects.some(o => o.tags?.includes?.('basement') || o.diorama?.floor === -2));
  const tower = generateDiorama({ text: '塔の中を上って屋上へ', mode: 'free', seed: 1 });
  assert.ok(tower.objects.some(o => o.diorama?.deck));
  const cave = generateDiorama({ text: '洞窟を探検する', mode: 'free', seed: 5 });
  assert.ok(cave.objects.some(o => o.diorama?.roofName === '岩の天井'));
  assert.ok((cave.plan.districts || []).some(d => d.name === '洞窟の入口'));
});

test('a press of 「別の配置で作る」 changes the cave', () => {
  const a = generateDiorama({ text: '洞窟を探検する', mode: 'free', seed: 5 });
  const b = generateDiorama({ text: '洞窟を探検する', mode: 'free', seed: 9 });
  const key = r => r.objects.map(o => o.pos.map(v => Math.round(v)).join(',')).join(';');
  assert.notEqual(key(a), key(b));
});
