import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { dressGeneratedTerrain } from '../src/core/terrainDressing.js';
import { checkCollisions, validateObjects } from '../src/core/rules.js';
import { surfaceTop } from '../src/core/spatialGeometry.js';
import recorded from './fixtures/terrainDirectionAiRepair.json' with { type: 'json' };

const compiled = () => compileTerrainDesign(structuredClone(recorded));
const dress = (overrides = {}) => {
  const draft = compiled();
  const objects = validateObjects(draft.objects);
  return { objects, ...dressGeneratedTerrain({ objects, brief: { requirements: [] }, compilation: draft.terrainCompilation, mode: 'free', normalize: validateObjects, ...overrides }) };
};

test('AI terrain gets groves, undergrowth and rocks without new overlaps', () => {
  const { objects, dressing } = dress();
  const added = dressing.trees + dressing.plants + dressing.rocks;
  assert.ok(dressing.trees > 0 && dressing.plants > 0 && dressing.rocks > 0);
  assert.equal(objects.length, validateObjects(compiled().objects).length + added);
  assert.equal(checkCollisions(dress().objects), checkCollisions(validateObjects(compiled().objects)));
});

test('dressing is deterministic and every prop stands on the terrain surface', () => {
  const a = dress(), b = dress();
  assert.deepEqual(a.objects.map(o => [o.id, o.pos]), b.objects.map(o => [o.id, o.pos]));
  const terrain = a.objects.find(o => o.id === '__generated_terrain');
  for (const o of a.objects.filter(o => o.id.startsWith('dress_'))) {
    const top = surfaceTop(terrain, o.pos[0], o.pos[2]);
    assert.ok(Math.abs(o.pos[1] - o.size[1] / 2 - top) <= 0.06, `${o.id} is not grounded`);
  }
});

test('requested counts, other modes and missing terrain are left untouched', () => {
  const draft = compiled(), objects = validateObjects(draft.objects);
  const counted = dressGeneratedTerrain({ objects, brief: { requirements: [{ kind: 'count', role: 'tree', targetRole: 'tree', comparison: 'exact', value: '2' }] }, compilation: draft.terrainCompilation, mode: 'free', normalize: validateObjects });
  assert.equal(counted.dressing.trees, 0);
  assert.equal(counted.objects.filter(o => o.role === 'tree').length, objects.filter(o => o.role === 'tree').length);
  assert.equal(dress({ mode: 'combat' }).dressing, null);
  assert.equal(dressGeneratedTerrain({ objects: objects.filter(o => o.id !== '__generated_terrain'), brief: {}, compilation: draft.terrainCompilation, mode: 'free' }).dressing, null);
});

test('only neon grass greens are toned down; explicit colours are kept', () => {
  const neon = structuredClone(recorded);
  neon.terrainDesign.material = 'grass'; neon.terrainDesign.surfaceColor = '#7CFC00';
  const result = compileTerrainDesign(neon);
  const terrain = result.objects.find(o => o.id === '__generated_terrain');
  assert.notEqual(terrain.color.toLowerCase(), '#7cfc00');
  assert.equal(result.terrainCompilation.colorAdjustment.from, '#7CFC00');
  const calm = structuredClone(recorded); calm.terrainDesign.material = 'grass'; calm.terrainDesign.surfaceColor = '#5d8a4a';
  assert.equal(compileTerrainDesign(calm).objects.find(o => o.id === '__generated_terrain').color, '#5d8a4a');
});

test('small overshoots past the ground edge are pulled back; large ones are left for validation', async () => {
  const { fitTerrainDesignToGround } = await import('../src/core/terrainDraftRepair.js');
  const ground = { id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [64, 0.1, 64], rot: [0, 0, 0] };
  const draft = overrides => ({ objects: [ground], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [],
    pads: [{ x: 0, z: -30, width: 20, depth: 10, height: 4 }], paths: [{ width: 6, points: [{ x: 0, z: 30, height: 0 }, { x: 0, z: -30, height: 4 }] }], ...overrides } });
  const fitted = fitTerrainDesignToGround(draft());
  assert.deepEqual(fitted.draft.terrainDesign.pads[0], { x: 0, z: -27, width: 20, depth: 10, height: 4 });
  assert.deepEqual(fitted.draft.terrainDesign.paths[0].points.map(p => p.z), [29, -29]);
  assert.equal(fitted.changes.length, 3);
  assert.doesNotThrow(() => compileTerrainDesign(fitted.draft));
  const far = fitTerrainDesignToGround(draft({ pads: [{ x: 0, z: -40, width: 20, depth: 10, height: 4 }] }));
  assert.equal(far.draft.terrainDesign.pads[0].z, -40);
  assert.throws(() => compileTerrainDesign(far.draft));
  assert.equal(fitTerrainDesignToGround({ objects: [ground], terrainDesign: { enabled: false } }).changes.length, 0);
});

test('nothing is grown in the view ahead of where a road starts', () => {
  const draft = compiled(), { objects } = dress();
  for (const path of draft.terrainCompilation.source.paths.filter(p => p.points.length > 1)) {
    const a = path.points[0], b = path.points[1], length = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
    for (const o of objects.filter(o => o.id.startsWith('dress_'))) {
      const along = (o.pos[0] - a.x) * dx + (o.pos[2] - a.z) * dz, side = Math.abs((o.pos[0] - a.x) * -dz + (o.pos[2] - a.z) * dx);
      assert.ok(!(along > -1.5 && along < 9 && side < 2.5), `${o.id} stands in the opening of a road`);
    }
  }
});

test('a request that names a gate gets a pair of gate posts beside the road start, off the road, standing on the terrain', async () => {
  const { addRoadGate } = await import('../src/core/roadGate.js');
  const draft = compiled(), objects = validateObjects(draft.objects), paths = draft.terrainCompilation.source.paths;
  const result = addRoadGate(objects, { paths, request: '麓の門から坂道を登る。' });
  assert.equal(result.changes[0].kind, 'roadGatePosts');
  const posts = result.objects.filter(o => o.id.startsWith('gate_post'));
  assert.equal(posts.length, 2);
  const road = paths.slice().sort((a, b) => (a.points[0].height ?? 0) - (b.points[0].height ?? 0))[0], start = road.points[0];
  for (const p of posts) assert.ok(Math.hypot(p.pos[0] - start.x, p.pos[2] - start.z) >= (road.width ?? 3) / 2 + .5, 'a post stands on the road');
  const terrain = objects.find(o => o.id === '__generated_terrain');
  for (const p of posts) assert.ok(Math.abs(p.pos[1] - p.size[1] / 2 - surfaceTop(terrain, p.pos[0], p.pos[2])) < .01);
  assert.equal(addRoadGate(objects, { paths, request: '丘に登る' }).changes.length, 0);
  assert.equal(addRoadGate(result.objects, { paths, request: '門から登る' }).changes.length, 0);
});

test('a ramp object beside a climbing road is dropped in a terrain design, unless the request counts or names a ramp', async () => {
  const { dropSlopesDuplicatingRoads } = await import('../src/core/terrainDraftRepair.js');
  const draft = { terrainDesign: { enabled: true, paths: [{ width: 4, points: [{ x: 0, z: 20, height: 0 }, { x: 0, z: -10, height: 4 }] }] },
    objects: [{ id: 's1', role: 'slope', pos: [5, 1.5, 10], size: [4, 3, 10] }, { id: 's2', role: 'slope', pos: [30, 1.5, 10], size: [4, 3, 10] }, { id: 'h', role: 'building', pos: [0, 0, 0], size: [4, 4, 4] }] };
  const result = dropSlopesDuplicatingRoads(draft, { requirements: [] }, '山の斜面の小屋へ登る');
  assert.deepEqual(result.draft.objects.map(o => o.id), ['s2', 'h']);
  assert.equal(result.changes[0].kind, 'slopeDuplicatingRoadDropped');
  assert.equal(dropSlopesDuplicatingRoads(draft, { requirements: [] }, 'スロープで登る').changes.length, 0);
  assert.equal(dropSlopesDuplicatingRoads(draft, { requirements: [{ kind: 'count', role: 'slope', value: '1' }] }, '').changes.length, 0);
  assert.equal(dropSlopesDuplicatingRoads({ ...draft, terrainDesign: { enabled: false, paths: [] } }, {}, '').changes.length, 0);
});

test('where the stage has fence panels, the gate posts get fence wings continuing the line away from the road', async () => {
  const { addRoadGate } = await import('../src/core/roadGate.js');
  const draft = compiled(), base = validateObjects(draft.objects), paths = draft.terrainCompilation.source.paths;
  const fence = validateObjects([...draft.objects, { id: 'fence0', name: '牧草地の柵', role: 'barrier', type: 'box', variant: 7, material: 0, pos: [0, 5, 40], size: [3.5, 1.4, 3.5], rot: [0, 0, 0] }]).find(o => o.id === 'fence0');
  const withFence = [...base, { ...fence, pos: [base.find(o => o.id === '__generated_terrain').pos[0] + 28, fence.pos[1], 28] }];
  const result = addRoadGate(withFence, { paths, request: '麓の門から登る' });
  const wings = result.objects.filter(o => o.id.startsWith('gate_fence'));
  assert.ok(wings.length >= 2 && wings.length % 2 === 0, 'fence wings on both sides');
  assert.ok(wings.every(w => w.variant === 7 && Math.abs(w.pos[1] - w.size[1] / 2 - surfaceTop(base.find(o => o.id === '__generated_terrain'), w.pos[0], w.pos[2])) < .01));
  assert.equal(addRoadGate(base, { paths, request: '麓の門から登る' }).objects.filter(o => o.id.startsWith('gate_fence')).length, 0);
});
