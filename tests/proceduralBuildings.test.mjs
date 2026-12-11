import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { varyBuildingRows } from '../src/core/proceduralBuildings.js';
import { buildSpatialStage, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { buildingKit } from '../src/core/buildingKit.js';

const count = p => p.variants?.length ?? p.count ?? 1;

test('96 seeded neighbourhoods reproduce native mixed rows within the ten-house budget without mutating older plans', () => {
  const signatures = new Set(), totals = new Set(), variants = new Set();
  for (let seed = 0; seed < 96; seed++) {
    const old = createProceduralTerrainLayout(seed, { version: 4 }).plan, snapshot = structuredClone(old);
    const plan = createProceduralTerrainLayout(seed, { version: 5 }).plan;
    assert.deepEqual(varyBuildingRows(old, seed), plan);
    assert.deepEqual(old, snapshot);
    assert.deepEqual(createProceduralTerrainLayout(seed, { version: 5 }).plan, plan);
    assert.deepEqual(plan.areas, old.areas); assert.deepEqual(plan.connections, old.connections);
    const total = plan.buildings.reduce((n, p) => n + count(p), 0);
    assert.ok(total <= 10); assert.ok(total >= old.buildings.reduce((n, p) => n + count(p), 0));
    for (const p of plan.buildings) {
      assert.ok(count(p) >= count(old.buildings.find(b => b.id === p.id)));
      for (const variant of p.variants || [p.variant]) variants.add(variant);
    }
    totals.add(total); signatures.add(JSON.stringify(plan.buildings.map(p => p.variants || [p.variant])));
  }
  assert.ok(signatures.size >= 20); assert.ok(totals.size >= 4); assert.deepEqual([...variants].sort(), [1, 2, 3]);
});

test('the ten-house layout reserves full native footprints and reaches every registered entrance; moving a model is detected', () => {
  const stage = buildSpatialStage(createProceduralTerrainLayout(1059161516, { version: 5 }).plan), report = inspectSpatialStage(stage);
  assert.deepEqual(report.issues, []); assert.equal(report.buildingApproaches.length, 10);
  const models = stage.objects.filter(o => o.buildingPlacement);
  assert.equal(models.length, 10);
  for (const model of models) assert.deepEqual(model.size, buildingKit(model.variant).size);
  const model = models.find(o => o.id.includes('unit_3'));
  assert.ok(model, 'a real three-house shared forecourt');
  const broken = { ...stage, objects: stage.objects.map(o => o.id === model.id ? { ...o, pos: [o.pos[0] + 0.5, o.pos[1], o.pos[2]] } : o) };
  assert.ok(inspectBuildingApproaches(broken).some(r => !r.passed && r.reason.includes('寸法・向き・位置')));
});

test('saved version 4 retains its original building choices and plans without plots stay untouched', () => {
  const saved = JSON.parse(readFileSync(fixture('output/path-screens-browser.json')));
  const d = saved.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(d.variation.seed, { version: d.variation.version }).plan, d.plan);
  const empty = { buildings: [] }; assert.strictEqual(varyBuildingRows(empty, 1), empty);
});
