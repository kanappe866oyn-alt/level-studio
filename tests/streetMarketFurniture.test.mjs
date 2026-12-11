import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMarketTerrainPlan } from '../src/core/marketTerrainPlan.js';
import { buildSpatialStage, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { placePlazaFurniture } from '../src/core/spatialPlazaFurniture.js';
import { streetMarketGroups } from '../src/core/streetMarketFurniture.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const move = (world, a, b) => {
  let state = { x: a[0], z: a[1], y: world.floor(a[0], a[1], 2), vy: 0 };
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.04);
  for (let i = 0; i < steps; i++) state = advanceWalker(world, state, (b[0] - a[0]) / steps, (b[1] - a[1]) / steps, 0.008);
  assert.ok(Math.hypot(state.x - b[0], state.z - b[1]) < 0.03, JSON.stringify({ a, b, state }));
  assert.ok(Math.abs(state.y - 2) < 0.03);
};
const planFor = rotate => {
  const plan = createMarketTerrainPlan();
  if (rotate) {
    const sides = { north: 'east', east: 'south', south: 'west', west: 'north' };
    for (const a of plan.areas) { [a.gx, a.gz] = [-a.gz || 0, a.gx || 0]; [a.width, a.depth] = [a.depth, a.width]; }
    for (const p of plan.buildings) p.side = sides[p.side];
  }
  return plan;
};

test('both street orientations retain centre, edge and cross routes below the canopies and block the counters', () => {
  for (const rotate of [false, true]) {
    const base = buildSpatialStage(planFor(rotate)), stage = placePlazaFurniture(base);
    const groups = stage.design_rationale.spatial_design.plaza_furniture.groups.filter(g => g.street);
    assert.equal(groups.length, 4);
    const market = stage.areas.find(a => a.id === 'market'), world = createSpatialWorld(stage.objects);
    const point = (u, v) => [market.x + (rotate ? -v : u), market.z + (rotate ? u : v)];
    for (const offset of [-2.7, 0, 2.7]) {
      move(world, point(-10, offset), point(10, offset)); move(world, point(10, offset), point(-10, offset));
    }
    move(world, point(0, -3.5), point(0, 3.5)); move(world, point(0, 3.5), point(0, -3.5));
    for (const group of groups) {
      const counter = stage.objects.find(o => o.id === `${group.id}_rim_counter`);
      assert.ok(world.blocked(counter.pos[0], counter.pos[2], 2));
      const awning = stage.objects.find(o => o.id === `${group.id}_valance_0`);
      assert.ok(awning.pos[1] - awning.size[1] / 2 - market.y >= 2.4);
    }
    assert.deepEqual(inspectSpatialStage(stage).issues, []);
  }
});

test('stall assembly retains dimensions and heights through normalization, import and repeated finishing', () => {
  const stage = placePlazaFurniture(buildSpatialStage(createMarketTerrainPlan()));
  const normalized = validateObjects(stage.objects);
  const imported = validateProjectImport({ objects: JSON.parse(JSON.stringify(normalized)), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  for (const original of stage.objects.filter(o => o.spatialAppearance?.moduleId?.startsWith('plaza_street_'))) for (const list of [normalized, imported.objects]) {
    const actual = list.find(o => o.id === original.id);
    for (const key of ['pos', 'size', 'rot', 'spatialAppearance']) assert.deepEqual(actual[key], original[key], original.id);
  }
  assert.deepEqual(placePlazaFurniture(stage).objects, stage.objects);
});

test('walls, manual identifiers, narrow clearances and unsuitable area shapes prevent interfering stalls', () => {
  const base = buildSpatialStage(createMarketTerrainPlan()), stage = placePlazaFurniture(base);
  const group = stage.design_rationale.spatial_design.plaza_furniture.groups.find(g => g.street);
  const roof = stage.objects.find(o => o.id === `${group.id}_awning_0`);
  const obstacle = { ...roof, id: 'manual-roof', spatialAppearance: undefined };
  const guarded = placePlazaFurniture({ ...base, objects: [...base.objects, obstacle] });
  assert.ok(!guarded.objects.some(o => o.id.startsWith(`${group.id}_`)));
  assert.ok(guarded.design_rationale.spatial_design.plaza_furniture.rejected.overlap > 0);
  const manual = { ...roof, spatialAppearance: undefined };
  const edited = placePlazaFurniture({ ...stage, objects: stage.objects.map(o => o.id === manual.id ? manual : o) });
  assert.deepEqual(edited.objects.find(o => o.id === manual.id), manual);
  assert.equal(new Set(edited.objects.map(o => o.id)).size, edited.objects.length);
  const broadPortals = createMarketTerrainPlan();
  for (const c of broadPortals.connections) if (c.from === 'market' || c.to === 'market') { c.width = 4.5; c.flare = 0.5; }
  const narrow = placePlazaFurniture(buildSpatialStage(broadPortals));
  assert.equal(narrow.design_rationale.spatial_design.plaza_furniture.groups.filter(g => g.street).length, 0);
  const area = base.areas.find(a => a.id === 'market'), floor = base.objects.find(o => o.id === 'sp_area_market');
  assert.deepEqual(streetMarketGroups({ ...area, width: 24, depth: 24 }, floor, 3.1), []);
  assert.deepEqual(streetMarketGroups({ ...area, kind: 'passage' }, floor, 3.1), []);
});
