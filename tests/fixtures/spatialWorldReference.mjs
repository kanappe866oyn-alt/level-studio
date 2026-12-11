// Frozen world-query implementation before the performance change, for differential checks.
import { getCollisionParts, getBounds, isWalkable, surfaceTop, localXZ, WALKING, footprintContains, DANGEROUS } from '../../src/core/spatialGeometry.js';
import { terrainContainsAtHeight } from '../../src/core/terrainSurface.js';
import { vegetationCollisionParts } from '../../src/core/vegetationOverlap.js';
const PLAYER_SAMPLES = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * WALKING.radius, Math.sin(i * Math.PI / 4) * WALKING.radius])];
export function createReferenceWorld(objects) {
  const grid = new Map();
  // The set of solid parts is an input to the queries (a tree is stopped at its trunk core, not its canopy box); only the query logic is frozen.
  const parts = objects.flatMap(o => vegetationCollisionParts(o, getCollisionParts(o)));
  for (const part of parts) {
    const bounds = getBounds(part);
    for (let x = Math.floor(bounds.minX / 4); x <= Math.floor(bounds.maxX / 4); x++) {
      for (let z = Math.floor(bounds.minZ / 4); z <= Math.floor(bounds.maxZ / 4); z++) {
        const key = `${x}:${z}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(part);
      }
    }
  }
  const nearby = (x, z) => {
    const found = new Set();
    for (let gx = Math.floor((x - WALKING.radius) / 4); gx <= Math.floor((x + WALKING.radius) / 4); gx++) {
      for (let gz = Math.floor((z - WALKING.radius) / 4); gz <= Math.floor((z + WALKING.radius) / 4); gz++) {
        for (const part of grid.get(`${gx}:${gz}`) || []) found.add(part);
      }
    }
    return [...found];
  };
  const heights = (x, z) => nearby(x, z).filter(isWalkable).map(o => surfaceTop(o, x, z)).filter(y => y !== null);
  const blocked = (x, z, footY) => nearby(x, z).some(o => {
    if (o.role === 'landform' && o.terrainProfile && !o.customModelUrl) {
      // Sample the circular player footprint against the same triangulated volume.
      return PLAYER_SAMPLES.some(([dx, dz]) => {
        const top = surfaceTop(o, x + dx, z + dz);
        const bottom = o.pos[1] - o.size[1] / 2;
        if (top === null || top <= footY + WALKING.stepHeight + 1e-5 || bottom >= footY + WALKING.height - 1e-5) return false;
        if (!o.terrainProfile.cliffRelief) return true;
        const [lx, lz] = localXZ(o, x + dx, z + dz);
        const y = Math.min(top - 1e-6, footY + WALKING.height - 1e-5) - o.pos[1];
        return terrainContainsAtHeight(o, lx, y, lz);
      });
    }
    const bottom = o.pos[1] - o.size[1] / 2, top = o.pos[1] + o.size[1] / 2;
    if (top <= footY + 1e-5 || bottom >= footY + WALKING.height - 1e-5) return false;
    if (isWalkable(o) && top <= footY + WALKING.stepHeight + 1e-5 && bottom <= footY + 0.05) return false;
    const [lx, lz] = localXZ(o, x, z);
    const dx = Math.max(Math.abs(lx) - o.size[0] / 2, 0);
    const dz = Math.max(Math.abs(lz) - o.size[2] / 2, 0);
    return dx * dx + dz * dz < WALKING.radius * WALKING.radius - 1e-6;
  });
  const floor = (x, z, footY, maxRise = WALKING.stepHeight) => {
    const candidates = heights(x, z).filter(h => h <= footY + maxRise + 1e-5 && !blocked(x, z, h));
    return candidates.length ? Math.max(...candidates) : -Infinity;
  };
  const dangerous = (x, z, y) => objects.some(o => DANGEROUS.has(o.role) && footprintContains(o, x, z) &&
    y <= o.pos[1] + o.size[1] / 2 + 0.15 && y >= o.pos[1] - o.size[1] / 2 - 0.15);
  return { parts, heights, blocked, floor, dangerous };
}
