import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { placePlazaFurniture } from '../src/core/spatialPlazaFurniture.js';
import { createSpatialWorld, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };
test('terrace shelters have supported feet, usable headroom and an accessible open front in four orientations', () => {
  const rotations = new Set();
  for (const seed of [1, 4, 7, 22]) {
    const p = createSampleProject(scene, { seed, version: 15 }).project, design = p.metadata.design_rationale.spatial_design;
    rotations.add(design.variation.rotation);
    const groups = design.plaza_furniture.groups.filter(g => g.rest);
    assert.equal(groups.length, 2, `seed ${seed}`);
    const a = design.plan.areas.find(a => a.id === 'south_market'), alongX = a.width >= a.depth;
    const world = createSpatialWorld(p.objects), floor = p.objects.find(o => o.id === 'sp_area_south_market');
    for (const g of groups) {
      const parts = p.objects.filter(o => o.id.startsWith(`${g.id}_`));
      for (const leg of parts.filter(o => o.id.includes('_leg_'))) for (const dx of [-0.5, 0, 0.5]) for (const dz of [-0.5, 0, 0.5]) {
        const [x, z] = worldXZ(leg, leg.size[0] * dx, leg.size[2] * dz), y = surfaceTop(floor, x, z);
        assert.notEqual(y, null); assert.ok(leg.pos[1] - leg.size[1] / 2 <= y);
      }
      const roof = parts.find(o => o.id.endsWith('_roof')), back = parts.find(o => o.id.endsWith('_back'));
      assert.ok(roof.pos[1] - roof.size[1] / 2 - 2 >= 2.4);
      const sign = Math.sign(back.pos[alongX ? 2 : 0] - roof.pos[alongX ? 2 : 0]);
      const point = v => alongX ? [roof.pos[0], roof.pos[2] + sign * v] : [roof.pos[0] + sign * v, roof.pos[2]];
      const from = point(-1.3), to = point(-0.35);
      let walker = { x: from[0], z: from[1], y: 2, vy: 0 };
      for (const [start, end] of [[from, to], [to, from]]) {
        for (let i = 0; i < 40; i++) walker = advanceWalker(world, walker, (end[0] - start[0]) / 40, (end[1] - start[1]) / 40, 0.008);
        assert.ok(Math.hypot(walker.x - end[0], walker.z - end[1]) < 0.03);
        assert.ok(Math.abs(walker.y - 2) < 0.03);
      }
      assert.ok(world.blocked(back.pos[0], back.pos[2], 2));
    }
    const imported = validateProjectImport(JSON.parse(JSON.stringify(p)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, p.objects);
    const report = recheckSpatialStage(imported.objects, design);
    assert.ok(report.passed, report.issues.join('\n')); assert.equal(report.routes, 3);
    assert.equal(report.terrainJoins.walking.passedDirections, design.plan.connections.length * 12);
    assert.ok(report.buildingApproaches.every(b => b.passed));
  }
  assert.equal(rotations.size, 4);
});

test('legacy recipes retain their furniture and blocked or unsupported sites cannot acquire shelters', () => {
  const make = (seed, version) => {
    const { plan, variation } = createProceduralTerrainLayout(seed, { version });
    const stage = buildSpatialStage(plan); stage.design_rationale.spatial_design.variation = variation; return stage;
  };
  for (const seed of [1, 2, 8]) {
    const old = placePlazaFurniture(make(seed, 14)), next = placePlazaFurniture(make(seed, 15));
    if (seed !== 1) assert.deepEqual(next.objects, old.objects);
    assert.ok(!old.objects.some(o => o.id.startsWith('sp_plaza_street_rest_')));
  }
  const base = make(43, 15), finished = placePlazaFurniture(base);
  assert.deepEqual(placePlazaFurniture(finished).objects, finished.objects);
  const first = finished.design_rationale.spatial_design.plaza_furniture.groups.find(g => g.rest);
  const roof = finished.objects.find(o => o.id === `${first.id}_roof`);
  const obstacle = { ...roof, id: 'manual-obstacle', spatialAppearance: undefined };
  const blocked = placePlazaFurniture({ ...base, objects: [...base.objects, obstacle] });
  assert.ok(!blocked.objects.some(o => o.id.startsWith(`${first.id}_`)));
  const unsupported = placePlazaFurniture({ ...base, objects: base.objects.filter(o => o.id !== 'sp_area_south_market') });
  assert.ok(!unsupported.objects.some(o => o.id.startsWith('sp_plaza_street_rest_')));
});
