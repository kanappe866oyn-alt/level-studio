import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProjectAsync, nextTerrainSeed } from '../src/core/sampleProjectAsync.js';
import { terrainFamily, TERRAIN_VERSION } from '../src/core/terrainRecipe.js';

const workerHarness = () => {
  const worker = { terminated: 0, postMessage(data) { this.sent = data; }, terminate() { this.terminated++; }, emit(data) { this.onmessage({ data }); } };
  return { worker, workerFactory: () => worker };
};
test('new auto layouts avoid repeating the previous structural family, including the uint32 wrap boundary', () => {
  for (const previous of [0, 1, 2, 8, 20, 0xffffffff]) for (const random of [0, 1, 2, 8, 20, 0xfffffffe, 0xffffffff]) {
    const seed = nextTerrainSeed(previous, random);
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff);
    assert.notEqual(terrainFamily(seed), terrainFamily(previous));
  }
  assert.equal(nextTerrainSeed(undefined, 42), 42);
});
test('sample jobs report progress, forward the reproducible seed and terminate on completion', async () => {
  const h = workerHarness(), statuses = [], scene = { id: 'spatial-varied' };
  const result = createSampleProjectAsync(scene, { ...h, seed: 42, onProgress: s => statuses.push(s) });
  assert.deepEqual(h.worker.sent, { scene, seed: 42, version: TERRAIN_VERSION });
  h.worker.emit({ type: 'progress', message: '地形を組み立て中' });
  const workspace = { project: { objects: [] } }; h.worker.emit({ type: 'complete', workspace });
  assert.deepEqual(await result, workspace); assert.equal(h.worker.terminated, 1);
  h.worker.emit({ type: 'progress', message: '遅れた通知' });
  assert.deepEqual(statuses, ['地形を組み立て中']);
});

test('saved generation rule is forwarded for legacy recipe replay', async () => {
  const h = workerHarness(), result = createSampleProjectAsync({ id: 'spatial-varied' }, { ...h, seed: 8, version: 8 });
  assert.equal(h.worker.sent.version, 8);
  h.worker.emit({ type: 'complete', workspace: {} });
  await result;
});
test('cancellation stops work and ignores late results; pre-aborted work starts no worker', async () => {
  const h = workerHarness(), controller = new AbortController();
  const result = createSampleProjectAsync({ id: 'spatial-market' }, { ...h, signal: controller.signal });
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  h.worker.emit({ type: 'complete', workspace: { wrong: true } }); assert.equal(h.worker.terminated, 1);
  let created = false;
  await assert.rejects(createSampleProjectAsync({}, { signal: controller.signal, workerFactory: () => { created = true; } }), { name: 'AbortError' });
  assert.equal(created, false);
});
test('assembly, startup and constructor errors reject jobs without leaking a worker', async () => {
  for (const kind of ['assembly', 'startup']) {
    const h = workerHarness(), result = createSampleProjectAsync({}, h);
    if (kind === 'assembly') h.worker.emit({ type: 'error', message: '経路が成立しません。' }); else h.worker.onerror();
    await assert.rejects(result); assert.equal(h.worker.terminated, 1);
  }
  await assert.rejects(createSampleProjectAsync({}, { workerFactory() { throw new Error('起動失敗'); } }), /起動失敗/);
});
