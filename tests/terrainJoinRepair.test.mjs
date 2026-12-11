import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { repairTerrainJoins } from '../src/core/terrainJoinRepair.js';
import { terrainJoinMeasurements } from '../src/core/terrainJoins.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { surfaceTop } from '../src/core/spatialGeometry.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const project = JSON.parse(readFileSync(fixture('output/spatial-terrain-foundation.json')));
const design = project.metadata.design_rationale.spatial_design;
const prefabs = ASSETS.SEMANTIC_PREFABS;
const damaged = () => {
  const objects = structuredClone(project.objects);
  for (const id of ['entry', 'centre']) objects.find(o => o.id === `sp_area_${id}`).terrainProfile.portalWidth = 3;
  return objects;
};

test('repairs several landing mouths atomically, rechecks all routes and preserves unrelated edits', () => {
  const objects = damaged();
  const decoration = { id: 'authored_decoration', name: '手動の飾り', role: 'obstacle', pos: [180, 2, 180], size: [1, 1, 1], rot: [0, 0, 0] };
  objects.push(decoration);
  const snapshot = structuredClone(objects);
  assert.equal(recheckSpatialStage(objects, design).passed, false);
  const result = repairTerrainJoins(objects, design, prefabs);
  assert.equal(result.status, 'repaired');
  assert.deepEqual(new Set(result.changedIds), new Set(['sp_area_entry', 'sp_area_centre']));
  assert.equal(result.report.passed, true);
  assert.equal(result.report.routes, 3);
  assert.equal(result.report.terrainJoins.checkedSamples, 408);
  assert.ok(result.report.connections.every(c => c.forward && c.backward));
  assert.strictEqual(result.objects.at(-1), decoration);
  assert.deepEqual(objects, snapshot, 'source/history are never mutated');
  for (const original of objects) if (!result.changedIds.includes(original.id)) {
    const actual = result.objects.find(o => o.id === original.id);
    assert.deepEqual({ ...actual, pos: original.pos }, original, 'only grounded height may follow the landing');
    assert.equal(actual.pos[0], original.pos[0]); assert.equal(actual.pos[2], original.pos[2]);
    if (actual.pos[1] !== original.pos[1]) {
      assert.ok(result.changedIds.some(id => {
        const y = surfaceTop(result.objects.find(o => o.id === id), actual.pos[0], actual.pos[2]);
        return y !== null && Math.abs(actual.pos[1] - actual.size[1] / 2 + (actual.modelGrounding?.inset || 0) - y) < 1e-7;
      }), 'moved objects remain seated on a repaired floor');
    }
  }
  const restored = validateProjectImport(JSON.parse(JSON.stringify({ ...project, objects: result.objects })), prefabs, ASSETS.MODE_CONFIG);
  assert.equal(recheckSpatialStage(restored.objects, design).passed, true);
  const again = repairTerrainJoins(result.objects, design, prefabs);
  assert.equal(again.status, 'unchanged'); assert.strictEqual(again.objects, result.objects);
  writeFileSync(new URL('../output/terrain-join-repair-report.json', import.meta.url), JSON.stringify({
    changedIds: result.changedIds, report: result.report, samples: terrainJoinMeasurements(restored.objects, design.plan),
  }, null, 2));
});

test('rejects all landing changes if an unrelated route is blocked', () => {
  const objects = damaged();
  objects.push({ id: 'authored_blocker', name: '通路を塞ぐ壁', role: 'obstacle', pos: [0, 3, 14.5], size: [12, 6, 2], rot: [0, 0, 0] });
  const snapshot = structuredClone(objects), result = repairTerrainJoins(objects, design, prefabs);
  assert.equal(result.status, 'rejected'); assert.strictEqual(result.objects, objects);
  assert.deepEqual(result.changedIds, []); assert.equal(result.report.passed, false);
  assert.ok(result.report.connections.some(c => !c.passed));
  assert.deepEqual(objects, snapshot);
});

test('never moves a broken link or rewrites legacy terrain without landing metadata', () => {
  const objects = structuredClone(project.objects);
  objects.find(o => o.id === 'sp_link_0').pos[0] += 12;
  const result = repairTerrainJoins(objects, design, prefabs);
  assert.equal(result.status, 'rejected'); assert.strictEqual(result.objects, objects);
  const legacy = damaged();
  for (const o of legacy) if (o.terrainProfile) delete o.terrainProfile.portalWidth;
  const old = repairTerrainJoins(legacy, design, prefabs);
  assert.equal(old.status, 'rejected'); assert.strictEqual(old.objects, legacy);
});
