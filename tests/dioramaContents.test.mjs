// Contents (2026-11-15): the centre piece, scenery and rooms a request asks for (src/diorama/contents.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractContentsLocal, readContents } from '../src/diorama/contents.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { readBlueprint } from '../src/diorama/ai.js';

const tagged = (objects, tag) => objects.filter(o => o.role === 'diorama' && (o.diorama?.tags || []).includes(tag));
const clean = r => r.report.checks.every(c => c.ok) && !r.report.repairs.length;

test('the local reading takes the plain words, and not the look-alikes', () => {
  assert.deepEqual(extractContentsLocal('大きな風車がある花畑の丘'), { centerpiece: 'windmill', scenery: [{ item: 'flower_field', count: 0 }] });
  const office = extractContentsLocal('オフィスビルの中で戦うマップ。会議室が3つと社長室がある');
  assert.deepEqual(office.rooms.find(r => r.kind === 'meeting_room'), { kind: 'meeting_room', count: 3, name: '会議室' });
  assert.equal(office.rooms.find(r => r.kind === 'office').name, '社長室');
  // 「たくさん」 rooms: 10 since stage 4 (2026-11-16: the plan makes that many rooms)
  assert.equal(extractContentsLocal('病院の中で、病室がたくさんある').rooms[0].count, 10);
  // 溶岩 is not a rock, the rolling barrel is an obstacle, not scenery
  assert.equal(extractContentsLocal('溶岩の火山を越えていくアスレチック'), null);
  assert.equal(extractContentsLocal('転がる樽をよけて登る'), null);
  assert.equal(extractContentsLocal('きれいな街'), null);
});

test('the AI field keeps only known ids, and an empty field is kept as read', () => {
  assert.deepEqual(readContents({ centerpiece: 'church', scenery: [{ item: 'bench', count: 3 }, { item: 'ufo', count: 1 }], rooms: [{ kind: 'ward', count: 20, name: '病室!' }], hall: 'gym' }),
    { centerpiece: 'church', scenery: [{ item: 'bench', count: 3 }], rooms: [{ kind: 'ward', count: 16, name: '病室' }], hall: 'gym' }); // rooms up to 16 (stage 4)
  assert.equal(readContents({ centerpiece: 'none', scenery: [], rooms: [], hall: 'none' }), null);
  // a reading with the field (even empty) is not read again from the words; one without it is
  assert.ok('contents' in readBlueprint({ mode: 'free', contents: { centerpiece: 'none', scenery: [], rooms: [], hall: 'none' } }));
  assert.ok(!('contents' in readBlueprint({ mode: 'free' })));
});

test('a centre piece goes into the type\'s own spot, and the checks still pass', () => {
  const r = generateDiorama({ text: '大きな風車がある花畑の丘を散歩したい', seed: 7 });
  assert.equal(r.report.layout, 'hill');
  assert.ok(tagged(r.objects, 'windmill').length >= 1);
  assert.ok(tagged(r.objects, 'flower_field').length >= 1);
  assert.equal(r.report.contents.placed.find(p => p.what === 'centerpiece').how, 'type');
  assert.ok(clean(r));
});

test('a type without a spot gets the centre piece on clear floor or in a house\'s place', () => {
  const r = generateDiorama({ text: '観覧車が見える港町を歩く', seed: 7 });
  const p = r.report.contents.placed.find(x => x.what === 'centerpiece');
  assert.ok(['added', 'replacedHouse'].includes(p.how), p.how);
  assert.ok(tagged(r.objects, 'ferris_wheel').length === 1);
  assert.ok(clean(r));
});

test('scenery stands on walked floor, never on roofs', () => {
  const r = generateDiorama({ text: 'コンテナが積み上がった港で撃ち合う', seed: 7 });
  const boxes = tagged(r.objects, 'container');
  assert.ok(boxes.length >= 1);
  // the batch's lowest point is at the ground of the map (not on top of a building)
  for (const o of boxes) assert.ok(o.pos[1] - o.size[1] / 2 < 1, `${o.name} floats at ${o.pos[1] - o.size[1] / 2}`);
  assert.ok(clean(r));
});

test('rooms asked for name the rooms of the room types, in FPS and in the free walk', () => {
  const fps = generateDiorama({ text: '病院の中で5対5。病室がたくさんあって、真ん中に広い待合室がある', seed: 3 });
  assert.equal(fps.report.layout, 'indoor');
  assert.ok(tagged(fps.objects, 'ward').filter(o => o.diorama.kind === 'building').length >= 4);
  assert.ok(tagged(fps.objects, 'waiting_room').length >= 1);
  assert.ok(clean(fps));
  const house = generateDiorama({ text: '古いお屋敷の中を探検したい。寝室と台所と書斎がある', seed: 3 });
  assert.equal(house.report.mode, 'free');
  assert.equal(house.report.layout, 'mansion');
  for (const t of ['bedroom', 'kitchen', 'study']) assert.ok(tagged(house.objects, t).length >= 2, t);
  assert.ok(clean(house));
});

test('nothing asked: no contents, and the free walk inside a house is never drawn at random', () => {
  const r = generateDiorama({ text: 'きれいな街を歩きたい', seed: 11 });
  assert.equal(r.report.contents, null);
  for (let seed = 1; seed <= 40; seed++) assert.notEqual(generateDiorama({ text: '', mode: 'free', seed, maxAttempts: 1 }).report.layout, 'mansion');
});

test('the free walk inside a house passes in every world, on its first design', async () => {
  const { THEME_IDS } = await import('../src/diorama/themes.js');
  for (const themeId of THEME_IDS) {
    const r = generateDiorama({ text: 'x', mode: 'free', layout: 'mansion', themeId, seed: 5 });
    assert.ok(clean(r), `${themeId}: ${r.report.checks.filter(c => !c.ok).map(c => c.detail)}`);
    assert.equal(r.report.redesigns, 0, themeId);
  }
});
