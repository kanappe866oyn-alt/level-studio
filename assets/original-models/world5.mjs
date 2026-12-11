// World pack 5: thirteen buildings, ten trees, nine plants, four cliffs, five rocks, nine vehicles, six covers/barriers and eight landmarks.
// Own shapes from primitives; no external assets. Front faces +Z (a building's entrance side, a vehicle's nose, a cliff's face).
// Rules for this pack: buildings stay within about 25 m on the long side and depth; cover/barrier parts are 2-5 m long so they can be repeated;
// cliffs have a flat bottom that sits on the ground (6-15 m long, 4-12 m high).
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';
import { glassMat, seeded, limb, bar, frustum, rock } from './helpers.mjs';

const HALF = Math.PI / 2, TURN = [0, -HALF, 0];
const at = (yaw, [x, y, z]) => [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)];
const FACES = [0, HALF, Math.PI, -HALF];

function win(m, frame, glass, pos, [w, h], yaw = 0, bars = true) {
  const f = [Math.sin(yaw), 0, Math.cos(yaw)], on = k => [pos[0] + f[0] * k, pos[1], pos[2] + f[2] * k];
  m.box(frame, [w + .18, h + .18, .1], pos, [0, yaw, 0]);
  m.box(glass, [w, h, .08], on(.03), [0, yaw, 0]);
  if (bars) { m.box(frame, [.05, h, .05], on(.07), [0, yaw, 0]); m.box(frame, [w, .05, .05], on(.07), [0, yaw, 0]); }
}
function facade(m, frame, glass, face, us, ys, off, size, bars = true) {
  for (const u of us) for (const y of ys) win(m, frame, glass, at(FACES[face], [u, y, off]), size, FACES[face], bars);
}
function arch(m, material, pos, r, t, depth) {
  const outer = [], inner = [];
  for (let i = 0; i <= 12; i++) { const a = i * Math.PI / 12; outer.push([Math.cos(a) * (r + t), Math.sin(a) * (r + t)]); inner.push([Math.cos(a) * (r - t), Math.sin(a) * (r - t)]); }
  return m.prism(material, [...outer, ...inner.reverse()], depth, pos);
}
const gable = (m, material, span, rise, thick, length, position, rotation) => m.prism(material, [[-span / 2, 0], [0, rise], [span / 2, 0], [span / 2, -thick], [0, rise - thick], [-span / 2, -thick]], length, position, rotation);
function column(m, material, [x, y, z], r, h) {
  m.box(material, [r * 3, r * .8, r * 3], [x, y + r * .4, z]); m.cyl(material, r, r * 1.05, h - r * 1.6, [x, y + h / 2, z], 14); m.box(material, [r * 3, r * .8, r * 3], [x, y + h - r * .4, z]);
}
const cone = (m, material, r0, r1, h, [x, y, z], seg = 12) => m.cyl(material, r1, r0, h, [x, y + h / 2, z], seg);
const pose = (yaw, pitch) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))); return [e.x, e.y, e.z]; };
const aim = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
function stalk(m, material, [x, y, z], a, lean, h, w, t = w) {
  const d = [Math.sin(a) * Math.sin(lean), Math.cos(lean), Math.cos(a) * Math.sin(lean)];
  m.box(material, [w, h, t], [x + d[0] * h / 2, y + d[1] * h / 2, z + d[2] * h / 2], pose(a, lean));
  return [x + d[0] * h, y + d[1] * h, z + d[2] * h];
}
function blade(m, material, base, a, e, length, width, teeth = 8, thick = .03) {
  const left = [], right = [];
  for (let k = 0; k <= teeth; k++) {
    const t = k / teeth, w = width * Math.max(.05, Math.pow(Math.sin(Math.PI * Math.min(1, t * .96 + .04)), .7)) * (k % 2 && k < teeth ? .62 : 1);
    left.push([-w, t * length]); right.push([w, t * length]);
  }
  m.prism(material, [...left, ...right.reverse()], thick, base, pose(a + Math.PI, -HALF + e));
  const d = aim(a, e);
  return [base[0] + d[0] * length, base[1] + d[1] * length, base[2] + d[2] * length];
}
function framed(origin, pitch, yaw = 0) {
  const frame = new THREE.Matrix4().compose(new THREE.Vector3(...origin), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  return (m, material, geometry, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
    geometry.applyMatrix4(frame.clone().multiply(local));
    return m.add(material, geometry);
  };
}
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d), cylGeo = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const plan = (m, material, pts, t, y, sx = 1, sz = sx) => m.prism(material, pts.map(([x, z]) => [x * sx, z * sz]), t, [0, y, 0], [HALF, 0, 0]);
function wheel(m, tyre, hub, [x, y, z], r, w) {
  m.cyl(tyre, r, r, w, [x, y, z], 16, [0, 0, HALF]); m.cyl(hub, r * .55, r * .55, w + .03, [x, y, z], 10, [0, 0, HALF]);
}
// A closed ring-profile lathe: outer wall going up then the inner wall coming down, so the shell is watertight. outer/inner are [r, y] lists bottom to top.
const shell = (m, material, outer, inner, position, segments = 20) => m.lathe(material, [...outer, ...[...inner].reverse(), outer[0]], position, segments);

// ---------------------------------------------------------------- buildings

function sawtoothFactory() {
  const m = new Model('sawtooth_factory', {
    brick: mat('#8a4a3a', .9), course: mat('#a15f4c', .9), concrete: mat('#aaa8a2', .85), roof: mat('#6d747a', .6, .3), glass: glassMat('#2a3a46', .7), door: mat('#3f6a5a', .6, .3), dark: mat('#2c2e31', .7), pipe: mat('#8b9298', .5, .6), stripe: mat('#c0392b', .7), yellow: mat('#e0b02f', .65),
  });
  m.box('concrete', [22.6, .5, 14.6], [0, .25, 0]);
  m.box('brick', [22, 5.6, 14], [0, 3.3, 0]); for (let i = 0; i < 5; i++) m.box('course', [22.04, .1, 14.04], [0, 1.3 + i * 1.0, 0]);
  m.box('concrete', [22.3, .3, 14.3], [0, 6.25, 0]);
  for (let i = 0; i < 5; i++) { const x = -8.8 + i * 4.4; m.prism('roof', [[-2.2, 0], [2.2, 0], [2.2, 2.3]], 14.2, [x, 6.4, 0]); m.box('glass', [.08, 2.0, 13.6], [x + 2.24, 7.55, 0]); }
  facade(m, 'concrete', 'glass', 0, [-8.4, -5.6, -2.8, 0], [3.4], 7, [1.5, 1.5], false); for (const f of [1, 3]) facade(m, 'concrete', 'glass', f, [-4.5, 0, 4.5], [3.4], 11, [1.5, 1.5], false);
  m.box('door', [3.6, 3.8, .12], [6.2, 2.4, 7.06]); for (let k = 0; k < 8; k++) m.box('dark', [3.6, .05, .14], [6.2, 1.0 + k * .45, 7.1]); m.box('yellow', [4.2, .25, .2], [6.2, 4.5, 7.1]);
  for (const x of [4.0, 8.4]) m.cyl('yellow', .12, .12, 1.0, [x, 1.0, 7.6], 8);
  m.box('brick', [6, 4, 5], [-8, 2.5, 9.5]); m.box('concrete', [6.4, .3, 5.4], [-8, 4.65, 9.5]); m.box('glass', [4.4, 1.6, .1], [-8, 2.7, 12.05]); m.box('dark', [1.1, 2.2, .1], [-10.4, 1.6, 12.05]);
  cone(m, 'brick', .95, .62, 17, [8.6, .4, -4.8], 14); for (const y of [15.2, 16.0]) m.cyl('stripe', .66, .66, .3, [8.6, y + .4, -4.8], 14); m.cyl('dark', .7, .66, .25, [8.6, 17.5, -4.8], 14);
  for (const y of [4.6, 5.4]) m.box('pipe', [.2, .2, 9], [11.2, y, -2]); m.cyl('pipe', .14, .14, 4.4, [11.2, 2.4, 2.4], 8); m.cyl('pipe', .5, .5, 1.2, [-4.4, 9.3, -3], 10); cone(m, 'pipe', .52, .12, .5, [-4.4, 9.9, -3], 10);
  return m;
}

function coalPowerPlant() {
  const m = new Model('coal_power_plant', {
    conc: mat('#b8b5ae', .85), conc2: mat('#9f9d97', .85), cooling: mat('#cfccc4', .9), red: mat('#c0392b', .7), white: mat('#eeeeea', .7), pipe: mat('#7c858c', .5, .6), glass: glassMat('#2a3a46', .7), dark: mat('#2c2e31', .7), yellow: mat('#e0b02f', .65), steam: mat('#f4f4f2', .95), metal: mat('#8b9298', .45, .6),
  });
  m.box('conc2', [22.8, .5, 21], [-2, .25, -4.6]);
  m.box('conc', [12, 9, 10], [-7, 5, 0]); m.box('conc2', [12.3, .4, 10.3], [-7, 9.7, 0]); for (let i = 0; i < 11; i++) m.box('conc2', [.12, 8.6, .06], [-12.5 + i * 1.0, 5, 5.05]);
  m.box('glass', [10.4, 1.3, .1], [-7, 7.2, 5.08]); m.box('dark', [3.2, 3.6, .12], [-9.4, 2.3, 5.06]); m.box('yellow', [3.6, .2, .16], [-9.4, 4.25, 5.08]);
  m.box('conc', [9, 17, 10], [4.5, 9, 0]); m.box('conc2', [9.3, .4, 10.3], [4.5, 17.7, 0]); for (let i = 0; i < 4; i++) m.box('glass', [7.2, .9, .1], [4.5, 4 + i * 3.4, 5.08]);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) m.cyl(i % 2 ? 'white' : 'red', .85 - (k * 5 + i) * .03, .9 - (k * 5 + i) * .03 + .0, 5.0, [k ? 8.6 : 1.6, 2.7 + i * 5.0, -5.8], 14);
  shell(m, 'cooling', [[4.5, 0], [4.15, 3], [3.7, 7], [3.5, 10.5], [3.8, 13.5], [4.1, 16]], [[3.9, 16], [3.6, 13.5], [3.3, 10.5], [3.5, 7], [3.95, 3], [4.2, 0]], [-7, .5, -9.6], 24);
  for (const [x, y, z, r, s] of [[-7.2, 18.2, -9.6, 2.3, 1], [-6.2, 20.6, -10.2, 2.0, 1.2], [-7.6, 23, -9.4, 1.7, 1.3]]) m.sphere('steam', r, [x, y, z], [1.4 * s, .85, 1.4 * s], 10);
  for (const y of [4, 6.4]) m.cyl('pipe', .28, .28, 10.5, [-1.5, y, -3.6], 10, [HALF, 0, 0]); m.box('pipe', [.5, 5.6, .5], [-6, 12, -3]); m.cyl('pipe', .5, .5, 7, [2.5, 6.5, 7.5], 10, [0, 0, HALF]);
  for (const x of [-9, -5.5, -2]) { m.box('metal', [1.8, 2, 1.4], [x, 1.5, 8.2]); for (const dx of [-.5, 0, .5]) m.cyl('white', .09, .09, .5, [x + dx, 3.0, 8.2], 6); }
  m.box('conc2', [5.6, 3, 3.2], [7, 2, 7.6]); m.box('glass', [3.6, 1.0, .08], [7, 2.2, 9.22]);
  return m;
}

function cityHotel() {
  const m = new Model('city_hotel', {
    wall: mat('#e6dccb', .85), stone: mat('#8d8579', .9), conc: mat('#bdb9b0', .85), glass: glassMat('#2e4352', .7), rail: glassMat('#a7c3cf', .5), dark: mat('#2b2d31', .7), gold: mat('#c9a24a', .45, .6),
    sign: mat('#ff9a3d', .5, 0, { emissive: '#8a4a12' }), red: mat('#8a2d2d', .8), steel: mat('#8d949a', .4, .7), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }),
  });
  m.box('stone', [18.4, .5, 12.6], [0, .25, 0]); m.box('stone', [18, 4.2, 12], [0, 2.6, 0]); m.box('glass', [10.4, 2.8, .1], [0, 2.0, 6.05]); for (const x of [-5.4, -1.8, 1.8, 5.4]) m.box('gold', [.3, 3.2, .3], [x, 2.1, 6.1]);
  m.box('dark', [8, .3, 3.6], [0, 4.0, 7.8]); for (const x of [-3.5, 3.5]) m.cyl('steel', .1, .1, 3.9, [x, 2.0, 9.4], 8); m.box('lamp', [7.6, .1, .12], [0, 3.8, 9.55]); m.cyl('glass', 1.1, 1.1, 2.4, [0, 1.7, 6.9], 14); m.box('conc', [18.4, .3, 12.4], [0, 4.85, 0]);
  m.box('wall', [14, 19.4, 10], [0, 14.6, -.5]); m.box('conc', [14.4, .5, 10.4], [0, 24.5, -.5]);
  for (let f = 0; f < 7; f++) {
    const y = 6.4 + f * 2.7;
    m.box('conc', [14.4, .2, 1.3], [0, y - 1.2, 5.15]); m.box('rail', [14.4, .9, .04], [0, y - .65, 5.78]);
    for (let i = 0; i < 5; i++) m.box('glass', [2.2, 1.8, .06], [-5.4 + i * 2.7, y + .1, 4.52]);
    for (const s of [-1, 1]) for (const z of [-3, 0, 3]) m.box('glass', [.06, 1.5, 1.6], [s * 7.03, y + .1, z - .5]);
  }
  m.box('sign', [8.4, 1.6, .3], [0, 26.1, -1.2]); for (const x of [-3.5, 3.5]) m.box('steel', [.2, 1.6, .2], [x, 25.3, -1.2]);
  m.box('conc', [2.6, 1.4, 2.4], [4, 25.5, -3]); m.box('conc', [2, 1.2, 2], [-4.5, 25.4, -3.5]);
  for (const x of [-7, 7]) { m.cyl('steel', .06, .06, 5, [x, 2.5, 7.6], 6); m.box('red', [1.2, .75, .05], [x + .65, 4.4, 7.6]); }
  return m;
}

function grandTheatre() {
  const m = new Model('grand_theatre', {
    stone: mat('#e3d9c6', .88), stone2: mat('#bdb2a0', .9), brick: mat('#8c4b3b', .9), red: mat('#8a1f2b', .75), dark: mat('#2b2d31', .7), gold: mat('#c9a24a', .45, .6), bulb: mat('#fff0c0', .3, 0, { emissive: '#e8c36a' }),
    glass: glassMat('#26343f', .75), roof: mat('#4f5359', .6, .2), poster1: mat('#c0392b', .8), poster2: mat('#e0b02f', .8), poster3: mat('#2f6fb5', .8),
  });
  m.stairs('stone2', { width: 12, steps: 4, rise: .2, run: .45 }, [0, 0, 5.0]);
  m.box('stone', [17.4, 12, 9.2], [0, 6.8, 0]); m.box('stone2', [17.8, .8, 9.6], [0, 12.7, 0]); m.box('stone2', [17.8, .8, 9.6], [0, .4, 0]);
  for (let i = 0; i < 4; i++) column(m, 'stone', [-4.8 + i * 3.2, .8, 6.2], .5, 9.2);
  m.box('stone2', [14, 1.4, 3.6], [0, 10.7, 5.8]); m.prism('stone', [[-7.4, 0], [7.4, 0], [0, 2.3]], 3.6, [0, 11.4, 5.8]);
  m.box('dark', [9.6, 1.0, 3.6], [0, 5.2, 7.6]); for (let i = 0; i < 11; i++) m.box('bulb', [.24, .2, .24], [-4.5 + i * .9, 4.65, 9.3]); for (const x of [-4.6, 4.6]) m.cyl('gold', .1, .1, 4.4, [x, 2.5, 9.3], 8);
  for (let i = 0; i < 3; i++) { m.box('dark', [2.0, 2.8, .1], [-3.3 + i * 3.3, 4.2, 4.65]); m.box(['poster1', 'poster2', 'poster3'][i], [1.7, 2.4, .06], [-3.3 + i * 3.3, 4.2, 4.72]); }
  for (const x of [-1.1, 1.1]) m.box('red', [1.8, 3.3, .14], [x, 2.5, 4.64]); m.box('gold', [4.3, .18, .16], [0, 4.2, 4.7]);
  for (const x of [-6.8, 6.8]) for (const y of [4.4, 8.4]) win(m, 'stone2', 'glass', [x, y, 4.62], [1.1, 2.0]);
  for (const s of [-1, 1]) { m.box('stone2', [.9, 1.5, .9], [s * 8.4, 13.6, 4.2]); m.sphere('gold', .5, [s * 8.4, 14.8, 4.2], [1, 1, 1], 8); }
  m.box('brick', [13, 20, 10.4], [0, 10.6, -9.6]); m.box('stone2', [13.4, .5, 10.8], [0, 20.8, -9.6]); for (let i = 0; i < 6; i++) m.box('stone2', [.2, 19, .2], [-6.2 + i * 2.5, 10.6, -4.45]);
  for (const s of [-1, 1]) for (const z of [-7.5, -11.5]) for (const y of [7, 13]) m.box('dark', [.1, 1.6, 1.2], [s * 6.55, y, z]);
  return m;
}

function fireStation() {
  const m = new Model('fire_station', {
    brick: mat('#a3423a', .9), course: mat('#bf5a50', .9), white: mat('#eeeae0', .8), door: mat('#e9e6dc', .7), glass: glassMat('#26343f', .75), dark: mat('#2b2d31', .7), red: mat('#c0222b', .55), lamp: mat('#c8372f', .5, 0, { emissive: '#a31208' }),
    stone: mat('#8d8579', .9), roof: mat('#454a50', .6, .2), steel: mat('#8d949a', .4, .7),
  });
  m.box('stone', [14.4, .5, 10.6], [0, .25, 0]); m.box('brick', [14, 8, 10], [0, 4.5, 0]); for (let i = 0; i < 6; i++) m.box('course', [14.04, .1, 10.04], [0, 1.2 + i * 1.2, 0]);
  m.box('white', [14.4, .4, 10.4], [0, 8.7, 0]); m.box('white', [14.2, .5, 10.2], [0, 9.25, 0]);
  for (let i = 0; i < 3; i++) {
    const x = -4.2 + i * 4.2;
    m.box('white', [3.6, 4.0, .3], [x, 2.5, 5.0]); m.box('door', [3.1, 3.5, .12], [x, 2.25, 5.12]); for (let k = 0; k < 4; k++) m.box('white', [2.8, .05, .06], [x, 1.1 + k * .6, 5.2]);
    m.cyl('white', 1.8, 1.8, .3, [x, 4.5, 5.0], 16, [HALF, 0, 0]); m.cyl('door', 1.6, 1.6, .12, [x, 4.5, 5.12], 16, [HALF, 0, 0]); m.box('door', [3.1, 2.2, .12], [x, 3.7, 5.12]); m.box('glass', [2.6, .55, .08], [x, 3.8, 5.2]);
    win(m, 'white', 'glass', [x, 6.9, 5.02], [1.3, 1.4]);
  }
  m.box('red', [5.4, 1.1, .12], [0, 8.1, 5.08]); m.box('lamp', [.5, .5, .3], [0, 8.8, 5.3]);
  m.box('brick', [3.2, 13, 3.6], [8.2, 6.5, 0]); m.box('course', [3.3, .2, 3.7], [8.2, 12.9, 0]); for (let i = 0; i < 3; i++) m.box('dark', [.9, 1.2, .1], [8.2, 4.4 + i * 3.2, 1.85]); m.box('roof', [3.6, .4, 4.0], [8.2, 13.4, 0]); cone(m, 'roof', 2.0, .1, 1.6, [8.2, 13.6, 0], 4);
  m.cyl('steel', .06, .06, 5, [-7.0, 11.8, 4.4], 6); m.box('red', [1.2, .7, .04], [-6.4, 13.8, 4.4]); m.cyl('red', .2, .2, .8, [-6.3, .9, 5.9], 8); m.box('red', [.4, .12, .12], [-6.3, 1.0, 5.9]);
  m.stairs('stone', { width: 3.6, steps: 2, rise: .2, run: .4 }, [10.6, 0, 1.5]);
  return m;
}

function policeStation() {
  const m = new Model('police_station', {
    wall: mat('#d7d9d6', .85), blue: mat('#2b4f8f', .6), stone: mat('#8d8579', .9), glass: glassMat('#26343f', .75), dark: mat('#2b2d31', .7), lamp: mat('#5aa0ff', .4, 0, { emissive: '#1f5fd0' }), white: mat('#f4f4f2', .8), steel: mat('#8d949a', .4, .7), flag: mat('#2b4f8f', .8), green: mat('#4a7a4a', .9),
  });
  m.box('stone', [15.4, .5, 10.4], [0, .25, 0]); m.box('wall', [15, 10.4, 9.6], [0, 5.7, 0]); m.box('blue', [15.2, .9, 9.8], [0, 6.3, 0]); m.box('white', [15.4, .4, 10], [0, 11.1, 0]);
  facade(m, 'white', 'glass', 0, [-5.5, -2.8, 2.8, 5.5], [3.1], 4.8, [1.6, 1.8]); facade(m, 'white', 'glass', 0, [-5.5, -2.8, 0, 2.8, 5.5], [8.2], 4.8, [1.5, 1.6]);
  for (const f of [1, 3]) facade(m, 'white', 'glass', f, [-3, 0, 3], [3.1, 8.2], 7.5, [1.4, 1.6]);
  m.stairs('stone', { width: 5, steps: 3, rise: .2, run: .45 }, [0, 0, 5.2]);
  for (const x of [-1.9, 1.9]) m.cyl('white', .24, .24, 3.9, [x, 2.5, 5.9], 12); m.box('white', [5.2, .5, 2.2], [0, 4.7, 5.5]); m.box('glass', [2.6, 2.8, .1], [0, 2.1, 4.84]);
  for (const x of [-3.9, 3.9]) { m.cyl('steel', .06, .06, .9, [x, 4.1, 5.6], 6); m.sphere('lamp', .38, [x, 4.8, 5.6], [1, 1, 1], 12); }
  m.cyl('steel', .06, .06, 6, [6.4, 8, 5.6], 6); m.box('flag', [1.4, .9, .05], [7.1, 10.4, 5.6]);
  for (const x of [-4.4, 4.4]) { m.box('stone', [2.0, .5, .8], [x, .75, 5.5]); m.box('green', [1.8, .5, .6], [x, 1.2, 5.5]); }
  m.box('white', [3, 1.2, 2.4], [-4, 11.9, -2]); m.box('white', [2.2, 1.0, 2], [3.5, 11.8, -1.5]);
  return m;
}

function postOffice() {
  const m = new Model('post_office', {
    brick: mat('#b0583f', .9), course: mat('#c8745a', .9), white: mat('#eee9dc', .8), roof: mat('#a43a32', .7), glass: glassMat('#26343f', .75), wood: mat('#4a3322', .88), red: mat('#c0222b', .55), stone: mat('#8d8579', .9), gold: mat('#d3a62e', .45, .6),
  });
  m.box('stone', [9.4, .4, 7.4], [0, .2, 0]); m.box('brick', [9, 4.8, 7], [0, 2.8, 0]); for (let i = 0; i < 4; i++) m.box('course', [9.04, .1, 7.04], [0, 1.0 + i * 1.1, 0]);
  m.box('white', [9.3, .3, 7.3], [0, 5.35, 0]); frustum(m, 'roof', [4.9, 3.9, 3.2, .4, 2.6], [0, 5.5, 0]);
  m.box('brick', [.9, 2.6, .9], [2.6, 7.4, -1.4]); m.box('white', [1.1, .14, 1.1], [2.6, 8.7, -1.4]);
  m.box('wood', [1.3, 2.4, .12], [-1.6, 1.6, 3.55]); win(m, 'white', 'glass', [1.8, 2.4, 3.52], [1.6, 1.3]); win(m, 'white', 'glass', [3.4, 2.4, 3.52], [1.2, 1.3]);
  for (const x of [-2.4, 0, 2.4]) win(m, 'white', 'glass', [x, 4.2, 3.52], [1.0, 1.0]);
  m.box('red', [4.6, 1.0, .16], [0, 4.9, 3.62]); m.cyl('white', .42, .42, .06, [-3.6, 4.0, 3.7], 16, [HALF, 0, 0]); m.cyl('red', .36, .36, .08, [-3.6, 4.0, 3.74], 16, [HALF, 0, 0]);
  m.box('white', [2.0, .2, .8], [-1.6, 3.0, 4.0]); m.stairs('stone', { width: 2.2, steps: 2, rise: .18, run: .4 }, [-1.6, 0, 3.7]);
  m.cyl('red', .34, .34, 1.15, [4.9, .75, 4.2], 14); m.sphere('red', .34, [4.9, 1.32, 4.2], [1, .6, 1], 12); m.box('wood', [.3, .06, .02], [4.9, 1.0, 4.54]);
  for (const f of [1, 3]) facade(m, 'white', 'glass', f, [-1.6, 1.6], [2.4, 4.2], 4.5, [1.0, 1.1]);
  return m;
}

function elevatedStation() {
  const m = new Model('elevated_station', {
    brick: mat('#8f4a3a', .92), stone: mat('#b9b3a4', .9), conc: mat('#a9a7a1', .85), ballast: mat('#6f6c66', .98), rail: mat('#6a7077', .4, .7), sleeper: mat('#3e3328', .9), canopy: mat('#2f5d4a', .7), post: mat('#d4d6d4', .5, .5), line: mat('#e3b32a', .7),
    glass: glassMat('#26343f', .75), dark: mat('#2b2d31', .7), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), wall: mat('#dfd6c2', .85), roof: mat('#4f5359', .6, .2),
  });
  const xs = [-8.25, -4.95, -1.65, 1.65, 4.95, 8.25];
  for (const x of xs) m.box('brick', [1.2, 6.2, 6.6], [x, 3.1, 0]);
  for (let i = 0; i < 5; i++) { const cx = (xs[i] + xs[i + 1]) / 2; m.box('brick', [2.1, 1.2, 6.6], [cx, 5.6, 0]); arch(m, 'stone', [cx, 4.55, 3.4], 1.05, .12, .22); }
  m.box('stone', [19.4, .5, 7.2], [0, 6.45, 0]); m.box('stone', [19.8, .3, 7.5], [0, 6.85, 0]);
  m.box('ballast', [18.6, .3, 3.8], [0, 7.15, -1.4]); for (const z of [-2.1, -.7]) m.box('rail', [18.6, .12, .1], [0, 7.4, z]); for (let i = 0; i < 22; i++) m.box('sleeper', [.3, .1, 2.0], [-9 + i * .85, 7.32, -1.4]);
  m.box('conc', [18.6, .9, 2.6], [0, 7.55, 2.2]); m.box('line', [18.6, .02, .2], [0, 8.03, .95]);
  for (let i = 0; i < 6; i++) { const x = -7.5 + i * 3; m.cyl('post', .07, .07, 3.4, [x, 9.5, 2.9], 8); }
  m.box('canopy', [18.4, .14, 3.6], [0, 11.2, 2.2], [.06, 0, 0]); for (let i = 0; i < 6; i++) m.box('lamp', [.4, .1, .3], [-7.5 + i * 3, 10.85, 2.7]);
  m.box('brick', [4.4, 8.6, 5.6], [-11.5, 4.3, 0]); m.box('stone', [4.8, .4, 6], [-11.5, 8.7, 0]); m.prism('roof', [[-2.4, 0], [0, 1.1], [2.4, 0]], 6, [-11.5, 8.9, 0]);
  m.box('dark', [1.6, 2.6, .12], [-11.5, 1.5, 2.84]); m.box('glass', [2.8, .8, .1], [-11.5, 5.5, 2.84]); m.box('stone', [2.4, .2, 1.2], [-11.5, 3.0, 3.3]);
  return m;
}

function woodenChapel() {
  const m = new Model('wooden_chapel', {
    wall: mat('#f0ece2', .85), trim: mat('#d8d2c4', .85), roof: mat('#5b6168', .7), glass: glassMat('#3a4f6a', .6), wood: mat('#4a3322', .88), stone: mat('#8d8579', .9), gold: mat('#d3a62e', .45, .6),
  });
  m.box('stone', [5.8, .6, 9.2], [0, .3, 1.0]); m.box('wall', [5.2, 4.4, 8], [0, 2.8, 1.0]); for (let i = 0; i < 10; i++) m.box('trim', [5.24, .06, 8.04], [0, 1.0 + i * .4, 1.0]);
  gable(m, 'roof', 6.4, 2.6, .25, 8.8, [0, 5.0, 1.0]); m.prism('wall', [[-2.6, 0], [2.6, 0], [0, 2.3]], 8, [0, 5.0, 1.0]);
  m.box('wall', [2.6, 5.6, 2.6], [0, 3.4, 5.4]); m.box('trim', [2.8, .3, 2.8], [0, 6.3, 5.4]); for (const s of [-1, 1]) m.box('wood', [.9, 1.2, .1], [s * .0, 6.9, 6.72]);
  m.box('wall', [2.4, 1.6, 2.4], [0, 7.3, 5.4]); m.box('wood', [1.0, 1.0, .1], [0, 7.4, 6.62]); cone(m, 'roof', 1.9, .06, 3.6, [0, 8.1, 5.4], 4);
  m.box('gold', [.1, .9, .1], [0, 12.0, 5.4]); m.box('gold', [.5, .1, .1], [0, 11.8, 5.4]);
  m.box('wood', [1.3, 2.4, .12], [0, 1.9, 6.72]); arch(m, 'trim', [0, 3.1, 6.75], .8, .12, .2); m.stairs('stone', { width: 2.6, steps: 2, rise: .22, run: .45 }, [0, 0, 6.8]);
  for (const s of [-1, 1]) for (const z of [-1.6, 1.0, 3.4]) { m.box('glass', [.08, 1.8, .9], [s * 2.62, 3.1, z]); m.cyl('glass', .45, .45, .08, [s * 2.62, 4.0, z], 12, [0, 0, HALF]); }
  m.cyl('glass', .55, .55, .08, [0, 4.6, 5.0 + 1.0 + 1.4], 14, [HALF, 0, 0]);
  return m;
}

function templeHondo() {
  const m = new Model('temple_hondo', {
    red: mat('#a3281f', .7), wall: mat('#e9e0c9', .88), tile: mat('#3a3f45', .55, .15), edge: mat('#23262a', .6, .1), stone: mat('#9a958a', .95), stone2: mat('#7a766e', .95), dark: mat('#1b1410', .95), wood: mat('#4a3322', .88), gold: mat('#c9a227', .4, .7),
    lamp: mat('#ffd98a', .3, 0, { emissive: '#d99b3a' }),
  });
  m.box('stone', [15.2, 1.0, 11.6], [0, .5, -.4]); m.box('stone2', [15.5, .2, 11.9], [0, .1, -.4]); m.stairs('stone', { width: 4.4, steps: 4, rise: .25, run: .5 }, [0, 0, 5.4]);
  m.box('wood', [14.2, .2, 10.6], [0, 1.1, -.4]);
  m.box('wall', [10.4, 4.6, 6.6], [0, 3.5, -.5]); for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) for (const z of [-3.8, 2.8]) { m.cyl('red', .28, .3, 4.6, [x, 3.5, z], 10); m.box('stone2', [.6, .14, .6], [x, 1.25, z]); }
  m.box('dark', [10, 3.4, .1], [0, 3.2, 2.85]); for (let i = 0; i < 13; i++) m.box('wood', [.05, 3.4, .06], [-4.8 + i * .8, 3.2, 2.95]); m.box('red', [10.6, .3, .3], [0, 5.5, 2.8]); m.box('red', [10.6, .3, .3], [0, 5.5, -3.8]);
  for (let i = 0; i < 12; i++) m.box('wood', [.4, .35, .5], [-5.2 + i * .95, 5.9, 3.0]);
  frustum(m, 'tile', [8.2, 6.4, 3.6, .35, 3.2], [0, 6.1, -.4]); m.box('edge', [16.6, .2, 13.1], [0, 6.2, -.4]);
  for (const s of [-1, 1]) { m.box('dark', [.6, .9, .6], [s * 3.5, 9.5, -.4]); m.box('gold', [.12, .5, .12], [s * 3.5, 10.2, -.4]); }
  m.box('wall', [3.4, 2.0, 1.2], [0, 7.0, 3.2]); m.prism('wall', [[-1.7, 0], [1.7, 0], [1.4, .8], [0, 1.5], [-1.4, .8]], 1.2, [0, 8.0, 3.2]); gable(m, 'tile', 4.4, 1.9, .2, 1.8, [0, 8.0, 3.7]);
  for (const x of [-5.5, 5.5]) { m.cyl('stone', .26, .3, 1.1, [x, 1.65, 6.4], 8); m.box('lamp', [.5, .5, .5], [x, 2.5, 6.4]); m.box('stone', [.8, .16, .8], [x, 2.88, 6.4]); }
  for (const x of [-1.6, 1.6]) { bar(m, 'red', [x, 1.2, 3.6], [x, 3.8, 3.6], .1, .1); m.box('lamp', [.45, .6, .45], [x, 4.0, 3.6]); }
  return m;
}

function domeHabitat() {
  const m = new Model('dome_habitat', {
    shell: mat('#e8ecee', .35, .3), rib: mat('#9aa6ad', .4, .6), glass: mat('#2a4a63', .15, .4), pad: mat('#6f7479', .8), tube: mat('#d6dde0', .4, .4), panel: mat('#2b4a8a', .35, .5), dark: mat('#2c2e31', .6, .3), light: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), orange: mat('#e0702a', .6),
  });
  m.cyl('pad', 7.6, 7.8, .5, [0, .25, 0], 28);
  const R = 6.5, prof = [[0, 0], [R, 0]]; for (let i = 1; i <= 12; i++) { const a = i * HALF / 12; prof.push([i === 12 ? 0 : Math.cos(a) * R, Math.sin(a) * R]); }
  m.lathe('shell', prof, [0, .5, 0], 28);
  for (const y of [1.8, 3.6, 5.1]) { const r = Math.sqrt(R * R - y * y) + .03; m.torus('rib', r, .07, [0, .5 + y, 0], [HALF, 0, 0], Math.PI * 2, 4, 36); }
  m.cyl('glass', Math.sqrt(R * R - 1.1 * 1.1) + .05, Math.sqrt(R * R - 1.1 * 1.1) + .05, .8, [0, 1.7, 0], 28);
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; m.box('rib', [.1, .9, .12], [Math.cos(a) * 6.52, 1.7, Math.sin(a) * 6.52], [0, -a, 0]); }
  m.cyl('dark', .6, .6, .5, [0, 6.9, 0], 10); m.cyl('light', .3, .3, .2, [0, 7.25, 0], 10);
  for (const [dx, dz, yaw] of [[0, 1, 0], [1, 0, HALF]]) {
    const L = 3.4, px = dx * (R + L / 2 - .4), pz = dz * (R + L / 2 - .4);
    m.cyl('tube', 1.25, 1.25, L, [px, 1.9, pz], 14, [dz ? HALF : 0, 0, dx ? HALF : 0]); m.cyl('dark', 1.3, 1.3, .3, [dx * (R + L - .4), 1.9, dz * (R + L - .4)], 14, [dz ? HALF : 0, 0, dx ? HALF : 0]);
    m.box('light', [.4, .4, .1], [dx * (R + L - .22) + dz * .0, 1.9 + .6, dz * (R + L - .22)], [0, yaw, 0]);
  }
  for (let i = 0; i < 3; i++) { const x = -4 + i * 2.8; m.box('rib', [.1, 1.2, .1], [x, 1.1, -9.0]); m.box('panel', [2.4, .08, 1.6], [x, 1.8, -9.0], [-.6, 0, 0]); }
  cone(m, 'rib', .06, .03, 3, [5.0, 1.6, -4.4], 6); m.sphere('light', .22, [5.0, 4.7, -4.4], [1, 1, 1], 8); m.sphere('orange', .5, [-5.6, .9, 4.2], [1, .7, 1], 8);
  return m;
}

function fantasyTowerHouse() {
  const m = new Model('fantasy_tower_house', {
    plaster: mat('#eadfc7', .9), plaster2: mat('#d9c9a8', .9), beam: mat('#4a3322', .88), roof: mat('#7a3b8a', .7), roof2: mat('#4a7a6a', .7), stone: mat('#8a867c', .95), glass: glassMat('#3a5a7a', .6), lamp: mat('#ffd98a', .3, 0, { emissive: '#d99b3a' }), wood: mat('#6a4a2c', .88), moss: mat('#5d7040', .95), gold: mat('#d3a62e', .45, .6),
  });
  rock(m, 'stone', { radius: 2.8, seed: 5, squash: [1.4, .4, 1.3], rough: .3, detail: 1 }, [0, .3, 0]);
  const floors = [[6.0, 3.4, 0, 0], [5.6, 3.2, .12, .35], [5.0, 3.0, -.16, -.25], [4.2, 2.8, .1, .3]];
  let y = .5;
  floors.forEach(([w, h, yaw, off], i) => {
    const x = off * .5, c = i % 2 ? 'plaster2' : 'plaster';
    m.box(c, [w, h, w], [x, y + h / 2, 0], [0, yaw, 0]);
    for (const k of [-1, 1]) for (const l of [-1, 1]) { const p = at(yaw, [k * w / 2, 0, l * w / 2]); m.box('beam', [.22, h, .22], [x + p[0], y + h / 2, p[2]], [0, yaw, 0]); }
    m.box('beam', [w + .3, .24, w + .3], [x, y + h, 0], [0, yaw, 0]);
    win(m, 'beam', 'glass', at(yaw, [-.9, h * .55, w / 2 + .02]).map((v, j) => j === 0 ? v + x : j === 1 ? y + v : v), [.7, .9], yaw);
    if (i % 2 === 0) win(m, 'beam', 'glass', at(yaw, [1.0, h * .55, w / 2 + .02]).map((v, j) => j === 0 ? v + x : j === 1 ? y + v : v), [.6, .8], yaw);
    y += h;
  });
  m.cyl('roof', .08, 3.0, 4.8, [.5, y + 2.4, 0], 14, [0, 0, -.12]); cone(m, 'gold', .2, .02, .8, [.1, y + 4.6, 0], 6); m.cyl('roof2', 3.2, 3.2, .3, [.15, y + .1, 0], 14, [0, 0, -.06]);
  m.cyl('wood', .08, .08, 3.2, [-.4, y - 4, 2.6], 6); m.box('wood', [2.6, .12, 1.4], [-.2, 6.2, 3.2]); for (let k = 0; k < 5; k++) m.box('beam', [.08, .8, .08], [-1.3 + k * .6, 6.7, 3.9]);
  m.box('wood', [1.1, 2.0, .12], [0, 1.5, 3.04]); m.cyl('wood', .55, .55, .12, [0, 2.5, 3.04], 12, [HALF, 0, 0]); m.cyl('lamp', .16, .16, .3, [1.3, 2.7, 3.2], 8);
  m.box('stone', [.9, 4.4, .9], [-2.4, y - 2.2, -1.4], [0, .2, .06]); m.box('stone', [1.1, .16, 1.1], [-2.5, y + .1, -1.4]);
  for (const [x, z, r] of [[2.4, 2.2, .35], [-2.6, 2.4, .3]]) { m.cyl('beam', .08, .1, .5, [x, .55, z], 6); m.sphere('moss', r, [x, .95, z], [1, .7, 1], 8); }
  return m;
}

function marketHall() {
  const m = new Model('market_hall', {
    floor: mat('#a39a88', .92), post: mat('#6a4a2c', .88), beam: mat('#4a3322', .88), roof: mat('#9a4a36', .75), roof2: mat('#7e3b2b', .75), counter: mat('#8a6a44', .88), red: mat('#c0392b', .75), white: mat('#efe9dc', .8), green: mat('#3f7a52', .75), yellow: mat('#e0b02f', .75),
    lamp: mat('#ffd98a', .3, 0, { emissive: '#d99b3a' }), crate: mat('#b8934f', .85), apple: mat('#c0392b', .7), orange: mat('#e0802a', .7), leaf: mat('#5a8a3c', .8), cloth: mat('#2f5fb5', .8),
  });
  m.box('floor', [20.4, .4, 12.4], [0, .2, 0]);
  for (const x of [-8, -4, 0, 4, 8]) for (const z of [-5, 5]) { m.box('post', [.4, 5, .4], [x, 2.9, z]); m.box('floor', [.8, .2, .8], [x, .5, z]); }
  for (const z of [-5, 5]) m.box('beam', [20.6, .4, .4], [0, 5.5, z]); for (const x of [-8, -4, 0, 4, 8]) m.box('beam', [.4, .4, 10.8], [x, 5.5, 0]);
  gable(m, 'roof', 13, 3.4, .28, 21.2, [0, 5.6, 0], [0, HALF, 0]); for (const s of [-1, 1]) m.prism('roof2', [[-6.2, 0], [6.2, 0], [0, 3.1]], .3, [s * 10.2, 5.7, 0], [0, HALF, 0]);
  const awns = ['red', 'green', 'yellow', 'cloth'];
  for (let i = 0; i < 4; i++) {
    const x = -7.5 + i * 5;
    m.box('counter', [3.4, 1.0, 1.3], [x, .9, 3.4]); m.box('counter', [3.4, .1, 1.5], [x, 1.45, 3.4]); m.box(awns[i], [3.8, .08, 2.0], [x, 3.6, 3.1], [.3, 0, 0]); for (const dx of [-1.6, 1.6]) m.box('post', [.1, 2.1, .1], [x + dx, 2.5, 4.0]);
    for (let k = 0; k < 4; k++) m.sphere(k % 2 ? 'apple' : 'orange', .17, [x - 1.1 + k * .72, 1.7, 3.4], [1, 1, 1], 7); m.box('crate', [.9, .5, .7], [x + 1.6, .65, 2.4]); m.box('crate', [.9, .5, .7], [x - 1.7, .65, 2.4]); m.sphere('leaf', .3, [x + 1.6, 1.1, 2.4], [1.3, .6, 1], 7);
    m.box('counter', [3.4, 1.0, 1.3], [x + 2.5, .9, -3.4]); m.box(awns[(i + 2) % 4], [3.8, .08, 2.0], [x + 2.5, 3.6, -3.1], [-.3, 0, 0]); m.box('white', [3.2, .08, 1.3], [x + 2.5, 1.45, -3.4]);
  }
  for (const x of [-6, -2, 2, 6]) { m.cyl('beam', .02, .02, 1.0, [x, 5.0, 0], 4); m.sphere('lamp', .22, [x, 4.4, 0], [1, 1.2, 1], 8); }
  m.cyl('post', .4, .4, .9, [9.6, .8, 3], 12); m.cyl('post', .4, .4, .9, [9.6, .8, 1.8], 12);
  return m;
}

// ---------------------------------------------------------------- trees

function umeBlossom() {
  const m = new Model('ume_blossom', { bark: mat('#4a3a30', .93), white: mat('#fbf4f1', .85), pink: mat('#f1c8d2', .85), petal: mat('#f6e4e6', .95), moss: mat('#6a7a4a', .95) });
  const rnd = seeded(14), pts = [[0, 0, 0], [.35, .8, .1], [-.15, 1.6, 0], [.45, 2.3, -.1]];
  for (let i = 0; i < 3; i++) limb(m, 'bark', pts[i], pts[i + 1], .32 - i * .06, .26 - i * .06, 8);
  limb(m, 'bark', pts[3], [1.2, 3.3, .3], .14, .06, 6); limb(m, 'bark', pts[3], [-.9, 3.2, -.4], .14, .06, 6); limb(m, 'bark', pts[2], [-1.6, 2.6, .5], .1, .05, 6); limb(m, 'bark', pts[2], [1.6, 2.4, -.6], .1, .05, 6); limb(m, 'bark', pts[3], [.2, 3.7, -.9], .1, .05, 6);
  const tips = [[1.2, 3.3, .3], [-.9, 3.2, -.4], [-1.6, 2.6, .5], [1.6, 2.4, -.6], [.2, 3.7, -.9], [.45, 3.2, .8]];
  for (const [x, y, z] of tips) for (let k = 0; k < 5; k++) m.sphere(rnd() < .7 ? 'white' : 'pink', .13 + rnd() * .05, [x + (rnd() - .5) * 1.0, y + (rnd() - .4) * .6, z + (rnd() - .5) * 1.0], [1, .8, 1], 5);
  m.sphere('moss', .35, [.1, .5, .35], [1.3, .5, 1], 6);
  for (let k = 0; k < 8; k++) m.cyl('petal', .1, .1, .012, [(rnd() - .5) * 3, .01, (rnd() - .5) * 3], 6);
  return m;
}

function redPine() {
  const m = new Model('red_pine', { bark: mat('#b0623c', .92), bark2: mat('#8a4a2c', .92), needle: mat('#3a6a3a', .88), needle2: mat('#4a7a42', .88) });
  const pts = [[0, 0, 0], [.3, 2.2, 0], [-.1, 4.4, .1], [.4, 6.4, 0]];
  for (let i = 0; i < 3; i++) limb(m, i ? 'bark' : 'bark2', pts[i], pts[i + 1], .36 - i * .08, .3 - i * .08, 8);
  const branches = [[.3, 3.3, 1.9, 4.0, .5], [.2, 4.2, -2.1, 5.1, -.4], [.4, 5.4, 1.2, 6.5, -1.5], [.4, 6.2, -.5, 7.6, .8], [.3, 2.6, -1.8, 3.3, 1.0]];
  branches.forEach(([x0, y0, x1, y1, z1], i) => { limb(m, 'bark', [x0, y0, 0], [x1, y1, z1], .13, .06, 6); m.sphere(i % 2 ? 'needle' : 'needle2', 1.1 - i * .05, [x1, y1 + .35, z1], [1.5, .5, 1.4], 9); m.sphere(i % 2 ? 'needle2' : 'needle', .7, [x1 * .7 + .3, y1 + .15, z1 * .7], [1.3, .45, 1.2], 8); });
  m.sphere('needle', 1.2, [.5, 7.5, .3], [1.4, .5, 1.3], 9);
  return m;
}

function youngGinkgo() {
  const m = new Model('young_ginkgo', { bark: mat('#7a6a55', .92), a: mat('#c9d45a', .85), b: mat('#a9c04a', .85), c: mat('#e0d85a', .85), stake: mat('#8c6e48', .85), tie: mat('#d2bd84', .9), litter: mat('#d8cf52', .95) });
  const rnd = seeded(6);
  limb(m, 'bark', [0, 0, 0], [.1, 5.2, 0], .13, .06, 6);
  for (const [y, x, z] of [[2.2, .7, .3], [3.0, -.7, -.3], [3.8, .5, -.5], [4.5, -.4, .5]]) limb(m, 'bark', [.05, y, 0], [x, y + .6, z], .05, .03, 5);
  for (let i = 0; i < 22; i++) { const t = i / 22, y = 2.6 + t * 3.0, r = 1.1 * Math.sin(Math.PI * (.2 + .8 * (1 - t)) ) * (1 - t * .4), a = rnd() * 6.28; m.sphere(['a', 'b', 'c'][i % 3], .32 + rnd() * .15, [Math.cos(a) * r, y + (rnd() - .5) * .3, Math.sin(a) * r], [1.2, .55, 1.2], 7); }
  m.sphere('c', .3, [.1, 5.5, 0], [1, .6, 1], 6);
  limb(m, 'stake', [.45, 0, .1], [.43, 2.4, .08], .04, .035, 6); bar(m, 'tie', [.44, 1.6, .09], [.07, 1.6, .02], .04);
  for (let k = 0; k < 8; k++) m.cyl('litter', .12, .12, .012, [(rnd() - .5) * 2.4, .01, (rnd() - .5) * 2.4], 6);
  return m;
}

function giantCedar() {
  const m = new Model('giant_cedar', { bark: mat('#6f4a36', .95), bark2: mat('#5a3a2a', .95), a: mat('#2c5030', .9), b: mat('#37643a', .9), c: mat('#274a2e', .9), rope: mat('#c9b27a', .92), paper: mat('#f6f4ee', .9), moss: mat('#5d7040', .95) });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .2; limb(m, 'bark2', [Math.cos(a) * .7, 1.2, Math.sin(a) * .7], [Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3], .45, .15, 7); }
  m.cyl('bark', .7, 1.3, 9.6, [0, 4.8, 0], 14);
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; m.box('bark2', [.14, 8.4, .2], [Math.cos(a) * 1.0, 4.9, Math.sin(a) * 1.0], [0, -a, 0]); }
  const tiers = [[3.4, 6.2, 2.4, 'a'], [3.0, 7.7, 2.2, 'b'], [2.5, 9.1, 2.0, 'c'], [2.0, 10.4, 1.9, 'a'], [1.4, 11.6, 1.8, 'b']];
  tiers.forEach(([r, y, h, c], i) => m.cyl(c, .1, r, h, [(i % 2 ? .3 : -.3), y + h / 2, (i % 3 - 1) * .2], 12));
  m.cyl('b', .02, .5, 1.6, [0, 13.0, 0], 8);
  for (const [dx, dy, dz, r] of [[-2.4, 7.2, 1.2, .9], [2.6, 8.5, -1.0, .8]]) m.sphere('a', r, [dx, dy, dz], [1.6, .6, 1.3], 8);
  m.torus('rope', 1.32, .1, [0, 2.6, 0], [HALF, 0, 0], Math.PI * 2, 5, 22); for (let k = 0; k < 7; k++) { const a = k * Math.PI * 2 / 7 + .3; m.box('paper', [.18, .5, .02], [Math.cos(a) * 1.42, 2.25, Math.sin(a) * 1.42], [0, -a, 0]); m.box('paper', [.18, .3, .02], [Math.cos(a) * 1.42, 1.92, Math.sin(a) * 1.42], [0, -a, .3]); }
  for (let i = 0; i < 4; i++) m.sphere('moss', .5, [Math.cos(i * 1.7 + .5) * 1.5, .3, Math.sin(i * 1.7 + .5) * 1.5], [1.3, .5, 1.2], 6);
  return m;
}

function persimmonTree() {
  const m = new Model('persimmon_tree', { bark: mat('#5a4636', .93), leaf: mat('#5f8a3c', .85), leaf2: mat('#7a9a45', .85), fruit: mat('#e8742a', .6), fruit2: mat('#d8561f', .6), stem: mat('#6a7a3a', .9) });
  const rnd = seeded(9);
  limb(m, 'bark', [0, 0, 0], [.1, 1.6, 0], .3, .2, 8);
  const tips = [[1.5, 2.9, .5], [-1.4, 3.0, -.4], [.3, 3.4, 1.4], [.2, 3.2, -1.5], [1.2, 3.3, -1.1], [-1.1, 3.1, 1.2]];
  for (const t of tips) limb(m, 'bark', [.1, 1.6, 0], t, .13, .06, 6);
  tips.forEach((t, i) => m.sphere(i % 2 ? 'leaf' : 'leaf2', .95, [t[0], t[1] + .5, t[2]], [1.2, .75, 1.2], 8));
  m.sphere('leaf2', 1.0, [0, 3.9, 0], [1.3, .7, 1.3], 8);
  for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, r = .6 + rnd() * 1.7; m.sphere(i % 2 ? 'fruit' : 'fruit2', .16, [Math.cos(a) * r, 2.35 + rnd() * .75, Math.sin(a) * r], [1, .9, 1], 6); }
  for (let i = 0; i < 6; i++) m.sphere('fruit', .12, [(rnd() - .5) * 3, .1, (rnd() - .5) * 3], [1, .9, 1], 5);
  return m;
}

function bananaPlant() {
  const m = new Model('banana_plant', { stem: mat('#8aa050', .9), stem2: mat('#7a9040', .9), leaf: mat('#4f9a3a', .8), leaf2: mat('#62ad45', .8), fruit: mat('#e8c93a', .6), green: mat('#9ac040', .6), bud: mat('#6a2a4a', .7), soil: mat('#6d5a43', .95) });
  m.cyl('soil', 1.8, 1.9, .12, [0, .06, 0], 16);
  const stems = [[0, 0, 3.8, 0], [1.0, .5, 3.0, 2.0], [-.9, -.4, 2.4, 4.0]];
  stems.forEach(([x, z, h, a], i) => {
    limb(m, i % 2 ? 'stem2' : 'stem', [x, .1, z], [x, h, z], .26, .17, 8);
    for (let k = 0; k < 5; k++) { const az = a + k * 1.26, tip = blade(m, k % 2 ? 'leaf' : 'leaf2', [x, h, z], az, .8, 1.5, .55, 6); blade(m, k % 2 ? 'leaf2' : 'leaf', tip, az, -.5, 1.5, .5, 6); }
  });
  limb(m, 'stem', [0, 3.8, 0], [.5, 3.2, .3], .05, .04, 5); for (let h = 0; h < 3; h++) for (let f = 0; f < 5; f++) { const a = f * 1.2; m.cyl(h === 0 ? 'green' : 'fruit', .07, .09, .5, [.5 + Math.cos(a) * .2, 3.1 - h * .3, .3 + Math.sin(a) * .2], 6, [Math.sin(a) * .5, 0, -Math.cos(a) * .5]); }
  m.sphere('bud', .22, [.5, 2.2, .3], [.8, 1.5, .8], 7);
  return m;
}

function sagoCycad() {
  const m = new Model('sago_cycad', { trunk: mat('#5a4a38', .95), scale: mat('#6e5a44', .95), frond: mat('#2f6a38', .75), frond2: mat('#3f8244', .75), cone: mat('#e08a2a', .75), soil: mat('#6d5a43', .95) });
  for (let i = 0; i < 4; i++) m.sphere(i % 2 ? 'trunk' : 'scale', .6 - i * .04, [0, .5 + i * .45, 0], [1, .75, 1], 9);
  const top = [0, 2.2, 0], rnd = seeded(21);
  for (let i = 0; i < 16; i++) { const a = i * Math.PI * 2 / 16 + rnd() * .2, e = .3 + (i % 4) * .22 + rnd() * .1; blade(m, i % 2 ? 'frond' : 'frond2', top, a, e, 2.0 - (i % 4) * .12, .2, 12, .04); }
  m.sphere('cone', .3, [0, 2.4, 0], [1, 1.4, 1], 8);
  return m;
}

function saguaroGrove() {
  const m = new Model('saguaro_grove', { cactus: mat('#4e7a45', .85), rib: mat('#3f6a3a', .9), flower: mat('#f6f0e8', .8), soil: mat('#b79a6a', .98), spine: mat('#d9cfa8', .9) });
  m.cyl('soil', 3.0, 3.2, .1, [0, .05, 0], 18);
  const plants = [[0, 0, 6.8, [[1.3, 3.2, 1], [-1.2, 4.4, -1]]], [2.0, 1.2, 4.6, [[1.0, 2.4, 1]]], [-1.8, 1.0, 3.6, []]];
  for (const [x, z, h, arms] of plants) {
    m.cyl('cactus', .44, .5, h, [x, .1 + h / 2, z], 12); m.sphere('cactus', .44, [x, .1 + h, z], [1, 1, 1], 10);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; m.box('rib', [.07, h - .3, .08], [x + Math.cos(a) * .46, .1 + h / 2, z + Math.sin(a) * .46], [0, -a, 0]); }
    for (const [dx, y0, side] of arms) { const ax = x + dx * side * .8; limb(m, 'cactus', [x + side * .3, y0, z], [x + dx, y0 + .2, z], .3, .26, 8); m.cyl('cactus', .26, .3, 1.6, [x + dx, y0 + .1 + .9, z], 10); m.sphere('cactus', .26, [x + dx, y0 + 1.9, z], [1, 1, 1], 8); m.sphere('flower', .12, [ax + .1, y0 + 2.1, z], [1, .7, 1], 6); }
    m.sphere('flower', .14, [x + .1, h + .5, z], [1, .7, 1], 6);
  }
  return m;
}

function frozenDeadTree() {
  const m = new Model('frozen_dead_tree', { bark: mat('#5a5048', .93), ice: mat('#cfe3ee', .35, .1), snow: mat('#f4f7fa', .95), icicle: mat('#bfe0ef', .2, .1) });
  limb(m, 'bark', [0, 0, 0], [.1, 2.4, 0], .34, .22, 8); limb(m, 'ice', [.1, 2.4, 0], [.0, 4.6, .1], .22, .1, 7);
  const br = [[.1, 2.0, 1.6, 3.3, .3, .12], [.1, 2.5, -1.5, 3.6, -.3, .12], [.05, 3.4, 1.3, 4.8, -.6, .1], [.05, 3.8, -1.2, 5.3, .7, .1], [0, 4.6, .6, 6.0, .3, .08], [0, 4.4, -.5, 5.9, -.6, .07]];
  br.forEach(([x0, y0, x1, y1, z1, r], i) => { limb(m, 'ice', [x0, y0, 0], [x1, y1, z1], r, r * .4, 6); limb(m, 'ice', [x1 * .6, y0 + (y1 - y0) * .6, z1 * .6], [x1 * 1.35, y1 - .5 + (i % 2) * .3, z1 * 1.5], r * .4, .03, 5); m.box('snow', [Math.abs(x1) * .5 + .3, .09, .22], [x1 * .5, y0 + (y1 - y0) * .5 + .12, z1 * .5], [0, 0, 0]); });
  for (let i = 0; i < 12; i++) { const a = i * 2.2, r = .5 + (i % 4) * .4, y = 3.2 + (i % 5) * .4; m.cyl('icicle', .06, .01, .5 + (i % 3) * .2, [Math.cos(a) * r, y, Math.sin(a) * r], 5); }
  for (const [x, z, s] of [[.8, .6, .8], [-.7, .9, .7], [.2, -1.0, .75]]) m.sphere('snow', s, [x, .1, z], [1.5, .35, 1.3], 8);
  m.cyl('ice', .38, .5, .5, [.1, 1.1, 0], 10);
  return m;
}

function weepingCherry() {
  const m = new Model('weeping_cherry', { bark: mat('#4a3a30', .93), a: mat('#f2b9ca', .85), b: mat('#f8d3de', .85), c: mat('#eca0b8', .85), leaf: mat('#8fbf6a', .85), petal: mat('#f3c3d2', .95) });
  const rnd = seeded(12);
  limb(m, 'bark', [0, 0, 0], [.2, 2.4, 0], .42, .26, 9); limb(m, 'bark', [.2, 2.4, 0], [.8, 4.3, .3], .24, .12, 7); limb(m, 'bark', [.2, 2.4, 0], [-.7, 4.1, -.2], .22, .1, 7);
  for (let k = 0; k < 10; k++) {
    const a = k * Math.PI * 2 / 10 + rnd() * .3, c = [Math.cos(a), Math.sin(a)], mid = [c[0] * 1.9, 4.5 + rnd() * .3, c[1] * 1.9], end = [c[0] * 2.7, 1.5 + rnd() * .9, c[1] * 2.7];
    limb(m, 'bark', [c[0] * .5, 4.3, c[1] * .5], mid, .08, .045, 5); limb(m, 'bark', mid, end, .045, .02, 5);
    for (let j = 0; j < 3; j++) { const t = (j + .6) / 3.2; m.sphere(['a', 'b', 'c'][(k + j) % 3], .3 - j * .02, [mid[0] + (end[0] - mid[0]) * t, mid[1] + (end[1] - mid[1]) * t, mid[2] + (end[2] - mid[2]) * t], [1, 1.5, 1], 7); }
  }
  m.sphere('b', .9, [0, 4.9, 0], [1.5, .6, 1.5], 8); m.sphere('a', .6, [.7, 5.1, .3], [1.2, .6, 1.2], 7);
  for (let k = 0; k < 9; k++) m.cyl('petal', .12, .12, .012, [(rnd() - .5) * 5, .01, (rnd() - .5) * 5], 6);
  return m;
}

// ---------------------------------------------------------------- plants

function rapeseedField() {
  const m = new Model('rapeseed_field', { stem: mat('#6a9a3c', .85), leaf: mat('#5a8a38', .85), yellow: mat('#f2d21e', .8), yellow2: mat('#e8c010', .8), soil: mat('#6d5a43', .95) });
  m.cyl('soil', 1.1, 1.15, .1, [0, .05, 0], 14);
  const rnd = seeded(4);
  for (let i = 0; i < 8; i++) {
    const a = rnd() * 6.28, r = rnd() * .75, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .9 + rnd() * .35, top = [x + (rnd() - .5) * .2, h, z + (rnd() - .5) * .2];
    limb(m, 'stem', [x, .1, z], top, .025, .018, 5);
    for (let k = 0; k < 2; k++) stalk(m, 'leaf', [x, .25 + k * .25, z], rnd() * 6.28, 1.0, .35, .08, .015);
    for (let f = 0; f < 4; f++) m.sphere(f % 2 ? 'yellow' : 'yellow2', .11, [top[0] + (rnd() - .5) * .3, top[1] - f * .1 + (rnd() - .5) * .1, top[2] + (rnd() - .5) * .3], [1, .8, 1], 5);
  }
  return m;
}

function redSpiderLily() {
  const m = new Model('red_spider_lily', { stem: mat('#7a9a4a', .85), red: mat('#c8202a', .75), filament: mat('#d8505a', .8), soil: mat('#5e5038', .95), grass: mat('#6a8a42', .9) });
  m.cyl('soil', 1.0, 1.05, .08, [0, .04, 0], 14);
  const rnd = seeded(11);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * 6.28, r = rnd() * .8, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .5 + rnd() * .3, top = [x, h, z];
    limb(m, 'stem', [x, .08, z], top, .02, .016, 5);
    for (let k = 0; k < 6; k++) { const az = k * Math.PI / 3 + rnd() * .3; const t1 = stalk(m, 'red', top, az, 1.1, .2, .035, .012); stalk(m, 'red', t1, az, .3, .16, .028, .01); stalk(m, 'filament', top, az + .4, .8, .24, .014, .01); }
  }
  for (let k = 0; k < 8; k++) stalk(m, 'grass', [(rnd() - .5) * 1.6, .08, (rnd() - .5) * 1.6], rnd() * 6.28, .3, .4, .04, .012);
  return m;
}

function tulipField() {
  const m = new Model('tulip_field', { stem: mat('#5f8a3c', .85), leaf: mat('#4f8a3c', .85), red: mat('#d02a2a', .7), yellow: mat('#f0c81e', .7), pink: mat('#ec7aa8', .7), white: mat('#f4f0e6', .7), soil: mat('#6d5a43', .95) });
  m.box('soil', [2.4, .12, 2.4], [0, .06, 0]); const tones = ['red', 'yellow', 'pink', 'white'];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
    const x = -.95 + i * .48, z = -.8 + r * .8, h = .5 + ((i + r) % 3) * .06, c = tones[(i + r * 2) % 4];
    m.box('stem', [.03, h, .03], [x, .12 + h / 2, z]); m.sphere(c, .1, [x, .12 + h + .07, z], [1, 1.4, 1], 6); m.cyl(c, .07, .045, .08, [x, .12 + h + .02, z], 6);
    stalk(m, 'leaf', [x, .12, z], 1.3 * i, .35, .45, .09, .012); stalk(m, 'leaf', [x, .12, z], 1.3 * i + 3.1, .3, .4, .08, .012);
  }
  return m;
}

function lavenderPatch() {
  const m = new Model('lavender_patch', { stem: mat('#7a9a6a', .85), leaf: mat('#6f8f60', .85), purple: mat('#7a5bbf', .8), purple2: mat('#9276d4', .8), soil: mat('#8a7a5a', .95) });
  m.box('soil', [2.2, .1, 2.2], [0, .05, 0]); const rnd = seeded(8);
  for (const [cx, cz] of [[-.55, -.5], [.55, -.2], [-.1, .6]]) {
    m.sphere('leaf', .5, [cx, .3, cz], [1.2, .6, 1.2], 7);
    for (let k = 0; k < 10; k++) { const a = rnd() * 6.28, r = rnd() * .35, h = .55 + rnd() * .25, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; m.box('stem', [.02, h, .02], [x, .1 + h / 2, z]); m.sphere(k % 2 ? 'purple' : 'purple2', .05, [x, .1 + h + .06, z], [1, 3.2, 1], 5); }
  }
  return m;
}

function cornStalks() {
  const m = new Model('corn_stalks', { stem: mat('#6f9a3c', .85), leaf: mat('#5a8f35', .85), leaf2: mat('#6aa040', .85), husk: mat('#9ac046', .8), silk: mat('#d8a05a', .85), tassel: mat('#d6c27a', .85), soil: mat('#6d5a43', .95) });
  m.cyl('soil', 1.1, 1.15, .12, [0, .06, 0], 14); const rnd = seeded(3);
  [[-.5, -.4], [.5, -.5], [0, .1], [-.6, .6], [.6, .5], [.1, -.9]].forEach(([x, z], i) => {
    const h = 2.1 + rnd() * .5; limb(m, 'stem', [x, .1, z], [x, h, z], .06, .035, 5);
    for (let k = 0; k < 4; k++) { const az = k * 1.6 + i; const t = blade(m, k % 2 ? 'leaf' : 'leaf2', [x, .5 + k * .35, z], az, .5, .7, .13, 5, .02); blade(m, k % 2 ? 'leaf2' : 'leaf', t, az, -.5, .7, .1, 5, .02); }
    m.cyl('husk', .06, .09, .4, [x + .12, h * .62, z], 7, [0, 0, -.25]); m.box('silk', [.04, .12, .04], [x + .16, h * .62 + .25, z]);
    m.box('tassel', [.04, .3, .04], [x, h + .12, z]);
  });
  return m;
}

function daikonField() {
  const m = new Model('daikon_field', { soil: mat('#6d5a43', .95), root: mat('#f2f0e8', .6), leaf: mat('#4f8a3c', .85), leaf2: mat('#62a040', .85), top: mat('#8ac060', .8) });
  for (const z of [-.7, .7]) m.box('soil', [2.4, .25, .8], [0, .12, z]);
  const rnd = seeded(5);
  for (const z of [-.7, .7]) for (let i = 0; i < 5; i++) {
    const x = -.95 + i * .48 + (rnd() - .5) * .08;
    m.cyl('root', .12, .02, .6, [x, .42, z], 8); m.sphere('top', .1, [x, .28, z], [1.1, .6, 1.1], 6);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + i, t = blade(m, k % 2 ? 'leaf' : 'leaf2', [x, .3, z], a, .75, .45, .13, 4, .02); blade(m, k % 2 ? 'leaf2' : 'leaf', t, a, -.2, .35, .1, 4, .02); }
  }
  return m;
}

function mossCarpet() {
  const m = new Model('moss_carpet', { moss: mat('#5d8a3a', .98), moss2: mat('#7aa048', .98), moss3: mat('#4a7a36', .98), stone: mat('#8a867c', .95), mush: mat('#e8e0d0', .85), cap: mat('#c8a070', .85) });
  const rnd = seeded(7);
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 1.3; m.sphere(['moss', 'moss2', 'moss3'][i % 3], .38 + rnd() * .25, [Math.cos(a) * r, .1, Math.sin(a) * r], [1.4, .35, 1.3], 6); }
  for (const [x, z, r, s] of [[.5, -.4, .3, 11], [-.7, .5, .22, 12]]) rock(m, 'stone', { radius: r, seed: s, squash: [1.3, .7, 1.1], rough: .3, detail: 1 }, [x, r * .25, z]);
  for (const [x, z] of [[-.2, .1], [.9, .7], [-1.0, -.7]]) { m.cyl('mush', .02, .03, .15, [x, .2, z], 5); m.sphere('cap', .07, [x, .3, z], [1, .6, 1], 5); }
  return m;
}

function ivyWall() {
  const m = new Model('ivy_wall', { stone: mat('#8a867c', .95), stone2: mat('#756f66', .95), ivy: mat('#3f7a3a', .85), ivy2: mat('#5a9040', .85), ivy3: mat('#2f6a34', .85), stem: mat('#5a4a36', .9) });
  m.box('stone', [2.6, 2.2, .5], [0, 1.1, 0]); for (let i = 0; i < 4; i++) m.box('stone2', [2.62, .05, .52], [0, .5 + i * .5, 0]); m.box('stone2', [2.8, .2, .7], [0, 2.3, 0]);
  const rnd = seeded(6);
  for (let i = 0; i < 20; i++) { const x = (rnd() - .5) * 2.4, y = .3 + rnd() * 1.9; m.sphere(['ivy', 'ivy2', 'ivy3'][i % 3], .2 + rnd() * .16, [x, y, .3], [1.3, 1, .45], 6); }
  for (let i = 0; i < 9; i++) { const x = -1.1 + i * .27, h = .5 + rnd() * .8; m.box('stem', [.02, h, .02], [x, 2.2 - h / 2, .34]); m.sphere(i % 2 ? 'ivy' : 'ivy2', .1, [x, 2.2 - h, .36], [1, 1.3, .5], 5); }
  for (let i = 0; i < 6; i++) m.sphere('ivy3', .22, [-1.2 + i * .5, 2.4, .1], [1.3, .7, 1.2], 6);
  return m;
}

function giantFernClump() {
  const m = new Model('giant_fern_clump', { frond: mat('#2f7d3a', .8), frond2: mat('#3f9247', .8), rib: mat('#5a7a3a', .85), crown: mat('#5a4330', .95) });
  const rnd = seeded(18);
  [[-.8, -.5], [.9, -.3], [0, .8], [-.2, -1.0]].forEach(([x, z], c) => {
    m.sphere('crown', .22, [x, .2, z], [1, .8, 1], 6);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI * 2 / 6 + rnd() * .4 + c, base = [x, .25, z], tip = blade(m, i % 2 ? 'frond' : 'frond2', base, a, .65 + rnd() * .2, 1.1, .3, 7); blade(m, i % 2 ? 'frond2' : 'frond', tip, a, -.35 - rnd() * .2, 1.0, .26, 7); }
  });
  return m;
}

// ---------------------------------------------------------------- cliffs (flat bottom, 6-15 m long, 4-12 m high) and rocks

function caveMouthCliff() {
  const m = new Model('cave_mouth_cliff', { s1: mat('#7e776b', .95), s2: mat('#928a7a', .95), s3: mat('#6c655a', .95), dark: mat('#0f0d0b', .98), moss: mat('#5d7040', .95), grass: mat('#6f9a4a', .95), soil: mat('#6d5a43', .95), bone: mat('#cfc6b0', .9) });
  const rnd = seeded(31), tones = ['s1', 's2', 's3'];
  m.box('s3', [12.4, .5, 5.4], [0, .25, 0]);
  const mass = (x0, x1) => { let y = .5; for (let l = 0; l < 5; l++) { const h = 1.35 + rnd() * .3; for (let x = x0; x < x1 - .1;) { const w = Math.min(x1 - x, 1.4 + rnd() * 1.2), depth = 3.6 + rnd() * 1.1; m.box(tones[(l + Math.floor(x * 2)) % 3 & 3 % 3], [w + .02, h, depth], [x + w / 2, y + h / 2, -2.4 + depth / 2 + .1]); if (rnd() < .4) m.sphere('moss', .35, [x + w / 2, y + h, -2.3 + depth - .2], [1.5, .3, .8], 6); x += w; } y += h - .05; } };
  mass(-6.1, -1.8); mass(1.8, 6.1);
  m.box('s2', [4.0, 1.5, 4.8], [0, 5.0, -.2]); m.box('s1', [3.7, 1.6, 4.5], [0, 6.5, -.3]); m.box('s3', [3.4, 1.1, 4.2], [0, 7.6, -.4]);
  m.box('dark', [3.7, 3.9, 4.2], [0, 2.45, -.5]); m.box('soil', [3.7, .12, 2.6], [0, .56, 3.6]);
  for (let i = 0; i < 5; i++) m.cyl('bone', .07 + (i % 2) * .05, .008, .5 + (i % 3) * .25, [-1.4 + i * .7, 4.2, 2.0 - (i % 2) * .4], 5);
  [[-3.2, 4.5, 3.0, 1.5, 61], [3.4, 3.0, 3.1, 1.3, 62], [-5.2, 7.2, 1.8, 1.2, 63], [5.0, 7.6, 1.2, 1.3, 64], [0, 8.4, 0, 1.4, 65]].forEach(([x, y, z, r, s], i) => rock(m, tones[i % 3], { radius: r, seed: s, squash: [1.4, .9, 1.1], rough: .3, detail: 1, floor: -.5 }, [x, y, z]));
  for (const [x, z, r] of [[-1.9, 3.1, .5], [1.9, 3.3, .6], [-4.6, 3.1, .5]]) rock(m, 's3', { radius: r, seed: 70 + Math.round(x), squash: [1.3, .7, 1.1], rough: .3, detail: 1 }, [x, .5 + r * .3, z]);
  for (let i = 0; i < 6; i++) m.sphere('grass', 1.0, [-5.3 + i * 2.1, 8.3, -.4 + (i % 2) * .6], [1.4, .45, 1.5], 7);
  return m;
}

function chalkSeaCliff() {
  const m = new Model('chalk_sea_cliff', { c1: mat('#efebdf', .95), c2: mat('#e2dccb', .95), c3: mat('#d6cfbb', .95), flint: mat('#4a4d52', .9), grass: mat('#6f9a4a', .95), soil: mat('#8a7a5a', .95), gull: mat('#f6f6f2', .85), beak: mat('#e8a22e', .8), moss: mat('#6a7a4a', .95) });
  const rnd = seeded(17), tones = ['c1', 'c2', 'c3'];
  m.box('c3', [13.2, .5, 4.6], [0, .25, 0]);
  const bands = [3.1, 5.8, 8.0];
  for (let x = -6.6; x < 6.5;) {
    const w = Math.min(6.6 - x, 1.4 + rnd() * 1.6), depth = 3.2 + rnd() * 1.0, top = 9.4 + rnd() * .5, front = -2.1 + depth, cx = x + w / 2;
    m.box(tones[Math.floor(rnd() * 3)], [w + .02, top - .5, depth], [cx, .5 + (top - .5) / 2, -2.1 + depth / 2]);
    for (const y of bands) if (rnd() < .75) m.box('flint', [w * .9, .1 + rnd() * .08, .06], [cx, y + (rnd() - .5) * .4, front + .02]);
    if (rnd() < .5) m.box('c2', [.08, 2.5 + rnd() * 2, .05], [cx + (rnd() - .5) * w * .6, 2.5 + rnd() * 5, front + .02]);
    if (rnd() < .35) { m.box('c1', [w * .8, .22, .8], [cx, 1.6 + rnd() * 4.5, front + .3]); }
    m.sphere('grass', .9 + rnd() * .3, [cx, top + .1, -.3 + (rnd() - .5) * .6], [w * .5 + .3, .35, 1.6], 7);
    x += w;
  }
  for (const [x, y, z] of [[-4.6, 4.3, 2.1], [2.3, 6.9, 2.0], [5.4, 3.1, 2.0]]) { m.sphere('gull', .14, [x, y, z], [1.3, 1, 1], 6); m.cyl('beak', .02, .035, .08, [x + .17, y, z], 5, [0, 0, -HALF]); }
  for (const [x, z, r, s] of [[-5.0, 2.5, .5, 81], [-1, 2.9, .4, 82], [3.8, 2.7, .55, 83]]) rock(m, 'c2', { radius: r, seed: s, squash: [1.3, .7, 1.1], rough: .3, detail: 1 }, [x, .5 + r * .25, z]);
  return m;
}

function basaltColumnCliff() {
  const m = new Model('basalt_column_cliff', { a: mat('#4a4d52', .85), b: mat('#3d4045', .85), c: mat('#585b60', .85), moss: mat('#5d7040', .95), grass: mat('#6f9a4a', .95), base: mat('#5a5a58', .95) });
  m.box('base', [12.2, .4, 5.2], [0, .2, 0]);
  const rnd = seeded(5), r = .9, dx = r * Math.sqrt(3), tones = ['a', 'b', 'c'];
  for (let row = 0; row < 3; row++) {
    const count = row === 1 ? 6 : 7, z = -1.6 + row * 1.5 * r * 1.0 * 1.0;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * dx, base = [10.2, 8.6, 6.0][row] + (rnd() - .5) * 1.8, h = Math.max(3.8, base - Math.abs(x) * .18);
      m.cyl(tones[Math.floor(rnd() * 3)], r * .98, r * .98, h, [x, .4 + h / 2, z], 6);
      if (rnd() < .4) m.sphere('moss', .35, [x, .4 + h + .02, z], [1.2, .25, 1.2], 6);
    }
  }
  for (let i = 0; i < 5; i++) m.sphere('grass', .8, [-4.6 + i * 2.3, 10.4, -1.6], [1.4, .4, 1.4], 7);
  for (const [x, z] of [[-4.4, 2.4], [1.2, 2.5], [4.8, 2.2]]) m.cyl('a', r * .85, r * .85, 1.8, [x, 1.0, z], 6, [0, .3, HALF - .2]);
  return m;
}

function volcanoSlope() {
  const m = new Model('volcano_slope', { ash: mat('#4a4642', .98), scoria: mat('#2d2b2a', .98), rock: mat('#3a3633', .95), lava: mat('#ff6a1f', .5, 0, { emissive: '#c0380a' }), lava2: mat('#ffa030', .5, 0, { emissive: '#d86a10' }), smoke: mat('#8a8782', .98), base: mat('#3d3a37', .98) });
  m.box('base', [13.6, .4, 7.4], [0, .2, 0]);
  frustum(m, 'ash', [6.8, 3.5, 5.3, 2.7, 3.5], [0, .4, 0]); frustum(m, 'scoria', [5.3, 2.7, 3.7, 1.8, 3.0], [0, 3.9, 0]); frustum(m, 'ash', [3.7, 1.8, 2.2, .9, 2.8], [0, 6.9, 0]);
  m.box('lava', [3.6, .12, 1.3], [0, 9.72, 0]);
  const rim = [[-2.4, 9.8, 0, 1.0, 1], [2.4, 9.8, .1, .95, 2], [-1.0, 9.9, -.9, .9, 3], [1.1, 9.9, -.9, .85, 4], [-1.2, 9.8, 1.0, .8, 5], [1.3, 9.8, 1.0, .75, 6]];
  rim.forEach(([x, y, z, r, s], i) => rock(m, i % 2 ? 'scoria' : 'rock', { radius: r, seed: s, squash: [1.3, .8, 1.1], rough: .35, detail: 1, floor: -.4 }, [x, y, z]));
  const streams = [[[.3, 9.6, 1.0], [.7, 6.9, 1.95], [.2, 3.9, 2.95], [.9, .5, 3.7]], [[-1.4, 9.6, 1.0], [-1.9, 6.9, 1.9], [-2.5, 3.9, 2.8], [-3.2, .5, 3.5]], [[1.8, 9.6, .9], [2.5, 6.9, 1.7], [3.3, 3.9, 2.6], [4.0, .5, 3.4]]];
  streams.forEach((pts, k) => { for (let i = 0; i < 3; i++) bar(m, k === 0 ? 'lava' : 'lava2', [pts[i][0], pts[i][1] + .06, pts[i][2] + .06], [pts[i + 1][0], pts[i + 1][1] + .06, pts[i + 1][2] + .06], .4 - i * .06, .1); });
  [[-5.0, 1.0, 3.4, .7, 21], [5.0, .9, 3.0, .8, 22], [-2.0, .8, 4.0, .55, 23], [3.0, .8, 3.9, .6, 24], [-5.8, 1.0, 1.8, .6, 25]].forEach(([x, y, z, r, s]) => rock(m, 'scoria', { radius: r, seed: s, squash: [1.3, .8, 1.1], rough: .3, detail: 1 }, [x, y - .3, z]));
  m.sphere('smoke', .6, [-.4, 10.4, 0], [1.5, 1, 1.3], 8); m.sphere('smoke', .45, [.8, 11.0, .2], [1.3, 1, 1.2], 8);
  return m;
}

function jointedSlabRock() {
  const m = new Model('jointed_slab_rock', { a: mat('#7c7468', .95), b: mat('#8d8576', .95), c: mat('#6a6358', .95), moss: mat('#5d7040', .95) });
  const rnd = seeded(7); let y = 0;
  for (let i = 0; i < 13; i++) {
    const h = .26 + rnd() * .16, w = 2.6 - i * .1 + rnd() * .5, d = 1.6 - i * .05 + rnd() * .3;
    m.box(['a', 'b', 'c'][i % 3], [w, h, d], [(rnd() - .5) * .3, y + h / 2, (rnd() - .5) * .2], [(rnd() - .5) * .04, (rnd() - .5) * .22, (rnd() - .5) * .05]); y += h * .96;
  }
  for (const [x, z, w] of [[1.7, .4, 1.0], [-1.6, -.3, .9]]) { let yy = 0; for (let k = 0; k < 4; k++) { const h = .3 + rnd() * .1; m.box(['b', 'a', 'c', 'b'][k], [w - k * .1, h, .8], [x, yy + h / 2, z], [0, rnd() * .3, 0]); yy += h * .97; } }
  m.sphere('moss', .5, [.2, y + .02, 0], [1.5, .22, 1.1], 7); m.sphere('moss', .3, [-1.1, .5, .8], [1.4, .4, .8], 6);
  return m;
}

function stalactiteColumn() {
  const m = new Model('stalactite_column', { lime: mat('#dcd0b4', .5, .1), lime2: mat('#c9bc9c', .5, .1), rock: mat('#6a645a', .95), wet: mat('#9ab0b4', .2, .3), base: mat('#5a554c', .95) });
  m.cyl('base', 1.9, 2.0, .4, [0, .2, 0], 12); rock(m, 'rock', { radius: 1.8, seed: 3, squash: [1.4, .35, 1.3], rough: .25, detail: 1, floor: -.2 }, [0, .6, 0]);
  rock(m, 'rock', { radius: 1.9, seed: 5, squash: [1.4, .4, 1.3], rough: .25, detail: 1, floor: -.2 }, [0, 5.4, 0]);
  m.cyl('lime', .42, .6, 3.8, [0, 2.7, 0], 12); m.cyl('lime2', .5, .42, 1.0, [0, 4.9, 0], 12);
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + .4, r = 1.0 + (i % 2) * .3, h = .8 + (i % 3) * .5; m.cyl('lime', .22, .02, h, [Math.cos(a) * r, 4.9 - h / 2, Math.sin(a) * r], 8); }
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + 1, r = 1.0 + (i % 2) * .35, h = .6 + (i % 3) * .4; m.cyl('lime2', .02, .24, h, [Math.cos(a) * r, .8 + h / 2, Math.sin(a) * r], 8); }
  m.cyl('wet', 1.1, 1.1, .03, [.4, .56, 1.4], 14);
  return m;
}

function stoneCairn() {
  const m = new Model('stone_cairn', { a: mat('#8a867c', .95), b: mat('#7a766c', .95), c: mat('#9a958a', .95), moss: mat('#5d7040', .95), rope: mat('#c9b27a', .92), flag: mat('#b8323a', .8) });
  const rnd = seeded(4), tones = ['a', 'b', 'c'];
  [[1.5, 7, .52, .3], [1.1, 6, .46, .8], [.75, 5, .4, 1.25], [.42, 3, .36, 1.62]].forEach(([R, n, r, y], layer) => { for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n + layer * .5 + rnd() * .2; rock(m, tones[(i + layer) % 3], { radius: r * (.85 + rnd() * .3), seed: layer * 10 + i, squash: [1.2, .8, 1.1], rough: .3, detail: 1 }, [Math.cos(a) * R, y, Math.sin(a) * R]); } });
  rock(m, 'a', { radius: .65, seed: 40, squash: [1.1, 1.0, 1.1], rough: .3, detail: 1 }, [0, .6, 0]); rock(m, 'c', { radius: .5, seed: 41, squash: [1.0, 1.2, 1.0], rough: .3, detail: 1 }, [0, 1.75, 0]); rock(m, 'b', { radius: .32, seed: 42, squash: [1.2, 1.1, 1.0], rough: .3, detail: 1 }, [0, 2.3, 0]);
  m.sphere('moss', .4, [-1.2, .5, .8], [1.4, .4, 1], 6); m.cyl('rope', .02, .02, .8, [.1, 2.8, 0], 5); m.box('flag', [.5, .3, .02], [.35, 3.0, 0]);
  return m;
}

function gardenStoneTrio() {
  const m = new Model('garden_stone_trio', { gravel: mat('#d8d2c2', .98), ring: mat('#bdb6a4', .98), a: mat('#6f6a62', .95), b: mat('#7d776d', .95), c: mat('#5d5850', .95), moss: mat('#5d8a3a', .98) });
  m.cyl('gravel', 1.75, 1.8, .14, [0, .07, 0], 24); for (let i = 0; i < 4; i++) m.torus('ring', 1.0 + i * .18 + 0, .018, [0, .16, 0], [HALF, 0, 0], Math.PI * 2, 4, 28);
  rock(m, 'a', { radius: .95, seed: 3, squash: [.8, 1.7, .8], rough: .22, detail: 1, floor: -.5 }, [-.2, 1.3, -.1]); rock(m, 'b', { radius: .7, seed: 6, squash: [1.0, 1.1, .9], rough: .25, detail: 1, floor: -.5 }, [.95, .65, .45]); rock(m, 'c', { radius: .5, seed: 9, squash: [1.3, .7, 1.0], rough: .25, detail: 1, floor: -.5 }, [-.95, .35, .75]);
  m.sphere('moss', .35, [-.2, .55, .55], [1.3, .35, .8], 6); m.sphere('moss', .25, [.9, .3, .9], [1.3, .35, .9], 6); m.sphere('moss', .2, [-1.0, .15, .95], [1.2, .4, .9], 6);
  return m;
}

function glacialErratic() {
  const m = new Model('glacial_erratic', { ice: mat('#cfe6f2', .25, .1), ice2: mat('#e4f2f8', .3, .1), granite: mat('#6f6a68', .93), granite2: mat('#847e7a', .93), water: mat('#7fb8d4', .1, .2), snow: mat('#f4f7fa', .95), pebble: mat('#5a5a58', .95) });
  m.cyl('ice', 2.1, 2.2, .5, [0, .25, 0], 14); frustum(m, 'ice2', [1.9, 1.6, 1.5, 1.2, 1.0], [-.1, .5, 0], .2); frustum(m, 'ice', [1.5, 1.2, 1.0, .9, .6], [.1, 1.5, 0], -.2);
  rock(m, 'granite', { radius: 1.45, seed: 2, squash: [1.25, .95, 1.0], rough: .3, detail: 2, floor: -.4 }, [0, 3.0, 0]); rock(m, 'granite2', { radius: .6, seed: 8, squash: [1.2, .8, 1.1], rough: .3, detail: 1 }, [1.7, .9, 1.5]); rock(m, 'granite', { radius: .5, seed: 9, squash: [1.2, .8, 1.1], rough: .3, detail: 1 }, [-1.6, .8, 1.3]);
  m.cyl('water', .8, .8, .03, [1.0, .52, 1.5], 12); m.cyl('water', .55, .55, .03, [-.9, .52, 1.6], 12);
  for (const [x, y, z, r] of [[.1, 4.2, .1, .7], [-.9, 3.9, .4, .45]]) m.sphere('snow', r, [x, y, z], [1.4, .35, 1.2], 7);
  for (let i = 0; i < 4; i++) m.cyl('ice2', .06, .01, .6 + (i % 2) * .3, [Math.cos(i * 1.7) * 1.55, 1.3 - (i % 2) * .15, Math.sin(i * 1.7) * 1.1 + .4], 5);
  return m;
}

// ---------------------------------------------------------------- vehicles

function excavator() {
  const m = new Model('hydraulic_excavator', { body: mat('#e3b02f', .5, .3), dark: mat('#2a2b2e', .6, .3), track: mat('#2b2c2f', .9), steel: mat('#8b9298', .4, .7), glass: glassMat('#2a3a46', .6), orange: mat('#e07a1f', .55), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }) });
  for (const s of [-1, 1]) {
    m.box('track', [.9, .8, 4.0], [s * 1.2, .5, 0]); for (const z of [-2.1, 2.1]) m.cyl('track', .5, .5, .9, [s * 1.2, .5, z], 14, [0, 0, HALF]);
    for (let k = 0; k < 13; k++) m.box('dark', [1.0, .08, .22], [s * 1.2, .93, -1.9 + k * .32]); for (const z of [-1.2, 0, 1.2]) m.cyl('steel', .22, .22, .94, [s * 1.2, .35, z], 8, [0, 0, HALF]);
  }
  m.box('dark', [2.0, .45, 3.4], [0, 1.05, 0]); m.cyl('steel', 1.15, 1.15, .22, [0, 1.38, 0], 16);
  m.box('body', [2.9, 1.0, 3.3], [0, 2.0, -.2]); m.box('body', [2.8, 1.4, 1.6], [0, 2.3, -1.9]); m.box('dark', [2.7, 1.0, .8], [0, 2.1, -3.0]);
  m.box('body', [1.5, .12, 1.7], [-.75, 4.0, .6]); for (const [x, z] of [[-1.45, -.2], [.0, -.2], [-1.45, 1.4], [0, 1.4]]) m.box('dark', [.08, 1.8, .08], [x, 3.1, z]);
  m.box('glass', [1.4, 1.5, 1.5], [-.75, 3.1, .6]); m.box('dark', [1.4, .12, 1.5], [-.75, 2.45, .6]); m.box('dark', [.6, .5, .5], [-.75, 2.8, .3]);
  m.cyl('steel', .09, .09, 1.2, [1.0, 3.5, -1.6], 6); m.cyl('dark', .14, .1, .12, [1.0, 4.15, -1.6], 6);
  bar(m, 'body', [.75, 2.4, 1.3], [.75, 5.0, 3.8], .5, .55); bar(m, 'body', [.75, 5.0, 3.8], [.75, 2.7, 6.6], .42, .46); m.sphere('steel', .3, [.75, 5.0, 3.8], [1, 1, 1], 8);
  bar(m, 'steel', [.75, 1.9, 1.8], [.75, 4.0, 3.2], .16, .16); bar(m, 'steel', [.75, 5.2, 2.9], [.75, 4.5, 5.4], .15, .15); bar(m, 'steel', [.75, 4.2, 6.4], [.75, 3.2, 7.2], .13, .13);
  m.box('dark', [1.4, .2, .9], [.75, 2.0, 7.0]); m.box('dark', [1.4, .8, .12], [.75, 2.4, 6.6], [.3, 0, 0]); m.box('dark', [.12, .8, .9], [.1, 2.35, 6.95]); m.box('dark', [.12, .8, .9], [1.4, 2.35, 6.95]);
  for (let k = 0; k < 5; k++) m.box('steel', [.14, .35, .12], [.2 + k * .27, 1.7, 7.5], [0, 0, 0]);
  m.box('lamp', [.3, .2, .12], [-.4, 3.9, 1.5]);
  return m;
}

function dumpTruck() {
  const m = new Model('dump_truck', { cab: mat('#e3b02f', .5, .3), bed: mat('#d6641f', .55, .3), dark: mat('#2a2b2e', .6, .3), tyre: mat('#1b1b1d', .95), hub: mat('#b9c0c6', .35, .8), glass: glassMat('#2a3a46', .75), steel: mat('#8b9298', .4, .7), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }) });
  m.box('dark', [2.2, .45, 7.6], [0, 1.15, -.2]);
  m.box('cab', [2.7, 1.9, 2.0], [0, 2.7, 3.0]); m.box('cab', [2.7, 1.0, .9], [0, 1.9, 4.45]); m.box('glass', [2.4, .9, .06], [0, 3.1, 4.03], [-.15, 0, 0]);
  for (const s of [-1, 1]) { m.box('glass', [.05, .85, 1.3], [s * 1.36, 3.1, 3.0]); m.box('steel', [.1, .1, .5], [s * 1.55, 3.0, 3.9]); }
  m.box('cab', [3.0, .2, 3.0], [0, 3.75, 2.3], [.0, 0, 0]);
  m.prism('bed', [[-3.7, 1.5], [1.6, 1.5], [1.7, 2.2], [1.2, 3.4], [-3.7, 3.4]], 3.0, [0, .3, -.2], TURN);
  m.box('bed', [3.2, .25, 5.4], [0, 3.75, -1.0]); for (let k = 0; k < 4; k++) m.box('dark', [3.05, .1, .1], [0, 2.2 + k * .35, -3.9]);
  bar(m, 'steel', [0, 1.5, 1.0], [0, 2.6, .3], .2, .2);
  for (const [z, r] of [[3.4, .72], [-1.2, .75], [-2.8, .75]]) for (const s of [-1, 1]) { wheel(m, 'tyre', 'hub', [s * 1.25, r, z], r, .5); }
  for (const s of [-1, 1]) { m.box('dark', [.2, .15, 1.4], [s * 1.18, 1.6, 3.4]); m.box('dark', [.35, .2, 2.4], [s * 1.12, 1.55, -2.0]); m.box('lamp', [.5, .3, .1], [s * .8, 1.6, 4.9]); m.box('tail', [.4, .3, .1], [s * .9, 1.5, -4.05]); }
  m.cyl('steel', .09, .09, 1.6, [1.0, 4.1, 3.9], 6); m.box('dark', [2.6, .4, .3], [0, .95, 4.85]);
  return m;
}

function fireEngine() {
  const m = new Model('fire_engine', { red: mat('#c0222b', .45, .3), white: mat('#f0f0ee', .5, .2), dark: mat('#2a2b2e', .6, .3), glass: glassMat('#2a3a46', .75), steel: mat('#9aa1a6', .35, .8), shutter: mat('#b5bbc0', .4, .6), tyre: mat('#1b1b1d', .95), hub: mat('#b9c0c6', .35, .8), blue: mat('#2147d6', .4, 0, { emissive: '#0f2a8a' }), redl: mat('#d1242e', .4, 0, { emissive: '#8a0f16' }), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), gold: mat('#d3a62e', .45, .6) });
  m.box('dark', [2.0, .45, 8.2], [0, 1.0, 0]);
  m.box('red', [2.5, 1.9, 2.2], [0, 2.35, 3.0]); m.box('red', [2.5, 1.0, .9], [0, 1.8, 4.5]); m.box('glass', [2.2, .9, .06], [0, 2.8, 4.1], [-.12, 0, 0]);
  for (const s of [-1, 1]) m.box('glass', [.05, .9, 1.5], [s * 1.26, 2.8, 3.0]);
  m.box('red', [2.6, 2.3, 5.4], [0, 2.55, -1.6]); m.box('white', [2.62, .25, 5.4], [0, 1.9, -1.6]);
  for (const s of [-1, 1]) for (const z of [-3.3, -1.9, -.5]) { m.box('shutter', [.06, 1.5, 1.2], [s * 1.31, 2.7, z]); for (let k = 0; k < 4; k++) m.box('dark', [.07, .04, 1.2], [s * 1.33, 2.2 + k * .35, z]); }
  m.box('steel', [2.0, .1, 4.8], [0, 3.75, -1.6]);
  for (const s of [-.45, .45]) { m.box('steel', [.12, .16, 7.6], [s, 4.05, 0.3]); } for (let k = 0; k < 18; k++) m.box('steel', [1.0, .07, .08], [0, 4.05, -3.3 + k * .4]);
  m.box('dark', [1.6, .3, 1.2], [0, 3.9, -3.0]); m.cyl('steel', .4, .4, .3, [0, 3.9, -2.6], 10);
  m.box('dark', [2.2, .25, .5], [0, 3.35, 4.3]); m.box('blue', [.7, .2, .4], [-.55, 3.55, 4.3]); m.box('redl', [.7, .2, .4], [.55, 3.55, 4.3]); m.box('blue', [.5, .2, .35], [-.5, 3.25, -4.2]); m.box('redl', [.5, .2, .35], [.5, 3.25, -4.2]);
  for (const [z, r] of [[3.2, .65], [-1.8, .68], [-3.2, .68]]) for (const s of [-1, 1]) wheel(m, 'tyre', 'hub', [s * 1.15, r, z], r, .45);
  for (const s of [-1, 1]) { m.box('dark', [.35, .2, 1.8], [s * 1.12, 1.5, 3.2]); m.box('dark', [.4, .2, 2.8], [s * 1.12, 1.55, -2.5]); m.box('lamp', [.5, .3, .1], [s * .8, 1.5, 4.96]); m.box('gold', [.3, .3, .06], [s * .9, 2.8, 4.1]); }
  m.box('steel', [2.4, .3, .3], [0, .8, 4.95]); m.box('red', [2.5, .3, .12], [0, 1.2, -4.35]);
  return m;
}

function taxiCab() {
  const m = new Model('taxi_cab', { yellow: mat('#f0c81e', .4, .3), black: mat('#1d1f22', .5, .2), glass: glassMat('#1c2630', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }), sign: mat('#fff3a0', .4, 0, { emissive: '#d8c040' }), trim: mat('#2a2d31', .6, .3) });
  m.prism('yellow', [[-2.3, .4], [2.3, .4], [2.35, .85], [1.4, .95], [-2.15, .98], [-2.35, .85]], 1.78, [0, 0, 0], TURN);
  m.prism('yellow', [[-1.5, .95], [1.0, .95], [.6, 1.55], [-1.1, 1.58], [-1.45, 1.35]], 1.62, [0, 0, 0], TURN);
  for (const s of [-1, 1]) { m.box('glass', [.04, .5, 1.1], [s * .81, 1.28, .7]); m.box('glass', [.04, .5, 1.1], [s * .81, 1.28, -.5]); m.box('black', [.05, .42, 1.0], [s * .9, .75, .6]); m.box('black', [.05, .42, 1.0], [s * .9, .75, -.7]); }
  m.box('glass', [1.5, .55, .05], [0, 1.28, 1.0], [-.5, 0, 0]); m.box('glass', [1.45, .45, .05], [0, 1.28, -1.3], [.55, 0, 0]);
  m.box('sign', [.8, .22, .3], [0, 1.78, .0]); m.box('trim', [.84, .06, .34], [0, 1.65, .0]);
  for (const x of [-.65, .65]) { m.box('lamp', [.4, .2, .08], [x, .75, 2.36]); m.box('tail', [.4, .15, .06], [x, .8, -2.37]); }
  m.box('trim', [1.8, .2, .14], [0, .5, 2.34]); m.box('trim', [1.8, .2, .14], [0, .5, -2.34]);
  for (const z of [1.45, -1.45]) for (const s of [-1, 1]) { m.cyl('black', .38, .38, .02, [s * .9, .36, z], 16, [0, 0, HALF]); wheel(m, 'tyre', 'hub', [s * .83, .34, z], .34, .24); }
  return m;
}

function hotAirBalloon() {
  const m = new Model('hot_air_balloon', { a: mat('#c4262e', .7), b: mat('#f2f0e6', .7), c: mat('#2f5fb5', .7), d: mat('#e0b02f', .7), wicker: mat('#9a6a3c', .9), rope: mat('#d6c9a0', .9), dark: mat('#2a2b2e', .6, .4), flame: mat('#ffb040', .4, 0, { emissive: '#e06a10' }), sand: mat('#a08c63', .95), steel: mat('#8b9298', .4, .7) });
  const radii = [1.1, 2.2, 3.1, 3.7, 4.0, 4.1, 3.95, 3.5, 2.8, 1.6, 0], by = 3.0, tones = ['a', 'b', 'c', 'b', 'a'];
  for (let k = 0; k < 5; k++) {
    const i0 = k * 2, i1 = k * 2 + 2, outer = [], inner = [];
    for (let i = i0; i <= i1; i++) { outer.push([radii[i], by + i]); inner.push([Math.max(0, radii[i] - .1), by + i - (i === 10 ? .1 : 0)]); }
    shell(m, tones[k], outer, inner, [0, 0, 0], 24);
  }
  m.torus('dark', 1.12, .06, [0, by + .02, 0], [HALF, 0, 0], Math.PI * 2, 4, 20);
  m.box('wicker', [1.5, 1.0, 1.5], [0, .75, 0]); m.box('wicker', [1.6, .08, 1.6], [0, 1.28, 0]); for (let k = 0; k < 3; k++) m.box('rope', [1.52, .04, 1.52], [0, .4 + k * .3, 0]); m.box('wicker', [1.6, .1, 1.6], [0, .2, 0]);
  for (const [x, z] of [[-.7, -.7], [.7, -.7], [.7, .7], [-.7, .7]]) { bar(m, 'rope', [x, 1.3, z], [x * 1.4, by + .1, z * 1.4], .05, .05); bar(m, 'rope', [x, .2, z], [x * 2.2, 0.05, z * 2.2], .04, .04); m.cyl('dark', .06, .06, .3, [x * 2.2, .15, z * 2.2], 5); }
  m.cyl('dark', .22, .22, .9, [0, 2.0, 0], 8); m.cyl('steel', .3, .24, .4, [0, 2.5, 0], 8); cone(m, 'flame', .25, .02, .8, [0, 2.75, 0], 8);
  for (const [x, z] of [[1.9, 1.3], [-1.8, 1.4]]) m.box('sand', [.5, .35, .35], [x, .18, z]);
  return m;
}

function steamLocomotive() {
  const m = new Model('steam_locomotive', { black: mat('#1d1f22', .5, .4), dark: mat('#2c2e31', .6, .4), red: mat('#a3281f', .55), steel: mat('#8b9298', .4, .7), brass: mat('#c9a24a', .4, .7), glass: glassMat('#2a3a46', .6), coal: mat('#232324', .98), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), green: mat('#2f5d4a', .55, .3), wood: mat('#4a3322', .88) });
  m.box('black', [2.8, .3, 10.2], [0, 1.15, .6]);
  m.cyl('black', .95, .95, 6.0, [0, 2.55, 1.9], 16, [HALF, 0, 0]); m.cyl('dark', 1.0, 1.0, 1.0, [0, 2.55, 5.4], 16, [HALF, 0, 0]); for (const z of [.8, 2.3, 3.8]) m.cyl('brass', .97, .97, .12, [0, 2.55, z], 16, [HALF, 0, 0]);
  m.cyl('black', .38, .6, 1.5, [0, 4.0, 5.2], 12); m.cyl('black', .6, .6, .18, [0, 4.8, 5.2], 12); m.sphere('black', .5, [0, 3.45, 2.8], [1, .8, 1], 12); m.cyl('brass', .18, .22, .5, [0, 3.7, 1.2], 8); m.sphere('brass', .22, [0, 4.05, 1.2], [1, 1, 1], 8);
  m.box('dark', [2.8, 2.5, 2.4], [0, 2.5, -2.3]); m.box('green', [3.0, .2, 2.7], [0, 3.85, -2.3]); for (const s of [-1, 1]) m.box('glass', [.05, .8, .9], [s * 1.42, 2.9, -2.0]); m.box('glass', [.9, .8, .05], [0, 2.9, 5.5 - 8.1]);
  for (const s of [-1, 1]) { m.cyl('steel', .28, .28, 1.6, [s * 1.1, 1.5, 4.6], 10, [HALF, 0, 0]); for (const z of [-1.0, .7, 2.4]) { wheel(m, 'dark', 'steel', [s * 1.4, .95, z], .95, .22); m.cyl('red', .98, .98, .06, [s * 1.4, .95, z], 16, [0, 0, HALF]); } bar(m, 'steel', [s * 1.52, .95, -1.0], [s * 1.52, .95, 2.4], .12, .1); bar(m, 'steel', [s * 1.52, .95, 2.4], [s * 1.2, 1.5, 4.6], .1, .1); wheel(m, 'dark', 'steel', [s * 1.25, .5, 4.1], .5, .2); }
  m.prism('black', [[0, 0], [1.3, 0], [0, .9]], 2.2, [0, .5, 6.0], [0, -HALF, 0]); m.sphere('lamp', .3, [0, 2.9, 6.05], [1, 1, .6], 10); m.box('red', [2.8, .4, .3], [0, 1.1, 5.9]);
  m.box('black', [2.8, 1.6, 4.0], [0, 1.9, -7.4]); m.box('coal', [2.6, .5, 3.6], [0, 2.9, -7.4]); for (let k = 0; k < 6; k++) m.sphere('coal', .35, [-.8 + (k % 3) * .8, 3.2 + (k % 2) * .1, -8.2 + Math.floor(k / 3) * 1.4], [1, .7, 1], 6);
  for (const z of [-6.4, -8.4]) for (const s of [-1, 1]) wheel(m, 'dark', 'steel', [s * 1.4, .55, z], .55, .2); m.box('steel', [.2, .2, .8], [0, 1.2, -5.1]); m.box('red', [2.8, .4, .3], [0, 1.1, -9.5]);
  return m;
}

function miniSubmarine() {
  const m = new Model('mini_submarine', { yellow: mat('#f0c81e', .35, .3), orange: mat('#e07a1f', .5, .3), blue: mat('#2f5fb5', .6, .3), dark: mat('#2a2b2e', .6, .3), glass: mat('#2a4a63', .12, .5), steel: mat('#8b9298', .4, .7), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), red: mat('#c4262e', .5, .3) });
  m.sphere('yellow', 1.5, [0, 2.2, 0], [.95, .85, 2.3], 24); m.cyl('yellow', .6, .7, .9, [0, 3.65, -.3], 12); m.cyl('orange', .5, .5, .1, [0, 4.15, -.3], 12); m.torus('steel', .5, .05, [0, 4.2, -.3], [HALF, 0, 0], Math.PI * 2, 4, 14);
  m.sphere('glass', .9, [0, 2.4, 2.8], [1, .9, .8], 16);
  for (const s of [-1, 1]) { m.cyl('dark', .42, .42, .14, [s * 1.35, 2.2, 1.4], 12, [0, 0, HALF]); m.cyl('glass', .32, .32, .15, [s * 1.38, 2.2, 1.4], 12, [0, 0, HALF]); m.cyl('orange', .35, .35, 1.0, [s * 1.5, 1.4, -1.6], 10, [HALF, 0, 0]); m.torus('dark', .38, .06, [s * 1.5, 1.4, -2.1], [0, 0, 0], Math.PI * 2, 4, 12); for (let k = 0; k < 3; k++) m.box('dark', [.04, .7, .08], [s * 1.5, 1.4, -2.1], [0, 0, k * 1.05]); }
  m.torus('dark', .5, .07, [0, 2.1, -4.2], [0, 0, 0], Math.PI * 2, 4, 14); for (let k = 0; k < 4; k++) m.box('dark', [.06, .9, .08], [0, 2.1, -4.15], [0, 0, k * .78]); m.cyl('dark', .15, .15, .8, [0, 2.1, -3.8], 8, [HALF, 0, 0]);
  m.box('orange', [.1, 1.4, 1.2], [0, 3.1, -3.4], [.2, 0, 0]);
  for (const s of [-1, 1]) { m.box('blue', [.2, .2, 6.6], [s * 1.0, .5, 0]); for (const z of [-2.2, 0, 2.2]) m.box('blue', [.14, 1.1, .2], [s * 1.0, 1.05, z]); }
  for (const z of [-1.5, 1.5]) m.box('blue', [2.2, .16, .2], [0, .5, z]);
  m.torus('red', .3, .05, [0, 4.4, 1.2], [HALF, 0, 0], Math.PI * 2, 4, 12); m.box('lamp', [.4, .2, .2], [0, 2.6, 4.3]); m.box('red', [1.0, .1, 2.2], [0, 3.2, .6]);
  return m;
}

function sailingYacht() {
  const m = new Model('sailing_yacht', { hull: mat('#f2f0e6', .35, .2), stripe: mat('#2f5fb5', .45), bottom: mat('#2a3a6a', .5), deck: mat('#c9a56a', .8), cabin: mat('#e9e6dc', .5), glass: glassMat('#2a3a46', .6), mast: mat('#c9ced2', .35, .7), sail: mat('#f4f1e6', .9, 0, { doubleSided: true }), sail2: mat('#e8e4d4', .9, 0, { doubleSided: true }), rope: mat('#d6c9a0', .9), dark: mat('#2a2b2e', .6, .3), stand: mat('#4a3322', .88), red: mat('#c4262e', .6) });
  const outline = [[0, 4.9], [.5, 3.9], [1.0, 2.0], [1.4, 0], [1.4, -2.0], [1.2, -3.6], [-1.2, -3.6], [-1.4, -2.0], [-1.4, 0], [-1.0, 2.0], [-.5, 3.9]];
  plan(m, 'bottom', outline, .3, 1.0, .6, .94); plan(m, 'hull', outline, .5, 1.4, .8, .97); plan(m, 'stripe', outline, .16, 1.75, .96, .99); plan(m, 'hull', outline, .5, 2.1, 1, 1); plan(m, 'deck', outline, .08, 2.4, .96, .97);
  m.box('cabin', [1.8, .7, 3.0], [0, 2.85, -.3]); m.box('glass', [1.82, .3, 2.2], [0, 2.9, -.3]); m.box('cabin', [1.6, .08, 3.1], [0, 3.25, -.3]);
  m.cyl('mast', .1, .13, 11.5, [0, 8.0, .8], 8); m.box('mast', [.09, .09, 3.4], [0, 3.6, -1.1], [.0, 0, 0]);
  m.prism('sail', [[0, 0], [-3.2, 0], [0, 7.6]], .04, [0, 3.5, .8], TURN); m.prism('sail2', [[1.0, 0], [4.6, 0], [1.0, 7.6]], .04, [0, 2.9, 0], TURN);
  bar(m, 'rope', [0, 13.6, .8], [0, 2.4, 4.8], .04, .04); bar(m, 'rope', [0, 13.6, .8], [0, 2.4, -3.5], .04, .04); bar(m, 'rope', [0, 8.6, .8], [1.3, 2.4, .8], .035, .035); bar(m, 'rope', [0, 8.6, .8], [-1.3, 2.4, .8], .035, .035);
  m.cyl('dark', .45, .45, .08, [0, 2.5, -2.9], 12); m.box('red', [.06, .5, .3], [0, 2.7, -3.55]);
  m.box('bottom', [.14, 1.0, 1.6], [0, .5, .3]);
  for (const z of [1.8, -1.6]) m.box('stand', [2.4, .12, .3], [0, .06, z]), m.box('stand', [.2, .8, .2], [-.9, .45, z]), m.box('stand', [.2, .8, .2], [.9, .45, z]);
  return m;
}

function horseWagon() {
  const m = new Model('horse_wagon', { brown: mat('#7a4a2a', .85), mane: mat('#2a1a10', .9), hoof: mat('#1d1d1d', .8), wood: mat('#8a6a44', .88), wood2: mat('#6a4a2c', .88), canvas: mat('#e9e2cc', .9), leather: mat('#3a2a1c', .8), iron: mat('#2a2a2d', .5, .6), rim: mat('#3a3d41', .6, .5), red: mat('#8a2d2d', .8), barrel: mat('#7a5230', .8) });
  const hz = 3.6;
  m.sphere('brown', .62, [0, 1.65, hz], [.85, .95, 1.5], 14); m.sphere('brown', .55, [0, 1.7, hz + .75], [.9, .95, .9], 10); m.sphere('brown', .55, [0, 1.65, hz - .7], [.9, .95, .9], 10);
  limb(m, 'brown', [0, 1.95, hz + 1.0], [0, 2.7, hz + 1.5], .32, .2, 8); limb(m, 'brown', [0, 2.7, hz + 1.5], [0, 2.35, hz + 2.15], .2, .12, 8); m.sphere('brown', .15, [0, 2.3, hz + 2.2], [1, 1, 1.2], 8);
  for (const s of [-1, 1]) m.cyl('brown', .02, .09, .3, [s * .1, 2.9, hz + 1.55], 5);
  m.box('mane', [.08, .6, .9], [0, 2.6, hz + 1.2], [.7, 0, 0]); limb(m, 'mane', [0, 1.95, hz - 1.05], [0, .95, hz - 1.4], .08, .03, 6);
  for (const [x, z] of [[-.28, hz + .7], [.28, hz + .7], [-.28, hz - .8], [.28, hz - .8]]) { limb(m, 'brown', [x, 1.4, z], [x, .25, z + (z > hz ? .05 : -.05)], .13, .07, 7); m.cyl('hoof', .09, .1, .2, [x, .1, z + (z > hz ? .05 : -.05)], 6); }
  m.torus('leather', .5, .05, [0, 1.9, hz + .85], [0, HALF, 0], Math.PI * 2, 4, 12); bar(m, 'leather', [0, 2.3, hz + 1.6], [0, 1.2, hz + 2.1], .06, .04);
  for (const s of [-1, 1]) bar(m, 'wood2', [s * .6, 1.5, hz + .7], [s * .7, 1.2, -.2], .08, .08);
  m.box('wood', [1.9, .2, 3.4], [0, 1.45, -1.4]); for (const s of [-1, 1]) { m.box('wood2', [.1, .8, 3.4], [s * .95, 1.95, -1.4]); } m.box('wood2', [1.9, .8, .1], [0, 1.95, -3.1]); m.box('wood2', [1.9, .6, .1], [0, 1.9, .3]);
  for (const [z, r] of [[-.1, .6], [-2.7, .75]]) for (const s of [-1, 1]) { m.cyl('rim', r, r, .14, [s * 1.05, r, z], 16, [0, 0, HALF]); m.cyl('wood2', r * .3, r * .3, .22, [s * 1.05, r, z], 8, [0, 0, HALF]); for (let k = 0; k < 6; k++) m.box('wood2', [.1, r * 1.8, .08], [s * 1.05, r, z], [k * Math.PI / 6, 0, 0]); }
  m.box('iron', [.1, .1, 3.6], [0, .9, -1.5]); m.box('iron', [2.4, .1, .1], [0, .9, -.1]); m.box('iron', [2.4, .1, .1], [0, .9, -2.7]);
  const arc = []; for (let i = 0; i <= 12; i++) { const a = i * Math.PI / 12; arc.push([Math.cos(a) * 1.0, Math.sin(a) * 1.0]); } for (let i = 12; i >= 0; i--) { const a = i * Math.PI / 12; arc.push([Math.cos(a) * .94, Math.sin(a) * .94]); }
  m.prism('canvas', arc, 2.4, [0, 2.35, -2.0]); m.box('wood2', [1.9, .12, .12], [0, 2.4, -.8]); m.box('wood2', [1.9, .12, .12], [0, 2.4, -3.1]);
  m.box('wood', [1.4, .12, .5], [0, 2.1, .0]); m.cyl('barrel', .38, .38, .7, [-.45, 1.9, -1.3], 10); m.cyl('barrel', .38, .38, .7, [.45, 1.9, -2.2], 10);
  return m;
}

// ---------------------------------------------------------------- covers and barriers (parts 2-5 m long, to be repeated) and landmarks

function wreckedCar() {
  const m = new Model('wrecked_car', { rust: mat('#8a5a3c', .95, .3), rust2: mat('#6e4a34', .95, .3), grey: mat('#6a6a68', .9, .3), dark: mat('#1a1815', .98), tyre: mat('#26262a', .95), soot: mat('#3a3633', .98), glass: glassMat('#2a3a46', .5), brick: mat('#7a5a4a', .95) });
  for (const [x, z] of [[-1.5, .8], [-1.5, -.8], [1.5, .8], [1.5, -.8]]) m.box('brick', [.5, .3, .4], [x, .15, z]);
  m.prism('rust', [[-2.2, .3], [2.2, .3], [2.25, .75], [1.2, .85], [-2.1, .88], [-2.25, .7]], 1.75, [0, .15, 0], TURN);
  m.prism('rust2', [[-1.4, .88], [.9, .88], [.5, 1.35], [-1.0, 1.38], [-1.35, 1.2]], 1.6, [0, .15, 0], TURN);
  for (const s of [-1, 1]) { m.box('dark', [.05, .4, 1.0], [s * .82, 1.35, .6]); m.box('dark', [.05, .4, 1.0], [s * .82, 1.35, -.6]); }
  m.box('dark', [1.4, .4, .05], [0, 1.33, 1.05], [-.5, 0, 0]); m.box('soot', [1.6, .1, 1.3], [0, 1.52, -.3]);
  m.box('rust', [1.7, .08, 1.0], [0, 1.32, 1.9], [-.9, 0, 0]); m.box('dark', [1.5, .3, .9], [0, .95, 1.85]);
  m.cyl('tyre', .36, .36, .24, [.9, .5, -1.4], 14, [0, 0, HALF]); m.cyl('grey', .22, .22, .26, [.9, .5, -1.4], 8, [0, 0, HALF]); m.cyl('grey', .3, .3, .2, [-.9, .45, 1.5], 12, [0, 0, HALF]);
  m.box('grey', [.1, .5, 1.6], [-.88, 1.0, -.2], [0, 0, .08]); m.box('soot', [1.8, .05, .5], [0, .78, 2.3]);
  return m;
}

function crateStack() {
  const m = new Model('crate_stack', { w1: mat('#a8864f', .9), w2: mat('#8a6a3c', .9), w3: mat('#b8934f', .9), band: mat('#4a3a26', .9), barrel: mat('#7a5230', .8), iron: mat('#2a2a2d', .5, .6), tarp: mat('#5f6a4a', .9) });
  const crate = (x, y, z, size, yaw) => {
    m.box(['w1', 'w2', 'w3'][Math.floor(Math.abs(x * 7 + z * 3 + y * 5)) % 3], [size, size * .85, size], [x, y + size * .425, z], [0, yaw, 0]);
    for (const k of [-1, 1]) m.box('band', [size + .03, .08, .1], [x, y + size * .6, z + k * size * .3], [0, yaw, 0]);
  };
  const tall = [[-.8, 0, -.3, 1.0, 0, .05], [.4, 0, -.4, 1.0, 0, -.04], [1.4, 0, .3, .9, 0, .1], [-.4, 0, .8, .95, 0, -.08], [-1.35, 0, .6, .9, 0, .12]];
  for (const [x, y, z, size, , yaw] of tall) crate(x, y, z, size, yaw);
  crate(-.35, .85, -.25, .95, .1); crate(.5, .85, -.35, .9, -.08); crate(0, 1.65, -.3, .85, .15); crate(1.3, .77, .25, .8, -.1);
  m.cyl('barrel', .4, .42, .9, [1.2, .45, 1.1], 12); for (const y of [.25, .65]) m.cyl('iron', .43, .43, .05, [1.2, y, 1.1], 12); m.cyl('barrel', .38, .4, .85, [-.1, .43, 1.15], 12, [0, 0, HALF * .0]);
  m.box('tarp', [1.4, .1, 1.1], [-.4, 2.2, -.25], [0, .2, .2]);
  return m;
}

function earthRampart() {
  const m = new Model('earth_rampart', { soil: mat('#7a6446', .98), soil2: mat('#6a553a', .98), grass: mat('#6f9a4a', .95), log: mat('#6a4a2c', .9), log2: mat('#8a6a44', .9), stake: mat('#8c6e48', .9) });
  m.prism('soil', [[-1.1, 0], [1.1, 0], [.75, 1.3], [-.75, 1.3]], 4.0, [0, 0, 0], [0, HALF, 0]);
  m.box('soil2', [4.0, .12, 2.3], [0, .06, 0]);
  for (let i = 0; i < 4; i++) m.sphere('grass', .85, [-1.5 + i, 1.32, 0], [1.2, .3, 1.0], 7);
  for (let i = 0; i < 8; i++) { m.cyl(i % 2 ? 'log' : 'log2', .17, .17, 1.15, [-1.75 + i * .5, .62, 1.02 + ((1.3 - .65) * .0)], 8); }
  for (const s of [-1, 1]) m.box('log2', [.3, .3, 2.4], [s * 2.0, .2, 0]);
  for (const [x, z] of [[-1.2, -.5], [0, -.3], [1.3, -.55]]) { m.cyl('stake', .05, .06, .9, [x, 1.55, z], 6, [.2, 0, 0]); }
  return m;
}

function stoneDefenseWall() {
  const m = new Model('stone_defense_wall', { s1: mat('#8a867c', .95), s2: mat('#9a958a', .95), s3: mat('#756f66', .95), cap: mat('#6a665e', .95), moss: mat('#5d7040', .95) });
  const rnd = seeded(23), tones = ['s1', 's2', 's3'];
  m.box('s3', [4.0, .2, 1.0], [0, .1, 0]);
  for (let l = 0; l < 5; l++) { let x = -2.0, off = l % 2 ? .4 : 0; while (x < 1.98) { const w = Math.min(2.0 - x, (l % 2 && x === -2.0 ? .5 : .8 + rnd() * .35)); m.box(tones[Math.floor(rnd() * 3)], [w + .01, .36, .8 + rnd() * .04], [x + w / 2, .38 + l * .36, 0]); x += w; } void off; }
  m.box('cap', [4.0, .22, 1.0], [0, 2.2, 0]); for (let i = 0; i < 4; i++) m.box('s2', [.7, .5, .6], [-1.5 + i * 1.0, 2.55, 0]);
  m.sphere('moss', .3, [-1.3, .45, .42], [1.5, .3, .6], 6); m.sphere('moss', .25, [1.2, 1.5, .42], [1.3, .3, .5], 6);
  return m;
}

function stoneDefenseWallCorner() {
  const m = new Model('stone_defense_wall_corner', { s1: mat('#8a867c', .95), s2: mat('#9a958a', .95), s3: mat('#756f66', .95), cap: mat('#6a665e', .95), moss: mat('#5d7040', .95), dark: mat('#1a1815', .98) });
  const tones = ['s1', 's2', 's3'];
  m.box('s3', [2.9, .2, 2.9], [0, .1, 0]);
  for (let l = 0; l < 5; l++) {
    const y = .38 + l * .36;
    m.box(tones[l % 3], [.9, .36, .9], [-1.0, y, -1.0]);
    for (let i = 0; i < 2; i++) { m.box(tones[(l + i + 1) % 3], [.95, .36, .8], [-.05 + i * .95 + .0, y, -1.0]); m.box(tones[(l + i + 2) % 3], [.8, .36, .95], [-1.0, y, -.05 + i * .95]); }
  }
  m.box('cap', [2.85, .22, .9], [.0, 2.2, -1.0]); m.box('cap', [.9, .22, 1.9], [-1.0, 2.2, .0]);
  for (let i = 0; i < 3; i++) m.box('s2', [.7, .5, .6], [-.8 + i * .9, 2.55, -1.0]); for (let i = 0; i < 2; i++) m.box('s2', [.6, .5, .7], [-1.0, 2.55, -.1 + i * .9]);
  m.box('dark', [.16, .6, .12], [.3, 1.2, -.58]); m.sphere('moss', .3, [.9, .45, -.58], [1.5, .3, .6], 6);
  return m;
}

function razorWireFence() {
  const m = new Model('razor_wire_fence', { post: mat('#6a4a2c', .9), iron: mat('#6a6e72', .5, .7), wire: mat('#8a8e92', .4, .8), rust: mat('#7a4a30', .8, .4), base: mat('#7a6a54', .95) });
  for (const x of [-2.0, 0, 2.0]) { m.box('post', [.16, 1.5, .16], [x, .75, 0]); m.box('base', [.5, .1, .5], [x, .05, 0]); bar(m, 'post', [x, .2, .3], [x, 1.2, 0], .1, .08); bar(m, 'post', [x, .2, -.3], [x, 1.2, 0], .1, .08); }
  for (const [y, r] of [[.38, .28], [.8, .3]]) { for (let i = 0; i < 12; i++) m.torus('wire', r, .02, [-1.95 + i * .355, y, 0], [0, HALF, 0], Math.PI * 2, 4, 12); }
  for (const y of [.55, 1.05, 1.35]) m.box('iron', [4.0, .03, .03], [0, y, 0]);
  for (let i = 0; i < 14; i++) m.box('rust', [.05, .08, .02], [-1.9 + i * .29, 1.05 + (i % 2) * .3, .03]);
  return m;
}

function ruinedLighthouse() {
  const m = new Model('ruined_lighthouse', { stone: mat('#8a867c', .95), stone2: mat('#756f66', .95), rock: mat('#6a665e', .95), dark: mat('#12100e', .98), rust: mat('#7a4a30', .85, .4), ivy: mat('#3f7a3a', .85), moss: mat('#5d7040', .95), plaster: mat('#d8d0c0', .92) });
  rock(m, 'rock', { radius: 4.2, seed: 3, squash: [1.4, .5, 1.3], rough: .3, detail: 2 }, [0, .6, 0]); rock(m, 'rock', { radius: 2.4, seed: 9, squash: [1.3, .6, 1.2], rough: .3, detail: 1 }, [-4.2, .3, 2.0]);
  const outer = [], inner = []; for (let k = 0; k <= 6; k++) { const y = 1.0 + k * 1.75, r = 2.3 - (2.3 - 1.65) * k / 6; outer.push([r, y]); inner.push([r - .55, y]); }
  shell(m, 'plaster', outer, inner, [0, 0, 0], 18);
  const top = 11.5, blocks = [[0, 1.3], [.7, .5], [1.4, 1.1], [2.1, .3], [2.8, .8], [3.5, 1.5], [4.2, .6], [4.9, 1.0], [5.6, .4]];
  blocks.forEach(([a, h], i) => { m.box(i % 2 ? 'stone' : 'plaster', [.75, h, .6], [Math.cos(a) * 1.7, top + h / 2 - .05, Math.sin(a) * 1.7], [0, -a - HALF, 0]); });
  m.box('dark', [.9, 1.8, .3], [0, 2.4, 2.18]); m.box('stone2', [1.2, .3, .5], [0, 3.4, 2.2]); for (const y of [5.5, 8.0]) m.box('dark', [.5, .9, .3], [Math.sin(.3) * 2.0, y, Math.cos(.3) * 2.0], [0, .3, 0]);
  m.box('dark', [.7, 1.2, .3], [-1.9, 7.0, 1.0], [0, -1.0, 0]);
  m.torus('rust', 1.9, .06, [0, 10.6, 0], [HALF, 0, 0], Math.PI * 2, 4, 18); for (let k = 0; k < 5; k++) { const a = k * .6 + .3; bar(m, 'rust', [Math.cos(a) * 1.9, 10.6, Math.sin(a) * 1.9], [Math.cos(a) * 1.5, 12.2 + (k % 2) * .5, Math.sin(a) * 1.5], .07, .07); }
  for (const [x, z, h, w] of [[3.4, .5, 1.6, 2.2], [3.9, -1.0, 2.4, 1.6], [3.0, 1.9, 1.1, 1.5]]) m.box('plaster', [w, h, .6], [x, h / 2 + .7, z], [0, .3, 0]);
  for (const [x, y, z, r] of [[1.4, 4.0, 1.7, .8], [-1.2, 8.0, 1.6, .7], [1.0, 1.8, 2.1, .6]]) m.sphere('ivy', r, [x, y, z], [1.2, 1.5, .6], 7);
  for (const [x, z, s] of [[-2.4, 2.4, 51], [1.4, 3.4, 52], [-3.1, -1.8, 53]]) rock(m, 'stone2', { radius: .55, seed: s, squash: [1.3, .8, 1.1], rough: .3, detail: 1 }, [x, .9, z]);
  return m;
}

function stoneBellTower() {
  const m = new Model('stone_bell_tower', { stone: mat('#b2a994', .93), stone2: mat('#9a917d', .93), band: mat('#c9c0aa', .93), dark: mat('#17130f', .97), copper: mat('#5d9c8a', .55, .35), gold: mat('#d3a62e', .45, .6), bell: mat('#b48a3a', .5, .6), glass: glassMat('#26343f', .7) });
  m.stairs('stone2', { width: 3.2, steps: 3, rise: .22, run: .45 }, [0, 0, 3.3]); m.box('stone2', [5.4, .66, 5.4], [0, .33, 0]);
  m.box('stone', [4.4, 12.4, 4.4], [0, 6.86, 0]); for (const y of [3.6, 7.2, 10.8]) m.box('band', [4.7, .3, 4.7], [y === 3.6 ? 0 : 0, y, 0]);
  for (let f = 0; f < 4; f++) { const yaw = FACES[f]; for (const y of [2.2, 5.5, 9.0]) m.box('dark', [.35, 1.3, .1], at(yaw, [0, y, 2.2]), [0, yaw, 0]); m.box('dark', [1.0, 1.9, .12], at(yaw, [0, 1.6, 2.2]).map((v, i) => i === 1 ? v : v), [0, yaw, 0]); }
  m.box('stone', [4.2, 3.6, 4.2], [0, 14.6, 0]); for (let f = 0; f < 4; f++) { const yaw = FACES[f]; for (const dx of [-1.2, 0, 1.2]) { m.box('dark', [.8, 2.2, .1], at(yaw, [dx, 14.4, 2.12]), [0, yaw, 0]); m.cyl('dark', .4, .4, .1, at(yaw, [dx, 15.5, 2.12]), 12, [HALF, yaw * 0, 0].map((v, i) => i === 1 ? 0 : v)); } for (const dx of [-.6, .6]) m.box('band', [.2, 2.4, .3], at(yaw, [dx, 14.4, 2.16]), [0, yaw, 0]); }
  m.sphere('bell', .55, [0, 14.2, 0], [1, 1.1, 1], 10); m.box('band', [4.6, .35, 4.6], [0, 16.6, 0]);
  frustum(m, 'copper', [2.5, 2.5, .15, .15, 4.0], [0, 16.8, 0]); m.cyl('gold', .03, .05, 1.0, [0, 21.3, 0], 5); m.box('gold', [.5, .06, .06], [0, 21.5, 0]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { m.box('stone2', [.5, 12.6, .5], [sx * 2.35, 6.9, sz * 2.35]); m.box('band', [.3, .3, .3], [sx * 2.35, 13.4, sz * 2.35]); }
  return m;
}

function bulbWaterTower() {
  const m = new Model('bulb_water_tower', { conc: mat('#d4d2cc', .85), conc2: mat('#b9b6ae', .85), tank: mat('#e9eef0', .5, .2), blue: mat('#2f5fb5', .55), steel: mat('#8d949a', .4, .7), dark: mat('#2b2d31', .7), lamp: mat('#ff3b30', .4, 0, { emissive: '#a31208' }), door: mat('#4a3322', .88) });
  m.cyl('conc2', 3.0, 3.2, .5, [0, .25, 0], 20); m.cyl('conc', 1.6, 2.0, 14.0, [0, 7.5, 0], 20);
  for (const y of [3, 6, 9, 12]) m.cyl('conc2', 1.75 - y * .02, 1.75 - y * .02, .25, [0, y + .5, 0], 20);
  m.box('door', [1.0, 2.0, .2], [0, 1.5, 1.95]); for (const y of [4.6, 8.2, 11.4]) m.box('dark', [.35, .9, .2], [0, y, 1.5 - y * .02]);
  m.cyl('conc2', 3.2, 1.9, 1.2, [0, 14.8, 0], 20);
  const prof = []; for (let i = 0; i <= 12; i++) { const a = -HALF + i * Math.PI / 12; prof.push([i === 0 ? .0 : Math.cos(a) * 4.0 + (i === 12 ? 0 : 0), Math.sin(a) * 4.0]); } prof[12][0] = 0;
  m.lathe('tank', prof.map(([r, y]) => [Math.max(0, r), y]), [0, 19.4, 0], 28);
  m.torus('blue', 4.02, .22, [0, 19.4, 0], [HALF, 0, 0], Math.PI * 2, 5, 30); m.torus('blue', 3.5, .2, [0, 21.6, 0], [HALF, 0, 0], Math.PI * 2, 5, 28); m.torus('blue', 3.4, .2, [0, 17.2, 0], [HALF, 0, 0], Math.PI * 2, 5, 28);
  m.cyl('steel', .4, .4, 1.6, [0, 23.6, 0], 10); m.cyl('conc2', 1.0, 1.0, .3, [0, 23.2, 0], 12); m.cyl('steel', .04, .04, 2.0, [0, 25.2, 0], 5); m.sphere('lamp', .18, [0, 26.3, 0], [1, 1, 1], 8);
  m.torus('steel', 2.2, .05, [0, 14.4, 0], [HALF, 0, 0], Math.PI * 2, 4, 24); for (let k = 0; k < 14; k++) { const a = k * Math.PI * 2 / 14; m.box('steel', [.05, .9, .05], [Math.cos(a) * 2.2, 14.85, Math.sin(a) * 2.2]); }
  for (let k = 0; k < 40; k++) { const y = .8 + k * .33; m.box('steel', [.5, .04, .04], [0, y, 2.0 - (y - .5) / 14 * .4 + .12]); }
  for (const x of [-.25, .25]) m.box('steel', [.04, 13.4, .04], [x, 7.5, 1.86]);
  return m;
}

function gothicSpire() {
  const m = new Model('gothic_spire', { stone: mat('#a39a88', .93), stone2: mat('#8a8272', .93), band: mat('#bdb4a0', .93), dark: mat('#17130f', .97), copper: mat('#5d9c8a', .55, .35), gold: mat('#d3a62e', .45, .6), glass: glassMat('#2a3a50', .6), clock: mat('#efe9d8', .7) });
  m.stairs('stone2', { width: 3.4, steps: 3, rise: .22, run: .45 }, [0, 0, 3.4]); m.box('stone2', [6.2, .66, 6.2], [0, .33, 0]);
  m.box('stone', [5.0, 7.4, 5.0], [0, 4.36, 0]); m.box('band', [5.3, .3, 5.3], [0, 8.2, 0]);
  for (let f = 0; f < 4; f++) { const yaw = FACES[f]; for (const dx of [-1.0, 1.0]) { m.box('dark', [.5, 3.0, .1], at(yaw, [dx, 4.6, 2.52]), [0, yaw, 0]); m.cyl('dark', .25, .25, .1, at(yaw, [dx, 6.1, 2.52]), 10, [HALF, 0, 0]); } m.box('dark', [1.3, 2.4, .12], at(yaw, [0, 2.0, 2.52]), [0, yaw, 0]); m.cyl('glass', .9, .9, .1, at(yaw, [0, 6.9, 2.52]), 14, [HALF, 0, 0]); }
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { frustum(m, 'stone2', [.45, .45, .3, .3, 7.6], [sx * 2.6, .66, sz * 2.6]); frustum(m, 'stone', [.45, .45, .02, .02, 1.6], [sx * 2.6, 8.4, sz * 2.6]); }
  m.cyl('stone', 1.9, 2.1, 3.6, [0, 10.2, 0], 8); m.cyl('band', 2.1, 2.1, .3, [0, 12.1, 0], 8);
  for (let f = 0; f < 4; f++) { const yaw = FACES[f]; m.cyl('clock', .8, .8, .08, at(yaw, [0, 10.4, 1.93]), 14, [HALF, 0, 0]); m.box('dark', [.06, .5, .04], at(yaw, [0, 10.6, 2.0]), [0, yaw, 0]); }
  m.cyl('copper', .06, 2.0, 8.8, [0, 16.4, 0], 8); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; for (let j = 0; j < 4; j++) { const t = (j + .5) / 4.2, r = 2.0 * (1 - t) * .96; m.box('copper', [.14, .22, .14], [Math.cos(a) * r, 12.2 + t * 8.4, Math.sin(a) * r]); } }
  m.cyl('gold', .03, .05, 1.2, [0, 21.5, 0], 5); m.box('gold', [.6, .07, .07], [0, 21.7, 0]); m.sphere('gold', .13, [0, 20.9, 0], [1, 1, 1], 6);
  return m;
}

function greatTorii() {
  const m = new Model('great_torii', { red: mat('#c0392b', .6), black: mat('#1d1d1f', .6), stone: mat('#8a867c', .95), stone2: mat('#6f6b63', .95), gold: mat('#c9a227', .4, .7), plaque: mat('#2b2b2e', .7) });
  for (const s of [-1, 1]) { m.cyl('stone', .85, .95, .5, [s * 4.2, .25, 0], 12); m.cyl('red', .52, .6, 9.4, [s * 4.2, 5.2, 0], 14); m.cyl('black', .6, .6, .5, [s * 4.2, 1.0, 0], 14); m.box('stone2', [1.9, .3, 1.9], [s * 4.2, .15, 0]); }
  m.box('red', [10.6, .5, .5], [0, 8.1, 0]); m.box('red', [10.0, .6, .6], [0, 9.6, 0]); m.box('black', [10.4, .3, .8], [0, 10.2, 0]);
  m.prism('red', [[-6.6, 0], [-5, -.1], [-2.5, -.2], [0, -.25], [2.5, -.2], [5, -.1], [6.6, 0], [6.9, .7], [6.5, .9], [5, .3], [0, .1], [-5, .3], [-6.5, .9], [-6.9, .7]], 1.0, [0, 10.4, 0]);
  m.box('black', [13.4, .22, 1.1], [0, 11.55, 0]); m.box('gold', [1.4, 1.8, .18], [0, 9.1, .0]); m.box('plaque', [1.2, 1.55, .14], [0, 9.1, .12]);
  for (const s of [-1, 1]) m.box('black', [.3, .3, .3], [s * 4.2, 8.8, 0]);
  return m;
}

function observationTower() {
  const m = new Model('observation_tower', { conc: mat('#e0ded8', .8), conc2: mat('#bcb9b1', .85), glass: mat('#3a5a78', .15, .5), steel: mat('#8d949a', .4, .7), white: mat('#f4f4f2', .5, .2), lamp: mat('#ff3b30', .4, 0, { emissive: '#a31208' }), dark: mat('#2b2d31', .7), glass2: glassMat('#26343f', .7) });
  m.cyl('conc2', 6.0, 6.2, .5, [0, .25, 0], 24); m.cyl('white', 4.6, 5.2, 3.0, [0, 2.0, 0], 24); m.cyl('glass2', 4.7, 4.7, 1.1, [0, 1.8, 0], 24); m.cyl('conc2', 5.0, 4.8, .4, [0, 3.7, 0], 24);
  m.cyl('conc', 1.5, 2.0, 16, [0, 11.8, 0], 20); for (const y of [6, 11, 16]) m.cyl('conc2', 1.65, 1.65, .25, [y > 0 ? 0 : 0, y + 3, 0], 20);
  m.cyl('conc', 1.5, 1.5, 9.5, [0, 23.0, 0], 20);
  m.sphere('white', 3.5, [0, 27.0, 0], [1, 1, 1], 28); m.cyl('glass', 3.55, 3.55, 1.2, [0, 27.0, 0], 28); m.cyl('conc2', 3.7, 3.7, .35, [0, 28.0, 0], 28); m.cyl('conc2', 3.7, 3.7, .35, [0, 26.0, 0], 28);
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; m.box('white', [.1, 1.2, .12], [Math.cos(a) * 3.58, 27.0, Math.sin(a) * 3.58], [0, -a, 0]); }
  m.cyl('conc', 1.1, 1.5, 2.8, [0, 30.8, 0], 16); m.cyl('conc2', 1.6, 1.6, .3, [0, 32.3, 0], 16);
  m.cyl('steel', .12, .3, 5.0, [0, 35.0, 0], 8); m.sphere('lamp', .2, [0, 37.7, 0], [1, 1, 1], 8);
  m.box('dark', [2.2, 2.6, .12], [0, 1.6, 4.9]); m.box('conc', [3.0, .3, 2.0], [0, 3.2, 5.6]);
  return m;
}

function desertPyramid() {
  const m = new Model('desert_pyramid', { sand: mat('#d6b878', .97), sand2: mat('#c9a860', .97), stone: mat('#e0c98a', .95), dark: mat('#17130f', .98), cap: mat('#d8b040', .5, .5), drift: mat('#e3c98a', .98), rock: mat('#b89a60', .95) });
  const tiers = 14, h = .9, base = 10.0, top = .25;
  for (let i = 0; i < tiers; i++) { const b = base - (base - 1.4) * i / tiers, t = base - (base - 1.4) * (i + 1) / tiers + .02; frustum(m, i % 2 ? 'sand' : 'sand2', [b, b, t, t, h], [0, i * h, 0]); }
  frustum(m, 'cap', [1.4, 1.4, top, top, 1.3], [0, tiers * h, 0]);
  m.box('dark', [1.8, 2.2, 1.4], [0, 1.1, 8.4]); m.box('stone', [2.6, .35, 1.8], [0, 2.4, 8.5]); for (const s of [-1, 1]) m.box('stone', [.45, 2.2, 1.6], [s * 1.1, 1.1, 8.5]);
  for (const [x, z, r] of [[-8.2, 8.4, 1.6], [8.4, 7.2, 1.3], [-10.0, -2.0, 1.4], [9.6, -6.0, 1.5]]) m.sphere('drift', r, [x, .3, z], [1.9, .45, 1.4], 8);
  for (const [x, z, s] of [[-5.0, 10.4, 91], [5.2, 10.6, 92], [10.4, 3.5, 93]]) rock(m, 'rock', { radius: .5, seed: s, squash: [1.4, .8, 1.1], rough: .25, detail: 1 }, [x, .25, z]);
  return m;
}

function colossalSeatedKing() {
  const m = new Model('colossal_seated_king', { stone: mat('#c9b78a', .93), stone2: mat('#b3a275', .93), dark: mat('#3a3225', .95), band: mat('#d3c397', .93), moss: mat('#6a7a4a', .95), gold: mat('#d3a62e', .45, .6), crack: mat('#2a241a', .95) });
  m.stairs('stone2', { width: 8, steps: 5, rise: .3, run: .6 }, [0, 0, 5.3]); m.box('stone2', [9.6, 1.5, 9.4], [0, .75, 0]);
  m.box('stone', [8.4, 2.6, 7.0], [0, 2.8, -.4]); m.box('stone2', [8.6, .3, 7.2], [0, 4.25, -.4]); m.box('stone', [8.4, 7.0, 1.2], [0, 7.5, -3.6]);
  for (const s of [-1, 1]) { m.box('stone', [2.4, 2.4, 3.4], [s * 2.1, 5.5, 1.9]); m.box('stone', [1.8, 3.4, 1.8], [s * 2.1, 2.9, 3.6]); m.box('band', [2.0, .5, 2.4], [s * 2.1, .95 + 1.5, 4.0]); m.box('stone2', [1.6, .3, 2.2], [s * 2.1, 1.65, 4.2]); }
  m.box('stone', [4.6, 5.2, 2.8], [0, 7.2, -.8]); m.box('band', [4.8, .4, 3.0], [0, 9.9, -.8]);
  for (const s of [-1, 1]) { m.box('stone', [1.3, 3.8, 1.3], [s * 3.1, 7.4, -.7]); m.box('stone', [1.3, 1.2, 2.4], [s * 3.1, 5.8, .9]); m.box('band', [1.1, 1.0, 1.1], [s * 3.1, 5.8, 2.1]); }
  m.box('stone', [1.4, 1.2, 1.4], [0, 10.4, -.8]); m.sphere('stone', 1.7, [0, 11.9, -.5], [1.0, 1.15, 1.0], 18);
  frustum(m, 'band', [2.5, 1.2, 2.0, 1.4, 2.6], [0, 11.2, -1.2]); m.box('gold', [1.6, .18, .12], [0, 12.0, .95]); m.box('stone2', [.5, .7, .4], [0, 11.6, .95]);
  for (const s of [-1, 1]) { m.box('crack', [.5, 3.6, .08], [s * 2.6, 4.1, 3.4]); m.box('dark', [.35, .25, .12], [s * .55, 12.2, 1.1]); }
  for (const [x, y, z, r] of [[-3.6, 4.6, 3.6, .7], [3.4, 5.2, 3.2, .6], [-1.8, 9.6, 1.4, .5]]) m.sphere('moss', r, [x, y, z], [1.5, .4, 1.1], 7);
  return m;
}

// @@END_FUNCTIONS

export const WORLD5_MODELS = [
  { build: sawtoothFactory, approach: true, role: 'building', label: 'ノコギリ屋根の煉瓦工場', description: '赤茶の煉瓦の壁に五つののこぎり屋根と北向きの天窓、前面の大きな緑の搬入扉、左前の事務所棟、後ろに縞の入った高い煙突と外壁の配管を持つ工場。内部は通行不可。搬入口側の正面は+Z。', aliases: ['ノコギリ屋根の工場', '煉瓦の工場', '製造工場', '町工場', 'sawtooth factory', 'brick factory'], family: 'sawtooth-factory', category: 'building', tags: ['工業', '工場', '煙突', '町外れ', '産業', '煉瓦'], sampleRequests: ['煙突とノコギリ屋根のある煉瓦の工場が並ぶ工業地帯', '町外れの古い製造工場の前に搬入のトラックが止まる'] },
  { build: coalPowerPlant, approach: true, role: 'building', label: '冷却塔と煙突のある火力発電所', description: 'タービン棟と背の高いボイラー棟、赤白に塗り分けた二本の煙突、裏に立つ湾曲した冷却塔と白い蒸気、前庭に並ぶ三基の変圧器を持つ発電所。内部は通行不可。変圧器の並ぶ正面は+Z。', aliases: ['火力発電所', '発電所', '冷却塔のある発電所', '石炭火力発電所', 'power plant', 'thermal power station'], family: 'power-plant', category: 'building', tags: ['工業', '発電', '電力', '煙突', 'インフラ', '近代'], sampleRequests: ['海沿いの工業地帯に冷却塔と煙突のある火力発電所を建てる', '町の電力をまかなう石炭火力の発電所がそびえる'] },
  { build: cityHotel, approach: true, role: 'building', label: '七階建ての都市ホテル', description: '石張りの低層部にガラスの玄関と車寄せの庇、その上に七層のバルコニー付きの客室棟と屋上の光る看板、玄関前に並ぶ旗竿を持つホテル。内部は通行不可。玄関側の正面は+Z。', aliases: ['都市ホテル', 'シティホテル', '七階建てのホテル', '高級ホテル', 'city hotel', 'grand hotel'], family: 'city-hotel', category: 'building', tags: ['都会', '宿泊', '観光', '街', '現代', 'ホテル'], sampleRequests: ['駅前の通りにシティホテルと商店が並ぶ繁華街', '観光地の港町に七階建てのホテルが一棟そびえる'] },
  { build: grandTheatre, approach: true, role: 'building', label: '円柱と大屋根の劇場', description: '広い石段と四本の円柱、三角破風の玄関、電球の並ぶ庇と三枚の上演ポスター、後ろに高く立つ舞台の煉瓦の塔を持つ古典様式の劇場。内部は通行不可。石段のある正面は+Z。', aliases: ['劇場', '古い劇場', '歌劇場', 'オペラ劇場', 'grand theatre', 'opera house'], family: 'grand-theatre', category: 'building', tags: ['文化', '街', '芸術', '古典', '都会', '娯楽'], sampleRequests: ['広場の正面に古い劇場が建ち、夜は庇の電球が灯る', '歌劇場のある文化地区を歩いて巡る'] },
  { build: fireStation, approach: true, role: 'building', label: '赤煉瓦の消防署', description: '赤煉瓦の壁に三つのアーチ形の大きな白い車庫扉、屋根の上の赤い標識灯、右に高い訓練塔、前の消火栓と旗竿を持つ消防署。内部は通行不可。車庫扉側の正面は+Z。', aliases: ['消防署', '赤煉瓦の消防署', '消防署の建物', '消防団の詰所', 'fire station', 'firehouse'], family: 'fire-station', category: 'building', tags: ['街', '消防', '公共施設', '緊急', '救助', '都会'], sampleRequests: ['町の中心に赤煉瓦の消防署と消防車が待機している', '消防署の前の通りで火事の知らせを待つ'] },
  { build: policeStation, approach: true, role: 'building', label: '青い灯の警察署', description: '灰白の三階建てに青い帯、円柱の玄関庇、両脇に青く光る標識灯、旗竿と植え込みを持つ警察署。内部は通行不可。玄関側の正面は+Z。', aliases: ['警察署', '青い灯の警察署', '交番のある警察署', '所轄の警察署', 'police station', 'precinct'], family: 'police-station', category: 'building', tags: ['街', '警察', '公共施設', '治安', '都会', '事件'], sampleRequests: ['警察署の前に白黒のパトカーが並ぶ街角', '青い灯のともる警察署に向かう通りを作る'] },
  { build: postOffice, approach: true, role: 'building', label: '赤い屋根の郵便局', description: '煉瓦の壁と赤い寄棟屋根、赤い看板と丸い郵便マーク、窓口と入口、脇の赤いポストを持つ小さな郵便局。内部は通行不可。入口側の正面は+Z。', aliases: ['郵便局', '町の郵便局', '赤い屋根の郵便局', '小さな郵便局', 'post office', 'village post office'], family: 'post-office', category: 'building', tags: ['街', '郵便', '公共施設', '村', '手紙', '田舎'], sampleRequests: ['村の広場に小さな郵便局と雑貨屋が並ぶ', '郵便局で手紙を出してから宿へ向かう町'] },
  { build: elevatedStation, approach: true, role: 'building', label: '高架線路の上の駅', description: '煉瓦のアーチ橋脚が並ぶ高架の上に二本の線路と緑の屋根のホーム、左端に切符売り場の煉瓦の駅舎を持つ高架駅。内部は通行不可。ホーム側の正面は+Z。', aliases: ['高架駅', '高架の駅', '煉瓦の高架駅', '高架線路の駅', 'elevated station', 'viaduct station'], family: 'elevated-station', category: 'building', tags: ['鉄道', '駅', '街', '都会', '交通', '古い街'], sampleRequests: ['街の中を高架の駅と線路が横切り、その下を道が通る', '煉瓦の高架駅から電車に乗る古い都会'] },
  { build: woodenChapel, approach: true, role: 'building', label: '白い板張りの木造礼拝堂', description: '白い下見板張りの身廊に灰色の切妻屋根、正面の鐘楼と四角い尖塔、アーチの入口と窓、頂部の金の十字を持つ小さな礼拝堂。内部は通行不可。入口側の正面は+Z。', aliases: ['木造礼拝堂', '木造の礼拝堂', '白い小さな教会', '田舎の礼拝堂', 'wooden chapel', 'country chapel'], family: 'wooden-chapel', category: 'building', tags: ['田舎', '教会', '礼拝', '村', '西洋', '素朴'], sampleRequests: ['丘の上の村に白い木造の礼拝堂が建っている', '田舎の礼拝堂の前で結婚式が開かれる'] },
  { build: templeHondo, approach: true, role: 'building', label: '朱の柱の寺院の本堂', description: '石の基壇と階段の上に、朱の柱と格子戸の大きな入母屋の黒瓦屋根の堂、正面の唐破風、両脇の石灯籠と吊り灯籠を持つ寺院の本堂。内部は通行不可。参道側の正面は+Z。', aliases: ['寺院の本堂', '本堂', '寺の本堂', '仏堂', 'temple main hall', 'buddhist hall'], family: 'temple-hondo', category: 'building', tags: ['寺', '和風', '参道', '仏教', '京都', '歴史'], sampleRequests: ['参道の奥に朱の柱の寺院の本堂がそびえる', '山門をくぐると石灯籠の先に本堂が見える寺'] },
  { build: domeHabitat, approach: true, role: 'building', label: 'ドーム型の居住モジュール', description: '白い半球のドームに青い窓帯と補強の輪、前と右に伸びるエアロック通路、背後の太陽光パネルとアンテナを持つSFの居住施設。内部は通行不可。主入口の正面は+Z。', aliases: ['ドーム型居住モジュール', '居住ドーム', '宇宙基地のドーム', 'SFのドーム', 'habitat dome', 'colony dome'], family: 'dome-habitat', category: 'building', tags: ['SF', '宇宙', '基地', '未来', '火星', '研究'], sampleRequests: ['火星の荒野に白い居住ドームが点在する基地', '宇宙植民地のドーム型居住施設をエアロックでつなぐ'] },
  { build: fantasyTowerHouse, approach: true, role: 'building', label: '傾いた魔法使いの塔の家', description: '四層が少しずつねじれて積み上がった漆喰と木骨の塔に、ゆがんだ紫の円錐屋根、張り出したバルコニー、丸い扉と吊りランタン、石積みの煙突を持つファンタジーの家。内部は通行不可。扉側の正面は+Z。', aliases: ['魔法使いの塔の家', '傾いた塔の家', 'ファンタジーの塔の家', '魔法使いの家', 'wizard tower house', 'crooked tower'], family: 'wizard-tower-house', category: 'building', tags: ['ファンタジー', '魔法', '中世', '塔', '童話', '森'], sampleRequests: ['森の奥に傾いた魔法使いの塔の家がぽつんと建っている', 'ファンタジーの村に魔法使いの家と酒場がある'] },
  { build: marketHall, approach: true, role: 'building', label: '屋台の並ぶ木組みの市場', description: '二十メートルの切妻屋根を木の柱で支えた吹き抜けの市場で、色とりどりの日よけの屋台と果物の箱、吊りランタンが並ぶ。内部は通行不可。市場の広い面の正面は+Z。', aliases: ['木組みの市場', '屋根付き市場', '屋台の並ぶ市場', '市場の建物', 'market hall', 'covered market'], family: 'market-hall', category: 'building', tags: ['市場', '街', '商店', '屋台', '中世', '賑わい'], sampleRequests: ['広場に屋根付きの市場があり、果物の屋台が並んでいる', '活気ある木組みの市場の建物で買い物をする町'] },
  { build: umeBlossom, role: 'tree', label: '白い花が咲く梅の木', description: 'ねじれた太い幹から曲がった枝が伸び、枝先に小さな白と淡い桃色の花が点々と咲き、足元に花びらが散る早春の梅の木。', aliases: ['梅の木', '白梅', '梅の花', '梅林の木', 'ume tree', 'plum blossom tree'], family: 'ume-tree', category: 'tree', tags: ['春', '庭園', '和風', '早春', '花見', '梅'], sampleRequests: ['早春の庭に白梅が咲いている', '梅の木の下で花見をする和風の庭園'] },
  { build: redPine, role: 'tree', label: '赤い幹の赤松', description: '赤橙色のうろこ状の幹が緩く曲がって伸び、枝先に平たく広がる濃い緑の針葉の塊を載せた日本の赤松。', aliases: ['赤松', 'アカマツ', '赤い幹の松', '日本の赤松', 'japanese red pine', 'red pine'], family: 'red-pine', category: 'tree', tags: ['里山', '海岸', '和風', '山', '松林', '自然'], sampleRequests: ['海沿いの丘に赤松が立ち並ぶ', '山里の古道に曲がった赤松が一本ある'] },
  { build: youngGinkgo, role: 'tree', label: '支柱のあるイチョウの若木', description: '細い幹に支柱と結び紐を添え、黄緑の扇形の葉の塊をまばらに付けた、植えたばかりのイチョウの若木。', aliases: ['イチョウの若木', '銀杏の若木', '若いイチョウ', 'イチョウの苗木', 'young ginkgo', 'ginkgo sapling'], family: 'ginkgo-sapling', category: 'tree', tags: ['街路', '公園', '秋', '植樹', '学校', '新しい街'], sampleRequests: ['街路に植えたばかりのイチョウの若木が並ぶ', '学校の校庭にイチョウの若木を植える'] },
  { build: giantCedar, role: 'tree', label: '注連縄を巻いた巨大な杉', description: '根が張り出した太い幹に注連縄と白い紙垂を巻き、濃い緑の円錐の枝葉が段々に重なって高くそびえる神社の巨大な杉。', aliases: ['巨大な杉', '御神木の杉', '杉の大木', '神社の神木', 'giant cedar', 'sacred cedar'], family: 'giant-cedar', category: 'tree', tags: ['神社', '御神木', '森', '和風', '巨木', '山'], sampleRequests: ['神社の境内に注連縄を巻いた御神木の杉がそびえる', '山奥の古い社に巨大な杉の大木がある'] },
  { build: persimmonTree, role: 'tree', label: '実のなる柿の木', description: '低い幹から枝を広げ、緑の葉の塊のあいだに橙色の丸い実がたくさん付き、足元にも実が落ちた柿の木。', aliases: ['柿の木', '柿の実のなる木', 'たわわに実った柿の木', '秋の柿の木', 'persimmon tree', 'kaki tree'], family: 'persimmon-tree', category: 'tree', tags: ['秋', '農村', '田舎', '果樹', '庭', '和風'], sampleRequests: ['秋の農村の庭先に実のなる柿の木がある', '縁側の前に柿の木が立つ古民家'] },
  { build: bananaPlant, role: 'tree', label: '大きな葉と房のバナナの木', description: '淡い緑の太い偽茎が三本立ち、長い大きな葉が弧を描いて広がり、黄緑と黄色の実の房と紫の花芽が垂れるバナナの木。', aliases: ['バナナの木', 'バナナの株', '南国のバナナ', 'バナナ畑の木', 'banana tree', 'banana plant'], family: 'banana-plant', category: 'tree', tags: ['南国', '熱帯', '果樹', '農園', 'ジャングル', '島'], sampleRequests: ['南国の集落の庭にバナナの木が茂っている', '熱帯の村のバナナの株の間を抜ける小道'] },
  { build: sagoCycad, role: 'tree', label: '硬い羽状の葉のソテツ', description: '丸い鱗状の短い幹の先から、硬い濃い緑の細かい羽状の葉が放射状に広がり、中心に橙色の実の房を付けたソテツ。', aliases: ['ソテツ', '蘇鉄', '南国のソテツ', '海辺のソテツ', 'sago cycad', 'cycad'], family: 'sago-cycad', category: 'tree', tags: ['南国', '海辺', '庭', '琉球', '熱帯', '古代'], sampleRequests: ['南国の海辺の庭にソテツが植えられている', '蘇鉄の並ぶ琉球風の屋敷'] },
  { build: saguaroGrove, role: 'tree', label: '腕を伸ばした大型のサボテン', description: '縦のひだのある太い柱のサボテンが三本、腕を曲げて高く立ち、先に白い花を付けた砂地の群生。', aliases: ['大型のサボテン', 'サボテンの林', '柱サボテン', 'ベンケイチュウ', 'saguaro cactus', 'giant cactus'], family: 'saguaro-cactus', category: 'tree', tags: ['砂漠', '荒野', '西部', '乾燥', '自然', '南米'], sampleRequests: ['砂漠の荒野に大型のサボテンが何本も立っている', '西部劇の乾いた谷に柱サボテンが並ぶ'] },
  { build: frozenDeadTree, role: 'tree', label: '霜に覆われた枯れ木', description: '黒ずんだ幹から先は氷の青白い色に覆われた枝が何本も伸び、枝の上に雪が載り、氷柱が垂れ、足元に雪溜まりがある枯れ木。', aliases: ['凍った枯れ木', '霜の降りた枯れ木', '氷の枯れ木', '凍りついた木', 'frozen dead tree', 'frosted tree'], family: 'frozen-dead-tree', category: 'tree', tags: ['冬', '雪', '極地', '氷', '枯れ', '荒野'], sampleRequests: ['極寒の雪原に凍った枯れ木が点在する', '氷の湖のほとりに霜の降りた枯れ木が立つ'] },
  { build: weepingCherry, role: 'tree', label: '枝垂れる桜', description: '太い幹の上から、淡い桃色の花の房をつけた細い枝が滝のように地面近くまで垂れ下がる枝垂れ桜。', aliases: ['枝垂れ桜', 'しだれ桜', '垂れ桜', '枝垂桜', 'weeping cherry', 'shidare sakura'], family: 'weeping-cherry', category: 'tree', tags: ['春', '花見', '和風', '寺', '城跡', '桜'], sampleRequests: ['古い城跡の庭に枝垂れ桜が満開', '春の寺の境内にしだれ桜が一本ある'] },
  { build: rapeseedField, role: 'plant', label: '菜の花の咲く畑の一角', description: '土の畝に、細い茎の先へ黄色い小さな花を房にして付けた菜の花が八株ほど立つ春の畑。', aliases: ['菜の花', '菜の花畑', '菜種の花', '菜の花の畝', 'rapeseed field', 'canola flowers'], family: 'rapeseed', category: 'plant', tags: ['春', '農村', '花畑', '田舎', '黄色', '河川敷'], sampleRequests: ['春の河川敷に菜の花畑が広がる', '菜の花の咲く畑の脇を通る田舎道'] },
  { build: redSpiderLily, role: 'plant', label: '赤い彼岸花の群れ', description: '葉のない細い茎の先に、反り返った赤い細い花びらと長い雄しべを広げた彼岸花が九本立つ。', aliases: ['彼岸花', '曼珠沙華', 'ヒガンバナ', '赤い彼岸花', 'red spider lily', 'higanbana'], family: 'spider-lily', category: 'plant', tags: ['秋', '田んぼ', '里山', '赤', '農村', '花'], sampleRequests: ['秋の田んぼのあぜ道に彼岸花が咲く', '曼珠沙華の赤が続く里山'] },
  { build: tulipField, role: 'plant', label: '色とりどりのチューリップ畑', description: '土の花壇に、赤・黄・桃・白のカップ形の花を付けたチューリップが三列に並ぶ春の花畑。', aliases: ['チューリップ畑', 'チューリップの花壇', 'チューリップの花', 'チューリップ', 'tulip field', 'tulip bed'], family: 'tulip', category: 'plant', tags: ['春', '花畑', '公園', '花壇', 'オランダ', '花'], sampleRequests: ['春の公園にチューリップ畑が広がる', '色とりどりのチューリップの花壇がある広場'] },
  { build: lavenderPatch, role: 'plant', label: '紫の穂が並ぶラベンダー畑', description: '丸い灰緑の株から、紫と薄紫の細い穂が何本も立ち上がる、三つの株のラベンダーの畝。', aliases: ['ラベンダー畑', 'ラベンダー', 'ラベンダーの株', '紫の花畑', 'lavender field', 'lavender patch'], family: 'lavender', category: 'plant', tags: ['夏', '高原', '花畑', '紫', '農園', '香り'], sampleRequests: ['高原のラベンダー畑を歩く', '夏の丘にラベンダーが咲き誇る農園'] },
  { build: cornStalks, role: 'plant', label: '実を付けたトウモロコシの株', description: '高く伸びた茎に長く垂れる葉と黄緑の実、先に穂を付けたトウモロコシが六本立つ畑の一角。', aliases: ['トウモロコシ畑', 'トウモロコシ', 'とうもろこし', 'とうもろこし畑', 'corn field', 'corn stalks'], family: 'corn', category: 'plant', tags: ['夏', '農村', '畑', '田舎', '農業', '作物'], sampleRequests: ['夏の農場にトウモロコシ畑が広がる', 'とうもろこし畑の中の細い道'] },
  { build: daikonField, role: 'plant', label: '大根の葉が並ぶ畝', description: '土の畝に白い大根の根が頭を出し、濃い緑の大きな葉を広げた大根が二列に並ぶ冬の畑。', aliases: ['大根畑', '大根', '大根の畝', '冬の大根畑', 'daikon field', 'radish field'], family: 'daikon', category: 'plant', tags: ['冬', '農村', '畑', '野菜', '田舎', '和風'], sampleRequests: ['冬の農村の大根畑で収穫が行われている', '畑の畝に大根の葉が並ぶ田舎'] },
  { build: mossCarpet, role: 'plant', label: '苔むした地面の一角', description: '濃淡の緑の苔が地面一面を平らに覆い、小さな岩と白いキノコが点々とのぞく苔の絨毯。', aliases: ['苔の絨毯', '苔むした地面', '苔のじゅうたん', '苔庭', 'moss carpet', 'moss patch'], family: 'moss-carpet', category: 'plant', tags: ['庭園', '和風', '京都', '寺', '森', '湿地'], sampleRequests: ['雨上がりの古寺の境内は一面の苔の絨毯', '苔庭の石の間を歩く京都風の庭'] },
  { build: ivyWall, role: 'plant', label: '蔦の絡まる石の壁', description: '石積みの低い壁の面に濃淡の緑の蔦が這い、上から細い蔓が垂れ下がる、蔦の絡まる壁。', aliases: ['蔦の壁', 'ツタの絡まる壁', '蔦の絡まる石壁', '蔦に覆われた壁', 'ivy wall', 'ivy covered wall'], family: 'ivy-wall', category: 'plant', tags: ['洋館', '庭', '古い街', '壁', '中世', '廃墟'], sampleRequests: ['古い洋館の庭に蔦の絡まる石の壁がある', '蔦に覆われた壁が続く中世の路地'] },
  { build: giantFernClump, role: 'plant', label: '巨大なシダの群れ', description: '四つの株から、羽状に細かく切れ込んだ濃い緑の大きな葉が放射状に弧を描いて重なり合うシダの茂み。', aliases: ['巨大なシダの群れ', 'シダの茂み', 'シダの群生', '大きなシダの茂み', 'giant fern clump', 'fern thicket'], family: 'giant-fern-clump', category: 'plant', tags: ['森', 'ジャングル', '熱帯', '湿地', '原生林', '自然'], sampleRequests: ['薄暗い原生林の地面に巨大なシダの群れが茂る', 'ジャングルの湿地にシダの茂みが広がる'] },
  { build: caveMouthCliff, role: 'cliff', label: '洞窟の入口がある崖', description: '灰褐色の岩の層が積み重なった崖の中央に、暗い洞窟の入口が口を開け、天井に鍾乳石が垂れ、崖の上に草が載る岩壁。崖の入口側の正面は+Z。', aliases: ['洞窟の入口の崖', '洞窟のある崖', '洞窟の崖', '岩壁の洞窟', 'cave cliff', 'cave mouth'], family: 'cave-cliff', category: 'cliff', tags: ['洞窟', '山', '冒険', '岩場', '自然', '背景'], sampleRequests: ['山あいの崖に洞窟の入口があり、冒険者がそこへ向かう', '岩壁の洞窟に続く細い道'] },
  { build: chalkSeaCliff, role: 'cliff', label: '白い海の断崖', description: '白い石灰質の岩が垂直に切り立ち、水平の黒い火打石の帯と小さな岩棚、鳥が止まり、頂部に草が載る海辺の断崖。断崖の面の正面は+Z。', aliases: ['白亜の断崖', '海の断崖', '白い断崖', '海辺の崖', 'chalk cliff', 'sea cliff'], family: 'chalk-cliff', category: 'cliff', tags: ['海', '海岸', '断崖', 'ヨーロッパ', '白', '自然'], sampleRequests: ['海に落ちる白亜の断崖が続く海岸線', '断崖の上の草地から海を見下ろす'] },
  { build: basaltColumnCliff, role: 'cliff', label: '柱状節理の崖', description: '六角形の黒灰色の石柱が三列に並んで高さを違えて立ち並び、柱の上に苔と草が載り、足元に倒れた柱が転がる柱状節理の崖。崖の面の正面は+Z。', aliases: ['柱状節理の崖', '玄武岩の柱状節理', '六角柱の崖', '柱状節理', 'basalt columns', 'columnar basalt'], family: 'basalt-columns', category: 'cliff', tags: ['火山', '海岸', '地質', '自然', '観光', '岩場'], sampleRequests: ['海岸に柱状節理の崖が並ぶ名所', '火山のふもとの六角形の石柱の崖'] },
  { build: volcanoSlope, role: 'cliff', label: '溶岩の流れる火山の斜面', description: '黒い火山灰と焼け石が三段に重なって上る斜面の頂部に火口があり、赤橙に光る溶岩が三筋流れ下り、噴煙が上がる火山の斜面。火口に向かう斜面の正面は+Z。', aliases: ['火山の斜面', '火山の山肌', '溶岩の斜面', '噴火する火山', 'volcano slope', 'erupting volcano'], family: 'volcano-slope', category: 'cliff', tags: ['火山', '溶岩', '荒野', '地獄', '噴火', '背景'], sampleRequests: ['溶岩が流れる火山の斜面を登る', '噴火する火山の山肌が背景にそびえる荒野'] },
  { build: jointedSlabRock, role: 'rock', label: '板状に割れた岩の積み', description: '平らな灰褐色の板状の岩が十数枚、少しずつずれて積み重なって立ち上がり、脇に低い板の積みと苔が付く板状節理の岩。', aliases: ['板状節理の岩', '板状の岩', '薄い層の岩', '板状に割れた岩', 'slab rock', 'jointed rock'], family: 'slab-rock', category: 'rock', tags: ['山', '渓谷', '荒野', '自然', '地層', '岩場'], sampleRequests: ['渓谷の岸に板状節理の岩が積み重なっている', '荒野の板状の岩が立ち並ぶ谷'] },
  { build: stalactiteColumn, role: 'rock', label: '石灰岩の鍾乳石の柱', description: '床の岩から伸びる石筍と、天井の岩から垂れる鍾乳石が一本の淡黄色の柱でつながり、足元に水たまりがある洞窟の鍾乳石。', aliases: ['鍾乳石の柱', '洞窟の鍾乳石', '石筍と鍾乳石', '鍾乳洞の柱', 'stalactite column', 'cave pillar'], family: 'stalactite', category: 'rock', tags: ['洞窟', '鍾乳洞', '地下', '石灰岩', '冒険', '暗がり'], sampleRequests: ['鍾乳洞の奥に石灰岩の鍾乳石の柱が立つ', '洞窟の地底湖のほとりの鍾乳石'] },
  { build: stoneCairn, role: 'rock', label: '積み上げた石塚', description: '大小の石を円錐形に何段も積み上げ、頂に細長い石と小さな赤い旗を立てた登山道の石塚。', aliases: ['石塚', '積み石の塚', 'ケルン', '登山道の石積み', 'stone cairn', 'cairn'], family: 'stone-cairn', category: 'rock', tags: ['山', '登山', '峠', '道しるべ', '高原', '自然'], sampleRequests: ['峠の登山道に道しるべの石塚がある', '山頂近くのケルンの先に尾根が続く'] },
  { build: gardenStoneTrio, role: 'rock', label: '三つ組みの庭石と白砂', description: '高い石・中くらいの石・低い石の三つを組み、足元に苔を添えて、熊手で引いた同心円の白砂の敷地に置いた日本庭園の石組み。', aliases: ['三石組みの庭石', '庭石の石組み', '枯山水の石', '白砂の庭石', 'garden stones', 'zen garden rocks'], family: 'garden-stones', category: 'rock', tags: ['庭園', '和風', '枯山水', '寺', '京都', '静寂'], sampleRequests: ['禅寺の枯山水に三石組みの庭石を置く', '白砂と庭石のある京都の庭'] },
  { build: glacialErratic, role: 'rock', label: '氷の台に載る氷河の岩', description: '青白い氷の台座の上に灰色の花崗岩の大きな岩が載り、氷が解けて水たまりができ、氷柱が垂れ、岩の上に雪が積もる氷河の迷子石。', aliases: ['氷河の迷子石', '氷河の岩', '氷の上の岩', '溶けた氷河の岩', 'glacial erratic', 'glacier boulder'], family: 'glacial-erratic', category: 'rock', tags: ['氷河', '雪山', '極地', '冬', '氷', '高山'], sampleRequests: ['氷河のふちに氷の台に載った大きな岩がある', '雪山の氷が解けた谷に氷河の岩が転がる'] },
  { build: excavator, role: 'vehicle', label: '黄色い油圧ショベル', description: '黄色い車体が二本のクローラーの上で旋回し、左前の透明な運転台、後ろの重い錘、二つに折れた腕の先にバケットを付けた油圧ショベル。前方は+Z（腕の伸びる側）。', aliases: ['パワーショベル', '油圧ショベル', 'ショベルカー', 'ユンボ', 'excavator', 'backhoe'], family: 'excavator', category: 'vehicle', tags: ['工事', '建設', '重機', '土木', '現場', '掘削'], sampleRequests: ['工事現場でパワーショベルが土を掘っている', '道路工事の現場にショベルカーとダンプカーが並ぶ'] },
  { build: dumpTruck, role: 'vehicle', label: '橙色の荷台のダンプカー', description: '黄色い運転台に橙色の大きな箱形の荷台、六つの大きな車輪、荷台を持ち上げる油圧の腕を持つダンプカー。前方は+Z。', aliases: ['ダンプカー', 'ダンプトラック', '土砂運搬車', '砂利運搬のダンプ', 'dump truck', 'tipper truck'], family: 'dump-truck', category: 'vehicle', tags: ['工事', '建設', '採石場', '重機', '運搬', '鉱山'], sampleRequests: ['採石場でダンプカーが土砂を運ぶ', '工事現場の入口にダンプトラックが止まる'] },
  { build: fireEngine, role: 'vehicle', label: '梯子を載せた赤い消防車', description: '赤い車体の運転台と大きな機材箱、屋根に載せた長い梯子と回転台、青と赤の警光灯、白い帯を持つ消防車。前方は+Z。', aliases: ['消防車', 'はしご付き消防車', '消防ポンプ車', '赤い消防車', 'fire engine', 'fire truck'], family: 'fire-engine', category: 'vehicle', tags: ['消防', '緊急', '街', '救助', '火事', '公共'], sampleRequests: ['火事の現場に消防車が駆けつける', '消防署の前にはしご付き消防車が待機している'] },
  { build: taxiCab, role: 'vehicle', label: '屋根の行灯付きの黄色いタクシー', description: '黄色い箱型のセダンの屋根に光る行灯を載せ、黒い窓枠、前後の灯火、四つの車輪を持つタクシー。前方は+Z。', aliases: ['タクシー', '黄色いタクシー', '町のタクシー', '行灯付きのタクシー', 'taxi cab', 'taxi'], family: 'taxi-cab', category: 'vehicle', tags: ['街', '都会', '交通', '駅前', '夜', '乗用車'], sampleRequests: ['駅前のロータリーにタクシーが並ぶ', '夜の繁華街を走る黄色いタクシー'] },
  { build: hotAirBalloon, role: 'vehicle', label: '縞模様の熱気球', description: '赤・白・青の横縞の大きな球状の気球を柳細工のかごの上に浮かべ、かごの上の燃焼器、気球とかごを結ぶ綱と地面の杭、砂袋を持つ係留された熱気球。前方は+Z。', aliases: ['熱気球', '気球', 'バルーン', '観光気球', 'hot air balloon', 'balloon'], family: 'hot-air-balloon', category: 'vehicle', tags: ['空', '祭り', '観光', '草原', '冒険', '朝'], sampleRequests: ['祭りの広場に熱気球が係留されている', '草原から熱気球が飛び立つ朝'] },
  { build: steamLocomotive, role: 'vehicle', label: '石炭の炭水車を連ねた蒸気機関車', description: '黒い円筒の缶と先の広がった煙突、大きな動輪と連結棒、運転台、前の排障器と前照灯、後ろに石炭を積んだ炭水車を連ねた蒸気機関車。前方は+Z。', aliases: ['蒸気機関車', '蒸気機関車と炭水車', '古い汽車', 'steam locomotive', 'steam engine', 'steam train'], family: 'steam-locomotive', category: 'vehicle', tags: ['鉄道', '古い街', '蒸気', '駅', '産業革命', '旅'], sampleRequests: ['古い駅に蒸気機関車が停まっている', '山あいの鉄道を蒸気機関車が走る'] },
  { build: miniSubmarine, role: 'vehicle', label: '黄色い小型潜水艇', description: '黄色い楕円の船体に前の大きな透明な窓、上の司令塔と丸窓、左右の推進器と後ろのプロペラ、青い台座を持つ小型の潜水艇。前方は+Z。', aliases: ['潜水艇', '小型潜水艇', '深海探査艇', '潜水調査船', 'submersible', 'mini submarine'], family: 'mini-submarine', category: 'vehicle', tags: ['海', '深海', '調査', '港', 'SF', '探検'], sampleRequests: ['深海探査の基地に黄色い潜水艇が置かれている', '港の桟橋に潜水調査船が整備されている'] },
  { build: sailingYacht, role: 'vehicle', label: '白い帆走ヨット', description: '白い船体に青い帯、船室と二枚の三角の帆、高い帆柱と張り綱、ひと組の台に載せた帆走ヨット。前方は+Z（船首）。', aliases: ['ヨット', '帆走ヨット', 'セーリングヨット', '帆付きのヨット', 'sailing yacht', 'sailboat'], family: 'sailing-yacht', category: 'vehicle', tags: ['海', 'マリーナ', '港', 'リゾート', '帆船', '湾'], sampleRequests: ['港のマリーナに白いヨットが係留されている', '湾の入口でヨットが帆を広げている'] },
  { build: horseWagon, role: 'vehicle', label: '幌付きの荷馬車と馬', description: '茶色の馬が二本の長柄を引き、後ろの木の荷台に白い幌と樽を載せた幌馬車。大きな後輪と小さな前輪を持つ。前方は+Z（馬の向く側）。', aliases: ['幌馬車', '馬が引く荷馬車', '馬付きの荷馬車', '馬車と馬', 'horse wagon', 'covered wagon'], family: 'horse-wagon', category: 'vehicle', tags: ['西部', '中世', '街道', '農村', '馬', '旅'], sampleRequests: ['西部の街道を幌馬車が走る', '市場の脇に馬が引く荷馬車が止まっている'] },
  { build: wreckedCar, role: 'cover', label: '焼け焦げた廃車の遮蔽', description: '錆びた茶色の車体が窓ガラスと車輪を失い、ボンネットが跳ね上がり、ブロックの上に載った焼け焦げた廃車。横に並べて遮蔽物にできる。正面は+Z。', aliases: ['廃車の遮蔽', '焼け焦げた廃車', '錆びた廃車', '壊れた車の遮蔽', 'wrecked car', 'burnt-out car'], family: 'wrecked-car', category: 'cover', tags: ['戦場', '廃墟', '荒野', '遮蔽', '廃車', '事故'], sampleRequests: ['荒廃した市街戦の通りに廃車の遮蔽物が並ぶ', '錆びた廃車が置かれた廃墟の道路'] },
  { build: crateStack, role: 'cover', label: '積み上げた木箱の山', description: '木の箱を二段三段に積み、帯鉄と樽、上に緑の防水布を載せた倉庫や港の荷。正面は+Z。', aliases: ['木箱の山', '積み上げた木箱', '木箱の積み荷', '荷物の山', 'crate pile', 'stacked crates'], family: 'crate-stack', category: 'cover', tags: ['港', '倉庫', '遮蔽', '市場', '荷', '物流'], sampleRequests: ['港の倉庫の前に木箱の山が積まれている', '市場の裏に木箱を積み上げた荷置き場'] },
  { build: earthRampart, role: 'cover', label: '丸太で土留めした土塁', description: '台形に盛った土の堤の前面を丸太の杭で土留めし、上に草と鋭い杭を並べた、長さ四メートルの土塁の一区画。正面は+Z。', aliases: ['土塁', '土の堤', '丸太の土塁', '野戦の土塁', 'earth rampart', 'earthwork'], family: 'earth-rampart', category: 'cover', tags: ['戦場', '砦', '防御', '城', '野営', '遮蔽'], sampleRequests: ['峠の砦の前に土塁を巡らせる', '野営地の周りに丸太を打った土塁が続く'] },
  { build: stoneDefenseWall, role: 'barrier', label: '石積みの防壁', description: '切り石を五段に積み、上に四つの銃眼を付けた長さ四メートルの石の防壁の一区画。連ねて並べられる。正面は+Z。', aliases: ['石の防壁', '石積みの防壁', '石の城壁', '城壁の一区画', 'stone defense wall', 'castle wall segment'], family: 'stone-defense-wall', category: 'barrier', tags: ['城', '中世', '要塞', '砦', '壁', '境界'], sampleRequests: ['城の外周に石の防壁が連なる', '中世の要塞を囲む石積みの城壁'] },
  { build: stoneDefenseWallCorner, role: 'barrier', label: '石積みの防壁の角', description: '石積みの防壁が直角に曲がる角の一区画で、角の太い石柱と二方向の銃眼を持つ。他の石の防壁とつなげる。正面は+Z。', aliases: ['石の防壁の角', '城壁の角', '防壁のコーナー', '城壁の曲がり角', 'stone wall corner', 'castle wall corner'], family: 'stone-defense-wall-corner', category: 'barrier', tags: ['城', '中世', '要塞', '角', '壁', '境界'], sampleRequests: ['城壁の角を曲がると見張りの塔が見える', '石の防壁の角でL字に囲った砦'] },
  { build: razorWireFence, role: 'barrier', label: '鉄条網の柵', description: '木のX形の脚で支えた三本の杭に、二巻きの渦巻き状の有刺鉄線と横線を張った長さ四メートルの鉄条網の一区画。連ねて並べられる。正面は+Z。', aliases: ['鉄条網', '有刺鉄線の柵', '鉄条網の柵', '有刺鉄線', 'barbed wire fence', 'razor wire'], family: 'razor-wire', category: 'barrier', tags: ['戦場', '軍事', '境界', '国境', '防御', '収容所'], sampleRequests: ['国境の検問所の脇に鉄条網が続く', '戦場の塹壕の前に有刺鉄線の柵を巡らせる'] },
  { build: ruinedLighthouse, role: 'landmark', label: '崩れかけた灯台の廃墟', description: '岩の上に、上部が崩れた白い石積みの塔、錆びた灯室の骨組み、窓と入口の暗い穴、蔦と崩れた番人の家の壁が残る廃墟の灯台。入口側の正面は+Z。', aliases: ['灯台の廃墟', '崩れた灯台', '古い灯台の廃墟', '朽ちた灯台', 'ruined lighthouse', 'abandoned lighthouse'], family: 'ruined-lighthouse', category: 'landmark', tags: ['海', '廃墟', '岬', '荒廃', '古い', '冒険'], sampleRequests: ['岬の先に崩れかけた灯台の廃墟が立つ', '荒れた海岸の古い灯台の廃墟を探索する'] },
  { build: stoneBellTower, role: 'landmark', label: '銅葺きの石造りの鐘楼', description: '四角い石の塔に帯と細い窓、上の鐘のアーチの開口、緑青の銅屋根と金の十字、足元の石段を持つ独立した鐘楼。入口側の正面は+Z。', aliases: ['石造りの鐘楼', '鐘楼', '石の鐘楼', '古い鐘楼', 'stone bell tower', 'campanile'], family: 'bell-tower', category: 'landmark', tags: ['教会', '広場', 'ヨーロッパ', '古い街', '鐘', '街'], sampleRequests: ['広場の隅に石造りの鐘楼が立ち、時を告げる', '古い町の教会の脇に鐘楼がそびえる'] },
  { build: bulbWaterTower, role: 'landmark', label: '球形の水槽を載せた給水塔', description: '太い鉄筋コンクリートの柱の上に、青い帯を巻いた白い球形の水槽を載せ、頂部に赤い灯とはしごを持つ近代の給水塔。はしごのある正面は+Z。', aliases: ['球形の給水塔', '近代の給水塔', 'コンクリートの給水塔', 'タンク付きの塔', 'bulb water tower', 'spherical water tower'], family: 'bulb-water-tower', category: 'landmark', tags: ['街', '近代', '工業', 'インフラ', '住宅地', '団地'], sampleRequests: ['住宅団地の端に球形の水槽を載せた給水塔が立つ', '町外れの丘にコンクリートの給水塔がそびえる'] },
  { build: gothicSpire, role: 'landmark', label: '四つの小塔を持つゴシックの尖塔', description: '角に控え壁と四つの小塔を持つ石の塔の上に、時計のある八角の階と緑青の高い尖塔、金の十字を載せたゴシック様式の尖塔。入口側の正面は+Z。', aliases: ['ゴシックの尖塔', '教会の尖塔', '尖塔のある塔', '聖堂の尖塔', 'gothic spire', 'church spire'], family: 'gothic-spire', category: 'landmark', tags: ['教会', 'ゴシック', 'ヨーロッパ', '聖堂', '中世', '街'], sampleRequests: ['大聖堂の広場にゴシックの尖塔がそびえる', '街の中心に高い教会の尖塔が見える'] },
  { build: greatTorii, role: 'landmark', label: '朱塗りの大鳥居', description: '二本の太い朱の柱に黒い笠木と反った朱の島木を渡し、中央に額束を掛けた高さ十二メートルの大鳥居。参道側の正面は+Z。', aliases: ['大鳥居', '朱塗りの大鳥居', '大きな鳥居', '参道の大鳥居', 'great torii', 'large torii gate'], family: 'great-torii', category: 'landmark', tags: ['神社', '参道', '和風', '鳥居', '入口', '観光'], sampleRequests: ['海に向かって朱塗りの大鳥居が立つ参道', '神社の入口にそびえる大きな鳥居'] },
  { build: observationTower, role: 'landmark', label: '球形展望台の付いた展望塔', description: '円形の低い施設の上に細いコンクリートの柱が立ち、高い所に窓を巡らせた白い球形の展望台、頂部のアンテナと赤い灯を持つ展望タワー。入口側の正面は+Z。', aliases: ['展望タワー', '球形展望台の塔', '展望塔', '観光タワー', 'observation tower', 'sphere tower'], family: 'observation-tower', category: 'landmark', tags: ['街', '観光', '近代', '展望', '都会', '夜景'], sampleRequests: ['港町の高台に球形の展望台のある展望タワーが立つ', '観光地の街を一望できる展望塔'] },
  { build: desertPyramid, role: 'landmark', label: '砂漠の階段状ピラミッド', description: '十四段の細かい段で砂色の石を積み、頂に金色の冠石を載せ、前面に暗い入口と砂の吹き溜まりがある大きな四角錐のピラミッド。入口側の正面は+Z。', aliases: ['砂漠のピラミッド', 'ピラミッド', '古代のピラミッド', '砂のピラミッド', 'desert pyramid', 'pyramid'], family: 'pyramid', category: 'landmark', tags: ['砂漠', '古代', 'エジプト', '遺跡', '荒野', '観光'], sampleRequests: ['砂漠の遺跡の中央に巨大なピラミッドがそびえる', '古代の墓として築かれたピラミッドを探検する'] },
  { build: colossalSeatedKing, role: 'landmark', label: '古代の王の巨大な座像', description: '石段と基壇の上の玉座に、王が両手を膝に置いて座る風化した大きな石像で、頭に冠を載せ、苔と亀裂が付く。像の向く正面は+Z。', aliases: ['巨大な座像', '古代の王の像', '大きな石像', '巨像', 'colossal statue', 'seated colossus'], family: 'colossal-statue', category: 'landmark', tags: ['古代', '遺跡', '像', '砂漠', '神殿', 'ファンタジー'], sampleRequests: ['神殿の入口に古代の王の巨大な座像がそびえる', '遺跡の谷に風化した大きな石像が座っている'] },
  // @@END_SPECS
];
