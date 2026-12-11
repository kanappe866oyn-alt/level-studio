import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectRequestedOpenings } from '../src/core/requestedOpenings.js';
const ground = { id: 'g', role: 'ground', type: 'box', pos: [0, -.5, 0], size: [32, 1, 28], rot: [0, 0, 0] };
const wall = (id, x, width, yaw = 0) => ({ id, role: 'wall', type: 'box', pos: [x, 2.5, 14], size: [width, 5, .5], rot: [0, yaw, 0] });
test('touching wall halves are not an entrance; a real opening passes for rotated stages', () => {
  const request = '室内の南の入口から展示を回る。';
  const closed = [ground, wall('l', -8, 16), wall('r', 8, 16)];
  assert.equal(inspectRequestedOpenings(closed, request).length, 1);
  const open = [ground, wall('l', -9, 14), wall('r', 9, 14)];
  assert.deepEqual(inspectRequestedOpenings(open, request), []);
  for (const yaw of [.4, Math.PI / 2, Math.PI]) {
    const rotated = open.map(o => ({ ...o, rot: [0, yaw, 0], pos: [Math.cos(yaw) * o.pos[0] + Math.sin(yaw) * o.pos[2], o.pos[1], -Math.sin(yaw) * o.pos[0] + Math.cos(yaw) * o.pos[2]] }));
    assert.deepEqual(inspectRequestedOpenings(rotated, request), []);
  }
  assert.deepEqual(inspectRequestedOpenings(closed, '街の南の入口。'), []);
  assert.deepEqual(inspectRequestedOpenings(closed, '室内を作る。'), []);
});
