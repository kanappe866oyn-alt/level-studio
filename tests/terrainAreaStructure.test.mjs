import { test } from 'node:test';
import assert from 'node:assert/strict';
import { terrainAreaStructure } from '../src/core/terrainAreaStructure.js';
import { bridgeMemberHasClearance } from '../src/core/terrainBridgeStructure.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { stackedPlazaPlan } from '../tools/lib/stackedPlazaPlan.mjs';
import ASSETS from '../src/assets.json' with { type: 'json' };

const deck = (width, yaw = 0) => ({ id: 'sp_area_upper', role: 'landform', type: 'box', pos: [0, 3.85, 0], size: [width, 0.3, width], rot: [0, yaw, 0], terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0 } });
const lower = (yaw = 0, width = 8) => ({ id: 'low', role: 'bridge', type: 'box', pos: [0, -0.15, 0], size: [width, 0.3, width], rot: [0, yaw, 0] });

test('complete plaza frames avoid the lower floor for wider and equal upper footprints in four orientations', () => {
  for (const width of [8, 12]) for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const d = deck(width, yaw), l = lower(yaw), original = structuredClone([d, l]);
    const frame = terrainAreaStructure(d, [d, l]);
    assert.equal(frame.length, 18); assert.deepEqual([d, l], original);
    assert.equal(frame.filter(o => o.id.endsWith('_capital')).length, 4);
    assert.equal(frame.filter(o => o.id.includes('_cross_')).length, 2);
    for (const o of frame) {
      assert.ok(bridgeMemberHasClearance(o, [d, l]));
      assert.ok(o.size.every(v => Number.isFinite(v) && v > 0));
      assert.equal(o.spatialAppearance.areaId, 'upper');
      assert.ok(o.pos[1] + o.size[1] / 2 <= 3.7 + 1e-9);
      if (o.id.endsWith('_footing')) assert.equal(o.pos[1] - o.size[1] / 2, -3);
    }
    const world = createSpatialWorld([d, l, ...frame]);
    for (let x = -3.5; x <= 3.5; x += 0.5) for (let z = -3.5; z <= 3.5; z += 0.5) assert.equal(world.blocked(x, z, 0), false);
  }
});

test('low headroom, occupied supports and authored sight lines reject the whole frame', () => {
  const d = deck(12), l = lower();
  assert.deepEqual(terrainAreaStructure(d, [d, lower(0, 24)]), []);
  assert.deepEqual(terrainAreaStructure(d, [d, { ...l, pos: [0, 1.85, 0] }]), []);
  const obstacle = { id: 'ceiling', role: 'wall', pos: [0, 3.55, 0], size: [30, 0.2, 30] };
  assert.deepEqual(terrainAreaStructure(d, [d, l], [obstacle]), []);
  assert.deepEqual(terrainAreaStructure(d, [d, l], [], [[[-20, 3.55, 0], [20, 3.55, 0]]]), []);
  const plan = stackedPlazaPlan(); plan.areas.find(a => a.id === 'low').width = 12; plan.areas.find(a => a.id === 'low').depth = 12;
  plan.areas.find(a => a.id === 'upper').width = 8; plan.areas.find(a => a.id === 'upper').depth = 8;
  assert.throws(() => buildSpatialStage(plan), /支柱と梁/);
});

test('stacked plazas keep upper and lower routes through the controller, normalization and saved import', () => {
  const stage = buildSpatialStage(stackedPlazaPlan());
  assert.deepEqual(inspectSpatialStage(stage).issues, []);
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const frames = stage.objects.filter(o => o.id.includes('_support_area_'));
  assert.equal(frames.length, 18);
  const objects = validateObjects(stage.objects);
  for (const o of frames) for (const key of ['pos', 'size', 'rot', 'spatialAppearance']) assert.deepEqual(objects.find(p => p.id === o.id)[key], o[key]);
  const restored = validateProjectImport(JSON.parse(JSON.stringify({ objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } })), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.ok(recheckSpatialStage(restored.objects, stage.design_rationale.spatial_design).passed);
  const world = createSpatialWorld(restored.objects);
  assert.equal(world.floor(0, 0, 0), 0); assert.equal(world.floor(0, 0, 4), 4);
  for (const c of stage.connections) for (const reverse of [false, true]) {
    const a = stage.areas.find(a => a.id === (reverse ? c.to : c.from)), b = stage.areas.find(a => a.id === (reverse ? c.from : c.to));
    let state = { x: a.x, y: a.y, z: a.z, vy: 0 };
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let i = 0; i < steps; i++) state = advanceWalker(world, state, (b.x - a.x) / steps, (b.z - a.z) / steps, 0.01);
    for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0, 0, 0.01);
    assert.ok(Math.hypot(state.x - b.x, state.y - b.y, state.z - b.z) < 0.05);
  }
});
