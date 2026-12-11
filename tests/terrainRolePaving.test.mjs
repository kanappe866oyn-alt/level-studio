import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { terrainPavingForArea, applyTerrainMaterials } from '../src/core/terrainMaterials.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createMarketTerrainPlan } from '../src/core/marketTerrainPlan.js';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('entry, market, courtyard and goal have distinct paving at the same elevation; orientation does not change purpose', () => {
  const cases = [
    ['entry', 12, 10, 'paving'], ['courtyard', 24, 8, 'brick-paving'],
    ['courtyard', 24, 18, 'setts'], ['goal', 16, 12, 'slate'],
  ];
  const colors = new Set();
  for (const [kind, width, depth, material] of cases) {
    const area = { kind, width, depth, level: 1, enclosure: 'open' };
    const paving = terrainPavingForArea(area); colors.add(paving.color);
    assert.equal(paving.material, material);
    assert.deepEqual(terrainPavingForArea({ ...area, width: depth, depth: width }), paving);
    assert.deepEqual(terrainPavingForArea({ ...area, level: 0 }), paving);
    assert.deepEqual(terrainPavingForArea({ ...area, level: 2 }), paving);
  }
  assert.equal(colors.size, 4);
  assert.equal(terrainPavingForArea({ kind: 'courtyard', width: 24, depth: 18, enclosure: 'walled' }).material, 'brick-paving');
});

test('painting changes only finish: terrain triangles, positions, dimensions, world mapping and landscape remain intact', () => {
  const before = JSON.parse(readFileSync(fixture('output/market-boundaries-browser.json')));
  const stage = buildSpatialStage(createMarketTerrainPlan());
  const painted = applyTerrainMaterials(before.objects, stage.areas, stage.connections, stage.plan.openRailings);
  for (const a of before.objects.filter(o => o.terrainProfile && !o.id.startsWith('sp_plaza_'))) {
    const b = painted.find(o => o.id === a.id);
    for (const key of ['id', 'pos', 'size', 'rot', 'role', 'variant']) assert.deepEqual(b[key], a[key], a.id);
    assert.deepEqual(terrainMeshData(b).positions, terrainMeshData(a).positions);
    assert.deepEqual(terrainMeshData(b).indices, terrainMeshData(a).indices);
    assert.equal(b.terrainProfile.surfaceMapping, a.terrainProfile.surfaceMapping);
    if (a.id === 'sp_terrain_surround') assert.deepEqual(b, a);
  }
  assert.equal(stage.objects.find(o => o.id === 'sp_area_market').terrainProfile.surfaceMaterial, 'brick-paving');
  assert.equal(stage.objects.find(o => o.id === 'sp_area_court').terrainProfile.surfaceMaterial, 'setts');
  for (const c of stage.connections) assert.equal(stage.objects.find(o => o.id === c.object_id).terrainProfile.surfaceMaterial, 'paving');
  const pad = stage.objects.find(o => o.id === 'sp_build_market_houses_pad');
  assert.equal(pad.terrainProfile.surfaceMaterial, 'paving');
});

test('role paving survives finished-stage normalization and import with all routes, entrances and portal lanes', () => {
  const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'spatial-market'));
  const objects = validateObjects(sample.project.objects);
  const imported = validateProjectImport({ ...JSON.parse(JSON.stringify(sample.project)), objects: JSON.parse(JSON.stringify(objects)) }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  for (const a of objects.filter(o => o.terrainProfile)) {
    const b = imported.objects.find(o => o.id === a.id);
    assert.equal(b.color, a.color); assert.deepEqual(b.terrainProfile, a.terrainProfile);
  }
  const report = recheckSpatialStage(imported.objects, sample.project.metadata.design_rationale.spatial_design);
  assert.equal(report.passed, true, JSON.stringify(report.issues));
  assert.equal(report.routes, 2);
  assert.equal(report.buildingApproaches.length, 4);
  assert.equal(report.terrainJoins.walking.passedDirections, 84);
});
