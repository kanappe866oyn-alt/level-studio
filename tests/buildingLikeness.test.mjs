// (2026-12-04, docs chapter 61 stage 0) the likeness yardstick (src/diorama/buildingMeasure.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { buildingLikeness, buildingFacts, askedKind, RULES } from '../src/diorama/buildingMeasure.js';

test('the building kind is read from the request (an aquarium has no rules)', () => {
  assert.equal(askedKind('学校の中を探検する'), 'school');
  assert.equal(askedKind('病院の中で撃ち合う'), 'hospital');
  assert.equal(askedKind('丘の上のお屋敷'), 'house');
  assert.equal(askedKind('大きな水槽がいくつもある水族館の中を歩く'), null);
  assert.equal(askedKind('駅の中で撃ち合う'), 'station'); // (2026-12-07, docs chapter 62: the station has its rules)
  for (const k of ['school', 'hospital', 'castle', 'house', 'inn', 'office']) assert.ok(RULES[k].length >= 5, k);
});

test('a school inside is measured from its rooms, doors and windows', () => {
  const r = generateDiorama({ text: '学校の中を探検する', mode: 'free', seed: 2102 });
  const L = buildingLikeness(r, '学校の中を探検する');
  assert.equal(L.kind, 'school');
  assert.equal(L.building, true);
  assert.equal(L.items.length, RULES.school.length);
  assert.ok(L.score > 0 && L.score <= 1);
  const F = buildingFacts(r);
  // every room has its rectangles and the doors join rooms of the plan
  assert.ok(F.rooms.every(m => m.rects.length));
  assert.ok(F.rooms.filter(m => m.role !== 'garden').every(m => Number.isFinite(F.steps[m.i])), 'every room reached by doors');
});

test('a stage that is not a building scores 0 on every item; the windows of a school building are counted outside', () => {
  const out = generateDiorama({ text: '学校の中で撃ち合うチーム戦', mode: 'fps', seed: 2107 });
  const L = buildingLikeness(out, '学校の中で撃ち合うチーム戦');
  if (!out.plan.floorGraph) { assert.equal(L.building, false); assert.equal(L.score, 0); }
  const yard = generateDiorama({ text: '学校と校庭', mode: 'free', seed: 2105 });
  const F = buildingFacts(yard);
  assert.ok(F.rooms.some(m => m.windows > 0), 'the outside windows of the school building');
});

// (stage 1) the kinds' rules: a school / hospital / inn walked through is a corridor with its must rooms along it
test('a school, hospital and inn inside keep their must rooms along a corridor, with windows, over five builds', async () => {
  const { BUILDING_RULES } = await import('../src/diorama/buildingRules.js');
  for (const [text, kind] of [['学校の中を探検する', 'school'], ['病院の中を探検する', 'hospital'], ['旅館の中を探検する', 'inn']]) {
    const shapes = new Set();
    for (let s = 0; s < 5; s++) {
      const r = generateDiorama({ text, mode: 'free', seed: 3100 + s * 17 });
      assert.ok(r.report.checks.every(c => c.ok), `${text} ${s}: ${r.report.checks.filter(c => !c.ok).map(c => c.id)}`);
      shapes.add(r.plan.variant.shape);
      const L = buildingLikeness(r, text);
      const missing = L.items.filter(x => !x.ok).map(x => x.id).filter(id => id !== 'stairs');
      assert.deepEqual(missing, [], `${text} ${s}`);
      const names = r.plan.floorGraph.rooms.map(m => m.name.replace(/[0-9]+$/, ''));
      for (const t of BUILDING_RULES[kind].must) assert.ok(names.includes(t.name), `${text} has ${t.name}`);
    }
    assert.ok(shapes.size >= 2, `${text}: the corridor's shape changes (${[...shapes]})`);
  }
});

// (stage 2) storeys: the words, the stairs in the same cells on every floor, every room of every floor walked to
test('floors: 「3階建て」 gives three storeys joined by stairs in the same place, every room reached', async () => {
  const { askedFloors, FLOOR_H, SLAB } = await import('../src/diorama/floors.js');
  assert.equal(askedFloors('3階建ての学校'), 3);
  assert.equal(askedFloors('三階建ての病院'), 3);
  assert.equal(askedFloors('平屋の学校'), 1);
  assert.equal(askedFloors('学校の2階も見たい'), 2);
  assert.equal(askedFloors('学校の中'), 0);
  const r = generateDiorama({ text: '3階建ての学校の中を探検する', mode: 'free', seed: 2117 });
  assert.ok(r.report.checks.every(c => c.ok), r.report.checks.filter(c => !c.ok).map(c => c.detail).join());
  const fg = r.plan.floorGraph;
  assert.equal(fg.floors, 3);
  const stairs = fg.rooms.filter(m => m.role === 'stairs');
  assert.equal(new Set(stairs.map(m => m.floor)).size, 3);
  for (const f of [1, 2]) assert.ok(stairs.filter(m => m.floor === f).every(m => stairs.some(q => !q.floor && q.rects.join() === m.rects.join())), 'stairs above stairs');
  assert.ok(r.objects.some(o => o.diorama?.floor === 2), 'pieces of the top floor carry diorama.floor');
  // the lights under a floor above: their lit underside above a jump's head (3.18 m) and under the slab (3.45 m)
  const lit = r.objects.filter(o => !o.diorama?.floor).flatMap(o => (o.diorama?.parts || []).filter(p => p.m === 'glow' && p.s[1] <= 0.03).map(p => o.pos[1] + p.p[1] - p.s[1] / 2));
  assert.ok(lit.length > 0 && lit.every(y => y > 3.18 && y < FLOOR_H - SLAB), `lights ${Math.min(...lit)}..${Math.max(...lit)}`);
  const L = buildingLikeness(r, '学校の中');
  assert.equal(L.items.find(x => x.id === 'stairs').ok, true);
});

test('floors: the walker of the test play climbs to every room of every floor (node, walkingPhysics)', async () => {
  const { walkRooms } = await import('../tools/diorama_room_walk.mjs');
  const r = generateDiorama({ text: '病院の中を探検する', mode: 'free', seed: 2103 });
  const rows = walkRooms(r);
  assert.ok(rows.length > 20);
  assert.deepEqual(rows.filter(x => !x.ok), []);
});

// (stage 3) the outside of a school or a house: its inside is the floor plan, entered from the gate, every floor
test('grounds: a school and a house seen from their grounds have their floor plan inside, walked into from the gate', async () => {
  const { walkRooms } = await import('../tools/diorama_room_walk.mjs');
  for (const [text, seed, kind] of [['学校と校庭', 2105, 'school'], ['丘の上のお屋敷', 2106, 'house']]) {
    const r = generateDiorama({ text, mode: 'free', seed });
    assert.ok(r.report.checks.every(c => c.ok), `${text}: ${r.report.checks.filter(c => !c.ok).map(c => c.id + ' ' + c.detail)}`);
    assert.ok(['campus', 'manor'].includes(r.report.layout));
    const fg = r.plan.floorGraph;
    assert.equal(fg.building, kind);
    assert.ok(fg.rooms.length >= 8, `${text}: ${fg.rooms.length} rooms`);
    assert.ok(r.objects.some(o => o.diorama?.roof), 'the roof is its own piece');
    assert.ok(r.report.checks.some(c => c.id === 'allRooms'), 'every room from the gate is checked');
    assert.deepEqual(walkRooms(r).filter(x => !x.ok), [], `${text}: walked with the test play's physics`);
  }
});

test('words: 「〜の中」「館内」「校舎内」 are the inside only, 「学校」「お屋敷」 the outside with the inside', () => {
  const layout = t => generateDiorama({ text: t, mode: 'free', seed: 5, maxAttempts: 1 }).report.layout;
  for (const t of ['学校の中を探検する', '館内を探検', '校舎内を歩く', 'お屋敷の中']) assert.equal(layout(t), 'mansion', t);
  assert.equal(layout('学校と校庭'), 'campus');
  assert.equal(layout('丘の上のお屋敷'), 'manor');
});

// (stage 5) headlines from the building, 「〜の中で撃ち合う」 indoors
test('headlines: a building type is headed by the building, its card without the world name', () => {
  for (const [text, mode, title] of [['病院の中を探検する', 'free', '病院の中'], ['お城の中を探検する', 'free', 'お城の中'], ['学校の中を探検する', 'free', '学校の中'], ['学校の校舎の中を探検', 'free', '学校の校舎の中'], ['学校と校庭', 'free', '学校と校庭'], ['病院の中で撃ち合うチーム戦', 'fps', '病院の中']]) {
    const r = generateDiorama({ text, mode, seed: 5, maxAttempts: 1 });
    assert.equal(r.report.title, title, text);
    assert.equal(r.report.themeShown, false, text);
  }
});

test('words: 「〜の中で撃ち合う」 is the indoor fight for any building; 「オフィスビルの中を見て回る」 the inside', () => {
  for (const t of ['学校の中で撃ち合うチーム戦', '病院の中で撃ち合うチーム戦', 'お城の中で撃ち合う', '駅の中で撃ち合う', '旅館の中で撃ち合う', '館内で撃ち合う']) {
    const r = generateDiorama({ text: t, mode: 'fps', seed: 2111, maxAttempts: 1 });
    assert.equal(r.report.layout, 'indoor', t);
  }
  assert.equal(generateDiorama({ text: 'オフィスビルの中を見て回る', mode: 'free', seed: 5, maxAttempts: 1 }).report.layout, 'mansion');
  // an outdoor place with 「の中」 is not a building: 森の中 stays outside
  assert.notEqual(generateDiorama({ text: '森の中を探検する', mode: 'free', seed: 5, maxAttempts: 1 }).report.layout, 'mansion');
  assert.notEqual(generateDiorama({ text: '峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ', mode: 'fps', seed: 5, maxAttempts: 1 }).report.layout, 'indoor');
});
