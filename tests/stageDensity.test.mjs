import test from 'node:test';
import assert from 'node:assert/strict';
import { underbuiltForUse, describeStageDensity, stageSubstance, expectedSubstance, namedUses, compositionDevelopmentPrompt } from '../src/core/compositionDevelopment.js';

const ground = size => ({ id: 'g', role: 'ground', size: [size, .2, size], pos: [0, 0, 0] });
const things = (n, role = 'prop') => Array.from({ length: n }, (_, i) => ({ id: `o${i}`, role, size: [1, 1, 1], pos: [i, 0, 0] }));
const stage = (size, n, extra = []) => ({ objects: [ground(size), { id: 's', role: 'spawn', size: [1, .1, 1], pos: [0, 0, 0] }, ...things(n), ...extra] });

test('a request that names a place by its use and gets a handful of objects is thin for that use, whatever the place is', () => {
  // four unrelated uses, same shape of failure: the floor is there, the things that make the place are not
  for (const [request, size] of [['作業している感じの工房がほしい。', 12], ['小さな市場の通りにして。', 24], ['放課後の学校の校庭。', 30], ['静かなカフェの店内。', 10]]) {
    const thin = underbuiltForUse(stage(size, 2), request);
    assert.ok(thin, request);
    assert.equal(thin.count, 2);
    assert.equal(thin.need, expectedSubstance(size * size));
    assert.ok(thin.uses.length >= 1);
    assert.equal(underbuiltForUse(stage(size, thin.need), request), null, `${request}: enough things, nothing to develop`);
  }
});

test('density follows the request: limits, counts, fixed positions, long lists and requests with no named place are never padded', () => {
  const sparse = stage(20, 1);
  assert.ok(underbuiltForUse(sparse, '工房がほしい。'));
  for (const request of [
    '工房にして。道具は少なめで、広々と。',          // asks for few and for margin
    '工房にして。作業台は3台。',                      // counts
    '工房にして。作業台は[X: 4, Z: 2]に置く。',        // positions
    '工房。旋盤、作業台、万力、工具棚、材料棚、ドリル。', // five named things are the content
    '展示物は3つだけ並べて。広い余白を残して。',      // few exhibits, wide margin
    'ただの四角い部屋にはしないで。',                  // no place is named
    '単調な一本道は嫌だ。',
  ]) assert.equal(underbuiltForUse(sparse, request), null, request);
  // tiny floors are not judged
  assert.equal(underbuiltForUse(stage(4, 0), '工房がほしい。'), null);
});

test('the finished stage records what it shows against what the request named: thin is said plainly, a limit is respected', () => {
  const thin = describeStageDensity(stage(12, 2).objects, '作業している感じの工房がほしい。');
  assert.equal(thin.verdict, 'thin');
  assert.equal(thin.objects, 2);
  assert.ok(thin.expectedAtLeast > thin.objects && thin.namedUses.length);
  assert.equal(describeStageDensity(stage(12, 20).objects, '作業している感じの工房がほしい。').verdict, 'adequate');
  assert.equal(describeStageDensity(stage(12, 2).objects, '工房。道具は少なめにして。').verdict, 'limited-by-request');
  assert.equal(describeStageDensity(stage(12, 2).objects, 'ただの広い場所。').verdict, 'no-named-use');
  assert.deepEqual(namedUses('ただの広い場所。'), []);
});

test('grids and placement lists count as the objects they stand for; floors, spawn markers and water do not', () => {
  const s = { objects: [ground(30), { id: 'sp', role: 'spawn', size: [1, 1, 1] }, { id: 'w', role: 'water', size: [5, 1, 5] }, { id: 'p', role: 'prop', size: [1, 1, 1], placement_grid: { rows: 3, columns: 4 } }, { id: 'q', role: 'tree', size: [1, 1, 1], placements: [{}, {}] }] };
  assert.equal(stageSubstance(s).count, 12 + 3);
});

test('the development pass is asked to plan hero, surroundings, walkway and margin, and to give way to a stated limit', () => {
  const prompt = compositionDevelopmentPrompt('契約', stage(12, 2));
  for (const word of ['主役', '周辺に必要な物', '歩く場所', '残す余白', '用途ごとに別の場所', '指定を最優先して増やさない']) assert.ok(prompt.includes(word), word);
});

test('a place the dictionary does not know is still a place when the request names it by what it is (古本屋, 診療所), and "somewhere" or a thing to stand on is not', () => {
  assert.deepEqual(namedUses('古本屋の店内。本棚が並んでいて、奥にレジカウンターがある。'), ['古本屋']);
  assert.ok(namedUses('小さな診療所の待合室。').includes('診療所'));
  for (const request of ['広い場所にして。', '二段ジャンプで届かない足場にして。', '屋上に登れる建物。', '隠れ場所がほしい。', '何か所かに分けて。']) assert.deepEqual(namedUses(request), [], request);
  // and the thin test follows: a bookshop with four shelves and a register in 76 m2 is short of its place
  const bookshop = { objects: [{ id: 'g', role: 'ground', size: [7.8, .1, 9.7] }, ...things(4), ...things(1, 'prop').map(o => ({ ...o, id: 'reg' }))] };
  assert.ok(underbuiltForUse(bookshop, '古本屋の店内。本棚が並んでいて、奥にレジカウンターがある。'));
});
