// (2026-12-19) Moving mechanisms keep moving in a GLB copy: one looping clip 「動く部品」.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Scene } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { bakeMotion, innerPose, motionCycle, LOOP } from '../src/diorama/render/motionPose.js';
import { stageMotionClip } from '../src/core/glbMotion.js';
import { dedupeGlb } from '../src/core/glbDedupe.js';

const lift = { type: 'lift', amp: 3, period: 7, phase: 0 };
const spin = { type: 'spin', speed: -2.2, axis: 'y' };
const blink = { type: 'blink', period: 5.6, phase: -0.12 };
const slide = { type: 'slide', amp: 2, period: 2.4, phase: 0.31, dir: [1, 0, 0] };

test('repeating motions bake into a whole number of cycles that loops without a jump', () => {
  for (const anim of [lift, spin, blink, slide, { type: 'swing', amp: 0.8, period: 3.2, axis: 'x' }, { type: 'scroll', period: 2, speed: 1.5, dir: [0, 0, 1] }]) {
    const b = bakeMotion(anim, 0.4);
    assert.ok(b, anim.type);
    assert.equal(b.times[0], 0); assert.equal(b.times[b.times.length - 1], LOOP);
    assert.ok(Number.isInteger(b.cycles) && b.cycles >= 1);
    // its speed changes by a few per cent at most
    assert.ok(Math.abs(b.cycles * motionCycle(anim) / LOOP - 1) < 0.07, `${anim.type} stretch`);
    const last = b.times.length - 1;
    if (b.position && anim.type !== 'scroll') for (let k = 0; k < 3; k++) assert.ok(Math.abs(b.position[k] - b.position[last * 3 + k]) < 1e-3, `${anim.type} position loops`);
    if (b.quaternion) {
      const q0 = b.quaternion.slice(0, 4), q1 = b.quaternion.slice(last * 4, last * 4 + 4);
      assert.ok(Math.abs(Math.abs(q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3]) - 1) < 1e-3, `${anim.type} turn loops`);
    }
  }
});

test('each motion fills only the channels it changes', () => {
  const l = bakeMotion(lift);
  assert.ok(l.position && !l.quaternion && !l.scale);
  assert.ok(Math.max(...l.position.filter((_, i) => i % 3 === 1)) <= 3 + 1e-6);
  const s = bakeMotion(spin);
  assert.ok(s.quaternion && !s.position && !s.scale);
  const k = bakeMotion(blink);
  assert.ok(k.scale && !k.position);
  // folded away: near zero, never negative
  assert.ok(Math.min(...k.scale) >= 0 && Math.min(...k.scale) < 0.01);
});

test('motions that wait for the player stay still in the copy', () => {
  for (const anim of [{ type: 'collapse', delay: 0.4, recover: 3, contactId: 'a' }, { type: 'rise', amp: 4, speed: 0.1 }, { type: 'flow', role: 'door', id: 'd1' }, { type: 'slide', period: 2 }])
    assert.equal(bakeMotion(anim), null, anim.type);
});

test('the editor pose rule keeps what the editor drew before', () => {
  // a slide along piece x on a pivot turned 90 degrees moves along the pivot's local z, as AnimatedGroup did
  const p = innerPose(slide, { offset: 1.5 }, Math.PI / 2);
  assert.ok(Math.abs(p.position[0]) < 1e-9 && Math.abs(p.position[2] - 1.5) < 1e-9);
  assert.deepEqual(innerPose(spin, { angle: 0.7 }).rotation, [0, 0.7, 0]);
  assert.deepEqual(innerPose({ type: 'swing', axis: 'z' }, { angle: 0.3 }).rotation, [0, 0, 0.3]);
  assert.equal(innerPose({ type: 'rise' }, { dy: 1 }, 0, false).visible, false);
  assert.equal(innerPose(blink, { scale: 0.02 }).visible, false);
});

test('a stage copy carries one clip that moves the named mechanisms', async () => {
  const previous = globalThis.FileReader;
  globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); } };
  const geo = new BoxGeometry(1, 0.3, 1), mat = new MeshStandardMaterial();
  try {
    const scene = new Scene();
    const piece = (name, anim, hidden = false) => {
      const g = new Group(); g.name = name;
      const outer = new Group(), inner = new Group();
      inner.userData = { motion: { anim, ry: 0 } }; inner.visible = !hidden;
      inner.add(new Mesh(geo, mat)); outer.add(inner); g.add(outer); scene.add(g);
    };
    piece('[diorama]_3番目のリフト', lift);
    piece('[diorama]_5番目の回転バー', spin);
    piece('[diorama]_消える足場', blink, true); // caught folded away at the moment of export
    piece('[diorama]_落ちる床', { type: 'collapse', delay: 0.4, recover: 3, contactId: 'x' });
    const { clip, moving } = stageMotionClip(scene);
    assert.equal(moving, 3);
    const { glb } = dedupeGlb(await new GLTFExporter().parseAsync(scene, { binary: true, animations: [clip] }));
    const buf = Buffer.from(glb), json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
    assert.equal(json.animations.length, 1);
    assert.equal(json.animations[0].name, '動く部品');
    const targets = new Set(json.animations[0].channels.map(c => json.nodes[c.target.node].name));
    assert.deepEqual([...targets].sort(), ['3番目のリフトの動き', '5番目の回転バーの動き', '消える足場の動き'].sort());
    const paths = json.animations[0].channels.map(c => c.target.path).sort();
    assert.deepEqual(paths, ['rotation', 'scale', 'translation']);
    for (const s of json.animations[0].samplers) assert.ok(Math.abs(json.accessors[s.input].max[0] - LOOP) < 1e-3);
    // no editor-only data is left in the file
    assert.ok(!JSON.stringify(json.nodes).includes('motion'));
  } finally { globalThis.FileReader = previous; geo.dispose(); mat.dispose(); }
});
