import test from 'node:test';
import assert from 'node:assert/strict';
import { selectModelCandidates, buildModelSelectionContext, selectModelContext, buildSelectedModelContext } from '../src/core/modelSelectionContext.js';

test('legacy books remain reachable from the same request-aware catalogue as newer props',()=>{
 const result=selectModelContext('机上の書籍と、壁際の本棚を使う。');
 assert.ok(result.models.some(m=>m.key==='prop/2'&&m.family==='book'&&m.category==='desktop'));
 assert.ok(result.models.some(m=>m.key==='prop/1'&&m.family==='bookcase'));
 assert.ok(!selectModelContext('本棚は不要。書籍を机上へ置く。').models.some(m=>m.key==='prop/1'));
});

test('requested texture detail ranks textured family alternatives first while preserving an exact older model name',()=>{
 const request='樹木の樹皮と葉のテクスチャを活かす。';
 const selected=selectModelContext(request,{roles:['tree'],maxModels:2});
 assert.ok(selected.models.some(m=>m.key==='tree/16'&&m.reason==='requested-family'));
 assert.equal(selectModelCandidates(request,{roles:['tree']}).find(g=>g.family==='broadleaf-tree').candidates[0].variant,16);
 const explicit=selectModelContext('広がる樹冠の広葉樹を使い、テクスチャも活かす。',{roles:['tree'],maxModels:1});
 assert.ok(explicit.models.some(m=>m.key==='tree/13'&&m.reason==='explicit'));
});

test('specific model nouns rank ahead of family alternatives using real dimensions and support capability', () => {
  const groups = selectModelCandidates('木製椅子とローテーブル、デスクと机上のモニターを置く。');
  const chair = groups.find(g => g.family === 'chair'), table = groups.find(g => g.family === 'table'), desk = groups.find(g => g.family === 'desk');
  assert.equal(chair.candidates[0].variant, 4); assert.equal(chair.candidates[0].directlyMentioned, true);
  assert.ok(chair.candidates.some(c => c.variant === 5 && !c.directlyMentioned));
  assert.equal(table.candidates[0].variant, 10); assert.equal(table.candidates[0].hasSupportSurface, true);
  assert.equal(desk.candidates[0].variant, 11); assert.ok(desk.candidates[0].size.every(v => v > 0));
  assert.equal(groups.find(g => g.family === 'monitor').candidates[0].hasSupportSurface, false);
  assert.ok(!selectModelCandidates('机上ランプだけ。').some(g => g.family === 'desk'));
});

test('negative and substitution language does not promote excluded models, while later positive clauses remain available', () => {
  for (const request of ['本棚モデルを使わない。', 'ベンチとテーブルは不要。', '冷蔵庫は置かない。', 'ソファは置かず、ベンチは使わない。']) assert.deepEqual(selectModelCandidates(request), []);
  const one = selectModelCandidates('ベンチは不要だがテーブルを置く。'); assert.deepEqual(one.map(g => g.family), ['table']);
  const two = selectModelCandidates('テーブルを置くがベンチは不要。'); assert.deepEqual(two.map(g => g.family), ['table']);
  const three = selectModelCandidates('本棚ではなくソファを置く。'); assert.deepEqual(three.map(g => g.family), ['sofa']);
});

test('purpose compounds do not invent the described appliance, but actual supported objects remain candidates', () => {
  assert.deepEqual(selectModelCandidates('コーヒーマシン用テーブルを置く。').map(g => g.family), ['table']);
  const supported = selectModelCandidates('テーブルの上のコーヒーマシンを使う。');
  assert.ok(supported.some(g => g.family === 'table')); assert.ok(supported.some(g => g.candidates.some(c => c.variant === 29)));
});

test('request-only context does not create a theme template or change the scene', () => {
  assert.equal(buildModelSelectionContext('静かな未来の空間を作る。'), '');
  assert.equal(buildModelSelectionContext('ソファを置く。', { roles: ['tree', 'building'] }), '');
  const input = '丸テーブルと椅子を置く。';
  const text = buildModelSelectionContext(input); assert.match(text, /個数・配置・必須家具を発明する規則ではない/); assert.match(text, /全カタログに追加/);
  assert.equal(input, '丸テーブルと椅子を置く。'); assert.match(text, /hasSupportSurface/);
});

test('new registered families are discovered dynamically and invalid or unmeasured entries are omitted', () => {
  const library = { 'prop/99': { label: '街路時計', aliases: ['時計', 'clock'], category: 'street', family: 'clock' }, 'prop/100': { label: '街路時計の別型', aliases: ['時計'], category: 'street', family: 'clock' }, 'invalid': { label: '時計' }, 'prop/101': { label: '時計台' }, 'prop/102': null };
  const resolveModel = (role, variant) => variant < 101 ? { size: [1, variant / 10, .5] } : null;
  const original = structuredClone(library), groups = selectModelCandidates('街路時計を置く。', { library, resolveModel });
  assert.equal(groups[0].candidates[0].variant, 99); assert.equal(groups[0].candidates[0].directlyMentioned, true);
  assert.equal(groups[0].candidates[1].variant, 100); assert.equal(groups[0].candidates[1].directlyMentioned, false);
  assert.deepEqual(library, original); assert.deepEqual(selectModelCandidates('時計台', { library, resolveModel, roles: ['building'] }), []);
  assert.deepEqual(selectModelCandidates('clockwork artwork', { library, resolveModel }), []);
});

test('context has bounded family and alternative counts without turning truncation into a restriction', () => {
  const request = '椅子とテーブルとデスクとソファと冷蔵庫を置く。';
  const groups = selectModelCandidates(request, { maxFamilies: 2, maxModelsPerFamily: 2 });
  assert.equal(groups.length, 2); assert.ok(groups.every(g => g.candidates.length <= 2));
  assert.deepEqual(selectModelCandidates(request, { maxFamilies: 0 }), []);
  assert.equal(buildModelSelectionContext(null), '');
});

const fixtureLibrary = {
  'tree/91': { label: '枝のある高木', aliases: ['高木'], description: '幹と枝葉のある樹木', family: 'tree', category: 'tree', pack: 'nature', tags: ['森', '森林', '自然', '庭', '公園'] },
  'plant/91': { label: '葉の低い株', aliases: ['葉の株'], description: '地表を覆う植物', family: 'grass', category: 'plant', pack: 'nature', tags: ['草原', '草地', '自然', '庭'] },
  'plant/92': { label: '棘を持つ株', aliases: ['棘の株'], description: '乾燥に適した植物', family: 'cactus', category: 'plant', pack: 'nature', tags: ['砂漠', '乾燥地'] },
  'prop/91': { label: '青い観測機器', aliases: ['観測機器'], description: '電波を受ける観測用の装置', family: 'dish', category: 'outdoor', pack: 'space', tags: ['SF', '宇宙', '基地', '近未来'] },
  'prop/92': { label: '白い操作機器', aliases: ['操作機器'], description: '画面のある操作用の装置', family: 'console', category: 'outdoor', pack: 'space', tags: ['SF', '宇宙', '基地', '近未来'] },
  'prop/93': { label: '肘付きの長椅子', aliases: ['長椅子'], description: '休憩用の座面と脚', family: 'bench', category: 'seat', pack: 'furniture', tags: ['休憩'] },
  'prop/94': { label: '脚付きの机', aliases: ['作業机'], description: '作業用の天板と脚', family: 'desk', category: 'table', pack: 'furniture', tags: ['作業'] },
};
const fixtureOptions = { library: fixtureLibrary, resolveModel: () => ({ size: [1, 2, 1] }) };

test('connecting places, low density and compound model names do not falsely exclude requested models', () => {
  const request = '石造り中庭噴水、曲がった屋根の公共シェルター、木製の案内看板を植栽と舗装の変化でつないでください。シェルターの下への通行は必要ない。';
  const selection = selectModelContext(request, { maxModels: 1 });
  for (const key of ['prop/67', 'prop/68', 'prop/54']) assert.ok(selection.explicitKeys.includes(key), key);
  const two = selectModelCandidates('テーブルと背なしベンチを使う。');
  assert.ok(two.some(group => group.family === 'table')); assert.ok(two.some(group => group.family === 'bench'));
  assert.ok(selectModelCandidates('ベンチが少ない静かな庭。').some(group => group.family === 'bench'));
  assert.deepEqual(selectModelCandidates('背なしベンチは使わない。'), []);
});

test('general natural and SF requests use metadata tags without a predefined layout or implicit model count', () => {
  for (const [request, keys] of [
    ['森を作る。', ['tree/91', 'plant/91']], ['自然な空間を作る。', ['tree/91', 'plant/91']], ['草原を作る。', ['plant/91']], ['庭を作る。', ['tree/91', 'plant/91']], ['砂漠を作る。', ['plant/92']],
    ['SFの空間を作る。', ['prop/91', 'prop/92']], ['宇宙の設備を作る。', ['prop/91', 'prop/92']], ['基地を作る。', ['prop/91', 'prop/92']],
  ]) {
    const result = selectModelContext(request, fixtureOptions);
    assert.equal(result.selectionMode, 'request-related', request);
    assert.deepEqual(result.models.map(m => m.key).sort(), [...keys].sort(), request);
    assert.equal(result.explicitKeys.length, 0, request); assert.ok(result.models.every(m => m.reason === 'related'));
    assert.ok(result.models.every(m => m.pos === undefined && m.count === undefined && m.rot === undefined));
  }
  const negated = selectModelContext('SFは不要。森を作る。', fixtureOptions);
  assert.ok(negated.models.every(m => m.pack === 'nature')); assert.ok(negated.excludedKeys.includes('prop/91'));
  const themed = selectModelContext('静かな空間。', { ...fixtureOptions, theme: '宇宙' });
  assert.ok(themed.models.every(m => m.pack === 'space')); assert.equal(themed.explicitKeys.length, 0);
});

test('named models and requested families survive a small budget and report the excess instead of dropping a condition', () => {
  const result = selectModelContext('枝のある高木と葉の低い株と青い観測機器を置く。', { ...fixtureOptions, maxModels: 1 });
  assert.equal(result.overBudget, true); assert.equal(result.selectedCount, 3);
  assert.deepEqual(result.explicitKeys.sort(), ['tree/91', 'plant/91', 'prop/91'].sort());
  const byId = selectModelContext('prop/92を使う。', { ...fixtureOptions, maxModels: 1 }); assert.equal(byId.models[0].key, 'prop/92');
  const plural = selectModelContext('肘付きの長椅子と作業机を置く。', { ...fixtureOptions, maxModels: 1 }); assert.equal(plural.selectedCount, 2);
});

test('unknown requests return reproducible fallback with pack/category/family coverage and coherent omission counts', () => {
  const options = { ...fixtureOptions, maxModels: 3 }, input = 'まだ名前のない場所。';
  const first = selectModelContext(input, options), second = selectModelContext(input, options);
  assert.equal(first.selectionMode, 'diverse-fallback'); assert.deepEqual(first, second);
  assert.equal(new Set(first.models.map(m => m.pack)).size, 3); assert.equal(new Set(first.models.map(m => m.family)).size, 3);
  assert.equal(first.selectedCount, 3); assert.equal(first.selectedCount + first.omittedCount + first.excludedCount, first.totalAvailable);
  const forbidden = selectModelContext('青い観測機器は使わない。', options);
  assert.ok(forbidden.excludedKeys.includes('prop/91')); assert.ok(!forbidden.models.some(m => m.key === 'prop/91'));
  const text = buildSelectedModelContext(input, options); assert.match(text, /diverse-fallback/); assert.match(text, /候補を全て置く必要はなく/); assert.match(text, /omittedCount/);
});

test('a specific exclusion does not remove every shorter-alias family member, and new library records remain untouched', () => {
  const selected = selectModelContext('木製椅子を置く。事務椅子は不要。');
  assert.ok(selected.models.some(m => m.key === 'prop/4')); assert.ok(!selected.models.some(m => m.key === 'prop/5')); assert.ok(selected.excludedKeys.includes('prop/5'));
  const original = structuredClone(fixtureLibrary), limited = selectModelContext('青い観測機器と高木を置く。', { ...fixtureOptions, roles: ['tree'] });
  assert.ok(limited.models.every(m => m.role === 'tree')); assert.deepEqual(fixtureLibrary, original);
});
