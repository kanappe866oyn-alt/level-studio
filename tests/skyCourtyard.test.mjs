import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateObjects } from '../src/core/rules.js';
import { spatialWalkingViews } from '../src/core/stageViews.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';

test('version 6 composes an optional upper courtyard while retaining old version 5 plans', () => {
  for (let seed = 0; seed < 96; seed++) {
    const layout = createProceduralTerrainLayout(seed, { version: 6 }), expanded = layout.plan.areas.some(a => a.id === 'sky_court');
    assert.equal(expanded, seed % 3 === 2 && seed % 2 === 0);
    assert.ok(layout.plan.areas.length <= 16);
    if (expanded) { assert.equal(layout.plan.areas.length, 14); assert.equal(layout.plan.connections.length, 17); }
  }
  const saved = JSON.parse(readFileSync(fixture('output/building-variation-browser.json')));
  const d = saved.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(d.variation.seed, { version: d.variation.version }).plan, d.plan);
});

test('four real seeds keep both stacked floors, complete support frames, all controller links and all 204 portal directions', () => {
  const rotations = new Set();
  for (const seed of [2, 8, 20, 26]) {
    const layout = createProceduralTerrainLayout(seed, { version: 6 }), stage = buildSpatialStage(layout.plan), world = createSpatialWorld(stage.objects);
    rotations.add(layout.variation.rotation);
    for (const id of ['sky_junction', 'sky_court']) {
      const upper = stage.areas.find(a => a.id === id);
      assert.equal(world.floor(upper.x, upper.z, 0), 0, `${seed}:${id}: lower floor`);
      assert.equal(world.floor(upper.x, upper.z, 4), 4, `${seed}:${id}: upper floor`);
      assert.equal(stage.objects.filter(o => o.spatialAppearance?.areaId === id && o.id.includes('_support_area_')).length, 18);
    }
    const report = inspectSpatialStage(stage);
    assert.deepEqual(report.issues, [], `seed ${seed}`);
    assert.equal(report.independentRoutes, 3);
    assert.equal(report.terrainJoins.walking.passedDirections, 204);
    assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
    const vista = spatialWalkingViews(stage.objects, stage.plan).find(v => v.kind === 'vista');
    assert.equal(world.parts.some(o => segmentHitsBox(vista.position, vista.target, o)), false, 'viewpoint uses an actual clear courtyard eye ray');
    assert.equal(recheckSpatialStage(validateObjects(stage.objects), stage.design_rationale.spatial_design).passed, true);
  }
  assert.equal(rotations.size, 4);
});

test('lowered deck headroom fails even though the lower area and its graph still exist', () => {
  const stage = buildSpatialStage(createProceduralTerrainLayout(2, { version: 6 }).plan), deck = stage.objects.find(o => o.id === 'sp_area_sky_court');
  const objects = stage.objects.map(o => o.id === deck.id ? { ...o, pos: [o.pos[0], o.pos[1] - 2.2, o.pos[2]] } : o);
  const low = stage.areas.find(a => a.id === 'centre'), world = createSpatialWorld(objects);
  const floor = world.floor(low.x, low.z, 0);
  assert.ok(!Number.isFinite(floor) || Math.abs(floor - low.y) > 0.05, 'the original lower standing height is no longer usable');
  assert.equal(recheckSpatialStage(objects, stage.design_rationale.spatial_design).passed, false);
});
