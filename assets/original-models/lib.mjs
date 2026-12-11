// Primitive helpers for the project's own models. Units are metres, Y up.
// Authors place parts anywhere; the builder moves the whole model so that the
// XZ centre of its bounds is the origin and its lowest point is y=0, and never
// rescales or moves a part on its own. The front of every model faces +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const mat = (color, roughness = .8, metalness = 0, extra = {}) => ({ color, roughness, metalness, ...extra });

export class Model {
  constructor(id, materials) {
    this.id = id;
    this.materials = materials;
    this.parts = [];
  }
  add(material, geometry, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
    if (!this.materials[material]) throw Error(`${this.id}: unknown material ${material}`);
    const mesh = new THREE.Mesh(geometry);
    mesh.position.fromArray(position); mesh.rotation.set(...rotation); mesh.scale.fromArray(scale); mesh.updateMatrix();
    geometry.applyMatrix4(mesh.matrix);
    this.parts.push({ material, geometry });
    return this;
  }
  box(material, size, position, rotation) { return this.add(material, new THREE.BoxGeometry(...size), position, rotation); }
  cyl(material, rTop, rBottom, height, position, segments = 16, rotation) { return this.add(material, new THREE.CylinderGeometry(rTop, rBottom, height, segments), position, rotation); }
  sphere(material, radius, position, scale = [1, 1, 1], segments = 14, rotation) { return this.add(material, new THREE.SphereGeometry(radius, segments, Math.max(6, Math.round(segments * .7))), position, rotation, scale); }
  torus(material, radius, tube, position, rotation, arc = Math.PI * 2, radial = 8, tubular = 20) { return this.add(material, new THREE.TorusGeometry(radius, tube, radial, tubular, arc), position, rotation); }
  // A closed polygon in the XY plane, extruded along Z (centred on z=0).
  prism(material, points, depth, position, rotation) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1 });
    geometry.translate(0, 0, -depth / 2);
    return this.add(material, geometry, position, rotation);
  }
  // Solid of revolution; profile is [[radius, y], ...] from bottom to top.
  lathe(material, profile, position, segments = 16, rotation) {
    return this.add(material, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), position, rotation);
  }
  // Roof slab whose section (across x) rises to a ridge and curves up at the eaves,
  // extruded along Z. rise: ridge height over the eave tip; thickness: slab thickness.
  roof(material, { span, length, rise, thickness = .18, flick = .1, steps = 10, curve = 1.6 }, position, rotation) {
    const half = span / 2, top = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = -half + t * half, y = rise * Math.pow(t, curve) + flick * Math.pow(1 - t, 5);
      top.push([x, y]);
    }
    const right = top.slice(0, -1).reverse().map(([x, y]) => [-x, y]);
    const upper = [...top, ...right];
    const lower = upper.map(([x, y]) => [x, y - thickness]).reverse();
    return this.prism(material, [...upper, ...lower], length, position, rotation);
  }
  // Stacked steps along +Z: the top step is against z=0 and each lower one steps out.
  stairs(material, { width, steps, rise, run }, position) {
    for (let i = 0; i < steps; i++) {
      const h = rise * (steps - i);
      this.box(material, [width, h, run], [position[0], position[1] + h / 2, position[2] + run * (i + .5)]);
    }
    return this;
  }
}

export function finish(model) {
  const materials = new Map(), buckets = new Map();
  for (const [name, m] of Object.entries(model.materials)) {
    materials.set(name, new THREE.MeshStandardMaterial({
      name, color: m.color, roughness: m.roughness, metalness: m.metalness,
      ...(m.emissive ? { emissive: m.emissive, emissiveIntensity: m.emissiveIntensity ?? 1 } : {}),
      ...(m.opacity !== undefined ? { transparent: true, opacity: m.opacity } : {}),
      side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    }));
  }
  for (const part of model.parts) {
    let geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    if (!buckets.has(part.material)) buckets.set(part.material, []);
    buckets.get(part.material).push(geometry);
  }
  const group = new THREE.Group(); group.name = model.id;
  for (const [name, geometries] of buckets) {
    const merged = geometries.length === 1 ? geometries[0] : mergeAll(geometries);
    const mesh = new THREE.Mesh(merged, materials.get(name)); mesh.name = name; group.add(mesh);
  }
  const bounds = new THREE.Box3().setFromObject(group, true), center = bounds.getCenter(new THREE.Vector3());
  for (const mesh of group.children) mesh.geometry.translate(-center.x, -bounds.min.y, -center.z);
  group.updateMatrixWorld(true);
  return group;
}

function mergeAll(geometries) {
  const merged = mergeGeometries(geometries, false);
  if (!merged) throw Error('geometry merge failed');
  return merged;
}
