import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { joinMountainFoot } from '../src/core/mountainFootJoin.js';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { terrainMeshData, sampleTerrain } from '../src/core/terrainSurface.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const read = name => JSON.parse(fs.readFileSync(fixture(`output/${name}.json`)));
const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };

test('actual irregular terrain edge joins reduce the old six metre toe deficit without changing soil, peaks or lowering rock', () => {
  const project = read('rock-strata-normal-8'), terrain = project.objects.find(o => o.id === 'sp_terrain_surround');
  for (const mountain of project.objects.filter(isRockMountain)) {
    const before = structuredClone(mountain), soilBefore = structuredClone(terrain);
    const { object, report } = joinMountainFoot(mountain, terrain);
    assert.deepEqual(mountain, before); assert.deepEqual(terrain, soilBefore);
    assert.ok(report.samples >= 16); assert.ok(report.beforeMaxDeficit > 5);
    assert.ok(report.afterMaxDeficit < 0.05); assert.ok(report.raisedVertices > 100);
    assert.deepEqual(object.size, mountain.size); assert.deepEqual(object.pos, mountain.pos);
    assert.equal(Math.max(...object.terrainProfile.surfaceGrid.heights), 1);
    object.terrainProfile.surfaceGrid.heights.forEach((h, i) => assert.ok(h >= mountain.terrainProfile.surfaceGrid.heights[i]));
    assert.deepEqual(joinMountainFoot(object, terrain).object, object, 'joining an already fitted foot is stable');
    const data = terrainMeshData(object);
    for (const tri of data.triangles) {
      const centre = [0, 1, 2].map(a => tri.reduce((sum, i) => sum + data.positions[i * 3 + a] / 3, 0));
      assert.ok(Math.abs(sampleTerrain(object, centre[0], centre[2]) - centre[1]) < 1e-5);
    }
  }
});

test('four normal rule 32 families retain all original structures and authored routes while joining both mountain feet', () => {
  const rows = [];
  for (const [family, seed, entrances, directions] of [['market', 0, 7, 84], ['terraces', 1, 5, 192], ['bridge', 2, 9, 216], ['cloister', 8, 10, 240]]) {
    const before = read(`rock-strata-normal-${seed}`), p = createSampleProject(scene, { seed, version: 32 }).project;
    assert.deepEqual(p.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o)), before.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o)));
    assert.equal(p.objects.length, before.objects.length);
    const design = p.metadata.design_rationale.spatial_design, joins = design.rock_mountains.checks.map(c => c.foot);
    assert.equal(joins.length, 2); assert.equal(design.rock_mountains.version, 2);
    assert.ok(joins.every(j => j.samples >= 10 && j.raisedVertices > 50 && j.beforeMaxDeficit > 5 && j.afterMaxDeficit <= 0.35));
    const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), checked = recheckSpatialStage(imported.objects, design);
    assert.ok(checked.passed, checked.issues.join('\n'));
    assert.equal(checked.buildingApproaches.filter(b => b.passed).length, entrances);
    assert.equal(checked.terrainJoins.walking.passedDirections, directions);
    assert.deepEqual(checked.sightlines.map(s => s.visibleSamples), before.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    fs.writeFileSync(`output/mountain-foot-normal-${seed}.json`, JSON.stringify(p));
    rows.push({ family, seed, objects: p.objects.length, mountains: 2, entrances, directions, joins });
  }
  fs.writeFileSync('output/mountain-foot-matrix.json', JSON.stringify({ passed: true, rule: 32, rows }, null, 2));
});

test('rule 31 still reproduces the previous saved mountain and landscape placements', () => {
  assert.deepEqual(createSampleProject(scene, { seed: 8, version: 31 }).project.objects, read('rock-strata-normal-8').objects);
});
