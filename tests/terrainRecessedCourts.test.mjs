import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { buildSpatialStage, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld, surfaceTop } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { inspectTerrainJoins } from '../src/core/terrainJoins.js';
import { validateObjects } from '../src/core/rules.js';

test('recessed terrain courts share flat seams and paving, exclude their corners, and keep walking inside real boundaries', () => {
  for (const seed of [0, 1, 2]) {
    const stage = buildSpatialStage(createProceduralTerrainLayout(seed).plan);
    assert.deepEqual(inspectSpatialStage(stage).issues, []);
    const objects = validateObjects(stage.objects), world = createSpatialWorld(objects);
    const courts = stage.areas.filter(a => a.footprint === 'inset-corners');
    assert.ok(courts.length);
    for (const a of courts) {
      const parts = objects.filter(o => [`sp_area_${a.id}`, `sp_area_${a.id}_floor_north`, `sp_area_${a.id}_floor_south`].includes(o.id));
      assert.equal(parts.length, 3);
      const paving = a.enclosure === 'walled' ? 'brick-paving' : 'setts';
      assert.ok(parts.every(p => p.terrainProfile.relief === 0 && p.terrainProfile.surfaceMaterial === paving && p.color === parts[0].color));
      const floor = createSpatialWorld(parts);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        assert.equal(floor.heights(a.x + sx * (a.width / 2 - 0.1), a.z + sz * (a.depth / 2 - 0.1)).length, 0);
        let state = { x: a.x, y: a.y, z: a.z, vy: 0 };
        for (let i = 0; i < 230; i++) state = advanceWalker(world, state, sx * 0.035, sz * 0.035, 0.01);
        assert.ok(parts.some(p => { const y = surfaceTop(p, state.x, state.z); return y !== null && Math.abs(y - state.y) < 0.05; }), `${seed}:${a.id}: corner boundary`);
      }
      for (const side of [-1, 1]) {
        const z = a.z + side * (a.depth / 2 - 1.5);
        for (const delta of [-0.001, 0, 0.001]) assert.ok(Math.abs(floor.floor(a.x, z + delta, a.y) - a.y) < 1e-8);
      }
    }
  }
});

test('an outer court piece participates in portal checks and missing or raised pieces fail; version 2 stays reproducible', () => {
  const seed = 1059161516, stage = buildSpatialStage(createProceduralTerrainLayout(seed, { version: 8 }).plan);
  const id = 'sp_area_centre_floor_north';
  assert.ok(stage.objects.some(o => o.id === id), 'the fault fixture must contain the floor being removed');
  assert.deepEqual(inspectTerrainJoins(stage.objects, stage.plan).issues, []);
  for (const objects of [stage.objects.filter(o => o.id !== id), stage.objects.map(o => o.id === id ? { ...o, pos: [o.pos[0], o.pos[1] + 0.2, o.pos[2]] } : o)]) {
    const report = inspectTerrainJoins(objects, stage.plan);
    assert.ok(report.issues.length);
    assert.ok(report.locations.some(l => l.from === 'centre' || l.to === 'centre'));
  }
  const saved = JSON.parse(readFileSync(fixture('output/residential-loop-browser.json')));
  const design = saved.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(seed, { version: design.variation.version }).plan, design.plan);
});
