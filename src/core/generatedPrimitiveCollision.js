import { Matrix4, Euler } from 'three';
import { profileIntersectsRect } from './generatedProfile.js';

export function generatedPrimitiveBounds(o) {
  const e = new Matrix4().makeRotationFromEuler(new Euler(...o.rot, 'XYZ')).elements;
  const radius = [0, 1, 2].map(row => [0, 1, 2].reduce((sum, col) => sum + Math.abs(e[col * 4 + row]) * o.size[col] / 2, 0));
  return { minX: o.pos[0] - radius[0], maxX: o.pos[0] + radius[0], minY: o.pos[1] - radius[1], maxY: o.pos[1] + radius[1], minZ: o.pos[2] - radius[2], maxZ: o.pos[2] + radius[2] };
}

// Distance to a filled ellipse, rather than treating its empty corners as solid.
function ellipseDistance(x, z, a, b) {
  x = Math.abs(x); z = Math.abs(z);
  if (a < 1e-8 || b < 1e-8) return Math.hypot(x, z);
  if ((x / a) ** 2 + (z / b) ** 2 <= 1) return 0;
  let low = 0, high = Math.hypot(a * x, b * z);
  for (let i = 0; i < 24; i++) {
    const t = (low + high) / 2;
    if ((a * x / (t + a * a)) ** 2 + (b * z / (t + b * b)) ** 2 > 1) low = t; else high = t;
  }
  return Math.hypot(x - a * a * x / (high + a * a), z - b * b * z / (high + b * b));
}

export function generatedPrimitiveBlocked(o, x, z, footY, { radius, height }) {
  const bounds = generatedPrimitiveBounds(o);
  if (bounds.maxY <= footY + 1e-5 || bounds.minY >= footY + height - 1e-5) return false;
  if (Math.abs(o.rot[0]) >= .001 || Math.abs(o.rot[2]) >= .001) {
    // Conservative for tilted components. Include all three rotated dimensions
    // so a horizontal pipe does not acquire its old upright collider.
    const dx = Math.max(bounds.minX - x, 0, x - bounds.maxX), dz = Math.max(bounds.minZ - z, 0, z - bounds.maxZ);
    return dx * dx + dz * dz < radius * radius - 1e-6;
  }
  const c = Math.cos(o.rot[1]), s = Math.sin(o.rot[1]), dx = x - o.pos[0], dz = z - o.pos[2];
  const lx = c * dx - s * dz, lz = s * dx + c * dz;
  if (o.type === 'extrusion') {
    const depthGap = Math.max(0, Math.abs(lz) - o.size[2] / 2);
    if (depthGap >= radius) return false;
    const reach = Math.sqrt(radius * radius - depthGap * depthGap);
    return profileIntersectsRect(o.profile, (lx - reach) / o.size[0], (lx + reach) / o.size[0], (footY - o.pos[1] + 1e-5) / o.size[1], (footY + height - o.pos[1] - 1e-5) / o.size[1]);
  }
  if (o.type === 'box') return Math.hypot(Math.max(Math.abs(lx) - o.size[0] / 2, 0), Math.max(Math.abs(lz) - o.size[2] / 2, 0)) < radius - 1e-6;
  let scale = 1;
  if (o.type === 'sphere') {
    const y = Math.max(footY - o.pos[1], Math.min(0, footY + height - o.pos[1]));
    scale = Math.sqrt(Math.max(0, 1 - (y / (o.size[1] / 2)) ** 2));
  } else if (o.type === 'cone') scale = Math.min(1, (bounds.maxY - Math.max(footY, bounds.minY)) / o.size[1]);
  return ellipseDistance(lx, lz, o.size[0] / 2 * scale, o.size[2] / 2 * scale) < radius - 1e-6;
}
