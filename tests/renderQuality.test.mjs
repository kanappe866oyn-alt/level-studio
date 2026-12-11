import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeFrames } from '../src/core/renderQuality.js';

test('frame summary uses elapsed time, captures stalls, and ignores invalid samples', () => {
  assert.equal(summarizeFrames([]), null);
  const frames = Array(99).fill(1000 / 60);
  frames.push(200);
  const summary = summarizeFrames(frames.concat([0, NaN, -10]));
  assert.equal(summary.fps, 54);
  assert.equal(summary.p95, 16.7);
  assert.equal(summary.slowPercent, 1);
  assert.deepEqual(summarizeFrames([50, 50]), { fps: 20, p95: 50, slowPercent: 100 });
});
