import test from 'node:test';
import assert from 'node:assert/strict';
import { harmonizeHeights } from '../src/core/heightNetwork.js';
import { expandDesignFeatures, splitRoadsAtBridges } from '../src/core/designFeatures.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { inspectTerrainRoutes } from '../src/core/terrainRouteInspection.js';

const ground = () => ({ id: 'ground', role: 'ground', type: 'box', name: '地面', pos: [0, -0.5, 0], size: [56, 1, 56], rot: [0, 0, 0], variant: 1 });
const draft = (design, objects = []) => ({ objects: [ground(), ...objects], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [], paths: [], ...design } });
const compiles = d => { try { compileTerrainDesign(structuredClone(d)); return true; } catch { return false; } };
const prepared = d => expandDesignFeatures(d).draft;
const terraceRoad = () => draft({
  terraces: [{ x: 0, z: -14, width: 40, depth: 28, direction: 'north', levels: 3, rise: 1.5, height: 1 }],
  paths: [{ width: 4, points: [{ x: 0, z: 24, height: 0 }, { x: 0, z: 8, height: 0 }, { x: 0, z: 4, height: 0 }] }],
});

test('a road written beside a terrace, at heights that do not meet the terrace, is brought to them; its route and width do not change', () => {
  const d = prepared(terraceRoad());
  assert.equal(compiles(d), false, 'as written, the heights do not meet');
  const out = harmonizeHeights(d, { requirements: [] });
  assert.deepEqual(out.conflicts, []);
  assert.ok(out.changes.length > 0);
  assert.equal(compiles(out.draft), true);
  const own = out.draft.terrainDesign.paths.find(p => p.from !== 'terrace');
  assert.deepEqual([own.points[0].x, own.points[0].z, own.width], [0, 24, 4]);
  assert.ok(out.changes.every(c => c.reason), 'every change says why');
  assert.ok(out.changes.filter(c => /Harmonized/.test(c.kind)).every(c => c.before !== undefined && c.after !== undefined), 'every changed height is recorded before and after');
});

test('a terrace moves as a whole: its levels keep their rise', () => {
  const out = harmonizeHeights(prepared(terraceRoad()), { requirements: [] });
  const heights = out.draft.terrainDesign.pads.map(p => p.height);
  assert.ok(Math.abs(heights[1] - heights[0] - 1.5) < 0.02 && Math.abs(heights[2] - heights[1] - 1.5) < 0.02);
});

test('heights the request fixes are never moved; when both cannot be kept, the reason is given', () => {
  const d = prepared(terraceRoad());
  const fixedPads = harmonizeHeights(d, { requirements: [{ kind: 'padElevation', role: 'landform', value: 1 }] });
  assert.deepEqual(fixedPads.draft.terrainDesign.pads.map(p => p.height), d.terrainDesign.pads.map(p => p.height), 'the plazas the request fixes stay as they are');
  assert.ok(fixedPads.changes.every(c => c.kind !== 'padHeightHarmonized'));
  assert.equal(compiles(fixedPads.draft), true, 'the road is brought to them instead');
  const both = harmonizeHeights(d, { requirements: [{ kind: 'padElevation', role: 'landform' }, { kind: 'height', role: 'path' }] });
  assert.match(both.conflicts[0], /どちらも指定/);
});

test('a design that already compiles is left alone', () => {
  const d = prepared(draft({ terraces: [{ x: 0, z: 0, width: 24, depth: 40, direction: 'north', levels: 2, rise: 1.5, height: 0 }] }));
  const out = harmonizeHeights(d, { requirements: [] });
  assert.equal(out.draft, d);
  assert.deepEqual(out.changes, []);
});

test('a road across a terrace is reported with its extent; one that ends on it is cut where it reaches it; one that only passes near is kept', () => {
  const across = expandDesignFeatures(draft({ terraces: [{ x: 0, z: 0, width: 24, depth: 40, direction: 'north', levels: 2, rise: 1.5, height: 0 }], paths: [{ width: 4, points: [{ x: -10, z: -26, height: 0 }, { x: 5, z: 26, height: 0 }, { x: 8, z: 27, height: 0 }] }] }));
  assert.equal(across.unbuilt.length, 1);
  assert.match(across.unbuilt[0].reason, /道1が段丘の範囲.*通り抜け/);
  const tail = expandDesignFeatures(draft({ terraces: [{ x: 0, z: -10, width: 24, depth: 30, direction: 'north', levels: 2, rise: 1.5, height: 0 }], paths: [{ width: 4, points: [{ x: 0, z: 24, height: 0 }, { x: 0, z: 2, height: 0 }] }] }));
  assert.equal(tail.unbuilt.length, 0);
  const cut = tail.changes.find(c => c.kind === 'roadTrimmedAtTerrace');
  assert.ok(cut && cut.after.at(-1).z > 4, 'the road ends before the terrace');
  const near = expandDesignFeatures(draft({ terraces: [{ x: -14, z: 0, width: 20, depth: 40, direction: 'north', levels: 2, rise: 1.5, height: 0 }], paths: [{ width: 4, points: [{ x: 12, z: -20, height: 0 }, { x: 12, z: 20, height: 0 }] }] }));
  assert.equal(near.unbuilt.length, 0);
  assert.ok(!near.changes.some(c => c.kind === 'roadTrimmedAtTerrace'));
});

test('a road that runs through a bridge is split at the two ends; one that ends on the bridge ends before it; an exact road count still holds', async () => {
  const bridge = { id: 'bridge', role: 'bridge', type: 'box', pos: [0, 0, 0], size: [6, 0.4, 10], rot: [0, 0, 0], variant: 1 };
  const through = splitRoadsAtBridges(draft({ paths: [{ width: 4, points: [{ x: 0, z: 20, height: 0 }, { x: 0, z: -20, height: 0 }] }] }, [bridge]), { requirements: [] });
  assert.equal(through.draft.terrainDesign.paths.length, 2);
  assert.ok(through.draft.terrainDesign.paths[0].points.at(-1).z >= 4.7 && through.draft.terrainDesign.paths[1].points[0].z <= -4.7);
  const ends = splitRoadsAtBridges(draft({ paths: [{ width: 4, points: [{ x: 0, z: 20, height: 0 }, { x: 0, z: 2, height: 0 }] }] }, [bridge]), { requirements: [] });
  assert.equal(ends.draft.terrainDesign.paths.length, 1);
  assert.ok(ends.draft.terrainDesign.paths[0].points.at(-1).z >= 4.7);
  // an exact count of roads does not stop the split: the pieces are counted as the one road
  const { inspectRequirements } = await import('../src/core/generationFidelity.js');
  const compilation = { source: through.draft.terrainDesign };
  assert.equal(inspectRequirements([], { requirements: [{ kind: 'count', role: 'path', targetRole: 'path', comparison: 'exact', value: 1, evidence: '道を一本' }] }, compilation)[0].passed, true);
});

test('a bridge joins banks at one height: a road at 0 across a river from a terrace at 1 is brought together, and the whole can be walked', () => {
  const bridge = { id: 'bridge', role: 'bridge', type: 'box', pos: [0, 0.2, 5], size: [6, 0.4, 10], rot: [0, 0, 0], variant: 1, supportId: '__generated_terrain' };
  const d = splitRoadsAtBridges(prepared(draft({
    rivers: [{ width: 6, points: [{ x: -28, z: 5 }, { x: 28, z: 5 }] }],
    terraces: [{ x: 0, z: -14, width: 30, depth: 30, direction: 'north', levels: 2, rise: 1.5, height: 1 }],
    paths: [{ width: 4, points: [{ x: 0, z: 26, height: 0 }, { x: 0, z: 12, height: 0 }] }],
  }, [bridge])), { requirements: [] }).draft;
  const h = harmonizeHeights(d, { requirements: [] });
  assert.deepEqual(h.conflicts, []);
  const raw = compileTerrainDesign(structuredClone(h.draft));
  const out = assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {});
  const objects = validateObjects(out.objects);
  assert.deepEqual(out.issues, []);
  assert.deepEqual(inspectGeneratedNavigation(objects).issues, []);
  assert.deepEqual(inspectTerrainRoutes(objects, raw.terrainCompilation).issues, []);
});

test('a bridge lying along a bending river is turned across it; one already across, or off the water, is left alone', async () => {
  const { orientBridges } = await import('../src/core/designFeatures.js');
  const withRiver = bridge => expandDesignFeatures(draft({ rivers: [{ width: 6, points: [{ x: 0, z: -24 }, { x: 3, z: 0 }, { x: 0, z: 24 }] }] }, [bridge])).draft;
  const along = orientBridges(withRiver({ id: 'b', role: 'bridge', type: 'box', pos: [1.5, 0, -12], size: [4, 0.4, 8], rot: [0, 0, 0], variant: 1 }));
  assert.equal(along.changes.length, 1);
  assert.ok(Math.abs(along.draft.objects.find(o => o.id === 'b').rot[1] - Math.PI / 2) < 1e-3);
  assert.equal(orientBridges(withRiver({ id: 'b', role: 'bridge', type: 'box', pos: [1.5, 0, -12], size: [8, 0.4, 4], rot: [0, 0, 0], variant: 1 })).changes.length, 0);
  assert.equal(orientBridges(withRiver({ id: 'b', role: 'bridge', type: 'box', pos: [20, 0, -12], size: [4, 0.4, 8], rot: [0, 0, 0], variant: 1 })).changes.length, 0);
});

test('the dressing keeps 3 m clear around a bridge, so it cannot close the way on and off it', async () => {
  const { dressGeneratedTerrain } = await import('../src/core/terrainDressing.js');
  const { getBounds } = await import('../src/core/spatialGeometry.js');
  const bridge = { id: 'bridge', role: 'bridge', type: 'box', pos: [0, 0.2, 5], size: [6, 0.4, 10], rot: [0, 0, 0], variant: 1, supportId: '__generated_terrain' };
  const d = splitRoadsAtBridges(prepared(draft({ rivers: [{ width: 6, points: [{ x: -28, z: 5 }, { x: 28, z: 5 }] }], paths: [{ width: 4, points: [{ x: 0, z: 26, height: 0 }, { x: 0, z: 12, height: 0 }] }] }, [bridge])), { requirements: [] }).draft;
  const raw = compileTerrainDesign(structuredClone(d));
  const out = assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {});
  const objects = validateObjects(out.objects);
  const dressed = dressGeneratedTerrain({ objects, brief: { requirements: [] }, compilation: raw.terrainCompilation, mode: 'free', normalize: validateObjects });
  const b = getBounds(objects.find(o => o.role === 'bridge')), added = dressed.objects.filter(o => o.id.startsWith('dress_'));
  assert.ok(added.length > 5, 'something is still planted');
  for (const o of added) assert.ok(o.pos[0] < b.minX - 3 || o.pos[0] > b.maxX + 3 || o.pos[2] < b.minZ - 3 || o.pos[2] > b.maxZ + 3, `${o.id} is not within 3 m of the bridge`);
});

test('terraces joined by stairs get a floor per level and a stair between them, and can be climbed up and down', async () => {
  const { advanceWalker } = await import('../src/core/walkingPhysics.js');
  const { createSpatialWorld, worldXZ, surfaceTop } = await import('../src/core/spatialGeometry.js');
  const d = draft({ terraces: [{ x: 0, z: 0, width: 16, depth: 40, direction: 'north', levels: 3, rise: 1.5, height: 0.5, link: 'stairs' }] });
  const expanded = expandDesignFeatures(d);
  assert.equal(expanded.unbuilt.length, 0);
  assert.equal(expanded.draft.objects.filter(o => o.role === 'platform').length, 3);
  assert.equal(expanded.draft.objects.filter(o => o.role === 'climb').length, 2);
  assert.equal(expanded.draft.terrainDesign.paths.length, 0, 'the stairs, not a road, join the levels');
  const raw = compileTerrainDesign(structuredClone(d)), out = assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {}), objects = validateObjects(out.objects);
  assert.deepEqual(out.issues, []);
  assert.deepEqual(inspectGeneratedNavigation(objects).issues, []);
  const world = createSpatialWorld(objects), stair = objects.find(o => o.role === 'climb'), floors = objects.filter(o => o.role === 'platform');
  const at = s => worldXZ(stair, 0, s * stair.size[2] / 2), walk = (a, b, state) => { const [x0, z0] = at(a), [x1, z1] = at(b); for (let i = 0; i < 600; i++) state = advanceWalker(world, state, (x1 - x0) / 600, (z1 - z0) / 600, 0.016); return state; };
  const [sx, sz] = at(-1.6), lower = floors.find(f => Math.abs(surfaceTop(f, sx, sz) - (stair.pos[1] - stair.size[1] / 2)) < 0.15);
  assert.ok(lower, 'the stair foot is on a floor');
  let state = { x: sx, z: sz, y: surfaceTop(lower, sx, sz), vy: 0 };
  state = walk(-1.6, 1.8, state);
  assert.ok(Math.abs(state.y - (stair.pos[1] + stair.size[1] / 2)) < 0.3, 'reached the upper floor');
  state = walk(1.8, -1.6, state);
  assert.ok(Math.abs(state.y - surfaceTop(lower, sx, sz)) < 0.3, 'came back down');
});

test('the road count the user means is the roads the model drew: a road split by a bridge is one road, a terrace\'s own road is not counted', async () => {
  const { inspectRequirements } = await import('../src/core/generationFidelity.js');
  const bridge = { id: 'bridge', role: 'bridge', type: 'box', pos: [0, 0, 0], size: [6, 0.4, 10], rot: [0, 0, 0], variant: 1 };
  const d = splitRoadsAtBridges(prepared(draft({ terraces: [{ x: 18, z: 0, width: 12, depth: 40, direction: 'north', levels: 2, rise: 1.5, height: 0 }], paths: [{ width: 4, points: [{ x: 0, z: 22, height: 0 }, { x: 0, z: -22, height: 0 }] }] }, [bridge])), { requirements: [] }).draft;
  assert.equal(d.terrainDesign.paths.length, 3, 'two pieces and the terrace road');
  const compilation = { source: d.terrainDesign };
  const checked = inspectRequirements([], { requirements: [{ kind: 'count', role: 'path', targetRole: 'path', comparison: 'exact', value: 1, evidence: '道を一本' }] }, compilation);
  assert.equal(checked[0].actual, 1);
  assert.equal(checked[0].passed, true);
});

test('a road through a river with no bridge gets one laid along it, and the road is then split at its ends; where a bridge already covers the crossing, none is added; none where the request wants none', async () => {
  const { bridgeRoadsOverRivers } = await import('../src/core/designFeatures.js');
  const base = extra => prepared(draft({ rivers: [{ width: 6, points: [{ x: 0, z: -26 }, { x: 0, z: 26 }] }], paths: [{ width: 4, points: [{ x: -26, z: 6, height: 0 }, { x: 26, z: 6, height: 0 }] }] }, extra));
  const added = bridgeRoadsOverRivers(base([]), { requirements: [] });
  const bridge = added.draft.objects.find(o => o.role === 'bridge');
  assert.ok(bridge && Math.abs(bridge.pos[0]) < 1 && Math.abs(bridge.pos[2] - 6) < 1);
  assert.ok(bridge.size[2] >= 8, 'it reaches past the water on both banks');
  const split = splitRoadsAtBridges(added.draft, { requirements: [] });
  assert.equal(split.draft.terrainDesign.paths.length, 2);
  const existing = bridgeRoadsOverRivers(base([{ id: 'b', role: 'bridge', type: 'box', pos: [0, 0, 6], size: [4, 0.4, 10], rot: [0, 0, 0], variant: 1 }]), { requirements: [] });
  assert.deepEqual(existing.changes, []);
  assert.deepEqual(bridgeRoadsOverRivers(base([]), { requirements: [{ kind: 'count', role: 'bridge', targetRole: 'bridge', comparison: 'exact', value: 0 }] }).changes, []);
});

test('a rock wall the model sized keeps its size (the cliff mesh scales), and one standing on a road is moved off it', async () => {
  const { keepCliffSizes, clearRoadsOfDecoration } = await import('../src/core/terrainDraftRepair.js');
  const d = draft({ paths: [{ width: 4, points: [{ x: -20, z: 0, height: 0 }, { x: 20, z: 0, height: 0 }] }] }, [{ id: 'wall', role: 'cliff', type: 'box', pos: [0, 3, 0], size: [8, 6, 5], rot: [0, 0, 0], variant: 1 }]);
  const sized = keepCliffSizes(d);
  assert.deepEqual(sized.draft.objects.find(o => o.id === 'wall').size, [8, 6, 5]);
  assert.ok(sized.draft.objects.find(o => o.id === 'wall').modelDimensions);
  assert.equal(validateObjects(sized.draft.objects).find(o => o.id === 'wall').size[0], 8, 'the size survives the normalizing');
  const moved = clearRoadsOfDecoration(sized.draft).draft.objects.find(o => o.id === 'wall');
  assert.ok(Math.abs(moved.pos[2]) >= 2 + 2.5, 'clear of the road (its half width and the wall0027s half depth)');
});
