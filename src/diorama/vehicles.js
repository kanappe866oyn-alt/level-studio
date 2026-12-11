// Riding a buggy in test play (2026-11-16, docs chapter 41). The rally type parks buggies by each spawn (pieces tagged
// 'vehicle'); in test play E near one gets in and E again gets out. Riding is faster and does not jump, and keeps to
// flat ground: no step up or down of more than RIDE.step, the same limit the drive check (mechanics.js) uses for the
// 3 m wide roads, so the dunes the check keeps cars off are off limits in play too.

export const RIDE = { speed: 2.6, reach: 5, step: 0.35 };

// where the buggies stand (the centre of each vehicle piece)
export function vehicleSpots(objects = []) {
  return objects.filter(o => o?.role === 'diorama' && (o.diorama?.tags || []).includes('vehicle') && Array.isArray(o.pos)).map(o => [o.pos[0], o.pos[1] - (o.size?.[1] || 0) / 2, o.pos[2]]);
}

// the walking world as a car sees it: steps up of at most RIDE.step, and an edge that drops more than that blocks
export function rideWorld(world) {
  return {
    ...world,
    floor: (x, z, footY, maxRise) => world.floor(x, z, footY, Math.min(maxRise ?? RIDE.step, RIDE.step)),
    blocked(x, z, footY) {
      if (world.blocked(x, z, footY)) return true;
      const f = world.floor(x, z, footY + 0.05, RIDE.step);
      return !Number.isFinite(f) || f < footY - RIDE.step;
    },
  };
}
