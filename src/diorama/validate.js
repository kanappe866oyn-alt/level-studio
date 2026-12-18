// Playability check and quality numbers for a generated stage (the "A* / ERA" layer of the pipeline).
// It walks the same colliders the test-play uses: a 0.5 m grid of standing spots, walking steps up to 0.6 m,
// drops, and in athletic mode jumps, springs and lifts. Results are plain data for the report and the repair loop.
import { createSpatialWorld, isWalkable, WALKING } from '../core/spatialGeometry.js';
import { advanceWalker } from '../core/walkingPhysics.js';
import { isDiorama, dioramaDynamicColliders } from './collision.js';
import { mechanicChecks } from './mechanics.js';
import { flowChecks } from './flow.js';
import { checkDiveRoutes } from '../core/diveNavigation.js';
import { inspectUnderwaterStage } from '../core/underwaterNavigation.js';

const STEP = 0.5;
const CLIMB_SIDE = 0.2;
const WALK_SIDE = 0.15;
export const JUMP = { rise: 1.25, reach: 2.7, velocity: 9.2 };
// Integer column coordinates fit far inside this range for every bounded plan.
// Numeric keys avoid allocating coordinate strings for every graph edge.
const colKey = (x,z) => (x+1048576)*2097152+(z+1048576);
const jumpOffsets = [];
for(let dz=-Math.ceil(JUMP.reach/STEP);dz<=Math.ceil(JUMP.reach/STEP);dz++)for(let dx=-Math.ceil(JUMP.reach/STEP);dx<=Math.ceil(JUMP.reach/STEP);dx++) {
  const dist=Math.hypot(dx,dz)*STEP;
  if(dist>1&&dist<=JUMP.reach)jumpOffsets.push([dx,dz]);
}

// Animated colliders, frozen at the positions a player can use (a lift at both ends, a gear as a still disc).
function frozenDynamicParts(objects) {
  const parts = [];
  for (const d of dioramaDynamicColliders(objects)) {
    if (!d.walk) continue;
    // Switch bridges start out absent. Flow checks build their open state from
    // real static colliders; freezing them here would expose the closed route.
    if (d.anim.type === 'flow' && d.anim.role === 'bridge') continue;
    const base = { type: 'box', role: 'platform', rot: [0, d.ry, 0], size: d.size };
    if (d.anim.type === 'lift') {
      parts.push({ ...base, id: d.id + '_bottom', pos: d.pos, lift: d.id });
      parts.push({ ...base, id: d.id + '_top', pos: [d.pos[0], d.pos[1] + d.anim.amp, d.pos[2]], lift: d.id });
    } else if (d.anim.type === 'slide' && d.anim.dir) {
      // a moving platform: a player can stand on it anywhere along its track
      for (const f of [0, 0.25, 0.5, 0.75, 1]) parts.push({ ...base, id: `${d.id}_${f}`, pos: [d.pos[0] + d.anim.dir[0] * d.anim.amp * f, d.pos[1], d.pos[2] + d.anim.dir[2] * d.anim.amp * f] });
    } else if (d.shape === 'cyl') {
      // a turning disc: four crossing bars approximate the circle a player can land on
      for (let i = 0; i < 4; i++) parts.push({ ...base, id: `${d.id}_${i}`, pos: d.pos, size: [d.size[0] * 0.95, d.size[1], d.size[0] * 0.4], rot: [0, d.ry + i * Math.PI / 4, 0] });
    } else if (d.anim.type === 'blink' || d.anim.type === 'spin' || d.anim.type === 'collapse') {
      parts.push({ ...base, id: d.id, pos: d.pos });
    }
  }
  return parts;
}

// (2026-12-10, docs chapter 71) a standing spot on the very rim of a floor over a fall (EDGE_FALL or more, with no wall
// or parapet there, into water, a hazard or nothing) is not one when the floor goes on behind it: on island seed 8 the way to the lighthouse ran on the
// cells' edge over the sea (0.6 m road, bed -1.6 m), the game's walker (its body is round) slid off and the check said
// all was reached. A narrow floor (a beam, a plank: the spot behind it is on a rim too) keeps its spots.
const EDGE_FALL = 1.0;
function dropEdgeSpots(world, nodes, cols) {
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const level = (ix, iz, h) => (cols.get(colKey(ix,iz)) || []).find(i => Math.abs(nodes[i].h - h) <= 0.45);
  const rim = new Uint8Array(nodes.length);
  nodes.forEach((n, k) => sides.forEach(([dx, dz], s) => {
    if (level(n.ix + dx, n.iz + dz, n.h) !== undefined) return;
    const x = n.x + dx * STEP, z = n.z + dz * STEP;
    if (world.blocked(x, z, n.h)) return;
    const tops = world.heights(x, z);
    if (tops.some(t => t > n.h - EDGE_FALL)) return;
    // (a fall on to a floor one walks on from, a catwalk's edge over the ground, is not one: only a fall into water,
    // a hazard or nothing makes the spot a rim; so the other types' walks and their cover are as they were)
    const below = tops.filter(t => t <= n.h - EDGE_FALL).sort((a, b) => b - a)[0];
    if (below !== undefined) { let wet = false; for (let y = n.h - 0.3; y > below && !wet; y -= 0.25) wet = world.dangerous(x, z, y); if (!wet) return; }
    rim[k] |= 1 << s;
  }));
  const drop = new Set();
  nodes.forEach((n, k) => {
    if (!rim[k]) return;
    // every side with a fall has the floor going on across from it (a spot there that is on no rim)
    const behind = sides.every(([dx, dz], s) => { if (!(rim[k] & (1 << s))) return true; const b = level(n.ix - dx, n.iz - dz, n.h); return b !== undefined && !rim[b]; });
    if (behind) drop.add(k);
  });
  if (!drop.size) return;
  for (const [key, list] of cols) { const kept = list.filter(i => !drop.has(i)); if (kept.length) cols.set(key, kept); else cols.delete(key); }
  const order = [], remap = new Map();
  nodes.forEach((n, k) => { if (!drop.has(k)) { remap.set(k, order.length); order.push(n); } });
  for (const [key, list] of cols) cols.set(key, list.map(i => remap.get(i)));
  nodes.length = order.length; order.forEach((n, i) => { nodes[i] = n; });
}

export function buildNavigation(objects, { athletic = false, jumpZone = null, rims = true } = {}) {
  const frozen = athletic ? frozenDynamicParts(objects) : [];
  const world = createSpatialWorld([...objects, ...frozen], { swimming: false });
  const parts = world.parts;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const o of objects) {
    if (!isDiorama(o) || (o.diorama.kind !== 'terrain' && !(o.diorama.flow?.role === 'bridge' && o.diorama.colliders.some(c=>c.walk&&c.a===undefined)))) continue;
    minX = Math.min(minX, o.pos[0] - o.size[0] / 2); maxX = Math.max(maxX, o.pos[0] + o.size[0] / 2);
    minZ = Math.min(minZ, o.pos[2] - o.size[2] / 2); maxZ = Math.max(maxZ, o.pos[2] + o.size[2] / 2);
  }
  if (!Number.isFinite(minX)) for (const o of objects) {
    minX = Math.min(minX, o.pos[0] - o.size[0] / 2); maxX = Math.max(maxX, o.pos[0] + o.size[0] / 2);
    minZ = Math.min(minZ, o.pos[2] - o.size[2] / 2); maxZ = Math.max(maxZ, o.pos[2] + o.size[2] / 2);
  }
  const nx = Math.ceil((maxX - minX) / STEP), nz = Math.ceil((maxZ - minZ) / STEP);
  const cols = new Map(); // column key -> [node indices]
  const colTops = new Map(); // column key -> every floor top there (blocked ones too)
  // (2026-12-09, docs chapter 69) only a stage with floors under the ground keeps them: there the walk must take the
  // stairs down. Other stages keep the walk as it was (a stage with no such floor is built exactly as before)
  const underground = objects.some(o => (o.diorama?.floor ?? 0) < 0);
  const nodes = []; // {x,z,h,ix,iz}
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const x = minX + (ix + 0.5) * STEP, z = minZ + (iz + 0.5) * STEP;
    const tops = [...new Set(world.heights(x, z).map(h => Math.round(h * 100) / 100))];
    if (underground && tops.length > 1) colTops.set(colKey(ix,iz), tops);
    const here = [];
    for (const h of tops) {
      if (world.blocked(x, z, h) || world.dangerous(x, z, h)) continue;
      here.push(nodes.length);
      nodes.push({ x, z, h, ix, iz });
    }
    if (here.length) cols.set(colKey(ix,iz), here);
  }
  if (!athletic && rims) dropEdgeSpots(world, nodes, cols);
  const springs = parts.filter(p => p.spring);
  const lifts = new Map();
  for (const p of frozen.filter(p => p.lift)) { if (!lifts.has(p.lift)) lifts.set(p.lift, []); lifts.get(p.lift).push(p); }
  const inside = (p, x, z) => {
    const a = -(p.rot?.[1] || 0), dx = x - p.pos[0], dz = z - p.pos[2];
    const lx = dx * Math.cos(a) + dz * Math.sin(a), lz = -dx * Math.sin(a) + dz * Math.cos(a);
    return Math.abs(lx) <= p.size[0] / 2 && Math.abs(lz) <= p.size[2] / 2;
  };
  const near = (n, part) => inside(part, n.x, n.z) && Math.abs(n.h - (part.pos[1] + part.size[1] / 2)) < 0.05;
  for (const n of nodes) {
    n.spring = springs.find(p => near(n, p))?.spring || 0;
    for (const [id, ends] of lifts) if (ends.some(p => near(n, p))) n.lift = id;
  }
  const nodeAt = (x, z, h, tol = 0.2) => {
    const ix = Math.floor((x - minX) / STEP), iz = Math.floor((z - minZ) / STEP);
    const list = cols.get(colKey(ix,iz)) || [];
    let best = -1, bd = tol;
    for (const i of list) { const d = Math.abs(nodes[i].h - h); if (d <= bd) { bd = d; best = i; } }
    return best;
  };
  // the standing spot closest to a named place (a prop moved onto it should not hide the place)
  const nearest = (x, z, h, radius = 1.6, tol = 0.35) => {
    const r = Math.ceil(radius / STEP), cx = Math.floor((x - minX) / STEP), cz = Math.floor((z - minZ) / STEP);
    let best = -1, bd = Infinity;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      for (const i of cols.get(colKey(cx+dx,cz+dz)) || []) {
        const n = nodes[i];
        if (Math.abs(n.h - h) > tol) continue;
        const d = Math.hypot(n.x - x, n.z - z);
        if (d <= radius && d < bd) { bd = d; best = i; }
      }
    }
    return best;
  };
  const liftNodes = new Map();
  nodes.forEach((n, i) => { if (n.lift) { if (!liftNodes.has(n.lift)) liftNodes.set(n.lift, []); liftNodes.get(n.lift).push(i); } });

  // (2026-11-24, docs chapter 49) a node's neighbours depend only on the stage: kept once worked out (every search worked
  // them out again: on a course the jump arcs, most of a build's time)
  const known = [new Array(nodes.length), new Array(nodes.length)];
  function neighbours(i, opts = {}) {
    const k = opts.athletic ? 1 : 0;
    return known[k][i] || (known[k][i] = neighboursOf(i, opts));
  }
  // (2026-12-08, docs chapter 65) the test play's own walk from spot n straight to spot m (walkingPhysics.advanceWalker:
  // x and z in turns, so the body slides along what it brushes, and steps up faces of a step or less): where it ends
  function walk(n, m, y) {
    let q = { x: n.x, y, z: n.z, vy: 0 };
    for (let i = 0; i < 24; i++) {
      const dx = m.x - q.x, dz = m.z - q.z, d = Math.hypot(dx, dz);
      if (d < 0.05) break;
      const s = Math.min(d, 0.06) / d;
      q = advanceWalker(world, q, dx * s, dz * s, 1 / 120);
    }
    return q;
  }
  const arrives = (q, m) => Math.hypot(m.x - q.x, m.z - q.z) < 0.05 && Math.abs(q.y - m.h) < 0.06;
  // (the same chapter) a step up between two spots, as the walker meets the faces: at each quarter of the way the
  // highest floor within a step of the feet that leaves the body free; the feet must end on m. A walker keeps a little
  // off the line (it turns to the next spot within 0.35 m of this one): the body is also tried CLIMB_SIDE to either side
  // of the line, so a way up does not graze the corner of a face too high to step. Where that fails only because the
  // body brushes something on the way (a merlon beside the top of a wall's stair), the walk itself decides: on the line
  // and WALK_SIDE to either side (a corner a little off the line still stops it, as on the island's slope).
  function climbs(n, m) {
    const d = Math.hypot(m.x - n.x, m.z - n.z) || 1, px = -(m.z - n.z) / d * CLIMB_SIDE, pz = (m.x - n.x) / d * CLIMB_SIDE;
    let y = n.h, brushed = false;
    for (const t of [0.25, 0.5, 0.75, 1]) {
      const x = n.x + (m.x - n.x) * t, z = n.z + (m.z - n.z) * t;
      const f = world.floor(x, z, y);
      if (f >= y - 0.05) y = f;
      if (world.blocked(x, z, y) || world.blocked(x + px, z + pz, y) || world.blocked(x - px, z - pz, y)) { brushed = true; break; }
    }
    if (!brushed) return Math.abs(y - m.h) < 0.06;
    const o = WALK_SIDE;
    return [0, o, -o].every(k => arrives(walk({ x: n.x + px / CLIMB_SIDE * k, z: n.z + pz / CLIMB_SIDE * k }, { x: m.x + px / CLIMB_SIDE * k, z: m.z + pz / CLIMB_SIDE * k, h: m.h }, n.h), { x: m.x + px / CLIMB_SIDE * k, z: m.z + pz / CLIMB_SIDE * k, h: m.h }));
  }
  // (the same chapter) a step across a corner whose half-way point is not free: the walk decides (it slides round a
  // corner it brushes, as at the bridge end beside the lake island's landmark; a post standing on the corner stops it)
  function pinched(n, m) {
    const y = Math.max(n.h, m.h);
    const x=(n.x+m.x)/2,z=(n.z+m.z)/2,d=Math.hypot(m.x-n.x,m.z-n.z),px=-(m.z-n.z)/d*.15,pz=(m.x-n.x)/d*.15;
    if (!world.blocked(x,z,y) && !world.blocked(x+px,z+pz,y) && !world.blocked(x-px,z-pz,y)) return false;
    return ![0,1,-1].every(side=>arrives(walk({x:n.x+px*side,z:n.z+pz*side},{x:m.x+px*side,z:m.z+pz*side,h:y},y),{x:m.x+px*side,z:m.z+pz*side,h:y}));
  }
  function neighboursOf(i, opts = {}) {
    const n = nodes[i], out = [];
    let ledge = false;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const list = cols.get(colKey(n.ix+dx,n.iz+dz));
      let same = false;
      if (list) for (const j of list) {
        const m = nodes[j], rise = m.h - n.h;
        if (rise <= WALKING.stepHeight + 0.01 && rise >= (athletic ? -6 : -WALKING.stepHeight - 0.01)) {
          if (rise > -WALKING.stepHeight - 0.01) same = true;
          // (2026-12-09, docs chapter 69) a drop lands on the first floor under the feet: not through a slab to the floor
          // under it (from the ground floor into the cellar, from an upper floor to the one below)
          else if ((colTops.get(colKey(n.ix+dx,n.iz+dz)) || []).some(t => t > m.h + 0.05 && t <= n.h + WALKING.stepHeight + 0.01)) continue;
          // (2026-12-08, docs chapter 65) a step up is walked as the test play walks it: a spot on the edge between two
          // faces holds both heights (0.60 m and 1.37 m on a 2 m ground cell's edge, and 1.11 m of the cell beside),
          // so a 0.77 m face was taken as two steps of 0.51 m and 0.26 m; the body (0.35 m round) is stopped there
          if (rise > 0.05 && !climbs(n, m)) continue;
          // (the same chapter) a step across a corner: the body must also pass half-way (a tree trunk or a lamp post on
          // the corner between two free spots stopped the walker crossing a big town)
          if (dx && dz && rise <= 0.05 && rise >= -0.05 && pinched(n, m)) continue;
          out.push(j);
        }
      }
      if (!same) ledge = true;
    }
    // (2026-12-07, docs chapter 62) a plan's jumpZone (a town's course): jumps looked for only inside it
    if (opts.athletic && (!jumpZone || jumpZone.some(([x0, z0, x1, z1]) => n.x >= x0 && n.x <= x1 && n.z >= z0 && n.z <= z1))) {
      if (ledge) {
        for (const [dx,dz] of jumpOffsets) {
          const list = cols.get(colKey(n.ix+dx,n.iz+dz));
          if (!list) continue;
          for (const j of list) {
            const m = nodes[j], rise = m.h - n.h;
            if (rise > JUMP.rise || rise < -6) continue;
            // the arc must clear walls and railings: sample above the higher end
            const top = Math.max(n.h, m.h) + 0.45;
            let clear = true;
            for (const t of [0.33, 0.66]) if (world.blocked(n.x + (m.x - n.x) * t, n.z + (m.z - n.z) * t, top)) { clear = false; break; }
            if (clear) out.push(j);
          }
        }
      }
      if (n.spring) {
        const apex = n.spring * n.spring / (2 * WALKING.gravity);
        const r = Math.ceil(4.5 / STEP);
        for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
          const list = cols.get(colKey(n.ix+dx,n.iz+dz));
          if (!list) continue;
          for (const j of list) { const rise = nodes[j].h - n.h; if (rise <= apex - 0.15 && rise > 0.6) out.push(j); }
        }
      }
      if (n.lift) for (const j of liftNodes.get(n.lift) || []) if (j !== i) out.push(j);
    }
    return out;
  }

  function search(from, { athletic: ath = athletic, allow = null, blockedNodes = null } = {}) {
    const prev = new Int32Array(nodes.length).fill(-2);
    if (from < 0) return { prev, reached: () => false };
    const queue = [from];
    prev[from] = -1;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      for (const j of neighbours(i, { athletic: ath })) {
        if (prev[j] !== -2) continue;
        const m = nodes[j];
        if (allow && !allow(m.x, m.h, m.z)) continue;
        if (blockedNodes && blockedNodes(m)) continue;
        prev[j] = i;
        queue.push(j);
      }
    }
    return { prev, reached: j => j >= 0 && prev[j] !== -2, count: queue.length };
  }

  function pathTo(prev, j) {
    const path = [];
    for (let i = j; i >= 0; i = prev[i]) path.push(nodes[i]);
    return path.reverse();
  }

  return { world, nodes, nodeAt, nearest, search, pathTo, neighbours: i => neighbours(i, { athletic }), bounds: { minX, maxX, minZ, maxZ } };
}

// Segment against axis-aligned bounds of solid parts (rotated parts use their enclosing box).
// Each caller creates a static list for one analysis. Reuse its exact box
// bounds across all view rays; never cache a moving world's parts by identity.
const visibilityBounds = new WeakMap();
function visible(parts, from, to, skip) {
  let boxes = visibilityBounds.get(parts);
  if (!boxes) {
    boxes = parts.map(p => {
      const c = Math.abs(Math.cos(p.rot?.[1] || 0)), s = Math.abs(Math.sin(p.rot?.[1] || 0));
      const hx = (p.size[0] * c + p.size[2] * s) / 2, hz = (p.size[0] * s + p.size[2] * c) / 2, hy = p.size[1] / 2;
      return { p, min: [p.pos[0] - hx, p.pos[1] - hy, p.pos[2] - hz], max: [p.pos[0] + hx, p.pos[1] + hy, p.pos[2] + hz] };
    });
    visibilityBounds.set(parts, boxes);
  }
  for (const {p,min,max} of boxes) {
    if (skip(p)) continue;
    let t0 = 0, t1 = 1, hit = true;
    for (let a = 0; a < 3; a++) {
      const d = to[a] - from[a];
      if (Math.abs(d) < 1e-9) { if (from[a] < min[a] || from[a] > max[a]) { hit = false; break; } continue; }
      let ta = (min[a] - from[a]) / d, tb = (max[a] - from[a]) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) { hit = false; break; }
    }
    if (hit && t1 > 0.02 && t0 < 0.97) return false;
  }
  return true;
}

// (2026-12-10, docs chapter 72) edges a walker can step off: on every walkable box the walker reaches, spots just past
// each side where its middle has no floor of its own and the floor below is more than a step down ("seams": recheck 11
// found a 0.3 m strip between a 0.6 m road and 0.25 m shallow water where the walker fell to under the island). For one
// spot on each side the game's own walker (advanceWalker) stops there and must end on a floor, not under all of them.
export function edgeFallSpots(world, nav, reached, { every = 2, maxWalks = 80 } = {}) {
  const spots = [];
  for (const p of world.parts) {
    if (p.type !== 'box' || !isWalkable(p) || !(p.size[0] > 0.6 && p.size[2] > 0.6)) continue;
    const top = p.pos[1] + p.size[1] / 2, a = p.rot?.[1] || 0, c = Math.cos(a), s = Math.sin(a);
    const hx = p.size[0] / 2, hz = p.size[2] / 2;
    for (const [ux, uz, len, off] of [[1, 0, p.size[2], hx], [-1, 0, p.size[2], hx], [0, 1, p.size[0], hz], [0, -1, p.size[0], hz]]) {
      let first = null, n = 0;
      for (let t = -len / 2 + 0.5; t <= len / 2 - 0.5 + 1e-6; t += every) {
        const at = d => { const lx = ux ? ux * d : t, lz = uz ? uz * d : t; return [p.pos[0] + lx * c + lz * s, p.pos[2] - lx * s + lz * c]; };
        const [x, z] = at(off + 0.15);
        if (world.floor(x, z, top, 0) !== -Infinity || world.blocked(x, z, top) || world.dangerous(x, z, top)) continue;
        if (!world.heights(x, z).some(h => h < top - WALKING.stepHeight)) continue;
        const [ix, iz] = at(off - 0.4);
        const node = nav.nodeAt(ix, iz, top, 0.3);
        if (node < 0 || !reached(node)) continue;
        n++;
        first ||= { x, z, top, out: [ux * c + uz * s, -ux * s + uz * c] };
      }
      if (first) spots.push({ ...first, count: n });
    }
  }
  const fell = [];
  for (const q of spots.slice(0, maxWalks)) {
    const lowest = Math.min(...world.heights(q.x, q.z));
    let st = { x: q.x, y: q.top, z: q.z, vy: 0 };
    // (it stops there, or walks along the edge: walking straight on, it drops clear of the face and lands either way)
    let wet = false;
    for (let i = 0; i < 90 && !wet; i++) { st = advanceWalker(world, st, 0, 0, 1 / 60); wet = world.dangerous(st.x, st.z, st.y); }
    // (into water or another danger the play puts the walker back: that is a fall the game handles)
    if (!wet && st.y < lowest - 1) fell.push({ x: +q.x.toFixed(1), z: +q.z.toFixed(1), top: +q.top.toFixed(2) });
  }
  return { seams: spots.reduce((s, q) => s + q.count, 0), sides: spots.length, fell };
}

// Walk around bends and down steps on the actual paths as well as standing on
// rims. Start two nodes before a height change, with the game's waypoint radius:
// cutting a corner can put the circular body between two different treads.
export function routeFallSpots(world, paths) {
  const seen = new Set(), fell = [];
  let walked = 0;
  for (const path of paths) for (let k = 1; k < path.length; k++) {
    if (Math.abs(path[k].h - path[k - 1].h) < 0.05) continue;
    const way = path.slice(Math.max(0, k - 2), k + 3);
    const a = way[0], key = way.map(p => `${p.x},${p.h},${p.z}`).join('/');
    if (seen.has(key)) continue;
    seen.add(key); walked++;
    let st = { x: a.x, y: a.h, z: a.z, vy: 0 }, i = 1, wet = false;
    const bottom = Math.min(...way.map(p => p.h));
    for (let frame = 0; frame < 90 && i < way.length && !wet; frame++) {
      const b = way[i], dx = b.x - st.x, dz = b.z - st.z, d = Math.hypot(dx, dz);
      if (d < 0.35) { i++; continue; }
      st = advanceWalker(world, st, dx / d * WALKING.speed / 60, dz / d * WALKING.speed / 60, 1 / 60);
      wet = world.dangerous(st.x, st.z, st.y);
      if (!wet && st.y < bottom - 1) { fell.push({ x: +st.x.toFixed(2), z: +st.z.toFixed(2), top: a.h }); break; }
    }
  }
  return { walked, fell };
}

export function analyzeStage(objects, plan) {
  if(plan.underwater){
    const r=inspectUnderwaterStage(objects,plan,{audit:false});
    const checks=[{id:'dive',ok:r.ok,label:'水中の全経路と桟橋への脱出',detail:`${r.routes.filter(x=>x.ok).length}/${r.routes.length}経路`}];
    return {ok:r.ok,checks,metrics:{},unreachable:[],mainPath:[]};
  }
  const mode = plan.mode;
  // A stair-only indoor course uses the walking graph. Long drop links in a
  // jumping graph cannot stand in for passages through solid floor slabs.
  const athletic = mode === 'athletic' && plan.course?.shape !== 'indoor_stairs';
  const nav = buildNavigation(objects, { athletic, jumpZone: plan.jumpZone || null });
  const { nodes, nodeAt, search, pathTo } = nav;
  const checks = [];
  if (plan.course?.modules?.includes('dive')) {
    const routes = checkDiveRoutes(objects);
    checks.push({id:'dive',ok:routes.length>0&&routes.every(r=>r.ok&&r.submerged>0),label:'水中区間の入口から潜り、出口の岸へ上がれる',detail:`${routes.filter(r=>r.ok).length}/${routes.length}区間をゲームと同じ泳ぎで確認`});
  }
  const at = p => nav.nearest(p[0], p[2], p[1]);
  const spawn = at(plan.anchors.spawn), goal = at(plan.anchors.goal);
  const fromSpawn = search(spawn);
  const unreachable = [];
  // (2026-12-07, docs chapter 62) the way back, for every district at once: one search on the reversed steps among
  // the nodes reached from the start (a node that leads back is itself reached, so the answer is the same as a
  // search from each district; a town has hundreds of rooms, and one search each was most of its build time)
  let backSet = null;
  const leadsBack = j => {
    if (!backSet) {
      backSet = new Uint8Array(nodes.length);
      const into = new Map();
      for (let i = 0; i < nodes.length; i++) if (fromSpawn.reached(i)) for (const k of nav.neighbours(i)) { if (!into.has(k)) into.set(k, []); into.get(k).push(i); }
      const queue = [spawn]; backSet[spawn] = 1;
      for (let q = 0; q < queue.length; q++) for (const i of into.get(queue[q]) || []) if (!backSet[i]) { backSet[i] = 1; queue.push(i); }
    }
    return backSet[j] === 1;
  };
  for (const d of plan.districts || []) {
    const j = at(d.p);
    const ok = fromSpawn.reached(j);
    const back = !athletic && ok ? leadsBack(j) : ok;
    if (!ok || !back) unreachable.push({ ...d, node: j, oneWay: ok && !back });
  }
  checks.push({ id: 'reach', ok: unreachable.length === 0, label: athletic ? 'スタートから全区間・ゴールへ到達できる' : 'スタートから全エリアへ行って戻れる', detail: unreachable.length ? `未到達: ${unreachable.map(u => u.name + (u.oneWay ? '（戻れない）' : '')).join('、')}` : `${(plan.districts || []).length}地点を確認` });

  const metrics = {};
  // (2026-12-10, docs chapter 72) stepping off an edge ends on a floor (edgeFallSpots)
  {
    const e = edgeFallSpots(nav.world, nav, k => fromSpawn.reached(k));
    const routes = athletic ? { walked: 0, fell: [] } : routeFallSpots(nav.world, (plan.districts || []).map(d => at(d.p)).filter(j => fromSpawn.reached(j)).map(j => pathTo(fromSpawn.prev, j)));
    e.fell.push(...routes.fell);
    checks.push({ id: 'edges', ok: e.fell.length === 0, label: '段差の縁から踏み外しても、下の床に着く', detail: e.fell.length ? `床を抜けて落ちる所: ${e.fell.slice(0, 3).map(f => `(${f.x}, ${f.z})`).join('、')}${e.fell.length > 3 ? ` ほか${e.fell.length - 3}か所` : ''}` : `床のない縁 ${e.sides}辺（${e.seams}か所）を歩いて確かめた` });
    metrics.edgeSeams = e.seams;
    metrics.walkedStepCorners = routes.walked;
  }
  let mainPath = [];
  if (fromSpawn.reached(goal)) {
    mainPath = pathTo(fromSpawn.prev, goal);
    let len = 0;
    for (let i = 1; i < mainPath.length; i++) len += Math.hypot(mainPath[i].x - mainPath[i - 1].x, mainPath[i].h - mainPath[i - 1].h, mainPath[i].z - mainPath[i - 1].z);
    const a = plan.anchors.spawn, b = plan.anchors.goal;
    const straight = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    metrics.pathLength = Math.round(len);
    metrics.linearity = +(straight / Math.max(len, 1)).toFixed(2);
    metrics.climb = Math.round(mainPath.reduce((s, n, i) => s + (i ? Math.max(0, n.h - mainPath[i - 1].h) : 0), 0) * 10) / 10;
  }
  // FPS: count independent routes between the bases
  if (mode === 'fps' && plan.routes) {
    const routes = plan.routes.map(r => ({ id: r.id, name: r.name, ok: search(spawn, { allow: (x, y, z) => plan.neutral(x) || r.test(x, y, z) }).reached(goal) }));
    metrics.routes = routes.filter(r => r.ok).length;
    checks.push({ id: 'routes', ok: metrics.routes >= 3, label: '拠点間に独立した3ルートがある', detail: routes.map(r => `${r.name}: ${r.ok ? '通行可' : '不可'}`).join(' / ') });
    // symmetry: path length from each base to the centre
    const centre = nodeAt(0, plan.districts.find(d => d.id === 'center').p[2], 0, 0.4);
    const ra = search(spawn), rb = search(goal);
    const da = ra.reached(centre) ? pathTo(ra.prev, centre).length : 0, db = rb.reached(centre) ? pathTo(rb.prev, centre).length : 0;
    metrics.balance = da && db ? +(Math.min(da, db) / Math.max(da, db)).toFixed(2) : 0;
    checks.push({ id: 'balance', ok: metrics.balance >= 0.9, label: '両拠点から中央までの距離がつり合う', detail: `比 ${metrics.balance}` });
  }
  // Free: a loop (no single bridge cuts the town in two)
  if (mode === 'free' && plan.bridges?.length) {
    const cut = plan.bridges.map(b => {
      const s = search(spawn, { blockedNodes: n => Math.hypot(n.x - b.p[0], n.z - b.p[2]) < 3.2 });
      return (plan.districts || []).every(d => s.reached(at(d.p)));
    });
    metrics.loop = cut.every(Boolean);
    checks.push({ id: 'loop', ok: metrics.loop, label: '橋を1本使わなくても全エリアを回れる（一周できる）', detail: cut.map((ok, i) => `橋${i + 1}なし: ${ok ? '回れる' : '分断'}`).join(' / ') });
  }
  // Athletic: jumps used and the hazard count along the main path
  if (athletic) {
    let jumps = 0, springs = 0;
    for (let i = 1; i < mainPath.length; i++) {
      const a = mainPath[i - 1], b = mainPath[i];
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (b.h - a.h > 0.65 && a.spring) { springs++; continue; }
      // a jump the course asks for: over a gap (nothing to stand on half-way) or up more than a step
      const mid = nav.nodeAt((a.x + b.x) / 2, (a.z + b.z) / 2, Math.max(a.h, b.h), 0.7);
      if ((d > 0.75 && mid < 0) || b.h - a.h > 0.65) jumps++;
    }
    metrics.jumps = jumps;
    metrics.springs = springs;
    const cps = objects.filter(o => o.role === 'checkpoint').length;
    metrics.checkpoints = cps;
    checks.push({ id: 'goal', ok: fromSpawn.reached(goal), label: 'ゴールまでジャンプ・バネ・リフトで到達できる', detail: fromSpawn.reached(goal) ? `ジャンプ${jumps}回・登り${metrics.climb}m` : '到達できません' });
  }
  // Landmark visible from the places people stand
  if (plan.anchors.landmarkTop) {
    // moving parts (frozen copies for the walk check) do not hide the landmark for good
    const solids = nav.world.parts.filter(p => (p.role === 'wall' || p.role === 'platform') && !/_d\d/.test(p.id));
    const lmIds = new Set(objects.filter(o => isDiorama(o) && o.diorama.kind === 'landmark').map(o => o.id));
    const sample = nodes.filter((n, i) => i % 23 === 0).slice(0, 260);
    let seen = 0;
    for (const n of sample) if (visible(solids, [n.x, n.h + 1.6, n.z], plan.anchors.landmarkTop, p => lmIds.has(p.dioramaOwner))) seen++;
    metrics.landmarkVisibility = sample.length ? Math.round(seen / sample.length * 100) : 0;
    const skip = p => lmIds.has(p.dioramaOwner);
    let fromStart = visible(solids, [plan.anchors.spawn[0], plan.anchors.spawn[1] + 1.6, plan.anchors.spawn[2]], plan.anchors.landmarkTop, skip);
    // or within the first steps along the main path (the goal should show itself within the first 30 m)
    let near = false;
    if (!fromStart && mainPath.length) {
      let walked = 0;
      for (let i = 1; i < mainPath.length && walked < 30; i++) {
        walked += Math.hypot(mainPath[i].x - mainPath[i - 1].x, mainPath[i].z - mainPath[i - 1].z);
        if (i % 3 === 0 && visible(solids, [mainPath[i].x, mainPath[i].h + 1.6, mainPath[i].z], plan.anchors.landmarkTop, skip)) { near = true; break; }
      }
    }
    checks.push({ id: 'landmark', ok: metrics.landmarkVisibility >= 50 && (fromStart || near), label: 'スタート付近と立ち位置の多くから目印が見える', detail: `立ち位置の${metrics.landmarkVisibility}%から見える・${fromStart ? 'スタートから見える' : near ? '歩き出してすぐ見える' : 'スタート付近から見えない'}` });
  }
  // Expressive-range style numbers
  const levels = new Map();
  // only heights a player can actually get to count (wall tops and unreachable roofs do not)
  nodes.forEach((n, i) => { if (!fromSpawn.reached(i)) return; const k = Math.round(n.h * 2) / 2; levels.set(k, (levels.get(k) || 0) + 1); });
  metrics.levels = [...levels.values()].filter(c => c > 30).length;
  metrics.walkableArea = Math.round(nodes.length * STEP * STEP);
  const area = (nav.bounds.maxX - nav.bounds.minX) * (nav.bounds.maxZ - nav.bounds.minZ);
  metrics.density = +(1 - Math.min(1, metrics.walkableArea / Math.max(area, 1))).toFixed(2);
  const minLevels = plan.minLevels ?? 3;
  if (minLevels > 1) checks.push({ id: 'levels', ok: metrics.levels >= minLevels, label: `高低差（${minLevels}段以上の歩ける高さ）がある`, detail: `${metrics.levels}段` });
  // Alternatives: with any one listed passage closed (a stair, a gate, a branch of the course, a stretch of road),
  // every target is still reached from the start, i.e. no single passage is the only way
  if (plan.alternatives?.length) {
    const targets = plan.altTargets || plan.districts || [];
    const rows = plan.alternatives.map(a => {
      const [x0, z0, x1, z1] = a.box, y0 = a.y0 ?? -99, y1 = a.y1 ?? 99;
      const s = search(spawn, { blockedNodes: n => n.x >= x0 && n.x <= x1 && n.z >= z0 && n.z <= z1 && n.h >= y0 && n.h <= y1 });
      const lost = targets.filter(d => !s.reached(at(d.p)));
      return { name: a.name, ok: !lost.length, lost };
    });
    metrics.alternatives = rows.filter(r => r.ok).length;
    checks.push({ id: 'alternatives', ok: rows.every(r => r.ok), label: plan.altLabel || '通り道を1つ使えなくても全エリアへ行ける', detail: rows.map(r => `${r.name}なし: ${r.ok ? '行ける' : r.lost.map(d => d.name).join('・') + 'へ行けない'}`).join(' / ') });
  }
  // checks a plan type adds for itself (bomb sites, hills, ...)
  if (plan.customChecks) {
    const pathLen = (a, b) => {
      if (a < 0 || b < 0) return 0;
      const s = search(a);
      if (!s.reached(b)) return 0;
      const p = pathTo(s.prev, b);
      let len = 0;
      for (let i = 1; i < p.length; i++) len += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
      return len;
    };
    let solidsForSee = null;
    const see = (a, b) => { solidsForSee ||= nav.world.parts.filter(p => (p.role === 'wall' || p.role === 'platform') && !/_d\d/.test(p.id)); return visible(solidsForSee, a, b, () => false); };
    const extra = plan.customChecks({ path: pathLen, at, nav, search, see });
    checks.push(...extra.checks);
    Object.assign(metrics, extra.metrics);
  }
  // (2026-11-16) the ways of playing the stage carries (mechanics.js): vehicles, the treasure room, hiding spots,
  // falling things, ice, many different sections; only stages that have them get these checks
  if (plan.mechanics && Object.values(plan.mechanics).some(Boolean)) {
    let solidsForSee = null;
    const see = (a, b) => { solidsForSee ||= nav.world.parts.filter(p => (p.role === 'wall' || p.role === 'platform') && !/_d\d/.test(p.id)); return visible(solidsForSee, a, b, () => false); };
    const extra = mechanicChecks(objects, plan, { nav, search, at, see });
    checks.push(...extra.checks);
    Object.assign(metrics, extra.metrics);
  }
  // (2026-12-09, docs chapter 68) the flow of play (flow.js): keys before their doors, the goal without the shortcuts,
  // no state that leaves a player stuck; only stages with a flow get these checks
  if (plan.flow?.steps?.length) {
    const extra = flowChecks(objects, plan, nav);
    checks.push(...extra.checks);
    Object.assign(metrics, extra.metrics);
  }
  return { ok: checks.every(c => c.ok), checks, metrics, unreachable, nav };
}
