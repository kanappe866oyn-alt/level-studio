import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spatialProblemView } from '../src/core/spatialProblemView.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
const p = JSON.parse(readFileSync(fixture('output/spatial-map-request-checked.json'), 'utf8'));
const design = p.metadata.design_rationale.spatial_design;

test('broken connections produce location buttons even when the original structure is deleted', () => {
  const objects = p.objects.filter(o => o.id !== 'sp_link_0');
  const report = recheckSpatialStage(objects, design);
  const location = report.locations.find(l => l.id === 'connection:0');
  assert.ok(location);
  const view = spatialProblemView(objects, design.plan, location);
  assert.equal(view.frames.length, 2);
  assert.equal(view.points.length, 2);
  assert.ok(view.position.every(Number.isFinite));
  assert.match(view.label, /入口広場.*中央中庭/);
});

test('a moved connection is framed with its original endpoints, including narrow aspect ratios', () => {
  const original = p.objects.find(o => o.id === 'sp_link_0');
  const location = { kind: 'connection', from: design.plan.connections[0].from, to: design.plan.connections[0].to, objectId: original.id, label: '接続' };
  const before = spatialProblemView(p.objects, design.plan, location, 50, 0.4);
  const changed = p.objects.map(o => o.id === original.id ? { ...o, pos: [150, o.pos[1], o.pos[2]] } : o);
  const after = spatialProblemView(changed, design.plan, location, 50, 0.4);
  assert.deepEqual(after.frames, before.frames);
  assert.ok(after.target[0] > before.target[0] + 50);
  assert.ok(after.position.every(Number.isFinite));
});

test('sightline and missing-floor views keep planned coordinates instead of edited markers', () => {
  const a = design.plan.areas.find(a => a.kind === 'courtyard');
  const view = spatialProblemView([], design.plan, { kind: 'area', from: a.id, label: '床' });
  assert.deepEqual(view.frames[0].pos, [a.gx * 16, a.level * 4 + 1.4, a.gz * 16]);
  assert.equal(view.points.length, 1);
  assert.throws(() => spatialProblemView([], design.plan, { from: 'missing' }), /見つかりません/);
});
