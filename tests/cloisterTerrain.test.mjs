import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

test('four families reproduce bounded designs and version 8 retains its saved three-stage ascent', () => {
  const families = new Set();
  for (let seed = 0; seed < 96; seed++) {
    const l = createProceduralTerrainLayout(seed);
    families.add(l.variation.family);
    assert.deepEqual(createProceduralTerrainLayout(seed), l);
    assert.deepEqual(validateSpatialPlan(l.plan), l.plan);
    assert.equal(l.variation.family === 'cloister', seed % 12 === 8);
    if (l.variation.family === 'cloister') {
      assert.equal(l.plan.areas.length, 16); assert.ok(l.plan.connections.length >= 18 && l.plan.connections.length <= 20);
      const buildings = l.plan.buildings.reduce((n,p) => n + (p.variants?.length ?? p.count ?? 1), 0);
      assert.ok(buildings >= 8 && buildings <= 10);
    }
  }
  assert.equal(families.size, 4);
  const p = JSON.parse(readFileSync(fixture('output/stair-terrace-browser.json')));
  const d = p.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(d.variation.seed, { version: d.variation.version }).plan, d.plan);
});

test('four orientations keep the 0/2/4/6m courtyard district, every designed portal direction and complete suspended frames after normalization', () => {
  const rotations = new Set();
  for (const seed of [8, 20, 32, 56]) {
    const l = createProceduralTerrainLayout(seed), s = buildSpatialStage(l.plan), world = createSpatialWorld(s.objects);
    rotations.add(l.variation.rotation);
    for (const [upperId, lowerId, y] of [['west_upper', 'west_lane', 2], ['east_upper', 'east_lane', 2], ['sky_gallery', 'court', 0]]) {
      const upper = s.areas.find(a => a.id === upperId), lower = s.areas.find(a => a.id === lowerId);
      assert.equal(world.floor(lower.x, lower.z, y), y);
      assert.equal(world.floor(upper.x, upper.z, 6), 6);
      assert.equal(s.objects.filter(o => o.id.startsWith(`sp_area_${upperId}_support_area_`)).length, 18);
    }
    assert.deepEqual([...new Set(s.areas.map(a => a.y))].sort((a,b)=>a-b), [0,2,4,6]);
    const r = inspectSpatialStage(s);
    assert.deepEqual(r.issues, []);
    assert.equal(r.independentRoutes, 3);
    assert.equal(r.terrainJoins.walking.passedDirections, l.plan.connections.length * 12);
    assert.ok(r.buildingApproaches.length >= 8 && r.buildingApproaches.length <= 10);
    assert.ok(r.buildingApproaches.every(b => b.passed));
    assert.ok(inspectConnectionWalking(s).every(c => c.forward && c.backward));
    assert.equal(recheckSpatialStage(validateObjects(s.objects), s.design_rationale.spatial_design).passed, true);
  }
  assert.equal(rotations.size, 4);
});

test('a disconnected upper tower is detected even when the three lower entry-to-goal routes remain', () => {
  const s = buildSpatialStage(createProceduralTerrainLayout(8).plan);
  const objects = s.objects.filter(o => o.id !== 'sp_area_west_tower');
  const r = recheckSpatialStage(objects, s.design_rationale.spatial_design);
  assert.equal(r.passed, false);
  assert.equal(r.routes, 3);
  assert.equal(r.supports.find(a => a.id === 'west_tower').passed, false);
});
