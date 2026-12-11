import ASSETS from '../assets.json' with { type: 'json' };
import { isWalkable, isUpright, surfaceTop, worldXZ, boxesOverlap } from './spatialGeometry.js';

// Compile only a new AI design. A building is a fixed-size model, so the AI cannot tell how much floor it needs to the
// centimetre: one placed a few tens of centimetres past the edge of the ground fails the whole stage with "the base cannot
// be supported". A building whose footprint overruns its floor by at most MAX_SHIFT is slid back onto the floor by the least
// distance (turn, size and height unchanged); a larger overrun, or a spot that would put it into another building, is left
// for the placement inspection to report, because the layout itself is then wrong.
export const BUILDING_FIT_MAX_SHIFT = 1, BUILDING_FIT_MARGIN = 0.05;
const STEP = 0.05, DIRECTIONS = 24, SUPPORT_TOLERANCE = 0.12;

const isOrdinaryBuilding = o => o.role === 'building' && o.type === 'box' && !o.customModelUrl && !o.modelGrounding && !o.buildingPlacement && !o.spatialAppearance &&
  isUpright(o) && !!ASSETS.SEMANTIC_PREFABS.building?.groundSnap;

// The inspection samples nine points of the footprint (corners, edge middles, centre); each must meet a floor at the base height.
const samples = (o, pad = 0) => [-0.5, 0, 0.5].flatMap(u => [-0.5, 0, 0.5].map(v => worldXZ(o, (o.size[0] + 2 * pad * Math.sign(u)) * u, (o.size[2] + 2 * pad * Math.sign(v)) * v)));
const supported = (o, supports, pad = 0) => {
  const bottom = o.pos[1] - o.size[1] / 2;
  return samples(o, pad).every(([x, z]) => supports.some(s => s.id !== o.id && Number.isFinite(surfaceTop(s, x, z)) && Math.abs(bottom - surfaceTop(s, x, z)) <= SUPPORT_TOLERANCE));
};

export function seatBuildingsOnGround(objects, { maxShift = BUILDING_FIT_MAX_SHIFT } = {}) {
  const supports = objects.filter(isWalkable), moves = [];
  for (const building of objects.filter(isOrdinaryBuilding)) {
    if (supported(building, supports)) continue;
    const others = objects.filter(o => o !== building && o.role === 'building' && isUpright(o) && o.type === 'box');
    const overlapsOther = pos => others.some(o => boxesOverlap({ ...building, pos }, o) && !boxesOverlap(building, o));
    // Toward the middle of the floors that carry it first: that is the way back onto the floor.
    const carriers = supports.filter(s => s.id !== building.id && Math.abs(building.pos[1] - building.size[1] / 2 - (s.pos[1] + s.size[1] / 2)) <= SUPPORT_TOLERANCE + 0.5);
    const target = carriers.length ? [carriers.reduce((n, s) => n + s.pos[0], 0) / carriers.length, carriers.reduce((n, s) => n + s.pos[2], 0) / carriers.length] : null;
    const inward = target ? Math.atan2(target[1] - building.pos[2], target[0] - building.pos[0]) : 0;
    const turns = Array.from({ length: DIRECTIONS }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2)).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
    let found = null;
    search: for (let d = STEP; d <= maxShift + 1e-9; d += STEP) for (const turn of turns) {
      const angle = inward + turn * 2 * Math.PI / DIRECTIONS;
      const pos = [building.pos[0] + Math.cos(angle) * d, building.pos[1], building.pos[2] + Math.sin(angle) * d];
      // A small margin keeps the footprint off the very edge (the inspection samples the exact edge).
      if (supported({ ...building, pos }, supports, 0) && supported({ ...building, pos }, supports, -BUILDING_FIT_MARGIN) && !overlapsOther(pos)) { found = { pos, distance: d }; break search; }
    }
    if (found) moves.push({ id: building.id, before: [...building.pos], after: found.pos.map((n, i) => i === 1 ? n : +n.toFixed(3)), distance: found.distance });
  }
  return { moves };
}
