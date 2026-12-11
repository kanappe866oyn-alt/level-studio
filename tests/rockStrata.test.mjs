import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { createRockMountain, isRockMountain } from '../src/core/terrainRockMountains.js';
import { finishRockStrataGeometry, rockStrataColors } from '../src/core/rockStrataGeometry.js';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const read = name => JSON.parse(fs.readFileSync(fixture(`output/${name}.json`)));
const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };

test('rock facets retain every physical triangle, export finite unit normals, and preserve colored crevices', () => {
  const object = createRockMountain('sp_rock_mountain_0', -50, -50, 32, 28, -9.5, 23, -1, true);
  const data = terrainMeshData(object), colors = rockStrataColors(data, object), geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3)); geometry.setIndex(data.indices); geometry.computeVertexNormals();
  const finished = finishRockStrataGeometry(geometry, object);
  assert.equal(finished.index, null); assert.equal(finished.attributes.position.count, data.indices.length);
  for (let i = 0; i < data.indices.length; i++) for (let a = 0; a < 3; a++) {
    assert.ok(Math.abs(finished.attributes.position.array[i * 3 + a] - data.positions[data.indices[i] * 3 + a]) < 1e-5);
    assert.ok(Math.abs(finished.attributes.color.array[i * 3 + a] - colors[data.indices[i] * 3 + a]) < 1e-6);
  }
  const normals = finished.attributes.normal.array;
  for (let i = 0; i < normals.length; i += 3) assert.ok(Math.abs(Math.hypot(...normals.slice(i, i + 3)) - 1) < 1e-5);
  assert.ok(new Set(colors.map(v => v.toFixed(3))).size > 80, 'tone varies across strata and crevices');
  for (const tri of data.triangles) {
    const centre = [0, 1, 2].map(a => tri.reduce((sum, i) => sum + data.positions[i * 3 + a] / 3, 0));
    assert.ok(Math.abs(sampleTerrain(object, centre[0], centre[2]) - centre[1]) < 1e-5);
  }
  assert.deepEqual(validateTerrainProfile(object.terrainProfile), object.terrainProfile);
  assert.throws(() => validateTerrainProfile({ ...object.terrainProfile, rockMass: false }));
  object.terrainProfile = { ...object.terrainProfile, rockStrata: false };
  assert.throws(() => terrainMeshData(object), 'cached geometry still validates a changed strata flag');
  finished.dispose();
});

test('four normal rule 31 families keep structures, route access and authored eye samples with faceted peaks', () => {
  const rows = [];
  for (const [family, seed, entrances, directions] of [['market', 0, 7, 84], ['terraces', 1, 5, 192], ['bridge', 2, 9, 216], ['cloister', 8, 10, 240]]) {
    const before = read(`rock-mountains-normal-${seed}`), p = createSampleProject(scene, { seed, version: 31 }).project;
    assert.deepEqual(p.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o)), before.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o)));
    assert.equal(p.objects.length, before.objects.length);
    assert.equal(p.objects.filter(o => o.terrainProfile?.rockStrata).length, 2);
    const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), design = p.metadata.design_rationale.spatial_design;
    const checked = recheckSpatialStage(imported.objects, design);
    assert.ok(checked.passed, checked.issues.join('\n'));
    assert.equal(checked.buildingApproaches.filter(b => b.passed).length, entrances);
    assert.equal(checked.terrainJoins.walking.passedDirections, directions);
    assert.deepEqual(checked.sightlines.map(s => s.visibleSamples), before.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    fs.writeFileSync(`output/rock-strata-normal-${seed}.json`, JSON.stringify(p));
    rows.push({ family, seed, objects: p.objects.length, mountains: 2, entrances, directions });
  }
  fs.writeFileSync('output/rock-strata-matrix.json', JSON.stringify({ passed: true, rule: 31, rows }, null, 2));
});

test('previous rule 30 retains its saved smooth mountain geometry and object placement', () => {
  const p = createSampleProject(scene, { seed: 8, version: 30 }).project;
  assert.deepEqual(p.objects, read('rock-mountains-normal-8').objects);
});
