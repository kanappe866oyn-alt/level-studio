import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mountainSettlementClearance } from '../src/core/mountainSettlementFit.js';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { isLandscapeDetail } from '../src/core/terrainLandscapeFinish.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const mountain = { id: 'mountain', role: 'landform', pos: [0, 5, 0], size: [20, 10, 20], rot: [0, 0, 0],
  terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, surfaceGrid: { columns: 2, rows: 2, heights: [0.01, 0.01, 1, 1] } } };
const obstacle = (x, y, z, size = [0.01, 1, 0.01]) => ({ id: 'protected', role: 'wall', pos: [x, y, z], size, rot: [0, 0, 0] });
const read = name => JSON.parse(fs.readFileSync(fixture(`output/${name}.json`)));

test('actual mountain faces allow an elevated floor above the low foot while excluding buried thin objects', () => {
  assert.equal(mountainSettlementClearance(mountain, [obstacle(0, 3, -8)], 0).passed, true);
  // No mountain vertex is inside this narrow footprint: point-only checks miss it.
  assert.equal(mountainSettlementClearance(mountain, [obstacle(0, 2, 0)], 0).passed, false);
  assert.equal(mountainSettlementClearance(mountain, [obstacle(0, 7, 0)], 0).passed, true);
  assert.equal(mountainSettlementClearance(mountain, [obstacle(11, 2, 0)], 0).passed, true);
  assert.equal(mountainSettlementClearance(mountain, [obstacle(10.2, 2, 0)], 0.7).passed, false);
});

test('clearance includes face edges, yawed terrain and vertical separation', () => {
  const yawed = { ...mountain, rot: [0, Math.PI / 2, 0], pos: [30, 5, 40] };
  assert.equal(mountainSettlementClearance(yawed, [obstacle(38, 7, 40)], 0).passed, false);
  assert.equal(mountainSettlementClearance(yawed, [obstacle(22, 7, 40)], 0).passed, true);
  assert.equal(mountainSettlementClearance(mountain, [obstacle(0, -2, 0)], 0).passed, true);
});

test('four generated families retain buildings, walking directions and authored views after moving mountain feet inward', () => {
  const rows = [];
  for (const seed of [0, 1, 2, 8]) {
    const before = read(`landscape-finish-normal-${seed}`), p = read(`mountain-settlement-normal-${seed}`);
    const keep = project => project.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o) && !isLandscapeDetail(o));
    assert.deepEqual(keep(p), keep(before));
    const design = p.metadata.design_rationale.spatial_design;
    assert.equal(design.variation.version, 35);
    assert.equal(design.rock_mountains.mountains, 2);
    assert.ok(design.rock_mountains.checks.every(c => c.settlementClearance.passed && c.foot.afterMaxDeficit <= 0.35));
    const previous = before.metadata.design_rationale.spatial_design.rock_mountains.checks;
    assert.ok(design.rock_mountains.checks.every((c, i) => c.sharedX >= previous[i].sharedX && c.sharedZ >= previous[i].sharedZ));
    assert.ok(design.rock_mountains.checks.some((c, i) => c.sharedX > previous[i].sharedX));
    const vegetation = p.objects.filter(o => isOuterGardenModel(o) || isLandscapeDetail(o));
    for (const m of p.objects.filter(isRockMountain)) {
      assert.ok(mountainSettlementClearance(m, vegetation, 0.15).passed, 'new trees, rocks and plants must not be buried in a mountain');
    }
    const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    const actual = recheckSpatialStage(imported.objects, design), old = recheckSpatialStage(before.objects, before.metadata.design_rationale.spatial_design);
    assert.ok(actual.passed, actual.issues.join('\n'));
    assert.deepEqual(actual.sightlines.map(s => s.visibleSamples), old.sightlines.map(s => s.visibleSamples));
    assert.equal(actual.terrainJoins.walking.passedDirections, old.terrainJoins.walking.passedDirections);
    assert.equal(actual.buildingApproaches.filter(b => b.passed).length, old.buildingApproaches.filter(b => b.passed).length);
    rows.push({ seed, objects: p.objects.length, directions: actual.terrainJoins.walking.passedDirections,
      entrances: actual.buildingApproaches.filter(b => b.passed).length,
      inwardShifts: design.rock_mountains.checks.map(c => c.inwardShift), mountains: design.rock_mountains.checks });
  }
  fs.writeFileSync('output/mountain-settlement-matrix.json', JSON.stringify({ passed: true, rule: 35, rows }, null, 2));
});

test('saved rule 34 still reproduces the original stage', () => {
  const replay = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed: 8, version: 34 }).project;
  assert.deepEqual(replay.objects, read('landscape-finish-normal-8').objects);
});
