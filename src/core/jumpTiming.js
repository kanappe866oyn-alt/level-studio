// (2026-11-26) When a jump press counts. Before this, a press of Space was looked at in the next frame only and dropped
// unless the feet were within 0.08 m of the floor at that very moment, so a press just before landing, on a step down,
// just past an edge or on a lift going down did nothing ("the jump sometimes does not react").
//   buffer — a press is kept this long (s) and jumps as soon as the feet are on the ground
//   grace  — after the feet leave the ground without jumping (an edge, a step down), a press still jumps this long (s)
export const JUMP_BUFFER = 0.15;
export const JUMP_GRACE = 0.1;

export function createJumpTiming({ buffer = JUMP_BUFFER, grace = JUMP_GRACE } = {}) {
  let pressedAt = -Infinity;
  let groundedAt = -Infinity;
  return {
    press(t) { pressedAt = t; },
    ground(t) { groundedAt = t; },
    // true once per press: a press within `buffer` and the ground within `grace`
    take(t) {
      if (t - pressedAt > buffer || t - groundedAt > grace) return false;
      pressedAt = -Infinity;
      groundedAt = -Infinity; // the jump itself leaves the ground: no second jump from the grace time
      return true;
    },
    reset() { pressedAt = -Infinity; groundedAt = -Infinity; },
  };
}
