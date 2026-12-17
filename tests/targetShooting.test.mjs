import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShotQuery, shotRange } from '../src/components/targetShot.js';

const forward = new THREE.Vector3(0, 0, -1);
const origin = new THREE.Vector3(0, 1.1, 0);
const target = (z = -180, x = 0) => ({ id: `t${x}:${z}`, pos: [x, 0, z], yaw: 0 });
function wall(scene, z, x = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.1), new THREE.MeshBasicMaterial());
  m.position.set(x, 1.5, z); scene.add(m); scene.updateMatrixWorld(true);
  return m;
}
function query(scene, targets, run) {
  const q = createShotQuery(scene, targets);
  try { run(q); } finally { q.dispose(); scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
}

test('a far mannequin and a narrow limb gap hit the forgiving body box, beyond the old 90m', () => {
  for (const distance of [2, 89, 90, 91, 180, 500, 2000]) for (const x of [0, 0.29, -0.39]) {
    const t = target(-distance, x);
    query(new THREE.Scene(), [t], q => {
      const hit = q.shoot(origin, forward);
      assert.equal(hit.kind, 'hit', `${distance}m x=${x}`);
      assert.equal(hit.id, t.id);
      assert.ok(hit.range > distance);
    });
  }
});

test('a wall blocks a far target, including a thin wall within the enlarged front edge', () => {
  for (const z of [-4, -120, -179.8]) {
    const scene = new THREE.Scene(); wall(scene, z);
    query(scene, [target()], q => {
      const hit = q.shoot(origin, forward);
      assert.equal(hit.kind, 'miss'); assert.ok(hit.point); assert.ok(hit.distance < 180);
    });
  }
});

test('an off-target shot misses, a floor hit has an impact normal, and fallen targets do not score again', () => {
  const scene = new THREE.Scene(), t = target();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(100, 0.2, 100), new THREE.MeshBasicMaterial());
  floor.position.y = -0.1; scene.add(floor);
  query(scene, [t], q => {
    assert.equal(q.shoot(origin, new THREE.Vector3(0.1, 0, -1).normalize()).kind, 'miss');
    assert.equal(q.shoot(new THREE.Vector3(0.43, 1.1, 0), forward).kind, 'miss');
    assert.equal(q.shoot(new THREE.Vector3(0, 1.9, 0), forward).kind, 'miss');
    const miss = q.shoot(origin, new THREE.Vector3(0, -1, -1).normalize());
    assert.equal(miss.kind, 'miss'); assert.ok(Math.abs(miss.point.y) < 0.00001); assert.ok(miss.normal.y > 0.99);
    assert.equal(q.shoot(origin, forward, new Set([t.id])).kind, 'miss');
  });
});

test('late meshes, live doors, invisible ancestors, transparent glass, and practice effects', () => {
  const scene = new THREE.Scene(), group = new THREE.Group(); scene.add(group);
  query(scene, [target()], q => {
    assert.equal(q.shoot(origin, forward).kind, 'hit');
    const door = wall(group, -10); scene.updateMatrixWorld(true);
    assert.equal(q.shoot(origin, forward).kind, 'miss');
    group.visible = false;
    assert.equal(q.shoot(origin, forward).kind, 'hit');
    group.visible = true; door.material.transparent = true; door.material.opacity = 0.2;
    assert.equal(q.shoot(origin, forward).kind, 'hit');
    door.material.opacity = 1; group.userData.practiceOnly = true;
    assert.equal(q.shoot(origin, forward).kind, 'hit');
    group.userData.practiceOnly = false; door.position.x = 10; scene.updateMatrixWorld(true);
    assert.equal(q.shoot(origin, forward).kind, 'hit');
    door.position.x = 0; scene.updateMatrixWorld(true);
    assert.equal(q.shoot(origin, forward).kind, 'miss');
    group.remove(door); door.geometry.dispose(); door.material.dispose();
    assert.equal(q.shoot(origin, forward).kind, 'hit');
  });
});

test('initially hidden doors can become visible, and nearest of multiple targets wins', () => {
  const scene = new THREE.Scene(), door = wall(scene, -10); door.visible = false;
  query(scene, [target(-180), target(-100)], q => {
    assert.equal(q.shoot(origin, forward).id, target(-100).id);
    door.visible = true;
    assert.equal(q.shoot(origin, forward).kind, 'miss');
  });
});

test('instanced walls use their instance transform for distance and impact normal', () => {
  const scene = new THREE.Scene();
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 3, 0.1), new THREE.MeshBasicMaterial(), 2);
  walls.setMatrixAt(0, new THREE.Matrix4().makeTranslation(12, 1.5, -10));
  walls.setMatrixAt(1, new THREE.Matrix4().makeRotationY(Math.PI / 6).setPosition(0, 1.5, -20));
  scene.add(walls);
  query(scene, [target()], q => {
    const hit = q.shoot(origin, forward);
    assert.equal(hit.kind, 'miss'); assert.ok(hit.distance > 19 && hit.distance < 21);
    assert.ok(hit.normal.dot(forward) < -0.8);
    assert.ok(Math.abs(hit.normal.x - 0.5) < 0.001);
  });
});

test('targets above and below the player are reachable by a sloped shot', () => {
  for (const y of [-40, 0, 80]) {
    const t = { id: 'elevated', pos: [50, y, -250], yaw: Math.PI / 2 };
    const aim = new THREE.Vector3(50, y + 1.1, -250).sub(origin).normalize();
    query(new THREE.Scene(), [t], q => assert.equal(q.shoot(origin, aim).id, 'elevated'));
  }
});

test('range follows the player and every target, even outside stage bounds', () => {
  const bounds = new THREE.Box3(new THREE.Vector3(-300, -20, -300), new THREE.Vector3(300, 100, 300));
  for (const eye of [origin, new THREE.Vector3(1000, 12, 900)]) {
    const targets = [target(-2000), target(-10, 100)];
    const range = shotRange(eye, targets, bounds);
    for (const t of targets) assert.ok(range > eye.distanceTo(new THREE.Vector3(...t.pos)));
    assert.ok(range > eye.distanceTo(bounds.max));
  }
});

test('broad phase avoids triangle tests for thousands of off-axis meshes', () => {
  const scene = new THREE.Scene();
  const geometry = new THREE.BoxGeometry(1, 2, 1), material = new THREE.MeshBasicMaterial();
  for (let i = 0; i < 4000; i++) {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(10 + i % 100, 1, -i); scene.add(mesh);
  }
  query(scene, [target()], q => {
    const hit = q.shoot(origin, forward);
    assert.equal(hit.kind, 'hit'); assert.equal(hit.meshes, 4000); assert.equal(hit.tested, 0);
  });
});
