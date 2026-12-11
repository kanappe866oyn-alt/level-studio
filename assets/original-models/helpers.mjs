// Shared shape helpers for the world packs (world2.mjs, world3.mjs). Units are metres, Y up, front +Z.
import * as THREE from 'three';
import { mat } from './lib.mjs';

export const glassMat = (tint = '#26323b', opacity = .8) => mat(tint, .08, .1, { opacity, doubleSided: true });
export const seeded = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// A tapering round limb between two points (bottom radius r0 at a, top radius r1 at b).
export function limb(m, material, a, b, r0, r1, segments = 8) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from), length = dir.length();
  const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return m.cyl(material, r1, r0, length, from.clone().add(to).multiplyScalar(.5).toArray(), segments, [euler.x, euler.y, euler.z]);
}

// A thin box lying between two points (a plank, a bar, a rail), with a cross-section of w x t.
export function bar(m, material, a, b, w, t = w) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from), length = dir.length();
  const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize()));
  return m.box(material, [w, t, length], from.clone().add(to).multiplyScalar(.5).toArray(), [euler.x, euler.y, euler.z]);
}

// A closed convex block with different top and bottom rectangles (a hip roof, a tapered plinth). Centred on x/z, base at y=0.
export function frustumGeometry(bx, bz, tx, tz, h) {
  const v = [[-bx, 0, -bz], [bx, 0, -bz], [bx, 0, bz], [-bx, 0, bz], [-tx, h, -tz], [tx, h, -tz], [tx, h, tz], [-tx, h, tz]];
  const centre = new THREE.Vector3(0, h / 2, 0), positions = [];
  for (const quad of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
    const [a, b, c, d] = quad.map(i => new THREE.Vector3(...v[i]));
    const normal = b.clone().sub(a).cross(c.clone().sub(a)), face = a.clone().add(b).add(c).add(d).multiplyScalar(.25).sub(centre);
    const order = normal.dot(face) >= 0 ? [a, b, c, d] : [a, d, c, b];
    for (const i of [0, 1, 2, 0, 2, 3]) positions.push(order[i].x, order[i].y, order[i].z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
export const frustum = (m, material, size, position, yaw = 0) => m.add(material, frustumGeometry(...size), position, [0, yaw, 0]);

// A lumpy rock: an icosphere whose every vertex is moved along its own direction by a smooth function of that direction, so
// equal positions stay equal and the surface stays closed. point(dx,dy,dz) gives where the surface is along a direction.
export function rockShape({ radius = 1, seed = 1, squash = [1, 1, 1], rough = .15, detail = 2, floor = -.6 }) {
  const wave = (x, y, z) => Math.sin(x * 3.1 + seed) * Math.sin(y * 2.3 + seed * 1.7) + Math.sin(z * 3.7 + seed * .6) * Math.cos(x * 2.1 + seed * 2.3) + .5 * Math.sin((x + y + z) * 5.3 + seed);
  const place = dir => {
    const n = dir.clone().normalize(), f = radius * (1 + rough * wave(n.x, n.y, n.z) * .5);
    return new THREE.Vector3(n.x * f * squash[0], Math.max(n.y * f * squash[1], floor * radius * squash[1]), n.z * f * squash[2]);
  };
  const geometry = new THREE.IcosahedronGeometry(1, detail), p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = place(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i))); p.setXYZ(i, v.x, v.y, v.z); }
  geometry.computeVertexNormals();
  return { geometry, point: (x, y, z) => place(new THREE.Vector3(x, y, z)).toArray() };
}
export const rock = (m, material, options, position = [0, 0, 0], rotation = [0, 0, 0]) => { const shape = rockShape(options); m.add(material, shape.geometry, position, rotation); return shape; };
