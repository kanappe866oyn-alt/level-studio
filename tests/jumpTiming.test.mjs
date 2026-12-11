import test from 'node:test';
import assert from 'node:assert/strict';
import { createJumpTiming, JUMP_BUFFER, JUMP_GRACE } from '../src/core/jumpTiming.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { WALKING } from '../src/core/spatialGeometry.js';

test('a press on the ground jumps once', () => {
  const j = createJumpTiming();
  j.ground(1); j.press(1);
  assert.equal(j.take(1), true);
  assert.equal(j.take(1.01), false, 'one press, one jump');
});

test('a press just before landing jumps on landing (buffer)', () => {
  const j = createJumpTiming();
  j.press(2.0);
  assert.equal(j.take(2.0), false, 'still in the air');
  j.ground(2.0 + JUMP_BUFFER - 0.02);
  assert.equal(j.take(2.0 + JUMP_BUFFER - 0.02), true);
});

test('a press long before landing does not jump on landing', () => {
  const j = createJumpTiming();
  j.press(3.0);
  j.ground(3.0 + JUMP_BUFFER + 0.1);
  assert.equal(j.take(3.0 + JUMP_BUFFER + 0.1), false);
});

test('a press just after walking off an edge still jumps (grace), but not much later', () => {
  const j = createJumpTiming();
  j.ground(4.0);
  j.press(4.0 + JUMP_GRACE - 0.02);
  assert.equal(j.take(4.0 + JUMP_GRACE - 0.02), true);
  const k = createJumpTiming();
  k.ground(5.0);
  k.press(5.0 + JUMP_GRACE + 0.1);
  assert.equal(k.take(5.0 + JUMP_GRACE + 0.1), false);
});

test('no second jump in the grace time right after a jump', () => {
  const j = createJumpTiming();
  j.ground(6); j.press(6);
  assert.equal(j.take(6), true);
  j.press(6.05);
  assert.equal(j.take(6.05), false);
});

test('walking down a step leaves the feet above the floor for a moment, and a press there still jumps', () => {
  // a 0.3 m step down: the walker does not snap down, it falls; the old check (feet within 0.08 m) failed while falling
  const world = {
    floor: (x) => (x < 1 ? 0.3 : 0),
    blocked: () => false,
  };
  const j = createJumpTiming();
  let s = { x: 0.9, y: 0.3, z: 0, vy: 0 };
  let t = 0;
  const dt = 1 / 60;
  const onGround = () => {
    const f = world.floor(s.x, s.z);
    return s.y - f < 0.08 && s.vy <= 0.01;
  };
  let pressedWhileAirborne = false;
  let jumped = false;
  for (let i = 0; i < 20 && !jumped; i++) {
    if (onGround()) j.ground(t);
    else if (!pressedWhileAirborne) { pressedWhileAirborne = true; j.press(t); }
    if (j.take(t)) { s.vy = 9.2; jumped = true; }
    s = advanceWalker(world, s, WALKING.speed * dt, 0, dt);
    t += dt;
  }
  assert.equal(pressedWhileAirborne, true, 'the feet left the floor on the step');
  assert.equal(jumped, true, 'the press just after the step still jumped');
});
