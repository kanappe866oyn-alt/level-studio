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

test('version 8 inserts a central half-height landing without altering the older seed rules or other families', () => {
  for (let seed = 0; seed < 96; seed++) {
    const old = createProceduralTerrainLayout(seed, { version: 7 }), current = createProceduralTerrainLayout(seed, { version: 8 });
    assert.deepEqual(validateSpatialPlan(current.plan), current.plan);
    if (old.variation.family !== 'bridge') { assert.deepEqual(current.plan, old.plan); continue; }
    assert.equal(current.plan.areas.length, old.plan.areas.length + 1);
    assert.equal(current.plan.connections.length, old.plan.connections.length + 1);
    assert.equal(current.plan.areas.find(a => a.id === 'central_landing').level, 0.5);
    assert.equal(current.plan.connections.filter(c => c.from === 'central_landing' || c.to === 'central_landing').length, 2);
    const a = old.plan.areas.find(a => a.id === 'centre'), b = old.plan.areas.find(a => a.id === 'goal');
    const end = current.plan.areas.find(a => a.id === 'goal');
    assert.ok(Math.abs(Math.hypot(end.gx - a.gx, end.gz - a.gz) * 16 - Math.hypot(b.gx - a.gx, b.gz - a.gz) * 16 - 8) < 1e-8);
  }
  const p = JSON.parse(readFileSync(fixture('output/street-hierarchy-browser.json')));
  const d = p.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(d.variation.seed, { version: d.variation.version }).plan, d.plan);
});

test('two central stairs and their usable landing retain upper and lower routes in four orientations and survive normalization', () => {
  const rotations = new Set();
  for (const seed of [2, 8, 20, 26]) {
    const l = createProceduralTerrainLayout(seed, { version: 8 }), s = buildSpatialStage(l.plan), world = createSpatialWorld(s.objects);
    rotations.add(l.variation.rotation);
    const landing = s.areas.find(a => a.id === 'central_landing');
    for (const dx of [-2, 0, 2]) for (const dz of [-2, 0, 2]) assert.ok(Math.abs(world.floor(landing.x + dx, landing.z + dz, 2) - 2) < 0.05);
    for (const id of ['sky_court', 'sky_junction']) {
      const a = s.areas.find(a => a.id === id);
      assert.equal(world.floor(a.x, a.z, 0), 0);
      assert.equal(world.floor(a.x, a.z, 4), 4);
    }
    const report = inspectSpatialStage(s);
    assert.deepEqual(report.issues, []);
    assert.equal(report.independentRoutes, 3);
    assert.equal(report.terrainJoins.walking.passedDirections, 216);
    assert.ok(inspectConnectionWalking(s).every(c => c.forward && c.backward));
    assert.equal(recheckSpatialStage(validateObjects(s.objects), s.design_rationale.spatial_design).passed, true);
  }
  assert.equal(rotations.size, 4);
});

test('deleting the intermediate landing is detected even when another entry-to-goal route remains', () => {
  const s = buildSpatialStage(createProceduralTerrainLayout(2, { version: 8 }).plan);
  const report = recheckSpatialStage(s.objects.filter(o => o.id !== 'sp_area_central_landing'), s.design_rationale.spatial_design);
  assert.equal(report.passed, false);
  assert.equal(report.supports.find(a => a.id === 'central_landing').passed, false);
  assert.ok(report.routes >= 2);
});
