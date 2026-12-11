import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { measureSpatialStage, spatialConnectionDistance } from '../src/core/spatialMeasurements.js';
import { readFileSync } from 'node:fs';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

const areas = [
  { id: 'a', name: '入口', kind: 'entry', x: 0, z: 0, y: 0, level: 0, width: 8, depth: 8 },
  { id: 'b', name: '高台', kind: 'high', x: 16, z: 0, y: 4, level: 1, width: 8, depth: 8 },
  { id: 'c', name: '目的地', kind: 'goal', x: 32, z: 0, y: 0, level: 0, width: 8, depth: 8 },
];
const supports = areas.map(a => ({ id: a.id, passed: true }));
const connections = [{ from: 'a', to: 'b', passed: true }, { from: 'b', to: 'c', passed: true }, { from: 'a', to: 'c', passed: true }];

test('shortest distance uses confirmed links and accounts for stair rise only across openings', () => {
  assert.equal(spatialConnectionDistance(areas[0], areas[1]), 8 + Math.hypot(8, 4));
  const direct = measureSpatialStage([], areas, connections, supports);
  assert.equal(direct.goalDistance, 32);
  assert.deepEqual(direct.path.map(a => a.id), ['a', 'c']);
  const detour = measureSpatialStage([], areas, connections.map(c => ({ ...c, passed: c.to !== 'c' || c.from === 'b' })), supports);
  assert.equal(detour.goalDistance, 2 * (8 + Math.hypot(8, 4)));
  assert.deepEqual(detour.path.map(a => a.id), ['a', 'b', 'c']);
  const disconnected = measureSpatialStage([], areas, connections.map(c => ({ ...c, passed: c.to !== 'c' })), supports);
  assert.equal(disconnected.goalDistance, null);
  assert.deepEqual(disconnected.path, []);
});

test('actual walls reduce longest clear rays and high-area coverage', () => {
  const open = measureSpatialStage([], areas, connections, supports);
  assert.equal(open.checkedPairs, 3);
  assert.equal(open.highCoverage[0].visible, 2);
  assert.ok(open.longestSightlines[0].maxVisibleDistance > 32);
  const wall = { id: 'wall', type: 'box', role: 'wall', pos: [8, 5, 0], size: [1, 12, 100], rot: [0, 0, 0] };
  const closed = measureSpatialStage([wall], areas, connections, supports);
  assert.equal(closed.highCoverage[0].visible, 1);
  assert.ok(closed.longestSightlines[0].maxVisibleDistance < open.longestSightlines[0].maxVisibleDistance);
  assert.equal(closed.longestSightlines[0].visibleSamples, 81);
});

test('unsupported observation locations are excluded rather than claiming zero visibility', () => {
  const report = measureSpatialStage([], areas, connections.filter(c => c.from === 'a' && c.to === 'c'), supports.map(s => ({ ...s, passed: s.id !== 'b' })));
  assert.equal(report.checkedPairs, 1);
  assert.equal(report.highCoverage[0].available, false);
  assert.equal(report.highCoverage[0].checked, 0);
  assert.equal(report.areaDistances.find(a => a.id === 'b').distance, null);
});

test('real map measurements preserve verification and respond to edited connection geometry', () => {
  const p = JSON.parse(readFileSync(fixture('output/spatial-map-request-checked.json'), 'utf8'));
  const before = recheckSpatialStage(p.objects, p.metadata.design_rationale.spatial_design);
  const after = recheckSpatialStage(p.objects.filter(o => o.id !== 'sp_link_0'), p.metadata.design_rationale.spatial_design);
  assert.equal(before.passed, true);
  assert.ok(after.measurements.goalDistance > before.measurements.goalDistance);
  assert.equal(before.measurements.checkedPairs, 55);
  assert.ok(before.measurements.longestSightlines.length <= 3);
});
