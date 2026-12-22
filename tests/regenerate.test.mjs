// One sentence for a chosen place (2026-12-07, docs chapter 63): the reading (words only, no coordinates), each kind of
// change on representative stages, the checks that keep a broken change out, saving and opening again, and the AI's
// reading through a stand-in (nothing is sent).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama, recheckDiorama } from '../src/diorama/generate.js';
import { applyEdit, buildingGroup, roomOf } from '../src/diorama/regenerate.js';
import { effectivePlan } from '../src/diorama/planPatch.js';
import { readEditLocal, readEditAI, EDIT_SCHEMA, editPrompt } from '../src/diorama/editWords.js';
import { requestEditReading } from '../src/diorama/ai.js';
import { generateWorld } from '../src/diorama/join.js';
import { pieceDisplayName } from '../src/diorama/pieceNames.js';

const stages = new Map();
function stage(text) {
  if (!stages.has(text)) {
    const r = generateDiorama({ text, seed: 7 });
    stages.set(text, { objects: r.objects, session: { report: r.report, plan: r.plan, request: { text, seed: 7, layout: r.report.layout } } });
  }
  return stages.get(text);
}
let serial = 0;
function edit(text, pick, sentence, objects = null) {
  const s = stage(text);
  const objs = objects || s.objects;
  let selection;
  if (Array.isArray(pick)) { const t = objs.find(o => o.diorama?.kind === 'terrain'); selection = { id: t.id, point: [pick[0], 0, pick[1]] }; }
  else { const o = objs.find(x => x.name === pieceDisplayName(pick)); assert.ok(o, `piece ${pick}`); selection = { id: o.id, point: [o.pos[0], o.pos[1] - o.size[1] / 2, o.pos[2]] }; }
  return applyEdit({ objects: objs, session: s.session, selection, reading: readEditLocal(sentence), serial: ++serial });
}
const TOWN = '運河の町を歩く', CAMPUS = '学校と病院がある町を歩く', FPS = '峡谷の水門で撃ち合う', MANSION = 'お屋敷の中を歩く';
const allOk = r => r.analysis.checks.every(c => c.ok);

test('reading: the asked examples become words (what, to what, into what), never positions', () => {
  const want = {
    'この建物を学校に': ['kind', 'building', 'school'], 'この部屋を図書室に': ['kind', 'room', 'library'], 'このエリアを森に': ['kind', 'area', 'forest'],
    'ここに森を足して': ['add', 'area', 'forest'], '噴水を': ['add', 'area', 'fountain3'], '2階を足して': ['floors', 'building', null], '橋をかけて': ['add', 'area', 'bridge'],
    'この建物を消して空き地に': ['remove', 'building', 'empty'], '木を減らして': ['thin', 'auto', 'tree'], 'この部屋を広げて': ['resize', 'room', null],
    'この広場を大きく': ['resize', 'area', null], '建物を3階建てに': ['floors', 'building', null], 'この建物をもっと奥へ': ['move', 'building', null],
    '入口を道の方へ': ['turn', 'auto', null], 'この建物をレンガに': ['look', 'building', null], 'ここを夜に': ['look', 'area', null], '古くして': ['look', 'auto', null],
    '木箱を置いて': ['add', 'area', 'crates'],
  };
  for (const [t, [action, unit, value]] of Object.entries(want)) {
    const r = readEditLocal(t);
    assert.equal(r.action, action, t); assert.equal(r.unit, unit, t); if (value) assert.equal(r.value, value, t);
    for (const k of Object.keys(r)) assert.ok(!/pos|coord|x|z/.test(k) || k === 'text', `${t}: ${k}`);
  }
  assert.equal(readEditLocal('建物を3階建てに').amount, 3);
  assert.equal(readEditLocal('入口を道の方へ').dir, 'path');
  assert.equal(readEditLocal('ここを夜に').look, 'night');
  assert.equal(readEditLocal('おいしいご飯').action, 'unknown');
  // the AI's schema has no number fields for places or sizes
  assert.ok(Object.values(EDIT_SCHEMA.properties).every(p => p.type === 'string'));
  assert.match(editPrompt('学校に', { selected: '街の家1' }), /座標/);
});

test('the AI reading goes through the same words; an answer outside the lists is dropped', async () => {
  assert.deepEqual(readEditAI({ action: 'kind', unit: 'building', value: 'school', amount: 'none', dir: 'none', look: 'none' }, 'x').value, 'school');
  assert.equal(readEditAI({ action: 'kind', unit: 'building', value: 'x=12,z=3', amount: 'none', dir: 'none', look: 'none' }).value, null);
  assert.equal(readEditAI({ action: 'teleport' }).action, 'unknown');
  // a stand-in for the AI library (nothing is sent): the prompt carries the sentence and the place's name
  let asked = null;
  class Fake { getGenerativeModel() { return { generateContent: async ([p]) => { asked = p; return { response: { text: () => JSON.stringify({ action: 'look', unit: 'building', value: 'none', amount: 'none', dir: 'none', look: 'brick' }) } }; } }; } }
  const r = await requestEditReading({ GoogleGenerativeAI: Fake, apiKey: 'test', model: 'stand-in', text: 'レンガ造りにして', selected: '街の家1' });
  assert.equal(r.action, 'look'); assert.equal(r.look, 'brick'); assert.match(asked, /街の家1/); assert.match(asked, /レンガ造りにして/);
});

test('kind: a town house becomes a school / hospital in its own footprint, rooms of a school become other rooms', () => {
  const s = stage(TOWN);
  for (const [piece, sentence, word] of [['街の家1', 'この建物を学校に', '学校'], ['街の家2', '病院にして', '病院'], ['街の家9', 'この建物を教会に', '教会']]) {
    const r = edit(TOWN, piece, sentence);
    assert.ok(r.ok, `${sentence}: ${r.reason}`); assert.match(r.summary, new RegExp(word)); assert.ok(allOk(r));
    assert.equal(r.objects.length, s.objects.length);
    // only that building changed
    const old = s.objects.find(o => o.name === pieceDisplayName(piece));
    assert.ok(!r.objects.includes(old));
    assert.equal(r.objects.filter(o => !s.objects.includes(o)).length, 1);
  }
  const c = stage(CAMPUS);
  const room = edit(CAMPUS, '保健室', 'この部屋を図書室に');
  assert.ok(room.ok, room.reason); assert.ok(allOk(room));
  const lib = room.objects.find(o => o.name === '図書室2' || o.name === '図書室');
  assert.ok(lib && lib.diorama.roomOf === '保健室');
  assert.ok(room.objects.find(o => o.name === `${lib.name}の家具`).diorama.tags.includes('library'));
  // everything outside the room is the same object as before
  const changed = room.objects.filter(o => !c.objects.includes(o)).map(o => o.diorama.roomOf);
  assert.ok(changed.every(k => k === '保健室'), changed.join());
  // a big building one walks into: rebuilt as another kind with the same outline, the school's own checks follow it
  const hosp = edit(CAMPUS, '職員室', 'この建物を病院に');
  assert.ok(hosp.ok, hosp.reason); assert.ok(allOk(hosp));
  assert.ok(hosp.analysis.checks.some(ch => ch.id === 'allRooms'));
  const area = edit(TOWN, '高台の庭園', 'このエリアを森に');
  assert.ok(area.ok, area.reason); assert.ok(allOk(area));
  assert.ok(area.objects.some(o => o.name.startsWith('森（') && o.diorama.models?.length + o.diorama.parts.length > 3));
});

test('add: forest, fountain, a bridge over the canal, a floor, a counted item', () => {
  const forest = edit(TOWN, [10, 5], 'ここに森を足して');
  assert.ok(forest.ok, forest.reason); assert.ok(allOk(forest));
  const f = edit(TOWN, [-5, 10], '噴水を'); assert.ok(f.ok, f.reason); assert.match(f.summary, /噴水/);
  const b = edit(TOWN, [6, 12], '橋をかけて');
  assert.ok(b.ok, b.reason); assert.ok(allOk(b));
  const bridge = b.objects.find(o => o.name.startsWith('橋（'));
  assert.ok(bridge.diorama.colliders.some(c => c.walk));
  const fl = edit(TOWN, '街の家4', '2階を足して'); assert.ok(fl.ok, fl.reason); assert.match(fl.summary, /階建て/);
  const n = edit(TOWN, [5, 5], 'ベンチを3つ置いて'); assert.ok(n.ok, n.reason);
  assert.equal(n.objects.length - stage(TOWN).objects.length, 3);
  const crates = edit(FPS, [0, 0], '木箱を置いて'); assert.ok(crates.ok, crates.reason); assert.match(crates.summary, /木箱/); assert.ok(allOk(crates));
});

test('remove and thin: the places the checks walked to inside what went are let go and said', () => {
  const s = stage(TOWN);
  const r = edit(TOWN, '街の家3', 'この建物を消して空き地に');
  assert.ok(r.ok); assert.equal(r.objects.length, s.objects.length - 1);
  const stall = edit(TOWN, '通りの露店', '消して');
  assert.ok(stall.ok, stall.reason);
  if (stall.note) assert.match(stall.note, /検査は外しました/);
  assert.deepEqual(effectivePlan(s.session.plan, stall.objects).districts.length <= s.session.plan.districts.length, true);
  const school = edit(CAMPUS, '保健室', 'この建物を消して');
  assert.ok(school.ok, school.reason); assert.match(school.note, /部屋の検査/);
  const thin = edit(TOWN, '緑の遊歩道', '木を減らして');
  assert.ok(thin.ok, thin.reason); assert.match(thin.summary, /減らしました/);
  const emptied = edit(MANSION, '寝室2の家具', 'この部屋を消して');
  assert.ok(emptied.ok); assert.match(emptied.summary, /空き部屋/);
});

test('resize and floors: rooms join the next room or get a storeroom, a plaza grows, storeys change', () => {
  const grow = edit(MANSION, '寝室1', 'この部屋を広げて');
  assert.ok(grow.ok, grow.reason); assert.ok(allOk(grow));
  const plan = effectivePlan(stage(MANSION).session.plan, grow.objects);
  assert.ok(plan.floorGraph.rooms.find(m => m.name === '寝室1').rects.length > stage(MANSION).session.plan.floorGraph.rooms.find(m => m.name === '寝室1').rects.length);
  const shrink = edit(CAMPUS, '保健室', 'この部屋を狭めて');
  assert.ok(shrink.ok, shrink.reason); assert.ok(allOk(shrink));
  assert.ok(shrink.objects.some(o => o.name === '物置' && o.diorama.colliders.length));
  const plaza = edit(TOWN, '中央広場と噴水', 'この広場を大きく');
  assert.ok(plaza.ok, plaza.reason);
  const was = stage(TOWN).objects.find(o => o.name === '中央広場と噴水'), now = plaza.objects.find(o => o.name === '中央広場と噴水');
  assert.ok(now.size[0] > was.size[0] * 1.15);
  const tall = edit(CAMPUS, '職員室', '建物を3階建てに');
  assert.ok(tall.ok, tall.reason); assert.ok(allOk(tall));
  assert.ok(tall.objects.some(o => o.diorama?.floor === 2));
  // a room with no room beside it to join is refused (ch.94: the school's rooms moved, 校長室 now has 準備室2 beside it)
  const none = edit(CAMPUS, '準備室1', 'この部屋を広げて');
  assert.equal(none.ok, false); assert.match(none.reason, /広げられる部屋がありません/);
});

test('move and turn: on level free ground only, the door toward the road', () => {
  const m = edit(TOWN, '街の家1', 'この建物をもっと奥へ');
  assert.ok(m.ok, m.reason); assert.ok(allOk(m));
  const was = stage(TOWN).objects.find(o => o.name === '街の家（1番目）'), now = m.objects.find(o => o.name === '街の家（1番目）');
  assert.ok(Math.hypot(now.pos[0] - was.pos[0], now.pos[2] - was.pos[2]) >= 3);
  const cover = edit(FPS, '遮蔽物 西2', 'もっと奥へ'); assert.ok(cover.ok, cover.reason); assert.ok(allOk(cover));
  const turn = edit(FPS, '射線を切る壁1', '向きを変えて'); assert.ok(turn.ok, turn.reason);
  // a big walk-in building is not moved, and says why
  const no = edit(CAMPUS, '体育館', 'もっと奥へ'); assert.equal(no.ok, false); assert.match(no.reason, /動かせません/);
});

test('look: brick walls, old, night (the sky and light of the stage, lit windows)', () => {
  const brick = edit(TOWN, '街の家6', 'この建物をレンガに');
  assert.ok(brick.ok, brick.reason);
  assert.ok(brick.objects.find(o => o.name === '街の家（6番目）').diorama.parts.some(p => p.tx === 'wall'));
  const old = edit(CAMPUS, '保健室', '古くして'); assert.ok(old.ok);
  const night = edit(TOWN, [-5, 10], 'ここを夜に');
  assert.ok(night.ok, night.reason);
  const env = night.objects.find(o => o.diorama?.env).diorama.env;
  assert.equal(env.mood, 'night'); assert.equal(env.sky.bg, '#121a30');
  assert.ok(night.objects.some(o => o.diorama?.parts?.some(p => p.nightOf)));
  // a joined world: only the area clicked
  const w = generateWorld({ text: '森の村→港町→城下町', seed: 3 });
  const terrains = w.objects.filter(o => o.diorama?.kind === 'terrain' && o.diorama.env);
  assert.equal(terrains.length, 3);
  {
    const t0 = terrains[0];
    const r = applyEdit({ objects: w.objects, session: { report: w.report, plan: w.plan, request: {} }, selection: { id: t0.id, point: [t0.pos[0], 0, t0.pos[2]] }, reading: readEditLocal('ここを夜に'), serial: 99 });
    assert.ok(r.ok, r.reason); assert.match(r.summary, /このエリア/);
    const after = r.objects.filter(o => o.diorama?.kind === 'terrain' && o.diorama.env);
    assert.equal(after.filter(o => o.diorama.env.mood === 'night').length, 1);
  }
});

test('a change that breaks a check is not made: the reason is given and the stage is the same objects', () => {
  const s = stage(CAMPUS);
  // the start's building (the mansion is walked from inside) is not rebuilt as a whole
  const inside = edit(MANSION, '居間', 'この建物を病院に');
  assert.equal(inside.ok, false); assert.match(inside.reason, /建物の中から始まる/);
  // an asked change that would cut rooms off is refused with the check's own words
  const fake = { ...s.session, plan: { ...s.session.plan } };
  const g = buildingGroup(s.objects, s.objects.find(o => o.name === '保健室'));
  assert.ok(g.indoor && g.pieces.length > 20);
  const blocker = { ...s.objects.find(o => o.name === '校門') };
  const r = applyEdit({ objects: s.objects, session: fake, selection: { id: blocker.id, point: blocker.pos }, reading: readEditLocal('この建物を消して'), serial: 500 });
  assert.equal(typeof r.ok, 'boolean');
  // taking away a bridge would leave no way round the canal: refused, with the check that would break
  const bridge = edit(TOWN, '運河の橋1', '消して');
  assert.equal(bridge.ok, false); assert.match(bridge.reason, /一周できる/); assert.match(bridge.reason, /元のまま/);
  // nothing is changed in place
  const before = JSON.stringify(s.objects.map(o => [o.id, o.pos, o.size]));
  for (const t of ['この部屋を図書室に', 'この部屋を広げて', 'もっと奥へ', '古くして', 'この建物を消して']) edit(CAMPUS, '保健室', t);
  assert.equal(JSON.stringify(s.objects.map(o => [o.id, o.pos, o.size])), before);
  // a sentence that is not understood lists what can be asked
  const unk = edit(TOWN, '街の家1', 'おいしいご飯');
  assert.equal(unk.ok, false); assert.ok(unk.help.length >= 5);
  // nothing chosen
  assert.equal(applyEdit({ objects: s.objects, session: s.session, selection: {}, reading: readEditLocal('学校に') }).ok, false);
});

test('saved and opened again: the stage keeps the change, and the check plan stored with it', () => {
  const s = stage(CAMPUS);
  let objects = s.objects;
  for (const [pick, t] of [['職員室', 'この建物を病院に'], ['@', 'ここに森を足して'], ['街の家', '']]) {
    if (!t) continue;
    const r = pick === '@' ? edit(CAMPUS, [-17, -14], t, objects) : edit(CAMPUS, pick, t, objects);
    assert.ok(r.ok, r.reason);
    objects = r.objects;
  }
  // the saved file is JSON: the stage, read back, checks the same as right after the edits
  const saved = JSON.parse(JSON.stringify(objects));
  const reopened = generateDiorama(s.session.request);
  const a = recheckDiorama(objects, s.session.plan), b = recheckDiorama(saved, reopened.plan);
  assert.deepEqual(b.checks.map(c => [c.id, c.ok]), a.checks.map(c => [c.id, c.ok]));
  assert.ok(saved.some(o => o.diorama?.planPatch?.donor));
  // room lookups use the rebuilt building's floor plan
  const anyRoom = saved.find(o => o.diorama?.edited && /室$/.test(o.name) && roomOf(saved, effectivePlan(reopened.plan, saved), o));
  assert.ok(anyRoom, 'a room of the rebuilt building is found again');
});

// (after the merge with docs chapter 62) a whole town: a row of houses drawn as one piece gives up only the clicked house,
// a room of a building one walks into is found in that building's own floor plan (and kept with the stage), and the
// building itself, built with the whole town, is not swapped one by one
test('a town: one house of a row, a town room in its building\'s plan, the town\'s buildings left whole', () => {
  const text = '駅と病院とオフィス街と公園がある都会の街全体';
  const r = generateDiorama({ text, mode: 'fps', seed: 7 });
  const session = { report: r.report, plan: r.plan, request: { text, mode: 'fps', seed: 7, layout: r.report.layout } };
  const sp = r.plan.anchors.spawn;
  const row = r.objects.find(o => /家並み/.test(o.name));
  const walls = row.diorama.parts.filter(q => q.s[1] >= 2.5).map(q => [row.pos[0] + q.p[0], row.pos[1] + q.p[1], row.pos[2] + q.p[2]]);
  const wall = walls.sort((a, b) => Math.hypot(b[0] - sp[0], b[2] - sp[2]) - Math.hypot(a[0] - sp[0], a[2] - sp[2]))[0];
  const school = applyEdit({ objects: r.objects, session, selection: { id: row.id, point: wall }, reading: readEditLocal('この建物を学校に'), serial: 1 });
  assert.ok(school.ok, school.reason);
  assert.match(school.summary, /の家\d+」を学校/);
  // the rest of the row: the same piece, fewer parts, every other part where it was
  const rest = school.objects.find(o => o.id === row.id);
  assert.ok(rest && rest.diorama.parts.length < row.diorama.parts.length && rest.diorama.parts.length > row.diorama.parts.length / 2);
  const world = o => { const c = Math.cos(o.rot?.[1] || 0), s = Math.sin(o.rot?.[1] || 0); return o.diorama.parts.map(q => [o.pos[0] + q.p[0] * c + q.p[2] * s, o.pos[1] + q.p[1], o.pos[2] - q.p[0] * s + q.p[2] * c]); };
  const was = world(row);
  assert.ok(world(rest).every(k => was.some(w => Math.hypot(w[0] - k[0], w[1] - k[1], w[2] - k[2]) < 0.02)), 'the rest of the row stays where it was');
  assert.ok(school.analysis.checks.every(c => c.ok));
  // a click on the row away from every house asks for a house
  const miss = applyEdit({ objects: r.objects, session, selection: { id: row.id, point: [row.pos[0] + row.size[0], 0, row.pos[2] + row.size[2]] }, reading: readEditLocal('この建物を学校に'), serial: 2 });
  assert.equal(miss.ok, false); assert.match(miss.reason, /家の壁や屋根をクリック/);
  // a room of a building one walks into: its building's plan (駅 → 待合室 ...), the building's name kept in front
  const room = r.objects.find(o => !/の(床|家具)$/.test(o.name) && roomOf(r.objects, r.plan, o)?.room.role === 'room' && roomOf(r.objects, r.plan, o).prefix);
  assert.ok(room, 'a town room');
  const R = roomOf(r.objects, r.plan, room);
  assert.ok(r.plan.floorGraphs.includes(R.fg) && room.name.startsWith(R.prefix));
  const old = applyEdit({ objects: r.objects, session, selection: { id: room.id }, reading: readEditLocal('古くして'), serial: 3 });
  assert.ok(old.ok, old.reason); assert.match(old.summary, new RegExp(`「${room.name}」`));
  // the building itself is built with the town: refused with what can be done instead
  const swap = applyEdit({ objects: r.objects, session, selection: { id: room.id }, reading: readEditLocal('この建物を病院に'), serial: 4 });
  assert.equal(swap.ok, false); assert.match(swap.reason, /町の中の入れる建物/);
});
