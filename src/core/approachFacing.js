import { getNativeModelOrientation } from './nativeModelFacing.js';
import { isUpright, localXZ, worldXZ } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';

// Compile only a new AI design. A model whose front is the side people come to (a hall, an offering box, a counter, a vending
// machine: orientation.approach) is turned to the way that reaches it when the AI left it at the default turn and its front
// is more than 60 degrees off that way (cos below 0.5). A model the AI aimed (facingTargetId) or turned by hand is never touched.
const STEP = 0.5, REACH = 20, TURN_BELOW = 0.5, SIDE_RATIO = 1.3;

// A way is a thin walkable strip that is clearly longer than wide, a drawn path, or a terrain path: a plaza or landing is not one.
export function approachWays(objects, terrainPaths = []) {
  const ways = [];
  for (const o of objects) {
    if (o.customModelUrl || !Array.isArray(o.size)) continue;
    if (o.role === 'corridor' && o.type === 'box' && isUpright(o) && o.size[1] <= 0.3) {
      const length = Math.max(o.size[0], o.size[2]), width = Math.min(o.size[0], o.size[2]), along = o.size[0] > o.size[2];
      if (length < 3 || length < 1.5 * width) continue;
      ways.push({ id: o.id, points: [-length / 2, length / 2].map(t => worldXZ(o, along ? t : 0, along ? 0 : t)) });
    } else if (o.role === 'path' && o.type === 'spline' && Array.isArray(o.points) && o.points.length > 1) ways.push({ id: o.id, points: o.points.map(p => [p[0], p[2]]) });
  }
  terrainPaths.forEach((p, i) => { if (p.from !== 'terrace' && p.points?.length > 1) ways.push({ id: `terrain-path-${i + 1}`, points: p.points.map(q => [q.x, q.z]) }); });
  return ways;
}

const sampled = way => way.points.flatMap((a, i) => {
  const b = way.points[i + 1];
  if (!b) return i === 0 ? [a] : [];
  const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
  return Array.from({ length: steps }, (_, k) => [a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps]).concat(i === way.points.length - 2 ? [b] : []);
});

// Where the way meets the model: the nearest point of the way outside the model's footprint. A way that runs through or ends in the model
// is approached along it, from the longer side; when both sides are about as long, there is no single approach.
function approachPoint(o, way) {
  const points = sampled(way), inside = points.map(p => { const [u, v] = localXZ(o, p[0], p[1]); return Math.abs(u) <= o.size[0] / 2 + 0.3 && Math.abs(v) <= o.size[2] / 2 + 0.3; });
  const first = inside.indexOf(true), last = inside.lastIndexOf(true);
  const distance = p => Math.hypot(p[0] - o.pos[0], p[1] - o.pos[2]);
  const nearest = list => list.reduce((best, p) => !best || distance(p) < distance(best) ? p : best, null);
  const near = list => list.filter(p => distance(p) <= REACH);
  if (first < 0) return nearest(near(points));
  const before = near(points.slice(0, first)), after = near(points.slice(last + 1));
  if (before.length >= SIDE_RATIO * after.length) return nearest(before);
  if (after.length >= SIDE_RATIO * before.length) return nearest(after);
  return null;
}

function approachOf(o, ways) {
  let best = null;
  for (const way of ways) {
    const point = approachPoint(o, way);
    if (!point) continue;
    const dx = point[0] - o.pos[0], dz = point[1] - o.pos[2], distance = Math.hypot(dx, dz);
    if (distance > 0.05 && (!best || distance < best.distance)) best = { dx, dz, distance, wayId: way.id };
  }
  return best;
}

export function faceApproachModels(raw, objects, { paths = [] } = {}) {
  const changes = [], aimed = new Set(raw.filter(o => o.facingTargetId !== undefined).map(o => o.id)), ways = approachWays(objects, paths);
  if (!ways.length) return { changes };
  for (const o of objects) {
    const orientation = o.role === 'prop' ? getNativeModelOrientation(o.role, o.variant) : null;
    if (!orientation?.approach || aimed.has(o.id) || o.type !== 'box' || o.customModelUrl || o.surface || o.profile || isGeneratedPrimitive(o) || !isUpright(o) || Math.abs(o.rot?.[1] || 0) > 1e-6) continue;
    const to = approachOf(o, ways);
    if (!to) continue;
    const front = orientation.frontYaw;
    if ((Math.sin(front) * to.dx + Math.cos(front) * to.dz) / to.distance >= TURN_BELOW) continue;
    const yaw = Math.atan2(to.dx, to.dz) - front, turn = +Math.atan2(Math.sin(yaw), Math.cos(yaw)).toFixed(4), rot = [0, turn === -3.1416 ? 3.1416 : turn, 0];
    changes.push({ id: o.id, reason: `正面が${to.wayId}と反対を向いていたため、利用者が来る側の道へ実モデルの正面を向ける（位置・大きさは変更なし）`, before: { rot: o.rot || [0, 0, 0] }, after: { rot } });
    o.rot = rot;
  }
  return { changes };
}
