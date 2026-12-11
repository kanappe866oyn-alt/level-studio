import { createSpatialWorld, getBounds, localXZ, worldXZ, WALKING } from './spatialGeometry.js';
import { segmentHitsBox } from './spatialSightlines.js';
import { PLAYER_EYE_HEIGHT } from './worldScale.js';

// Openings are recovered from the actual, current wall segments. A sill fills
// the gap at floor level, so a window never becomes a walking entrance.
export function entranceSpots(objects) {
  const groups = new Map();
  for (const wall of objects) {
    const key = wall.id.match(/^shell_(\d+)_\d+$/)?.[1];
    if (key === undefined || wall.role !== 'wall') continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(wall);
  }
  const spots = [];
  for (const walls of groups.values()) {
    const bottom = wall => wall.pos[1] - wall.size[1] / 2;
    const floor = Math.min(...walls.map(bottom));
    const basis = walls[0];
    const spans = walls.flatMap(wall => {
      const [u, offset] = localXZ(basis, wall.pos[0], wall.pos[2]);
      const parallel = Math.abs(Math.sin(wall.rot[1] - basis.rot[1])) < .01;
      return bottom(wall) <= floor + .08 && parallel && Math.abs(offset) < .12
        ? [[u - wall.size[0] / 2, u + wall.size[0] / 2]] : [];
    }).sort((a, b) => a[0] - b[0]);
    let right = spans[0]?.[1] ?? 0;
    for (const [low, high] of spans.slice(1)) {
      const width = low - right;
      if (width >= 1.15 && width <= 4.6) {
        const centre = (low + right) / 2;
        for (const inward of [0, .55, -.55]) {
          const [x, z] = worldXZ(basis, centre, inward);
          spots.push([x, floor, z]);
        }
      }
      right = Math.max(right, high);
    }
  }
  for (const door of objects.filter(o => o.role === 'door')) {
    const floor = door.pos[1] - door.size[1] / 2;
    for (const side of [-1, 1]) {
      const [x, z] = worldXZ(door, 0, side * (door.size[2] / 2 + .6));
      spots.push([x, floor, z]);
    }
  }
  const ground = objects.find(o => o.role === 'ground');
  if (ground) {
    const bounds = getBounds(ground);
    for (const path of objects.filter(o => o.role === 'corridor' && o.type === 'box')) {
      const xAxis = path.size[0] > path.size[2];
      const long = xAxis ? path.size[0] : path.size[2];
      const short = xAxis ? path.size[2] : path.size[0];
      if (long < 3 || long < 1.5 * short) continue;
      for (const sign of [-1, 1]) {
        const d = sign * (long / 2 - .35);
        const [x, z] = worldXZ(path, xAxis ? d : 0, xAxis ? 0 : d);
        const edge = Math.min(x - bounds.minX, bounds.maxX - x, z - bounds.minZ, bounds.maxZ - z);
        if (edge >= 0 && edge <= 2.5) spots.push([x, path.pos[1] + path.size[1] / 2, z]);
      }
    }
  }
  return spots;
}

export function stageFocus(objects, space) {
  if (space?.status !== 'applied' || typeof space.focus !== 'string') return null;
  const chosen = objects.find(o => o.id === space.focus);
  if (!chosen) return null;
  if (!['ground', 'platform', 'corridor', 'spawn', 'goal', 'checkpoint', 'objective', 'exit'].includes(chosen.role)) return chosen;
  // A functional zone can be named as the focus. Frame a nearby actual object
  // that gives the zone its identity instead of pointing at a floor marker.
  const reach = Math.max(5, Math.hypot(chosen.size[0], chosen.size[2]) + 4);
  const distance = o => Math.hypot(o.pos[0] - chosen.pos[0], o.pos[2] - chosen.pos[2]);
  const score = o => distance(o) / Math.sqrt(Math.max(.25, o.size[0] * o.size[2]));
  return objects.filter(o => ['prop', 'landmark', 'building', 'vehicle'].includes(o.role) && distance(o) <= reach)
    .sort((a, b) => score(a) - score(b))[0] || null;
}

export function presentationViews(objects, space) {
  const focus = stageFocus(objects, space);
  if (!focus) return [];
  const world = createSpatialWorld(objects);
  const focusPoint = [focus.pos[0], focus.pos[1] + focus.size[1] * .14, focus.pos[2]];
  const blockers = world.parts.filter(o => o.id !== focus.id);
  const makeView = (kind, label, [x, reference, z], loose = false) => {
    const distance = Math.hypot(x - focusPoint[0], z - focusPoint[2]);
    if (distance < 1.6) return null;
    const y = world.floor(x, z, reference);
    if (!Number.isFinite(y) || Math.abs(y - reference) > WALKING.stepHeight || world.dangerous(x, z, y)) return null;
    const position = [x, y + PLAYER_EYE_HEIGHT, z];
    if (!loose && blockers.some(o => segmentHitsBox(position, focusPoint, o))) return null;
    // A lamp post or sign just beside the line still fills a fifth of the picture: the two edges of the subject must be seen too.
    const side = [Math.cos(Math.atan2(focusPoint[0] - x, focusPoint[2] - z)), Math.sin(Math.atan2(focusPoint[0] - x, focusPoint[2] - z))];
    const half = Math.min(2.5, .35 * Math.max(focus.size[0], focus.size[2]));
    if (!loose) for (const s of [-1, 1]) {
      const edge = [focusPoint[0] + side[0] * half * s, focusPoint[1], focusPoint[2] - side[1] * half * s];
      if (blockers.some(o => segmentHitsBox(position, edge, o))) return null;
    }
    const target = [focusPoint[0], Math.max(focusPoint[1], position[1] - distance * .26), focusPoint[2]];
    return { kind, label, feet: [x, y, z], position, target, focusId: focus.id };
  };
  const starts = objects.filter(o => o.role === 'spawn').map(o => [o.pos[0], o.pos[1] - o.size[1] / 2, o.pos[2]]);
  // Of the viewpoints that see the subject, the entrance shows most of what the place holds (shelves along an aisle, stalls along a lane):
  // the one whose view cone takes in the most distinct things (a tie keeps the first, the marked start).
  const subjects = objects.filter(o => ['prop', 'building', 'landmark', 'vehicle'].includes(o.role) && o.id !== focus.id && Array.isArray(o.size) && o.size[0] * o.size[2] >= .2);
  const seen = view => {
    const heading = Math.atan2(view.target[0] - view.position[0], view.target[2] - view.position[2]);
    return subjects.filter(o => {
      const dx = o.pos[0] - view.position[0], dz = o.pos[2] - view.position[2], d = Math.hypot(dx, dz);
      if (d < 1 || d > 16) return false;
      const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - heading), Math.cos(Math.atan2(dx, dz) - heading)));
      return turn <= .6 && !blockers.some(b => b.id !== o.id && segmentHitsBox(view.position, [o.pos[0], o.pos[1] + o.size[1] * .3, o.pos[2]], b));
    }).length;
  };
  const candidates = [...starts, ...entranceSpots(objects)].map(p => makeView('entry', '入口', p)).filter(Boolean);
  const richest = list => list.reduce((best, view) => !best || seen(view) > seen(best) ? view : best, null);
  let entry = richest(candidates);
  // Rows of shelves or stalls can hide the subject from every doorway: the entrance then looks toward it through the rows from the doorway that shows most.
  if (!entry) entry = richest([...starts, ...entranceSpots(objects)].map(p => makeView('entry', '入口', p, true)).filter(Boolean));
  // No marked entrance sees the subject (a gate or a row of lanterns stands in the way, or the stage has no walls): the far end of the
  // floor on the side the rest of the stage lies, from the farthest point that sees the subject, is the way in.
  const ground = objects.find(o => o.role === 'ground' && o.type === 'box');
  if (!entry && ground) {
    const b = getBounds(ground), toward = Math.atan2((b.minX + b.maxX) / 2 - focusPoint[0], (b.minZ + b.maxZ) / 2 - focusPoint[2]);
    const level = focus.pos[1] - focus.size[1] / 2, reach = Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ);
    search: for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
      for (let radius = reach; radius >= 6; radius -= 1.5) {
        const angle = toward + turn * Math.PI / 18, x = focusPoint[0] + Math.sin(angle) * radius, z = focusPoint[2] + Math.cos(angle) * radius;
        if (x < b.minX + 1 || x > b.maxX - 1 || z < b.minZ + 1 || z > b.maxZ - 1) continue;
        entry = makeView('entry', '入口', [x, level, z]);
        if (entry) break search;
      }
    }
  }
  const floor = focus.pos[1] - focus.size[1] / 2;
  const range = Math.max(3.5, Math.min(12, 1.35 * Math.max(focus.size[0], focus.size[2])));
  const bearing = entry ? Math.atan2(entry.feet[0] - focusPoint[0], entry.feet[2] - focusPoint[2]) : Math.PI / 4;
  let feature;
  search: for (const radius of [range, range * .7, range * 1.4]) {
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]) {
      const angle = bearing + turn * Math.PI / 8;
      feature = makeView('feature', '見せ場', [focusPoint[0] + Math.sin(angle) * radius, floor, focusPoint[2] + Math.cos(angle) * radius]);
      if (feature) break search;
    }
  }
  return [entry, feature].filter(Boolean);
}
