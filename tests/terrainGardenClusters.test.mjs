import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { placeTerrainGardenClusters } from '../src/core/terrainGardenClusters.js';
import { terrainModelFit } from '../src/core/spatialTerrainModels.js';
import { isWalkable } from '../src/core/spatialGeometry.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };
const garden = o => o.id.startsWith('sp_garden_cluster_');

test('version 12 retains every structural plan with its reproducible finish version', () => {
  for (let seed = 0; seed < 96; seed++) {
    const old = createProceduralTerrainLayout(seed, { version: 11 }), next = createProceduralTerrainLayout(seed, { version: 12 });
    assert.deepEqual(next.plan, old.plan);
    assert.equal(next.variation.version, 12);
  }
});

test('normal generation plants four hillside orientations without changing existing objects, entrances or walking', () => {
  const rotations = new Set();
  for (const seed of [1, 4, 7, 22]) {
    const old = createSampleProject(scene, { seed, version: 11 }).project;
    const next = createSampleProject(scene, { seed, version: 12 }).project;
    const design = next.metadata.design_rationale.spatial_design;
    rotations.add(design.variation.rotation);
    const added = next.objects.filter(garden);
    assert.ok(added.length > 0, `seed ${seed}`);
    assert.ok(added.length <= 54);
    assert.deepEqual(next.objects.filter(o => !garden(o)), old.objects);
    assert.equal(design.terrain_gardens.models, added.length);
    const terrain = next.objects.find(o => o.id === 'sp_terrain_surround');
    const floors = next.objects.filter(o => isWalkable(o) && !['sp_ground', terrain.id].includes(o.id));
    for (const o of added) assert.ok(terrainModelFit(o, terrain, floors).passed);
    const stage = { objects: next.objects, plan: design.plan, areas: design.plan.areas.map(a => ({ ...a, x: a.gx * 16, y: a.level * 4, z: a.gz * 16 })) };
    assert.deepEqual(placeTerrainGardenClusters(stage).objects, next.objects);
    const { objects } = validateProjectImport(JSON.parse(JSON.stringify(next)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(objects, next.objects);
    const report = recheckSpatialStage(objects, design);
    assert.ok(report.passed, report.issues.join('\n'));
    assert.equal(report.routes, 3);
    assert.equal(report.terrainJoins.walking.passedDirections, design.plan.connections.length * 12);
    assert.ok(report.buildingApproaches.every(b => b.passed));
  }
  assert.equal(rotations.size, 4);
});

test('garden finishing preserves other families; later sight screens are additive and no gardens are introduced', () => {
  for (const seed of [0, 2, 8]) {
    const old = createSampleProject(scene, { seed, version: 11 }).project;
    const next = createSampleProject(scene, { seed, version: 19 }).project;
    const laterScreen = o => o.id.startsWith('sp_long_screen_') && o.spatialAppearance?.moduleId?.startsWith('path_screen_long_');
    assert.deepEqual(next.objects.filter(o => !laterScreen(o)), old.objects);
    assert.ok(next.objects.filter(laterScreen).every(o => o.role === 'wall'));
    assert.equal(next.metadata.design_rationale.spatial_design.terrain_gardens, undefined);
  }
});
