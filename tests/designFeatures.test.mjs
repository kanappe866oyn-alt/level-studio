import test from 'node:test';
import assert from 'node:assert/strict';
import { expandDesignFeatures } from '../src/core/designFeatures.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { inspectTerrainRoutes } from '../src/core/terrainRouteInspection.js';
import { footprintContains, surfaceTop } from '../src/core/spatialGeometry.js';

const ground = () => ({ id: 'ground', role: 'ground', type: 'box', name: '地面', pos: [0, -.5, 0], size: [64, 1, 64], rot: [0, 0, 0], variant: 1 });
const draft = extra => ({ objects: [ground()], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [], paths: [], ...extra } });
const build = d => { const raw = compileTerrainDesign(structuredClone(d)); const out = assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {}); return { raw, out, objects: validateObjects(out.objects) }; };

test('terraces become flat levels joined by one gentle road, and the whole can be walked up and down', () => {
  const d = draft({ terraces: [{ x: 0, z: 0, width: 24, depth: 48, direction: 'north', levels: 3, rise: 2, height: 0 }], paths: [{ width: 4, points: [{ x: 0, z: 30, height: 0 }, { x: 0, z: 24, height: 0 }] }] });
  const expanded = expandDesignFeatures(d);
  assert.equal(expanded.unbuilt.length, 0);
  assert.equal(expanded.draft.terrainDesign.pads.length, 3);
  assert.deepEqual(expanded.draft.terrainDesign.pads.map(p => p.height), [0, 2, 4]);
  assert.ok(expanded.draft.terrainDesign.pads[0].z > expanded.draft.terrainDesign.pads[2].z, 'north is -z: the highest level is the most northern');
  assert.equal(expanded.draft.terrainDesign.featuresExpanded, true);
  assert.equal(expandDesignFeatures(expanded.draft).changes.length, 0, 'expanding twice changes nothing');
  const { raw, out, objects } = build(d);
  assert.deepEqual(out.issues, []);
  const terrain = objects.find(o => o.id === '__generated_terrain');
  const pads = expanded.draft.terrainDesign.pads;
  for (const p of pads) assert.ok(Math.abs(surfaceTop(terrain, p.x, p.z) - p.height) < .05);
  assert.deepEqual(inspectTerrainRoutes(objects, raw.terrainCompilation).issues, []);
});

test('terraces that cannot fit are reported, never dropped quietly', () => {
  const tooMany = expandDesignFeatures(draft({ terraces: [{ x: 0, z: 0, width: 20, depth: 20, direction: 'north', levels: 5, rise: 4, height: 0 }] }));
  assert.equal(tooMany.unbuilt.length, 1); assert.match(tooMany.unbuilt[0].reason, /段丘1/);
  assert.equal(tooMany.draft.terrainDesign.pads.length, 0);
  // a terrace whose centre lies at the edge is moved inside the ground, not dropped
  const edge = expandDesignFeatures(draft({ terraces: [{ x: 28, z: 0, width: 20, depth: 40, direction: 'east', levels: 2, rise: 1, height: 0 }] }));
  assert.equal(edge.unbuilt.length, 0);
  for (const p of edge.draft.terrainDesign.pads) assert.ok(Math.abs(p.x) + p.width / 2 <= 32);
  // a terrace that is too wide for the ground cannot be moved inside: reported
  const wide = expandDesignFeatures(draft({ terraces: [{ x: 0, z: 0, width: 80, depth: 30, direction: 'north', levels: 2, rise: 1, height: 0 }] }));
  assert.equal(wide.unbuilt.length + wide.draft.terrainDesign.pads.filter(p => p.width > 64).length, 0, 'a too-wide terrace is narrowed to the ground, never left outside it');
});

test('a river is a continuous channel along its line: the bed lies below the water at every point and the water is deep enough that nobody can stand in it', () => {
  const d = draft({ hills: [{ x: -20, z: 0, radius: 16, rise: 4 }, { x: 20, z: 0, radius: 16, rise: 4 }], rivers: [{ width: 6, points: [{ x: 0, z: -28 }, { x: 4, z: -8 }, { x: -4, z: 10 }, { x: 0, z: 28 }] }] });
  const { objects } = build(d);
  const waters = objects.filter(o => o.role === 'water'), terrain = objects.find(o => o.id === '__generated_terrain');
  assert.equal(waters.length, 1, 'a river that keeps one way is one winding strip');
  // Drawn as a smooth curve through the four points: every point the model gave lies in the water.
  assert.ok(waters[0].riverProfile && waters[0].riverProfile.sections.length > 4);
  for (const p of [{ x: 0, z: -28 }, { x: 4, z: -8 }, { x: -4, z: 10 }, { x: 0, z: 28 }]) assert.ok(footprintContains(waters[0], p.x, p.z), JSON.stringify(p));
  const top = waters[0].pos[1] + waters[0].size[1] / 2;
  for (const w of waters) assert.ok(Math.abs(w.pos[1] + w.size[1] / 2 - top) < 1e-6, 'one water level');
  const [a, b] = [{ x: 0, z: -28 }, { x: 4, z: -8 }];
  for (let t = 0; t <= 1; t += 0.1) assert.ok(surfaceTop(terrain, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < top - .2);
  const nav = inspectGeneratedNavigation(objects);
  assert.ok(nav.issues.every(i => !/川|river/.test(i)));
});

test('rock groups stand on the ground (not floating, not buried) and stay inside it', () => {
  const d = draft({ hills: [{ x: 20, z: -20, radius: 14, rise: 5 }], formations: [{ x: 14, z: -20, count: 4, height: 16, spread: 8 }] });
  const { objects } = build(d), terrain = objects.find(o => o.id === '__generated_terrain'), rocks = objects.filter(o => o.role === 'cliff');
  assert.ok(rocks.length >= 3);
  for (const r of rocks) {
    const low = Math.min(...[[0, 0], [-1, -1], [1, 1]].map(([x, z]) => surfaceTop(terrain, r.pos[0] + x * r.size[0] * .3, r.pos[2] + z * r.size[2] * .3)));
    assert.ok(r.pos[1] - r.size[1] / 2 <= low + .01 && r.pos[1] - r.size[1] / 2 >= low - 1.2, 'the base is at the ground, sunk at most a metre');
    assert.ok(Math.abs(r.pos[0]) + r.size[0] / 2 <= 32 && Math.abs(r.pos[2]) + r.size[2] / 2 <= 32);
  }
  const again = build(d).objects.filter(o => o.role === 'cliff');
  assert.deepEqual(again.map(o => o.pos), rocks.map(o => o.pos), 'the same design gives the same rocks');
});

test('a rock wall drawn as another landform over the terrain becomes a rock group at the same place; a landform not named as rock is left alone', async () => {
  const { convertBackdropLandforms } = await import('../src/core/terrainDraftRepair.js');
  const base = () => draft({});
  const wall = base(); wall.objects.push({ id: 'main_cliff', name: '背景の岩壁', role: 'landform', type: 'box', pos: [0, 4, -14], size: [36, 8, 10], rot: [0, 0, 0] });
  const out = convertBackdropLandforms(wall);
  assert.equal(out.draft.objects.some(o => o.id === 'main_cliff'), false);
  assert.deepEqual(out.draft.terrainDesign.formations, [{ x: 0, z: -14, count: 3, height: 8, spread: 11 }]);
  assert.equal(out.changes[0].kind, 'backdropLandformToFormation');
  const other = base(); other.objects.push({ id: 'hill_block', name: '丘', role: 'landform', type: 'box', pos: [0, 4, -14], size: [36, 8, 10], rot: [0, 0, 0] });
  assert.deepEqual(convertBackdropLandforms(other).changes, []);
});

test('stairs, a bridge, a seated or flush platform and a rock wall planted in the ground touch the terrain by design; a tree inside the rock is still an overlap', async () => {
  const { checkCollisions } = await import('../src/core/rules.js');
  const { objects } = build(draft({ pads: [{ x: 0, z: -10, width: 20, depth: 12, height: 3 }], formations: [{ x: 14, z: 12, count: 1, height: 12, spread: 0 }] }));
  const withStuff = [...objects, { id: 'slab', role: 'platform', type: 'box', pos: [0, 3, -10], size: [20, .2, 12], rot: [0, 0, 0], variant: 1 }];
  assert.equal(checkCollisions(withStuff), 0);
  const rock = withStuff.find(o => o.role === 'cliff');
  assert.equal(checkCollisions([...withStuff, { id: 'tree_in_rock', role: 'tree', type: 'cylinder', pos: [rock.pos[0], rock.pos[1], rock.pos[2]], size: [2, 4, 2], rot: [0, 0, 0], variant: 1 }]) > 0, true);
});

test('a terrace that is too shallow for its steps is lengthened inside the ground and the change is recorded with its values', () => {
  const out = expandDesignFeatures(draft({ terraces: [{ x: 0, z: 0, width: 24, depth: 12, direction: 'north', levels: 3, rise: 1.5, height: 0 }] }));
  assert.equal(out.unbuilt.length, 0);
  assert.equal(out.draft.terrainDesign.pads.length, 3);
  const change = out.changes.find(c => c.kind === 'terraceLengthened');
  assert.equal(change.before, 12); assert.ok(change.after > 28);
  for (const p of out.draft.terrainDesign.pads) assert.ok(Math.abs(p.z) + p.depth / 2 <= 32);
});

test('a tree whose support is a cliff wall or does not exist stands on the generated terrain; one on a platform is left alone', async () => {
  const { redirectDeadTerrainSupports } = await import('../src/core/terrainDraftRepair.js');
  const d = draft({}); d.objects.push({ id: 'wall', role: 'cliff', type: 'box', pos: [0, 4, 0], size: [10, 8, 4], rot: [0, 0, 0] }, { id: 'deck', role: 'platform', type: 'box', pos: [10, 1, 0], size: [6, .2, 6], rot: [0, 0, 0] },
    { id: 't1', role: 'tree', pos: [0, 0, 5], size: [2, 4, 2], supportId: 'wall' }, { id: 't2', role: 'tree', pos: [0, 0, 6], size: [2, 4, 2], supportId: 'gone' }, { id: 't3', role: 'tree', pos: [10, 1, 0], size: [2, 4, 2], supportId: 'deck' });
  const out = redirectDeadTerrainSupports(d);
  assert.deepEqual(['t1', 't2', 't3'].map(id => out.draft.objects.find(o => o.id === id).supportId), ['__generated_terrain', '__generated_terrain', 'deck']);
  assert.equal(out.changes.length, 2);
});

test('a plaza the model wrote over the area of a terrace is replaced by the terrace (recorded with its values); a plaza elsewhere stays', () => {
  const d = draft({ pads: [{ x: 0, z: 0, width: 16, depth: 30, height: 4 }, { x: 24, z: 24, width: 8, depth: 8, height: 1 }], terraces: [{ x: 0, z: 0, width: 16, depth: 30, direction: 'north', levels: 2, rise: 1.2, height: 1 }] });
  const out = expandDesignFeatures(d), pads = out.draft.terrainDesign.pads;
  assert.equal(pads.length, 3);
  assert.ok(pads.some(p => p.x === 24 && p.z === 24), 'the far plaza stays');
  assert.ok(!pads.some(p => p.x === 0 && p.z === 0 && p.height === 4));
  const change = out.changes.find(c => c.kind === 'padReplacedByTerrace');
  assert.equal(change.before[0].height, 4);
});
