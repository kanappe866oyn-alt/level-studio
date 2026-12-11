// (2026-12-10, docs chapter 71) The fixes of recheck 10: the lakeside village's headline and its 「小さな」 kept at the
// type's smallest, the world's name heading a card only when the sentence says it, island seed 8's road over the bay
// (a parapet over deep water, and the check's walk off the rim), one other build for a town or island when compared
// with the stages before (and no 「90% → 88%」), a slim tower of four floors or more, the cave's treasure, one room of a
// kind the building has one of, 「10のエリア」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama, worldNameSaid } from '../src/diorama/generate.js';
import { generateNovel, CLEAR_DROP } from '../src/diorama/novelBuild.js';
import { SAME_STAGE } from '../src/diorama/novelty.js';
import { addPrint } from '../src/core/stageMemory.js';
import { flowLine } from '../src/diorama/flow.js';
import { extractRequirementsLocal } from '../src/diorama/requirements.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';

const ISLAND = '港と砂浜と灯台の岬と裏山がある小さな島をまるごと';

test('the lakeside village is headed by its own words, and its 「小さな」 at the type\'s smallest is not a miss', () => {
  const r = generateDiorama({ text: '湖のほとりの小さな村を散歩する', seed: 1 });
  assert.equal(r.report.layout, 'lake');
  assert.equal(r.report.title, '湖のほとりの小さな村');
  const size = r.report.fidelity.items.find(i => i.kind === 'size');
  assert.equal(size.status, 'met');
  assert.match(size.reason, /^歩ける広さ \d+㎡（この型でいちばん狭い大きさで作りました。/);
  assert.doesNotMatch(size.reason, /島/);
  // the shooter in a ruined factory: not 「峡谷の水門施設」
  const f = generateDiorama({ text: '廃工場で撃ち合う', seed: 1 });
  assert.equal(f.report.title, '廃工場');
});

test('the world\'s name heads a card when the sentence says a word of it', () => {
  assert.equal(worldNameSaid('森の中の小さな村を散歩する', '森の隠れ里'), true);
  assert.equal(worldNameSaid('湖のほとりの小さな村を散歩する', '森の隠れ里'), false);
  assert.equal(worldNameSaid('廃工場で撃ち合う', '峡谷の水門施設'), false);
  assert.equal(worldNameSaid('雪の要塞を攻める', '雪原の要塞'), true);
  assert.equal(worldNameSaid('a small forest village', '森の隠れ里'), true, 'no Japanese letters: kept');
  assert.equal(generateDiorama({ text: '森の中の小さな村を散歩する', seed: 1 }).report.title, '森の隠れ里');
});

test('island seed 8: a parapet over the deep water by the bay, and every area is walked to with the game\'s walk', () => {
  const r = generateDiorama({ text: ISLAND, mode: 'free', seed: 8 });
  assert.ok(r.report.checks.every(c => c.ok));
  const ground = r.objects.find(o => o.name === '島の地面');
  const rails = ground.diorama.colliders.filter(c => !c.walk).map(c => c.p.map((v, i) => v + ground.pos[i]));
  // the road's edge over the bay (x -32, z 0..3, sea bed -1.6 m) has its parapet now
  assert.ok(rails.some(p => Math.abs(p[0] + 31.85) < 0.2 && p[2] > 0 && p[2] < 3), 'a parapet along x -32');
  const rows = walkRooms(r);
  assert.equal(rows.filter(x => x.ok).length, rows.length, JSON.stringify(rows.filter(x => !x.ok)));
});

test('a town or island compared with the stages before tries one other build, and a change still as alike is not kept', () => {
  const first = generateNovel({ text: ISLAND, seed: 4 }, []);
  const again = generateNovel({ text: ISLAND, seed: 4 }, addPrint([], { fp: first.fp, cell: first.cell }), { limitMs: 1e9 });
  const n = again.result.report.novelty;
  assert.ok(n.tries <= 1, `tries ${n.tries}`);
  // (2026-12-10, docs chapter 72) a change is kept when it is under the line or clearly less alike (CLEAR_DROP)
  if (n.changed) assert.ok(n.after < SAME_STAGE || n.after <= n.before - CLEAR_DROP + 1e-9, `${n.before} -> ${n.after}`); else assert.equal(n.after, n.before);
});

test('the tower climbed inside: slim and tall or wide (the user kept both, by the seed), rooms and roof deck reached', () => {
  const shapes = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = generateDiorama({ text: '塔の中を上って屋上へ', seed });
    const walls = r.objects.filter(o => o.diorama && !['床と外構', '建物のまわり'].includes(o.name) && o.diorama.kind !== 'marker');
    const xs = walls.flatMap(o => [o.pos[0] - o.size[0] / 2, o.pos[0] + o.size[0] / 2]), zs = walls.flatMap(o => [o.pos[2] - o.size[2] / 2, o.pos[2] + o.size[2] / 2]);
    const w = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    const slim = w <= 18;
    shapes.add(slim ? 'slim' : 'wide');
    assert.ok(r.plan.floorGraph.floors >= (slim ? 4 : 3), `seed ${seed} floors ${r.plan.floorGraph.floors} width ${w}`);
    assert.ok(r.report.checks.every(c => c.ok), `seed ${seed}`);
    if (seed <= 2) { const rows = walkRooms(r); assert.equal(rows.filter(x => x.ok).length, rows.length, JSON.stringify(rows.filter(x => !x.ok))); }
  }
  assert.deepEqual([...shapes].sort(), ['slim', 'wide']);
});

test('the cave\'s treasure: a chest in the far chamber, the goal, and a line on the card', () => {
  const r = generateDiorama({ text: '洞窟の奥の宝を探す', seed: 7 });
  const chest = r.objects.find(o => o.name === '宝箱');
  assert.ok(chest && chest.diorama.tags.includes('treasure'));
  assert.deepEqual(r.report.fidelity.items.filter(i=>i.kind==='object').map(i => [i.quote, i.status]), [['宝', 'met']]);
  assert.ok(r.report.fidelity.items.some(i=>i.kind==='vertical'&&i.value==='cave'&&i.status==='met'));
  assert.ok(r.report.checks.every(c => c.ok));
  // with a key asked too: one chest (the flow's, which opens), the gold light under it, still counted as the treasure
  const k = generateDiorama({ text: '洞窟の奥の宝を探して、鍵を探して扉を開ける', seed: 7 });
  const chests = k.objects.filter(o => o.name === '宝箱');
  assert.equal(chests.length, 1);
  assert.ok(chests[0].diorama.flow && chests[0].diorama.tags.includes('treasure'));
  assert.ok(k.objects.some(o => o.name === '宝の光'));
  assert.deepEqual(k.report.fidelity.items.filter(i=>i.kind==='object').map(i => [i.quote, i.status]), [['宝', 'met']]);
  assert.ok(k.report.fidelity.items.some(i=>i.kind==='flow'&&i.value==='key'&&i.status==='met'));
  // a cave with no treasure asked keeps its old far chamber
  assert.equal(generateDiorama({ text: '洞窟を探検する', seed: 7 }).objects.some(o => o.name === '宝箱'), false);
  assert.deepEqual(extractRequirementsLocal('宝の部屋を守る側と奪う側').filter(r => r.kind === 'object'), []);
});

test('rooms a building has one of stay one; counts of ten and more say 「10の」; the shortcut names its place', () => {
  const count = (text, mode, seed) => { const c = {}; for (const m of generateDiorama({ text, mode, seed }).plan.floorGraph.rooms) { const k = m.name.replace(/^(西|東)の/, '').replace(/[0-9]+$/, ''); c[k] = (c[k] || 0) + 1; } return c; };
  const school = count('学校の中で撃ち合うチーム戦', 'fps', 2107);
  for (const k of ['職員室', '保健室', '校長室']) assert.ok((school[k] || 0) <= 1, `${k} ${school[k]}`);
  assert.ok((count('お城の中を探検する', 'free', 2104)['玉座の間の奥'] || 0) <= 1);
  const town = generateDiorama({ text: '駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい', mode: 'free', seed: 7 });
  assert.doesNotMatch(town.report.story, /\d{2}つ/);
  assert.match(flowLine([{ kind: 'shortcut', opener: { place: '分かれ道の広間' }, bridge: false }], 'free'), /^分かれ道の広間のスイッチで、スタートへの近道（扉）$/);
});
