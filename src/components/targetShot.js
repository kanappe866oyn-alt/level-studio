// Shared by the real trigger and Node tests. Practice-only objects never stop a bullet.
import * as THREE from 'three';

export const HITBOX = { halfWidth: 0.42, halfDepth: 0.42, height: 1.88 };

export function targetBox(target, box = new THREE.Box3()) {
  const [x, y, z] = target.pos;
  return box.set(new THREE.Vector3(x - HITBOX.halfWidth, y + 0.04, z - HITBOX.halfDepth),
    new THREE.Vector3(x + HITBOX.halfWidth, y + HITBOX.height, z + HITBOX.halfDepth));
}

export function shotRange(origin, targets, bounds) {
  let range = 90;
  for (const t of targets) range = Math.max(range, origin.distanceTo(new THREE.Vector3(...t.pos)) + HITBOX.height + 2);
  if (bounds && !bounds.isEmpty()) range = Math.max(range, origin.distanceTo(bounds.getCenter(new THREE.Vector3())) + bounds.getSize(new THREE.Vector3()).length() / 2 + 2);
  return range;
}

function eligible(object) {
  for (let o = object; o; o = o.parent) if (!o.visible || o.userData.practiceOnly) return false;
  return true;
}

// Cache mesh membership and local bounds, including late-loaded GLBs. Broad box tests
// precede triangle tests; only geometry nearer than the nearest target can block it.
// Keep live matrices so moving doors still block shots in their current positions.
export function createShotQuery(scene, targets) {
  const raycaster = new THREE.Raycaster();
  const point = new THREE.Vector3(), box = new THREE.Box3();
  const stageBounds = new THREE.Box3();
  const proxies = targets.map(target => ({ target, box: targetBox(target) }));
  let dirty = true, meshes = [], watched = [];
  const invalidate = () => { dirty = true; };
  const unwatch = () => {
    for (const o of watched) { o.removeEventListener('childadded', invalidate); o.removeEventListener('childremoved', invalidate); }
    watched = [];
  };
  const refresh = () => {
    unwatch(); meshes = []; stageBounds.makeEmpty();
    scene.updateMatrixWorld(true);
    scene.traverse(o => {
      if (o.userData.practiceOnly) return;
      o.addEventListener('childadded', invalidate); o.addEventListener('childremoved', invalidate); watched.push(o);
      if (!o.isMesh) return;
      for (let parent = o; parent; parent = parent.parent) if (parent.userData.practiceOnly) return;
      if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); }
      else if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const local = (o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox)?.clone();
      if (!local || local.isEmpty()) return;
      meshes.push({ object: o, local });
      stageBounds.union(box.copy(local).applyMatrix4(o.matrixWorld));
    });
    dirty = false;
  };
  refresh();
  return {
    prepare() { if (dirty) refresh(); },
    shoot(origin, direction, down = new Set()) {
      if (dirty) refresh();
      const range = shotRange(origin, targets, stageBounds);
      raycaster.set(origin, direction); raycaster.near = 0; raycaster.far = range;
      let best = null, limit = range;
      for (const p of proxies) {
        if (down.has(p.target.id) || !raycaster.ray.intersectBox(p.box, point)) continue;
        const distance = origin.distanceTo(point);
        // Check cover as far as the body's centre plane: an enlarged front edge
        // must never let a shot reach a mannequin just behind a thin wall.
        const depth = Math.max(distance, p.box.getCenter(new THREE.Vector3()).sub(origin).dot(direction));
        if (depth < limit) { limit = depth; best = { kind: 'hit', id: p.target.id, point: point.clone(), distance }; }
      }
      const candidates = [];
      for (const m of meshes) {
        if (!eligible(m.object)) continue;
        box.copy(m.local).applyMatrix4(m.object.matrixWorld);
        if (!box.containsPoint(origin) && !raycaster.ray.intersectBox(box, point)) continue;
        const near = box.containsPoint(origin) ? 0 : origin.distanceTo(point);
        if (near <= limit) candidates.push({ ...m, near });
      }
      candidates.sort((a, b) => a.near - b.near);
      let tested = 0;
      for (const m of candidates) {
        if (m.near > limit) break;
        raycaster.far = limit;
        const intersections = []; tested++;
        m.object.raycast(raycaster, intersections);
        for (const h of intersections) {
          const material = Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex || 0] : h.object.material;
          if (material?.visible === false || (material?.transparent && material.opacity < 0.5) || h.distance > limit) continue;
          // A wall wins a tie with the enlarged target box.
          limit = h.distance;
          let normal = direction.clone().negate();
          if (h.face) {
            const matrix = h.object.matrixWorld.clone();
            if (h.instanceId != null) { const instance = new THREE.Matrix4(); h.object.getMatrixAt(h.instanceId, instance); matrix.multiply(instance); }
            normal = h.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix));
            if (normal.dot(direction) > 0) normal.negate();
          }
          best = { kind: 'miss', point: h.point.clone(), normal, distance: h.distance };
        }
      }
      return { kind: 'miss', ...best, range, meshes: meshes.length, tested };
    },
    dispose: unwatch,
  };
}
