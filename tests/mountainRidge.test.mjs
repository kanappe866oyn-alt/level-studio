import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRockMountain, isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { terrainMeshData, sampleTerrain } from '../src/core/terrainSurface.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const read = name => JSON.parse(fs.readFileSync(fixture(`output/${name}.json`)));
const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };

test('tapered ridges narrow the upper silhouette while retaining summit and collision triangles', () => {
  const old = createRockMountain('sp_rock_mountain_0', -50, -50, 32, 28, -9.5, 23, -1, true);
  const ridge = createRockMountain('sp_rock_mountain_0', -50, -50, 32, 28, -9.5, 23, -1, true, true);
  const count = (o, level) => o.terrainProfile.surfaceGrid.heights.filter(h => h >= level).length;
  assert.ok(count(ridge, 0.75) < count(old, 0.75) * 0.35);
  assert.ok(count(ridge, 0.25) > count(ridge, 0.75) * 5);
  assert.equal(Math.max(...ridge.terrainProfile.surfaceGrid.heights), 1);
  assert.deepEqual(ridge.pos, old.pos); assert.deepEqual(ridge.size, old.size);
  const data = terrainMeshData(ridge);
  for (const tri of data.triangles) {
    const c = [0, 1, 2].map(a => tri.reduce((sum, i) => sum + data.positions[i * 3 + a] / 3, 0));
    assert.ok(Math.abs(sampleTerrain(ridge, c[0], c[2]) - c[1]) < 1e-5);
  }
});

test('four rule 33 families preserve original structures, exact authored eyes and controller routes', () => {
  const rows = [];
  for (const [family, seed, entrances, directions] of [['market', 0, 7, 84], ['terraces', 1, 5, 192], ['bridge', 2, 9, 216], ['cloister', 8, 10, 240]]) {
    const before = read(`mountain-foot-normal-${seed}`), p = createSampleProject(scene, { seed, version: 33 }).project;
    const keep = p => p.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o));
    assert.deepEqual(keep(p), keep(before)); assert.equal(p.objects.length, before.objects.length);
    const design = p.metadata.design_rationale.spatial_design, mountains = p.objects.filter(isRockMountain);
    assert.equal(mountains.length, 2); assert.equal(design.rock_mountains.version, 3);
    assert.ok(design.rock_mountains.checks.every(c => c.foot.samples >= 10 && c.foot.afterMaxDeficit <= 0.35));
    for (const mountain of mountains) {
      const old = before.objects.find(o => o.id === mountain.id);
      assert.deepEqual(mountain.pos, old.pos); assert.deepEqual(mountain.size, old.size);
      assert.ok(mountain.terrainProfile.surfaceGrid.heights.filter(h => h >= 0.75).length < old.terrainProfile.surfaceGrid.heights.filter(h => h >= 0.75).length * 0.35);
    }
    const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), checked = recheckSpatialStage(imported.objects, design);
    assert.ok(checked.passed, checked.issues.join('\n'));
    assert.equal(checked.buildingApproaches.filter(b => b.passed).length, entrances);
    assert.equal(checked.terrainJoins.walking.passedDirections, directions);
    assert.deepEqual(checked.sightlines.map(s => s.visibleSamples), before.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    fs.writeFileSync(`output/mountain-ridge-normal-${seed}.json`, JSON.stringify(p));
    rows.push({ family, seed, objects: p.objects.length, mountains: 2, entrances, directions, joins: design.rock_mountains.checks.map(c => c.foot) });
  }
  fs.writeFileSync('output/mountain-ridge-matrix.json', JSON.stringify({ passed: true, rule: 33, rows }, null, 2));
});

test('rule 32 replays the previous saved terrain and mountain feet exactly', () => {
  assert.deepEqual(createSampleProject(scene, { seed: 8, version: 32 }).project.objects, read('mountain-foot-normal-8').objects);
});
