import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { embeddedRockFit } from '../src/core/terrainRockWoodland.js';
import { placeTerrainOuterGardens, isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { getBounds, isWalkable, surfaceTop } from '../src/core/spatialGeometry.js';
import { terrainModelFit } from '../src/core/spatialTerrainModels.js';
import { validateModelGrounding } from '../src/core/modelGrounding.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };
const read = file => JSON.parse(fs.readFileSync(fixture(`output/${file}.json`)));
const structuralObjects = objects => objects.filter(o => !isOuterGardenModel(o)).map(o => o.id === 'sp_terrain_surround'
  ? { ...o, color: '#708868', color2: '#6d7974' } : o);
const stageFrom = p => { const design = structuredClone(p.metadata.design_rationale), plan = design.spatial_design.plan;
  return { objects: p.objects, plan, design_rationale: design, areas: plan.areas.map(a => ({ ...a, x: a.gx * 16, y: a.level * 4, z: a.gz * 16 })) }; };

test('rock embedding uses the lowest of 49 terrain samples and rejects missing soil, buried summits and protected floors', () => {
  const terrain = { id: 'soil', role: 'landform', pos: [0, 0, 0], size: [12, 6, 12], rot: [0, 0, 0],
    terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, surfaceGrid: { columns: 2, rows: 2, heights: [0.25, 0.65, 0.25, 0.65] } } };
  const rock = { role: 'rock', pos: [0, 0, 0], size: [4, 5, 4], rot: [0, 0.3, 0] };
  const fit = embeddedRockFit(rock, terrain, []);
  assert.ok(fit.passed); assert.equal(fit.samples, 49);
  assert.ok(fit.base < fit.supportMin); assert.ok(fit.exposedHeight >= 1.4);
  assert.equal(embeddedRockFit({ ...rock, pos: [6, 0, 0] }, terrain, []).reason, 'support');
  assert.equal(embeddedRockFit({ ...rock, size: [4, 1, 4] }, terrain, []).reason, 'buried');
  assert.equal(embeddedRockFit(rock, terrain, [{ role: 'ground', pos: [0, 20, 0], size: [1, 1, 1] }]).reason, 'clearance');
});

test('deep rock grounding is size bounded, while plants keep their old embedding limit', () => {
  const value = { surfaceId: 'sp_terrain_surround', inset: 2 };
  assert.deepEqual(validateModelGrounding(value, { role: 'rock', size: [4, 5, 4] }), value);
  assert.throws(() => validateModelGrounding(value, { role: 'tree', size: [4, 5, 4] }));
  assert.throws(() => validateModelGrounding(value, { role: 'rock', size: [1, 1, 1] }));
  assert.throws(() => validateModelGrounding({ ...value, inset: 4.1 }, { role: 'rock', size: [10, 10, 10] }));
});

test('new landscaping is deterministic, preserves manual models and every original non-garden object', () => {
  const old = read('outer-gardens-normal-8'), stage = stageFrom(old);
  stage.design_rationale.spatial_design.variation.version = 29;
  const before = structuredClone(stage), finished = placeTerrainOuterGardens(stage);
  assert.deepEqual(stage, before);
  assert.deepEqual(finished.objects.filter(o => !isOuterGardenModel(o)), structuralObjects(stage.objects));
  assert.deepEqual(placeTerrainOuterGardens(finished), finished);
  const owned = finished.objects.find(isOuterGardenModel), manual = { ...owned, customModelUrl: '/my-rock.glb' };
  const result = placeTerrainOuterGardens({ ...stage, objects: [...stage.objects.filter(o => o.id !== manual.id), manual] });
  assert.strictEqual(result.objects.find(o => o.id === manual.id), manual);
  assert.equal(result.objects.filter(o => o.id === manual.id).length, 1);
});

test('four normal rule 29 families import and retain paths, entrances and all authored sight samples with large supported models', () => {
  const rows = [];
  for (const [family, seed, entrances, directions] of [['market', 0, 7, 84], ['terraces', 1, 5, 192], ['bridge', 2, 9, 216], ['cloister', 8, 10, 240]]) {
    const old = read(`outer-gardens-normal-${seed}`), p = createSampleProject(scene, { seed, version: 29 }).project;
    assert.deepEqual(p.objects.filter(o => !isOuterGardenModel(o)), structuralObjects(old.objects));
    const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    const design = p.metadata.design_rationale.spatial_design, report = recheckSpatialStage(imported.objects, design);
    assert.ok(report.passed, report.issues.join('\n'));
    assert.equal(report.buildingApproaches.filter(b => b.passed).length, entrances);
    assert.equal(report.terrainJoins.walking.passedDirections, directions);
    assert.deepEqual(report.sightlines.map(s => s.visibleSamples), old.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    const models = p.objects.filter(isOuterGardenModel), terrain = p.objects.find(o => o.id === 'sp_terrain_surround');
    const floors = p.objects.filter(o => isWalkable(o) && !['sp_ground', terrain.id].includes(o.id));
    assert.ok(design.outer_gardens.rocks >= 4 && design.outer_gardens.rocks <= 16);
    assert.ok(design.outer_gardens.trees >= 12 && design.outer_gardens.trees <= 96);
    for (const o of models) {
      const ref = getModelDefault(o.role, o.variant), scales = o.size.map((n, i) => n / ref.size[i]);
      assert.ok(Math.max(...scales) - Math.min(...scales) < 1e-12);
      const fit = o.role !== 'tree' ? embeddedRockFit(o, terrain, floors) : terrainModelFit(o, terrain, floors);
      assert.ok(fit.passed, `${o.id}: ${fit.reason}`);
      if (o.role !== 'tree') { assert.ok(Math.max(o.size[0], o.size[2]) > 4); assert.ok(Math.abs(o.pos[1] - o.size[1] / 2 - fit.base) < 1e-9); }
      assert.ok(Math.abs(o.pos[1] - o.size[1] / 2 - surfaceTop(terrain, o.pos[0], o.pos[2]) + o.modelGrounding.inset) < 1e-9);
      assert.ok(getBounds(o).minX < getBounds(o).maxX);
    }
    fs.writeFileSync(`output/rock-woodland-normal-${seed}.json`, JSON.stringify(p));
    rows.push({ family, seed, objects: p.objects.length, rocks: design.outer_gardens.rocks, trees: design.outer_gardens.trees, entrances, directions });
  }
  fs.writeFileSync('output/rock-woodland-matrix.json', JSON.stringify({ passed: true, rule: 29, rows }, null, 2));
});
