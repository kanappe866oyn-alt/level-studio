import test from 'node:test';
import assert from 'node:assert/strict';
import { explicitGenerationRequirements, validateGenerationBrief, inspectRequirements } from '../src/core/generationFidelity.js';

const read = text => explicitGenerationRequirements(text, 'free').filter(r => r.kind === 'count').map(r => `${r.role}:${r.comparison}:${r.value}`).sort();

test('an aggregate vegetation exclusion is retained as a group goal instead of failing a fabricated tree-only reading', () => {
  const request = '植生、水辺は不要。';
  for (const role of ['tree', 'plant']) {
    const input = { imageObservations: [], requirements: [{ kind: 'count', role, targetRole: role, comparison: 'exact', value: '0', evidence: request }], designGoals: [], spatialStrategy: '部材から構成する', unsupported: [] };
    const brief = validateGenerationBrief(input, { request, mode: 'free' });
    assert.ok(brief.designGoals.some(g => g.evidence === request)); assert.ok(!brief.requirements.some(r => r.role === role));
  }
  assert.ok(read('樹木は不要。').includes('tree:exact:0'));
});
test('excluding a named bookshelf model does not forbid all generated equipment parts', () => {
  const request = '設備を部材から作る。既存の本棚モデルを設備の代わりに使わない。';
  const input = { imageObservations: [], requirements: [{ kind: 'count', role: 'prop', targetRole: 'prop', comparison: 'exact', value: '0', evidence: '既存の本棚モデルを設備の代わりに使わない。' }], designGoals: [], spatialStrategy: '円柱と円錐から組み立てる', unsupported: [] };
  const brief = validateGenerationBrief(input, { request, mode: 'free' });
  assert.equal(brief.requirements.filter(r => r.role === 'prop').length, 0);
  assert.ok(brief.designGoals.some(g => g.evidence === input.requirements[0].evidence));
});
test('a named floor top retains its measurable elevation instead of becoming a reviewer-only goal', () => {
  const request = '北側に床上面が高さ2mの司令台を設ける。';
  const input = { imageObservations: [], requirements: [{ kind: 'elevation', role: 'platform', targetRole: 'platform', comparison: 'exact', value: '2', evidence: request }], designGoals: [], spatialStrategy: '北に床と階段を作る', unsupported: [] };
  const brief = validateGenerationBrief(input, { request, mode: 'free' });
  assert.equal(brief.requirements.length, 1);
  assert.equal(inspectRequirements([{ role: 'platform', pos: [0, 2, 0], size: [6, .4, 6] }], brief)[0].passed, false);
  assert.equal(inspectRequirements([{ role: 'platform', pos: [0, 1.8, 0], size: [6, .4, 6] }], brief)[0].passed, true);
});
test('non-town requests can forbid housing exterior models without rejecting the quoted subject', () => {
  for (const subject of ['家の外観モデル', '住宅', '家屋']) {
    const request = `${subject}、樹木、岩、水辺は不要。`;
    const input = { imageObservations: [], requirements: [{ kind: 'count', role: 'building', targetRole: 'building', comparison: 'exact', value: '0', evidence: request }], designGoals: [], spatialStrategy: '室内を部材から組み立てる', unsupported: [] };
    assert.ok(validateGenerationBrief(input, { request, mode: 'free' }).requirements.some(r => r.role === 'building' && r.value === 0));
  }
});

test('joined verbatim sentences recover the full source span including skipped qualifiers; paraphrases fail with a specific citation', () => {
  const request = '地形はほぼ平坦。木は2本。室内と水辺は不要。';
  const brief = evidence => ({ imageObservations: [], requirements: [], designGoals: [{ description: '景観の指定', source: 'request', evidence }], spatialStrategy: '通り沿いに配置', unsupported: [] });
  assert.equal(validateGenerationBrief(brief('地形はほぼ平坦。室内と水辺は不要。'), { request, mode: 'free' }).designGoals[0].evidence, request);
  assert.throws(() => validateGenerationBrief(brief('地形は平坦。室内と水辺は不要。'), { request, mode: 'free' }), /根拠.*地形は平坦/);
});

test('building subtype totals and zero flowers can share quoted sentences with other counts', () => {
  const request = '建物は店舗付き住宅3棟、町家2棟、倉庫1棟、合計6棟。木は2本、草花は0個、岩は0個。';
  assert.deepEqual(read(request), ['building:exact:6', 'plant:exact:0', 'rock:exact:0', 'tree:exact:2']);
  const requirements = [['building', '6'], ['tree', '2'], ['plant', '0'], ['rock', '0']].map(([role, value]) => ({ kind: 'count', role, targetRole: role, comparison: 'exact', value, evidence: request }));
  const brief = { requirements, imageObservations: [], designGoals: [], spatialStrategy: '通り沿いに配置', unsupported: [] };
  assert.equal(validateGenerationBrief(brief, { request, mode: 'free' }).requirements.length, 4);
  assert.throws(() => validateGenerationBrief({ ...brief, requirements: [{ ...requirements[0], value: '5' }] }, { request, mode: 'free' }), /不一致|矛盾/);
  assert.deepEqual(read('建物は3棟、木は合計6本。'), ['building:exact:3', 'tree:exact:6']);
});

test('how strictly a count is stated decides the comparison', () => {
  const table = [
    ['木を5本置く', ['tree:exact:5']],
    ['木をちょうど5本置く', ['tree:exact:5']],
    ['木を全部で5本', ['tree:exact:5']],
    ['木を合計5本', ['tree:exact:5']],
    ['木を五本', ['tree:exact:5']],
    ['木を5本以上', ['tree:atLeast:5']],
    ['木を最低5本', ['tree:atLeast:5']],
    ['木を少なくとも5本', ['tree:atLeast:5']],
    ['木は5本以下', ['tree:atMost:5']],
    ['木を5本まで', ['tree:atMost:5']],
    ['木を最大5本', ['tree:atMost:5']],
    ['木を5本以内', ['tree:atMost:5']],
    ['木を5本未満', ['tree:atMost:4']],
    ['木を10本以上20本以下', ['tree:atLeast:10', 'tree:atMost:20']],
    ['木は不要', ['tree:exact:0']],
    ['木は置かない', ['tree:exact:0']],
    ['木も岩も不要', ['rock:exact:0', 'tree:exact:0']],
    ['木や岩は置かない', ['rock:exact:0', 'tree:exact:0']],
    ['岩を3個、木を5本', ['rock:exact:3', 'tree:exact:5']],
    ['木をちょうど5本、岩をちょうど3個置く。他に木や岩は置かない。', ['rock:exact:3', 'tree:exact:5']],
    // an approximation is not a count to hold
    ['木を約5本', []], ['木は5本程度', []], ['木を5本くらい', []], ['木を5本前後', []],
  ];
  for (const [text, expected] of table) assert.deepEqual(read(text), expected, text);
});

test('a reader that states a count more strictly than the request is refused; an approximation becomes a goal', () => {
  const brief = (evidence, comparison, value = '5') => ({ imageObservations: [], requirements: [{ kind: 'count', role: 'tree', targetRole: 'tree', comparison, value, evidence }], designGoals: [], spatialStrategy: 'x', unsupported: [] });
  const ctx = request => ({ request, theme: '', mode: 'free' });
  assert.equal(validateGenerationBrief(brief('木をちょうど5本', 'exact'), ctx('木をちょうど5本置く。')).requirements.length, 1);
  assert.equal(validateGenerationBrief(brief('木を5本以上', 'atLeast'), ctx('木を5本以上置く。')).requirements[0].comparison, 'atLeast');
  assert.throws(() => validateGenerationBrief(brief('木を5本以上', 'exact'), ctx('木を5本以上置く。')), /要求整理/);
  assert.throws(() => validateGenerationBrief(brief('木を5本まで', 'exact'), ctx('木を5本まで置く。')), /要求整理|矛盾/);
  const approximate = validateGenerationBrief(brief('木を約5本', 'exact'), ctx('木を約5本置く。'));
  assert.equal(approximate.requirements.length, 0);
  assert.ok(approximate.designGoals.some(g => g.evidence === '木を約5本'));
  // two counts in one quote (the recorded failure: "ちょうど" between the particle and the number)
  const both = validateGenerationBrief({ ...brief('木をちょうど5本、岩をちょうど3個置く。', 'exact'), requirements: [
    { kind: 'count', role: 'tree', targetRole: 'tree', comparison: 'exact', value: '5', evidence: '木をちょうど5本、岩をちょうど3個置く。' },
    { kind: 'count', role: 'rock', targetRole: 'rock', comparison: 'exact', value: '3', evidence: '木をちょうど5本、岩をちょうど3個置く。' }] }, ctx('木をちょうど5本、岩をちょうど3個置く。他に木や岩は置かない。'));
  assert.deepEqual(both.requirements.map(r => `${r.role}:${r.value}`).sort(), ['rock:3', 'tree:5']);
});

test('a "road you can climb" is read as a road, not a stair; a request that says stair stays a stair', () => {
  const request = '崖の上に登れる道を一本通す。', base = { imageObservations: [], designGoals: [{ description: 'x', source: 'request', evidence: request }], spatialStrategy: 's', unsupported: [] };
  const road = validateGenerationBrief({ ...base, requirements: [{ kind: 'count', role: 'climb', targetRole: 'climb', comparison: 'atLeast', value: '1', evidence: '崖の上に登れる道を一本通す' }] }, { request, mode: 'free' });
  assert.ok(!road.requirements.some(r => r.role === 'climb'));
  const stairRequest = '階段を2つ作る。';
  const stair = validateGenerationBrief({ ...base, designGoals: [{ description: 'x', source: 'request', evidence: stairRequest }], requirements: [] }, { request: stairRequest, mode: 'free' });
  assert.ok(stair.requirements.some(r => r.role === 'climb' && r.value === 2));
});

test('a feature seen in the reference image that no goal mentions becomes a goal for the final check; an image-less request invents none', () => {
  const request = '添付画像の地形を参考に自然公園を作る。', goals = [{ description: '自然公園を作る', source: 'request', evidence: request.slice(0, 5) }];
  const input = { imageObservations: ['中央を川が流れ、両岸に階段や橋がある'], requirements: [], designGoals: goals, spatialStrategy: 's', unsupported: [] };
  const withImage = validateGenerationBrief(input, { request, mode: 'free', hasImage: true });
  const added = withImage.designGoals.filter(g => g.source === 'image');
  assert.equal(added.length, 1);
  assert.match(added[0].description, /川・橋・階段/);
  const declared = validateGenerationBrief({ ...input, unsupported: ['川は作れない'] }, { request, mode: 'free', hasImage: true });
  assert.match(declared.designGoals.map(g => g.description).join(), /のうち、橋・階段を/);
  assert.equal(validateGenerationBrief(input, { request, mode: 'free', hasImage: false }).designGoals.length, 1);
});

test('the user\'s own words that remove or replace an image feature stop it from becoming a goal', () => {
  const base = { imageObservations: ['中央を川が流れ、橋と階段がある'], requirements: [], spatialStrategy: 's', unsupported: [] };
  const read = request => validateGenerationBrief({ ...base, designGoals: [{ description: '公園', source: 'request', evidence: request.slice(0, 2) }] }, { request, mode: 'free', hasImage: true })
    .designGoals.filter(g => g.source === 'image').map(g => g.description.replace(/^.*のうち、/, '')).join('');
  assert.match(read('公園を作る。画像を参考に。'), /川・橋・階段/);
  assert.match(read('公園を作る。橋は不要。'), /^川・階段/);
  assert.match(read('公園を作る。川ではなく池にする。'), /橋・階段/);
  assert.doesNotMatch(read('公園を作る。川と橋と階段は置かない。'), /川|橋|階段/);
});

test('a count the quoted words state plainly is read from the words when the reader\'s comparison disagrees', () => {
  const request = '台地の上に建物を1棟置く。', base = { imageObservations: [], designGoals: [{ description: '建物', source: 'request', evidence: '建物を1棟置く' }], spatialStrategy: 's', unsupported: [] };
  const brief = validateGenerationBrief({ ...base, requirements: [{ kind: 'count', role: 'building', targetRole: 'building', comparison: 'atLeast', value: '1', evidence: '建物を1棟置く' }] }, { request, mode: 'free' });
  assert.deepEqual(brief.requirements.filter(r => r.role === 'building').map(r => `${r.comparison}:${r.value}`), ['exact:1']);
});

test('"幅3mの階段" is the stair\'s width, not the ground\'s', () => {
  const kinds = text => explicitGenerationRequirements(text, 'free').map(r => `${r.kind}/${r.role}=${r.value}`).sort();
  assert.deepEqual(kinds('幅48m、奥行48m。台地を作り、幅3mの階段で登れる。'), ['groundDepth/ground=48', 'groundWidth/ground=48', 'width/climb=3']);
  assert.deepEqual(kinds('幅56m、奥行56m。'), ['groundDepth/ground=56', 'groundWidth/ground=56']);
});

test('"橋が複数" asks for at least two bridges, checked in the finished stage; a single bridge is enough when the image shows one', async () => {
  const { imageFeatureGoals, inspectImageFeatureGoals } = await import('../src/core/imageFeatures.js');
  const many = imageFeatureGoals(['川に架かる橋が複数存在している'], '自然公園を作る。', [], '').goals;
  assert.deepEqual(many[0].atLeast, { 橋: 2 });
  const one = imageFeatureGoals(['川に木製の橋が架かっている'], '自然公園を作る。', [], '').goals;
  assert.equal(one[0].atLeast, undefined);
  const bridge = id => ({ id, role: 'bridge', type: 'box', pos: [0, 0, 0], size: [4, .4, 8], rot: [0, 0, 0] });
  assert.ok(inspectImageFeatureGoals({ designGoals: many }, [bridge('a')], { source: {} }).some(i => /1個しかありません/.test(i)));
  assert.ok(!inspectImageFeatureGoals({ designGoals: many }, [bridge('a'), bridge('b')], { source: {} }).some(i => /個しかありません/.test(i)));
});
