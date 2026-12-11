import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendEditHistory } from '../src/core/editHistory.js';

const scene = y => [{ id: 'floor', pos: [0, y, 0], size: [10, 1, 10] }];
test('Enter and blur commit a changed floor once, so one undo restores its original position', () => {
  const original = scene(0), changed = scene(2), edit = appendEditHistory([original], 0, changed);
  assert.equal(edit.step, 1);
  assert.equal(appendEditHistory(edit.history, edit.step, structuredClone(changed)), null);
  assert.deepEqual(edit.history[edit.step - 1], original);
});
test('no-op commits preserve redo; real edits branch and keep at most fifty states', () => {
  const history = [scene(0), scene(1), scene(2)];
  assert.equal(appendEditHistory(history, 1, scene(1)), null);
  const branch = appendEditHistory(history, 1, scene(3));
  assert.deepEqual(branch.history, [scene(0), scene(1), scene(3)]);
  const capped = appendEditHistory(Array.from({length:50},(_,i)=>scene(i)),49,scene(50));
  assert.equal(capped.history.length,50); assert.equal(capped.step,49);
  assert.deepEqual(capped.history[0],scene(1)); assert.deepEqual(capped.history[49],scene(50));
});
