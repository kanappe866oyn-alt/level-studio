import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { terrainJoinMeasurements } from '../tools/lib/terrainJoinMeasurements.mjs';
import { createSettlementTerrainPlan, createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { terrainMeshData, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const stage = buildSpatialStage(createSettlementTerrainPlan());
const check = (objects, plan) => {
  const rows = terrainJoinMeasurements(objects, plan);
  assert.equal(rows.length, plan.connections.length * 34);
  for (const r of rows) {
    assert.notEqual(r.height, null, `${r.area}: floor across portal`);
    assert.notEqual(r.linkHeight, null, `${r.from}:${r.to}: link across portal`);
    assert.ok(Math.abs(r.extraLip) < 1e-7 && Math.abs(r.joinError) < 1e-7, JSON.stringify(r));
  }
};

test('full portal widths meet the original floor height while intentional first stair risers remain intact', () => {
  const old = JSON.parse(readFileSync(fixture('output/spatial-terrain-before-landing-aprons.json')));
  const before = terrainJoinMeasurements(old.objects, old.metadata.design_rationale.spatial_design.plan);
  assert.ok(Math.max(...before.map(r => r.extraLip || 0)) > 0.15, 'reproduces the off-centre lip');
  check(stage.objects, stage.plan);
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const floor = stage.objects.find(o => o.id === 'sp_area_entry'), data = terrainMeshData(floor);
  assert.ok(data.triangles.some(t => t.some(k => data.positions[k * 3 + 1] < floor.size[1] / 2 - 0.001)), 'relief remains outside the reserved landing');
});

test('narrow, flared and maximum-width mouths remain flush in four orientations', () => {
  for (const [size, width, flare] of [[8, 3, 0], [10, 4, 0.75], [12, 5, 1]]) for (let turn = 0; turn < 4; turn++) {
    const p = createTerrainSpatialPlan();
    p.areas = p.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
    for (const a of p.areas) { a.gz = a.id === 'entry' ? 1.5 : a.id === 'goal' ? -1.5 : 0; a.level = a.id === 'goal' ? 1 : 0; a.width = a.depth = size; }
    for (let i = 0; i < turn; i++) for (const a of p.areas) [a.gx, a.gz] = [-a.gz || 0, a.gx || 0];
    p.connections = [{ from: 'entry', to: 'centre', width, flare, enclosure: 'open' }, { from: 'centre', to: 'goal', width, flare, enclosure: 'open', traversal: 'ramp' }];
    p.requirements = { minimumRoutes: 1, sightlines: [] };
    const built = buildSpatialStage(p); check(built.objects, built.plan);
    assert.ok(inspectConnectionWalking(built).every(c => c.forward && c.backward));
  }
});

test('landing settings survive save and normalization, invalidate edited meshes and keep legacy terrain unchanged', () => {
  const floor = structuredClone(stage.objects.find(o => o.id === 'sp_area_entry'));
  const before = terrainMeshData(floor); floor.terrainProfile.portalWidth = 3;
  assert.notStrictEqual(terrainMeshData(floor), before);
  assert.throws(() => validateTerrainProfile({ ...floor.terrainProfile, portalWidth: 15 }), /平坦幅/);
  const old = JSON.parse(readFileSync(fixture('output/spatial-terrain-before-landing-aprons.json'))).objects.find(o => o.id === floor.id);
  const legacy = structuredClone(floor); legacy.terrainProfile = old.terrainProfile;
  assert.deepEqual(terrainMeshData(legacy).positions, terrainMeshData(old).positions);
  const objects = validateObjects(stage.objects), project = { objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const restored = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  check(restored.objects, stage.plan);
  assert.ok(recheckSpatialStage(restored.objects, stage.design_rationale.spatial_design).passed);
  const edited = structuredClone(stage);
  edited.objects.find(o => o.id === 'sp_area_entry').terrainProfile.portalWidth = 3;
  assert.ok(inspectSpatialStage(edited).issues.some(s => s.includes('接続口')));
  const editedReport = recheckSpatialStage(edited.objects, edited.design_rationale.spatial_design);
  assert.equal(editedReport.passed, false); assert.ok(editedReport.locations.some(l => l.id.startsWith('terrain-join:')));
});
