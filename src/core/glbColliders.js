// (2026-12-22) A GLB copy carries the stage's collision: one group node 「当たり判定」 with one plain box per collider
// that test play walks on (the same parts createSpatialWorld uses: getCollisionParts + the tree/shrub cores).
// Blender shows them as boxes (hide the collection, or use it); in Unity (glTFast) select the children, add a
// Box Collider (or Mesh Collider) and turn the Mesh Renderer off. glTF has no "invisible" flag, so every box node
// carries extras {collider: true} and one shared see-through material named 当たり判定.
// Moving parts (lifts, spinning bars, falling floors …) are left out: their boxes move with the clip 「動く部品」 and a
// still box would block where nothing stands. Water and danger zones are left out too (test play does not stand on them).
// All boxes share one 1 m unit box, scaled per node, so the file stores the box once.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { getCollisionParts, isWalkable } from './spatialGeometry.js';
import { vegetationCollisionParts } from './vegetationOverlap.js';

export const COLLIDER_GROUP = '当たり判定';

const finite = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

// World-space boxes { pos, size, rot, walk } (rot: Euler XYZ in radians, as the editor draws the objects).
export function stageColliderBoxes(objects = []) {
  const out = [];
  for (const o of objects) {
    if (!o || !finite(o.pos)) continue;
    for (const p of vegetationCollisionParts(o, getCollisionParts(o))) {
      if (!finite(p?.pos) || !finite(p?.size) || p.size.some(v => !(v > 1e-4))) continue;
      const rot = finite(p.rot) ? p.rot : [0, 0, 0];
      out.push({ pos: [...p.pos], size: [...p.size], rot: [...rot], walk: isWalkable(p) });
    }
  }
  return out;
}

// Adds the 「当たり判定」 group to root (the export snapshot, whose own transform is the identity). Returns the count.
export function addColliderGroup(root, objects) {
  const boxes = stageColliderBoxes(objects);
  if (!boxes.length) return 0;
  const geometry = new BoxGeometry(1, 1, 1);
  geometry.deleteAttribute('uv');
  const material = new MeshBasicMaterial({ name: COLLIDER_GROUP, color: 0x33cc66, transparent: true, opacity: 0.25, depthWrite: false });
  const group = new Group();
  group.name = COLLIDER_GROUP;
  group.userData = { colliders: true };
  boxes.forEach((b, i) => {
    const mesh = new Mesh(geometry, material);
    mesh.name = `${COLLIDER_GROUP}_${i}`;
    mesh.position.set(...b.pos);
    mesh.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
    mesh.scale.set(...b.size);
    mesh.userData = { collider: true, walk: b.walk };
    group.add(mesh);
  });
  root.add(group);
  return boxes.length;
}
