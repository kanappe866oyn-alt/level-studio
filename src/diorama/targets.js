// (2026-12-12, docs chapter 76) practice targets for an FPS test play: standing mannequins on floor the player can
// walk to, at random spots that change with the seed and the round. They are drawn only during the test play and
// are not stage parts: the walker, the checker and the saved stage never see them.
import { buildNavigation } from './validate.js';

export const TARGET = {
  height: 1.75, // a standing person
  radius: 0.32, // half the shoulder width, also the room kept round the feet
  minFromStart: 10, // not right in front of the start
  spacing: 6, // apart from each other
  maxCount: 10,
};

function random(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed, round) {
  let h = 2166136261;
  for (const ch of `${seed}:${round}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// spawn: the player's start feet [x, y, z]. Returns [{ id, pos: [x, floorY, z], yaw }] (yaw turns the target to face
// the start, so a target is seen from the front the first time). Fewer targets on a small map, none when the map
// has no room away from the start.
export function placeTargets(objects, spawn, { seed = 1, round = 0, count = TARGET.maxCount } = {}) {
  if (!Array.isArray(objects) || !objects.length || !Array.isArray(spawn)) return [];
  const nav = buildNavigation(objects);
  const { nodes, search } = nav;
  if (!nodes.length) return [];
  const start = nav.nearest(spawn[0], spawn[2], spawn[1]);
  if (start == null || start < 0) return [];
  const reach = search(start);
  const world = nav.world;
  const candidates = [];
  nodes.forEach((n, i) => {
    if (!reach.reached(i)) return;
    if (Math.hypot(n.x - spawn[0], n.z - spawn[2]) < TARGET.minFromStart) return;
    // room for the body: nothing solid round the feet or at chest height, no water / lava under it
    const y = n.h;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, x = n.x + Math.cos(a) * TARGET.radius, z = n.z + Math.sin(a) * TARGET.radius;
      if (world.blocked(x, z, y) || world.blocked(x, z, y + 1.2)) return;
    }
    if (world.dangerous?.(n.x, n.z, y)) return;
    // stand where the walker stands (its footprint can meet a small step next to the grid point)
    const top = world.floor(n.x, n.z, y, 0.4);
    if (!Number.isFinite(top) || Math.abs(top - y) > 0.4) return;
    candidates.push({ ...n, h: top });
  });
  if (!candidates.length) return [];
  const rand = random(hashSeed(seed, round));
  // shuffle, then keep spots spread out
  for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
  const want = Math.max(1, Math.min(count, Math.round(candidates.length / 40)));
  const picked = [];
  for (const n of candidates) {
    if (picked.length >= want) break;
    if (picked.some(p => Math.hypot(p.x - n.x, p.z - n.z) < TARGET.spacing)) continue;
    picked.push(n);
  }
  return picked.map((n, i) => ({
    id: `target_${i + 1}`,
    pos: [+n.x.toFixed(2), +n.h.toFixed(3), +n.z.toFixed(2)],
    yaw: Math.atan2(spawn[0] - n.x, spawn[2] - n.z),
  }));
}
