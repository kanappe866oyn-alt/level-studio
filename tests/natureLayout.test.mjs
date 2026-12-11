import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NATURE_LAYOUTS } from '../src/core/natureLayout.js';
import { buildNature, DEFAULT_NATURE_PLAN, validateNaturePlan, NATURE_PLAN_SCHEMA } from '../src/core/natureGenerator.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { naturePlanningPrompt } from '../src/core/naturePlanning.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('four layouts redistribute terrace area within the same stage and relocate stair and bridge connections deterministically', () => {
  const layouts = NATURE_LAYOUTS.map(terraceLayout => buildNature({ ...DEFAULT_NATURE_PLAN, terraceLayout }));
  for (const stage of layouts) {
    assert.deepEqual(buildNature(stage.plan), stage);
    const [low, middle, high] = stage.patches;
    assert.ok(Math.abs(low.z + low.depth / 2 - (stage.plan.depth / 2 - 2)) < 1e-6);
    assert.ok(Math.abs(high.z - high.depth / 2 - (-stage.plan.depth / 2 + 2)) < 1e-6);
    for (const patch of [low, middle]) {
      const upper = stage.patches[patch.level + 1], stair = stage.objects.find(o => o.id === `${patch.id}_stairs`);
      assert.ok(patch.depth >= 12 && upper.depth >= 12);
      assert.ok(Math.abs(stair.pos[2] + stair.size[2] / 2 - (patch.z - patch.depth / 2)) < 1e-6);
      assert.ok(Math.abs(stair.pos[2] - stair.size[2] / 2 - (upper.z + upper.depth / 2)) < 1e-6);
    }
    for (const level of [0, 2]) assert.equal(stage.objects.find(o => o.id === `nature_bridge_${level}`).pos[2], stage.patches[level].z);
    assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify({ objects: stage.objects })), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, stage.objects);
  }
  assert.ok(layouts[1].patches[0].depth > layouts[1].patches[2].depth);
  assert.ok(layouts[2].patches[1].depth > layouts[2].patches[0].depth);
  assert.ok(layouts[3].patches[2].depth > layouts[3].patches[0].depth);
  assert.equal(new Set(layouts.map(s => s.objects.find(o => o.id === 'bank_0_0_stairs').pos[2])).size, 4);
});

test('every layout preserves the start, both checkpoints and elevated goal; both bank stairways remain walkable', () => {
  for (const terraceLayout of NATURE_LAYOUTS) for (const mode of ['free', 'platforming']) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, terraceLayout }, mode), world = createSpatialWorld(stage.objects);
    const report = analyzeWalkability(stage.objects);
    assert.equal(report.status, 'checked', JSON.stringify({ terraceLayout, mode, report }));
    assert.equal(report.reachable.length, 3);
    for (const side of [0, 1]) {
      const low = stage.patches[side * 3], high = stage.patches[side * 3 + 2];
      let state = { x: low.x, y: low.y, z: low.z, vy: 0 };
      const count = Math.ceil((low.z - high.z) / 0.04), dz = (high.z - low.z) / count;
      for (let i = 0; i < count; i++) {
        state = advanceWalker(world, state, 0, dz, 0.01);
        assert.equal(world.dangerous(state.x, state.z, state.y), false);
      }
      assert.ok(Math.abs(state.z - high.z) < 0.01);
      assert.ok(Math.abs(state.y - high.y) < 0.2);
    }
    for (const marker of stage.objects.filter(o => ['spawn', 'checkpoint', 'goal'].includes(o.role))) {
      const foot = marker.pos[1] - marker.size[1] / 2;
      assert.ok(Math.abs(world.floor(marker.pos[0], marker.pos[2], foot) - foot) < 1e-6);
    }
  }
});

test('the narrowest tall stage reduces layout variation to protect its plazas and approaches', () => {
  for (const terraceLayout of NATURE_LAYOUTS) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, width: 48, depth: 48, rise: 3, channelWidth: 10, relief: 1.2, density: 'dense', terraceLayout });
    assert.ok(stage.patches.every(p => Math.abs(p.depth - 12) < 1e-6));
    assert.equal(analyzeWalkability(stage.objects).status, 'checked');
  }
});

test('old plans default to equal terraces; unsupported layouts are rejected and the planner exposes the bounded choices', () => {
  const old = { ...DEFAULT_NATURE_PLAN };
  delete old.terraceLayout;
  assert.equal(validateNaturePlan(old).terraceLayout, 'balanced');
  const stage = buildNature(old);
  assert.equal(new Set(stage.patches.map(p => p.depth)).size, 1);
  for (const terraceLayout of ['random', 1, null, {}, '']) assert.throws(() => validateNaturePlan({ ...DEFAULT_NATURE_PLAN, terraceLayout }));
  assert.deepEqual(NATURE_PLAN_SCHEMA.properties.terraceLayout.enum, NATURE_LAYOUTS);
  const prompt = naturePlanningPrompt('高台の展望空間を広くしたい', '自然');
  for (const layout of NATURE_LAYOUTS) assert.ok(prompt.includes(layout));
});
