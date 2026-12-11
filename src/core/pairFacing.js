import { getNativeModelOrientation } from './nativeModelFacing.js';
import { approachWays } from './approachFacing.js';
import { isUpright } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';

// Compile only a new AI design. Models placed in a left/right pair that face each other (orientation.pair: guardian statues) are turned
// to face their partner when the AI left a front that is more than about 25 degrees off it. Pairs are the nearest two of one model, not
// further apart than MAX_GAP, standing across a way rather than along it. A model the AI aimed (facingTargetId) is never touched.
const MIN_GAP = 1, MAX_GAP = 16, FACING = 0.9, ACROSS = 0.7, WAY_REACH = 20;

// The direction of the way segment nearest to a point, or null when no way is within reach.
function wayDirection(point, ways) {
  let best = null;
  for (const way of ways) for (let i = 1; i < way.points.length; i++) {
    const [a, b] = [way.points[i - 1], way.points[i]], dx = b[0] - a[0], dz = b[1] - a[1], length2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / length2));
    const distance = Math.hypot(point[0] - (a[0] + dx * t), point[1] - (a[1] + dz * t));
    if (distance <= WAY_REACH && (!best || distance < best.distance)) best = { distance, direction: [dx / Math.sqrt(length2), dz / Math.sqrt(length2)] };
  }
  return best?.direction || null;
}

export function facePairedModels(raw, objects, { paths = [] } = {}) {
  const changes = [], aimed = new Set(raw.filter(o => o.facingTargetId !== undefined).map(o => o.id)), ways = approachWays(objects, paths);
  const groups = new Map();
  for (const o of objects) {
    if (o.role !== 'prop' || aimed.has(o.id) || o.type !== 'box' || o.customModelUrl || o.surface || o.profile || isGeneratedPrimitive(o) || !isUpright(o) || !getNativeModelOrientation(o.role, o.variant)?.pair) continue;
    const key = `${o.role}/${o.variant}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  for (const members of groups.values()) {
    const candidates = [];
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
      const [a, b] = [members[i], members[j]], dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2], gap = Math.hypot(dx, dz);
      if (gap < MIN_GAP || gap > MAX_GAP) continue;
      const along = wayDirection([(a.pos[0] + b.pos[0]) / 2, (a.pos[2] + b.pos[2]) / 2], ways);
      if (along && Math.abs((dx * along[0] + dz * along[1]) / gap) > ACROSS) continue;
      candidates.push({ a, b, gap });
    }
    const used = new Set();
    for (const { a, b } of candidates.sort((p, q) => p.gap - q.gap)) {
      if (used.has(a) || used.has(b)) continue;
      used.add(a); used.add(b);
      for (const [o, partner] of [[a, b], [b, a]]) {
        const front = getNativeModelOrientation(o.role, o.variant).frontYaw, current = (o.rot?.[1] || 0) + front;
        const dx = partner.pos[0] - o.pos[0], dz = partner.pos[2] - o.pos[2], gap = Math.hypot(dx, dz);
        if ((Math.sin(current) * dx + Math.cos(current) * dz) / gap >= FACING) continue;
        const yaw = Math.atan2(dx, dz) - front, turn = +Math.atan2(Math.sin(yaw), Math.cos(yaw)).toFixed(4), rot = [0, turn === -3.1416 ? 3.1416 : turn, 0];
        changes.push({ id: o.id, reason: `向かい合わせに並べる対の${partner.id}と正面が向き合っていなかったため、互いへ実モデルの正面を向ける（位置・大きさは変更なし）`, before: { rot: o.rot || [0, 0, 0] }, after: { rot } });
        o.rot = rot;
      }
    }
  }
  return { changes };
}
