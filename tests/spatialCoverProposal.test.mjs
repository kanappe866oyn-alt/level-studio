import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { proposeSpatialCover } from '../src/core/spatialCoverProposal.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

const p = JSON.parse(readFileSync(fixture('output/spatial-map-request-checked.json'), 'utf8'));
const d = p.metadata.design_rationale.spatial_design;
const yieldTask = async () => {};

test('a supported cover shortens the real target ray while retaining all links and human conditions', async () => {
  const snapshot = JSON.stringify(p);
  const baseline = recheckSpatialStage(p.objects, d);
  const target = baseline.measurements.longestSightlines[0];
  const result = await proposeSpatialCover(p.objects, d, target, { yieldTask });
  assert.ok(result.candidate);
  assert.ok(result.after.maxVisibleDistance < result.before.maxVisibleDistance - 0.5);
  assert.equal(result.report.passed, true);
  assert.equal(result.report.routes, 3);
  assert.ok(result.report.connections.every(c => c.passed));
  assert.ok(result.report.checks.every(c => c.passed));
  assert.equal(JSON.stringify(p), snapshot);
  const after = recheckSpatialStage([...p.objects, result.candidate], d);
  assert.equal(after.passed, true);
});

test('broken baseline and cancellation never return a proposal to adopt', async () => {
  const target = { from: 'entry', to: 'west_back' };
  await assert.rejects(proposeSpatialCover(p.objects.filter(o => o.id !== 'sp_link_0'), d, target, { yieldTask }), /先に/);
  const controller = new AbortController();
  await assert.rejects(proposeSpatialCover(p.objects, d, target, { signal: controller.signal, yieldTask: async () => controller.abort() }), { name: 'AbortError' });
  const early = new AbortController(); early.abort();
  await assert.rejects(proposeSpatialCover(p.objects, d, target, { signal: early.signal }), { name: 'AbortError' });
});

test('already hidden rays produce no cover; unique ids and deterministic search retain existing objects', async () => {
  const hidden = await proposeSpatialCover(p.objects, d, { from: 'high_s', to: 'east_mid' }, { yieldTask });
  assert.equal(hidden.candidate, null);
  assert.equal(hidden.attempted, 0);
  const existing = { id: 'sp_cover_1', name: '既存の遮蔽物', role: 'cover', type: 'box', pos: [90, 1, 90], size: [1, 2, 1], rot: [0, 0, 0] };
  const objects = [...p.objects, existing];
  const result = await proposeSpatialCover(objects, d, { from: 'entry', to: 'west_back' }, { yieldTask });
  assert.equal(result.candidate.id, 'sp_cover_2');
  assert.deepEqual(objects.at(-1), existing);
});
