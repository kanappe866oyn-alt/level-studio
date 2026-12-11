import { readFileSync, writeFileSync } from 'node:fs';
import { Box3, Matrix4, Vector3, Quaternion } from 'three';
import { getModelDefault } from '../src/core/modelCatalog.js';

const entries = {};
for (const variant of [1, 2, 3]) {
  const ref = getModelDefault('building', variant), buffer = readFileSync(new URL(`../public${ref.path}`, import.meta.url));
  const gltf = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12))), parts = {};
  function visit(index, parent) {
    const n = gltf.nodes[index], local = n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().compose(new Vector3().fromArray(n.translation || [0, 0, 0]), new Quaternion().fromArray(n.rotation || [0, 0, 0, 1]), new Vector3().fromArray(n.scale || [1, 1, 1]));
    const matrix = new Matrix4().multiplyMatrices(parent, local);
    if (n.mesh !== undefined && /^(Door trim left|Door trim right|Door lintel|Entry ramp|Entrance canopy)$/.test(n.name || '')) {
      const box = new Box3();
      for (const p of gltf.meshes[n.mesh].primitives) {
        const a = gltf.accessors[p.attributes.POSITION];
        box.union(new Box3(new Vector3().fromArray(a.min), new Vector3().fromArray(a.max)).applyMatrix4(matrix));
      }
      parts[n.name] = { min: box.min.toArray().map((v, i) => (v - (i === 1 ? ref.bounds.minY : ref.bounds.center[i])) * ref.scale),
        max: box.max.toArray().map((v, i) => (v - (i === 1 ? ref.bounds.minY : ref.bounds.center[i])) * ref.scale) };
    }
    for (const c of n.children || []) visit(c, matrix);
  }
  for (const index of gltf.scenes[gltf.scene || 0].nodes) visit(index, new Matrix4());
  const left = parts['Door trim left'], right = parts['Door trim right'], ramp = parts['Entry ramp'];
  if (!left || !right || !ramp) throw new Error(`building/${variant}: entrance geometry missing`);
  entries[variant] = { path: ref.path, size: ref.size, doorX: (left.max[0] + right.min[0]) / 2,
    doorZ: (left.max[2] + left.min[2]) / 2, doorWidth: right.min[0] - left.max[0],
    collisionFront: Math.max(left.max[2], right.max[2]) + 0.02,
    overhangBottom: Math.min(parts['Door lintel'].min[1], parts['Entrance canopy']?.min[1] ?? Infinity),
    ramp: { x: (ramp.min[0] + ramp.max[0]) / 2, width: ramp.max[0] - ramp.min[0], near: ramp.max[2], far: ramp.min[2], height: ramp.max[1] }, parts };
}
writeFileSync(new URL('../src/data/building_entries.json', import.meta.url), JSON.stringify(entries, null, 2) + '\n');
console.log('Measured door frames and entry ramps of 3 existing public building models.');
