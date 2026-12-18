// (2026-11-24, docs chapter 49) the first view of test play: the start faces open floor. The reviewer's candy course
// started facing a lamp post and the snow station a building, the house walk a wall. From the plan's own facing (the
// landmark or the goal, or a door), the nearest turn whose first metres are clear is taken (walked along the floor as
// test play walks: a step up is fine, anything a person cannot pass is not, a strip as wide as a person and a little
// more). Nothing is moved or removed; only where the start looks.
import { createSpatialWorld, WALKING, getBounds, surfaceTop, localXZ } from '../core/spatialGeometry.js';
import { resolvePlayStart } from '../core/playStart.js';

export const START_CLEAR_M = 5;
const TURNS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90, 120, -120, 150, -150, 180];

// metres clear straight ahead from the feet (up to `upTo`), following the floor
export function clearAhead(world, [x, y, z], [dx, dz], upTo = START_CLEAR_M) {
  let h = y;
  const side = [-dz, dx];
  for (let d = 0.5; d <= upTo + 1e-6; d += 0.5) {
    let next = -Infinity;
    for (const w of [0, -0.45, 0.45]) {
      const f = world.floor(x + dx * d + side[0] * w, z + dz * d + side[1] * w, h);
      if (f === -Infinity || world.dangerous(x + dx * d, z + dz * d, f)) return d - 0.5;
      if (w === 0) next = f;
    }
    // a drop of more than a step is a ledge, not a way to walk on from the start
    if (next < h - WALKING.stepHeight * 2) return d - 0.5;
    h = next;
  }
  return upTo;
}

// (2026-11-26, docs chapter 51) metres seen straight ahead (up to `upTo`), at eye height and at chest height: the snow
// station's seed 66 started 0.5 m behind a low cover wall (1.1 m) and the first view was that wall. A part blocks the
// view when the line passes through it (a terrain whose top rises above the line, any other collider's box).
export const EYE_M = 1.5;
export const SIGHT_LINES_M = [1.0, EYE_M];
export function sightAhead(world, [x, y, z], [dx, dz], upTo = START_CLEAR_M) {
  const reach = upTo + 1;
  const near = world.parts.filter(o => {
    if (!o.pos || !o.size) return false;
    const b = getBounds(o);
    return b.maxX > x - reach && b.minX < x + reach && b.maxZ > z - reach && b.minZ < z + reach && o.pos[1] + o.size[1] / 2 > y + SIGHT_LINES_M[0];
  });
  for (let d = 0.25; d <= upTo + 1e-6; d += 0.25) {
    const px = x + dx * d, pz = z + dz * d;
    for (const o of near) for (const h of SIGHT_LINES_M) {
      const eye = y + h;
      if (o.role === 'landform' && o.terrainProfile) { const top = surfaceTop(o, px, pz); if (top !== null && top > eye) return d - 0.25; continue; }
      const bottom = o.pos[1] - o.size[1] / 2, top = o.pos[1] + o.size[1] / 2;
      if (eye <= bottom || eye >= top) continue;
      const [lx, lz] = localXZ(o, px, pz);
      if (Math.abs(lx) <= o.size[0] / 2 && Math.abs(lz) <= o.size[2] / 2) return d - 0.25;
    }
  }
  return upTo;
}

// (2026-11-28, docs chapter 55) walking straight on from the start: the metres until the walker would fall into a hazard
// (lava, goo), off the floor, or down more than FALL_M; Infinity when the walk reaches `upTo` or stops at a wall or step
// (stopping is not falling). The volcano demo (seed 435573165) faced a line that left the start plaza after 8.5 m into
// lava: held W sent the player back to the start, and a 3 s walk measured 0 m.
export const WALK_ON_M = 12;
const FALL_M = 3;
export function fallAhead(world, [x, y, z], [dx, dz], upTo = WALK_ON_M) {
  let h = y;
  for (let d = 0.5; d <= upTo + 1e-6; d += 0.5) {
    const px = x + dx * d, pz = z + dz * d;
    if (world.blocked(px, pz, h)) return Infinity;
    const f = world.floor(px, pz, h);
    if (f === -Infinity || f < h - FALL_M || world.dangerous(px, pz, f)) return d;
    h = f;
  }
  return Infinity;
}

// (ch.51) a turn is clear when both the walk and the view are clear for START_CLEAR_M; otherwise the turn whose
// shorter of the two is longest. (ch.55) When that turn would walk into a fall within WALK_ON_M, the start looks
// toward `toward` (an athletic course's first checkpoint: the way the course leaves the start) at the nearest clear
// turn that does not fall, else at the nearest such turn round the plan's facing; when none, it stays as it was.
export function clearStartLook(objects, start, lookAt, { toward = null } = {}) {
  if (!start || !lookAt) return { lookAt, clear: null, sight: null, turned: 0 };
  const world = createSpatialWorld(objects, {swimming:false});
  const feet = resolvePlayStart(objects, world, start);
  const angleTo = p => Math.atan2(p[2] - feet[2], p[0] - feet[0]);
  const bx = lookAt[0] - feet[0], bz = lookAt[2] - feet[2], dist = Math.hypot(bx, bz) || 1;
  const base = Math.atan2(bz, bx);
  const turnAt = (from, t) => {
    const a = from + t * Math.PI / 180, dir = [Math.cos(a), Math.sin(a)];
    const clear = clearAhead(world, feet, dir);
    const sight = clear > 0 ? sightAhead(world, feet, dir) : 0;
    return { t, a, dir, clear, sight, score: Math.min(clear, sight) };
  };
  let best = null;
  for (const t of TURNS) {
    const turn = turnAt(base, t);
    if (!best || turn.score > best.score) best = turn;
    if (turn.score >= START_CLEAR_M) break;
  }
  if (best && best.score >= START_CLEAR_M && fallAhead(world, feet, best.dir) !== Infinity) {
    let safe = null;
    for (const from of toward ? [angleTo(toward), base] : [base]) {
      for (const t of TURNS) { const turn = turnAt(from, t); if (turn.score >= START_CLEAR_M && fallAhead(world, feet, turn.dir) === Infinity) { safe = turn; break; } }
      if (safe) break;
    }
    if (safe) { const t = Math.round(((safe.a - base) * 180 / Math.PI + 540) % 360 - 180); best = { ...safe, t: t || 360 }; }
  }
  if (!best || best.t === 0) return { lookAt, clear: best?.clear ?? null, sight: best?.sight ?? null, turned: 0 };
  return { lookAt: [feet[0] + best.dir[0] * dist, lookAt[1], feet[2] + best.dir[1] * dist], clear: best.clear, sight: best.sight, turned: best.t % 360 };
}
