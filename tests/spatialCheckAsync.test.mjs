import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { runSpatialCheckAsync } from '../src/core/spatialCheckAsync.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { repairTerrainJoins } from '../src/core/terrainJoinRepair.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const harness = () => {
  const worker = { terminated: 0, postMessage(data) { this.sent = data; }, terminate() { this.terminated++; }, emit(data) { this.onmessage({ data }); } };
  return { worker, workerFactory: () => worker };
};
test('checks and repairs forward snapshots, resolve once and terminate their worker', async () => {
  for (const task of ['recheck', 'repair']) {
    const h = harness(), objects = [{ id: 'floor' }], design = { plan: {} }, result = { passed: true };
    const pending = runSpatialCheckAsync(objects, design, { ...h, task });
    assert.deepEqual(h.worker.sent, { objects, design, task });
    h.worker.emit({ type: 'complete', result });
    assert.equal(await pending, result); assert.equal(h.worker.terminated, 1);
    h.worker.emit({ type: 'error', message: 'late' }); assert.equal(h.worker.terminated, 1);
    assert.deepEqual(objects, [{ id: 'floor' }]);
  }
});
test('aborting cancels actual work, ignores late results and never starts pre-aborted jobs', async () => {
  const h = harness(), c = new AbortController(), pending = runSpatialCheckAsync([], {}, { ...h, signal: c.signal });
  c.abort(); await assert.rejects(pending, { name: 'AbortError' });
  h.worker.emit({ type: 'complete', result: { wrong: true } }); assert.equal(h.worker.terminated, 1);
  let started = false;
  await assert.rejects(runSpatialCheckAsync([], {}, { signal: c.signal, workerFactory() { started = true; } }), { name: 'AbortError' });
  assert.equal(started, false);
});
test('cancellation during worker construction is caught before posting a snapshot', async () => {
  const h = harness(), c = new AbortController();
  await assert.rejects(runSpatialCheckAsync([], {}, { signal: c.signal, workerFactory() { c.abort(); return h.worker; } }), { name: 'AbortError' });
  assert.equal(h.worker.sent, undefined); assert.equal(h.worker.terminated, 1);
});
test('worker, deserialization, construction and snapshot errors reject without leaked workers', async () => {
  for (const kind of ['worker', 'message', 'compute', 'post']) {
    const h = harness();
    if (kind === 'post') h.worker.postMessage = () => { throw new Error('clone failed'); };
    const pending = runSpatialCheckAsync([], {}, h);
    if (kind === 'worker') h.worker.onerror();
    if (kind === 'message') h.worker.onmessageerror();
    if (kind === 'compute') h.worker.emit({ type: 'error', message: 'invalid plan' });
    await assert.rejects(pending); assert.equal(h.worker.terminated, 1);
  }
  await assert.rejects(runSpatialCheckAsync([], {}, { workerFactory() { throw new Error('startup'); } }), /startup/);
});
test('timeouts terminate unresponsive checks and unknown tasks start no worker', async () => {
  const h = harness();
  await assert.rejects(runSpatialCheckAsync([], {}, { ...h, timeoutMs: 5 }), { name: 'TimeoutError' });
  assert.equal(h.worker.terminated, 1);
  const other = harness();
  await assert.rejects(runSpatialCheckAsync([], {}, { ...other, task: 'overwrite' }), /不明/);
  assert.equal(other.worker.sent, undefined);
});
test('real isolated worker matches synchronous checks and atomic terrain repairs, without mutating sources', async () => {
  const p = JSON.parse(readFileSync(fixture('output/spatial-terrain-foundation.json')));
  const design = p.metadata.design_rationale.spatial_design;
  const workerURL = new URL('../src/workers/spatialCheck.worker.js', import.meta.url).href;
  const workerFactory = () => {
    const code = `import { parentPort } from 'node:worker_threads'; globalThis.self={postMessage:data=>parentPort.postMessage(data)}; await import(${JSON.stringify(workerURL)}); parentPort.on('message',data=>self.onmessage({data}));`;
    const node = new Worker(new URL(`data:text/javascript,${encodeURIComponent(code)}`));
    const bridge = { postMessage: data => node.postMessage(data), terminate: () => node.terminate() };
    node.on('message', data => bridge.onmessage?.({ data })); node.on('error', () => bridge.onerror?.());
    return bridge;
  };
  const expected = recheckSpatialStage(p.objects, design);
  assert.deepEqual(await runSpatialCheckAsync(p.objects, design, { workerFactory }), expected);
  const damaged = structuredClone(p.objects);
  for (const id of ['entry', 'centre']) damaged.find(o => o.id === `sp_area_${id}`).terrainProfile.portalWidth = 3;
  const snapshot = structuredClone(damaged), repaired = repairTerrainJoins(damaged, design, ASSETS.SEMANTIC_PREFABS);
  assert.equal(repaired.status, 'repaired');
  assert.deepEqual(await runSpatialCheckAsync(damaged, design, { task: 'repair', workerFactory }), repaired);
  assert.deepEqual(damaged, snapshot);
});
