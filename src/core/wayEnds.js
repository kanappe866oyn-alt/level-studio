import { getNativeModelOrientation } from './nativeModelFacing.js';
import { isUpright, localXZ, worldXZ } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';

// Compile only a new AI design. A way (a thin walkable strip) whose end lies wholly under a building, or under a hall or counter
// that people come to (orientation.approach), or that runs full width under one and leaves at most a 3 m stub beyond it, ends where
// the structure begins: paving under a building is never seen and only hides where the way really stops. Only the end moves; the
// start, width, thickness and direction stay.
const STEP = 0.05, MIN_TRIM = 0.2, MIN_LENGTH = 3, ALONG_WIDTH = 1.5, STUB = 3;

const isStructure = o => !o.customModelUrl && o.type === 'box' && !o.surface && !o.profile && isUpright(o) && !isGeneratedPrimitive(o) &&
  (o.role === 'building' || o.role === 'prop' && !!getNativeModelOrientation(o.role, o.variant)?.approach);
const covers = (s, x, z) => { const [u, v] = localXZ(s, x, z); return Math.abs(u) <= s.size[0] / 2 - 1e-6 && Math.abs(v) <= s.size[2] / 2 - 1e-6; };

// A request that sets the way's size (its length or width) keeps it as the AI drew it.
const sizeRequested = (way, brief) => (brief?.requirements || []).some(r => r.role === way.role && ['width', 'depth', 'height', 'clearance'].includes(r.kind));

export function trimWayEnds(objects, brief) {
  const structures = objects.filter(isStructure), trims = [];
  if (!structures.length) return { trims };
  for (const way of objects) {
    if (way.role !== 'corridor' || way.type !== 'box' || way.customModelUrl || !isUpright(way) || way.size[1] > 0.3 || sizeRequested(way, brief)) continue;
    const along = way.size[0] > way.size[2], width = Math.min(...way.size.filter((_, i) => i !== 1)), floor = Math.max(MIN_LENGTH, ALONG_WIDTH * width);
    const [ox, oz] = worldXZ(way, 0, 0), [ax, az] = (([x, z]) => [x - ox, z - oz])(worldXZ(way, along ? 1 : 0, along ? 0 : 1));
    let length = Math.max(way.size[0], way.size[2]), centre = [way.pos[0], way.pos[2]], trimmed = 0;
    const stoppedBy = [];
    // t is the distance along the axis from the centre; off is across it.
    const at = (t, off) => [centre[0] + ax * t - az * off, centre[1] + az * t + ax * off];
    const lines = [-width / 2, 0, width / 2];
    const inside = (s, sign, k) => lines.some(off => covers(s, ...at(sign * (length / 2 - k), off)));
    const fills = (s, sign, k) => [-width / 2, width / 2].every(off => covers(s, ...at(sign * (length / 2 - k), off)));
    // Walking in from the end: where the way meets the structure (enter), whether it ever runs full width under it, and where it leaves it (exit).
    const runInto = (s, sign) => {
      let enter = null, full = false;
      for (let k = 0; k <= length; k += STEP) {
        if (inside(s, sign, k)) { if (enter === null) enter = k; full = full || fills(s, sign, k); continue; }
        if (enter === null) continue;
        let low = k - STEP, high = k;
        for (let i = 0; i < 20; i++) { const mid = (low + high) / 2; if (inside(s, sign, mid)) low = mid; else high = mid; }
        return { enter, exit: high, full };
      }
      return null;
    };
    for (const sign of [1, -1]) for (let pass = 0; pass < 4; pass++) {
      // The end is under a structure, or only a stub of at most STUB metres is left beyond it; the farthest exit wins.
      const found = structures.map(s => ({ s, run: runInto(s, sign) })).filter(c => c.run && c.run.full && c.run.enter <= STUB).sort((p, q) => q.run.exit - p.run.exit)[0];
      if (!found) break;
      const trim = found.run.exit + 0.005;
      if (trim < MIN_TRIM || length - trim < floor) break;
      centre = [centre[0] - sign * ax * trim / 2, centre[1] - sign * az * trim / 2];
      length -= trim; trimmed += trim; stoppedBy.push(found.s.id);
    }
    if (trimmed > 0) trims.push({ id: way.id, structures: [...new Set(stoppedBy)], pos: [+centre[0].toFixed(4), way.pos[1], +centre[1].toFixed(4)], size: along ? [+length.toFixed(4), way.size[1], way.size[2]] : [way.size[0], way.size[1], +length.toFixed(4)], metres: +trimmed.toFixed(3) });
  }
  return { trims };
}
