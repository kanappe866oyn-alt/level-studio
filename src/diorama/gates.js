// Stage 7 of the finishing work (2026-11-16): the ways in and out of a stage, recorded the same way for every type, so a
// later step can join one stage's exit to another's entrance (joining itself is not made here).
// A gate: { id, role, name, p: [x, y, z] (the floor point), facing: [dx, dz] (unit: the way a player faces there —
// into the stage at an entrance, onward at an exit), height (the floor's height), width (the walkable width across the
// facing, metres), edge: { side: 'north' | 'south' | 'east' | 'west', distance } (the island edge nearest the gate) }.
//   free and athletic: one entrance (the start) and one exit (the goal)
//   FPS: both teams' spawns are entrances and exits (a match has no goal to leave by)
// Looked up from the plan's anchors and districts and measured on the built objects (the walk's own geometry).
import { createSpatialWorld } from '../core/spatialGeometry.js';

const r2 = v => Math.round(v * 100) / 100;
function islandBounds(objects) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) if (o.role === 'diorama' && o.diorama?.kind === 'terrain') { x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2); z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2); }
  return Number.isFinite(x0) ? { x0, x1, z0, z1 } : null;
}
// the walkable width across `facing` at p: step sideways both ways while the floor stays at p's height and is free
function widthAt(world, p, facing) {
  const nx = -facing[1], nz = facing[0];
  let w = 0;
  for (const s of [-1, 1]) {
    let d = 0;
    for (let t = 0.25; t <= 12; t += 0.25) {
      const x = p[0] + nx * t * s, z = p[2] + nz * t * s;
      const f = world.floor(x, z, p[1] + 0.6);
      if (!Number.isFinite(f) || Math.abs(f - p[1]) > 0.35 || world.blocked(x, z, f) || world.dangerous(x, z, f)) break;
      d = t;
    }
    w += d;
  }
  return r2(w + 0.25);
}
function facingTo(from, to) {
  const dx = to[0] - from[0], dz = to[2] - from[2], d = Math.hypot(dx, dz);
  return d > 0.01 ? [r2(dx / d), r2(dz / d)] : [0, 1];
}
function edgeOf(b, p) {
  if (!b) return null;
  const sides = [['west', p[0] - b.x0], ['east', b.x1 - p[0]], ['north', p[2] - b.z0], ['south', b.z1 - p[2]]];
  const [side, distance] = sides.reduce((m, s) => (s[1] < m[1] ? s : m));
  return { side, distance: r2(distance) };
}

export function stageGates(objects, plan, mode) {
  const world = createSpatialWorld(objects);
  const b = islandBounds(objects);
  const a = plan.anchors || {};
  const ds = plan.districts || [];
  // the standable floor at an anchor, or the nearest one around it (a goal written at a hall's centre may stand in its
  // table, a goal on a mound inside the mound's top): rings of 0.5 m out to 6 m, the smallest height change first
  const standable = (x, z, y) => { const f = world.floor(x, z, y + 0.6); return Number.isFinite(f) && !world.blocked(x, z, f) && !world.dangerous(x, z, f) ? f : null; };
  const ground = p => {
    const here = standable(p[0], p[2], p[1]);
    if (here !== null && Math.abs(here - p[1]) < 1) return [p[0], here, p[2]];
    let best = null;
    for (let r = 0.5; r <= 6 && !best; r += 0.5) for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = p[0] + Math.cos(a) * r, z = p[2] + Math.sin(a) * r;
      const f = standable(x, z, p[1] + 1);
      if (f !== null && Math.abs(f - p[1]) < 2.5 && (!best || Math.abs(f - p[1]) < Math.abs(best[1] - p[1]))) best = [x, f, z];
    }
    return best || p;
  };
  const gate = (id, role, name, p0, toward) => {
    const p = ground(p0);
    const facing = facingTo(p, toward);
    return { id, role, name, p: p.map(r2), facing, height: r2(p[1]), width: widthAt(world, p, facing), edge: edgeOf(b, p) };
  };
  const start = a.spawn;
  if (!start) return { entrances: [], exits: [] };
  const middle = [(b ? (b.x0 + b.x1) / 2 : 0), 0, (b ? (b.z0 + b.z1) / 2 : 0)];
  if (mode === 'fps') {
    // the two spawns are the two pieces of kind 'base' (the team pads); the start is in the first
    const bases = objects.filter(o => o.role === 'diorama' && o.diorama?.kind === 'base');
    const near = (o, p) => Math.hypot(o.pos[0] - p[0], o.pos[2] - p[2]);
    const own = [...bases].sort((x, y) => near(x, start) - near(y, start))[0];
    const otherBase = bases.filter(o => o !== own).sort((x, y) => near(y, start) - near(x, start))[0];
    const other = otherBase ? [otherBase.pos[0], start[1], otherBase.pos[2]] : [-start[0], start[1], start[2]];
    const ga = gate('spawn_a', 'entrance', own?.name || '出撃地点A', start, middle);
    const gb = gate('spawn_b', 'entrance', otherBase?.name || '出撃地点B', other, middle);
    return { entrances: [ga, gb], exits: [{ ...ga, role: 'exit' }, { ...gb, role: 'exit' }] };
  }
  // free and athletic: in at the start, facing the first place on the way; out at the goal, facing on from the last
  const firstStop = ds.find(d => d.p && Math.hypot(d.p[0] - start[0], d.p[2] - start[2]) > 2)?.p || a.goal || middle;
  const goal = a.goal || ds[ds.length - 1]?.p || start;
  const lastStop = [...ds].reverse().find(d => d.p && Math.hypot(d.p[0] - goal[0], d.p[2] - goal[2]) > 2)?.p || start;
  const entrance = gate('start', 'entrance', ds.find(d => d.p && Math.hypot(d.p[0] - start[0], d.p[2] - start[2]) < 2)?.name || 'スタート', start, firstStop);
  const gp = ground(goal), back = facingTo(lastStop, gp);
  const exit = { id: 'goal', role: 'exit', name: ds.find(d => d.p && Math.hypot(d.p[0] - goal[0], d.p[2] - goal[2]) < 2.5)?.name || 'ゴール', p: gp.map(r2), facing: back, height: r2(gp[1]), width: widthAt(world, gp, back), edge: edgeOf(b, gp) };
  return { entrances: [entrance], exits: [exit] };
}
