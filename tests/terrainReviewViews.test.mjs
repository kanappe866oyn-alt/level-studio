import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { spatialWalkingViews } from '../src/core/stageViews.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';

test('all four terrain families expose supported detour previews and market selects its actual courtyard', () => {
  for (const seed of [0, 1, 2, 8]) {
    const { plan } = createProceduralTerrainLayout(seed);
    const stage = buildSpatialStage(plan), before = structuredClone(stage.objects);
    const views = spatialWalkingViews(stage.objects, plan), world = createSpatialWorld(stage.objects);
    assert.deepEqual(views.map(v => v.kind), ['entry', 'rest', 'vista', 'lane'], `seed ${seed}`);
    for (const view of views) {
      assert.equal(world.floor(view.feet[0], view.feet[2], view.feet[1]), view.feet[1]);
      assert.equal(world.dangerous(view.feet[0], view.feet[2], view.feet[1]), false);
    }
    const lane = views.find(v => v.kind === 'lane');
    const area = plan.areas.find(a => Math.hypot(a.gx * 16 - lane.feet[0], a.gz * 16 - lane.feet[2]) < 1e-6);
    const expected = seed === 0 ? 'lane' : seed === 1 ? 'garden' : seed === 8 ? 'west_lane' : 'east_s';
    assert.equal(area.id, expected);
    const absent = stage.objects.filter(o => o.id !== `sp_marker_${area.id}`);
    assert.equal(spatialWalkingViews(absent, plan).some(v => v.kind === 'lane'), false);
    if (seed === 0) {
      const court = stage.objects.find(o => o.id === 'sp_marker_court');
      const rest = views.find(v => v.kind === 'rest');
      assert.equal(rest.feet[0], court.pos[0]); assert.equal(rest.feet[2], court.pos[2]);
    }
    assert.deepEqual(stage.objects, before);
  }
});
