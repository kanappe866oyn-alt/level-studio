import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectTerrainPortalWalking } from '../src/core/terrainPortalWalking.js';
import { inspectTerrainJoins } from '../src/core/terrainJoins.js';
import { inspectConnectionWalking, buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { rotateTerrainPlan } from '../tools/lib/terrainLayoutCases.mjs';
import { repairTerrainJoins } from '../src/core/terrainJoinRepair.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const project = JSON.parse(readFileSync(fixture('output/spatial-terrain-foundation.json')));
const design = project.metadata.design_rationale.spatial_design;

test('the shipped finished terrain passes 144 controller directions across left, centre and right portal lanes', () => {
  const rows = inspectTerrainPortalWalking(project.objects, design.plan);
  assert.equal(rows.length, 72);
  assert.ok(rows.every(r => r.forward && r.backward));
  assert.deepEqual(new Set(rows.map(r => r.lane)), new Set([-1, 0, 1]));
  const report = inspectTerrainJoins(project.objects, design.plan);
  assert.equal(report.walking.checkedDirections, 144);
  assert.equal(report.walking.passedDirections, 144);
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.repairableAreas, []);
});

test('off-centre obstructions and low headroom fail even when the centre and floor seam pass', () => {
  for (const [x, y, height] of [[2.2, 1.5, 3], [-2.2, 1.65, 0.3]]) {
    const objects = [...project.objects, { id: 'edited_portal_obstruction', name: '入口脇の障害物', role: 'wall',
      pos: [x, y, 17], size: [0.5, height, 0.4], rot: [0, 0, 0] }];
    assert.ok(inspectConnectionWalking({ objects, areas: design.plan.areas.map(a => ({ ...a, x: a.gx * 16, y: a.level * 4, z: a.gz * 16 })), connections: design.plan.connections })
      .every(c => c.forward && c.backward), 'centre paths still pass');
    const report = inspectTerrainJoins(objects, design.plan);
    assert.ok(report.maxJoinError < 1e-7, 'height-only seam check cannot detect the obstruction');
    assert.ok(report.walking.passedDirections < 144);
    assert.ok(report.walking.failures.some(r => r.area === 'entry' && r.lane !== 0));
    assert.ok(report.issues.some(s => s.includes('左右・中央')));
    assert.ok(report.locations.some(l => l.objectId === 'sp_link_0'));
    assert.deepEqual(report.repairableAreas, [], 'no irrelevant flattening action is offered');
    assert.equal(recheckSpatialStage(objects, design).passed, false);
    const repair = repairTerrainJoins(objects, design, ASSETS.SEMANTIC_PREFABS);
    assert.notEqual(repair.status, 'repaired'); assert.strictEqual(repair.objects, objects);
  }
});

test('portal lanes follow flared ramps and stairs in four orientations and preserve legacy opt-out', () => {
  for (const traversal of ['ramp', 'stairs']) for (let turn = 0; turn < 4; turn++) {
    const p = createTerrainSpatialPlan();
    p.areas = p.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
    for (const a of p.areas) { a.gz = a.id === 'entry' ? 1.5 : a.id === 'goal' ? -1.5 : 0; a.level = a.id === 'goal' ? 1 : 0; a.width = a.depth = 10; }
    p.connections = [{ from: 'entry', to: 'centre', width: 3, flare: 1, enclosure: 'open' },
      { from: 'centre', to: 'goal', width: 3, flare: 1, curve: 1.5, enclosure: 'open', traversal }];
    p.requirements = { minimumRoutes: 1, sightlines: [] };
    const stage = buildSpatialStage(rotateTerrainPlan(p, turn));
    const rows = inspectTerrainPortalWalking(stage.objects, stage.plan);
    assert.equal(rows.length * 2, 24);
    assert.ok(rows.every(r => r.forward && r.backward), JSON.stringify({ traversal, turn, failures: rows.filter(r => !r.forward || !r.backward) }));
  }
  const legacy = structuredClone(project.objects);
  for (const o of legacy) if (o.terrainProfile) delete o.terrainProfile.portalWidth;
  assert.deepEqual(inspectTerrainPortalWalking(legacy, design.plan), []);
});
