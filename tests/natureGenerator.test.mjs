import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN, validateNaturePlan } from '../src/core/natureGenerator.js';
import { generatePlannedNature } from '../src/core/naturePlanning.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { createSpatialWorld, boxesOverlap, getCollisionParts, surfaceTop, footprintContains, worldXZ, getBounds } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('nature plans produce deterministic, importable, editable terrain and mode roles', () => {
  for (const mode of ['free', 'platforming']) {
    const a = buildNature(DEFAULT_NATURE_PLAN, mode);
    assert.deepEqual(a, buildNature(DEFAULT_NATURE_PLAN, mode));
    assert.deepEqual(validateProjectImport({ objects: a.objects, metadata: { game_mode: mode, design_rationale: a.design_rationale } }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, a.objects);
    assert.equal(new Set(a.objects.map(o => o.id)).size, a.objects.length);
    for (const o of a.objects) assert.ok(ASSETS.MODE_CONFIG[mode].roles.includes(o.role));
    for (const [role, count] of Object.entries(ASSETS.MODE_CONFIG[mode].minCounts)) assert.ok(a.objects.filter(o => o.role === role).length >= count);
    assert.equal(a.patches.length, 6);
    assert.equal(new Set(a.patches.map(p => p.y)).size, 3);
  }
});

test('terrain height, channel and density extremes preserve access to all checkpoints and goal', () => {
  for (const mode of ['free', 'platforming']) for (const variation of [
    { width: 48, depth: 48, rise: 3, channelWidth: 10, density: 'dense' },
    { width: 80, depth: 80, rise: 1, channelWidth: 4, density: 'sparse', waterEnabled: false },
  ]) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, ...variation }, mode);
    const report = analyzeWalkability(stage.objects);
    assert.equal(report.status, 'checked', JSON.stringify(report));
    assert.equal(report.reachable.length, 3);
    assert.equal(stage.objects.some(o => o.role === 'water'), variation.waterEnabled !== false);
  }
});

test('two bridges and either bank stair route independently connect start and goal', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN);
  for (const blockedSide of [0, 1]) {
    const alternative = stage.objects.filter(o => !(o.id.startsWith(`bank_${blockedSide}_`) && o.role === 'climb') && o.role !== 'checkpoint');
    assert.equal(analyzeWalkability(alternative).status, 'checked');
  }
  const noCrossing = stage.objects.filter(o => o.role !== 'bridge');
  assert.equal(analyzeWalkability(noCrossing).status, 'warning');
});

test('the walking controller climbs the west bank and crosses the high bridge to the goal', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN);
  const world = createSpatialWorld(stage.objects);
  const low = stage.patches[0], high = stage.patches[2], finish = stage.patches.at(-1);
  let state = { x: low.x, y: low.y, z: low.z, vy: 0 };
  const travel = (dx, dz, distance) => { for (let i = 0; i < Math.round(distance / 0.05); i++) state = advanceWalker(world, state, dx * 0.05, dz * 0.05, 0.01); };
  travel(0, -1, low.z - high.z);
  assert.ok(Math.abs(state.y - high.y) < 0.01, JSON.stringify(state));
  travel(1, 0, finish.x - high.x);
  assert.ok(Math.abs(state.x - finish.x) < 0.06, JSON.stringify(state));
  assert.ok(Math.abs(state.y - high.y) < 0.01);
  assert.equal(world.dangerous(state.x, state.z, state.y), false);
});

test('water volume is hazardous below the surface but the bridge deck stays safe', () => {
  const world = createSpatialWorld(buildNature(DEFAULT_NATURE_PLAN).objects);
  assert.equal(world.dangerous(0, 0, 0), true);
  assert.equal(world.dangerous(0, 0, -2), true);
  assert.equal(world.dangerous(0, 0, 0.4), false);
  assert.equal(world.dangerous(0, 0, -3), false);
});

test('stair treads are solid down to the supported base, with unchanged ascending tops', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN);
  for (const stair of stage.objects.filter(o => o.role === 'climb')) {
    const parts = getCollisionParts(stair);
    const bottom = stair.pos[1] - stair.size[1] / 2;
    for (const part of parts) assert.ok(Math.abs(part.pos[1] - part.size[1] / 2 - bottom) < 1e-6);
    const top = parts.at(-1).pos[1] + parts.at(-1).size[1] / 2;
    assert.ok(Math.abs(top - stair.pos[1] - stair.size[1] / 2) < 1e-6);
    const support = stage.objects.find(o => o.id === stair.id.replace('_stairs', '_stair_base'));
    assert.ok(Math.abs(support.pos[1] + support.size[1] / 2 - bottom) < 1e-6);
  }
});

test('decoration stays inside terraces, avoids the centre route and does not overlap', () => {
  const stage = buildNature({ ...DEFAULT_NATURE_PLAN, width: 48, depth: 48, rise: 3, channelWidth: 10, density: 'dense' });
  const props = stage.objects.filter(o => ['tree', 'rock'].includes(o.role));
  for (const o of props) {
    const patch = stage.patches.find(p => o.id.startsWith(p.id));
    const bounds = getBounds(o);
    assert.ok(bounds.maxX <= patch.x - 1.5 || bounds.minX >= patch.x + 1.5);
    assert.ok(bounds.minX >= patch.x - patch.width / 2 - 1e-6 && bounds.maxX <= patch.x + patch.width / 2 + 1e-6);
    assert.ok(bounds.minZ >= patch.z - patch.depth / 2 - 1e-6 && bounds.maxZ <= patch.z + patch.depth / 2 + 1e-6);
    const land = stage.objects.find(land => land.id === patch.id);
    assert.ok(Math.abs(o.pos[1] - o.size[1] / 2 - surfaceTop(land, o.pos[0], o.pos[2])) < 1e-6);
    for (const dx of [-o.size[0] / 2, o.size[0] / 2]) for (const dz of [-o.size[2] / 2, o.size[2] / 2]) {
      const [x, z] = worldXZ(o, dx, dz);
      assert.ok(footprintContains(land, x, z));
    }
  }
  for (let i = 0; i < props.length; i++) for (let j = i + 1; j < props.length; j++) assert.equal(boxesOverlap(props[i], props[j]), false);
});

test('invalid nature plans and malformed cliff colours are rejected', () => {
  for (const change of [{ rise: 0 }, { width: Infinity }, { depth: 100 }, { channelWidth: 1 }, { riverBend: -1 }, { riverBend: Infinity }, { riverBend: 4 }, { waterEnabled: 'yes' }, { rockColor: 'gray' }, { intent: '' }]) assert.throws(() => validateNaturePlan({ ...DEFAULT_NATURE_PLAN, ...change }));
  assert.throws(() => buildNature(DEFAULT_NATURE_PLAN, 'combat'));
  const object = buildNature(DEFAULT_NATURE_PLAN).objects.find(o => o.role === 'landform');
  assert.throws(() => validateProjectImport({ objects: [{ ...object, color2: 'invalid' }] }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /color2/);
});

test('nature plan failures are repaired through the same bounded planner lifecycle', async () => {
  let calls = 0;
  const stage = await generatePlannedNature({ mode: 'free', prompt: '自然地形', signal: new AbortController().signal,
    requestPlan: async () => ({ ...DEFAULT_NATURE_PLAN, rise: ++calls === 1 ? 9 : 2 }), validateStage: objects => analyzeWalkability(objects).issues,
  });
  assert.equal(calls, 2); assert.ok(stage.objects.some(o => o.role === 'landform'));
});
