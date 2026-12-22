// (2026-12-22) A GLB copy carries the stage's collision as the group 「当たり判定」 (core/glbColliders.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Scene } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { addColliderGroup, stageColliderBoxes, COLLIDER_GROUP } from '../src/core/glbColliders.js';
import { stageMotionClip } from '../src/core/glbMotion.js';
import { dedupeGlb } from '../src/core/glbDedupe.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-4, `${msg}: ${a} vs ${b}`);

async function exportGlb(scene, animations = []) {
  const previous = globalThis.FileReader;
  globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); } };
  try {
    const { glb } = dedupeGlb(await new GLTFExporter().parseAsync(scene, { binary: true, animations }));
    const buf = Buffer.from(glb);
    return { bytes: buf.length, json: JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString()) };
  } finally { globalThis.FileReader = previous; }
}

// a floor, a turned wall, a straight stair (one box per step), a diorama piece with one still and one moving collider
const stage = [
  { id: 'floor', type: 'box', role: 'ground', pos: [0, -0.25, 0], size: [20, 0.5, 20], rot: [0, 0, 0] },
  { id: 'wall', type: 'box', role: 'wall', pos: [4, 1.5, 2], size: [6, 3, 0.4], rot: [0, Math.PI / 6, 0] },
  { id: 'stair', type: 'box', role: 'climb', variant: 1, pos: [-5, 1, 0], size: [2, 2, 4], rot: [0, 0, 0] },
  { id: 'd', role: 'diorama', pos: [0, 0, 8], rot: [0, Math.PI / 2, 0], size: [4, 2, 4], diorama: {
    parts: [{ p: [0, 0.5, 0], s: [2, 1, 2] }], anims: [{ type: 'lift', amp: 2, period: 4 }],
    colliders: [{ p: [1, 0.5, 0], s: [2, 1, 3], walk: true }, { p: [0, 1, 0], s: [1, 0.2, 1], walk: true, a: 0 }] } },
];

test('the collider boxes are the test-play boxes, in world space, without the moving ones', () => {
  const boxes = stageColliderBoxes(stage);
  const steps = boxes.length - 3;
  assert.ok(steps >= 2, 'the stair gives one box per step');
  const [floor, wall] = boxes;
  assert.deepEqual(floor.size, [20, 0.5, 20]); assert.equal(floor.walk, true);
  assert.deepEqual(wall.size, [6, 3, 0.4]); near(wall.rot[1], Math.PI / 6, 'wall turn'); assert.equal(wall.walk, false);
  // the diorama's still collider, turned with the piece: local (1, 0.5, 0) turned 90 degrees is (0, 0.5, -1)
  const d = boxes[boxes.length - 1];
  assert.deepEqual(d.size, [2, 1, 3]);
  near(d.pos[0], 0, 'x'); near(d.pos[1], 0.5, 'y'); near(d.pos[2], 7, 'z'); near(d.rot[1], Math.PI / 2, 'turn');
});

test('a stage copy carries one group 当たり判定 of exact boxes sharing one mesh, beside the 動く部品 clip', async () => {
  const makeScene = () => {
    const scene = new Scene();
    const look = new Mesh(new BoxGeometry(20, 0.5, 20), new MeshStandardMaterial()); look.name = 'floor'; scene.add(look);
    const g = new Group(); g.name = '[diorama]_リフト';
    const inner = new Group(); inner.userData = { motion: { anim: { type: 'lift', amp: 2, period: 4, phase: 0 }, ry: 0 } };
    inner.add(new Mesh(new BoxGeometry(1, 0.2, 1), new MeshStandardMaterial())); g.add(inner); scene.add(g);
    return scene;
  };
  const bare = makeScene();
  const plain = await exportGlb(bare, [stageMotionClip(bare).clip]);
  const scene = makeScene();
  const count = addColliderGroup(scene, stage);
  const expected = stageColliderBoxes(stage);
  assert.equal(count, expected.length);
  const { clip } = stageMotionClip(scene);
  const { json, bytes } = await exportGlb(scene, [clip]);
  const groupNode = json.nodes.find(n => n.name === COLLIDER_GROUP);
  assert.ok(groupNode, 'group node');
  assert.equal(groupNode.children.length, count);
  assert.deepEqual(groupNode.extras, { colliders: true });
  const meshIds = new Set();
  groupNode.children.forEach((k, i) => {
    const n = json.nodes[k];
    assert.equal(n.name, `${COLLIDER_GROUP}_${i}`);
    assert.equal(n.extras.collider, true);
    meshIds.add(n.mesh);
    const want = expected[i];
    for (let a = 0; a < 3; a++) { near(n.scale?.[a] ?? 1, want.size[a], `scale ${i}`); near(n.translation?.[a] ?? 0, want.pos[a], `pos ${i}`); }
  });
  assert.equal(meshIds.size, 1, 'one box mesh stored once');
  const box = json.meshes[[...meshIds][0]];
  assert.equal(json.materials[box.primitives[0].material].name, COLLIDER_GROUP);
  // the moving part still moves, and the colliders are not in the clip
  assert.equal(json.animations.length, 1); assert.equal(json.animations[0].name, '動く部品');
  for (const ch of json.animations[0].channels) assert.ok(!groupNode.children.includes(ch.target.node));
  // a few hundred bytes per box at most
  assert.ok(bytes - plain.bytes < 2000 + count * 300, `added ${bytes - plain.bytes} bytes`);
});
