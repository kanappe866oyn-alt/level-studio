import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { withStreetHierarchy } from '../src/core/streetHierarchyPlan.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateObjects } from '../src/core/rules.js';

test('street hierarchy reproduces 96 plans with broader main routes and row entrances while retaining saved version 6', () => {
  for (let seed = 0; seed < 96; seed++) {
    const old = createProceduralTerrainLayout(seed, { version: 6 }).plan, before = structuredClone(old);
    const plan = createProceduralTerrainLayout(seed, { version: 7 }).plan;
    assert.deepEqual(withStreetHierarchy(old), plan);
    assert.deepEqual(validateSpatialPlan(plan), plan);
    assert.deepEqual(old, before);
    assert.deepEqual(plan.areas, old.areas);
    assert.equal(plan.connections.length, old.connections.length);
    assert.ok(plan.connections.some(c => c.width === 5));
    assert.ok(plan.connections.some(c => c.width < 5));
    for (const p of plan.buildings) if ((p.variants?.length ?? p.count ?? 1) > 1) {
      assert.equal(p.approachWidth, 5); assert.equal(p.forecourtWidth, 8);
    }
  }
  const p = JSON.parse(readFileSync(fixture('output/covered-streets-browser.json')));
  const d = p.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(d.variation.seed, { version: d.variation.version }).plan, d.plan);
});

test('wide building aprons allow three controller lanes both ways in four orientations after normalization', () => {
  const rotations = new Set();
  for (const seed of [2, 8, 20, 26]) {
    const l = createProceduralTerrainLayout(seed, { version: 7 }), s = buildSpatialStage(l.plan), objects = validateObjects(s.objects);
    rotations.add(l.variation.rotation);
    const world = createSpatialWorld(objects);
    assert.equal(recheckSpatialStage(objects, s.design_rationale.spatial_design).passed, true);
    for (const plot of s.plan.buildings.filter(p => p.approachWidth)) {
      const path = objects.find(o => o.id === `sp_build_${plot.id}_approach`), area = s.areas.find(a => a.id === plot.from);
      assert.equal(path.size[0], 8);
      assert.deepEqual(path.terrainProfile.widthScale, [1, 5 / 8]);
      for (const lane of [-1, 0, 1]) {
        const points = [worldXZ(path, lane * (5 / 2 - 0.7), path.size[2] / 2 + 0.8),
          worldXZ(path, lane * (5 / 2 - 0.7), path.size[2] / 2),
          worldXZ(path, lane * (8 / 2 - 0.7), -path.size[2] / 2),
          worldXZ(path, lane * (8 / 2 - 0.7), -path.size[2] / 2 - 0.8)];
        // Turn at the two portal planes rather than cutting diagonally across
        // the narrow entrance's boundary before reaching its wider section.
        for (const route of [points, [...points].reverse()]) {
          const start = route[0];
          let state = { x: start[0], z: start[1], y: world.floor(start[0], start[1], area.y), vy: 0 };
          assert.ok(Number.isFinite(state.y));
          for (let j = 1; j < route.length; j++) {
            const from = route[j - 1], to = route[j], steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.06);
            for (let i = 1; i <= steps; i++) state = advanceWalker(world, state, (to[0] - from[0]) / steps, (to[1] - from[1]) / steps, 1 / 120);
            assert.ok(Math.hypot(state.x - to[0], state.z - to[1]) < 0.04, `${seed}:${plot.id}:${lane}:${j}`);
          }
          assert.ok(Math.abs(state.y - area.y) < 0.05);
        }
      }
    }
  }
  assert.equal(rotations.size, 4);
});

test('invalid or oversized building apron widths fail validation instead of narrowing on import', () => {
  const plan = createProceduralTerrainLayout(2, { version: 7 }).plan;
  for (const [key, value] of [['approachWidth', 2], ['approachWidth', 6], ['forecourtWidth', 4], ['forecourtWidth', 9]]) {
    const p = structuredClone(plan); p.buildings[0][key] = value;
    assert.throws(() => validateSpatialPlan(p));
  }
  const p = structuredClone(plan);
  Object.assign(p.buildings[0], { variant: 2, count: 1, variants: [2], forecourtWidth: 8 });
  assert.throws(() => validateSpatialPlan(p), /入口/);
});
