import test from 'node:test';
import assert from 'node:assert/strict';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { fitSiteToContents, siteMargin } from '../src/core/siteFit.js';

const box = (id, name, role, pos, size, extra = {}) => ({ id, name, role, type: 'box', variant: 1, material: 0, pos, size, rot: [0, 0, 0], ...extra });
const shop = () => validateObjects([
  box('gnd', '地面', 'ground', [0, -.05, 0], [10, .1, 16]),
  { id: 'pathway', name: '通路', role: 'path', type: 'spline', variant: 1, material: 1, pos: [0, -.06, 0], size: [3, .1, 12], rot: [0, 0, 0], points: [[0, -.06, -6], [0, -.06, 0], [0, -.06, 6]] },
  box('bike', '自転車', 'prop', [-1, .5, -3], [.5, 1, 1.94], { variant: 99 }),
  box('bench', '作業台', 'prop', [-1, .5, 3], [1.6, 2, .8], { variant: 115 }),
  box('tools', '工具箱', 'prop', [1.2, .25, 3], [.72, .52, .49], { variant: 130 }),
]);
const fit = (objects, over = {}) => fitSiteToContents(objects, { request: '小さな自転車修理店。入口から奥の作業台まで歩ける。', brief: { requirements: [] }, mode: 'free', ...over });

test('a floor far larger than the things on it is cut to their size plus walking room, nothing moves', () => {
  const before = shop(), result = fit(before);
  assert.equal(result.report.applied, true);
  const ground = result.objects.find(o => o.id === 'gnd');
  assert.ok(ground.size[0] * ground.size[2] < 160 * .72);
  for (const o of before.filter(o => !['gnd', 'pathway'].includes(o.role === 'ground' ? 'gnd' : o.id))) assert.deepEqual(result.objects.find(x => x.id === o.id), o);
  // Every object stays on the floor with room to walk around it.
  const [minX, maxX, minZ, maxZ] = [ground.pos[0] - ground.size[0] / 2, ground.pos[0] + ground.size[0] / 2, ground.pos[2] - ground.size[2] / 2, ground.pos[2] + ground.size[2] / 2];
  for (const o of before.filter(o => o.role !== 'ground' && o.role !== 'path')) {
    assert.ok(o.pos[0] - o.size[0] / 2 - minX >= 1.5 && maxX - o.pos[0] - o.size[0] / 2 >= 1.5 && o.pos[2] - o.size[2] / 2 - minZ >= 1.5 && maxZ - o.pos[2] - o.size[2] / 2 >= 1.5, o.id);
  }
  // The path is cut at the new edge and the stage still walks.
  const path = result.objects.find(o => o.id === 'pathway');
  assert.ok(path.points.every(p => p[2] >= minZ - .001 && p[2] <= maxZ + .001));
  assert.deepEqual(inspectGeneratedNavigation(validateObjects(result.objects)).issues, []);
  assert.equal(result.changes[0].kind, 'siteFit');
});

test('stated sizes, open space, positions, images, terrain and other modes keep the floor', () => {
  const objects = shop();
  for (const request of ['幅10m、奥行16mの自転車修理店', '広い余白のある自転車修理店', '座標 x=3 に作業台を置く', '160平方メートルの修理店']) assert.equal(fit(objects, { request }).report.applied, false, request);
  assert.equal(fit(objects, { hasImage: true }).report.applied, false);
  assert.equal(fit(objects, { mode: 'game' }).report.applied, false);
  assert.equal(fit([...objects, box('hill', '丘', 'landform', [0, 1, 0], [6, 2, 6])]).report.applied, false);
});

test('a floor already close to the size of its contents is not touched, and the margin follows object size', () => {
  const tight = [box('gnd', '地面', 'ground', [0, -.05, 0], [8, .1, 8]), box('a', '作業台', 'prop', [-1.5, .5, -1.5], [2, 1, 1]), box('b', '棚', 'prop', [1.5, .5, 1.5], [1, 1, 1])];
  assert.equal(fit(tight).report.applied, false);
  assert.equal(siteMargin([box('t', '工具箱', 'prop', [0, 0, 0], [.7, .5, .5])]), 1.6);
  assert.ok(siteMargin([box('h', '家', 'building', [0, 0, 0], [7, 4, 6])]) > 3);
});

test('a path that would vanish or leave and return is not cut', () => {
  const objects = shop().map(o => o.id === 'pathway' ? { ...o, points: [[0, -.06, -7.5], [0, -.06, 0], [6, -.06, 0], [0, -.06, 7.5]] } : o);
  const result = fit(objects);
  assert.ok(!result.report.applied || result.objects.find(o => o.id === 'pathway').points.length >= 2);
});

test('a group note naming an object the final stage does not hold loses that id; a group left empty is dropped; objects are untouched', async () => {
  const { pruneMissingCompositionReferences, inspectCompositionReferences } = await import('../src/core/generatedComposition.js');
  const objects = shop();
  const rationale = { composition_groups: [{ label: '階段', purpose: '登る', object_ids: ['st1'] }, { label: '作業', purpose: '修理', object_ids: ['bench', 'st2', 'tools'] }, { label: '全部あり', purpose: '店', object_ids: ['gnd'] }] };
  const result = pruneMissingCompositionReferences(objects, rationale);
  assert.deepEqual(result.rationale.composition_groups.map(g => g.label), ['作業', '全部あり']);
  assert.deepEqual(result.rationale.composition_groups[0].object_ids, ['bench', 'tools']);
  assert.equal(result.changes.length, 2);
  assert.deepEqual(inspectCompositionReferences(objects, result.rationale), []);
  assert.equal(pruneMissingCompositionReferences(objects, { composition_groups: [{ label: 'a', purpose: 'b', object_ids: ['gnd'] }] }).changes.length, 0);
});

test('a path board level with or below the ground is lifted to 4 cm above it; paths already above, and terrain stages, are left alone', async () => {
  const { raiseBuriedPaths } = await import('../src/core/pathSurface.js');
  const ground = box('g1', '地面', 'ground', [0, -.1, 0], [10, .2, 10]);
  const buried = box('p1', '通路', 'path', [0, -.1, 0], [4, .1, 8]);
  const result = raiseBuriedPaths([ground, buried]);
  const path = result.objects.find(o => o.id === 'p1');
  assert.ok(Math.abs(path.pos[1] + path.size[1] / 2 - .04) < 1e-6);
  assert.deepEqual([path.pos[0], path.pos[2], ...path.size], [0, 0, 4, .1, 8]);
  assert.equal(result.changes[0].kind, 'pathRaised');
  const fine = box('p2', '通路', 'path', [0, .05, 0], [4, .1, 8]);
  assert.equal(raiseBuriedPaths([ground, fine]).changes.length, 0);
  assert.equal(raiseBuriedPaths([ground, buried, box('hill', '丘', 'landform', [0, 1, 0], [6, 2, 6])]).changes.length, 0);
});

test('a plain green ramp on a generated hill takes the colour of earth; other ramps and flat stages are left alone', async () => {
  const { earthenSlopes } = await import('../src/core/pathSurface.js');
  const terrain = box('__generated_terrain', '地形', 'landform', [0, 1, 0], [30, 2, 30]);
  const ramp = box('s1', '登り坂', 'slope', [0, 1, 0], [4, 2, 8], { color: '#6b8e23' });
  const result = earthenSlopes([terrain, ramp]);
  assert.equal(result.objects.find(o => o.id === 's1').color, '#bfae88');
  assert.deepEqual(result.objects.find(o => o.id === 's1').size, [4, 2, 8]);
  assert.equal(earthenSlopes([terrain, { ...ramp, color: '#8b4513' }]).changes.length, 0);
  assert.equal(earthenSlopes([box('g', '地面', 'ground', [0, 0, 0], [10, .1, 10]), ramp]).changes.length, 0);
});

test('a tall landmark nobody asked for is dropped from a request for a small place; named ones, ordinary requests and low things stay', async () => {
  const { unrequestedTallLandmarks } = await import('../src/core/pathSurface.js');
  const objects = [box('g', '地面', 'ground', [0, 0, 0], [40, .1, 40]), box('t1', 'テント', 'prop', [0, 1, 0], [3, 2, 3]), box('t2', 'テント', 'prop', [5, 1, 0], [3, 2, 3]), box('lh', '灯台', 'prop', [9, 6, 9], [5, 12.3, 5])];
  const labels = o => o.id === 'lh' ? ['灯台'] : [];
  const dropped = unrequestedTallLandmarks(objects, '海辺の小さなキャンプ場。テントが並ぶ。', labels);
  assert.deepEqual(dropped.objects.map(o => o.id), ['g', 't1', 't2']);
  assert.equal(dropped.changes[0].kind, 'unrequestedLandmarkDropped');
  assert.equal(unrequestedTallLandmarks(objects, '海辺の小さなキャンプ場。灯台が見える。', labels).changes.length, 0);
  assert.equal(unrequestedTallLandmarks(objects, '海辺の広いキャンプ場。', labels).changes.length, 0);
  assert.equal(unrequestedTallLandmarks(objects.map(o => o.id === 'lh' ? { ...o, size: [2, 4, 2] } : o), '海辺の小さなキャンプ場。', labels).changes.length, 0);
});

test('a general kiln is swapped for the specialised one only when the request names the specialty', async () => {
  const { preferSpecializedModels } = await import('../src/core/specializedModels.js');
  const draft = { objects: [{ id: 'k', role: 'prop', type: 'box', variant: 184, name: '窯', pos: [0, 0, 0], size: [2, 2, 2] }] };
  const swapped = preferSpecializedModels(draft, '小さな陶芸工房。奥に窯がある。');
  assert.notEqual(swapped.draft.objects[0].variant, 184);
  assert.deepEqual(swapped.draft.objects[0].pos, [0, 0, 0]);
  assert.equal(swapped.changes[0].kind, 'specializedModelPreferred');
  assert.equal(preferSpecializedModels(draft, 'パン屋の石窯').changes.length, 0);
  assert.equal(preferSpecializedModels({ objects: [{ ...draft.objects[0], surface: 'wood' }] }, '陶芸工房の窯').changes.length, 0);
});
