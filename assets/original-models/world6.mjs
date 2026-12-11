// World pack 6: props (kitchen, shop, workshop, hospital, school, farm, tools, music, toys, festival, fantasy, SF, outdoor, plants) and paper (signs and notice boards).
// Own shapes from primitives; no external assets. Front faces +Z. Every spec carries sampleRequests (two Japanese requests it should be offered for).
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';
import { glassMat, seeded, limb, bar, frustum, rock } from './helpers.mjs';

const HALF = Math.PI / 2, TURN = [0, -HALF, 0];
const at = (yaw, [x, y, z]) => [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)];
const FACES = [0, HALF, Math.PI, -HALF];
const pose = (yaw, pitch) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))); return [e.x, e.y, e.z]; };
const aim = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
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
const cone = (m, material, r0, r1, h, [x, y, z], seg = 12) => m.cyl(material, r1, r0, h, [x, y + h / 2, z], seg);
const gable = (m, material, span, rise, thick, length, position, rotation) => m.prism(material, [[-span / 2, 0], [0, rise], [span / 2, 0], [span / 2, -thick], [0, rise - thick], [-span / 2, -thick]], length, position, rotation);
function wheel(m, tyre, hub, [x, y, z], r, w) {
  m.cyl(tyre, r, r, w, [x, y, z], 14, [0, 0, HALF]); m.cyl(hub, r * .55, r * .55, w + .02, [x, y, z], 8, [0, 0, HALF]);
}
// A closed ring-profile lathe (outer wall up, inner wall down) so a thin shell stays watertight.
const shell = (m, material, outer, inner, position, segments = 20) => m.lathe(material, [...outer, ...[...inner].reverse(), outer[0]], position, segments);
// A drawer front with a handle on +Z.
const drawer = (m, face, handle, x, y, z, w, h) => { m.box(face, [w, h, .03], [x, y, z]); m.box(handle, [Math.min(.2, w * .5), .022, .03], [x, y + h * .15, z + .025]); };
// Four legs of a table-like frame: corners at (+-w/2, +-d/2).
const legs = (m, material, w, d, h, thick, y0 = 0) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(material, [thick, h, thick], [sx * (w / 2 - thick / 2), y0 + h / 2, sz * (d / 2 - thick / 2)]); };

// ---------------------------------------------------------------- kitchen

function kitchenIsland() {
  const m = new Model('kitchen_island', { cabinet: mat('#f1efe9', .7), top: mat('#a67c52', .6), handle: mat('#9aa1a6', .3, .8), toe: mat('#3a3d41', .7), fruit: mat('#c0392b', .6), fruit2: mat('#e8a22e', .6), bowl: mat('#d9d2c0', .6) });
  m.box('toe', [1.7, .1, .8], [0, .05, 0]); m.box('cabinet', [1.8, .78, .86], [0, .49, 0]); m.box('top', [1.9, .06, 1.2], [0, .91, -.15]);
  for (let i = 0; i < 3; i++) for (let r = 0; r < 2; r++) drawer(m, 'cabinet', 'handle', -.6 + i * .6, .28 + r * .4, .44, .56, .34);
  m.box('cabinet', [.06, .78, .5], [.9, .49, -.43]); m.box('cabinet', [.06, .78, .5], [-.9, .49, -.43]);
  m.cyl('bowl', .2, .14, .1, [.4, .99, .1], 14); for (let k = 0; k < 4; k++) m.sphere(k % 2 ? 'fruit' : 'fruit2', .07, [.4 + Math.cos(k * 1.6) * .08, 1.08, .1 + Math.sin(k * 1.6) * .08], [1, 1, 1], 7);
  m.box('handle', [.4, .02, .02], [0, .86, .43]);
  return m;
}

function dishDryingRack() {
  const m = new Model('dish_drying_rack', { tray: mat('#cfd3d6', .4, .6), wire: mat('#9aa1a6', .3, .8), plate: mat('#f4f0e6', .5), plate2: mat('#d9e4ee', .5), cup: mat('#e8a22e', .5) });
  m.box('tray', [.5, .03, .36], [0, .02, 0]); for (const x of [-.25, .25]) for (const z of [-.18, .18]) m.box('wire', [.012, .3, .012], [x, .17, z]);
  for (const z of [-.18, .18]) m.box('wire', [.5, .012, .012], [0, .32, z]); for (const x of [-.25, .25]) m.box('wire', [.012, .012, .36], [x, .32, 0]);
  for (let k = 0; k < 7; k++) m.box('wire', [.012, .22, .012], [-.2 + k * .0, .15, 0]);
  for (let k = 0; k < 5; k++) m.cyl(k % 2 ? 'plate2' : 'plate', .12, .12, .015, [-.18 + k * .09, .16, -.02], 16, [0, 0, HALF - .08]);
  for (const x of [.08, .17]) { m.cyl('cup', .045, .035, .09, [x, .09, .1], 10); }
  for (let k = 0; k < 6; k++) m.box('wire', [.012, .07, .012], [-.2 + k * .08, .06, .08]);
  return m;
}

function stockPotSet() {
  const m = new Model('stock_pot_set', { steel: mat('#b9c0c6', .3, .85), dark: mat('#3a3d41', .5, .5), wood: mat('#8a6a44', .8), handle: mat('#2a2b2e', .6) });
  m.cyl('steel', .22, .22, .36, [-.1, .18, 0], 20); m.cyl('steel', .23, .23, .03, [-.1, .37, 0], 20); m.sphere('dark', .035, [-.1, .41, 0], [1, 1, 1], 8);
  for (const s of [-1, 1]) m.box('handle', [.1, .03, .05], [-.1 + s * .27, .3, 0]);
  m.box('wood', [.2, .02, .2], [.3, .01, 0]); m.cyl('wood', .015, .015, .5, [.3, .26, 0], 6); m.box('wood', [.16, .02, .02], [.3, .5, 0]);
  m.cyl('steel', .012, .012, .3, [.3, .44, .02], 6, [0, 0, HALF * .3]); m.sphere('steel', .05, [.38, .33, .02], [1, .6, 1], 8);
  m.cyl('steel', .1, .1, .12, [.28, .06, .18], 14); m.cyl('steel', .12, .12, .02, [.28, .13, .18], 14);
  return m;
}

function glassDoorHutch() {
  const m = new Model('glass_door_hutch', { wood: mat('#8a5f3c', .75), wood2: mat('#a87a52', .75), glass: glassMat('#bcd0da', .35), plate: mat('#f4f0e6', .5), plate2: mat('#4a7aa8', .5), cup: mat('#e8a22e', .5), knob: mat('#c9a24a', .4, .7), back: mat('#6e4a2e', .85) });
  m.box('wood', [1.2, .9, .5], [0, .45, 0]); m.box('wood2', [1.26, .05, .54], [0, .93, 0]); m.box('wood', [1.2, .95, .4], [0, 1.42, -.05]); m.box('wood2', [1.26, .06, .46], [0, 1.93, -.05]); m.box('back', [1.1, .85, .02], [0, 1.4, -.23]);
  for (const x of [-.3, .3]) { m.box('wood2', [.54, .8, .03], [x, .45, .26]); m.box('knob', [.04, .04, .03], [x + (x > 0 ? -.2 : .2), .5, .29]); m.box('glass', [.52, .84, .02], [x, 1.42, .17]); m.box('wood2', [.03, .9, .03], [x - .27, 1.42, .17]); m.box('knob', [.03, .03, .03], [x + (x > 0 ? -.2 : .2), 1.4, .2]); }
  m.box('wood2', [.03, .9, .03], [0, 1.42, .17]); m.box('wood2', [.03, .9, .03], [.6, 1.42, .17]);
  for (const y of [1.25, 1.65]) { m.box('wood', [1.1, .02, .34], [0, y, -.05]); for (let k = 0; k < 4; k++) m.cyl(k % 2 ? 'plate2' : 'plate', .12, .12, .015, [-.4 + k * .27, y + .12, -.08], 14, [HALF - .15, 0, 0]); for (const x of [-.45, .45]) m.cyl('cup', .04, .03, .07, [x, y + .05, .05], 8); }
  return m;
}

function hangingPanRail() {
  const m = new Model('hanging_pan_rail', { board: mat('#8a6a44', .8), rail: mat('#2a2b2e', .4, .7), pan: mat('#3a3d41', .5, .6), copper: mat('#b8733f', .35, .8), steel: mat('#b9c0c6', .3, .85), wood: mat('#6a4a2c', .8) });
  m.box('board', [1.2, .7, .04], [0, 1.45, 0]); legsPost(m);
  m.box('rail', [1.1, .02, .02], [0, 1.7, .07]);
  [[-.45, 'pan', .13], [-.15, 'copper', .11], [.15, 'pan', .1], [.45, 'copper', .08]].forEach(([x, c, r]) => { m.cyl(c, r, r, .035, [x, 1.3, .1], 14, [HALF, 0, 0]); m.box(c, [.03, .3, .02], [x, 1.3 + r + .13, .1]); m.box('rail', [.02, .1, .02], [x, 1.66, .07]); });
  for (const [x, y] of [[-.3, 1.0], [.3, 1.0]]) { m.cyl('steel', .03, .03, .14, [x, y, .1], 8); m.cyl('steel', .01, .01, .3, [x, y + .22, .08], 5); }
  return m;
}
function legsPost(m) { for (const x of [-.58, .58]) m.box('wood', [.06, 1.8, .06], [x, .9, -.03]); m.box('wood', [1.24, .05, .1], [0, .08, -.02]); }

// ---------------------------------------------------------------- shop

function groceryShelf() {
  const m = new Model('grocery_shelf', { frame: mat('#9aa1a6', .4, .6), shelf: mat('#d6d8da', .4, .5), can: mat('#c0392b', .4, .5), can2: mat('#e8a22e', .4, .5), can3: mat('#2f7a52', .4, .5), box: mat('#e9d9a0', .7), box2: mat('#4a7aa8', .7), box3: mat('#f1efe9', .7) });
  for (const x of [-.58, .58]) for (const z of [-.23, .23]) m.box('frame', [.04, 1.8, .04], [x, .9, z]);
  const rnd = seeded(3), cans = ['can', 'can2', 'can3'], boxes = ['box', 'box2', 'box3'];
  for (let s = 0; s < 5; s++) {
    const y = .15 + s * .4; m.box('shelf', [1.2, .03, .5], [0, y, 0]);
    for (let k = 0; k < 5; k++) { const x = -.45 + k * .22; if ((k + s) % 2) { m.cyl(cans[(k + s) % 3], .055, .055, .13, [x, y + .08, .1], 10); m.cyl(cans[(k + s + 1) % 3], .055, .055, .13, [x, y + .08, -.08], 10); } else { m.box(boxes[(k + s) % 3], [.17, .24 - rnd() * .04, .14], [x, y + .14, .1]); m.box(boxes[(k + s + 1) % 3], [.17, .2, .14], [x, y + .12, -.1]); } }
  }
  m.box('frame', [1.2, .03, .5], [0, 1.82, 0]); m.box('frame', [1.2, .02, .02], [0, .9, -.25]);
  return m;
}

function cashRegisterCounter() {
  const m = new Model('cash_register_counter', { wood: mat('#8a5f3c', .75), top: mat('#d9d2c0', .6), reg: mat('#3a3d41', .5, .4), screen: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), key: mat('#d6d8da', .5), drawer: mat('#b9c0c6', .4, .6), basket: mat('#e0702a', .6), scan: mat('#2a2b2e', .4) });
  m.box('wood', [1.2, .92, .6], [0, .46, 0]); m.box('top', [1.26, .06, .66], [0, .95, 0]); drawer(m, 'wood', 'drawer', -.3, .7, .31, .5, .3); m.box('wood', [.56, .3, .02], [.3, .7, .31]);
  m.box('reg', [.42, .16, .38], [.25, 1.06, 0]); m.box('reg', [.36, .02, .3], [.25, 1.15, -.04], [-.3, 0, 0]); m.box('screen', [.26, .16, .02], [.25, 1.28, -.08], [-.2, 0, 0]); m.box('reg', [.04, .12, .04], [.25, 1.15, -.06]);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) m.box('key', [.05, .015, .035], [.14 + c * .065, 1.15, .06 + r * .04], [.08, 0, 0]);
  m.box('scan', [.28, .05, .2], [-.3, 1.0, .05]); m.box('scan', [.2, .02, .14], [-.3, 1.03, .05]); m.box('scan', [.05, .12, .05], [-.3, 1.08, -.05]);
  m.box('basket', [.5, .22, .32], [-.38, 1.16, 0]); m.box('wood', [.46, .02, .28], [-.38, 1.07, 0]);
  m.box('wood', [1.26, .04, .3], [0, .08, .45]);
  return m;
}

function produceDisplay() {
  const m = new Model('produce_display', { wood: mat('#a8864f', .85), wood2: mat('#8a6a3c', .85), apple: mat('#c0392b', .6), orange: mat('#e8742a', .6), cabbage: mat('#7aa048', .75), tomato: mat('#d8301f', .6), lemon: mat('#e8d03a', .6), leaf: mat('#4f8a3c', .8) });
  for (const x of [-.6, .6]) for (const z of [-.35, .35]) m.box('wood2', [.07, .6, .07], [x, .3, z]);
  m.box('wood', [1.4, .05, .9], [0, .6, 0]);
  [[-.45, 'apple', 'apple'], [0, 'orange', 'lemon'], [.45, 'cabbage', 'tomato']].forEach(([x, a, b], i) => {
    m.box('wood', [.42, .24, .5], [x, .75, .15], [.35, 0, 0]); m.box('wood2', [.44, .05, .04], [x, .66, .38]);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m.sphere((r + c) % 2 ? a : b, i === 2 && (r + c) % 2 === 0 ? .08 : .065, [x - .12 + c * .12, .83 + r * .08, .08 + r * .12 + (c % 2) * .01], [1, 1, 1], 6);
  });
  m.box('wood', [1.4, .06, .35], [0, .95, -.35], [-.2, 0, 0]); for (let k = 0; k < 5; k++) m.sphere(k % 2 ? 'cabbage' : 'leaf', .1, [-.5 + k * .25, 1.05, -.36], [1.2, .9, 1], 6);
  m.box('wood2', [1.4, .04, .04], [0, .88, -.22]);
  return m;
}

function shoppingCart() {
  const m = new Model('shopping_cart', { wire: mat('#b9c0c6', .35, .85), plastic: mat('#c0392b', .6), tyre: mat('#1b1b1d', .9), hub: mat('#9aa1a6', .4, .6) });
  for (const z of [-.3, -.1, .1, .3]) m.box('wire', [.5, .012, .012], [0, .62, z - .02]);
  for (const x of [-.25, -.1, .05, .2]) m.box('wire', [.012, .012, .62], [x, .5, 0]);
  for (const y of [.5, .65, .8]) { for (const s of [-1, 1]) m.box('wire', [.012, .012, .8], [s * .28, y, 0]); m.box('wire', [.56, .012, .012], [0, y, -.4]); m.box('wire', [.56, .012, .012], [0, y, .4]); }
  for (const s of [-1, 1]) for (const z of [-.4, .4]) m.box('wire', [.012, .3, .012], [s * .28, .65, z]);
  for (let k = 0; k < 6; k++) m.box('wire', [.012, .3, .012], [-.28 + 0, .65, -.35 + k * .14]);
  for (let k = 0; k < 6; k++) m.box('wire', [.012, .3, .012], [.28, .65, -.35 + k * .14]);
  m.box('wire', [.56, .02, .02], [0, 1.0, -.42]); m.box('plastic', [.5, .03, .05], [0, 1.0, -.42]); for (const s of [-1, 1]) m.box('wire', [.02, .45, .02], [s * .26, .78, -.42]);
  m.box('wire', [.5, .02, .7], [0, .24, 0]); for (const s of [-1, 1]) for (const z of [-.3, .3]) { m.box('wire', [.02, .12, .02], [s * .22, .3, z]); m.cyl('tyre', .06, .06, .04, [s * .24, .06, z], 10, [0, 0, HALF]); m.box('wire', [.02, .1, .02], [s * .24, .13, z]); }
  m.box('plastic', [.4, .02, .3], [0, .72, .0].map((v, i) => i === 1 ? .84 : v));
  return m;
}

function garmentRack() {
  const m = new Model('garment_rack', { pipe: mat('#b9c0c6', .3, .85), foot: mat('#3a3d41', .6, .5), hanger: mat('#d6d8da', .4), c1: mat('#c0392b', .8), c2: mat('#2f5fb5', .8), c3: mat('#e8d03a', .8), c4: mat('#3f7a52', .8), c5: mat('#f1efe9', .8), c6: mat('#7a5bbf', .8) });
  m.box('pipe', [1.2, .03, .03], [0, 1.55, 0]); for (const x of [-.6, .6]) { m.cyl('pipe', .015, .015, 1.55, [x, .78, 0], 6); m.box('foot', [.05, .03, .5], [x, .02, 0]); m.cyl('foot', .03, .03, .03, [x, .04, .26], 6); m.cyl('foot', .03, .03, .03, [x, .04, -.26], 6); }
  m.box('pipe', [1.2, .02, .02], [0, .3, 0]);
  const tones = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
  for (let k = 0; k < 11; k++) { const x = -.5 + k * .1, h = .55 + (k % 3) * .05, z = (k % 2) * .03; m.box('hanger', [.22, .015, .015], [x, 1.5, z]); m.box(tones[k % 6], [.05, h, .38], [x, 1.5 - h / 2 - .02, z], [0, 0, 0]); m.box(tones[(k + 2) % 6], [.055, h * .35, .4], [x, 1.5 - h * .8, z]); }
  return m;
}

// ---------------------------------------------------------------- workshop

function viseWorkbench() {
  const m = new Model('vise_workbench', { top: mat('#a87a52', .75), frame: mat('#6a4a2c', .85), steel: mat('#8d949a', .4, .7), red: mat('#c0392b', .6), black: mat('#2a2b2e', .5, .4), peg: mat('#c9a56a', .85), wood: mat('#8a6a44', .8), drawer: mat('#7a5a3a', .85) });
  m.box('top', [1.6, .07, .7], [0, .93, 0]); legs(m, 'frame', 1.54, .64, .9, .07); m.box('frame', [1.46, .05, .05], [0, .3, .26]); m.box('frame', [1.46, .05, .05], [0, .3, -.26]); m.box('wood', [1.4, .04, .56], [0, .3, 0]);
  m.box('drawer', [.5, .5, .62], [.52, .6, 0]); for (const y of [.46, .74]) { m.box('wood', [.46, .24, .02], [.52, y, .32]); m.box('steel', [.14, .02, .03], [.52, y + .03, .34]); }
  m.box('steel', [.2, .1, .16], [-.62, 1.02, .2]); m.box('steel', [.16, .1, .06], [-.62, 1.1, .27]); m.box('steel', [.16, .1, .05], [-.62, 1.1, .12]); m.cyl('steel', .02, .02, .22, [-.62, 1.08, .27], 6, [HALF, 0, 0]); m.box('black', [.2, .02, .02], [-.62, 1.08, .4]); m.sphere('black', .025, [-.72, 1.08, .4], [1, 1, 1], 6); m.sphere('black', .025, [-.52, 1.08, .4], [1, 1, 1], 6);
  m.box('peg', [1.6, .75, .04], [0, 1.43, -.33]); for (const x of [-.6, .6]) m.box('frame', [.06, 1.1, .06], [x, 1.45, -.36]);
  m.cyl('wood', .015, .015, .32, [-.55, 1.48, -.29], 6); m.box('steel', [.16, .06, .04], [-.55, 1.66, -.29]);
  m.box('steel', [.03, .3, .015], [-.2, 1.5, -.3]); m.cyl('steel', .035, .035, .02, [-.2, 1.34, -.3], 8, [HALF, 0, 0]); m.box('red', [.05, .22, .025], [.15, 1.5, -.3]); m.box('steel', [.1, .04, .025], [.15, 1.64, -.3]);
  m.box('steel', [.28, .02, .015], [.45, 1.55, -.3], [0, 0, .5]); m.box('red', [.2, .035, .025], [.45, 1.38, -.3]); m.box('wood', [.03, .26, .02], [-.05, 1.4, -.3]);
  m.box('wood', [.18, .06, .1], [.1, .99, .1]); m.box('steel', [.15, .02, .02], [.1, 1.05, .1]);
  return m;
}

function blacksmithForge() {
  const m = new Model('blacksmith_forge', { brick: mat('#8f4a3a', .92), brick2: mat('#a85f4c', .92), coal: mat('#232324', .98), fire: mat('#ff7a1f', .5, 0, { emissive: '#d84a08' }), fire2: mat('#ffb040', .5, 0, { emissive: '#e08a10' }), iron: mat('#3a3d41', .5, .7), wood: mat('#6a4a2c', .88), leather: mat('#5a3a22', .85), barrel: mat('#7a5230', .8), water: mat('#4a7a9a', .15, .2), band: mat('#2a2a2d', .5, .6) });
  m.box('brick', [1.0, .75, .9], [-.45, .375, -.1]); for (let i = 0; i < 5; i++) m.box('brick2', [1.02, .03, .92], [-.45, .15 + i * .15, -.1]); m.box('coal', [.82, .06, .72], [-.45, .78, -.1]);
  for (let k = 0; k < 6; k++) { const a = k * 1.05; cone(m, k % 2 ? 'fire' : 'fire2', .09, .0, .22 + (k % 3) * .06, [-.45 + Math.cos(a) * .22, .81, -.1 + Math.sin(a) * .2], 6); }
  frustum(m, 'brick', [.5, .45, .22, .2, .9], [-.45, .81, -.1]); m.box('brick', [.4, .5, .36], [-.45, 2.0, -.1]); m.box('brick2', [.46, .06, .42], [-.45, 2.28, -.1]);
  m.cyl('wood', .22, .26, .55, [.6, .28, .35], 12); m.box('iron', [.5, .12, .2], [.6, .62, .35]); m.box('iron', [.22, .14, .14], [.6, .5, .35]); m.box('iron', [.38, .06, .24], [.6, .38, .35]); cone(m, 'iron', .08, .01, .3, [.88, .64, .35], 8); m.prism('iron', [[0, 0], [.2, 0], [.2, .06], [0, .1]], .1, [.32, .68, .35]);
  m.box('wood', [.35, .04, .5], [-1.0, .62, .2], [0, .0, .25]); m.box('wood', [.35, .04, .5], [-1.0, .86, .2], [0, 0, -.25]); m.box('leather', [.34, .24, .48], [-1.0, .74, .2]); m.cyl('iron', .03, .03, .4, [-.78, .75, .0], 6, [0, 0, HALF]);
  m.cyl('barrel', .25, .27, .5, [.95, .25, -.5], 12); for (const y of [.12, .38]) m.cyl('band', .28, .28, .04, [.95, y, -.5], 12); m.cyl('water', .23, .23, .02, [.95, .5, -.5], 12);
  m.box('iron', [.02, .02, .5], [-.1, .9, .35], [0, .3, 0]); m.box('iron', [.02, .02, .5], [-.02, .9, .38], [0, -.3, 0]);
  return m;
}

function potterWheel() {
  const m = new Model('potter_wheel', { wood: mat('#8a6a44', .85), wood2: mat('#6a4a2c', .85), clay: mat('#b8733f', .9), clay2: mat('#c9855a', .9), iron: mat('#3a3d41', .5, .6), pan: mat('#9a8a70', .9), water: mat('#7a8a8a', .3) });
  legs(m, 'wood2', .8, .7, .75, .06); m.box('wood', [.8, .05, .7], [0, .78, 0]); m.box('wood2', [.7, .04, .04], [0, .2, .3]); m.box('wood2', [.7, .04, .04], [0, .2, -.3]);
  m.cyl('wood', .38, .38, .06, [0, .26, 0], 20); m.cyl('iron', .04, .04, .55, [0, .5, 0], 8); m.cyl('pan', .3, .26, .08, [0, .86, 0], 18); m.cyl('wood', .17, .17, .03, [0, .94, 0], 16); m.cyl('iron', .05, .05, .06, [0, .9, 0], 8);
  m.sphere('clay', .1, [0, 1.02, 0], [1.2, 1.1, 1.2], 10); m.box('wood', [.1, .02, .22], [.3, .7, .4]); m.cyl('wood2', .015, .015, .24, [.3, .8, .4], 6);
  m.sphere('clay2', .11, [.28, .92, -.15], [1, 1.2, 1], 10); m.cyl('clay2', .05, .065, .08, [.28, 1.08, -.15], 10); m.sphere('clay', .08, [.12, .89, .22], [1, 1.1, 1], 8); m.cyl('clay', .035, .045, .05, [.12, .99, .22], 8);
  m.box('wood', [.5, .06, .26], [-.1, .45, .52]); m.box('wood2', [.04, .45, .04], [-.3, .22, .52]); m.box('wood2', [.04, .45, .04], [.1, .22, .52]);
  return m;
}

function handLoom() {
  const m = new Model('hand_loom', { wood: mat('#8a5f3c', .85), wood2: mat('#6a4a2c', .85), warp: mat('#e9e2cc', .9), cloth: mat('#c0392b', .9), cloth2: mat('#2f5fb5', .9), cord: mat('#4a3a26', .9), seat: mat('#a8864f', .85) });
  for (const x of [-.65, .65]) for (const z of [-.45, .45]) m.box('wood', [.08, 1.5, .08], [x, .75, z]);
  for (const x of [-.65, .65]) { m.box('wood2', [.07, .07, .98], [x, .25, 0]); m.box('wood2', [.07, .07, .98], [x, 1.4, 0]); }
  m.box('wood', [1.4, .09, .09], [0, 1.45, -.45]); m.box('wood', [1.4, .09, .09], [0, 1.45, .45]); m.cyl('wood2', .07, .07, 1.4, [0, 1.2, -.45], 8, [0, 0, HALF]); m.cyl('wood2', .07, .07, 1.4, [0, .5, .42], 8, [0, 0, HALF]);
  for (let k = 0; k < 30; k++) m.box('warp', [.01, .78, .01], [-.58 + k * .04, .85, -.43 + (k % 2) * .12 + ((k % 2) ? 0 : .0)]);
  m.box('cloth', [1.2, .3, .02], [0, .55, .4]); m.box('cloth2', [1.2, .1, .022], [0, .62, .4]); m.box('wood2', [1.3, .06, .1], [0, .9, .1]); m.box('wood2', [1.3, .06, .1], [0, .95, .1]);
  for (const x of [-.65, .65]) m.box('wood', [.05, .8, .05], [x * .97, 1.0, .1]); m.box('cord', [.02, .5, .02], [-.3, 1.2, .1]);
  for (const x of [-.25, .25]) { m.box('wood2', [.14, .05, .5], [x, .12, .6]); m.box('cord', [.015, .8, .015], [x, .55, .35]); }
  m.box('seat', [.9, .06, .3], [0, .5, .95]); for (const x of [-.4, .4]) m.box('wood2', [.06, .48, .06], [x, .24, .95]); m.box('wood', [.14, .03, .05], [.5, 1.0, .5]);
  return m;
}

// ---------------------------------------------------------------- hospital

function hospitalBed() {
  const m = new Model('hospital_bed', { frame: mat('#d6dadc', .4, .6), mattress: mat('#f4f4f2', .85), sheet: mat('#9ac0d6', .85), rail: mat('#b9c0c6', .35, .8), tyre: mat('#1b1b1d', .9), panel: mat('#eceff0', .6), steel: mat('#8d949a', .4, .7) });
  m.box('frame', [.9, .08, 1.95], [0, .42, 0]); m.box('mattress', [.86, .16, 1.0], [0, .54, -.4], [0, 0, 0]); m.box('mattress', [.86, .16, .85], [0, .66, .55], [0, 0, 0]);
  m.box('sheet', [.88, .05, .8], [0, .76, .55]); m.box('mattress', [.86, .16, .9], [0, .7, -.5], [.35, 0, 0]);
  m.box('panel', [.9, .55, .05], [0, .7, -1.0]); m.box('panel', [.9, .42, .05], [0, .6, 1.0]);
  for (const s of [-1, 1]) { m.box('rail', [.03, .03, 1.1], [s * .46, .98, .15]); m.box('rail', [.03, .03, 1.1], [s * .46, .84, .15]); for (let k = 0; k < 6; k++) m.box('rail', [.025, .22, .025], [s * .46, .9, -.35 + k * .2]); m.box('rail', [.03, .3, .03], [s * .46, .7, -.4]); m.box('rail', [.03, .3, .03], [s * .46, .7, .7]); }
  for (const x of [-.4, .4]) for (const z of [-.8, .8]) { m.box('steel', [.05, .22, .05], [x, .26, z]); m.cyl('tyre', .07, .07, .05, [x, .08, z], 10, [0, 0, HALF]); }
  m.box('steel', [.7, .04, .04], [0, .3, -.8]); m.box('steel', [.7, .04, .04], [0, .3, .8]); m.box('steel', [.2, .1, .02], [.4, .65, 1.03]);
  return m;
}

function ivDripStand() {
  const m = new Model('iv_drip_stand', { steel: mat('#b9c0c6', .3, .85), base: mat('#8d949a', .4, .7), tyre: mat('#1b1b1d', .9), bag: glassMat('#d6e6ee', .55), liquid: mat('#9ad0e0', .3), tube: mat('#d8e8ee', .4), pump: mat('#eceff0', .5), screen: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }) });
  for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; m.box('base', [.34, .035, .05], [Math.cos(a) * .17, .09, Math.sin(a) * .17], [0, -a, 0]); m.cyl('tyre', .035, .035, .03, [Math.cos(a) * .32, .035, Math.sin(a) * .32], 8, [0, 0, HALF]); }
  m.cyl('base', .06, .06, .06, [0, .1, 0], 10); m.cyl('steel', .015, .015, 1.75, [0, .98, 0], 8); m.box('steel', [.4, .02, .02], [0, 1.82, 0]);
  for (const x of [-.17, .17]) { m.box('steel', [.012, .06, .012], [x, 1.78, 0]); m.box('bag', [.14, .2, .035], [x, 1.62, 0]); m.box('liquid', [.12, .13, .02], [x, 1.58, 0]); }
  m.box('tube', [.012, .5, .012], [.1, 1.3, .03]); m.cyl('tube', .02, .02, .1, [.1, 1.45, .03], 6); m.box('pump', [.14, .12, .1], [0, 1.25, .06]); m.box('screen', [.1, .05, .01], [0, 1.27, .115]);
  m.box('steel', [.05, .02, .02], [.04, .95, .03]); m.box('tube', [.012, .5, .012], [.1, .6, .03]);
  return m;
}

function medicalScanner() {
  const m = new Model('medical_scanner', { shell: mat('#f0f2f2', .35, .1), dark: mat('#2a2b2e', .5, .3), glass: mat('#2a4a63', .15, .4), light: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), bed: mat('#d9dedf', .4, .3), pad: mat('#9ac0d6', .85), panel: mat('#3a3d41', .5, .4), screen: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }) });
  m.box('shell', [1.9, .35, 1.5], [0, .18, 0]); m.box('shell', [1.7, .8, .9], [0, .75, -.15]);
  m.torus('shell', .78, .36, [0, 1.1, 0], [0, 0, 0], Math.PI * 2, 14, 32); m.torus('dark', .46, .03, [0, 1.1, .16], [0, 0, 0], Math.PI * 2, 5, 28); m.torus('light', .5, .02, [0, 1.1, .3], [0, 0, 0], Math.PI * 2, 4, 28);
  m.box('bed', [.62, .1, 2.2], [0, .85, .3]); m.box('pad', [.56, .06, 1.2], [0, .93, .6]); m.box('bed', [.3, .5, .5], [0, .55, 1.15]); m.box('dark', [.9, .08, .5], [0, .1, 1.1]);
  m.box('panel', [.5, .6, .35], [1.05, .75, .85]); m.box('screen', [.3, .2, .02], [1.05, 1.05, 1.03], [-.3, 0, 0]); for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) m.box('light', [.06, .02, .06], [.92 + c * .12, .9 - r * .1, 1.04]);
  return m;
}

function medicineTrolley() {
  const m = new Model('medicine_trolley', { body: mat('#e9eef0', .5, .2), top: mat('#cfd6da', .4, .5), handle: mat('#9aa1a6', .3, .8), tyre: mat('#1b1b1d', .9), hub: mat('#8d949a', .4, .6), b1: mat('#c0392b', .5), b2: mat('#2f6fb5', .5), b3: mat('#f1efe9', .5), cap: mat('#2a2b2e', .5), tray: mat('#b9c0c6', .4, .6) });
  m.box('body', [.6, .55, .45], [0, .6, 0]); for (let k = 0; k < 3; k++) drawer(m, 'body', 'handle', 0, .4 + k * .18, .23, .54, .16);
  m.box('top', [.64, .03, .5], [0, .9, 0]); for (const z of [-.25, .25]) m.box('tray', [.64, .06, .02], [0, .94, z]); for (const x of [-.32, .32]) m.box('tray', [.02, .06, .5], [x, .94, 0]);
  for (let k = 0; k < 5; k++) { m.cyl(['b1', 'b2', 'b3'][k % 3], .03, .03, .1 + (k % 2) * .04, [-.2 + k * .1, .98, .0], 8); m.cyl('cap', .02, .02, .02, [-.2 + k * .1, 1.07 + (k % 2) * .03, 0], 6); }
  m.box('b3', [.18, .02, .12], [.12, .93, .15]);
  m.box('handle', [.03, .03, .5], [.36, 1.02, 0]); for (const z of [-.2, .2]) m.box('handle', [.03, .12, .03], [.36, .96, z]);
  for (const x of [-.25, .25]) for (const z of [-.18, .18]) { m.box('handle', [.03, .1, .03], [x, .26, z]); m.cyl('tyre', .05, .05, .04, [x, .05, z], 8, [0, 0, HALF]); }
  m.box('tray', [.54, .02, .4], [0, .3, 0]);
  return m;
}

// ---------------------------------------------------------------- school

function schoolDeskChair() {
  const m = new Model('school_desk_chair', { top: mat('#c9a56a', .7), steel: mat('#6a7077', .4, .7), seat: mat('#b8733f', .7), back: mat('#a8602f', .7), shelf: mat('#8a8e92', .5, .5) });
  m.box('top', [.65, .035, .45], [0, .74, -.1], [.06, 0, 0]); m.box('shelf', [.5, .02, .32], [0, .5, -.1]);
  for (const x of [-.28, .28]) { m.cyl('steel', .015, .015, .74, [x, .37, -.28], 6); m.cyl('steel', .015, .015, .74, [x, .37, .1], 6); m.box('steel', [.025, .025, .4], [x, .03, -.09]); m.box('steel', [.025, .025, .4], [x, .73, -.09]); }
  m.box('seat', [.4, .035, .4], [0, .44, .46]); m.box('back', [.38, .24, .025], [0, .76, .66], [-.08, 0, 0]);
  for (const x of [-.17, .17]) { m.cyl('steel', .013, .013, .44, [x, .22, .3], 6); m.cyl('steel', .013, .013, .44, [x, .22, .62], 6); m.cyl('steel', .012, .012, .34, [x, .62, .64], 6); m.box('steel', [.022, .022, .34], [x, .03, .46]); }
  m.box('steel', [.4, .02, .02], [0, .14, .62]); m.box('steel', [.5, .02, .02], [0, .16, -.28]);
  return m;
}

function classroomBlackboard() {
  const m = new Model('classroom_blackboard', { board: mat('#2f5a45', .9), frame: mat('#8a5f3c', .75), tray: mat('#6a4a2c', .8), chalk: mat('#f4f0e6', .9), eraser: mat('#d6d8da', .9), felt: mat('#3a3d41', .9), steel: mat('#8d949a', .4, .7), tyre: mat('#1b1b1d', .9) });
  m.box('board', [2.9, 1.1, .04], [0, 1.45, 0]);
  m.box('frame', [3.0, .06, .09], [0, 2.03, 0]); m.box('frame', [3.0, .06, .09], [0, .87, 0]); for (const x of [-1.47, 1.47]) m.box('frame', [.06, 1.22, .09], [x, 1.45, 0]); m.box('tray', [2.9, .05, .12], [0, .82, .1]); m.box('tray', [2.9, .03, .02], [0, .87, .17]);
  for (let k = 0; k < 5; k++) m.cyl('chalk', .008, .008, .08, [-.7 + k * .05, .86, .1], 5, [0, 0, HALF]); m.box('eraser', [.12, .04, .06], [.5, .87, .1]); m.box('felt', [.12, .015, .06], [.5, .895, .1]);
  for (const x of [-1.35, 1.35]) { m.box('steel', [.05, .85, .05], [x, .43, -.1]); m.box('steel', [.05, .05, .5], [x, .08, -.1]); for (const z of [-.3, .1]) m.cyl('tyre', .05, .05, .04, [x, .05, z], 8, [0, 0, HALF]); }
  m.box('steel', [2.7, .04, .04], [0, .5, -.1]); m.box('chalk', [.5, .01, .01], [-.4, 1.6, .025], [0, 0, .1]); m.torus('chalk', .2, .006, [.7, 1.5, .026], [0, 0, 0], Math.PI * 2, 4, 20); m.box('chalk', [.4, .01, .01], [.2, 1.2, .025], [0, 0, -.05]);
  return m;
}

function deskGlobe() {
  const m = new Model('desk_globe', { wood: mat('#6a4a2c', .8), brass: mat('#c9a24a', .4, .7), sea: mat('#3a6fa8', .45), land: mat('#6aa04a', .7), land2: mat('#c9b27a', .7), ice: mat('#eef4f7', .6) });
  m.cyl('wood', .18, .2, .04, [0, .02, 0], 18); m.cyl('wood', .03, .05, .22, [0, .15, 0], 8); m.cyl('wood', .1, .05, .04, [0, .27, 0], 12);
  m.torus('brass', .29, .012, [0, .56, 0], [0, 0, .4], Math.PI * 2, 4, 32);
  const tilt = new THREE.Euler(0, 0, .4), globe = [0, .56, 0];
  m.sphere('sea', .25, globe, [1, 1, 1], 22); m.cyl('brass', .012, .012, .6, globe, 6, [0, 0, .4]);
  [[.5, .4, .8, .12, 'land'], [-.7, .2, .6, .1, 'land2'], [.2, .8, -.5, .09, 'ice'], [-.3, -.5, .8, .11, 'land'], [.9, 0, -.2, .09, 'land2'], [-.8, .5, -.4, .1, 'land']].forEach(([x, y, z, r, c]) => { const d = new THREE.Vector3(x, y, z).normalize(); m.sphere(c, r * .8, [globe[0] + d.x * .24, globe[1] + d.y * .24, globe[2] + d.z * .24], [1, 1, 1], 7); });
  void tilt; m.box('brass', [.04, .02, .04], [0, .88, 0]);
  return m;
}

// ---------------------------------------------------------------- farm and tools

function wheelbarrow() {
  const m = new Model('wheelbarrow', { tray: mat('#8a6a44', .85), tray2: mat('#6a4a2c', .85), iron: mat('#3a3d41', .5, .7), tyre: mat('#1b1b1d', .9), hub: mat('#9aa1a6', .4, .6), grip: mat('#a8864f', .85) });
  m.prism('tray', [[-.5, .62], [.45, .62], [.3, .3], [-.4, .3]], .66, [0, 0, 0], TURN); m.box('tray2', [.7, .04, .9], [0, .28, -.05]);
  for (const s of [-1, 1]) { m.box('tray2', [.03, .05, 1.0], [s * .34, .62, -.03]); m.box('tray2', [.03, .3, .03], [s * .3, .45, .45]); }
  m.box('tray2', [.66, .05, .03], [0, .62, .46]);
  wheel(m, 'tyre', 'hub', [0, .2, .68], .2, .08); for (const s of [-1, 1]) { bar(m, 'iron', [s * .06, .2, .68], [s * .1, .42, .42], .03, .03); bar(m, 'iron', [s * .3, .34, -.3], [s * .3, .62, -.95], .05, .05); m.box('grip', [.04, .04, .22], [s * .3, .63, -1.05]); bar(m, 'iron', [s * .3, .3, -.28], [s * .28, .02, -.4], .04, .04); m.box('iron', [.06, .03, .12], [s * .28, .015, -.4]); }
  m.box('iron', [.62, .03, .03], [0, .38, .5]);
  return m;
}

function roundHayBales() {
  const m = new Model('round_hay_bales', { straw: mat('#d4b560', .95), straw2: mat('#bf9e4a', .95), band: mat('#3a4a5a', .85), shade: mat('#a8893f', .95) });
  const bale = (x, y, z) => { for (let k = 0; k < 6; k++) m.cyl(k % 2 ? 'straw' : 'straw2', .6 - (k % 3) * .005, .6 - (k % 3) * .005, .2, [x, y, z - .5 + k * .2 + .1], 16, [HALF, 0, 0]); for (const dz of [-.3, .3]) m.cyl('band', .612, .612, .03, [x, y, z + dz], 16, [HALF, 0, 0]); m.cyl('shade', .45, .45, .01, [x, y, z + .601], 14, [HALF, 0, 0]); };
  bale(-.62, .6, 0); bale(.62, .6, 0); bale(0, 1.62, 0);
  return m;
}

function handWaterPump() {
  const m = new Model('hand_water_pump', { iron: mat('#2f3a40', .5, .6), iron2: mat('#44525a', .5, .6), stone: mat('#8a867c', .95), wood: mat('#8a5f3c', .8), band: mat('#3a3d41', .5, .6), water: mat('#4a7a9a', .1, .2), grip: mat('#6a4a2c', .8) });
  m.box('stone', [.7, .1, .5], [0, .05, 0]); m.box('iron', [.3, .12, .26], [0, .16, 0]); m.cyl('iron2', .09, .1, .8, [0, .62, 0], 12); m.cyl('iron', .13, .13, .1, [0, 1.04, 0], 12); m.box('iron', [.12, .16, .12], [0, 1.1, 0]);
  bar(m, 'iron', [0, 1.1, 0], [-.15, 1.1, 0], .04, .04); m.box('iron', [.03, .05, .22], [-.45, 1.3, 0], [0, 0, .5]); bar(m, 'iron', [0, 1.1, 0], [-.5, 1.4, 0], .04, .04); bar(m, 'iron', [-.5, 1.4, 0], [-.7, 1.35, 0], .035, .035); m.cyl('grip', .03, .03, .2, [-.68, 1.2, 0], 8);
  bar(m, 'iron', [0, .5, 0], [.25, .4, 0], .08, .08); m.cyl('iron', .05, .04, .14, [.28, .35, 0], 8, [0, 0, .5]);
  m.cyl('wood', .17, .15, .26, [.3, .15, .02], 12); for (const y of [.07, .22]) m.cyl('band', .18, .18, .02, [.3, y, .02], 12); m.cyl('water', .15, .15, .01, [.3, .275, .02], 12); m.box('band', [.3, .015, .015], [.3, .4, .02]); for (const x of [.16, .44]) m.box('band', [.015, .14, .015], [x, .34, .02]);
  return m;
}

function scarecrow() {
  const m = new Model('scarecrow', { wood: mat('#6a4a2c', .88), straw: mat('#d4b560', .95), shirt: mat('#5a7aa8', .9), patch: mat('#c0392b', .9), pants: mat('#8a6a44', .9), sack: mat('#c9b27a', .92), hat: mat('#d8c27a', .9), dark: mat('#2a2b2e', .9), rope: mat('#8a7a50', .9) });
  m.cyl('wood', .05, .06, 1.9, [0, .95, 0], 8); m.box('wood', [1.25, .06, .06], [0, 1.4, 0]);
  m.box('shirt', [.5, .5, .24], [0, 1.25, 0]); m.box('patch', [.14, .14, .01], [.1, 1.3, .13]); m.box('pants', [.4, .45, .22], [0, .8, 0]); m.box('pants', [.1, .2, .1], [-.1, .5, 0]); m.box('pants', [.1, .2, .1], [.1, .5, 0]);
  for (const s of [-1, 1]) { m.box('shirt', [.4, .14, .14], [s * .5, 1.4, 0]); for (let k = 0; k < 5; k++) m.box('straw', [.02, .16, .02], [s * (.7 + k * .02), 1.34, (k - 2) * .03], [0, 0, s * (.3 + k * .1)]); }
  for (let k = 0; k < 6; k++) m.box('straw', [.02, .16, .02], [-.14 + k * .055, .5, .11], [(k % 3 - 1) * .1, 0, 0]);
  m.sphere('sack', .17, [0, 1.65, 0], [1, 1.1, 1], 12); m.box('rope', [.3, .02, .02], [0, 1.52, .0]); for (const x of [-.06, .06]) m.sphere('dark', .02, [x, 1.68, .16], [1, 1, 1], 5); m.box('dark', [.1, .012, .01], [0, 1.6, .17]);
  m.cyl('hat', .3, .3, .02, [0, 1.8, 0], 16); m.cyl('hat', .13, .15, .16, [0, 1.89, 0], 12); m.cyl('patch', .15, .15, .03, [0, 1.84, 0], 12);
  for (let k = 0; k < 7; k++) m.box('straw', [.02, .14, .02], [-.12 + k * .04, 1.72, .15 + (k % 2) * .02], [.4, 0, 0]);
  m.box('wood', [.3, .04, .3], [0, .02, 0]); m.box('wood', [.04, .04, .3], [0, .02, .2]);
  return m;
}

function redToolbox() {
  const m = new Model('red_toolbox', { red: mat('#c0392b', .5, .3), dark: mat('#8a2a20', .55, .3), steel: mat('#b9c0c6', .3, .85), wood: mat('#a8864f', .8), black: mat('#2a2b2e', .5), yellow: mat('#e0b02f', .6), rubber: mat('#2f3a40', .7) });
  m.box('red', [.6, .2, .3], [0, .1, 0]); m.box('dark', [.56, .02, .26], [0, .21, 0]); m.box('red', [.6, .03, .3], [0, .35, -.2], [-1.92, 0, 0]); m.box('dark', [.6, .05, .03], [0, .5, -.28], [-1.92, 0, 0]); m.box('dark', [.03, .3, .03], [-.29, .2, -.17]); m.box('dark', [.03, .3, .03], [.29, .2, -.17]);
  for (const s of [-1, 1]) m.box('steel', [.03, .03, .1], [s * .28, .2, .1]);
  bar(m, 'steel', [-.2, .2, .0], [.2, .2, .0], .03, .03); m.box('steel', [.1, .02, .04], [.31, .06, .16]); m.box('steel', [.1, .02, .04], [-.31, .06, .16]);
  m.cyl('wood', .018, .018, .22, [-.18, .25, .06], 6, [0, 0, HALF]); m.box('steel', [.1, .05, .04], [-.31, .25, .06]);
  m.box('steel', [.28, .015, .03], [.0, .24, .08]); m.torus('steel', .03, .008, [.16, .24, .08], [HALF, 0, 0], Math.PI * 2, 4, 10);
  m.cyl('rubber', .015, .015, .2, [.1, .24, -.05], 6, [0, 0, HALF]); m.box('yellow', [.04, .03, .03], [-.03, .24, -.05]);
  m.cyl('steel', .012, .012, .14, [.0, .24, -.08], 6, [0, 0, HALF]); m.box('rubber', [.1, .03, .04], [-.12, .24, -.08]); m.box('black', [.08, .02, .1], [.2, .23, .06]);
  m.box('steel', [.18, .012, .05], [.1, .23, .1], [0, .3, 0]); m.box('wood', [.14, .02, .05], [-.2, .235, -.06]);
  return m;
}

function stepLadder() {
  const m = new Model('step_ladder', { rail: mat('#c0392b', .5, .3), step: mat('#d6d8da', .4, .6), rubber: mat('#2a2b2e', .8), steel: mat('#8d949a', .4, .7), top: mat('#e0b02f', .6) });
  for (const s of [-1, 1]) { bar(m, 'rail', [s * .28, 0, .35], [s * .22, 1.4, 0], .05, .035); bar(m, 'rail', [s * .28, 0, -.4], [s * .22, 1.4, -.05], .035, .03); m.box('rubber', [.06, .03, .06], [s * .28, .015, .35]); m.box('rubber', [.06, .03, .06], [s * .28, .015, -.4]); }
  for (let k = 0; k < 4; k++) { const t = (k + 1) / 5.2, z = .35 - t * .35 - .02; m.box('step', [.5, .035, .12], [0, t * 1.4, z]); }
  m.box('top', [.5, .05, .3], [0, 1.43, -.03]); for (const s of [-1, 1]) m.box('steel', [.03, .03, .35], [s * .22, 1.35, -.02]);
  bar(m, 'steel', [-.26, .6, -.2], [.0, .3, -.25], .025, .02); bar(m, 'steel', [.26, .6, -.2], [.0, .3, -.25], .025, .02); m.box('steel', [.5, .03, .03], [0, .7, -.2]);
  return m;
}

function sawhorsePlanks() {
  const m = new Model('sawhorse_planks', { wood: mat('#a8864f', .85), wood2: mat('#8a6a44', .85), steel: mat('#b9c0c6', .3, .85), handle: mat('#6a4a2c', .85), new: mat('#c9a56a', .85) });
  for (const x of [-.45, .45]) { m.box('wood2', [.08, .08, .55], [x, .7, 0]); for (const s of [-1, 1]) for (const t of [-1, 1]) bar(m, 'wood2', [x + s * .0, .72, t * .22], [x, .0, t * .38], .07, .06); m.box('wood2', [.07, .04, .6], [x, .3, 0]); }
  m.box('new', [1.3, .04, .24], [0, .78, -.1]); m.box('wood', [1.3, .04, .24], [0, .82, .16]);
  m.prism('steel', [[0, 0], [.5, .0], [.5, .1], [.1, .12], [0, .1]], .008, [.35, .87, .12], [HALF, 0, 0]); m.box('handle', [.14, .1, .03], [.1, .9, .12]);
  for (let k = 0; k < 8; k++) m.box('steel', [.015, .02, .01], [.15 + k * .05, .87, .08]);
  return m;
}

// ---------------------------------------------------------------- music

function drumKit() {
  const m = new Model('drum_kit', { shell: mat('#2f5fb5', .35, .2), skin: mat('#f4f0e6', .6), steel: mat('#b9c0c6', .3, .85), cymbal: mat('#d3a62e', .3, .8), dark: mat('#2a2b2e', .6, .3), seat: mat('#1d1d1f', .85) });
  m.cyl('shell', .34, .34, .42, [0, .4, .0], 20, [HALF, 0, 0]); m.cyl('skin', .32, .32, .02, [0, .4, .215], 20, [HALF, 0, 0]); m.cyl('steel', .02, .02, .02, [0, .4, .23], 6, [HALF, 0, 0]);
  for (const x of [-.32, .32]) bar(m, 'steel', [x * .8, .08, .1], [x * 1.2, .0, .45], .02, .02);
  const drum = (x, y, z, r, h, tilt) => { m.cyl('shell', r, r, h, [x, y, z], 16, [tilt, 0, 0]); m.cyl('skin', r * .95, r * .95, .015, [x, y + Math.cos(tilt) * h / 2, z - Math.sin(tilt) * h / 2], 16, [tilt, 0, 0]); };
  drum(-.2, .88, .0, .14, .16, .25); drum(.2, .88, .0, .15, .16, .25); m.box('steel', [.04, .35, .04], [0, .75, -.05]);
  drum(.62, .5, .25, .2, .34, 0); for (const a of [0, 2, 4]) m.cyl('steel', .012, .012, .46, [.62 + Math.cos(a) * .2, .23, .25 + Math.sin(a) * .2], 5);
  drum(-.52, .62, .38, .17, .13, 0); for (const k of [0, 1, 2]) bar(m, 'steel', [-.52 + Math.cos(k * 2.1) * .03, .55, .38 + Math.sin(k * 2.1) * .03], [-.52 + Math.cos(k * 2.1) * .22, .0, .38 + Math.sin(k * 2.1) * .22], .02, .02);
  m.cyl('steel', .01, .01, 1.0, [-.8, .5, .35], 6); m.cyl('cymbal', .15, .15, .012, [-.8, .94, .35], 16); m.cyl('cymbal', .15, .15, .012, [-.8, .97, .35], 16); for (const k of [0, 1, 2]) bar(m, 'steel', [-.8, .35, .35], [-.8 + Math.cos(k * 2.1) * .24, .0, .35 + Math.sin(k * 2.1) * .24], .018, .018);
  m.cyl('steel', .012, .012, 1.3, [.55, .65, -.25], 6); m.cyl('cymbal', .2, .2, .012, [.45, 1.32, -.2], 18, [.15, 0, .2]); m.cyl('cymbal', .22, .22, .012, [-.4, 1.25, -.2], 18, [.1, 0, -.15]); m.cyl('steel', .012, .012, 1.2, [-.4, .62, -.2], 6); m.cyl('steel', .012, .012, .3, [-.55, 1.0, -.15], 6, [0, 0, .6]);
  m.cyl('seat', .17, .18, .08, [0, .5, -.78], 14); m.cyl('steel', .02, .02, .4, [0, .28, -.78], 6); for (let k = 0; k < 3; k++) bar(m, 'steel', [0, .1, -.78], [Math.cos(k * 2.1) * .25, .0, -.78 + Math.sin(k * 2.1) * .25], .02, .02);
  return m;
}

function concertHarp() {
  const m = new Model('concert_harp', { wood: mat('#8a4a2a', .45), gold: mat('#d3a62e', .35, .7), string: mat('#f1efe9', .6), red: mat('#c0392b', .7), blue: mat('#2f5fb5', .7), dark: mat('#2a2b2e', .5) });
  m.box('wood', [.5, .06, .4], [.0, .03, 0]); m.box('wood', [.07, 1.6, .1], [-.36, .86, 0]); m.box('gold', [.09, .1, .12], [-.36, .1, 0]);
  bar(m, 'wood', [.28, .1, 0], [.04, 1.2, 0], .2, .17); m.box('gold', [.2, .02, .17], [.29, .1, 0], [0, 0, .2]);
  for (let k = 0; k < 6; k++) { const t = k / 5, x0 = -.36 + t * .4, y0 = 1.66 - t * .3; m.sphere('wood', .06, [x0, y0, 0], [1, 1, 1], 7); if (k) { const t0 = (k - 1) / 5; bar(m, 'wood', [-.36 + t0 * .4, 1.66 - t0 * .3, 0], [x0, y0, 0], .1, .08); } }
  m.box('wood', [.14, .08, .1], [.02, 1.35, 0], [0, 0, -.5]);
  for (let i = 0; i < 20; i++) { const t = i / 19, c = i % 7 === 0 ? 'red' : i % 7 === 3 ? 'blue' : 'string'; bar(m, c, [.27 - t * .25 + .0, .18 + t * 1.0, 0], [-.3 + t * .32, 1.6 - t * .27, 0], .007, .007); }
  for (let i = 0; i < 7; i++) m.sphere('gold', .018, [-.28 + i * .06, .02, .22], [1, .5, 1], 5);
  return m;
}

function taikoDrum() {
  const m = new Model('taiko_drum', { wood: mat('#8a5f3c', .7), wood2: mat('#6a4a2c', .8), skin: mat('#efe6cf', .65), stud: mat('#2a2b2e', .5, .6), rope: mat('#c0392b', .8), stick: mat('#d9c58a', .8), band: mat('#2a2b2e', .6) });
  m.sphere('wood', .52, [0, .8, 0], [.8, 1, 1], 24); m.cyl('skin', .46, .46, .04, [.4, .8, 0], 24, [0, 0, HALF]); m.cyl('skin', .46, .46, .04, [-.4, .8, 0], 24, [0, 0, HALF]);
  for (const s of [-1, 1]) { m.cyl('wood2', .5, .5, .05, [s * .385, .8, 0], 24, [0, 0, HALF]); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; m.box('stud', [.03, .04, .04], [s * .405, .8 + Math.cos(a) * .485, Math.sin(a) * .485], [a, 0, 0]); } }
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .2; bar(m, 'rope', [-.4, .8 + Math.cos(a) * .48, Math.sin(a) * .48], [.4, .8 + Math.cos(a + .4) * .48, Math.sin(a + .4) * .48], .025, .025); }
  for (const s of [-1, 1]) { m.box('wood2', [.12, .35, 1.0], [s * .25, .2, 0]); m.box('wood2', [.1, .25, .8], [s * .25, .5, 0], [0, 0, 0]); bar(m, 'wood2', [s * .25, .55, .4], [s * .25, .2, .5], .1, .1); bar(m, 'wood2', [s * .25, .55, -.4], [s * .25, .2, -.5], .1, .1); }
  m.box('wood2', [1.0, .08, .12], [0, .12, .45]); m.box('wood2', [1.0, .08, .12], [0, .12, -.45]);
  for (const z of [-.3, .3]) m.cyl('stick', .018, .02, .55, [.55, .02 + .0, z], 6, [0, 0, HALF + .0]);
  return m;
}

// ---------------------------------------------------------------- toys

function rockingHorse() {
  const m = new Model('rocking_horse', { body: mat('#c9a56a', .7), paint: mat('#7a3a2a', .7), mane: mat('#2a1a10', .85), saddle: mat('#c0392b', .7), rocker: mat('#8a5f3c', .75), dark: mat('#1d1d1f', .7), white: mat('#f4f0e6', .7) });
  m.sphere('body', .3, [0, .6, 0], [.65, .75, 1.35], 14); m.sphere('paint', .25, [0, .68, .3], [.7, .8, 1.0], 12); limb(m, 'body', [0, .75, .3], [0, 1.05, .5], .13, .1, 8); m.sphere('body', .13, [0, 1.12, .58], [.9, 1, 1.3], 10); limb(m, 'body', [0, 1.1, .6], [0, 1.0, .78], .09, .06, 8);
  for (const s of [-1, 1]) { m.cyl('body', .02, .04, .1, [s * .06, 1.28, .52], 6); m.sphere('white', .02, [s * .1, 1.15, .66], [1, 1, 1], 5); m.sphere('dark', .012, [s * .1, 1.15, .68], [1, 1, 1], 4); }
  m.box('mane', [.04, .24, .3], [0, 1.08, .4], [.4, 0, 0]); m.box('saddle', [.3, .05, .35], [0, .93, -.02]); limb(m, 'mane', [0, .78, -.4], [0, .5, -.55], .05, .02, 6);
  for (const [x, z, zz] of [[-.14, .38, .45], [.14, .38, .45], [-.14, -.3, -.35], [.14, -.3, -.35]]) limb(m, 'body', [x, .5, z], [x * 1.2, .2, zz], .07, .05, 7);
  for (const s of [-1, 1]) { const pts = []; for (let k = 0; k <= 10; k++) { const t = (k / 10 - .5) * 2, x = t * .6, y = t * t * .08 + .02; pts.push([x, y]); } m.prism('rocker', [...pts, ...pts.map(([x, y]) => [x, y + .05]).reverse()], .04, [0, 0.0, s * .2].map((v, i) => i === 2 ? 0 : v).map((v, i) => i === 0 ? s * .17 : v), TURN); }
  return m;
}

function toyBlockPile() {
  const m = new Model('toy_block_pile', { r: mat('#d02a2a', .7), y: mat('#f0c81e', .7), b: mat('#2f5fb5', .7), g: mat('#3f9a5a', .7), w: mat('#f4f0e6', .7), o: mat('#e07a1f', .7) });
  const tones = ['r', 'y', 'b', 'g', 'w', 'o'], rnd = seeded(3);
  const cube = (x, y, z, s, yaw) => m.box(tones[Math.floor((x * 9 + y * 7 + z * 5 + 10) * 3) % 6], [s, s, s], [x, y + s / 2, z], [0, yaw, 0]);
  for (let i = 0; i < 4; i++) cube(-.22 + i * .15, 0, -.05 + (i % 2) * .03, .13, (rnd() - .5) * .4);
  for (let i = 0; i < 3; i++) cube(-.15 + i * .15, .13, .0, .13, (rnd() - .5) * .3);
  cube(0, .26, .0, .13, .2); cube(-.15, 0, .2, .13, .3); cube(.15, 0, .22, .13, -.2); cube(.3, 0, .1, .13, .5);
  m.cyl('y', .06, .06, .2, [.28, .1, -.15], 12); m.cyl('b', .05, .05, .16, [-.3, .08, .14], 12); m.cyl('r', .05, .05, .16, [.1, .39, 0], 12);
  m.prism('g', [[-.1, 0], [.1, 0], [0, .12]], .13, [-.05, .26, .22], [0, .3, 0]); m.box('o', [.2, .04, .1], [-.05, .02, -.28]); m.cyl('w', .04, .04, .12, [-.15, .06, -.28], 10); m.cyl('w', .04, .04, .12, [.05, .06, -.28], 10); m.box('o', [.22, .05, .1], [-.05, .15, -.28]);
  return m;
}

function toyTrainSet() {
  const m = new Model('toy_train_set', { rail: mat('#8a8e92', .4, .6), sleeper: mat('#8a5f3c', .8), red: mat('#c0392b', .55), blue: mat('#2f5fb5', .55), yellow: mat('#e0b02f', .55), wood: mat('#c9a56a', .75), wheel: mat('#2a2b2e', .6) });
  const R = .42, N = 20;
  for (let k = 0; k < N; k++) { const a = k * Math.PI * 2 / N; m.box('sleeper', [.14, .02, .04], [Math.cos(a) * R, .01, Math.sin(a) * R], [0, -a, 0]); }
  for (const r of [R - .045, R + .045]) for (let k = 0; k < N; k++) { const a0 = k * Math.PI * 2 / N, a1 = (k + 1) * Math.PI * 2 / N; bar(m, 'rail', [Math.cos(a0) * r, .035, Math.sin(a0) * r], [Math.cos(a1) * r, .035, Math.sin(a1) * r], .015, .015); }
  const car = (a, body, len, cab) => {
    const p = [Math.cos(a) * R, 0, Math.sin(a) * R], yaw = -a, put = (local, size, mt) => m.box(mt, size, at(yaw, local).map((v, i) => v + p[i]), [0, yaw, 0]);
    put([0, .08, 0], [.09, .07, len], body); if (cab) { put([0, .15, -.03], [.09, .08, .1], 'blue'); put([0, .13, .08], [.05, .05, .09], body); put([.0, .2, .1], [.025, .05, .025], 'wheel'); } else put([0, .13, 0], [.07, .04, len * .8], 'wood');
    for (const s of [-1, 1]) for (const dz of [-len * .3, len * .3]) { const w = at(yaw, [s * .05, .045, dz]); m.cyl('wheel', .03, .03, .02, [p[0] + w[0], .045, p[2] + w[2]], 8, [0, 0, HALF].map((v, i) => i === 1 ? 0 : v)); }
  };
  void car;
  const put = (a, body, len, cab) => { const p = [Math.cos(a) * R, 0, Math.sin(a) * R], yaw = -a, local = (l, size, mt, extra) => m.box(mt, size, at(yaw, l).map((v, i) => v + p[i]), [0, yaw, 0]); local([0, .08, 0], [.09, .07, len], body); if (cab) { local([0, .15, -.04], [.09, .08, .1], 'blue'); local([0, .13, .07], [.06, .05, .09], 'wheel'); local([0, .2, .09], [.025, .05, .025], 'wheel'); } else local([0, .13, 0], [.07, .04, len * .8], 'wood'); for (const s of [-1, 1]) for (const dz of [-len * .3, len * .3]) { const w = at(yaw, [s * .05, .045, dz]); m.box('wheel', [.015, .06, .06], [p[0] + w[0], .045, p[2] + w[2]], [0, yaw, 0]); } };
  put(0, 'red', .26, true); put(-.75, 'yellow', .22, false); put(-1.4, 'blue', .22, false);
  return m;
}

// ---------------------------------------------------------------- festival

function portableShrine() {
  const m = new Model('portable_shrine', { pole: mat('#6a4a2c', .8), lac: mat('#a3281f', .45, .2), black: mat('#1d1816', .4, .2), gold: mat('#d3a62e', .35, .75), gold2: mat('#b8892a', .4, .7), white: mat('#f4f0e6', .8), rope: mat('#c0392b', .8), door: mat('#2a2220', .5) });
  for (const s of [-1, 1]) m.box('pole', [.1, .1, 2.4], [s * .55, .25, 0]); for (const z of [-.7, .7]) m.box('pole', [1.2, .1, .1], [0, .35, z]);
  for (const s of [-1, 1]) for (const z of [-.4, .4]) m.box('black', [.08, .22, .08], [s * .4, .45, z]);
  m.box('black', [1.0, .12, 1.0], [0, .58, 0]); m.box('gold', [1.06, .05, 1.06], [0, .67, 0]); m.box('lac', [.8, .5, .8], [0, .95, 0]);
  for (let f = 0; f < 4; f++) { const yaw = FACES[f]; m.box('door', [.5, .38, .03], at(yaw, [0, .95, .41]), [0, yaw, 0]); m.box('gold', [.52, .03, .035], at(yaw, [0, 1.15, .41]), [0, yaw, 0]); m.box('gold', [.04, .12, .04], at(yaw, [.0, .95, .43]), [0, yaw, 0]); for (const x of [-.34, .34]) m.box('gold', [.06, .5, .06], at(yaw, [x, .95, .38]), [0, yaw, 0]); }
  m.box('gold', [.9, .06, .9], [0, 1.22, 0]); for (let i = 0; i < 8; i++) m.box('gold', [.04, .08, .04], [-.4 + i * .114, 1.27, .44]);
  frustum(m, 'gold', [.65, .65, .4, .4, .22], [0, 1.25, 0]); frustum(m, 'black', [.55, .55, .5, .5, .06], [0, 1.47, 0]); frustum(m, 'gold', [.5, .5, .08, .08, .55], [0, 1.53, 0]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { m.sphere('gold', .05, [sx * .64, 1.28, sz * .64], [1, 1, 1], 6); m.box('rope', [.015, .25, .015], [sx * .62, 1.14, sz * .62]); m.box('white', [.04, .1, .04], [sx * .62, .98, sz * .62]); }
  m.sphere('gold', .08, [0, 2.15, 0], [1, 1.3, 1], 8); cone(m, 'gold', .06, .01, .2, [0, 2.2, 0], 6); for (const s of [-1, 1]) m.box('gold2', [.28, .03, .12], [s * .16, 2.25, 0], [0, 0, s * .5]);
  m.box('gold', [1.0, .03, .03], [0, 1.15, .67]); for (let i = 0; i < 5; i++) m.sphere('gold2', .03, [-.4 + i * .2, 1.1, .68], [1, 1.5, 1], 5);
  return m;
}

function lanternString() {
  const m = new Model('lantern_string', { pole: mat('#8a5f3c', .85), rope: mat('#c9b27a', .9), red: mat('#c8302a', .6, 0, { emissive: '#7a1812' }), cap: mat('#1d1d1f', .6), white: mat('#f4f0e6', .8), base: mat('#8a867c', .95) });
  for (const x of [-2.0, 2.0]) { m.cyl('pole', .05, .06, 2.6, [x, 1.3, 0], 8); m.cyl('base', .2, .24, .12, [x, .06, 0], 10); m.box('pole', [.02, .02, .02], [x, 2.62, 0]); m.sphere('white', .04, [x, 2.65, 0], [1, 1, 1], 6); }
  let prev = [-2.0, 2.55, 0];
  for (let k = 1; k <= 10; k++) { const t = k / 10, p = [-2 + 4 * t, 2.55 - Math.sin(Math.PI * t) * .35, 0]; bar(m, 'rope', prev, p, .02, .02); prev = p; if (k < 10) { m.cyl('rope', .006, .006, .1, [p[0], p[1] - .05, 0], 4); m.sphere('red', .15, [p[0], p[1] - .26, 0], [1, 1.25, 1], 10); m.cyl('cap', .08, .08, .03, [p[0], p[1] - .11, 0], 8); m.cyl('cap', .08, .08, .03, [p[0], p[1] - .42, 0], 8); m.box('white', [.06, .1, .005], [p[0], p[1] - .26, .15]); } }
  return m;
}

function festivalFoodStall() {
  const m = new Model('festival_food_stall', { wood: mat('#8a5f3c', .85), wood2: mat('#6a4a2c', .85), red: mat('#c0392b', .75), white: mat('#f4f0e6', .8), blue: mat('#2a3c6e', .9), iron: mat('#2a2b2e', .5, .6), steel: mat('#b9c0c6', .3, .85), lamp: mat('#ffd98a', .3, 0, { emissive: '#d99b3a' }), food: mat('#c98a3a', .8), steam: mat('#f4f4f2', .95) });
  m.box('wood', [2.0, .9, .8], [0, .45, .0]); m.box('wood2', [2.1, .06, .9], [0, .93, 0]); m.box('iron', [.8, .04, .5], [-.4, .98, 0]); for (let k = 0; k < 4; k++) m.box('food', [.1, .05, .1], [-.7 + k * .15, 1.03, -.1 + (k % 2) * .15]); m.box('steel', [.5, .02, .3], [.55, .97, .05]);
  m.box('wood', [.6, .5, .3], [.6, 1.2, -.2]); for (const x of [-.9, .9]) { m.box('wood2', [.07, 2.4, .07], [x, 1.2, .5]); m.box('wood2', [.07, 2.4, .07], [x, 1.2, -.45]); }
  m.box('red', [2.2, .06, 1.2], [0, 2.32, .02], [.12, 0, 0]);
  for (let k = 0; k < 5; k++) m.box(k % 2 ? 'white' : 'red', [.4, .05, 1.0], [-.9 + k * .45, 2.4, .02], [.05, 0, 0]);
  for (let k = 0; k < 6; k++) m.box('blue', [.28, .5, .02], [-.78 + k * .31, 2.0, .52]); m.box('wood2', [1.9, .04, .04], [0, 2.26, .52]);
  for (const x of [-.7, .7]) { m.cyl('wood2', .005, .005, .2, [x, 2.15, .6], 4); m.sphere('lamp', .12, [x, 1.95, .6], [1, 1.2, 1], 8); }
  m.box('wood', [.9, .04, .2], [-.4, 1.35, -.4]); m.box('white', [.3, .22, .02], [.55, 1.5, .0]); for (let k = 0; k < 3; k++) m.sphere('steam', .08 + k * .02, [-.4 + k * .06, 1.2 + k * .22, 0], [1, 1, 1], 6);
  return m;
}

function goldfishScoopPool() {
  const m = new Model('goldfish_scoop_pool', { tub: mat('#2f6fb5', .5), rim: mat('#e9eef0', .5), water: mat('#3f8ac0', .45, .1), fish: mat('#e8631f', .55), fish2: mat('#f2b53a', .55), leg: mat('#8a5f3c', .85), net: mat('#f4f0e6', .8), handle: mat('#c9a56a', .8), weed: mat('#4f8a3c', .8) });
  legs(m, 'leg', 1.2, .8, .5, .08); m.box('leg', [1.2, .05, .8], [0, .5, 0]);
  m.box('tub', [1.3, .2, .9], [0, .62, 0]); m.box('rim', [1.34, .03, .94], [0, .74, 0]); m.box('water', [1.2, .02, .8], [0, .72, 0]);
  const rnd = seeded(5);
  for (let k = 0; k < 9; k++) { const x = (rnd() - .5) * 1.0, z = (rnd() - .5) * .6, yaw = rnd() * 6.28, c = k % 3 ? 'fish' : 'fish2'; m.sphere(c, .06, [x, .71, z], [1.6, .8, .8], 7, [0, yaw, 0]); m.box(c, [.06, .002, .06], [x - Math.cos(yaw) * .1, .71, z + Math.sin(yaw) * .1], [0, yaw, .0]); }
  m.sphere('weed', .08, [-.5, .71, .25], [1, 1.5, 1], 6);
  m.torus('handle', .06, .008, [.35, .76, .1], [HALF, 0, 0], Math.PI * 2, 4, 12); m.cyl('net', .055, .055, .004, [.35, .75, .1], 12); m.box('handle', [.2, .015, .015], [.47, .77, .1]);
  m.torus('handle', .06, .008, [-.2, .76, -.2], [HALF, 0, 0], Math.PI * 2, 4, 12); m.cyl('net', .055, .055, .004, [-.2, .75, -.2], 12); m.box('handle', [.2, .015, .015], [-.08, .77, -.2], [0, .5, 0]);
  m.cyl('rim', .1, .08, .12, [.55, .81, .55], 10); m.cyl('water', .08, .08, .01, [.55, .87, .55], 10);
  return m;
}

// ---------------------------------------------------------------- fantasy

function crystalPedestal() {
  const m = new Model('crystal_pedestal', { stone: mat('#8a867c', .93), stone2: mat('#6f6b63', .93), crystal: mat('#a070ff', .15, .1, { emissive: '#5a28c0' }), crystal2: mat('#c9a8ff', .15, .1, { emissive: '#7a48e0' }), ring: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), rune: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }) });
  m.box('stone2', [.8, .12, .8], [0, .06, 0]); m.box('stone', [.6, .5, .6], [0, .37, 0]); m.box('stone2', [.7, .08, .7], [0, .66, 0]); for (let f = 0; f < 4; f++) { const yaw = FACES[f]; m.box('rune', [.1, .02, .02], at(yaw, [0, .4, .31]), [0, yaw, 0]); m.box('rune', [.02, .16, .02], at(yaw, [0, .4, .31]), [0, yaw, 0]); }
  const crystal = (x, y, z, r, h, tilt) => { m.cyl('crystal', r, r, h * .7, [x, y, z], 6, [tilt, 0, tilt * .5]); m.cyl('crystal2', .02, r, h * .3, [x + Math.sin(tilt * .5) * h * .5, y + h * .5, z - Math.sin(tilt) * h * .5], 6, [tilt, 0, tilt * .5]); m.cyl('crystal2', r, .02, h * .25, [x - Math.sin(tilt * .5) * h * .45, y - h * .47, z + Math.sin(tilt) * h * .45], 6, [tilt, 0, tilt * .5]); };
  crystal(0, 1.25, 0, .16, .8, .1); crystal(.22, 1.0, .1, .08, .4, .4); crystal(-.2, 1.05, -.1, .07, .35, -.4);
  m.torus('ring', .36, .012, [0, 1.25, 0], [HALF - .2, 0, 0], Math.PI * 2, 4, 30); m.torus('ring', .46, .01, [0, 1.25, 0], [HALF + .3, .4, 0], Math.PI * 2, 4, 30);
  return m;
}

function treasureChest() {
  const m = new Model('treasure_chest', { wood: mat('#6a4a2c', .85), wood2: mat('#7a5634', .85), iron: mat('#3a3d41', .5, .7), gold: mat('#d3a62e', .35, .75), gem: mat('#c0222b', .2, .3), gem2: mat('#2f6fb5', .2, .3), lock: mat('#c9a24a', .4, .7) });
  m.box('wood', [.9, .4, .6], [0, .2, 0]); for (const x of [-.35, .35]) m.box('iron', [.07, .42, .64], [x, .21, 0]); m.box('iron', [.94, .05, .64], [0, .04, 0]);
  const arc = []; for (let i = 0; i <= 12; i++) { const a = Math.PI - i * Math.PI / 12; arc.push([Math.cos(a) * .3, Math.sin(a) * .22]); }
  m.prism('wood2', arc, .9, [0, .4, -.15], [-.0, HALF, 0].map((v, i) => i === 2 ? 0 : v));
  m.box('wood2', [.9, .02, .34], [0, .405, -.3]); for (const x of [-.35, .35]) { m.prism('iron', arc.map(([a, b]) => [a * 1.02, b * 1.04]), .07, [x, .4, -.15], [0, HALF, 0]); }
  m.box('lock', [.12, .14, .04], [0, .36, .31]); m.box('iron', [.04, .06, .03], [0, .34, .335]);
  for (let k = 0; k < 14; k++) m.cyl('gold', .05, .05, .012, [-.25 + (k % 7) * .08, .41 + (k > 6 ? .012 : 0), .12 + Math.floor(k / 7) * .06 - .1], 10, [0, 0, 0]);
  m.sphere('gem', .035, [.12, .44, .1], [1, 1, 1], 6); m.sphere('gem2', .03, [-.1, .43, .02], [1, 1, 1], 6); m.sphere('gold', .04, [.2, .43, 0], [1, .5, 1], 6);
  return m;
}

function witchCauldron() {
  const m = new Model('witch_cauldron', { iron: mat('#26282b', .55, .5), iron2: mat('#3a3d41', .55, .5), brew: mat('#6adf4a', .25, 0, { emissive: '#2a9a18' }), fire: mat('#ff7a1f', .5, 0, { emissive: '#d84a08' }), fire2: mat('#ffb040', .5, 0, { emissive: '#e08a10' }), log: mat('#6a4a2c', .88), ash: mat('#3a3633', .98), steam: mat('#e0f0d8', .9), bubble: mat('#a8f088', .3, 0, { emissive: '#4ab030' }) });
  m.cyl('ash', .5, .55, .05, [0, .025, 0], 14);
  for (let k = 0; k < 4; k++) { const a = k * 1.7 + .3; m.cyl('log', .06, .06, .6, [Math.cos(a) * .22, .1, Math.sin(a) * .22], 6, [HALF - .0, a, 0].map((v, i) => i === 0 ? HALF : v)); }
  for (let k = 0; k < 7; k++) { const a = k * .9; cone(m, k % 2 ? 'fire' : 'fire2', .1, .0, .35 + (k % 3) * .1, [Math.cos(a) * .2, .1, Math.sin(a) * .2], 6); }
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + .5; bar(m, 'iron', [Math.cos(a) * .3, .5, Math.sin(a) * .3], [Math.cos(a) * .42, .08, Math.sin(a) * .42], .06, .06); m.sphere('iron', .04, [Math.cos(a) * .42, .05, Math.sin(a) * .42], [1, .6, 1], 6); }
  m.sphere('iron', .5, [0, .78, 0], [1, .85, 1], 18); m.torus('iron2', .36, .055, [0, 1.06, 0], [HALF, 0, 0], Math.PI * 2, 6, 22); m.cyl('brew', .34, .34, .03, [0, 1.05, 0], 18);
  for (let k = 0; k < 6; k++) m.sphere('bubble', .03 + (k % 3) * .015, [Math.cos(k * 1.4) * .2, 1.09, Math.sin(k * 1.4) * .2], [1, 1, 1], 5);
  for (let k = 0; k < 3; k++) m.sphere('steam', .1 + k * .03, [.0 + k * .05, 1.25 + k * .15, 0], [1, 1, 1], 6);
  for (const s of [-1, 1]) m.box('iron2', [.14, .06, .06], [s * .55, .95, 0]);
  return m;
}

function runeCircleSlab() {
  const m = new Model('rune_circle_slab', { stone: mat('#7e7a72', .93), stone2: mat('#6a665e', .93), rune: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), moss: mat('#5d7040', .95) });
  m.cyl('stone2', 1.25, 1.3, .1, [0, .05, 0], 28); m.cyl('stone', 1.18, 1.18, .04, [0, .12, 0], 28);
  for (const r of [1.0, .7]) m.torus('rune', r, .018, [0, .15, 0], [HALF, 0, 0], Math.PI * 2, 4, 40);
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; m.box('rune', [.05, .014, .16 + (k % 3) * .04], [Math.cos(a) * .85, .15, Math.sin(a) * .85], [0, -a, 0]); }
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, b = a + Math.PI * 2 / 3; bar(m, 'rune', [Math.cos(a) * .66, .155, Math.sin(a) * .66], [Math.cos(b) * .66, .155, Math.sin(b) * .66], .02, .014); }
  m.cyl('rune', .12, .12, .02, [0, .15, 0], 10); for (const [x, z, s] of [[.9, .9, 1], [-1.0, .5, 2]]) m.sphere('moss', .12, [x, .12, z], [1.5, .4, 1], 6);
  return m;
}

// ---------------------------------------------------------------- sf

function hoverCargoPod() {
  const m = new Model('hover_cargo_pod', { shell: mat('#eef1f2', .3, .3), stripe: mat('#2f6fb5', .4, .3), dark: mat('#2a2b2e', .5, .4), glow: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), glass: mat('#2a4a63', .15, .4), steel: mat('#8d949a', .4, .7) });
  m.sphere('shell', .9, [0, .68, 0], [.78, .62, 1], 24); m.torus('stripe', .72, .03, [0, .68, .3], [0, 0, 0], Math.PI * 2, 4, 28);
  for (const s of [-1, 1]) { m.box('dark', [.03, .4, .7], [s * .7, .7, -.05]); m.box('stripe', [.034, .08, .7], [s * .7, .92, -.05]); m.box('steel', [.04, .05, .1], [s * .72, .68, -.3]); }
  m.sphere('glass', .26, [0, .8, .72], [1, .8, .8], 14);
  m.torus('glow', .45, .05, [0, .2, 0], [HALF, 0, 0], Math.PI * 2, 6, 24); m.cyl('glow', .4, .4, .02, [0, .14, 0], 20);
  for (const [x, z] of [[-.4, -.4], [.4, -.4], [-.4, .5], [.4, .5]]) { m.box('steel', [.06, .14, .06], [x, .07, z]); m.box('dark', [.14, .03, .14], [x, .015, z]); }
  for (const s of [-1, 1]) { m.box('shell', [.03, .22, .3], [s * .3, .86, -.85], [0, 0, s * .3]); m.cyl('steel', .06, .08, .12, [s * .28, .5, -.85], 8, [HALF, 0, 0]); m.cyl('glow', .045, .045, .02, [s * .28, .5, -.92], 8, [HALF, 0, 0]); }
  return m;
}

function serviceRobot() {
  const m = new Model('service_robot', { shell: mat('#eef1f2', .3, .3), dark: mat('#2a2b2e', .5, .4), blue: mat('#2f6fb5', .4, .3), eye: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), steel: mat('#8d949a', .4, .7), tyre: mat('#1b1b1d', .9), panel: mat('#3a3d41', .5, .4), led: mat('#ffb040', .3, 0, { emissive: '#e08a10' }) });
  m.cyl('dark', .26, .3, .14, [0, .17, 0], 16); for (const [x, z] of [[-.2, -.1], [.2, -.1], [0, .2]]) { m.cyl('tyre', .07, .07, .06, [x, .07, z], 10, [0, 0, HALF]); }
  m.cyl('shell', .22, .26, .6, [0, .6, 0], 16); m.box('panel', [.22, .16, .02], [0, .66, .24], [-.1, 0, 0]); for (let k = 0; k < 3; k++) m.sphere('led', .015, [-.06 + k * .06, .55, .25], [1, 1, 1], 4); m.torus('blue', .24, .02, [0, .85, 0], [HALF, 0, 0], Math.PI * 2, 4, 20);
  m.cyl('steel', .06, .08, .1, [0, .93, 0], 8); m.sphere('shell', .2, [0, 1.1, 0], [1, .9, 1], 16); m.box('dark', [.28, .09, .06], [0, 1.1, .17]); for (const x of [-.07, .07]) m.sphere('eye', .022, [x, 1.1, .205], [1, 1, .5], 5);
  m.cyl('steel', .01, .01, .18, [.09, 1.38, 0], 5); m.sphere('led', .02, [.09, 1.48, 0], [1, 1, 1], 5);
  for (const s of [-1, 1]) { m.sphere('steel', .06, [s * .3, .8, 0], [1, 1, 1], 8); bar(m, 'shell', [s * .3, .8, 0], [s * .36, .5, .12], .07, .07); m.sphere('steel', .05, [s * .36, .5, .12], [1, 1, 1], 8); m.box('dark', [.04, .1, .04], [s * .38, .42, .16]); m.box('dark', [.04, .1, .04], [s * .32, .42, .16]); }
  return m;
}

function teleporterPad() {
  const m = new Model('teleporter_pad', { metal: mat('#6a7077', .4, .7), dark: mat('#2a2b2e', .5, .4), glow: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), beam: mat('#b9f0ff', .2, 0, { emissive: '#5ac0e0' }), white: mat('#eef1f2', .4, .3), warn: mat('#e0b02f', .6) });
  m.cyl('metal', 1.3, 1.35, .2, [0, .1, 0], 28); m.cyl('dark', 1.1, 1.1, .03, [0, .215, 0], 28); m.torus('glow', 1.0, .03, [0, .23, 0], [HALF, 0, 0], Math.PI * 2, 4, 40); m.torus('glow', .6, .02, [0, .23, 0], [HALF, 0, 0], Math.PI * 2, 4, 32);
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; m.box('warn', [.12, .02, .05], [Math.cos(a) * 1.22, .205, Math.sin(a) * 1.22], [0, -a, 0]); }
  for (const s of [-1, 1]) { m.box('metal', [.3, 2.6, .3], [s * 1.0, 1.5, -.5]); m.box('glow', [.06, 2.2, .05], [s * 1.0, 1.5, -.33]); m.box('dark', [.34, .12, .34], [s * 1.0, .26, -.5]); m.box('white', [.2, .2, .2], [s * 1.0, 2.9, -.5]); }
  m.box('metal', [2.3, .24, .3], [0, 2.7, -.5]); m.box('glow', [1.9, .05, .05], [0, 2.7, -.34]);
  m.cyl('beam', .62, .62, 2.3, [0, 1.4, 0], 20); m.sphere('beam', .15, [0, 1.4, 0], [1, 1, 1], 8);
  m.box('dark', [.5, .6, .35], [1.5, .3, .8]); m.box('glow', [.3, .16, .02], [1.5, .52, .98]);
  return m;
}

function energyCoreReactor() {
  const m = new Model('energy_core_reactor', { metal: mat('#6a7077', .4, .7), dark: mat('#2a2b2e', .5, .4), glass: glassMat('#bfe2ee', .35), core: mat('#ffe9a0', .2, 0, { emissive: '#ffb030' }), coil: mat('#7fe0ff', .3, 0, { emissive: '#2aa0d0' }), pipe: mat('#b9c0c6', .3, .85), warn: mat('#e0b02f', .6) });
  m.cyl('metal', .85, .9, .3, [0, .15, 0], 20); m.cyl('dark', .6, .65, .12, [0, .36, 0], 20); for (let k = 0; k < 8; k++) m.box('warn', [.12, .02, .1], [Math.cos(k * .785) * .78, .31, Math.sin(k * .785) * .78], [0, -k * .785, 0]);
  m.cyl('glass', .5, .5, 1.7, [0, 1.3, 0], 24); for (const y of [.55, 1.3, 2.05]) m.torus('metal', .52, .05, [0, y, 0], [HALF, 0, 0], Math.PI * 2, 5, 24);
  m.sphere('core', .3, [0, 1.3, 0], [1, 1.1, 1], 14); m.cyl('core', .06, .06, 1.5, [0, 1.3, 0], 8); for (const y of [.9, 1.7]) m.torus('coil', .34, .03, [0, y, 0], [HALF, 0, 0], Math.PI * 2, 4, 20);
  m.cyl('metal', .55, .5, .2, [0, 2.25, 0], 20); m.cyl('dark', .3, .3, .2, [0, 2.45, 0], 14); m.cyl('pipe', .1, .1, .3, [0, 2.65, 0], 10);
  for (const s of [-1, 1]) { bar(m, 'pipe', [s * .5, 2.2, 0], [s * .75, 2.0, 0], .12, .12); m.cyl('pipe', .1, .1, 1.6, [s * .8, 1.15, 0], 10); bar(m, 'pipe', [s * .8, .4, 0], [s * .6, .35, 0], .12, .12); m.torus('coil', .13, .02, [s * .8, 1.0, 0], [HALF, 0, 0], Math.PI * 2, 4, 12); }
  return m;
}

// ---------------------------------------------------------------- outdoor equipment

function playgroundSlide() {
  const m = new Model('playground_slide', { frame: mat('#2f6fb5', .55, .2), slide: mat('#e0b02f', .4, .3), rail: mat('#c0392b', .55), step: mat('#b9c0c6', .35, .8), roof: mat('#c0392b', .6), deck: mat('#8a5f3c', .85) });
  for (const x of [-.45, .45]) for (const z of [-1.1, -.1]) m.cyl('frame', .04, .04, 1.9, [x, .95, z], 8);
  m.box('deck', [1.0, .06, 1.0], [0, 1.2, -.6]); for (const x of [-.45, .45]) { m.box('rail', [.04, .04, 1.0], [x, 1.55, -.6]); m.box('rail', [.04, .04, 1.0], [x, 1.35, -.6]); } m.box('rail', [1.0, .04, .04], [0, 1.55, -1.1]); m.box('rail', [1.0, .04, .04], [0, 1.35, -1.1]);
  m.box('roof', [1.2, .05, 1.2], [0, 1.95, -.6]); for (let k = 0; k < 3; k++) m.box('roof', [1.2 - k * .3, .04, 1.2 - k * .3], [0, 1.99 + k * .05, -.6]);
  for (const x of [-.3, .3]) bar(m, 'step', [x, 0, -1.7], [x, 1.2, -1.1], .05, .04); for (let k = 1; k <= 5; k++) m.box('step', [.6, .035, .07], [0, k * .2, -1.7 + k * .1]);
  const path = [[1.2, -.05], [1.0, .4], [.7, .95], [.42, 1.4], [.3, 1.95]];
  for (let i = 0; i < path.length - 1; i++) { const [y0, z0] = path[i], [y1, z1] = path[i + 1]; bar(m, 'slide', [0, y0 + .02, z0], [0, y1 + .02, z1], .5, .035); for (const x of [-.27, .27]) bar(m, 'rail', [x, y0 + .1, z0], [x, y1 + .1, z1], .04, .12); }
  m.box('slide', [.5, .035, .1], [0, .32, 2.0]); for (const x of [-.45, .45]) m.box('frame', [.05, .05, 1.4], [x, 1.9, -.6]);
  return m;
}

function swingSet() {
  const m = new Model('swing_set', { frame: mat('#6a7077', .45, .7), chain: mat('#9aa1a6', .35, .85), seat: mat('#c0392b', .7), seat2: mat('#2f6fb5', .7), hook: mat('#2a2b2e', .5, .5) });
  for (const x of [-1.6, 1.6]) for (const z of [-1, 1]) bar(m, 'frame', [x, 2.3, 0], [x * 1.04, 0, z * .75], .09, .09);
  bar(m, 'frame', [-1.65, 2.3, 0], [1.65, 2.3, 0], .1, .1); for (const x of [-1.6, 1.6]) m.box('frame', [.06, .06, 1.5], [x * 1.04, .35, 0]);
  [[-.6, 'seat'], [.6, 'seat2']].forEach(([x, c]) => { for (const dx of [-.2, .2]) { m.box('hook', [.05, .05, .06], [x + dx, 2.28, 0]); for (let k = 0; k < 9; k++) m.box('chain', [.02, .15, .01], [x + dx, 2.1 - k * .19, 0]); } m.box(c, [.5, .04, .22], [x, .45, 0]); for (const dx of [-.2, .2]) m.box('hook', [.03, .1, .03], [x + dx, .5, 0]); });
  return m;
}

function backrestParkBench() {
  const m = new Model('backrest_park_bench', { iron: mat('#2a2b2e', .5, .6), wood: mat('#a8602f', .75), wood2: mat('#8a4a24', .75) });
  for (const x of [-.8, .8]) { m.box('iron', [.06, .45, .06], [x, .22, -.2]); m.box('iron', [.06, .45, .06], [x, .22, .2]); bar(m, 'iron', [x, .45, .22], [x, .9, -.28], .06, .06); m.box('iron', [.06, .06, .5], [x, .45, 0]); m.box('iron', [.07, .05, .5], [x, .62, .04]); m.box('iron', [.06, .3, .06], [x, .48, .26]); m.sphere('iron', .05, [x, .66, .27], [1, 1, 1], 7); m.box('iron', [.06, .06, .4], [x, .08, 0]); }
  for (let k = 0; k < 4; k++) m.box(k % 2 ? 'wood' : 'wood2', [1.8, .035, .1], [0, .47, -.17 + k * .12]);
  for (let k = 0; k < 4; k++) m.box(k % 2 ? 'wood' : 'wood2', [1.8, .1, .03], [0, .6 + k * .1, -.24 - k * .045], [-.18, 0, 0]);
  m.box('iron', [1.7, .03, .03], [0, .25, -.2]);
  return m;
}

function busStopShelter() {
  const m = new Model('bus_stop_shelter', { frame: mat('#6a7077', .45, .7), glass: glassMat('#bfe2ee', .35), roof: mat('#2f5d8c', .5, .3), seat: mat('#8a5f3c', .8), board: mat('#f4f0e6', .7), sign: mat('#c0392b', .5), pole: mat('#9aa1a6', .4, .7), ad: mat('#e0b02f', .5), dark: mat('#2a2b2e', .6) });
  for (const x of [-1.45, 1.45]) { m.box('frame', [.07, 2.4, .07], [x, 1.2, -.6]); m.box('frame', [.07, 2.4, .07], [x, 1.2, .6]); }
  m.box('roof', [3.1, .1, 1.4], [0, 2.45, 0], [.04, 0, 0]); m.box('frame', [3.1, .06, .06], [0, 2.38, .62]);
  m.box('glass', [2.9, 1.9, .03], [0, 1.25, -.6]); for (const x of [-.95, 0, .95]) m.box('frame', [.04, 1.9, .05], [x, 1.25, -.6]); for (const x of [-1.45, 1.45]) m.box('glass', [.03, 1.9, 1.1], [x, 1.25, 0]); m.box('frame', [2.9, .05, .05], [0, .28, -.6]);
  m.box('seat', [1.8, .05, .4], [.2, .5, -.38]); for (const x of [-.6, .6, 1.0]) m.box('frame', [.04, .5, .35], [x - .0, .25, -.38]); m.box('seat', [1.8, .3, .03], [.2, .78, -.55], [-.15, 0, 0]);
  m.box('board', [.6, .9, .04], [-1.1, 1.4, -.57]); for (let r = 0; r < 4; r++) m.box('dark', [.5, .03, .005], [-1.1, 1.65 - r * .14, -.545]); m.box('ad', [.7, 1.1, .05], [1.0, 1.4, -.57]);
  m.cyl('pole', .04, .05, 3.0, [1.9, 1.5, .5], 8); m.cyl('sign', .28, .28, .03, [1.9, 2.85, .5], 16, [HALF, 0, 0]); m.box('board', [.28, .2, .02], [1.9, 2.85, .52]); m.box('pole', [.4, .02, .02], [1.9, 2.5, .52]);
  return m;
}

function bicycleRack() {
  const m = new Model('bicycle_rack', { tube: mat('#9aa1a6', .35, .85), base: mat('#2a2b2e', .5, .6), tip: mat('#c0392b', .6) });
  m.box('base', [2.2, .04, .06], [0, .02, -.2]); m.box('base', [2.2, .04, .06], [0, .02, .2]);
  for (let k = 0; k < 6; k++) { const x = -1.0 + k * .4; for (const z of [-.2, .2]) m.cyl('tube', .025, .025, .7, [x, .39, z], 8); const pts = [[-.2, .72], [-.1, .82], [.1, .82], [.2, .72]]; for (let i = 0; i < 3; i++) bar(m, 'tube', [x, pts[i][1], pts[i][0]], [x, pts[i + 1][1], pts[i + 1][0]], .05, .05); m.sphere('tip', .03, [x, .84, 0], [1, .5, 1], 6); }
  return m;
}

function streetHydrant() {
  const m = new Model('street_hydrant', { red: mat('#c0222b', .45, .3), red2: mat('#9a1a22', .5, .3), cap: mat('#8d949a', .4, .7), chain: mat('#6a7077', .4, .8), yellow: mat('#e0b02f', .6) });
  m.cyl('red2', .17, .19, .08, [0, .04, 0], 14); m.cyl('red', .12, .13, .5, [0, .33, 0], 14); m.cyl('red2', .14, .14, .05, [0, .26, 0], 14); m.sphere('red', .12, [0, .58, 0], [1, .8, 1], 12); m.cyl('cap', .05, .05, .05, [0, .7, 0], 6);
  for (const s of [-1, 1]) { m.cyl('red', .06, .06, .16, [s * .16, .38, 0], 10, [0, 0, HALF]); m.cyl('cap', .075, .075, .035, [s * .26, .38, 0], 10, [0, 0, HALF]); m.sphere('cap', .02, [s * .27, .38, 0], [1, 1, 1], 5); }
  m.cyl('red', .08, .08, .12, [0, .36, .17], 10, [HALF, 0, 0]); m.cyl('cap', .1, .1, .03, [0, .36, .25], 10, [HALF, 0, 0]); m.box('yellow', [.26, .03, .01], [0, .5, .13]);
  for (let k = 0; k < 5; k++) m.box('chain', [.012, .03, .012], [-.07 + k * .035, .42 - Math.sin(k * .8) * .03, .22]);
  return m;
}

function trafficSignal() {
  const m = new Model('traffic_signal', { pole: mat('#6a7077', .45, .6), box: mat('#2a2b2e', .5, .4), red: mat('#ff3b30', .3, 0, { emissive: '#e01408' }), yel: mat('#6a5a18', .5), grn: mat('#1a4a2a', .5), visor: mat('#1d1d1f', .6), base: mat('#8a867c', .93) });
  m.cyl('base', .16, .2, .2, [0, .1, -.6], 12); m.cyl('pole', .06, .08, 4.1, [0, 2.15, -.6], 10);
  bar(m, 'pole', [0, 4.1, -.6], [0, 4.4, .0], .08, .08); bar(m, 'pole', [0, 4.4, .0], [0, 4.4, .7], .07, .07); bar(m, 'pole', [0, 3.6, -.6], [0, 4.2, -.1], .05, .05);
  for (const [z, face] of [[.35, 1], [-.7, -1]]) { m.box('box', [.3, .9, .22], [0, 4.0, z]); for (let k = 0; k < 3; k++) { const y = 4.25 - k * .28, c = ['red', 'yel', 'grn'][k]; m.cyl(c, .09, .09, .03, [0, y, z + face * .115], 12, [HALF, 0, 0]); m.box('visor', [.2, .03, .14], [0, y + .1, z + face * .16]); } }
  m.box('box', [.36, .96, .03], [0, 4.0, .22]); m.box('pole', [.2, .06, .3], [0, 4.45, .35]);
  return m;
}

// ---------------------------------------------------------------- plants

function bonsaiOnStand() {
  const m = new Model('bonsai_on_stand', { wood: mat('#6a4a2c', .8), wood2: mat('#8a5f3c', .8), pot: mat('#2f4a6a', .45), pot2: mat('#d9d2c0', .5), soil: mat('#4a3a2a', .95), bark: mat('#5a4636', .93), leaf: mat('#3a6a3a', .88), leaf2: mat('#4a7a42', .88), moss: mat('#6a8a42', .98), stone: mat('#8a867c', .95) });
  m.box('wood', [.62, .04, .4], [0, .3, 0]); legs(m, 'wood', .56, .34, .28, .05); m.box('wood2', [.6, .03, .38], [0, .33, 0]); m.box('wood2', [.5, .03, .05], [0, .1, .17]);
  m.box('pot', [.34, .07, .22], [0, .39, 0]); m.box('pot', [.3, .03, .18], [0, .44, 0]); m.box('pot2', [.36, .02, .24], [0, .43, 0]); m.box('soil', [.3, .02, .18], [0, .455, 0]); m.sphere('moss', .09, [-.1, .46, .04], [1.6, .4, 1], 6); m.sphere('moss', .06, [.12, .46, -.04], [1.5, .4, 1], 6); rock(m, 'stone', { radius: .04, seed: 3, squash: [1.3, .8, 1], rough: .3, detail: 1 }, [.1, .47, .06]);
  limb(m, 'bark', [-.05, .46, 0], [-.1, .58, .02], .035, .028, 7); limb(m, 'bark', [-.1, .58, .02], [.02, .66, -.02], .03, .02, 7); limb(m, 'bark', [.02, .66, -.02], [-.04, .74, .01], .022, .015, 6); limb(m, 'bark', [-.1, .58, .02], [-.22, .62, .04], .02, .012, 6); limb(m, 'bark', [.02, .66, -.02], [.14, .68, 0], .018, .012, 6);
  for (const [x, y, z, r, c] of [[-.22, .66, .04, .09, 'leaf'], [.14, .72, 0, .08, 'leaf2'], [-.04, .8, .01, .1, 'leaf'], [.0, .7, .08, .07, 'leaf2'], [-.12, .72, -.06, .07, 'leaf']]) m.sphere(c, r, [x, y, z], [1.4, .55, 1.3], 8);
  return m;
}

function tallFoliagePlant() {
  const m = new Model('tall_foliage_plant', { pot: mat('#f1efe9', .4), pot2: mat('#d9d2c0', .5), soil: mat('#4a3a2a', .95), trunk: mat('#7a6a4a', .9), leaf: mat('#2f6a38', .55), leaf2: mat('#3f7f45', .55), leaf3: mat('#245a30', .55) });
  m.cyl('pot', .38, .28, .62, [0, .31, 0], 20); m.torus('pot2', .39, .03, [0, .62, 0], [HALF, 0, 0], Math.PI * 2, 5, 22); m.cyl('soil', .34, .34, .03, [0, .62, 0], 18);
  limb(m, 'trunk', [0, .6, 0], [.02, 1.2, 0], .06, .04, 7); limb(m, 'trunk', [.02, 1.2, 0], [-.04, 1.8, .02], .04, .03, 7);
  const rnd = seeded(9), tones = ['leaf', 'leaf2', 'leaf3'];
  for (let i = 0; i < 22; i++) { const t = i / 22, y = .85 + t * 1.15, a = i * 2.4 + rnd(), e = .5 - t * .2 + (rnd() - .5) * .3; blade(m, tones[i % 3], [(.02 - t * .06), y, 0], a, e, .55 + (1 - t) * .15, .2, 4, .02); }
  return m;
}

// ---------------------------------------------------------------- paper (signs and boards; panels are left blank on purpose)

function aFrameSignboard() {
  const m = new Model('a_frame_signboard', { frame: mat('#8a5f3c', .8), board: mat('#26302c', .9), chalk: mat('#f4f0e6', .9), foot: mat('#6a4a2c', .85), hinge: mat('#2a2b2e', .5, .6) });
  for (const s of [-1, 1]) { const z = s * .2, rot = [-s * .2, 0, 0]; m.box('frame', [.64, .98, .035], [0, .5, z], rot); m.box('board', [.5, .76, .02], [0, .52, z + s * .03], rot); m.box('foot', [.7, .04, .06], [0, .02, s * .38]); }
  m.box('hinge', [.7, .04, .05], [0, 1.0, 0]);
  const zAt = y => .2 - (y - .52) * .2 + .045; for (let k = 0; k < 3; k++) m.box('chalk', [.34, .012, .005], [0, .72 - k * .12, zAt(.72 - k * .12)], [-.2, 0, 0]); m.torus('chalk', .08, .006, [0, .38, zAt(.38)], [-.2, 0, 0], Math.PI * 2, 4, 14); m.box('chalk', [.4, .012, .005], [0, .86, zAt(.86)], [-.2, 0, 0]);
  m.box('hinge', [.5, .03, .03], [0, .5, 0]); m.box('frame', [.04, .04, .4], [.3, .5, 0]); m.box('frame', [.04, .04, .4], [-.3, .5, 0]);
  return m;
}

function directionSignpost() {
  const m = new Model('direction_signpost', { pole: mat('#6a4a2c', .85), a: mat('#c0392b', .6), b: mat('#2f6fb5', .6), c: mat('#e0b02f', .6), white: mat('#f4f0e6', .8), cap: mat('#2a2b2e', .5), base: mat('#8a867c', .95) });
  m.cyl('base', .2, .26, .12, [0, .06, 0], 10); m.cyl('pole', .06, .07, 2.4, [0, 1.2, 0], 8); m.sphere('cap', .08, [0, 2.45, 0], [1, 1, 1], 8);
  const arrow = (mt, y, yaw, len) => { const pts = [[-len / 2, -.12], [len / 2 - .16, -.12], [len / 2 + .12, 0], [len / 2 - .16, .12], [-len / 2, .12]]; m.prism(mt, pts, .04, at(yaw, [len * .0, y, .08]), [0, yaw, 0]); m.box('white', [len * .6, .02, .005], at(yaw, [0, y, .1]), [0, yaw, 0]); };
  arrow('a', 2.1, .3, .8); arrow('b', 1.7, -HALF * .8, .7); arrow('c', 1.3, Math.PI * .85, .75);
  return m;
}

function noticeBoard() {
  const m = new Model('notice_board', { post: mat('#6a4a2c', .85), cork: mat('#c9a56a', .9), frame: mat('#8a5f3c', .8), roof: mat('#7a3b2c', .75), paper: mat('#f4f0e6', .9), paper2: mat('#f2e6a8', .9), paper3: mat('#cfe0ea', .9), pin: mat('#c0392b', .6), base: mat('#8a867c', .95) });
  for (const x of [-.68, .68]) { m.box('post', [.1, 1.8, .1], [x, .9, 0]); m.box('base', [.2, .08, .2], [x, .04, 0]); }
  m.box('frame', [1.4, .94, .06], [0, 1.25, .0]); m.box('cork', [1.28, .82, .04], [0, 1.25, .03]);
  m.prism('roof', [[-.85, 0], [0, .35], [.85, 0], [.85, -.06], [0, .29], [-.85, -.06]], .45, [0, 1.8, 0]);
  const sheets = [[-.4, 1.4, .3, .4, 'paper', .05], [.0, 1.35, .28, .36, 'paper2', -.04], [.4, 1.42, .3, .38, 'paper3', .03], [-.35, 1.0, .34, .26, 'paper2', -.03], [.15, 1.05, .36, .3, 'paper', .04], [.5, 1.0, .24, .28, 'paper3', -.05]];
  for (const [x, y, w, h, c, r] of sheets) { m.box(c, [w, h, .008], [x, y, .055], [0, 0, r]); m.sphere('pin', .016, [x, y + h * .4, .062], [1, 1, .6], 5); for (let k = 0; k < 3; k++) m.box('cork', [w * .7, .01, .002], [x, y + h * .15 - k * .06, .062], [0, 0, r]); }
  return m;
}

function noboriFlags() {
  const m = new Model('nobori_flags', { pole: mat('#e9e2cc', .7), red: mat('#c8302a', .8), white: mat('#f4f0e6', .85), blue: mat('#2a3c6e', .85), base: mat('#8a867c', .95), cap: mat('#2a2b2e', .6) });
  [[-.35, 'red', 'white'], [.35, 'blue', 'white']].forEach(([x, c, s]) => {
    m.cyl('base', .2, .22, .1, [x, .05, 0], 10); m.cyl('pole', .025, .03, 3.4, [x, 1.75, 0], 8); m.sphere('cap', .035, [x, 3.48, 0], [1, 1, 1], 6); m.box('pole', [.46, .025, .025], [x + .02, 3.3, 0]);
    for (let i = 0; i < 8; i++) { const y = 3.28 - i * .36; m.box(c, [.36, .34, .012], [x + .22 + Math.sin(i * .5) * .015, y - .17, .0 + Math.sin(i * .5) * .03]); }
    m.box(s, [.36, .05, .014], [x + .22, 1.3, 0]); m.box(s, [.36, .05, .014], [x + .22, 2.2, 0]); m.cyl(s, .12, .12, .014, [x + .22, 2.7, 0], 14, [HALF, 0, 0]);
  });
  return m;
}

function bannerBetweenPoles() {
  const m = new Model('banner_between_poles', { pole: mat('#9aa1a6', .4, .7), cloth: mat('#f4f0e6', .85), stripe: mat('#2f6fb5', .8), stripe2: mat('#c0392b', .8), rope: mat('#c9b27a', .9), base: mat('#8a867c', .95), stake: mat('#6a4a2c', .85) });
  for (const x of [-2.1, 2.1]) { m.cyl('base', .22, .26, .12, [x, .06, 0], 10); m.cyl('pole', .035, .045, 3.7, [x, 1.9, 0], 8); m.sphere('base', .05, [x, 3.78, 0], [1, 1, 1], 6); for (const z of [-1, 1]) { bar(m, 'rope', [x, 3.3, 0], [x * 1.1, 0, z * .9], .015, .015); m.box('stake', [.04, .2, .04], [x * 1.1, .05, z * .9]); } }
  m.box('rope', [4.2, .02, .02], [0, 3.62, 0]); m.box('cloth', [3.9, 1.0, .02], [0, 3.1, 0]); m.box('stripe', [3.9, .08, .022], [0, 3.5, 0]); m.box('stripe', [3.9, .08, .022], [0, 2.7, 0]); m.box('stripe2', [1.2, .3, .024], [0, 3.1, 0]); for (let k = 0; k < 9; k++) m.box('rope', [.02, .08, .02], [-1.9 + k * .475, 3.57, 0]);
  m.box('pole', [3.9, .03, .03], [0, 2.58, 0]);
  return m;
}

function bracketShopSign() {
  const m = new Model('bracket_shop_sign', { post: mat('#4a3322', .88), iron: mat('#2a2b2e', .5, .6), board: mat('#8a5f3c', .8), board2: mat('#d3a62e', .45, .6), paint: mat('#2f5fb5', .7), base: mat('#8a867c', .95), chain: mat('#6a7077', .4, .8) });
  m.cyl('base', .18, .24, .14, [0, .07, 0], 10); m.cyl('post', .07, .09, 2.2, [0, 1.1, 0], 8); m.sphere('iron', .07, [0, 2.24, 0], [1, 1, 1], 8);
  bar(m, 'iron', [0, 1.95, 0], [.9, 1.95, 0], .05, .05); bar(m, 'iron', [0, 1.45, 0], [.75, 1.93, 0], .035, .035); m.torus('iron', .1, .015, [.35, 1.78, 0], [0, 0, 0], Math.PI * 2, 4, 14); m.torus('iron', .07, .012, [.62, 1.88, 0], [0, 0, 0], Math.PI * 2, 4, 12); m.sphere('iron', .04, [.92, 1.95, 0], [1, 1, 1], 6);
  for (const x of [.45, .85]) m.box('chain', [.012, .22, .012], [x, 1.83, 0]);
  m.box('board', [.7, .5, .05], [.65, 1.56, 0]); m.box('board2', [.72, .04, .06], [.65, 1.82, 0]); m.box('board2', [.72, .04, .06], [.65, 1.3, 0]); m.cyl('paint', .15, .15, .02, [.65, 1.56, .03], 16, [HALF, 0, 0]); m.cyl('board2', .09, .09, .02, [.65, 1.56, .04], 14, [HALF, 0, 0]); m.box('paint', [.5, .03, .012], [.65, 1.4, .032]);
  return m;
}

function touristMapBoard() {
  const m = new Model('tourist_map_board', { post: mat('#6a4a2c', .85), frame: mat('#8a5f3c', .8), roof: mat('#2f5d4a', .7), sea: mat('#7fb8d4', .6), land: mat('#8fbf6a', .75), land2: mat('#c9b27a', .75), road: mat('#f4f0e6', .7), water: mat('#4a90c0', .5), pin: mat('#c0392b', .55), base: mat('#8a867c', .95), dark: mat('#3a3d41', .7) });
  for (const x of [-.95, .95]) { m.box('post', [.12, 1.9, .12], [x, .95, 0]); m.box('base', [.22, .08, .22], [x, .04, 0]); }
  m.box('frame', [1.9, 1.2, .07], [0, 1.25, 0]); m.box('sea', [1.76, 1.06, .03], [0, 1.25, .04]);
  m.prism('roof', [[-1.1, 0], [0, .4], [1.1, 0], [1.1, -.06], [0, .34], [-1.1, -.06]], .55, [0, 1.85, 0]);
  const patches = [[-.35, 1.35, .9, .7, 'land', .2], [.5, 1.0, .6, .5, 'land2', -.1], [.55, 1.5, .4, .3, 'land', .3], [-.65, .95, .35, .25, 'land2', 0]];
  for (const [x, y, w, h, c, r] of patches) m.box(c, [w, h, .012], [x, y, .06], [0, 0, r]);
  m.cyl('water', .14, .14, .014, [-.2, 1.3, .07], 14, [HALF, 0, 0]); m.cyl('water', .1, .1, .014, [.15, 1.2, .07], 12, [HALF, 0, 0]);
  const roads = [[[-.8, 1.0], [-.2, 1.1]], [[-.2, 1.1], [.3, 1.4]], [[-.2, 1.1], [.2, .85]], [[.2, .85], [.7, .95]]];
  for (const [a, b] of roads) bar(m, 'road', [a[0], a[1], .075], [b[0], b[1], .075], .03, .01);
  cone(m, 'pin', .05, .005, .16, [.2, 1.18, .08], 8); m.sphere('pin', .05, [.2, 1.36, .09], [1, 1, .6], 8);
  for (const [x, y] of [[-.6, 1.5], [.8, 1.35], [-.1, .8]]) m.box('dark', [.06, .06, .01], [x, y, .08], [0, 0, .78]);
  return m;
}

// @@END_FUNCTIONS

export const WORLD6_MODELS = [
  { build: kitchenIsland, role: 'prop', label: '木天板のアイランドキッチン', description: '白い引き出しの台に厚い木の天板を載せ、背面側へ腰掛け用に張り出した天板と、上の果物鉢を持つ台所の中央の作業台。引き出しのある正面は+Z。', aliases: ['アイランドキッチン', '台所の中央の作業台', 'キッチンアイランド', '木天板の調理台', 'kitchen island', 'island counter'], family: 'kitchen-island', category: 'furniture', tags: ['台所', '家具', '住宅', '料理', '室内', 'カフェ'], sampleRequests: ['広い台所の中央にアイランドキッチンを置く', '木天板のキッチンアイランドがある明るいリビング'] },
  { build: dishDryingRack, role: 'prop', label: '皿の水切りかご', description: '金属の線の枠に皿とコップを立てて乾かす、受け皿付きの水切りかご。', aliases: ['水切りかご', '皿の水切り', '食器の水切りかご', '皿立てのかご', 'dish rack', 'dish drying rack'], family: 'dish-rack', category: 'furniture', tags: ['台所', '食器', '住宅', '調理', '室内', '洗い物'], sampleRequests: ['流し台の横に水切りかごが置かれている', '洗った皿を乾かす水切りかごのある台所'] },
  { build: stockPotSet, role: 'prop', label: '寸胴鍋とおたま', description: '蓋付きの大きな銀色の寸胴鍋と、おたまと小鍋を載せた小さな木の台。', aliases: ['寸胴鍋', '大きな鍋とおたま', 'スープ鍋', '寸胴鍋のセット', 'stock pot', 'soup pot'], family: 'stock-pot', category: 'furniture', tags: ['台所', '料理', '食堂', '調理', '室内', '厨房'], sampleRequests: ['食堂の厨房に寸胴鍋とおたまが並ぶ', '大きなスープ鍋を火にかけた台所'] },
  { build: glassDoorHutch, role: 'prop', label: 'ガラス戸の食器棚', description: '木製の下段の扉と上段のガラス戸、棚の皿とカップ、天板の飾りを持つ食器棚。ガラス戸のある正面は+Z。', aliases: ['食器棚', 'ガラス戸の食器棚', '洋食器の棚', '木の食器棚', 'china cabinet', 'glass door hutch'], family: 'dish-hutch', category: 'furniture', tags: ['台所', '食堂', '家具', '食器', '室内', '洋館'], sampleRequests: ['洋館の食堂に食器棚が置かれている', 'ガラス戸の食器棚に皿が並ぶ台所'] },
  { build: hangingPanRail, role: 'prop', label: '鍋を吊るした壁掛けレール', description: '木の板の前の金属レールに、フライパン・銅鍋・おたまを吊るして並べた、二本の柱で立つ調理具の壁掛け。正面は+Z。', aliases: ['鍋を吊るしたレール', '調理器具の吊り下げ', '壁掛けの鍋置き', 'フライパン掛け', 'pan rail', 'hanging pot rack'], family: 'pan-rail', category: 'furniture', tags: ['台所', '料理', '厨房', '調理', '室内', '食堂'], sampleRequests: ['厨房の壁に鍋を吊るしたレールがある', 'フライパン掛けのある古い台所'] },
  { build: groceryShelf, role: 'prop', label: '商品を並べた陳列棚', description: '金属の枠に五段の棚を渡し、缶詰と箱を並べた店の陳列棚。商品の見える正面は+Z。', aliases: ['商品の陳列棚', '食料品の棚', 'スーパーの棚', '缶詰の棚', 'grocery shelf', 'store shelf'], family: 'grocery-shelf', category: 'furniture', tags: ['店', '商店', '食品', 'スーパー', '陳列', '街'], sampleRequests: ['小さな食料品店に缶詰の陳列棚が並ぶ', 'スーパーの通路に商品を並べた棚が続く'] },
  { build: cashRegisterCounter, role: 'prop', label: 'レジ台', description: '木のカウンターにレジスターと表示画面、読み取り機、引き出しと買い物かごを置いた店のレジ台。客側の正面は+Z。', aliases: ['レジ台', 'レジカウンター', '会計台', '店のレジ', 'cash register counter', 'checkout counter'], family: 'register-counter', category: 'furniture', tags: ['店', '商店', '会計', 'コンビニ', '街', 'カウンター'], sampleRequests: ['雑貨屋の入口にレジ台がある', '商店の会計をするレジ台のある店内'] },
  { build: produceDisplay, role: 'prop', label: '青果の陳列台', description: '傾けた三つの木箱にりんご・みかん・キャベツ・トマトを並べ、後ろの段に野菜を重ねた八百屋の陳列台。客側の正面は+Z。', aliases: ['青果の陳列台', '八百屋の台', '果物の陳列台', '野菜の売り台', 'produce stand', 'fruit display'], family: 'produce-display', category: 'furniture', tags: ['店', '市場', '八百屋', '食品', '街', '商店街'], sampleRequests: ['商店街の八百屋に果物の陳列台が出ている', '市場の入口に野菜と果物の売り台が並ぶ'] },
  { build: shoppingCart, role: 'prop', label: '買い物カート', description: '金網のかごと細い持ち手、四つの小さな車輪を持つ、スーパーの買い物カート。前方は+Z。', aliases: ['買い物カート', 'ショッピングカート', 'スーパーのカート', '押し車のカート', 'shopping cart', 'supermarket trolley'], family: 'shopping-cart', category: 'furniture', tags: ['店', 'スーパー', '商店', '街', '買い物', '駐車場'], sampleRequests: ['スーパーの入口に買い物カートが並んでいる', '駐車場の端に買い物カートが放置されている'] },
  { build: garmentRack, role: 'prop', label: '衣料のハンガーラック', description: '丸いパイプの枠に、色とりどりの服を十一着掛けた、店のハンガーラック。服の掛かる正面は+Z。', aliases: ['ハンガーラック', '衣料のラック', '洋服掛け', '服屋のラック', 'garment rack', 'clothes rack'], family: 'garment-rack', category: 'furniture', tags: ['店', '服', 'ブティック', '商店', '街', '衣料'], sampleRequests: ['服屋の店先にハンガーラックが出ている', 'ブティックの店内に衣料のラックが並ぶ'] },
  { build: viseWorkbench, role: 'prop', label: '万力付きの作業台', description: '厚い木の天板に鉄の万力と引き出し、下の棚、後ろの穴あき板にハンマー・レンチ・のこぎりを掛けた工房の作業台。作業する側の正面は+Z。', aliases: ['万力付きの作業台', '工房の作業台', '木工の作業台', '大工の作業台', 'workbench', 'vise workbench'], family: 'vise-workbench', category: 'furniture', tags: ['工房', '大工', '工具', '作業場', '木工', '家具'], sampleRequests: ['大工の工房に万力付きの作業台が置かれている', '木工職人の作業場で作業台に向かう'] },
  { build: blacksmithForge, role: 'prop', label: '鍛冶の金床と炉', description: '煉瓦の炉に燃える火床と煙突、切り株に載せた鉄の金床、ふいご、水桶を並べた鍛冶場の設備。炉の口の見える正面は+Z。', aliases: ['鍛冶場の炉と金床', '鍛冶屋の炉', '金床と炉', '鍛冶炉', 'blacksmith forge', 'forge and anvil'], family: 'blacksmith-forge', category: 'furniture', tags: ['鍛冶', '工房', '中世', '炉', '金属', 'ファンタジー'], sampleRequests: ['中世の鍛冶屋に炉と金床がある', '鍛冶場で剣を鍛える職人の工房'] },
  { build: potterWheel, role: 'prop', label: 'ろくろと粘土', description: '木枠の足踏みろくろに、回る頭の上の粘土の塊、水受け、脇のできかけの壺を置いた陶芸の道具。正面は+Z。', aliases: ['陶芸のろくろ', '足踏みろくろ', 'ろくろ', 'ろくろと粘土', 'potters wheel', 'kick wheel'], family: 'potter-wheel', category: 'furniture', tags: ['陶芸', '工房', '工芸', '粘土', '和風', '職人'], sampleRequests: ['陶芸工房にろくろと粘土が置かれている', '焼き物の里の窯元のろくろ'] },
  { build: handLoom, role: 'prop', label: '木製の機織り機', description: '木の枠に縦糸を張り、赤と青の織りかけの布、打ち込みの櫛、足踏みの踏み木と腰掛けを持つ機織り機。織り手の座る正面は+Z。', aliases: ['機織り機', '木製の織機', '手織りの機', '機織りの道具', 'hand loom', 'weaving loom'], family: 'hand-loom', category: 'furniture', tags: ['織物', '工房', '民家', '工芸', '和風', '職人'], sampleRequests: ['山里の民家の土間に機織り機がある', '織物工房で機織り機を使う職人'] },
  { build: hospitalBed, role: 'prop', label: '柵付きの病院ベッド', description: '白い鉄枠に起こした背もたれと水色のシーツ、両側の柵、頭側と足側の板、四つの車輪を持つ病院のベッド。足側の正面は+Z。', aliases: ['病院ベッド', '入院用ベッド', '柵付きベッド', '医療用ベッド', 'hospital bed', 'patient bed'], family: 'hospital-bed', category: 'furniture', tags: ['病院', '医療', '病室', '入院', '診療所', '看護'], sampleRequests: ['病室に病院ベッドが並んでいる', '診療所の入院用ベッドで患者が休む'] },
  { build: ivDripStand, role: 'prop', label: '点滴スタンド', description: '五本脚のキャスター付きの台から細い支柱が立ち、先の横棒に二つの輸液バッグと管、計器を付けた点滴スタンド。', aliases: ['点滴スタンド', '点滴台', '輸液スタンド', '点滴の支柱', 'iv stand', 'drip stand'], family: 'iv-stand', category: 'furniture', tags: ['病院', '医療', '病室', '看護', '診療所', '救急'], sampleRequests: ['病室のベッドの脇に点滴スタンドが立つ', '救急病棟の廊下に点滴台が並ぶ'] },
  { build: medicalScanner, role: 'prop', label: '輪状の診断スキャナー', description: '白い大きな輪の装置に青い光の環、動く検査台と床の台座、脇の操作卓と画面を持つCT風の診断スキャナー。輪の開口の正面は+Z。', aliases: ['診断スキャナー', 'CTスキャナー', '輪状のスキャナー', '医療用スキャナー', 'medical scanner', 'ct scanner'], family: 'medical-scanner', category: 'furniture', tags: ['病院', '医療', '検査', 'SF', '診断', '研究所'], sampleRequests: ['病院の検査室にCTスキャナーが置かれている', '診断スキャナーと検査台のある医療施設'] },
  { build: medicineTrolley, role: 'prop', label: '薬品ワゴン', description: '白い引き出しの台に薬瓶を載せた上のトレー、押し手、四つの小さな車輪を持つ病院の薬品ワゴン。引き出しのある正面は+Z。', aliases: ['薬品ワゴン', '医療用ワゴン', '回診用ワゴン', '薬のカート', 'medicine trolley', 'medical cart'], family: 'medicine-trolley', category: 'furniture', tags: ['病院', '医療', '看護', '診療所', '薬', '病棟'], sampleRequests: ['病棟の廊下に薬品ワゴンが置かれている', '回診で薬のワゴンを押す看護師のいる病院'] },
  { build: schoolDeskChair, role: 'prop', label: '学校の机と椅子', description: '木の天板と金属の脚と下の棚を持つ机に、木の座面と背もたれの椅子が一対になった学校の机と椅子。生徒の向く正面は+Z。', aliases: ['学校の机と椅子', '教室の机と椅子', '学習机と椅子', '生徒の机', 'school desk', 'classroom desk'], family: 'school-desk', category: 'furniture', tags: ['学校', '教室', '教育', '家具', '子供', '学び'], sampleRequests: ['教室に学校の机と椅子が整然と並んでいる', '小学校の生徒の机が並ぶ教室'] },
  { build: classroomBlackboard, role: 'prop', label: '緑の黒板', description: '木枠の大きな緑の黒板にチョーク受けとチョークと黒板消し、二本の足と車輪、板に描いた白い線の落書きを持つ教室の黒板。黒板の面の正面は+Z。', aliases: ['教室の黒板', '緑の黒板', 'チョーク受けの黒板', '黒板', 'chalkboard', 'classroom blackboard'], family: 'blackboard', category: 'furniture', tags: ['学校', '教室', '教育', 'チョーク', '授業', '学び'], sampleRequests: ['教室の前方に大きな黒板がある', '学校で黒板を使って授業が行われている'] },
  { build: deskGlobe, role: 'prop', label: '台付きの地球儀', description: '木の台に真鍮の子午線の輪で支えた、青い海と緑・黄の陸地を付けた傾いた地球儀。', aliases: ['台付きの地球儀', '地球儀', '机の上の地球儀', '書斎の地球儀', 'desk globe', 'globe'], family: 'desk-globe', category: 'furniture', tags: ['書斎', '学校', '図書室', '教育', '旅', '書斎の道具'], sampleRequests: ['書斎の机に地球儀が置かれている', '図書室の棚の脇に台付きの地球儀がある'] },
  { build: wheelbarrow, role: 'prop', label: '木と鉄の一輪車', description: '木の荷台に鉄の車輪と二本の持ち手、二本の脚を付けた、農作業や庭仕事に使う一輪車。前方は+Z（車輪の側）。', aliases: ['一輪車', '手押し一輪車', '農作業の一輪車', 'ネコ車', 'wheelbarrow', 'garden barrow'], family: 'wheelbarrow', category: 'furniture', tags: ['農村', '庭', '農具', '畑', '工事', '運搬'], sampleRequests: ['畑の脇に一輪車が置かれている', '農家の庭で一輪車に堆肥を積む'] },
  { build: roundHayBales, role: 'prop', label: '円筒形の干し草の俵', description: '黄金色の藁の層を巻き、二本の帯で締めた円筒形の干し草の俵を、二つ並べてその上に一つ載せた積み。', aliases: ['干し草の俵', '丸い干し草の塊', 'ロール状の干し草', '牧草ロール', 'round hay bales', 'hay roll'], family: 'hay-bales', category: 'furniture', tags: ['牧場', '農村', '収穫', '畑', '納屋', '田舎'], sampleRequests: ['牧場の畑に干し草の俵が積まれている', '農場の納屋の脇に円筒形の干し草が並ぶ'] },
  { build: handWaterPump, role: 'prop', label: '手押しポンプと桶', description: '石の台に立つ黒い鋳鉄の手押しポンプに長い取っ手と注ぎ口、足元の木の水桶を置いた水汲みの設備。', aliases: ['手押しポンプ', '井戸の手押しポンプ', '鋳鉄のポンプ', '水汲みポンプ', 'hand pump', 'water pump'], family: 'hand-pump', category: 'furniture', tags: ['農村', '庭', '井戸', '水', '古い村', '田舎'], sampleRequests: ['農家の庭に手押しポンプがある', '古い村の広場に手押しポンプと桶が置かれている'] },
  { build: scarecrow, role: 'prop', label: '麦わら帽子のかかし', description: '十字に組んだ木の棒に藁を詰めた服を着せ、袋の頭に麦わら帽子を載せ、袖と裾に藁がはみ出たかかし。正面は+Z。', aliases: ['かかし', '案山子', '麦わら帽子のかかし', '畑のかかし', 'scarecrow', 'field scarecrow'], family: 'scarecrow', category: 'furniture', tags: ['農村', '畑', '田んぼ', '秋', '田舎', '収穫'], sampleRequests: ['稲刈り前の田んぼにかかしが立っている', '畑の真ん中に麦わら帽子のかかしがいる'] },
  { build: redToolbox, role: 'prop', label: '赤い工具箱', description: '赤い金属の箱の蓋を開け、金槌・レンチ・ドライバー・のこぎりが見える、取っ手付きの工具箱。開口の正面は+Z。', aliases: ['工具箱', '赤い工具箱', '道具箱', 'ツールボックス', 'toolbox', 'tool box'], family: 'toolbox', category: 'furniture', tags: ['工具', 'ガレージ', '修理', '工房', '大工', '作業'], sampleRequests: ['ガレージの床に赤い工具箱が置かれている', '修理工の作業場の隅にある工具箱'] },
  { build: stepLadder, role: 'prop', label: '脚立', description: '赤い二本の脚と四段の踏み板、上の天板と広がり止めを持つ、折りたたみ式の脚立。踏み板のある正面は+Z。', aliases: ['脚立', '折りたたみの脚立', '四段の脚立', '作業用の脚立', 'step ladder', 'stepladder'], family: 'step-ladder', category: 'furniture', tags: ['工具', '作業', '工房', '家', '修理', '倉庫'], sampleRequests: ['作業場の壁際に脚立が立てかけてある', '電球を替えるための脚立がある廊下'] },
  { build: sawhorsePlanks, role: 'prop', label: '木挽き台と板', description: '二つの木の台に二枚の板を渡し、のこぎりを載せた、大工が板を切る作業の台。作業側の正面は+Z。', aliases: ['木挽き台', 'のこぎり台', '木挽き台と板', '大工の台', 'sawhorse', 'saw horse'], family: 'sawhorse', category: 'furniture', tags: ['大工', '工房', '木工', '工事', '作業場', '工具'], sampleRequests: ['大工の作業場に木挽き台と板が置かれている', '木挽き台に板を渡してのこぎりで切る工房'] },
  { build: drumKit, role: 'prop', label: 'ドラムセット', description: '青いバスドラム・二つのタム・フロアタム・スネア、ハイハットと二枚のシンバル、丸い椅子を並べたドラムセット。客席側の正面は+Z。', aliases: ['ドラムセット', 'ドラムキット', 'バンドのドラム', 'ロックのドラム', 'drum kit', 'drum set'], family: 'drum-kit', category: 'furniture', tags: ['音楽', 'バンド', 'ライブ', '楽器', '練習', 'ステージ'], sampleRequests: ['ライブハウスのステージにドラムセットがある', 'バンドの練習スタジオにドラムが置かれている'] },
  { build: concertHarp, role: 'prop', label: '木のハープ', description: '木の柱と曲がった首、傾いた共鳴箱に二十本の弦を張り、金の飾りの付いた大きなハープ。弦の見える正面は+Z。', aliases: ['ハープ', 'コンサートハープ', '木のハープ', '大きなハープ', 'concert harp', 'harp'], family: 'concert-harp', category: 'furniture', tags: ['音楽', '楽器', 'コンサート', '宮廷', '優雅', 'ホール'], sampleRequests: ['宮廷の広間にハープが置かれている', '音楽会のステージの隅に大きなハープがある'] },
  { build: taikoDrum, role: 'prop', label: '和太鼓と台', description: '大きな木の胴に白い革、鋲、赤い縄を張った和太鼓を、二つの木の台に載せ、撥を二本添えたもの。正面は+Z。', aliases: ['和太鼓', '太鼓と台', '祭りの太鼓', '大太鼓', 'taiko drum', 'japanese drum'], family: 'taiko-drum', category: 'furniture', tags: ['祭り', '和風', '神社', '楽器', '音楽', '伝統'], sampleRequests: ['夏祭りの櫓に和太鼓が据えられている', '神社の境内に大きな和太鼓がある'] },
  { build: rockingHorse, role: 'prop', label: '木製の揺り木馬', description: '塗装した木の馬が丸い弓形の脚に載り、赤い鞍と黒いたてがみ、白い目を持つ揺り木馬。前方は+Z。', aliases: ['揺り木馬', 'ロッキングホース', '木の揺り馬', '子供の木馬', 'rocking horse', 'toy horse'], family: 'rocking-horse', category: 'furniture', tags: ['子供', '玩具', '子供部屋', 'おもちゃ', '遊び', '木製'], sampleRequests: ['子供部屋に揺り木馬がある', 'おもちゃ屋の店先にロッキングホースが飾られている'] },
  { build: toyBlockPile, role: 'prop', label: '積み木の山', description: '赤・黄・青・緑・白・橙の立方体と円柱、三角柱の積み木を、段々に積んで散らした積み木の山。', aliases: ['積み木', '積み木の山', '色とりどりの積み木', 'おもちゃの積み木', 'toy blocks', 'building blocks'], family: 'toy-blocks', category: 'furniture', tags: ['子供', '玩具', '子供部屋', '保育園', '遊び', 'おもちゃ'], sampleRequests: ['子供部屋の床に積み木が散らばっている', '保育園の遊び場に積み木の山がある'] },
  { build: toyTrainSet, role: 'prop', label: '木の汽車のおもちゃ', description: '赤い機関車と黄色・青の二両の貨車を、輪にしたレールの上に並べた、木製の汽車のおもちゃ。', aliases: ['汽車のおもちゃ', '木の汽車', 'おもちゃの電車', 'レールのおもちゃ', 'toy train', 'wooden train set'], family: 'toy-train', category: 'furniture', tags: ['子供', '玩具', '子供部屋', '鉄道', '遊び', 'おもちゃ'], sampleRequests: ['おもちゃ屋に木の汽車のおもちゃが飾られている', '子供部屋の床にレールを敷いた汽車のおもちゃがある'] },
  { build: portableShrine, role: 'prop', label: '金の屋根の神輿', description: '二本の太い担ぎ棒に黒漆の台と朱の胴、金の屋根と四隅の房飾り、頂の鳳凰を載せた、祭りで担ぐ神輿。担ぎ棒の長い向きは前方で、正面は+Z。', aliases: ['神輿', 'みこし', '祭りの神輿', '金の神輿', 'portable shrine', 'mikoshi'], family: 'mikoshi', category: 'furniture', tags: ['祭り', '神社', '和風', '夏祭り', '伝統', '金'], sampleRequests: ['夏祭りの通りを神輿が進む', '神社の境内に金の屋根の神輿が置かれている'] },
  { build: lanternString, role: 'prop', label: '提灯の列', description: '二本の柱に縄を渡し、赤い提灯を九つ連ねて垂らした、長さ四メートルの祭りの提灯飾り。提灯の面の正面は+Z。', aliases: ['提灯の列', '連なる提灯', '祭りの提灯', '提灯飾り', 'lantern string', 'festival lanterns'], family: 'lantern-string', category: 'furniture', tags: ['祭り', '和風', '夜', '提灯', '夏祭り', '飾り'], sampleRequests: ['夜祭りの参道に提灯の列が続いている', '縁日の広場に赤い提灯を連ねた飾りが下がる'] },
  { build: festivalFoodStall, role: 'prop', label: '祭りの屋台', description: '赤白の庇の下に鉄板のある木の台、青い暖簾、吊るした提灯、後ろの棚を持つ、縁日のたこ焼きなどの屋台。客側の正面は+Z。', aliases: ['祭りの屋台', '縁日の屋台', 'たこ焼きの屋台', '夜店', 'festival food stall', 'yatai stall'], family: 'festival-stall', category: 'furniture', tags: ['祭り', '縁日', '屋台', '夏祭り', '和風', '食べ物'], sampleRequests: ['神社の縁日に祭りの屋台が並んでいる', '夏祭りの夜店でたこ焼きを買う'] },
  { build: goldfishScoopPool, role: 'prop', label: '金魚すくいの水槽', description: '青い浅い水槽に水と赤・黄の金魚、紙のすくい網、脇の水入れを置いた、脚付きの金魚すくいの台。客側の正面は+Z。', aliases: ['金魚すくいの水槽', '金魚すくい', '縁日の金魚すくい', '金魚すくいの台', 'goldfish scooping', 'goldfish pool'], family: 'goldfish-pool', category: 'furniture', tags: ['祭り', '縁日', '夏祭り', '金魚', '和風', '遊び'], sampleRequests: ['縁日に金魚すくいの水槽が置かれている', '夏祭りの夜店の金魚すくいで遊ぶ子供たち'] },
  { build: crystalPedestal, role: 'prop', label: '魔法の水晶と台座', description: '石の台座の上に、紫に光る大きな水晶と二つの小さな水晶が浮かび、青く光る輪が巡り、台座の四面にルーンが光るファンタジーの魔法の水晶。', aliases: ['魔法の水晶', '浮かぶ水晶', '水晶の台座', '魔力の水晶', 'magic crystal', 'crystal pedestal'], family: 'magic-crystal', category: 'furniture', tags: ['ファンタジー', '魔法', '水晶', '遺跡', '魔術', '神殿'], sampleRequests: ['魔法使いの塔の広間に浮かぶ水晶の台座がある', '遺跡の奥に魔法の水晶が光っている'] },
  { build: treasureChest, role: 'prop', label: '金具の宝箱', description: '鉄の帯と金の鍵板を付けた木の宝箱の蓋が少し開き、金貨と赤と青の宝石があふれて見える宝箱。鍵のある正面は+Z。', aliases: ['宝箱', '金具の宝箱', '金貨の入った宝箱', '財宝の箱', 'treasure chest', 'treasure box'], family: 'treasure-chest', category: 'furniture', tags: ['ファンタジー', '宝', 'ダンジョン', '冒険', '海賊', '洞窟'], sampleRequests: ['洞窟の奥に金貨の入った宝箱がある', 'ダンジョンの部屋の中央に宝箱が置かれている'] },
  { build: witchCauldron, role: 'prop', label: '魔女の大釜', description: '三本脚の黒い鉄の大釜が緑に光る液体を煮立て、足元の薪から炎が上がり、泡と湯気が立つ魔女の大釜。', aliases: ['魔女の大釜', '魔法の大釜', '薬を煮る大釜', '黒い大釜', 'witch cauldron', 'magic cauldron'], family: 'witch-cauldron', category: 'furniture', tags: ['ファンタジー', '魔法', '魔女', '森', '薬', 'ハロウィン'], sampleRequests: ['森の奥の魔女の家に大釜が煮えている', '魔法使いの工房で緑の薬を煮る大釜'] },
  { build: runeCircleSlab, role: 'prop', label: 'ルーン文字の円形石板', description: '円盤形の石の床に、青く光る二重の輪とルーンの印と星形の線、中心の光る円を刻んだファンタジーの魔法陣の石板。', aliases: ['魔法陣の石板', 'ルーンの円形石板', '魔法陣', '光る魔法陣', 'rune circle', 'magic circle slab'], family: 'rune-circle', category: 'furniture', tags: ['ファンタジー', '魔法', '遺跡', '儀式', '神殿', 'ルーン'], sampleRequests: ['遺跡の広間の床に魔法陣の石板がある', '魔法使いが儀式を行うルーンの円形石板'] },
  { build: hoverCargoPod, role: 'prop', label: '浮遊貨物ポッド', description: '白い丸いカプセルの機体に青い帯と側面の貨物扉、前の窓、底の青い光の輪を持ち、四つの脚で支えられた浮遊貨物ポッド。前方は+Z。', aliases: ['浮遊貨物ポッド', '貨物ポッド', '浮遊コンテナ', 'ホバーポッド', 'hover cargo pod', 'cargo pod'], family: 'hover-pod', category: 'furniture', tags: ['SF', '宇宙', '貨物', '未来', '基地', '運搬'], sampleRequests: ['宇宙港に浮遊貨物ポッドが並ぶ', '未来都市の倉庫の前の貨物ポッド'] },
  { build: serviceRobot, role: 'prop', label: '家事用ロボット', description: '丸い頭に青く光る目、白い胴と青い輪、二本の腕とタイヤの付いた台座を持つ家事用の小型ロボット。前方は+Z。', aliases: ['家事用ロボット', 'お手伝いロボット', '給仕ロボット', '小型の家事ロボット', 'service robot', 'household robot'], family: 'service-robot', category: 'furniture', tags: ['SF', '未来', 'ロボット', '家', '宇宙', '家事'], sampleRequests: ['未来の家庭に家事用ロボットがいる', '宇宙基地の食堂を給仕ロボットが回る'] },
  { build: teleporterPad, role: 'prop', label: '転送装置', description: '円形の台座と青く光る輪、二本の高い柱とその間の梁、台の上に立つ光の柱を持つSFの転送装置。装置の開口の正面は+Z。', aliases: ['転送装置', 'テレポーター', '転送ポッド', '瞬間移動装置', 'teleporter', 'teleporter pad'], family: 'teleporter', category: 'furniture', tags: ['SF', '未来', '宇宙', '基地', '研究所', '移動'], sampleRequests: ['宇宙基地の中央に転送装置が置かれている', '研究所の奥のテレポーターの台'] },
  { build: energyCoreReactor, role: 'prop', label: '光る核のエネルギー炉心', description: '金属の台座の上に透明な筒を立て、橙に光る核と青いコイル、上の配管と両脇の管を持つ、SFのエネルギー炉心。', aliases: ['エネルギー炉心', 'エネルギーコア', '光る炉心', 'リアクター', 'energy core', 'core reactor'], family: 'energy-core', category: 'furniture', tags: ['SF', '未来', '発電', '研究所', '宇宙', '基地'], sampleRequests: ['宇宙船の機関室にエネルギー炉心が光っている', '研究所の地下に大きな炉心のリアクターがある'] },
  { build: playgroundSlide, role: 'prop', label: '子供用の滑り台', description: '青い支柱と赤い手すりの台の上に赤い屋根を載せ、後ろのはしごと前へ曲がり下る黄色い滑走板を持つ子供用の滑り台。滑り降りる側の正面は+Z。', aliases: ['子供用の滑り台', '公園の滑り台', 'すべり台', '遊具の滑り台', 'playground slide', 'kids slide'], family: 'playground-slide', category: 'furniture', tags: ['公園', '遊具', '子供', '遊び場', '学校', '団地'], sampleRequests: ['公園の遊び場に子供用の滑り台がある', '団地の児童公園の滑り台で子供が遊ぶ'] },
  { build: swingSet, role: 'prop', label: '二連のブランコ', description: '鉄の枠に二本の鎖で赤と青の板の座面を二つ吊り下げた、公園や校庭の二連のブランコ。座る向きの正面は+Z。', aliases: ['二連のブランコ', '公園のブランコ', '鉄枠のブランコ', 'ブランコ', 'swing set', 'playground swings'], family: 'swing-set', category: 'furniture', tags: ['公園', '遊具', '子供', '校庭', '遊び場', '団地'], sampleRequests: ['公園の隅に二連のブランコが並んでいる', '校庭のブランコで遊ぶ子供たち'] },
  { build: backrestParkBench, role: 'prop', label: '背もたれ付きの公園ベンチ', description: '黒い鋳鉄の脚と肘掛けに、木の座面と曲がった背もたれの板を渡した公園のベンチ。座る向きの正面は+Z。', aliases: ['公園のベンチ', '背もたれ付きのベンチ', '鋳鉄のベンチ', '遊歩道のベンチ', 'park bench', 'garden bench'], family: 'park-bench', category: 'furniture', tags: ['公園', '広場', '街', '休憩', '庭園', '街路'], sampleRequests: ['公園の遊歩道に背もたれ付きのベンチが並ぶ', '広場の噴水の脇に鋳鉄の公園ベンチがある'] },
  { build: busStopShelter, role: 'prop', label: 'バス停の待合屋根', description: '青い屋根と四本の柱、ガラスの背面と側面、木のベンチ、時刻表の板と広告板、脇の丸い標識の柱を持つバス停の待合所。道路側の正面は+Z。', aliases: ['バス停の待合屋根', 'バス停の待合所', 'バス停の屋根', 'バスの待合所', 'bus stop shelter', 'bus stop roof'], family: 'bus-shelter', category: 'furniture', tags: ['街', '交通', 'バス', '停留所', '都会', '待合'], sampleRequests: ['町の通りにバス停の待合屋根がある', '路線バスの停留所にベンチ付きのバス停がある'] },
  { build: bicycleRack, role: 'prop', label: '駐輪ラック', description: '銀色の逆U字の枠を六つ並べ、黒い土台で固定した自転車の駐輪ラック。', aliases: ['駐輪ラック', '自転車ラック', '駐輪場のラック', '自転車置き場', 'bicycle rack', 'bike rack'], family: 'bicycle-rack', category: 'furniture', tags: ['街', '駅', '学校', '自転車', '都会', '公共'], sampleRequests: ['駅前に駐輪ラックが並んでいる', '学校の自転車置き場に駐輪ラックがある'] },
  { build: streetHydrant, role: 'prop', label: '赤い消火栓', description: '赤い胴と丸い頭、左右と前に灰色の蓋の付いた三つの出口、黄色い標識と鎖を持つ道端の消火栓。前方は+Z。', aliases: ['消火栓', '赤い消火栓', '道端の消火栓', '街角の消火栓', 'fire hydrant', 'street hydrant'], family: 'fire-hydrant', category: 'furniture', tags: ['街', '消防', '歩道', '都会', 'インフラ', '道路'], sampleRequests: ['街角の歩道に赤い消火栓がある', '消防車が消火栓から水を取る通り'] },
  { build: trafficSignal, role: 'prop', label: '腕を伸ばした信号機', description: '灰色の柱から道路へ腕を伸ばし、先に赤・黄・緑の灯が縦に並んだ信号の箱を吊り、赤が点灯している車両用の信号機。灯の見える正面は+Z。', aliases: ['信号機', '交通信号', '交差点の信号', '道路の信号', 'traffic light', 'traffic signal'], family: 'traffic-signal', category: 'furniture', tags: ['街', '交通', '道路', '交差点', '都会', 'インフラ'], sampleRequests: ['交差点に信号機が立っている', '街の大通りの赤信号の前で車が止まる'] },
  { build: bonsaiOnStand, role: 'prop', label: '盆栽と飾り台', description: '浅い青い鉢に松の盆栽を植え、苔と小さな石を添え、木の飾り台に載せた日本の盆栽。正面は+Z。', aliases: ['盆栽', '松の盆栽', '盆栽と飾り台', '鉢の盆栽', 'bonsai', 'bonsai tree'], family: 'bonsai', category: 'furniture', tags: ['和風', '庭園', '室内', '床の間', '植物', '趣味'], sampleRequests: ['和室の床の間に盆栽が飾られている', '日本庭園の縁側に松の盆栽の台が置かれている'] },
  { build: tallFoliagePlant, role: 'prop', label: '背の高いゴムの木', description: '白い大きな鉢に細い幹が立ち、濃い緑の楕円の大きな葉を二十枚ほど付けた、二メートル近いゴムの木。', aliases: ['ゴムの木', '背の高いゴムの木', '大型のゴムの木', 'ゴムの木の大鉢', 'rubber plant', 'rubber fig'], family: 'rubber-plant', category: 'furniture', tags: ['室内', 'ロビー', '植物', '事務所', '観葉', 'ホテル'], sampleRequests: ['ホテルのロビーの隅に背の高いゴムの木が置かれている', '事務所の入口に大鉢のゴムの木がある'] },
  { build: aFrameSignboard, role: 'paper', label: '木の置き看板', description: '木枠の二枚の黒板を蝶番で合わせた三角の置き看板で、板に白いチョークの線と絵が描かれている。看板の面の正面は+Z。', aliases: ['置き看板', '立て看板', 'A型看板', '店先の黒板看板', 'a-frame sign', 'sandwich board'], family: 'a-frame-sign', category: 'sign', tags: ['店', 'カフェ', '看板', '街', '案内', '商店街'], sampleRequests: ['カフェの店先に置き看板が出ている', '商店街の店の前の立て看板'] },
  { build: directionSignpost, role: 'paper', label: '方向を示す矢印の道標', description: '一本の木の柱に、赤・青・黄の三枚の矢印の板を別々の向きに付けた、分かれ道の道標。矢印の板の正面は+Z。', aliases: ['矢印の道標', '道しるべ', '方向を示す道標', '分かれ道の案内板', 'direction signpost', 'signpost'], family: 'signpost', category: 'sign', tags: ['道', '案内', '分かれ道', '旅', '山', '町外れ'], sampleRequests: ['分かれ道に矢印の道標が立っている', '山道の分岐に道しるべの案内板がある'] },
  { build: noticeBoard, role: 'paper', label: '屋根付きの掲示板', description: '二本の柱に小さな屋根とコルクの板を付け、白・黄・水色の貼り紙を画鋲で留めた町の掲示板。貼り紙のある正面は+Z。', aliases: ['屋根付きの掲示板', '貼り紙の掲示板', '町の掲示板', '掲示板', 'notice board', 'bulletin board'], family: 'notice-board', category: 'sign', tags: ['村', '広場', '案内', '街', '駅前', '情報'], sampleRequests: ['村の広場に掲示板があり貼り紙が並んでいる', '駅前に屋根付きの掲示板が立っている'] },
  { build: noboriFlags, role: 'paper', label: 'のぼり旗の二本組', description: '白い竿の上の横木から、赤い旗と青い旗を細長く垂らし、丸い台で立てた二本一組ののぼり旗。旗の面の正面は+Z。', aliases: ['のぼり旗', 'のぼり', '店先ののぼり', 'のぼり旗の二本組', 'nobori flag', 'japanese banner flags'], family: 'nobori-flags', category: 'sign', tags: ['店', '祭り', '和風', '商店街', '旗', '宣伝'], sampleRequests: ['商店街の店先にのぼり旗が並んでいる', '祭りの会場の入口にのぼりが立つ'] },
  { build: bannerBetweenPoles, role: 'paper', label: '二本の柱の間の横断幕', description: '二本の高い柱の間に白い布を渡し、青と赤の帯を付けて、柱を綱と杭で支えた横断幕。布の面の正面は+Z。', aliases: ['横断幕', '柱の間の横断幕', '祭りの横断幕', '街路の横断幕', 'street banner', 'banner between poles'], family: 'street-banner', category: 'sign', tags: ['祭り', '広場', '催し', '街', '会場', '大会'], sampleRequests: ['広場に横断幕を渡した柱が立っている', '大会の会場の入口に横断幕が掲げられている'] },
  { build: bracketShopSign, role: 'paper', label: '腕木から吊る店の看板', description: '木の柱の鉄の腕木に、金の縁取りの木の看板を二本の鎖で吊るし、板に青い丸い印を描いた古い店の突き出し看板。看板の面の正面は+Z。', aliases: ['突き出し看板', '吊り看板', '鉄の腕木の看板', '店の吊り看板', 'hanging shop sign', 'bracket sign'], family: 'bracket-sign', category: 'sign', tags: ['古い街', '中世', '店', '宿屋', 'ヨーロッパ', '街並み'], sampleRequests: ['古い街の店に鉄の腕木から吊る看板が出ている', '中世の町の宿屋の入口に吊り看板がある'] },
  { build: touristMapBoard, role: 'paper', label: '観光案内図の看板', description: '二本の柱に小さな屋根と大きな板を付け、青い海・緑の陸地・道・湖と赤い現在地の印を描いた観光案内図の看板。地図の面の正面は+Z。', aliases: ['観光案内図', '案内図の看板', '観光地図の看板', '地図の案内板', 'tourist map board', 'map signboard'], family: 'tourist-map-board', category: 'sign', tags: ['観光', '案内', '駅前', '公園', '街', '地図'], sampleRequests: ['観光地の入口に観光案内図の看板がある', '駅前に地図の案内板が立っている'] },
  // @@END_SPECS
];
