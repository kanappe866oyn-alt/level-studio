import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRockMountain, isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel, placeTerrainOuterGardens } from '../src/core/terrainOuterGardens.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { terrainMeshData, validateTerrainProfile, sampleTerrain } from '../src/core/terrainSurface.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };
const read = name => JSON.parse(fs.readFileSync(fixture(`output/${name}.json`)));
const fromProject = p => { const d = structuredClone(p.metadata.design_rationale), plan = d.spatial_design.plan;
  return { objects: p.objects, plan, design_rationale: d, areas: plan.areas.map(a => ({ ...a, x: a.gx * 16, y: a.level * 4, z: a.gz * 16 })) }; };

test('rock mountains reach the requested summit with a filled broad base, retaining terrain data through import', () => {
  const mountain = createRockMountain('sp_rock_mountain_0', -50, -50, 32, 28, -9.5, 23, -1);
  assert.ok(isRockMountain(mountain));
  assert.equal(isRockMountain({ ...mountain, customModelUrl: '/mine.glb' }), false);
  const data = terrainMeshData(mountain), heights = data.positions.filter((_v, i) => i % 3 === 1).map(y => y + mountain.pos[1]);
  assert.ok(Math.abs(Math.max(...heights) - 23) < 1e-8);
  assert.ok(Math.abs(Math.min(...heights) + 9.5) < 1e-8);
  assert.ok(data.indices.length > data.topIndexCount, 'closed sides and underside are exported');
  for (const triangle of data.triangles) {
    const centre = [0, 1, 2].map(axis => triangle.reduce((sum, k) => sum + data.positions[k * 3 + axis] / 3, 0));
    assert.ok(Math.abs(sampleTerrain(mountain, centre[0], centre[2]) - centre[1]) < 1e-6, 'rounded rendered rock and walking surface agree');
  }
  const p = { objects: [mountain], metadata: { game_mode: 'free' } };
  const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects[0].terrainProfile, mountain.terrainProfile);
  assert.ok(Math.abs(data.positions[0]) < mountain.size[0] / 2, 'rounded corner is inside rectangular bounds');
  const unrounded = { ...mountain.terrainProfile }; delete unrounded.rockMass;
  mountain.terrainProfile = unrounded;
  assert.notDeepEqual(terrainMeshData(mountain).positions, data.positions, 'changing the outline invalidates the geometry cache');
  assert.throws(() => validateTerrainProfile({ ...unrounded, rockMass: true, surfaceMaterial: 'grass' }));
});

test('mountain composition is deterministic and retains custom models with a colliding identifier', () => {
  const stage = fromProject(read('rock-woodland-normal-8')); stage.design_rationale.spatial_design.variation.version = 30;
  const before = structuredClone(stage), finished = placeTerrainOuterGardens(stage);
  assert.deepEqual(stage, before); assert.deepEqual(placeTerrainOuterGardens(finished), finished);
  const owned = finished.objects.find(isRockMountain), manual = { ...owned, customModelUrl: '/handmade.glb' };
  const result = placeTerrainOuterGardens({ ...stage, objects: [...stage.objects, manual] });
  assert.strictEqual(result.objects.find(o => o.id === manual.id), manual);
  assert.equal(result.objects.filter(o => o.id === manual.id).length, 1);
});

test('four normal families gain peaks above their roofs while preserving original structures, entrances, walking and sight samples', () => {
  const rows = [];
  for (const [family, seed, entrances, directions] of [['market', 0, 7, 84], ['terraces', 1, 5, 192], ['bridge', 2, 9, 216], ['cloister', 8, 10, 240]]) {
    const old = read(`rock-woodland-normal-${seed}`), p = createSampleProject(scene, { seed, version: 30 }).project;
    assert.deepEqual(p.objects.filter(o => !isOuterGardenModel(o) && !isRockMountain(o)), old.objects.filter(o => !isOuterGardenModel(o)));
    const design = p.metadata.design_rationale.spatial_design, mountains = p.objects.filter(isRockMountain);
    assert.equal(mountains.length, 2);
    const roof = Math.max(...p.objects.filter(o => o.role === 'building').map(o => o.pos[1] + o.size[1] / 2));
    for (const mountain of mountains) {
      const data = terrainMeshData(mountain), top = Math.max(...data.positions.filter((_v, i) => i % 3 === 1)) + mountain.pos[1];
      assert.ok(top > roof + 5, `${family}: mountain exceeds tallest house`);
    }
    assert.ok(design.rock_mountains.checks.every(c => c.sharedX >= 3 && c.sharedZ >= 3));
    const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), report = recheckSpatialStage(imported.objects, design);
    assert.ok(report.passed, report.issues.join('\n'));
    assert.equal(report.buildingApproaches.filter(b => b.passed).length, entrances);
    assert.equal(report.terrainJoins.walking.passedDirections, directions);
    assert.deepEqual(report.sightlines.map(s => s.visibleSamples), old.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    fs.writeFileSync(`output/rock-mountains-normal-${seed}.json`, JSON.stringify(p));
    rows.push({ family, seed, objects: p.objects.length, mountains: mountains.length, roof, peaks: design.rock_mountains.checks.map(c => c.summit),
      trees: design.outer_gardens.trees, rocks: design.outer_gardens.rocks, entrances, directions });
  }
  fs.writeFileSync('output/rock-mountains-matrix.json', JSON.stringify({ passed: true, rule: 30, rows }, null, 2));
});

test('rule 29 still reproduces the saved previous landscape exactly', () => {
  const p = createSampleProject(scene, { seed: 8, version: 29 }).project;
  assert.deepEqual(p.objects, read('rock-woodland-normal-8').objects);
  assert.equal(p.objects.some(isRockMountain), false);
});
