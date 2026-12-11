import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { TERRAIN_VERSION } from '../src/core/terrainRecipe.js';
import { buildSpatialStage, finishSpatialStageWithReport, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

function bridges(plan) {
  return plan.connections.filter(removed => {
    const seen = new Set([removed.from]);
    for (let i = 0; i < plan.areas.length; i++) for (const c of plan.connections) {
      if (c === removed) continue;
      if (seen.has(c.from)) seen.add(c.to);
      if (seen.has(c.to)) seen.add(c.from);
    }
    return !seen.has(removed.to);
  });
}

test('all new layouts let every area leave by a second route; legacy residential branch is preserved by version', () => {
  for (let seed = 0; seed < 96; seed++) assert.deepEqual(bridges(createProceduralTerrainLayout(seed).plan), [], `seed ${seed}`);
  assert.equal(bridges(createProceduralTerrainLayout(2, { version: 1 }).plan).length, 3);
  const saved = JSON.parse(readFileSync(fixture('output/procedural-terrain-browser-c.json')));
  const design = saved.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(design.variation.seed, { version: design.variation.version }).plan, design.plan);
  // Newer-than-known rules are refused; the latest and every older rule stay readable.
  assert.throws(() => createProceduralTerrainLayout(2, { version: TERRAIN_VERSION + 1 }), /未対応/);
  for (const version of [TERRAIN_VERSION, TERRAIN_VERSION - 1, 1]) assert.doesNotThrow(() => createProceduralTerrainLayout(2, { version }));
});

test('residential return street and ramp retain controller walking through normalization and detect a blocked return', () => {
  const { plan, variation } = createProceduralTerrainLayout(2, { version: 2 });
  const { stage, report } = finishSpatialStageWithReport(buildSpatialStage(plan));
  assert.equal(variation.version, 2);
  assert.deepEqual(report.issues, []);
  assert.equal(report.buildingApproaches.length, 8);
  assert.equal(report.terrainJoins.walking.passedDirections, 168);
  const objects = validateObjects(stage.objects), design = stage.design_rationale.spatial_design;
  assert.equal(recheckSpatialStage(objects, design).passed, true);
  const returnLink = stage.connections.find(c => c.from === 'west_return' && c.to === 'high_n');
  const a = stage.areas.find(a => a.id === returnLink.from), b = stage.areas.find(a => a.id === returnLink.to);
  const blocked = [...objects, { id: 'blocked_return', name: '回遊路の障害物', role: 'wall', pos: [(a.x + b.x) / 2, 4, (a.z + b.z) / 2], size: [8, 8, 8], rot: [0, 0, 0] }];
  const walking = inspectConnectionWalking({ ...stage, objects: blocked });
  const row = walking.find(c => c.from === returnLink.from && c.to === returnLink.to);
  assert.equal(row.forward && row.backward, false);
  assert.equal(recheckSpatialStage(blocked, design).passed, false);
});
