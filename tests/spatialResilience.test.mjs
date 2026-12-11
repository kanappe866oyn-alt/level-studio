import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSpatialResilience } from '../src/core/spatialResilience.js';
import { readFileSync } from 'node:fs';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

const areas = ['s', 'a', 'b', 't'].map(id => ({ id, name: id, kind: id === 's' ? 'entry' : id === 't' ? 'goal' : 'room' }));
const link = (from, to, passed = true) => ({ from, to, passed });

test('single-access links distinguish goal loss from an isolated optional branch without scene mutation', () => {
  const connections = [link('s', 'a'), link('a', 't'), link('a', 'b')];
  const snapshot = JSON.stringify(connections);
  const r = inspectSpatialResilience(areas, connections);
  assert.equal(r.testedConnections, 3);
  assert.equal(r.goalCutCount, 2);
  assert.equal(r.isolationCount, 3);
  const branch = r.scenarios.find(s => s.to === 'b');
  assert.equal(branch.goalReachable, true);
  assert.deepEqual(branch.isolated.map(a => a.id), ['b']);
  assert.equal(branch.objectId, 'sp_link_2');
  assert.equal(JSON.stringify(connections), snapshot);
});

test('redundant loops survive one unavailable link and failed links are never tested as available', () => {
  const ring = [link('s', 'a'), link('a', 't'), link('t', 'b'), link('b', 's')];
  const robust = inspectSpatialResilience(areas, ring);
  assert.equal(robust.goalCutCount, 0);
  assert.equal(robust.isolationCount, 0);
  assert.ok(robust.scenarios.every(s => s.routesRemaining === 1));
  const broken = inspectSpatialResilience(areas, [link('s', 'a'), link('a', 't', false)]);
  assert.equal(broken.testedConnections, 1);
  assert.equal(broken.baselineGoalReachable, false);
  assert.equal(broken.goalCutCount, 0);
  assert.deepEqual(broken.scenarios[0].isolated.map(a => a.id), ['a']);
  assert.deepEqual(broken.baselineUnreachable.map(a => a.id), ['b', 't']);
});

test('real map keeps the goal accessible after each simulated closure and identifies three branch accesses', () => {
  const p = JSON.parse(readFileSync(fixture('output/spatial-map-request-checked.json'), 'utf8'));
  const snapshot = JSON.stringify(p);
  const report = recheckSpatialStage(p.objects, p.metadata.design_rationale.spatial_design);
  assert.equal(report.passed, true);
  assert.equal(report.resilience.testedConnections, 12);
  assert.equal(report.resilience.goalCutCount, 0);
  assert.equal(report.resilience.isolationCount, 3);
  assert.deepEqual(report.resilience.scenarios.flatMap(s => s.isolated.map(a => a.id)).sort(), ['west_back', 'west_passage_end', 'west_terrace']);
  assert.ok(report.resilience.scenarios.every(s => s.goalReachable));
  assert.equal(JSON.stringify(p), snapshot);
});
