import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

const project = JSON.parse(readFileSync(fixture('output/spatial-map-request-checked.json'), 'utf8'));
const design = project.metadata.design_rationale.spatial_design;

test('finished real map retains twelve bidirectional links and all four conditions', () => {
  const report = recheckSpatialStage(project.objects, design);
  assert.deepEqual(report.issues, []);
  assert.equal(report.routes, 3);
  assert.equal(report.connections.length, 12);
  assert.ok(report.checks.length === 4 && report.checks.every(c => c.passed));
});

test('removing an entry connection reduces actual routes despite unchanged saved plan', () => {
  const report = recheckSpatialStage(project.objects.filter(o => o.id !== 'sp_link_0'), design);
  assert.equal(report.routes, 2);
  assert.equal(report.connections[0].passed, false);
  assert.equal(report.checks.find(c => c.id === 'condition_1').passed, false);
  assert.ok(report.issues.some(s => s.includes('入口広場 → 中央中庭')));
  assert.equal(design.plan.requirements.minimumRoutes, 3);
});

test('a wall blocking one link is reported even when other routes reach the goal', () => {
  const a = design.plan.areas.find(a => a.kind === 'entry');
  const objects = [...project.objects, { id: 'edit_wall', type: 'box', role: 'wall', pos: [a.gx * 16, 1.5, a.gz * 16], size: [12, 3, 12], rot: [0, 0, 0] }];
  const report = recheckSpatialStage(objects, design);
  assert.equal(report.passed, false);
  assert.equal(report.routes, 0);
  assert.ok(report.supports.some(s => s.id === a.id && !s.passed));
});

test('blocking the courtyard sightline changes geometry check, not the declared sight relation', () => {
  const a = design.plan.areas.find(a => a.kind === 'courtyard');
  const objects = [...project.objects, { id: 'edit_enclosure', type: 'box', role: 'wall', pos: [a.gx * 16, 5, a.gz * 16], size: [14, 10, 14], rot: [0, 0, 0] }];
  const report = recheckSpatialStage(objects, design);
  assert.equal(report.sightlines.find(s => s.relation === 'visible').passed, false);
  assert.equal(report.checks.find(c => c.id === 'condition_3').passed, false);
  assert.ok(report.issues.some(s => s.includes('見える条件が未達')));
});

test('moving a high floor cannot leave its original height requirement confirmed', () => {
  const objects = project.objects.map(o => o.id === 'sp_area_high_s' ? { ...o, pos: [o.pos[0], o.pos[1] + 2, o.pos[2]] } : o);
  const report = recheckSpatialStage(objects, design);
  assert.equal(report.checks.find(c => c.id === 'condition_2').passed, false);
  assert.ok(report.issues.some(s => s.includes('南西高台: 元の確認地点')));
});
