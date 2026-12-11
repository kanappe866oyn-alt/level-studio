import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('version 13 encloses two hillside courts and preserves all other graph and legacy choices', () => {
  for (let seed = 0; seed < 96; seed++) {
    const old = createProceduralTerrainLayout(seed, { version: 12 }), next = createProceduralTerrainLayout(seed, { version: 13 });
    assert.equal(next.variation.version, 13);
    if (next.variation.family !== 'terraces') { assert.deepEqual(next.plan, old.plan); continue; }
    assert.deepEqual(next.plan.connections, old.plan.connections);
    assert.deepEqual(next.plan.buildings, old.plan.buildings);
    assert.deepEqual(next.plan.requirements, old.plan.requirements);
    assert.deepEqual(next.plan.areas, old.plan.areas.map(a => ['market', 'north_landing'].includes(a.id) ? { ...a, enclosure: 'walled' } : a));
    assert.deepEqual(next.variation, { ...old.variation, version: 13 });
  }
});

test('enclosed courts block standing rays while all routes, doors and portal lanes remain usable in four orientations', () => {
  const rotations = new Set();
  for (const seed of [1, 4, 7, 22]) {
    const old = buildSpatialStage(createProceduralTerrainLayout(seed, { version: 12 }).plan);
    const p = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed, version: 13 }).project;
    const design = p.metadata.design_rationale.spatial_design;
    rotations.add(design.variation.rotation);
    assert.ok(p.objects.some(o => o.spatialAppearance?.moduleId === 'street_gateway'));
    for (const before of old.objects.filter(o => o.terrainProfile && o.role === 'landform')) {
      const after = p.objects.find(o => o.id === before.id);
      for (const key of ['pos', 'size', 'rot']) assert.deepEqual(after[key], before[key], `${seed}:${before.id}:${key}`);
      assert.deepEqual({ ...after.terrainProfile, surfaceMaterial: before.terrainProfile.surfaceMaterial }, before.terrainProfile, 'enclosure can change paving, but never the walking geometry');
    }
    for (const id of ['market', 'north_landing']) {
      const floor = p.objects.find(o => o.id === `sp_area_${id}`), y = floor.pos[1] + floor.size[1] / 2 + 1.6;
      const wall = p.objects.find(o => o.id.startsWith(`sp_wall_${id}_`) && o.size[1] >= 2);
      assert.ok(wall, `${id} has a solid wall above eye height`);
      const axis = wall.size[0] < wall.size[2] ? 0 : 2;
      const from = [...wall.pos], to = [...wall.pos]; from[1] = to[1] = y; from[axis] -= 1; to[axis] += 1;
      assert.ok(segmentHitsBox(from, to, wall));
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
