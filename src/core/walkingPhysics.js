import { WALKING } from './spatialGeometry.js';
import { waterKind } from './water.js';

export const SWIMMING = { waist: 0.95, wadeSpeed: 0.6, swimSpeed: 0.42, bankRise: 0.6, jumpVelocity: 4.2 };
export const DIVING = { speed: 2.1, sink: 0.12, drag: 9 };
const STILL_WATER = [0, 0, 0];
export const swimmingForMode = mode => mode === 'free' ? true : ['athletic', 'platforming'].includes(mode) ? 'dive' : false;
export const waterSurface = water => water.surfaceY ?? water.pos[1] + water.size[1] / 2;
export function waterMotion(world, state) {
  const water = world.waterAt?.(state.x, state.z, state.y);
  if (!water) return null;
  const surface = waterSurface(water);
  const floor = world.floor(state.x, state.z, surface, 0);
  const swimming = floor < surface - SWIMMING.waist;
  const diving = waterKind(water.waterKind) === 'dive';
  return { water, surface, floor, swimming: swimming || diving, diving, speed: swimming || diving ? SWIMMING.swimSpeed : SWIMMING.wadeSpeed };
}

// Position Y is the player's feet. Substeps avoid crossing narrow treads or walls.
export function advanceWalker(world, state, dx, dz, delta, swim = {}) {
  const steps = Math.max(1, Math.ceil(delta / (1 / 120)), Math.ceil(Math.hypot(dx, dz) / 0.08));
  let { x, y, z, vy } = state;
  for (let i = 0; i < steps; i++) {
    const dt = delta / steps;
    const water = world.waterFlowAt ? waterMotion(world, { x, y, z }) : null;
    const flow = water?.diving ? world.waterFlowAt(x, z, y) : STILL_WATER;
    for (const [mx, mz, axis] of [[dx / steps, 0, 0], [0, dz / steps, 2]]) {
      const wet = waterMotion(world, { x, y, z });
      const speed = wet?.speed ?? 1;
      const nx = x + mx * speed + (axis === 0 ? flow[0] * dt : 0), nz = z + mz * speed + (axis === 2 ? flow[2] * dt : 0);
      const nearSurface = !wet?.diving || y >= wet.surface - SWIMMING.waist - 0.08;
      const rise = wet?.swimming && nearSurface ? Math.max(WALKING.stepHeight, wet.surface + SWIMMING.bankRise - y) : WALKING.stepHeight;
      const centreFloor = world.floor(nx, nz, y, rise);
      let floor = centreFloor;
      if (wet?.swimming && world.ledge) floor = Math.max(floor, world.ledge(nx, nz, y, rise));
      // At a diagonal step corner the centre's lower floor can be obstructed by
      // the higher tread. Use the same circular footprint for stepping up as
      // for standing on a rim; otherwise gravity traps the body inside the face.
      if (floor === -Infinity && world.ledge) floor = world.ledge(nx, nz, y, rise);
      const nextY = floor >= y - 0.05 ? floor : y;
      const nextWater = world.waterAt?.(nx, nz, Math.min(y, nextY));
      // A swimmer can leave only onto a supported bank. No open map edge,
      // waterfall or closed sluice can turn into a fall beyond the water volume.
      if (wet && !nextWater && (!Number.isFinite(floor) || floor < y - WALKING.stepHeight)) continue;
      // At the bed, a diver may overlap the last rim of the floor. That rim
      // cannot be an exit: once outside the water the next step would fall
      // beyond the map. Require actual bank support beneath the new centre.
      if (wet?.diving && !nextWater && !Number.isFinite(centreFloor)) continue;
      const floatY = nextWater && !wet?.diving ? waterSurface(nextWater) - SWIMMING.waist : null;
      if (floatY !== null && nextY < floatY && world.blocked(nx, nz, floatY)) continue;
      if (!world.blocked(nx, nz, nextY, !wet?.diving)) {
        x = nx; z = nz;
        if (nextY > y) { y = nextY; vy = 0; }
      }
    }
    const dive = waterMotion(world, { x, y, z });
    if (dive?.diving) {
      const target = (swim.dy || 0) / Math.max(delta, 1e-6) * SWIMMING.swimSpeed + Math.max(-1, Math.min(1, swim.vertical || 0)) * DIVING.speed - DIVING.sink + flow[1];
      vy = Math.max(-3, Math.min(3, vy));
      vy += (Math.max(-3, Math.min(3, target)) - vy) * (1 - Math.exp(-DIVING.drag * dt));
    } else vy -= WALKING.gravity * dt;
    let floor = world.floor(x, z, y, 0);
    // Climbing out first puts the body's rim on the bank while its centre is
    // still above water. A finite floor far below must not replace that rim
    // and pull the raised swimmer into the bank's face (elevated tanks).
    const bankWater = !dive && world.waterAt?.(x, z, y - SWIMMING.bankRise);
    if (bankWater && waterKind(bankWater.waterKind) === 'dive' && y <= waterSurface(bankWater) + SWIMMING.bankRise && world.ledge) floor = Math.max(floor, world.ledge(x, z, y));
    // (2026-12-10, docs chapter 72) past an edge with the body still on it: stand on that edge (spatialGeometry ledge)
    if (floor === -Infinity && world.ledge) floor = world.ledge(x, z, y);
    if (floor === -Infinity && world.support) floor = world.support(x, z, y);
    const nextY = y + vy * dt;
    const wet = dive;
    if (wet?.diving) {
      const bottom = Math.max(wet.water.bottomY ?? wet.surface - Math.max(4, wet.water.size[1]), floor);
      const limited = Math.max(bottom, Math.min(wet.surface - SWIMMING.waist, nextY));
      if (!world.blocked(x, z, limited, false)) y = limited;
      else vy = 0;
      if (limited !== nextY) vy = 0;
      continue;
    }
    const floatY = wet?.swimming ? wet.surface - SWIMMING.waist : -Infinity;
    if (nextY <= floatY && !world.blocked(x, z, floatY)) { y = floatY; vy = 0; }
    else if (Number.isFinite(floor) && nextY <= floor && y >= floor - 0.001) { y = floor; vy = 0; }
    else y = nextY;
  }
  return { x, y, z, vy };
}
