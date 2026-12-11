import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { landscapeFoundation, isLandscapeDetail } from '../src/core/terrainLandscapeFinish.js';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { terrainMeshData, sampleTerrain } from '../src/core/terrainSurface.js';
import { surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const read = name => JSON.parse(fs.readFileSync(fixture(`output/${name}.json`)));
const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };

test('rock foundation matches every actual soil edge vertex and has no invisible rectangular floor', () => {
  const p = read('mountain-ridge-normal-8'), soil = p.objects.find(o => o.id === 'sp_terrain_surround');
  const old = p.objects.find(o => o.id === 'sp_ground'), original = structuredClone(old);
  const rock = landscapeFoundation(old, soil), data = terrainMeshData(rock), soilData = terrainMeshData(soil);
  assert.deepEqual(old, original); assert.equal(rock.role, 'landform');
  const grid = soil.terrainProfile.surfaceGrid, top = soil.pos[1] - soil.size[1] / 2;
  for (let k = 0; k < grid.columns * grid.rows; k++) {
    assert.equal(data.positions[k * 3], soilData.positions[k * 3]);
    assert.equal(data.positions[k * 3 + 2], soilData.positions[k * 3 + 2]);
    assert.ok(Math.abs(data.positions[k * 3 + 1] + rock.pos[1] - top) < 1e-6);
  }
  const [x, z] = worldXZ(rock, rock.size[0] / 2, rock.size[2] / 2);
  assert.equal(surfaceTop(rock, x, z), null, 'old rectangular corner is absent in collision and rendering');
  for (const tri of data.triangles) {
    const c = [0, 1, 2].map(a => tri.reduce((sum, i) => sum + data.positions[i * 3 + a] / 3, 0));
    assert.ok(Math.abs(sampleTerrain(rock, c[0], c[2]) - c[1]) < 1e-5);
  }
});

test('four landscape families preserve designed structures, controller paths and authored eyes through import', () => {
  const rows = [];
  for (const [family, seed, entrances, directions] of [['market', 0, 7, 84], ['terraces', 1, 5, 192], ['bridge', 2, 9, 216], ['cloister', 8, 10, 240]]) {
    const before = read(`mountain-ridge-normal-${seed}`), p = createSampleProject(scene, { seed, version: 34 }).project;
    const keep = p => p.objects.filter(o => !['sp_ground', 'sp_void'].includes(o.id) && !isRockMountain(o) && !isOuterGardenModel(o) && !isLandscapeDetail(o));
    assert.deepEqual(keep(p), keep(before));
    const design = p.metadata.design_rationale.spatial_design, details = p.objects.filter(isLandscapeDetail);
    assert.ok(details.length >= 20 && details.length <= 100);
    assert.equal(details.length, design.landscape_finish.details);
    assert.ok(design.landscape_finish.checks.every(c => c.passed && c.samples === 25));
    assert.equal(p.objects.find(o => o.id === 'sp_ground').role, 'landform');
    const foundation = p.objects.find(o => o.id === 'sp_ground'), danger = p.objects.find(o => o.id === 'sp_void');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const y = surfaceTop(foundation, danger.pos[0] + sx * danger.size[0] / 2, danger.pos[2] + sz * danger.size[2] / 2);
      assert.ok(y > danger.pos[1] + danger.size[1] / 2, 'pit corners are inside real rock rather than a visible black rectangle');
    }
    assert.equal(design.rock_mountains.version, 4); assert.equal(design.rock_mountains.mountains, 2);
    assert.ok(design.rock_mountains.checks.every(c => c.foot.afterMaxDeficit <= 0.35));
    for (const m of p.objects.filter(isRockMountain)) {
      const old = before.objects.find(o => o.id === m.id);
      assert.equal(m.size[0], 48); assert.equal(m.size[2], 42);
      assert.equal(m.pos[1] + m.size[1] / 2, old.pos[1] + old.size[1] / 2);
    }
    const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), checked = recheckSpatialStage(imported.objects, design);
    assert.ok(checked.passed, checked.issues.join('\n'));
    assert.equal(checked.buildingApproaches.filter(b => b.passed).length, entrances);
    assert.equal(checked.terrainJoins.walking.passedDirections, directions);
    assert.deepEqual(checked.sightlines.map(s => s.visibleSamples), before.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    fs.writeFileSync(`output/landscape-finish-normal-${seed}.json`, JSON.stringify(p));
    rows.push({ family, seed, objects: p.objects.length, details: details.length, mountains: 2, entrances, directions });
  }
  fs.writeFileSync('output/landscape-finish-matrix.json', JSON.stringify({ passed: true, rule: 34, rows }, null, 2));
});

test('previous rule 33 retains its saved stage without changing its foundation or mountains', () => {
  assert.deepEqual(createSampleProject(scene, { seed: 8, version: 33 }).project.objects, read('mountain-ridge-normal-8').objects);
});
