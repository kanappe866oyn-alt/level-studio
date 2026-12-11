import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { finishTerrainSlopeRailings } from '../src/core/terrainSlopeRailings.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSettlementTerrainPlan } from '../src/core/spatialPlan.js';
import { isSpatialRailing, railingParts } from '../src/core/railingParts.js';
import { createSpatialRailingGeometry } from '../src/core/spatialWallGeometry.js';
import { createSpatialWorld, worldXZ, surfaceTop, getCollisionParts } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { curveOffset } from '../src/core/terrainCurve.js';
import { validateSpatialAppearance } from '../src/core/spatialAppearance.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const stage = buildSpatialStage(createSettlementTerrainPlan());
test('slope rails stay in the old walls and narrow curved segments keep their explicit longitudinal axis', () => {
  const old = JSON.parse(readFileSync(fixture('output/spatial-terrain-before-slope-railings.json'))).objects;
  const rails = stage.objects.filter(o => o.spatialAppearance?.railingAxis === 'z');
  assert.ok(rails.length > 50);
  for (const o of rails) {
    const b = old.find(p => p.id === o.id); assert.ok(b);
    assert.deepEqual(o.rot, b.rot); assert.equal(o.pos[0], b.pos[0]); assert.equal(o.pos[2], b.pos[2]);
    assert.equal(o.size[0], b.size[0]); assert.equal(o.size[2], b.size[2]);
    assert.ok(o.pos[1] - o.size[1] / 2 >= b.pos[1] - b.size[1] / 2 - 1e-7);
    assert.ok(o.pos[1] + o.size[1] / 2 <= b.pos[1] + b.size[1] / 2 + 1e-7);
  }
  const size = [0.25, 0.8, 0.18], parts = railingParts(size, 'z');
  const base = parts.find(p => p.name === 'base'); assert.equal(base.size[2], 0.18);
  assert.equal(parts.find(p => p.name === 'top').size[0], 0.12);
  const geometry = createSpatialRailingGeometry(size, ['#aaaabb', '#336677', '#778899'], 'z');
  assert.equal(geometry.attributes.position.count, parts.length * 36); geometry.dispose();
  const example = { role: 'wall', type: 'box', pos: [0, 1, 0], size, spatialAppearance: rails[0].spatialAppearance };
  assert.equal(getCollisionParts(example).length, parts.length);
  assert.throws(() => validateSpatialAppearance({ ...example.spatialAppearance, railingAxis: 'y' }), /方向/);
});

test('actual controller stays inside curved and straight stairs and ramps when pushing toward their new rails', () => {
  const world = createSpatialWorld(stage.objects);
  for (const id of ['sp_link_1', 'sp_link_2', 'sp_link_11']) {
    const floor = stage.objects.find(o => o.id === id);
    assert.ok(stage.objects.some(o => o.id.startsWith(`${id}_wall_`) && isSpatialRailing(o)));
    for (const t of [0.25, 0.5, 0.75]) for (const side of [-1, 1]) {
      const [x, z] = worldXZ(floor, curveOffset(floor.terrainProfile.curve?.offset || 0, t), (t - 0.5) * floor.size[2]);
      const y = surfaceTop(floor, x, z); let state = { x, y, z, vy: 0 };
      const delta = worldXZ({ ...floor, pos: [0, 0, 0] }, side * 0.05, 0);
      for (let i = 0; i < 120; i++) state = advanceWalker(world, state, ...delta, 0.01);
      assert.ok(surfaceTop(floor, state.x, state.z) !== null && Math.abs(state.y - y) < 0.05, `${id}:${t}:${side}`);
    }
  }
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const objects = validateObjects(stage.objects), project = { objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const restored = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(restored.objects.filter(o => o.spatialAppearance?.railingAxis).map(o => o.spatialAppearance), objects.filter(o => o.spatialAppearance?.railingAxis).map(o => o.spatialAppearance));
  assert.ok(recheckSpatialStage(restored.objects, stage.design_rationale.spatial_design).passed);
});

test('a hidden sight condition keeps the original solid boundary when rails would expose it', () => {
  const appearance = { version: 1, style: 'harbor', surface: 'stucco', district: 'high', category: 'structure', edgeTrim: true };
  const floor = { id: 'link', role: 'landform', pos: [10, -0.5, 0], size: [4, 5, 6], terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, grade: 2, stepCount: 5, curve: { offset: 0, width: 4 } } };
  const wall = { id: 'link_wall_0', role: 'wall', type: 'box', pos: [0, 1, 0], size: [0.25, 2, 6], spatialAppearance: appearance };
  const links = [{ object_id: 'link', rise: 2, enclosure: 'open' }], original = [floor, wall];
  assert.ok(finishTerrainSlopeRailings(original, links)[1].spatialAppearance.railing);
  const areas = [{ id: 'a', x: -2, z: 0, y: -0.85, width: 0.1, depth: 0.1 }, { id: 'b', x: 2, z: 0, y: -0.85, width: 0.1, depth: 0.1 }];
  assert.strictEqual(finishTerrainSlopeRailings(original, links, areas, { sightlines: [{ from: 'a', to: 'b', relation: 'hidden' }] }), original);
  const enclosed = [{ ...links[0], enclosure: 'walled' }];
  assert.strictEqual(finishTerrainSlopeRailings(original, enclosed), original);
});
