import test from 'node:test';
import assert from 'node:assert/strict';
import { explicitGenerationRequirements, validateGenerationBrief, inspectRequirements } from '../src/core/generationFidelity.js';
import { reserveTerrainBuildings } from '../src/core/terrainBuildingSites.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { surfaceTop } from '../src/core/spatialGeometry.js';

const brief = (requirements, designGoals = []) => ({ imageObservations: [], requirements, designGoals, spatialStrategy: '構成', unsupported: [] });
const requirement = (kind, role, value, evidence, comparison = 'exact') => ({ kind, role, targetRole: role, comparison, value: String(value), evidence });

test('"他に木や岩は置かない" excludes extras and is not a zero count; kanji counts are read', () => {
  const found = explicitGenerationRequirements('木をちょうど5本、岩をちょうど3個置く。他に木や岩は置かない。', 'free');
  assert.deepEqual(found.filter(r => r.value === 0), []);
  assert.ok(explicitGenerationRequirements('木を三本置く。', 'free').some(r => r.role === 'tree' && r.value === 3));
  assert.ok(explicitGenerationRequirements('建物は不要。', 'free').some(r => r.role === 'building' && r.value === 0));
  assert.ok(explicitGenerationRequirements('木は置かない。', 'free').some(r => r.role === 'tree' && r.value === 0));
});

test('loosely worded measurements become design goals; ground size and counts stay strict', () => {
  const request = '幅60m、奥行60m。直径16mほどの平らな広場。高さ0m、3m、6mの平場。';
  const context = { request, theme: '', mode: 'free' };
  const result = validateGenerationBrief(brief([
    requirement('groundWidth', 'ground', 60, '幅60m'), requirement('groundDepth', 'ground', 60, '奥行60m'),
    requirement('width', 'platform', 16, '直径16mほどの平らな広場'),
    requirement('depth', 'landform', 16, '直径16mほどの平らな広場'),
    requirement('padElevation', 'landform', 0, '高さ0mの平場'),
  ]), context);
  assert.equal(result.requirements.length, 2);
  assert.equal(result.designGoals.filter(g => g.evidence === '直径16mほどの平らな広場').length, 1); // one goal per quoted wording
  assert.ok(result.designGoals.some(g => g.evidence === '直径16mほどの平らな広場'));
  assert.ok(result.designGoals.some(g => g.evidence.includes('高さ0m、3m、6mの平場')));
  assert.throws(() => validateGenerationBrief(brief([requirement('groundWidth', 'ground', 99, '幅60m')]), context), /要求整理/);
  assert.throws(() => validateGenerationBrief(brief([requirement('count', 'tree', 5, '木を置く')]), { ...context, request: '木を置く。' }), /要求整理/);
});

test('hills and roads of a compiled terrain are counted from the design', () => {
  const compilation = { source: { hills: [{}, {}, {}], ridges: [{}], paths: [{}] } };
  const checks = inspectRequirements([], brief([requirement('count', 'landform', 3, '大小3つの丘'), requirement('count', 'path', 1, '一本の道'), requirement('count', 'landform', 1, '尾根')]), compilation);
  assert.deepEqual(checks.map(c => c.passed), [true, true, true]);
});

test('a building that only just blocks a road slides aside; a large overlap is still refused', () => {
  const ground = { id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [64, 0.1, 64], rot: [0, 0, 0] };
  const design = x => ({ hills: [], ridges: [], pads: [], paths: [{ width: 6, points: [{ x: 0, z: 20, height: 0 }, { x: 0, z: -20, height: 0 }] }], baseHeight: 0, x });
  const building = x => ({ id: 'b', role: 'building', variant: 1, pos: [x, 3, 0], size: [10.8, 6, 14.6], rot: [0, 0, 0], supportId: '__generated_terrain' });
  const near = reserveTerrainBuildings(design(), [building(-8)], ground);
  assert.ok(near.reservations[0].shifted && near.reservations[0].shifted.distance <= 3);
  assert.ok(Math.abs(near.reservations[0].x) >= 8.7);
  const tight = { ...ground, size: [20, 0.1, 20] };
  assert.throws(() => reserveTerrainBuildings(design(), [building(0)], tight), /道を塞ぎます/);
});

test('start markers are seated on the terrain and decorations standing on them are moved aside', async () => {
  // Recorded Gemini response: the start marker sat 0.5 m below the plaza and a tree stood on it.
  const { stage } = (await import('../eval/responses/exact_counts.json', { with: { type: 'json' } })).default;
  const compiled = compileTerrainDesign(structuredClone(stage));
  const assembled = assembleGeneration(compiled.objects, validateObjects(compiled.objects), { requirements: [] });
  const start = assembled.objects.find(o => o.role === 'spawn'), trees = assembled.objects.filter(o => o.role === 'tree');
  assert.ok(Math.abs(start.pos[1] - start.size[1] / 2 - 0.5) < 0.01);
  assert.equal(trees.length, stage.objects.filter(o => o.role === 'tree').length);
  for (const tree of trees) assert.ok(Math.hypot(tree.pos[0] - start.pos[0], tree.pos[2] - start.pos[2]) > 3, `${tree.id} stands on the start`);
});

test('a goal quoted from the request but labelled as the theme is relabelled, not rejected', () => {
  const context = { request: 'のどかな丘の村。建物を2棟。', theme: 'のどかな丘の村', mode: 'free' };
  const goal = (source, evidence) => ({ description: '丘の村らしい景観', source, evidence });
  const ok = validateGenerationBrief(brief([], [goal('theme', 'のどかな丘の村。')]), context);
  assert.equal(ok.designGoals[0].source, 'request');
  assert.throws(() => validateGenerationBrief(brief([], [goal('request', '存在しない根拠')]), context), /根拠が参照元にありません/);
});

test('a reviewer that passes a terrain goal without naming an object is evidenced by the terrain; other goals still need objects', async () => {
  const { validateGenerationReview } = await import('../src/core/generationFidelity.js');
  const goal = (description, evidence) => ({ description, source: 'request', evidence });
  const briefWith = goals => ({ requirements: [], designGoals: goals, spatialStrategy: 'x', unsupported: [] });
  const objects = [{ id: 'g1', role: 'ground' }, { id: '__generated_terrain', role: 'landform' }, { id: 'house', role: 'building' }];
  const review = checks => ({ checks, omissions: [] });
  const road = goal('歩ける道が一本通る', '歩ける道を一本通す');
  const passed = validateGenerationReview(review([{ index: 0, passed: true, detail: '道が定義されている', objectIds: [] }]), briefWith([road]), objects);
  assert.deepEqual(passed.checks[0].objectIds, ['__generated_terrain']);
  const colour = goal('屋根が赤い', '屋根は赤');
  assert.throws(() => validateGenerationReview(review([{ index: 0, passed: true, detail: '赤い', objectIds: [] }]), briefWith([colour]), objects), /確認根拠が不正/);
  assert.throws(() => validateGenerationReview(review([{ index: 0, passed: true, detail: '道', objectIds: [] }]), briefWith([road]), objects.filter(o => o.id !== '__generated_terrain')), /確認根拠が不正/);
  assert.doesNotThrow(() => validateGenerationReview(review([{ index: 0, passed: false, detail: '道がない', objectIds: [] }]), briefWith([road]), objects));
});

test('a placement "on the plateau" is a review goal; a placement between real objects is still checked by position', () => {
  const request = '北側に高さ6mの台地がある。台地の上に建物を2棟置く。橋の上に木を置く。';
  const context = { request, theme: '', mode: 'free' };
  const result = validateGenerationBrief(brief([requirement('above', 'building', 0, '台地の上に建物を2棟置く'), requirement('above', 'tree', 0, '橋の上に木を置く')]), context);
  // the plateau placement becomes a goal; the two-building count stays a strict requirement
  assert.ok(!result.requirements.some(r => r.kind === 'above' && r.role === 'building'));
  assert.ok(result.requirements.some(r => r.kind === 'above' && r.role === 'tree'));
  assert.ok(result.requirements.some(r => r.kind === 'count' && r.role === 'building' && r.value === 2));
  assert.ok(result.designGoals.some(g => g.evidence === '台地の上に建物を2棟置く'));
});

test('a tree that floats metres above the terrain is seated on it, unless floating was requested', () => {
  const draft = { objects: [{ id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [50, 0.1, 50], rot: [0, 0, 0] },
      { id: 't3', role: 'tree', variant: 1, pos: [10, 5, 10], size: [3, 4, 3], rot: [0, 0, 0] }],
    terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [{ x: 10, z: 10, radius: 12, rise: 3 }], ridges: [], pads: [], paths: [] } };
  const compiled = compileTerrainDesign(draft), normalized = validateObjects(compiled.objects);
  const seated = assembleGeneration(compiled.objects, normalized, { requirements: [] }).objects.find(o => o.id === 't3');
  const terrain = normalized.find(o => o.id === '__generated_terrain');
  assert.ok(Math.abs(seated.pos[1] - seated.size[1] / 2 - surfaceTop(terrain, 10, 10)) < 0.01);
  const floating = assembleGeneration(compiled.objects, normalized, { requirements: [] }, { allowFloating: true }).objects.find(o => o.id === 't3');
  assert.deepEqual(floating.pos, normalized.find(o => o.id === 't3').pos);
});

test('extra review checks past the last goal are dropped; too few checks are still rejected', async () => {
  const { validateGenerationReview } = await import('../src/core/generationFidelity.js');
  const goal = (description, evidence) => ({ description, source: 'request', evidence });
  const briefWith = n => ({ requirements: [], designGoals: Array.from({ length: n }, (_, i) => goal(`目標${i}`, `根拠${i}`)), spatialStrategy: 'x', unsupported: [] });
  const objects = [{ id: 'g1', role: 'ground' }, { id: 'b1', role: 'building' }];
  const check = (index, passed = true) => ({ index, passed, detail: `確認${index}`, objectIds: ['b1'] });
  const extra = validateGenerationReview({ checks: [check(0), check(1), check(2, false), check(3)], omissions: [] }, briefWith(2), objects);
  assert.deepEqual(extra.checks.map(c => c.index), [0, 1]);
  const dup = validateGenerationReview({ checks: [check(0), check(0, false), check(1)], omissions: [] }, briefWith(2), objects);
  assert.deepEqual(dup.checks.map(c => [c.index, c.passed]), [[0, true], [1, true]]);
  assert.throws(() => validateGenerationReview({ checks: [check(0)], omissions: [] }, briefWith(2), objects), /確認が欠落/);
  assert.throws(() => validateGenerationReview({ checks: [check(1), check(2), check(3)], omissions: [] }, briefWith(3), objects), /確認が欠落|確認根拠/);
});

test('observations of an image that was not attached are dropped; with an image they are kept', () => {
  const context = hasImage => ({ request: '丘の村。', theme: '', mode: 'free', hasImage });
  const input = { ...brief([]), imageObservations: ['青い空と緑の丘が見える'] };
  assert.deepEqual(validateGenerationBrief(input, context(false)).imageObservations, []);
  assert.deepEqual(validateGenerationBrief(input, context(true)).imageObservations, ['青い空と緑の丘が見える']);
});
