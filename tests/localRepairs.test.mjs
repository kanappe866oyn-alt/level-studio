import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectTerrainRoutes } from '../src/core/terrainRouteInspection.js';
import { repairWalkways, openTallCorridors, isPlaceLike, measureRoadBlockage } from '../src/core/walkwayRepair.js';
import { recoverMismatchedNativeModel, inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { selectModelContext } from '../src/core/modelSelectionContext.js';
import { classifyFailure } from '../src/core/failureClasses.js';

const ground = (size = 60) => ({ id: 'g1', role: 'ground', type: 'box', name: 'メイン地面', pos: [0, -.1, 0], size: [size, .2, size], rot: [0, 0, 0], variant: 0, surface: 'soil' });
const road = points => ({ enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [], paths: [{ width: 4, points: points.map(([x, z]) => ({ x, z, height: 0 })) }] });
const prim = (id, name, role, pos, size, extra = {}) => ({ id, role, type: 'box', name, pos, size, rot: [0, 0, 0], variant: 0, surface: 'paving', ...extra });
const build = (objects, points) => {
  const raw = compileTerrainDesign(structuredClone({ objects: [ground(), ...objects], terrainDesign: road(points) }));
  const out = assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {});
  return { raw, objects: validateObjects(out.objects) };
};
const sizes = objects => Object.fromEntries(objects.map(o => [o.id, o.size.map(v => +v.toFixed(3)).join('x')]));

test('a flat prop slab and a tall box laid across a road become the place they were named for; the road, floor and other objects stay', () => {
  // The same mistake in two scenes with nothing in common: a ruin\'s passage and a harbour\'s boardwalk.
  for (const [name, passage, hall] of [['ruin', '狭い通路', '大きな空間'], ['harbour', '桟橋の板道', '船着き場の広場']]) {
    const { raw, objects } = build([
      prim('c1', passage, 'prop', [0, 1.5, -12], [3, 3, 14]),
      prim('r1', hall, 'prop', [0, .1, 12], [30, .2, 30]),
      prim('keep', '石柱', 'prop', [20, 1, 20], [1, 2, 1]),
    ], [[0, -22], [0, -4], [0, 8]]);
    const before = inspectTerrainRoutes(objects, raw.terrainCompilation).issues;
    assert.ok(before.length, `${name}: the layout blocks the road to begin with`);
    const fixed = repairWalkways(objects, { compilation: raw.terrainCompilation, normalize: validateObjects });
    assert.deepEqual(inspectTerrainRoutes(fixed.objects, raw.terrainCompilation).issues, [], `${name}: the road passes after the repair`);
    assert.ok(fixed.changes.some(c => c.kind === 'solidPassageOpened' || c.kind === 'solidPlaceMadeWalkable'), `${name}: reason recorded`);
    // Targeted: the floor, the road's compilation and the unrelated pillar are untouched.
    assert.equal(sizes(fixed.objects).g1, sizes(objects).g1);
    assert.equal(sizes(fixed.objects).keep, sizes(objects).keep);
    assert.deepEqual(fixed.objects.find(o => o.id === 'keep').pos, objects.find(o => o.id === 'keep').pos);
    // The passage keeps its length and height, opened to at least the road width, between two walls.
    const walls = fixed.objects.filter(o => /^c1_wall_/.test(o.id));
    if (walls.length) { assert.equal(walls.length, 2); assert.ok(walls.every(w => w.size[1] === 3 && w.role === 'wall')); }
  }
});

test('a movable object on a road is slid aside in its own kind and size; nothing is repaired when the road already passes', () => {
  for (const [label, obstacle] of [['village cart', prim('cart', '荷車', 'prop', [0, 1, -6], [2.5, 2, 4], { surface: 'wood' })], ['fort barricade', prim('bar', 'バリケード', 'prop', [0, 1, -6], [6, 2, 1], { surface: 'wood' })]]) {
    const { raw, objects } = build([obstacle], [[0, -20], [0, 0], [0, 10]]);
    assert.ok(inspectTerrainRoutes(objects, raw.terrainCompilation).issues.length, label);
    const fixed = repairWalkways(objects, { compilation: raw.terrainCompilation, normalize: validateObjects });
    assert.deepEqual(inspectTerrainRoutes(fixed.objects, raw.terrainCompilation).issues, [], label);
    const moved = fixed.objects.find(o => o.id === obstacle.id), was = objects.find(o => o.id === obstacle.id);
    assert.deepEqual(moved.size, was.size);
    assert.equal(moved.name, was.name);
    assert.ok(Math.hypot(moved.pos[0] - was.pos[0], moved.pos[2] - was.pos[2]) <= 24);
  }
  const clear = build([prim('far', '石柱', 'prop', [18, 1, 18], [1, 2, 1])], [[0, -20], [0, 10]]);
  const same = repairWalkways(clear.objects, { compilation: clear.raw.terrainCompilation, normalize: validateObjects });
  assert.equal(same.changes.length, 0);
  assert.equal(same.objects, clear.objects, 'the very same objects come back');
});

test('place-like means a place to walk, not a thing to look at', () => {
  assert.ok(isPlaceLike(prim('a', '狭い通路', 'prop', [0, 1, 0], [3, 3, 8])));
  assert.ok(isPlaceLike(prim('b', 'x', 'corridor', [0, 1, 0], [3, 3, 8], { surface: undefined })));
  assert.ok(!isPlaceLike(prim('c', '道標', 'prop', [0, 1, 0], [1, 2, 1])));
  assert.ok(!isPlaceLike(prim('d', '石の柱', 'prop', [0, 1, 0], [1, 3, 1])));
  assert.ok(!isPlaceLike({ id: 'e', role: 'prop', type: 'sphere', name: '広場', pos: [0, 0, 0], size: [2, 2, 2] }));
});

test('a tall corridor box (a "narrow passage") is rebuilt as a floor between two walls before the stage is assembled', () => {
  const draft = { objects: [{ id: 'co', role: 'corridor', type: 'box', name: '細い回廊', pos: [0, 1.5, 0], size: [3, 3, 12], rot: [0, 0, 0], surface: 'paving' }, { id: 'ok', role: 'corridor', type: 'box', name: '渡り廊下', pos: [10, .1, 0], size: [3, .2, 12], rot: [0, 0, 0] }, { id: 'raised', role: 'corridor', type: 'box', name: '高架', pos: [20, 1.5, 0], size: [3, 3, 12], rot: [0, 0, 0], surfaceY: 3 }] };
  const out = openTallCorridors(draft);
  assert.deepEqual(out.draft.objects.map(o => o.id), ['co', 'co_wall_a', 'co_wall_b', 'ok', 'raised']);
  const [floor, a, b] = out.draft.objects;
  assert.equal(floor.size[1], .2);
  assert.ok(a.size[1] === 3 && b.size[1] === 3 && a.role === 'wall');
  assert.ok(Math.abs(a.pos[0] - b.pos[0]) >= floor.size[0] + .5, 'the walls stand outside the floor');
  assert.equal(out.changes.length, 1);
  assert.equal(openTallCorridors(out.draft).changes.length, 0, 'once is enough');
});

test('a model named for one catalogue entry but given another is swapped for the one its name points to, in the same role', () => {
  // A potted plant given the bench's number: the catalogue's own check says so and names the entry its name points to.
  const wrong = { objects: [{ id: 'b', role: 'prop', type: 'box', name: '小さな鉢植え', variant: 3, pos: [3, .5, 4], size: [1, 1, 1], rot: [0, .5, 0], material: 0 }] };
  assert.equal(inspectNativeModelSelection(wrong.objects).checks[0].passed, false);
  const out = recoverMismatchedNativeModel(wrong);
  assert.equal(out.changes.length, 1);
  assert.equal(out.changes[0].kind, 'nativeModelMixupFixed');
  assert.equal(out.draft.objects[0].role, 'prop');
  assert.equal(out.draft.objects[0].variant, 20);
  assert.deepEqual(out.draft.objects[0].pos, [3, .5, 4]);
  assert.deepEqual(out.draft.objects[0].rot, [0, .5, 0]);
  assert.equal(inspectNativeModelSelection(out.draft.objects).checks[0].passed, true);
  // an object that already matches, or whose name is no catalogue entry, is left alone
  assert.equal(recoverMismatchedNativeModel({ objects: [{ id: 'z', role: 'prop', type: 'box', name: '何か', variant: 3, pos: [0, 0, 0], size: [1, 1, 1] }] }).changes.length, 0);
  assert.equal(recoverMismatchedNativeModel({ objects: [{ id: 'y', role: 'prop', type: 'box', name: '小さな鉢植え', variant: 20, pos: [0, 0, 0], size: [1, 1, 1] }] }).changes.length, 0);
});

test('木箱 is a box, not a tree; 木の下 and 木々 still are trees; 木の箱・木の椅子 are about wood, not trees', () => {
  const trees = request => selectModelContext(request, { theme: '指定なし' }).models.filter(m => m.role === 'tree' && /木|related|requested|direct/.test(m.reason + m.matchedTerms.join(''))).filter(m => m.matchedTerms.includes('木')).length;
  for (const request of ['木箱がたくさんある倉庫を作って', '木箱を積んだ作業場。', '道中に木の箱を置く', '木の椅子と木の机のある部屋', '石の壁と木の桟橋']) assert.equal(trees(request), 0, request);
  for (const request of ['大きな木の下で休める広場', '木々に囲まれた小道', '丘に一本の木がある']) assert.ok(trees(request) > 0, request);
});

test('every recorded failure is sorted by where it stopped: reading, models, placement, walking, provider', () => {
  const kind = (error, code) => classifyFailure({ error, code }).primary;
  assert.equal(kind('Generation stopped (503)', 503), 'provider');
  assert.equal(kind('Generation stopped (429)', 429), 'provider');
  assert.equal(kind('同じ種類の問題が修正されなかったため、これ以上AIへ修正を依頼せずに停止しました。\n地形の道1: 指定幅の閉塞、段差、または往復歩行できない箇所があります', 'GENERATION_VALIDATION'), 'walking');
  assert.equal(kind('指定条件・配置の検証を通過できませんでした。\nobj1: 名前は金具の宝箱ですが実際のモデルはobjective/1です。', 'GENERATION_VALIDATION'), 'model');
  assert.equal(kind('要求不一致: count/tree 指定=exact 1 実際=2 根拠「広葉樹Aを1本」', 'GENERATION_VALIDATION'), 'reading');
  assert.equal(kind('場所ごとの構成を展開できませんでした。reg1: 実物一組の幅1.42m・奥行2.38mがplacement_regionに収まりません。', 'GENERATION_VALIDATION'), 'placement');
  assert.equal(kind('どこにも当てはまらない文', 'GENERATION_VALIDATION'), 'other');
});

test('the blockage measure counts only places a person cannot stand on the road', () => {
  const { raw, objects } = build([], [[0, -20], [0, 10]]);
  assert.equal(measureRoadBlockage(objects, raw.terrainCompilation).blocked, 0);
});

test('a record of more than 24 composition groups is trimmed to the 24 that name the most objects; no object is touched', async () => {
  const { recoverCompositionReferences } = await import('../src/core/generatedComposition.js');
  const objects = Array.from({ length: 30 }, (_, i) => ({ id: `o${i}`, role: 'prop', pos: [i, 0, 0], size: [1, 1, 1] }));
  const groups = objects.map((o, i) => ({ label: `g${i}`, purpose: 'p', object_ids: i < 3 ? [o.id, `o${(i + 1) % 30}`, `o${(i + 2) % 30}`] : [o.id] }));
  const out = recoverCompositionReferences({ objects, design_rationale: { composition_groups: groups, key_decisions: [] } });
  assert.equal(out.draft.design_rationale.composition_groups.length, 24);
  assert.ok(['g0', 'g1', 'g2'].every(label => out.draft.design_rationale.composition_groups.some(g => g.label === label)), 'the largest groups stay');
  assert.deepEqual(out.draft.objects, objects);
  assert.equal(out.changes[0].kind, 'compositionGroupsTrimmed');
  const fine = recoverCompositionReferences({ objects, design_rationale: { composition_groups: groups.slice(0, 5), key_decisions: [] } });
  assert.equal(fine.changes.length, 0);
});

test('a rock group that cannot stand where it was put (a plaza on it) is moved to the nearest free ground with the same count, height and spread', async () => {
  const { expandDesignFeatures } = await import('../src/core/designFeatures.js');
  const ground = { id: 'g', role: 'ground', type: 'box', name: '地面', pos: [0, -.5, 0], size: [80, 1, 80], rot: [0, 0, 0], variant: 1 };
  const draft = () => ({ objects: [structuredClone(ground)], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [{ x: 0, z: 0, width: 24, depth: 24, height: 0 }], paths: [], formations: [{ x: 0, z: 0, count: 3, height: 8, spread: 3 }] } });
  process.env.LEVEL_STUDIO_NO_LOCAL_REPAIR = '1';
  const before = expandDesignFeatures(draft());
  delete process.env.LEVEL_STUDIO_NO_LOCAL_REPAIR;
  assert.equal(before.unbuilt.length, 1, 'without the repair the group cannot be built: ' + JSON.stringify(before.unbuilt));
  const after = expandDesignFeatures(draft());
  assert.equal(after.unbuilt.length, 0);
  assert.equal(after.changes[0].kind, 'formationMoved');
  const rocks = after.draft.objects.filter(o => o.designFeature === 'formation');
  assert.ok(rocks.length >= 1 && rocks.length <= 3);
  assert.ok(rocks.every(r => Math.abs(r.pos[0]) > 12 || Math.abs(r.pos[2]) > 12), 'no rock stands on the plaza');
  // a group that fits where it was put is not moved
  const free = draft(); free.terrainDesign.pads = [];
  assert.equal(expandDesignFeatures(free).changes[0].kind, 'formationBuilt');
});

test('a material given to a shipped model (building, tree, vehicle) is dropped and the model kept; a box the model builds keeps its material', async () => {
  const { dropSurfaceFromModels } = await import('../src/core/generatedSurface.js');
  const draft = { objects: [
    { id: 'b1', role: 'building', type: 'box', name: '古い家', variant: 2, surface: 'brick', pos: [0, 0, 0], size: [8, 6, 8] },
    { id: 't1', role: 'tree', type: 'box', name: '木', variant: 1, surface: 'wood', pos: [5, 0, 0], size: [2, 4, 2] },
    { id: 'v1', role: 'vehicle', type: 'box', name: '車', variant: 1, surface: 'metal', pos: [9, 0, 0], size: [2, 1.5, 4] },
    { id: 'w1', role: 'wall', type: 'box', name: '壁', variant: 1, surface: 'brick', pos: [0, 0, 5], size: [6, 3, .4] },
    { id: 'p1', role: 'prop', type: 'cylinder', name: '柱', surface: 'concrete', pos: [2, 0, 5], size: [1, 3, 1] },
    { id: 's1', role: 'spawn', type: 'box', name: '開始', surface: 'paving', pos: [0, 0, 9], size: [1, .1, 1] },
  ] };
  const out = dropSurfaceFromModels(draft);
  assert.deepEqual(out.changes.map(c => c.id), ['b1', 't1', 'v1']);
  assert.ok(out.draft.objects.slice(0, 3).every(o => o.surface === undefined && o.variant !== undefined));
  assert.deepEqual(out.draft.objects.slice(3), draft.objects.slice(3), 'wall, prop and marker are untouched');
  assert.equal(out.draft.objects[0].name, '古い家');
  assert.equal(dropSurfaceFromModels(out.draft).changes.length, 0);
  // the stage then validates, where it used to throw
  const ground = { id: 'g', role: 'ground', type: 'box', name: '地面', pos: [0, -.1, 0], size: [40, .2, 40], rot: [0, 0, 0], variant: 0 };
  assert.throws(() => validateObjects([ground, ...structuredClone(draft.objects.slice(0, 1))]));
  assert.doesNotThrow(() => validateObjects([ground, ...out.draft.objects.slice(0, 3)]));
});
