// A floor the person cannot reach because it is higher than a step (a ruin's inner hall, a watch tower's deck, a goal on a terrace)
// is the second most common walking failure, whatever the scene is. The walking check already knows where the walk stops and how high
// the missing step is. Instead of sending the whole stage back for "add a stair", the stair is built there: straight, as wide as
// a road, with the usual step height, running from the place the walk reaches to the nearest edge of the higher floor.
// It is kept only when the check then reaches more floors; otherwise the stage is returned as it was.
import { inspectGeneratedNavigation } from './generatedStageInspection.js';
import { footprintContains, isWalkable, localXZ, worldXZ, surfaceTop, WALKING } from './spatialGeometry.js';
import { localRepairDisabled } from './localRepairSwitch.js';

const stair_id = o => o.id + ':';
const STEP_RUN = 0.5, STAIR_WIDTH = 2.4, MAX_RISE = 12;

function targetSurface(objects, gap) {
  const direct = String(gap.to).startsWith('__inspection_') ? objects.find(o => o.id === String(gap.to).slice('__inspection_'.length)) : null;
  if (direct && isWalkable(direct)) return direct;
  const at = gap.targetPos;
  if (!Array.isArray(at)) return null;
  return objects.find(o => isWalkable(o) && o.role !== 'climb' && !o.terrainProfile && footprintContains(o, at[0], at[2]) && Math.abs((surfaceTop(o, at[0], at[2]) ?? Infinity) - gap.targetY) < 0.2) || null;
}

const positionOf = (objects, id) => {
  const key = String(id).startsWith('__inspection_') ? String(id).slice('__inspection_'.length) : id;
  return objects.find(o => o.id === key)?.pos;
};

// One candidate stair per side of the higher floor, nearest to where the walk starts first. A stair stands outside the floor it climbs to,
// its top flush with the edge and running away from it; it never goes under the floor it is meant to reach.
export function planStairs(objects, gap, serial) {
  if (!gap?.near || !Number.isFinite(gap.rise) || gap.rise <= WALKING.stepHeight + 1e-5 || gap.rise > MAX_RISE) return [];
  const surface = targetSurface(objects, gap);
  const count = Math.max(1, Math.round(gap.rise / 0.4)), run = count * STEP_RUN;
  const id = (() => { let n = serial + 1; while (objects.some(o => o.id === 'stair_auto_' + n)) n++; return 'stair_auto_' + n; })();
  const make = (edge, normal, side) => {
    const dirX = -normal[0], dirZ = -normal[1];
    return {
      id, name: '自動で補った階段', role: 'climb', type: 'box', variant: 1, side,
      pos: [+(edge[0] + normal[0] * run / 2).toFixed(3), +(gap.near.y + gap.rise / 2).toFixed(3), +(edge[1] + normal[1] * run / 2).toFixed(3)],
      size: [STAIR_WIDTH, +gap.rise.toFixed(3), +run.toFixed(3)], rot: [0, +Math.atan2(dirX, dirZ).toFixed(4), 0],
      ...(surface ? { stairTo: surface.id } : {}),
    };
  };
  const start = positionOf(objects, gap.from) || [gap.near.x, 0, gap.near.z];
  if (!surface || surface.terrainProfile || !Array.isArray(surface.size)) {
    // A target that is not a plain box (terrain, a goal): climb straight toward it from where the walk stopped.
    const tx = gap.targetPos?.[0], tz = gap.targetPos?.[2];
    if (!Number.isFinite(tx) || !Number.isFinite(tz)) return [];
    const length = Math.hypot(tx - gap.near.x, tz - gap.near.z);
    if (length < 0.5) return [];
    return [make([tx, tz], [-(tx - gap.near.x) / length, -(tz - gap.near.z) / length], 'toward')];
  }
  const hx = surface.size[0] / 2, hz = surface.size[2] / 2, width = STAIR_WIDTH;
  const [sx, sz] = localXZ(surface, start[0], start[2]);
  const sides = [
    { side: '+x', n: [1, 0], edge: [hx, Math.max(-hz + width / 2, Math.min(hz - width / 2, sz))] },
    { side: '-x', n: [-1, 0], edge: [-hx, Math.max(-hz + width / 2, Math.min(hz - width / 2, sz))] },
    { side: '+z', n: [0, 1], edge: [Math.max(-hx + width / 2, Math.min(hx - width / 2, sx)), hz] },
    { side: '-z', n: [0, -1], edge: [Math.max(-hx + width / 2, Math.min(hx - width / 2, sx)), -hz] },
  ];
  const yaw = surface.rot?.[1] || 0, c = Math.cos(yaw), si = Math.sin(yaw);
  return sides.map(side => {
    const [wx, wz] = worldXZ(surface, side.edge[0], side.edge[1]);
    // the local outward normal turned into the world frame (the inverse of localXZ)
    const normal = [c * side.n[0] + si * side.n[1], -si * side.n[0] + c * side.n[1]];
    const bottom = [wx + normal[0] * run, wz + normal[1] * run];
    return { stair: make([wx, wz], normal, side.side), distance: Math.hypot(bottom[0] - start[0], bottom[1] - start[2]) };
  }).sort((p, q) => p.distance - q.distance).map(p => p.stair);
}
export const planStair = (objects, gap, serial) => planStairs(objects, gap, serial)[0] || null;

export function connectUnreachableFloors(objects, { normalize = x => x, maxStairs = 3, navigation, replaceBlocked = true } = {}) {
  const unchanged = { objects, changes: [] };
  if (localRepairDisabled() || !Array.isArray(objects) || !objects.length) return unchanged;
  let current = objects, nav = navigation || inspectGeneratedNavigation(current);
  const changes = [];
  // A stair the model drew that something stands in (a rail, a bridge, a slope) cannot be walked; it is taken out and the stair is built
  // again where the walk stops, but only when the whole check then has fewer problems than before.
  if (replaceBlocked) for (const stair of objects.filter(o => o.role === 'climb' && o.variant !== 2 && nav.issues.some(issue => issue.startsWith(stair_id(o))))) {
    const without = current.filter(o => o.id !== stair.id);
    let rebuilt;
    try { rebuilt = connectUnreachableFloors(without, { normalize, maxStairs, replaceBlocked: false }); } catch { continue; }
    const after = inspectGeneratedNavigation(rebuilt.objects);
    if (after.issues.length < nav.issues.length) {
      changes.push({ kind: 'blockedStairReplaced', objectId: stair.id, reason: stair.id + 'の階段は途中や両端を他の物体・地形が塞いで歩けなかったため取り除き、届かない床へ歩ける所から階段を組み直した', before: { pos: stair.pos, size: stair.size } }, ...rebuilt.changes);
      current = rebuilt.objects; nav = after;
    }
  }
  for (let serial = 0; serial < maxStairs; serial++) {
    const tried = new Set();
    let accepted = false;
    for (const gap of (nav.gaps || []).filter(g => Number.isFinite(g.rise) && g.rise > WALKING.stepHeight)) {
      const key = String(gap.to);
      if (tried.has(key)) continue;
      tried.add(key);
      for (const { side: _side, ...stair } of planStairs(current, gap, serial)) {
        let trial, next;
        try { trial = normalize([...current, stair]); next = inspectGeneratedNavigation(trial); } catch { continue; }
        // Kept only when the check then gets to more floors, and the stair itself raises no new problem.
        if ((next.gaps?.length ?? 0) < (nav.gaps?.length ?? 0) && next.issues.length <= nav.issues.length && !next.issues.some(issue => issue.includes(stair.id))) {
          changes.push({ kind: 'missingStairBuilt', objectId: stair.id, reason: `${gap.from}から歩いて届く床と${gap.to}の床の高さの差が${gap.rise.toFixed(2)}m（歩ける段差は${WALKING.stepHeight}m以下）で階段が無かったため、歩ける所から高い床の縁まで幅${STAIR_WIDTH}mの階段を補った`, after: { pos: stair.pos, size: stair.size } });
          current = trial; nav = next; accepted = true;
          break;
        }
      }
      if (accepted) break;
    }
    if (!accepted) break;
  }
  return changes.length ? { objects: current, changes } : unchanged;
}
