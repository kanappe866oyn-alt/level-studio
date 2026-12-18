import { getBounds, createSpatialWorld, WALKING, worldXZ } from './spatialGeometry.js';
import { PLAYER_EYE_HEIGHT } from './worldScale.js';
import { segmentHitsBox, spatialEyeSamples } from './spatialSightlines.js';
import { isRockMountain } from './terrainRockMountains.js';
import { getModelDefault } from './modelCatalog.js';
import { resolvePlayStart } from './playStart.js';

// Ordinary generated rooms and flat scenes need a human-scale inspection too;
// stairs/bridge viewpoints alone leave them with only a distant overview.
export function eyeLevelView(objects, requested = [0, 0, 0]) {
  if (!objects.length) return null;
  const world = createSpatialWorld(objects, {swimming:false});
  const feet = resolvePlayStart(objects, world, requested);
  const [x, y, z] = feet;
  const floor = world.floor(x, z, y);
  if (!Number.isFinite(floor) || Math.abs(floor - y) > .01 || world.blocked(x, z, y) || world.dangerous(x, z, y)) return null;
  const position = [x, y + PLAYER_EYE_HEIGHT, z];
  // Face the closest actual subject, rather than inventing an entrance or a
  // destination. No subjects means a level forward view on the existing floor.
  const subjects = objects.filter(o => ['prop', 'building', 'tree', 'plant', 'rock', 'vehicle', 'landmark'].includes(o.role) &&
    Math.hypot(o.pos[0] - x, o.pos[2] - z) > .5);
  const next = subjects.reduce((best, o) => !best || Math.hypot(o.pos[0] - x, o.pos[2] - z) < Math.hypot(best.pos[0] - x, best.pos[2] - z) ? o : best, null);
  // A nearby flower must not turn the initial human view into a view of one's
  // feet. Keep the real subject's bearing with at most 15 degrees downward.
  const distance = next ? Math.hypot(next.pos[0] - x, next.pos[2] - z) : 0;
  const targetY = next ? Math.max(position[1] - distance * Math.tan(Math.PI / 12), Math.min(position[1], next.pos[1])) : position[1];
  return { kind: 'eye', label: '人の目線', feet, position, target: next ? [next.pos[0], targetY, next.pos[2]] : [x, position[1], z - 5] };
}

// The overview looks down from one corner. In a walled room the default south-east corner can put a wall between the
// camera and the interior, so the corner with the least wall length on the camera's side is used; ties keep the default.
function openDiagonal(objects, target) {
  const walls = objects.filter(o => o.role === 'wall' && o.size[1] >= 1.8 && !o.customModelUrl);
  const defaultCorner = [1, 1];
  if (!walls.length) return defaultCorner;
  const blocked = ([sx, sz]) => walls.reduce((sum, w) => {
    const dx = (w.pos[0] - target[0]) * sx, dz = (w.pos[2] - target[2]) * sz;
    const bounds = getBounds(w);
    const width = bounds.maxX - bounds.minX, depth = bounds.maxZ - bounds.minZ;
    const alongZ = depth > width;   // runs along Z: stands on an east/west side
    // A camera on the axis (sx or sz 0) is blocked only by walls on that one side.
    return sum + (alongZ ? (sx !== 0 && dx > 0.5 ? depth : 0) : (sz !== 0 && dz > 0.5 ? width : 0));
  }, 0);
  const best = [[1, 1], [-1, 1], [1, -1], [-1, -1]].reduce((a, c) => blocked(c) < blocked(a) ? c : a, defaultCorner);
  // A side with no wall at all (the opening of a three-walled room) is looked in through directly.
  const open = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(c => blocked(c) === 0);
  if (open && blocked(defaultCorner) > 0) return open;
  return blocked(best) < blocked(defaultCorner) ? best : defaultCorner;
}

export function overviewView(objects, fov = 50, aspect = 1, { balance = false, focus = null } = {}) {
  if (!objects.length) return null;
  const bounds = objects.map(getBounds);
  const min = [Math.min(...bounds.map(b => b.minX)), Math.min(...objects.map(o => o.pos[1] - o.size[1] / 2)), Math.min(...bounds.map(b => b.minZ))];
  const max = [Math.max(...bounds.map(b => b.maxX)), Math.max(...objects.map(o => o.pos[1] + o.size[1] / 2)), Math.max(...bounds.map(b => b.maxZ))];
  const target = min.map((v, i) => (v + max[i]) / 2);
  const [sx, sz] = openDiagonal(objects, target);
  const direction = [sx, 0.85, sz];
  if (focus) {
    const span = Math.max(max[0] - min[0], max[2] - min[2], 5);
    const blockers = objects.filter(o => o.id !== focus.id).flatMap(o => o.role === 'wall' || o.role === 'building' ? [o] : []);
    // A wall that only just lets the line pass still hides most of the room from a wide lens, so walls are tested 1.5 m taller than they are.
    const raised = blockers.map(o => o.role === 'wall' ? { ...o, size: [o.size[0], o.size[1] + 1.5, o.size[2]], pos: [o.pos[0], o.pos[1] + .75, o.pos[2]] } : o);
    const visible = candidate => !raised.some(o => segmentHitsBox(target.map((v, i) => v + candidate[i] * span), focus.pos, o));
    const angles = [direction, [sx, 1.4, sz], [sx, 2, sz], [1, 1.15, 1], [-1, 1.15, 1], [1, 1.15, -1], [-1, 1.15, -1], [sx, 3, sz], [1, 2.2, 1], [-1, 2.2, 1], [1, 2.2, -1], [-1, 2.2, -1], [sx * .3, 4, sz * .3 + .2]];
    direction.splice(0, 3, ...(angles.find(visible) || direction));
  }
  const length = Math.hypot(...direction), d = direction.map(v => v / length);
  const rightLength = Math.hypot(d[2], d[0]), right = [d[2] / rightLength, 0, -d[0] / rightLength];
  const up = [d[1] * right[2] - d[2] * right[1], d[2] * right[0] - d[0] * right[2], d[0] * right[1] - d[1] * right[0]];
  const tanV = Math.tan(fov * Math.PI / 360) * 0.9, tanH = tanV * aspect;
  let distance = 10;
  const points = [];
  objects.forEach((o, i) => {
    const b = bounds[i];
    for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) for (const y of [o.pos[1] - o.size[1] / 2, o.pos[1] + o.size[1] / 2]) {
      const p = [x - target[0], y - target[1], z - target[2]], dot = axis => p.reduce((sum, v, k) => sum + v * axis[k], 0);
      if (balance) points.push({ x: dot(right), y: dot(up), z: dot(d) });
      distance = Math.max(distance, dot(d) + Math.max(Math.abs(dot(right)) / tanH, Math.abs(dot(up)) / tanV) + 2);
    }
  });
  if (balance) {
    const pivotHeight = target[1];
    const intervals = depth => {
      let left = -Infinity, right = Infinity, bottom = -Infinity, top = Infinity;
      for (const p of points) {
        const z = depth - p.z;
        if (z <= 0) return null;
        left = Math.max(left, p.x - tanH * z); right = Math.min(right, p.x + tanH * z);
        bottom = Math.max(bottom, p.y - tanV * z); top = Math.min(top, p.y + tanV * z);
      }
      return left <= right && bottom <= top ? { left, right, bottom, top } : null;
    };
    // Find the closest safe framing while allowing the target to shift within
    // the camera plane. This centres projected geometry rather than a world box.
    let low = 0, high = distance;
    for (let i = 0; i < 48; i++) { const mid = (low + high) / 2; if (intervals(mid)) high = mid; else low = mid; }
    distance = Math.max(10, high + 0.1);
    const fit = intervals(distance);
    const centre = (axis, lower, upper) => {
      for (let i = 0; i < 40; i++) {
        const mid = (lower + upper) / 2;
        let min = Infinity, max = -Infinity;
        for (const p of points) { const v = (p[axis] - mid) / (distance - p.z); min = Math.min(min, v); max = Math.max(max, v); }
        if (min + max > 0) lower = mid; else upper = mid;
      }
      return (lower + upper) / 2;
    };
    const x = centre('x', fit.left, fit.right), y = centre('y', fit.bottom, fit.top);
    for (let i = 0; i < 3; i++) target[i] += right[i] * x + up[i] * y;
    // Move the orbit pivot along the same viewing ray to retain a useful height.
    // Camera position and projection stay identical; the pivot is not underground.
    const along = (pivotHeight - target[1]) / d[1];
    if (distance - along > 1) {
      for (let i = 0; i < 3; i++) target[i] += d[i] * along;
      distance -= along;
    }
  }
  return { position: target.map((v, i) => v + d[i] * distance), target };
}

// Spatial maps keep decorative background and the deep safety foundation, but
// frame the actual playable structures. User-added geometry remains included.
export function isSpatialLandscapeDecoration(object) {
  if (isRockMountain(object)) return true;
  return !object.customModelUrl && object.modelGrounding?.surfaceId === 'sp_terrain_surround' &&
    !!object.modelDimensions?.path && object.modelDimensions.path === getModelDefault(object.role, object.variant)?.path &&
    ['sp_outer_garden_', 'sp_landscape_detail_', 'sp_garden_cluster_'].some(prefix => object.id.startsWith(prefix));
}

export function spatialOverviewView(objects, fov = 50, aspect = 1) {
  const playable = objects.filter(o => !['sp_ground', 'sp_void', 'sp_terrain_surround'].includes(o.id) &&
    !['backdrop', 'support', 'foundation'].includes(o.spatialAppearance?.category) && !isSpatialLandscapeDecoration(o));
  return playable.length ? overviewView(playable, fov, aspect, { balance: true }) : overviewView(objects, fov, aspect);
}

export function walkingViews(objects) {
  const world = createSpatialWorld(objects, {swimming:false});
  const markers = [objects.find(o => o.role === 'spawn'), objects.find(o => o.role === 'checkpoint'), objects.find(o => o.role === 'goal')];
  return ['entry', 'rest', 'vista'].map((kind, i) => {
    const marker = markers[i];
    if (!marker) return null;
    const requestedY = marker.pos[1] - marker.size[1] / 2;
    const y = world.floor(marker.pos[0], marker.pos[2], requestedY);
    if (!Number.isFinite(y) || Math.abs(y - requestedY) > WALKING.stepHeight || world.dangerous(marker.pos[0], marker.pos[2], y)) return null;
    const feet = [marker.pos[0], y, marker.pos[2]], position = [feet[0], y + PLAYER_EYE_HEIGHT, feet[2]];
    // Bridges frame the river; the rest viewpoint faces the next ascending stair.
    const candidates = objects.filter(o => i === 1 ? o.role === 'climb' && o.variant !== 2 &&
      Math.abs(o.pos[1] - o.size[1] / 2 - y) <= WALKING.stepHeight : o.role === 'bridge' &&
      Math.abs(o.pos[1] + o.size[1] / 2 - y) <= WALKING.stepHeight);
    const next = candidates.sort((a, b) => Math.hypot(a.pos[0] - feet[0], a.pos[2] - feet[2]) - Math.hypot(b.pos[0] - feet[0], b.pos[2] - feet[2]))[0];
    const target = next ? [next.pos[0], next.pos[1] + PLAYER_EYE_HEIGHT, next.pos[2]] : [feet[0], position[1], feet[2] - 5];
    return { kind, label: ['入口', '休憩地点', '高台'][i], position, feet, target };
  }).filter(Boolean);
}


// A generated stage has no start, checkpoint or goal markers to look from. Its walking viewpoints come from what it was built
// around: the foot of a stair (entry), the middle of a bridge (rest) and the top of a stair (vista), each facing the next thing to
// walk to. Each stands on a floor the player can reach (a foot that cannot stand on the floor, or stands in water, gives no view).
export function derivedWalkingViews(objects) {
  const world = createSpatialWorld(objects, {swimming:false});
  const stand = (x, z, reference) => {
    const y = world.floor(x, z, reference);
    return Number.isFinite(y) && Math.abs(y - reference) <= WALKING.stepHeight + 0.2 && !world.dangerous(x, z, y) ? y : null;
  };
  const view = (kind, label, x, z, reference, lookAt) => {
    const y = stand(x, z, reference);
    return y === null ? null : { kind, label, position: [x, y + PLAYER_EYE_HEIGHT, z], feet: [x, y, z], target: [lookAt[0], y + PLAYER_EYE_HEIGHT, lookAt[1]] };
  };
  const stairs = objects.filter(o => o.role === 'climb' && o.variant !== 2), bridges = objects.filter(o => o.role === 'bridge');
  const out = [];
  const stair = stairs[0];
  if (stair) {
    const half = stair.size[2] / 2, bottom = stair.pos[1] - stair.size[1] / 2, top = stair.pos[1] + stair.size[1] / 2;
    const ends = [-1, 1].map(sign => ({ sign, at: worldXZ(stair, 0, sign * (half + 3)) }));
    const low = ends.find(e => stand(e.at[0], e.at[1], bottom) !== null) || ends[0], high = ends.find(e => e !== low);
    out.push(view('entry', '入口', low.at[0], low.at[1], bottom, [stair.pos[0], stair.pos[2]]));
    // the top of the stair, facing on along it (away from the stair)
    const beyond = worldXZ(stair, 0, high.sign * (half + 9));
    out.push(view('vista', '高台', ...worldXZ(stair, 0, high.sign * (half + 3)), top, beyond));
  }
  const bridge = bridges[0];
  if (bridge) {
    const alongX = bridge.size[0] >= bridge.size[2], half = Math.max(bridge.size[0], bridge.size[2]) / 2, deck = bridge.pos[1] + bridge.size[1] / 2;
    const start = worldXZ(bridge, alongX ? -(half - 1) : 0, alongX ? 0 : -(half - 1)), far = worldXZ(bridge, alongX ? half + 4 : 0, alongX ? 0 : half + 4);
    out.push(view('rest', '休憩地点', start[0], start[1], deck, far));
  }
  return out.filter(Boolean);
}

export function matchingPlayDirection(views, feet) {
  return views.find(v => Math.hypot(...v.feet.map((value, i) => value - feet[i])) < 0.2)?.target;
}

export function spatialWalkingViews(objects, plan) {
  if (!Array.isArray(plan?.areas)) return [];
  const world = createSpatialWorld(objects, {swimming:false});
  const centre = plan.areas.find(a => a.id === 'court' && a.kind === 'courtyard') ||
    plan.areas.find(a => a.kind === 'courtyard') || plan.areas.find(a => a.kind === 'goal');
  const high = plan.areas.filter(a => a.kind === 'high').sort((a, b) => b.level - a.level)[0];
  // Market lanes and the terraces' lower garden are open detours. Enclosure
  // alone must not hide their preview; retain the enclosed-room choice first.
  const lane = plan.areas.find(a => a.enclosure === 'walled' && a.kind === 'room') ||
    plan.areas.find(a => a.id === 'lane' && a.kind === 'passage') ||
    plan.areas.find(a => a.id === 'garden' && a.kind === 'courtyard');
  const chosen = [plan.areas.find(a => a.kind === 'entry'), centre, high, lane];
  const steps = new Map(), goal = plan.areas.find(a => a.kind === 'goal');
  if (goal) {
    steps.set(goal.id, 0);
    const queue = [goal.id];
    for (let i = 0; i < queue.length; i++) for (const c of plan.connections) {
      const id = c.from === queue[i] ? c.to : c.to === queue[i] ? c.from : null;
      if (id && !steps.has(id)) { steps.set(id, steps.get(queue[i]) + 1); queue.push(id); }
    }
  }
  return chosen.map((area, i) => {
    const marker = objects.find(o => o.id === `sp_marker_${area?.id}`);
    if (!marker) return null;
    const feetY = marker.pos[1] - marker.size[1] / 2, y = world.floor(marker.pos[0], marker.pos[2], feetY);
    if (!Number.isFinite(y) || Math.abs(y - feetY) > WALKING.stepHeight || world.dangerous(marker.pos[0], marker.pos[2], y)) return null;
    const feet = [marker.pos[0], y, marker.pos[2]], position = [feet[0], y + PLAYER_EYE_HEIGHT, feet[2]];
    // Walking previews face a designed outgoing route, not a diagonal through a
    // wall or whichever connection happens to be first in the JSON. The high
    // viewpoint remains a vista towards the courtyard.
    const neighbours = plan.connections.filter(c => c.from === area.id || c.to === area.id).map(c => plan.areas.find(a => a.id === (c.from === area.id ? c.to : c.from))).filter(a => {
      if (!a) return false;
      const m = objects.find(o => o.id === `sp_marker_${a.id}`);
      if (!m) return false;
      const expected = m.pos[1] - m.size[1] / 2, floor = world.floor(m.pos[0], m.pos[2], expected);
      return Number.isFinite(floor) && Math.abs(floor - expected) <= WALKING.stepHeight && !world.dangerous(m.pos[0], m.pos[2], floor);
    }).sort((a, b) => ((steps.get(a.id) ?? plan.areas.length) - (steps.get(b.id) ?? plan.areas.length)) || b.level - a.level || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const nextId = i === 2 ? centre?.id : neighbours[0]?.id;
    const targetMarker = objects.find(o => o.id === `sp_marker_${nextId}`);
    const target = targetMarker && targetMarker.id !== marker.id ? [targetMarker.pos[0], targetMarker.pos[1] - targetMarker.size[1] / 2 + PLAYER_EYE_HEIGHT, targetMarker.pos[2]] : [feet[0], position[1], feet[2] - 5];
    let scenic;
    if (i === 2 && targetMarker && plan.requirements?.sightlines?.some(s => s.from === area.id && s.to === nextId && s.relation === 'visible') && world.parts.some(o => segmentHitsBox(position, target, o))) {
      const samples = (a, m, height) => spatialEyeSamples({ ...a, x: m.pos[0], y: height, z: m.pos[2] }).sort((p, q) =>
        Math.hypot(p[0] - m.pos[0], p[2] - m.pos[2]) - Math.hypot(q[0] - m.pos[0], q[2] - m.pos[2]));
      const supported = p => {
        const expected = p[1] - PLAYER_EYE_HEIGHT, floor = world.floor(p[0], p[2], expected);
        return Number.isFinite(floor) && Math.abs(floor - expected) < 0.05 && !world.dangerous(p[0], p[2], floor);
      };
      const destination = plan.areas.find(a => a.id === nextId);
      search: for (const p of samples(area, marker, y)) {
        if (!supported(p)) continue;
        for (const q of samples(destination, targetMarker, targetMarker.pos[1] - targetMarker.size[1] / 2)) {
          if (supported(q) && !world.parts.some(o => segmentHitsBox(p, q, o))) {
            scenic = { position: p, feet: [p[0], p[1] - PLAYER_EYE_HEIGHT, p[2]], target: q }; break search;
          }
        }
      }
    }
    return { kind: ['entry', 'rest', 'vista', 'lane'][i], label: ['入口', '中庭', '高台', '裏道'][i], position, feet, target, ...scenic };
  }).filter(Boolean);
}
