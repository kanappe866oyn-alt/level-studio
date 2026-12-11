import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placeTerrainOuterGardens, isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { isWalkable } from '../src/core/spatialGeometry.js';
import { terrainModelFit } from '../src/core/spatialTerrainModels.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };
const fromProject = p => { const design = structuredClone(p.metadata.design_rationale), plan = design.spatial_design.plan;
  return { objects: p.objects, plan, areas: plan.areas.map(a => ({ ...a, x: a.gx * 16, y: a.level * 4, z: a.gz * 16 })), design_rationale: design }; };
const load = family => JSON.parse(fs.readFileSync(fixture(`output/final-review-${family}.json`)));

test('all four saved families retain every previous object and gain bounded supported outer clusters, with deterministic reapplication', () => {
  for (const family of ['market', 'terraces', 'bridge', 'cloister']) {
    const stage = fromProject(load(family)); stage.design_rationale.spatial_design.variation.version = 28;
    const before = structuredClone(stage), finished = placeTerrainOuterGardens(stage), added = finished.objects.filter(isOuterGardenModel);
    assert.deepEqual(stage, before);
    assert.deepEqual(finished.objects.filter(o => !isOuterGardenModel(o)), stage.objects);
    assert.ok(added.length >= 12 && added.length <= 36);
    assert.equal(finished.design_rationale.spatial_design.outer_gardens.groups, 12);
    assert.deepEqual(placeTerrainOuterGardens(finished), finished);
    const terrain = stage.objects.find(o => o.id === 'sp_terrain_surround');
    const floors = stage.objects.filter(o => isWalkable(o) && !['sp_ground', terrain.id].includes(o.id));
    for (const object of added) assert.equal(terrainModelFit(object, terrain, floors).passed, true);
  }
});

test('normal rule 28 generation and JSON import retain old structures, all entrances, walking directions and sight conditions in four families', () => {
  const rows = [];
  for (const [family, seed, count, entrances, directions] of [['market', 0, 1085, 7, 84], ['terraces', 1, 1279, 5, 192], ['bridge', 2, 1207, 9, 216], ['cloister', 8, 1966, 10, 240]]) {
    const previous = createSampleProject(scene, { seed, version: 27 }).project;
    const next = createSampleProject(scene, { seed, version: 28 }).project;
    assert.deepEqual(next.objects.filter(o => !isOuterGardenModel(o)), previous.objects);
    assert.deepEqual(next.metadata.design_rationale.spatial_design.plan, previous.metadata.design_rationale.spatial_design.plan);
    assert.equal(next.objects.length, count);
    const imported = validateProjectImport(next, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    const report = recheckSpatialStage(imported.objects, next.metadata.design_rationale.spatial_design);
    assert.ok(report.passed, report.issues.join('\n'));
    assert.equal(report.buildingApproaches.filter(b => b.passed).length, entrances);
    assert.equal(report.terrainJoins.walking.passedDirections, directions);
    assert.deepEqual(report.sightlines.map(s => s.visibleSamples), next.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    fs.writeFileSync(`output/outer-gardens-normal-${seed}.json`, JSON.stringify(next));
    rows.push({ family, seed, objects: count, added: count - previous.objects.length, entrances, directions, routes: report.routes });
  }
  fs.writeFileSync('output/outer-gardens-matrix.json', JSON.stringify({ passed: true, rule: 28, rows }, null, 2));
});

test('old rules, unsupported families and manual identifiers are retained without claiming their objects', () => {
  const stage = fromProject(load('cloister'));
  assert.strictEqual(placeTerrainOuterGardens(stage), stage);
  stage.design_rationale.spatial_design.variation.version = 28;
  const completed = placeTerrainOuterGardens(stage), owned = completed.objects.find(isOuterGardenModel);
  const manual = { ...owned, modelGrounding: undefined, modelDimensions: undefined, name: 'manual tree' };
  const withManual = { ...stage, objects: [...stage.objects, manual] };
  const result = placeTerrainOuterGardens(withManual);
  assert.strictEqual(result.objects.find(o => o.id === manual.id), manual);
  assert.equal(result.objects.filter(o => o.id === manual.id).length, 1);
  const manualBox = { ...manual, role: 'wall', modelGrounding: { surfaceId: 'sp_terrain_surround', inset: 0.2 } };
  assert.equal(isOuterGardenModel(manualBox), false);
  assert.strictEqual(placeTerrainOuterGardens({ ...stage, objects: [...stage.objects, manualBox] }).objects.find(o => o.id === manualBox.id), manualBox);
  const unknown = structuredClone(stage); unknown.design_rationale.spatial_design.variation.family = 'unknown';
  assert.strictEqual(placeTerrainOuterGardens(unknown), unknown);
  const missing = { ...stage, objects: stage.objects.filter(o => o.id !== 'sp_terrain_surround') };
  assert.strictEqual(placeTerrainOuterGardens(missing), missing);
});
