// World pack 8: forty-one props (instruments, kitchen, workshop, hospital, school, shop, farm, tools, festival, fantasy, SF, outdoor, lamps), three buildings, three plants, three rocks and two covers.
// Own shapes from primitives; no external assets. Front faces +Z (a building's entrance side, a cliff's face, a prop's working side).
// Rules for this pack: buildings stay within about 25 m on the long side and depth; cover/barrier parts are 2-5 m long so they can be repeated;
// cliffs have a flat bottom (6-14 m long, 4-12 m high); a tree's or shrub's crown is at most 0.7 of its height wide with the trunk in the middle;
// a stall or shop set is at most 5 m wide. Every spec carries sampleRequests (two Japanese requests it should be offered for).
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';
import { glassMat, seeded, limb, bar, frustum, rock } from './helpers.mjs';

const HALF = Math.PI / 2, TURN = [0, -HALF, 0];
const at = (yaw, [x, y, z]) => [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)];
const FACES = [0, HALF, Math.PI, -HALF];
const pose = (yaw, pitch) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))); return [e.x, e.y, e.z]; };
const aim = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
function win(m, frame, glass, pos, [w, h], yaw = 0, bars = true) {
  const f = [Math.sin(yaw), 0, Math.cos(yaw)], on = k => [pos[0] + f[0] * k, pos[1], pos[2] + f[2] * k];
  m.box(frame, [w + .18, h + .18, .1], pos, [0, yaw, 0]);
  m.box(glass, [w, h, .08], on(.03), [0, yaw, 0]);
  if (bars) { m.box(frame, [.05, h, .05], on(.07), [0, yaw, 0]); m.box(frame, [w, .05, .05], on(.07), [0, yaw, 0]); }
}
function facade(m, frame, glass, face, us, ys, off, size, bars = true) {
  for (const u of us) for (const y of ys) win(m, frame, glass, at(FACES[face], [u, y, off]), size, FACES[face], bars);
}
function arch(m, material, pos, r, t, depth, rot) {
  const outer = [], inner = [];
  for (let i = 0; i <= 12; i++) { const a = i * Math.PI / 12; outer.push([Math.cos(a) * (r + t), Math.sin(a) * (r + t)]); inner.push([Math.cos(a) * (r - t), Math.sin(a) * (r - t)]); }
  return m.prism(material, [...outer, ...inner.reverse()], depth, pos, rot);
}
// An arched window: dark glass with a half-round head, stone jambs and an arched surround, facing heading yaw.
function archWindow(m, trim, glass, pos, w, h, yaw) {
  const f = [Math.sin(yaw), 0, Math.cos(yaw)], on = (k, up = 0) => [pos[0] + f[0] * k, pos[1] + up, pos[2] + f[2] * k], pts = [];
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; pts.push([Math.cos(a) * w / 2, Math.sin(a) * w / 2]); }
  m.box(glass, [w, h, .08], on(0), [0, yaw, 0]); m.prism(glass, pts, .08, on(0, h / 2), [0, yaw, 0]);
  arch(m, trim, on(.02, h / 2), w / 2 + .07, .07, .1, [0, yaw, 0]);
  for (const s of [-1, 1]) m.box(trim, [.14, h, .1], at(yaw, [s * (w / 2 + .07), 0, 0]).map((v, i) => v + pos[i]), [0, yaw, 0]);
}
const gable = (m, material, span, rise, thick, length, position, rotation) => m.prism(material, [[-span / 2, 0], [0, rise], [span / 2, 0], [span / 2, -thick], [0, rise - thick], [-span / 2, -thick]], length, position, rotation);
const cone = (m, material, r0, r1, h, [x, y, z], seg = 12) => m.cyl(material, r1, r0, h, [x, y + h / 2, z], seg);
function wheel(m, tyre, hub, [x, y, z], r, w) {
  m.cyl(tyre, r, r, w, [x, y, z], 14, [0, 0, HALF]); m.cyl(hub, r * .55, r * .55, w + .02, [x, y, z], 8, [0, 0, HALF]);
}
// A closed ring-profile lathe (outer wall up, inner wall down) so a thin shell stays watertight.
const shell = (m, material, outer, inner, position, segments = 20) => m.lathe(material, [...outer, ...[...inner].reverse(), outer[0]], position, segments);
// A solid half-ball (flat bottom, closed) of radius r and height h, raised to y.
function dome(m, material, r, h, [x, y, z], seg = 20, n = 7) {
  const profile = [[0, 0], [r, 0]];
  for (let i = 1; i < n; i++) { const a = i / n * HALF; profile.push([Math.cos(a) * r, Math.sin(a) * h]); }
  profile.push([0, h]);
  return m.lathe(material, profile, [x, y, z], seg);
}
// Merlons around a circle of radius r (outer face at r), each w wide, h high and d thick.
function crenels(m, material, r, y, count, w, h, d, skip = []) {
  for (let i = 0; i < count; i++) {
    if (skip.includes(i)) continue;
    const a = i / count * Math.PI * 2;
    m.box(material, [w, h, d], [Math.sin(a) * (r - d / 2), y + h / 2, Math.cos(a) * (r - d / 2)], [0, a, 0]);
  }
}
// A box between two floor-plan corners, rising from y0 to y1 (a wall segment on any heading).
const wallBetween = (m, material, [x0, z0], [x1, z1], y0, y1, t) => bar(m, material, [x0, (y0 + y1) / 2, z0], [x1, (y0 + y1) / 2, z1], t, y1 - y0);
// A thin blade standing at a point: a flat prism leaning towards heading a by lean, tapering to a tip.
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
const legs = (m, material, w, d, h, thick, y0 = 0) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(material, [thick, h, thick], [sx * (w / 2 - thick / 2), y0 + h / 2, sz * (d / 2 - thick / 2)]); };

// A boulder whose flat bottom rests on y0.
const boulder = (m, material, r, [x, y0, z], options = {}) => { const sy = options.squash?.[1] ?? 1, floor = options.floor ?? -.5; return rock(m, material, { radius: r, seed: 1, rough: .14, detail: 1, floor, ...options }, [x, y0 - floor * r * sy, z], options.rotation); };
// A round column with a plinth and a capital, base at y.
function column(m, material, [x, y, z], r, h) {
  m.box(material, [r * 3, r * .8, r * 3], [x, y + r * .4, z]); m.cyl(material, r, r * 1.05, h - r * 1.6, [x, y + h / 2, z], 14); m.box(material, [r * 3, r * .8, r * 3], [x, y + h - r * .4, z]);
}

// ---------------------------------------------------------------- instruments

function violinStand() {
  const m = new Model('violin_stand', { metal: mat('#9aa3aa', .4, .7), paper: mat('#f4efe3', .9), dark: mat('#2a2b2e', .6), violin: mat('#9a4a1c', .35), wood: mat('#5a3d24', .8), string: mat('#d8d0b8', .5), bow: mat('#8a5a2c', .7), hair: mat('#f1ede4', .8) });
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + .4; bar(m, 'metal', [0, .62, 0], [Math.sin(a) * .3, .01, Math.cos(a) * .3], .025, .025); }
  m.cyl('metal', .018, .02, 1.05, [0, .62, 0], 8); m.sphere('metal', .035, [0, .62, 0], [1, 1, 1], 6);
  const tilt = [-.28, 0, 0]; m.box('metal', [.52, .36, .015], [0, 1.18, 0], tilt); m.box('metal', [.52, .03, .05], [0, 1.01, .06], tilt); m.box('paper', [.42, .29, .004], [0, 1.2, .012], tilt);
  for (let k = 0; k < 5; k++) m.box('dark', [.38, .003, .002], [0, 1.12 + k * .02, .017], tilt);
  const t = .18, cx = .33, cy = .02, c = Math.cos(t), s = Math.sin(t), P = (u, v, w) => [cx + u * c - v * s, cy + u * s + v * c, .12 + w], R = [0, 0, t];
  m.sphere('violin', 1, P(0, .11, 0), [.1, .11, .04], 12, R); m.sphere('violin', 1, P(0, .3, 0), [.078, .075, .04], 12, R); m.box('violin', [.07, .12, .035], P(0, .21, 0), R);
  m.box('wood', [.026, .26, .026], P(0, .5, 0), R); m.box('dark', [.03, .32, .012], P(0, .47, .024), R); m.sphere('violin', .032, P(0, .66, 0), [1, 1, 1], 8); for (const u of [-.02, .02]) m.box('dark', [.015, .035, .015], P(u, .62, 0), R);
  for (let k = 0; k < 4; k++) m.box('string', [.003, .5, .003], P(-.012 + k * .008, .35, .03), R);
  m.box('dark', [.06, .03, .02], P(0, .15, .036), R); m.box('dark', [.04, .1, .012], P(0, .05, .03), R); for (const u of [-.04, .04]) m.box('dark', [.01, .05, .004], P(u, .12, .042), R);
  bar(m, 'bow', [-.38, .02, .12], [-.27, .78, .02], .012, .012); bar(m, 'hair', [-.37, .06, .13], [-.28, .72, .04], .006, .006); m.box('dark', [.02, .04, .02], [-.375, .05, .12]);
  return m;
}

function marimba() {
  const m = new Model('marimba', { bar: mat('#8a3a1c', .6), bar2: mat('#7a2f16', .6), frame: mat('#2a2b2e', .5, .5), tube: mat('#b9c0c6', .35, .8), felt: mat('#c9b27a', .9), stick: mat('#a8845a', .8) });
  const Y = .9, n = 17;
  for (const s of [-1, 1]) bar(m, 'frame', [-.88, Y, s * (.55 / 2 - .06)], [.88, Y, s * (.34 / 2 - .06)], .03, .03);
  for (let i = 0; i < n; i++) {
    const x = -.84 + i * .105, L = .55 - i * .0125, h = .62 - i * .022;
    m.box(i % 2 ? 'bar2' : 'bar', [.09, .028, L], [x, Y + .03, 0]); m.cyl('tube', .03, .03, h, [x, Y - .03 - h / 2, 0], 8);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.box('frame', [.04, .8, .04], [sx * .9, .4, sz * .3]); m.cyl('frame', .035, .035, .03, [sx * .9, .015, sz * .3], 8, [0, 0, HALF]); }
  for (const sx of [-1, 1]) m.box('frame', [.04, .04, .6], [sx * .9, .3, 0]); for (const sz of [-1, 1]) m.box('frame', [1.8, .04, .04], [0, .25, sz * .3]);
  for (const sz of [-1, 1]) m.box('frame', [1.8, .05, .04], [0, Y - .03, sz * .3]);
  for (const [x, z] of [[-.2, .02], [.3, -.05]]) { m.cyl('stick', .007, .007, .36, [x, Y + .075, z], 6, [HALF, 0, 0]); m.sphere('felt', .022, [x, Y + .075, z + .18], [1, 1, 1], 6); m.sphere('felt', .022, [x, Y + .075, z - .18], [1, 1, 1], 6); }
  return m;
}

function shamisenStand() {
  const m = new Model('shamisen_stand', { wood: mat('#7a4a2c', .7), wood2: mat('#3a2418', .75), skin: mat('#efe6d0', .75), string: mat('#e8e0c8', .5), ivory: mat('#efe6d0', .6), stand: mat('#5a3d24', .85), peg: mat('#c9b27a', .6) });
  m.box('stand', [.4, .03, .3], [0, .015, 0]); for (const s of [-1, 1]) bar(m, 'stand', [s * .16, .03, 0], [s * .06, .2, -.02], .035, .03);
  m.box('wood', [.2, .2, .07], [0, .3, 0]); m.box('skin', [.17, .17, .076], [0, .3, 0]); for (const k of [-1, 1]) m.box('wood2', [.2, .015, .08], [0, .3 + k * .1, 0]);
  m.box('wood2', [.034, .8, .03], [0, .8, -.005]); m.box('wood2', [.03, .62, .014], [0, .75, .02]); m.box('wood2', [.06, .12, .035], [0, 1.2, -.005]); m.box('ivory', [.035, .02, .035], [0, 1.12, .0]);
  for (const [x, y] of [[-.03, 1.16], [.03, 1.2], [-.03, 1.24]]) m.cyl('peg', .008, .008, .05, [x, y, -.02], 6, [0, 0, HALF]);
  m.box('ivory', [.09, .03, .02], [0, .28, .045]); for (let k = 0; k < 3; k++) m.box('string', [.003, .86, .003], [-.01 + k * .01, .72, .05]);
  m.box('ivory', [.05, .06, .004], [.0, .22, .04], [0, 0, .2]);
  return m;
}

function acousticGuitar() {
  const m = new Model('acoustic_guitar', { body: mat('#b8782f', .35), top: mat('#c98a3a', .4), dark: mat('#2a2b2e', .6), neck: mat('#5a3d24', .75), fret: mat('#c5ccd2', .4, .8), string: mat('#e8e0c8', .5), stand: mat('#2a2b2e', .5, .5) });
  m.sphere('body', 1, [0, .3, 0], [.2, .19, .07], 14); m.sphere('body', 1, [0, .52, 0], [.15, .14, .07], 14); m.box('body', [.15, .12, .13], [0, .43, 0]);
  m.sphere('top', 1, [0, .3, .02], [.185, .175, .055], 12); m.sphere('top', 1, [0, .52, .02], [.135, .125, .055], 12);
  m.cyl('dark', .055, .055, .02, [0, .45, .072], 14, [HALF, 0, 0]); m.torus('neck', .066, .006, [0, .45, .072], [0, 0, 0], Math.PI * 2, 4, 16); m.box('dark', [.17, .02, .03], [0, .27, .08]);
  m.box('neck', [.045, .42, .03], [0, .83, 0]); m.box('dark', [.05, .4, .012], [0, .83, .02]); for (let k = 0; k < 8; k++) m.box('fret', [.05, .004, .004], [0, .66 + k * .045, .028]);
  m.box('neck', [.07, .14, .025], [0, 1.08, 0]); for (let k = 0; k < 3; k++) for (const s of [-1, 1]) m.cyl('fret', .007, .007, .03, [s * .042, 1.04 + k * .04, 0], 6, [0, 0, HALF]);
  for (let k = 0; k < 6; k++) m.box('string', [.002, .7, .002], [-.0125 + k * .005, .62, .082]);
  for (const s of [-1, 1]) bar(m, 'stand', [s * .17, .0, .1], [s * .02, .22, -.01], .02, .02); bar(m, 'stand', [0, .0, -.22], [0, .22, -.02], .02, .02);
  bar(m, 'stand', [-.15, .2, .02], [-.15, .45, .1], .015, .015); bar(m, 'stand', [.15, .2, .02], [.15, .45, .1], .015, .015); bar(m, 'stand', [0, .22, -.02], [0, .75, -.06], .02, .02); for (const s of [-1, 1]) bar(m, 'stand', [0, .74, -.06], [s * .05, .78, .02], .015, .015);
  return m;
}

// ---------------------------------------------------------------- kitchen

function stonePizzaOven() {
  const m = new Model('stone_pizza_oven', { brick: mat('#a5543a', .93), brick2: mat('#8f4630', .93), stone: mat('#8a867c', .95), soot: mat('#1e1f21', .95), ember: mat('#ff7a1f', .5, 0, { emissive: '#ff5a00' }), wood: mat('#6a4a2c', .88), steel: mat('#9aa3aa', .4, .7), log: mat('#5a3d24', .9) });
  m.box('brick2', [1.9, .9, 1.6], [0, .45, 0]); m.box('stone', [1.96, .08, 1.66], [0, .94, 0]);
  m.box('soot', [.8, .5, .1], [0, .4, .8]); arch(m, 'stone', [0, .65, .82], .45, .06, .08);
  for (let k = 0; k < 4; k++) m.cyl('log', .07, .07, .6, [-.2 + (k % 2) * .25, .12 + Math.floor(k / 2) * .14, .55], 8, [0, 0, HALF]);
  dome(m, 'brick', .82, .75, [0, .98, -.1], 22, 7); for (const y of [1.2, 1.45]) m.cyl('brick2', .8 - (y - 1.2) * .5, .8 - (y - 1.2) * .5, .05, [0, y, -.1], 22);
  m.box('brick', [.95, .55, .6], [0, 1.26, .55]); m.box('soot', [.5, .3, .08], [0, 1.2, .86]); arch(m, 'brick2', [0, 1.35, .85], .27, .06, .1); m.box('ember', [.3, .03, .1], [0, 1.05, .8]);
  m.cyl('stone', .13, .15, .65, [0, 1.9, .55], 10); m.cyl('stone', .17, .17, .06, [0, 2.2, .55], 10);
  bar(m, 'wood', [1.0, .0, .5], [.85, 1.5, .35], .05, .03); m.box('wood', [.3, .02, .26], [.82, 1.62, .33], [-.2, 0, .1]);
  return m;
}

function commercialRange() {
  const m = new Model('commercial_range', { steel: mat('#b9c0c6', .35, .8), steel2: mat('#9aa3aa', .4, .7), black: mat('#1f2124', .5, .4), knob: mat('#2a2b2e', .5), flame: mat('#4f8fe0', .5, 0, { emissive: '#4f8fe0' }) });
  m.box('steel', [1.6, .9, .8], [0, .45, 0]); m.box('steel2', [1.64, .04, .84], [0, .92, 0]); m.box('steel', [1.6, .3, .1], [0, 1.09, -.35]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = -.5 + i * .5, z = -.15 + j * .4; m.cyl('black', .13, .14, .03, [x, .96, z], 12); m.box('black', [.34, .02, .03], [x, .99, z]); m.box('black', [.03, .02, .34], [x, .99, z]); m.cyl('flame', .03, .03, .01, [x, .98, z], 8); }
  for (const x of [-.4, .4]) { m.box('steel2', [.72, .5, .04], [x, .42, .42]); m.box('black', [.66, .03, .04], [x, .66, .45]); m.box('steel2', [.5, .03, .04], [x, .73, .45]); }
  for (let k = 0; k < 6; k++) m.cyl('knob', .03, .03, .04, [-.55 + k * .22, .82, .42], 8, [HALF, 0, 0]);
  for (const s of [-1, 1]) m.box('steel2', [.08, .05, .08], [s * .7, .025, .3]);
  m.box('steel', [1.7, 1.0, .04], [0, 1.7, -.4]); frustum(m, 'steel', [.85, .5, .35, .3, .55], [0, 1.5, -.1]); m.box('black', [1.5, .05, .8], [0, 1.52, -.1]); m.box('steel', [.55, .35, .45], [0, 2.05, -.2]);
  return m;
}

function steelPrepTable() {
  const m = new Model('steel_prep_table', { steel: mat('#b9c0c6', .35, .8), steel2: mat('#9aa3aa', .4, .7), wood: mat('#c9a77a', .85), dark: mat('#2a2b2e', .6), knife: mat('#d8dde0', .25, .9), pot: mat('#8a9097', .4, .7), handle: mat('#3a2418', .8) });
  m.box('steel', [1.5, .05, .7], [0, .9, 0]); m.box('steel', [1.5, .22, .04], [0, 1.03, -.33]); m.box('steel', [1.4, .03, .6], [0, .25, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('steel2', .025, .025, .88, [sx * .7, .44, sz * .3], 8); m.box('steel2', [1.4, .03, .03], [0, .2, .3]);
  m.box('wood', [.45, .03, .3], [-.35, .955, .03]); m.box('knife', [.04, .01, .22], [.0, .945, .1], [0, .3, 0]); m.box('handle', [.03, .02, .1], [.03, .955, .22], [0, .3, 0]);
  for (const [x, r] of [[-.4, .12], [.1, .16]]) { m.cyl('pot', r, r, .16, [x, .335, 0], 12); m.cyl('pot', r * 1.05, r * 1.05, .02, [x, .42, 0], 12); }
  bar(m, 'steel2', [-.6, 1.18, -.3], [.6, 1.18, -.3], .02, .02); for (let k = 0; k < 4; k++) { m.box('steel2', [.015, .14, .015], [-.4 + k * .27, 1.1, -.3]); m.box('handle', [.03, .1, .015], [-.4 + k * .27, 1.0, -.3]); }
  m.cyl('pot', .08, .08, .1, [.5, .99, .1], 10); m.sphere('pot', .05, [.52, 1.06, .1], [1, .7, 1], 6);
  return m;
}

function wokStove() {
  const m = new Model('wok_stove', { iron: mat('#2a2b2e', .55, .5), steel: mat('#9aa3aa', .4, .7), wok: mat('#1f2124', .5, .5), bamboo: mat('#c9b27a', .85), handle: mat('#5a3d24', .85), flame: mat('#4f8fe0', .5, 0, { emissive: '#4f8fe0' }), pipe: mat('#b9c0c6', .35, .8) });
  m.box('iron', [1.4, .75, .7], [0, .375, 0]); m.box('steel', [1.4, .3, .06], [0, 1.0, -.32]);
  for (const x of [-.35, .35]) { m.cyl('iron', .26, .28, .1, [x, .8, .02], 14); m.cyl('flame', .1, .1, .01, [x, .86, .02], 8); }
  m.lathe('wok', [[0, .76], [.14, .77], [.25, .83], [.32, .91], [.35, .96], [0, .96]], [-.35, 0, .02], 14);
  bar(m, 'handle', [-.62, .98, .02], [-.95, 1.0, .02], .04, .04); bar(m, 'wok', [-.35 - .33, .95, .02], [-.62, .98, .02], .03, .03);
  for (let k = 0; k < 3; k++) { m.cyl('bamboo', .22, .22, .09, [.35, .9 + k * .1, .02], 14); m.cyl('handle', .225, .225, .015, [.35, .86 + k * .1, .02], 14); }
  m.cyl('bamboo', .21, .21, .04, [.35, 1.2, .02], 14); m.sphere('handle', .03, [.35, 1.25, .02], [1, 1, 1], 6);
  m.cyl('pipe', .025, .025, 1.0, [.0, 1.04, -.28], 8, [0, 0, HALF]); bar(m, 'pipe', [-.2, 1.04, -.28], [-.2, 1.2, -.1], .03, .03); bar(m, 'pipe', [-.2, 1.2, -.1], [-.2, 1.1, .1], .03, .03);
  for (let k = 0; k < 4; k++) m.cyl('handle', .03, .03, .04, [-.5 + k * .33, .55, .36], 8, [HALF, 0, 0]);
  for (const s of [-1, 1]) m.box('iron', [.1, .06, .1], [s * .6, .03, .28]);
  return m;
}

// ---------------------------------------------------------------- workshop

function spinningWheel() {
  const m = new Model('spinning_wheel', { wood: mat('#8a5a30', .8), wood2: mat('#5a3d24', .85), wool: mat('#f1ede4', .95), thread: mat('#c9a77a', .9), metal: mat('#3a3d41', .5, .5), bobbin: mat('#b8935a', .8) });
  m.box('wood', [.8, .06, .22], [0, .5, 0]); for (const [x, z] of [[-.3, .12], [-.3, -.12], [.36, 0]]) bar(m, 'wood2', [x * .8, .5, z * .3], [x * 1.1, .0, z * 2.4], .045, .045);
  m.torus('wood', .3, .014, [.18, .83, 0], [0, 0, 0], Math.PI * 2, 6, 22); m.cyl('wood2', .035, .035, .1, [.18, .83, 0], 10, [HALF, 0, 0]);
  for (let k = 0; k < 8; k++) { const a = k * .785; bar(m, 'wood', [.18, .83, 0], [.18 + Math.sin(a) * .3, .83 + Math.cos(a) * .3, 0], .012, .012); }
  for (const z of [-.06, .06]) m.box('wood2', [.03, .36, .03], [.18, .68, z]);
  m.box('wood2', [.5, .03, .05], [-.1, .73, 0]); m.cyl('wood2', .015, .015, .4, [-.28, .72, 0], 8, [0, 0, HALF]);
  m.cyl('bobbin', .04, .04, .12, [-.35, .74, 0], 10, [HALF, 0, 0]); for (const z of [-.07, .07]) m.cyl('bobbin', .06, .06, .01, [-.35, .74, z], 10, [HALF, 0, 0]);
  bar(m, 'metal', [-.43, .74, -.07], [-.43, .84, 0], .012, .012); bar(m, 'metal', [-.43, .84, 0], [-.43, .74, .07], .012, .012);
  m.box('wood2', [.3, .02, .14], [.1, .08, .02]); bar(m, 'wood2', [.2, .1, .04], [.18, .6, .0], .015, .015); m.cyl('wood2', .02, .02, .06, [.18, .83, .1], 8, [HALF, 0, 0]);
  limb(m, 'wood2', [-.12, .73, 0], [-.12, 1.05, 0], .015, .012, 6); for (const [x, y, z] of [[-.12, 1.07, 0], [-.1, 1.12, .02], [-.14, 1.03, -.02]]) m.sphere('wool', .045, [x, y, z], [1, 1, 1], 6);
  m.sphere('thread', .03, [.15, .55, .1], [1, 1, 1], 6);
  return m;
}

function printingPress() {
  const m = new Model('printing_press', { iron: mat('#2a2b2e', .5, .5), red: mat('#8a2a22', .6, .3), brass: mat('#b08a3c', .4, .7), steel: mat('#9aa3aa', .4, .7), type: mat('#4a4f55', .5, .6), paper: mat('#f4efe3', .9), ink: mat('#1f1b2a', .5) });
  m.box('iron', [.9, .16, .7], [0, .08, 0]); for (const s of [-1, 1]) m.box('iron', [.12, 1.2, .55], [s * .36, .75, 0]); m.box('iron', [.9, .2, .6], [0, 1.4, 0]); m.box('red', [.9, .04, .62], [0, 1.52, 0]);
  m.box('iron', [.62, .08, .5], [0, .93, 0]); m.cyl('brass', .05, .05, .55, [0, 1.17, 0], 10); m.cyl('brass', .09, .09, .06, [0, 1.46, 0], 10);
  bar(m, 'iron', [-.42, 1.62, .0], [.42, 1.62, .0], .04, .04); for (const s of [-1, 1]) m.sphere('red', .06, [s * .44, 1.62, 0], [1, 1, 1], 8); m.cyl('iron', .04, .04, .2, [0, 1.58, 0], 8);
  m.box('iron', [.7, .06, .52], [0, .36, 0]); m.box('type', [.5, .03, .36], [0, .42, 0]); for (let i = 0; i < 4; i++) m.box('ink', [.4, .01, .04], [0, .445, -.12 + i * .08]);
  m.cyl('steel', .15, .15, .03, [.55, .32, .1], 14); m.box('ink', [.2, .02, .03], [.55, .35, .1]); m.cyl('steel', .03, .03, .22, [.55, .43, .1], 8, [0, 0, HALF]);
  m.box('paper', [.4, .005, .3], [-.58, .26, .1]); for (const sx of [-1, 1]) bar(m, 'iron', [sx * .38, .16, .3], [sx * .38, .45, .3], .04, .04);
  m.box('brass', [.1, .1, .02], [0, 1.0, .36]); m.box('brass', [.3, .02, .02], [0, .78, .3]);
  return m;
}

function glassFurnace() {
  const m = new Model('glass_furnace', { brick: mat('#a5543a', .93), brick2: mat('#8f4630', .93), steel: mat('#9aa3aa', .4, .7), glow: mat('#ff8a2a', .5, 0, { emissive: '#ff6a00' }), soot: mat('#1e1f21', .95), wood: mat('#6a4a2c', .88), glass: glassMat('#8fd0c8', .45), dark: mat('#2a2b2e', .6), pipe: mat('#b9c0c6', .35, .8), blob: mat('#ff9a3a', .5, 0, { emissive: '#ff7a1a' }) });
  m.box('brick2', [1.3, .35, 1.0], [-.3, .175, 0]); m.box('brick', [1.2, 1.0, .9], [-.3, .85, 0]); m.box('brick2', [1.28, .08, .98], [-.3, 1.39, 0]);
  m.box('soot', [.5, .36, .08], [-.3, .85, .45]); arch(m, 'brick2', [-.3, 1.03, .44], .3, .06, .1); m.box('glow', [.4, .24, .02], [-.3, .82, .41]); m.box('soot', [.2, .14, .08], [.1, 1.1, .45]); m.box('glow', [.14, .1, .02], [.1, 1.1, .41]);
  frustum(m, 'brick', [.5, .4, .2, .2, .35], [-.3, 1.43, -.1]); m.cyl('brick2', .18, .2, .15, [-.3, 1.95 - .1, -.1], 10); m.cyl('brick2', .2, .2, .4, [-.3, 1.65, -.1], 10);
  for (const x of [.3, .75]) m.box('steel', [.04, .7, .04], [x, .35, .35]); bar(m, 'steel', [.25, .72, .35], [.85, .72, .35], .04, .04);
  bar(m, 'pipe', [-.05, .78, .55], [1.0, .78, .5], .025, .025); m.sphere('blob', .06, [-.08, .78, .56], [1, 1, 1], 8);
  m.box('wood', [.9, .06, .3], [.62, .72, -.1]); for (const s of [-1, 1]) m.box('wood', [.05, .7, .05], [.62 + s * .4, .35, -.1]); m.box('steel', [.5, .05, .3], [.62, .78, -.1]);
  for (let k = 0; k < 3; k++) { const x = .4 + k * .22, h = .16 + k * .04; m.cyl('glass', .04 + k * .008, .05 + k * .008, h, [x, .82 + h / 2 + .02, -.1], 10); m.cyl('glass', .016, .02, .06, [x, .82 + h + .05, -.1], 8); }
  m.box('dark', [.3, .5, .4], [1.1, .25, -.3]); for (let k = 0; k < 3; k++) m.cyl('glass', .05, .05, .2, [1.0 + (k % 2) * .08, .6, -.3 + k * .08], 8);
  return m;
}

function cobblerBench() {
  const m = new Model('cobbler_bench', { wood: mat('#8a6a44', .88), wood2: mat('#5a3d24', .88), leather: mat('#7a4a2c', .85), leather2: mat('#3a2418', .85), steel: mat('#9aa3aa', .4, .7), last: mat('#c9a77a', .85), nail: mat('#6a7077', .5, .6), brass: mat('#b08a3c', .4, .7) });
  m.box('wood', [1.2, .06, .6], [0, .72, 0]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood2', [.07, .7, .07], [sx * .55, .35, sz * .25]);
  m.box('wood2', [1.1, .04, .5], [0, .2, 0]); m.box('wood', [1.1, .16, .5], [0, .6, 0]);
  for (let k = 0; k < 3; k++) { m.box('wood2', [.32, .12, .02], [-.35 + k * .35, .6, .26]); m.sphere('brass', .015, [-.35 + k * .35, .6, .28], [1, 1, 1], 5); }
  m.box('wood', [1.2, .4, .04], [0, 1.0, -.28]); for (let k = 0; k < 4; k++) { m.box('leather', [.12, .08, .2], [-.4 + k * .27, 1.06, -.15]); m.box('leather2', [.12, .02, .2], [-.4 + k * .27, 1.01, -.15]); }
  m.box('last', [.1, .08, .26], [-.3, .79, .05]); m.sphere('last', .05, [-.3, .8, .2], [1, .9, 1.3], 6); m.box('leather', [.12, .08, .22], [-.3, .83, .05]);
  m.box('steel', [.04, .02, .16], [.1, .76, .1]); m.box('wood2', [.03, .03, .08], [.1, .78, .2]); m.cyl('steel', .01, .01, .12, [.25, .78, .0], 6, [HALF, 0, 0]);
  m.cyl('leather', .05, .05, .3, [.4, .8, -.1], 10, [0, 0, HALF]); m.cyl('leather2', .04, .04, .25, [.35, .85, .1], 10, [0, 0, HALF]);
  m.cyl('nail', .04, .04, .06, [.05, .78, -.2], 8); for (let k = 0; k < 5; k++) m.cyl('nail', .004, .004, .02, [.0 + (k % 3) * .02, .83, -.2 + (k % 2) * .02], 5);
  m.cyl('wood2', .17, .17, .05, [-.85, .43, .3], 14); for (const [x, z] of [[-.97, .22], [-.73, .22], [-.85, .42]]) m.cyl('wood2', .02, .025, .42, [x, .21, z], 6);
  return m;
}
// ---------------------------------------------------------------- hospital

function dentalChair() {
  const m = new Model('dental_chair', { vinyl: mat('#7fb8d4', .6), vinyl2: mat('#5f9ab8', .6), steel: mat('#b9c0c6', .35, .8), dark: mat('#2a2b2e', .6), white: mat('#f1f1ee', .5), lamp: mat('#fffbe8', .4, 0, { emissive: '#fff2c0' }), tray: mat('#cfd8dc', .4, .6) });
  m.cyl('steel', .25, .28, .12, [0, .06, 0], 16); m.cyl('steel', .09, .09, .38, [0, .31, 0], 10); m.cyl('white', .13, .11, .1, [0, .55, 0], 12);
  m.box('vinyl', [.5, .12, .5], [0, .64, .05]); m.box('vinyl2', [.46, .04, .46], [0, .72, .05]);
  m.box('vinyl', [.5, .7, .1], [0, .9, -.47], [-.9, 0, 0]); m.box('vinyl2', [.46, .66, .03], [0, .93, -.43], [-.9, 0, 0]); m.box('vinyl', [.26, .22, .1], [0, 1.16, -.81], [-.9, 0, 0]);
  m.box('vinyl', [.4, .1, .5], [0, .52, .55], [.3, 0, 0]); m.box('steel', [.4, .02, .12], [0, .4, .82], [.3, 0, 0]);
  for (const s of [-1, 1]) { m.box('steel', [.05, .05, .4], [s * .3, .8, -.05]); bar(m, 'steel', [s * .3, .64, .1], [s * .3, .8, .1], .04, .04); }
  bar(m, 'steel', [.5, .08, -.4], [.5, 1.5, -.3], .06, .06); bar(m, 'steel', [.5, 1.5, -.3], [.1, 1.62, .2], .045, .045); m.box('steel', [.3, .04, .3], [.5, .06, -.4]);
  m.cyl('white', .18, .2, .1, [.05, 1.63, .28], 14, [.5, 0, 0]); m.cyl('lamp', .15, .15, .02, [.05, 1.58, .33], 14, [.5, 0, 0]); m.sphere('steel', .05, [.1, 1.62, .2], [1, 1, 1], 8);
  bar(m, 'steel', [.5, 1.0, -.3], [.38, .98, .2], .04, .04); m.box('tray', [.34, .03, .26], [.38, .98, .28]); for (let k = 0; k < 3; k++) m.box('steel', [.015, .015, .14], [.28 + k * .08, 1.0, .28], [0, k * .1, 0]);
  bar(m, 'dark', [.38, .95, .3], [.5, .85, -.3], .02, .02);
  m.cyl('steel', .02, .02, .45, [-.5, .3, -.2], 8); m.cyl('white', .1, .06, .08, [-.5, .65, -.2], 12); m.cyl('steel', .12, .12, .03, [-.5, .02, -.2], 12);
  return m;
}

function examTable() {
  const m = new Model('exam_table', { cushion: mat('#5f9ab8', .65), paper: mat('#f4f4f1', .9), white: mat('#f1f1ee', .6), steel: mat('#b9c0c6', .35, .8), dark: mat('#2a2b2e', .6), rubber: mat('#3a3d41', .85), pillow: mat('#f8f6ef', .9), handle: mat('#9aa3aa', .4, .7) });
  m.box('white', [.6, .62, 1.0], [0, .31, -.4]); for (let k = 0; k < 3; k++) { m.box('steel', [.5, .17, .02], [0, .1 + k * .2, .115], [0, 0, 0]); m.box('handle', [.14, .02, .03], [0, .12 + k * .2, .14]); }
  for (const s of [-1, 1]) m.box('steel', [.05, .62, .05], [s * .28, .31, .85]); m.box('steel', [.58, .04, .04], [0, .12, .85]);
  m.box('cushion', [.66, .1, 1.25], [0, .72, .32]); m.box('cushion', [.66, .1, .6], [0, .84, -.72], [.35, 0, 0]); m.box('paper', [.64, .004, 1.2], [0, .775, .32]); m.box('paper', [.64, .004, .58], [0, .895, -.7], [.35, 0, 0]);
  m.box('pillow', [.4, .07, .22], [0, .92, -.86], [.35, 0, 0]); m.cyl('paper', .045, .045, .64, [0, .83, -1.02], 12, [0, 0, HALF]); m.cyl('steel', .012, .012, .7, [0, .83, -1.02], 6, [0, 0, HALF]);
  m.box('rubber', [.45, .18, .35], [0, .09, 1.2]); m.box('steel', [.46, .02, .36], [0, .19, 1.2]);
  m.cyl('cushion', .17, .17, .05, [.4, .5, 1.45], 14); m.cyl('steel', .025, .025, .42, [.4, .26, 1.45], 8); m.cyl('rubber', .22, .22, .03, [.4, .02, 1.45], 12);
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + .5; m.cyl('rubber', .025, .025, .03, [.4 + Math.sin(a) * .2, .015, 1.45 + Math.cos(a) * .2], 6); }
  return m;
}

function medicineCabinet() {
  const m = new Model('medicine_cabinet', { white: mat('#f1f1ee', .5, .2), steel: mat('#b9c0c6', .35, .8), glass: glassMat('#cfe6ee', .3), amber: mat('#a8652a', .55), blue: mat('#4f7fb5', .55), clear: mat('#e8eef0', .4), green: mat('#3f9a6a', .6), cap: mat('#2a2b2e', .6), shelf: mat('#cfd8dc', .5, .4) });
  m.box('white', [.9, 1.75, .4], [0, 1.0, 0]); for (const s of [-1, 1]) m.box('white', [.06, .12, .35], [s * .38, .06, 0]);
  for (const y of [.95, 1.3, 1.65]) m.box('shelf', [.82, .02, .36], [0, y, 0]);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) { const c = ['amber', 'blue', 'clear', 'amber', 'green', 'clear'][(k + r) % 6], h = .12 + (k % 3) * .03, x = -.34 + k * .136, y = .96 + r * .35; m.cyl(c, .035, .035, h, [x, y + h / 2, .0], 8); m.cyl('cap', .028, .028, .025, [x, y + h + .012, .0], 8); }
  for (const s of [-1, 1]) { m.box('glass', [.43, 1.05, .02], [s * .22, 1.3, .2]); m.box('steel', [.46, .03, .03], [s * .22, 1.82, .2]); m.box('steel', [.46, .03, .03], [s * .22, .78, .2]); m.box('steel', [.03, .06, .03], [s * .04, 1.3, .22]); }
  for (const s of [-1, 1]) { m.box('white', [.43, .62, .03], [s * .22, .42, .2]); m.box('steel', [.14, .03, .03], [s * .06, .6, .23]); }
  m.box('green', [.18, .05, .01], [0, 1.88, .21]); m.box('green', [.05, .18, .01], [0, 1.88, .21]);
  return m;
}

// ---------------------------------------------------------------- school

function skeletonModel() {
  const m = new Model('skeleton_model', { bone: mat('#efe6d0', .75), dark: mat('#2a2b2e', .7), metal: mat('#9aa3aa', .4, .7), wheel: mat('#1f2124', .85) });
  const joint = (x, y, z, r = .026) => m.sphere('bone', r, [x, y, z], [1, 1, 1], 6), rod = (a, b, r0, r1 = r0 * .85) => limb(m, 'bone', a, b, r0, r1, 6);
  for (let k = 0; k < 5; k++) { const a = k * 1.257 + .3; bar(m, 'metal', [0, .06, -.06], [Math.sin(a) * .28, .05, -.06 + Math.cos(a) * .28], .03, .02); m.cyl('wheel', .03, .03, .02, [Math.sin(a) * .28, .03, -.06 + Math.cos(a) * .28], 8, [0, 0, HALF]); }
  m.cyl('metal', .012, .012, 1.65, [0, .9, -.07], 6);
  for (let k = 0; k < 14; k++) m.box('bone', [.034, .03, .034], [0, .98 + k * .042, -.02 + Math.sin(k * .5) * .012]);
  m.sphere('bone', .1, [0, 1.74, .0], [.9, 1.1, 1], 10); m.box('bone', [.08, .045, .07], [0, 1.63, .03]); for (const s of [-1, 1]) m.sphere('dark', .022, [s * .04, 1.75, .09], [1, 1, .6], 5);
  [.06, .085, .1, .1, .09, .07].forEach((r, i) => m.add('bone', new THREE.TorusGeometry(r, .007, 4, 14), [0, 1.48 - i * .045, .0], [HALF, 0, 0], [1, 1, .72]));
  m.box('bone', [.025, .22, .012], [0, 1.37, .075]); bar(m, 'bone', [-.15, 1.53, .0], [.15, 1.53, .0], .018, .018);
  for (const s of [-1, 1]) {
    joint(s * .16, 1.52, 0); rod([s * .16, 1.52, 0], [s * .2, 1.25, 0], .02); joint(s * .2, 1.25, 0); rod([s * .2, 1.25, 0], [s * .21, 1.0, .05], .016); m.box('bone', [.05, .1, .02], [s * .21, .93, .06]);
    m.sphere('bone', 1, [s * .07, .99, 0], [.1, .075, .05], 8); joint(s * .08, .94, 0); rod([s * .08, .94, 0], [s * .09, .55, 0], .022); joint(s * .09, .55, .01, .03); rod([s * .09, .55, 0], [s * .09, .12, 0], .017); m.box('bone', [.07, .03, .16], [s * .09, .03, .05]);
  }
  m.box('bone', [.07, .09, .04], [0, .96, -.02]);
  return m;
}

function vaultingBox() {
  const m = new Model('vaulting_box', { wood: mat('#c98a3a', .85), wood2: mat('#b8782f', .85), leather: mat('#7a4a2c', .8), dark: mat('#3a2418', .85), stitch: mat('#d8c8a0', .9), metal: mat('#9aa3aa', .4, .7) });
  for (let i = 0; i < 5; i++) { m.box(i % 2 ? 'wood2' : 'wood', [1.2, .17, .6], [0, .085 + i * .17, 0]); m.box('dark', [1.205, .012, .605], [0, .17 + i * .17, 0]); }
  m.box('leather', [1.16, .12, .56], [0, .91, 0]); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) m.box('stitch', [.08, .006, .006], [-.5 + k * .2, .87, s * .285]);
  for (const s of [-1, 1]) for (const y of [.26, .6]) m.box('dark', [.3, .05, .012], [0, y, s * .3]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [.085, .425, .765]) m.box('metal', [.04, .1, .04], [sx * .59, y, sz * .29]);
  return m;
}

function shoeLockers() {
  const m = new Model('shoe_lockers', { wood: mat('#b08a5a', .85), wood2: mat('#8a6a44', .85), dark: mat('#3a2418', .85), rubber: mat('#f1ede4', .8), sole: mat('#5a6a8a', .8), shoe: mat('#f4f4f1', .8), metal: mat('#9aa3aa', .4, .7), blue: mat('#2f5fb5', .8), red: mat('#c0392b', .8) });
  m.box('dark', [1.8, .1, .4], [0, .05, 0]); m.box('wood2', [1.8, 1.0, .4], [0, .6, 0]); m.box('wood', [1.84, .05, .44], [0, 1.125, 0]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) {
    const x = -.75 + c * .3, y = .35 + r * .5;
    m.box('wood', [.27, .45, .02], [x, y, .205]); for (let k = 0; k < 3; k++) m.box('dark', [.25, .02, .01], [x, y - .12 + k * .12, .217]); m.box('metal', [.04, .05, .015], [x + .1, y, .22]);
  }
  for (let k = 0; k < 6; k++) { const x = -.75 + k * .3; m.box(k % 2 ? 'blue' : 'red', [.1, .06, .22], [x - .04, 1.18, .02]); m.box('rubber', [.1, .02, .22], [x - .04, 1.15, .02]); m.box(k % 2 ? 'blue' : 'red', [.1, .06, .22], [x + .08, 1.18, -.04]); m.box('rubber', [.1, .02, .22], [x + .08, 1.15, -.04]); }
  return m;
}

// ---------------------------------------------------------------- shop

function barberChair() {
  const m = new Model('barber_chair', { leather: mat('#a82a2a', .5), leather2: mat('#8a2020', .5), chrome: mat('#d8dde0', .2, .9), base: mat('#2a2b2e', .5, .5), steel: mat('#9aa3aa', .4, .7) });
  m.cyl('base', .3, .33, .05, [0, .025, 0], 18); m.cyl('chrome', .12, .16, .14, [0, .12, 0], 14); m.cyl('chrome', .06, .06, .26, [0, .32, 0], 10); m.cyl('base', .12, .12, .08, [0, .48, 0], 12);
  m.box('leather', [.55, .13, .5], [0, .58, .02]); m.box('leather2', [.5, .05, .46], [0, .67, .02]); for (const s of [-1, 1]) m.box('leather2', [.04, .1, .5], [s * .27, .6, .02]);
  m.box('leather', [.55, .62, .12], [0, 1.0, -.25], [-.18, 0, 0]); m.box('leather2', [.5, .56, .04], [0, 1.0, -.2], [-.18, 0, 0]); m.box('leather', [.28, .2, .1], [0, 1.4, -.31], [-.18, 0, 0]);
  for (const s of [-1, 1]) { m.box('chrome', [.04, .04, .45], [s * .33, .84, .0]); bar(m, 'chrome', [s * .33, .6, -.08], [s * .33, .84, -.08], .04, .04); bar(m, 'chrome', [s * .33, .6, .16], [s * .33, .84, .16], .04, .04); }
  bar(m, 'chrome', [0, .45, .22], [0, .22, .55], .05, .05); m.box('chrome', [.4, .03, .2], [0, .2, .62], [.15, 0, 0]); m.box('leather2', [.38, .02, .18], [0, .225, .62], [.15, 0, 0]);
  return m;
}

function capsuleToyMachines() {
  const m = new Model('capsule_toy_machines', { red: mat('#c0392b', .55), cream: mat('#f1e8d0', .6), blue: mat('#2f5fb5', .55), yellow: mat('#f2c81f', .6), glass: glassMat('#dceaf2', .3), metal: mat('#9aa3aa', .4, .7), dark: mat('#2a2b2e', .6), c1: mat('#e8452a', .5), c2: mat('#2f8fd0', .5), c3: mat('#f2c81f', .5), c4: mat('#3fa860', .5), c5: mat('#e86aa8', .5) });
  [[-.25, 'red', 'yellow'], [.25, 'blue', 'cream']].forEach(([x, c, top], i) => {
    m.box(c, [.42, .62, .4], [x, .39, 0]); m.box('dark', [.44, .08, .42], [x, .04, 0]); m.box('cream', [.3, .12, .02], [x, .6, .21]);
    m.cyl('metal', .06, .06, .03, [x, .5, .215], 12, [HALF, 0, 0]); m.cyl('dark', .02, .02, .03, [x, .5, .235], 6, [HALF, 0, 0]); m.box('dark', [.16, .1, .04], [x, .22, .21]); m.box('metal', [.18, .02, .04], [x, .3, .22]);
    m.cyl(top, .21, .22, .06, [x, .73, 0], 14); m.sphere('glass', .21, [x, .94, 0], [1, 1, 1], 14);
    for (let k = 0; k < 9; k++) { const a = k * 2.4 + i, r = .08 + (k % 3) * .04; m.sphere(['c1', 'c2', 'c3', 'c4', 'c5'][(k + i) % 5], .05, [x + Math.sin(a) * r, .82 + (k % 4) * .06, Math.cos(a) * r], [1, 1, 1], 5); }
    m.cyl(top, .09, .15, .06, [x, 1.16, 0], 12); m.sphere('metal', .03, [x, 1.21, 0], [1, 1, 1], 6);
  });
  return m;
}

function flowerStand() {
  const m = new Model('flower_stand', { wood: mat('#8a6a44', .88), wood2: mat('#6a4a2c', .88), bucket: mat('#9aa3aa', .45, .6), stem: mat('#4f8a3a', .85), red: mat('#d3262a', .65), pink: mat('#f0a8c0', .65), yellow: mat('#f2c81f', .65), white: mat('#f6f0f2', .65), violet: mat('#8a5fd0', .65), tag: mat('#f4efe3', .9) });
  for (const s of [-1, 1]) { bar(m, 'wood2', [s * .65, 0, .3], [s * .65, 1.0, -.3], .06, .05); bar(m, 'wood2', [s * .65, 0, -.3], [s * .65, 1.0, -.3], .06, .05); }
  [[.3, .7], [.65, .55], [1.0, .4]].forEach(([y, d], i) => { m.box('wood', [1.4, .04, d], [0, y, -.3 + d / 2 - .0]); m.box('wood2', [1.4, .08, .03], [0, y - .04, -.3 + d]); });
  const cols = ['red', 'pink', 'yellow', 'white', 'violet'], rnd = seeded(61);
  [[.3, .7, 4], [.65, .55, 3], [1.0, .4, 2]].forEach(([y, d, n], row) => { for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * (1.2 / n * 1.0) * (n === 2 ? .9 : 1), z = -.3 + d - .2 + (k % 2) * .03, c = cols[(k + row * 2) % 5];
    m.cyl('bucket', .13, .1, .24, [x, y + .14, z], 10); m.box('tag', [.08, .06, .005], [x, y + .12, z + .13]);
    for (let f = 0; f < 3; f++) { const a = f * 2.1 + k, lean = .12, tx = x + Math.sin(a) * lean, tz = z + Math.cos(a) * lean * .5, top = y + .55 + f * .03; m.box('stem', [.012, top - y - .1, .012], [(x + tx) / 2, (y + .1 + top) / 2, (z + tz) / 2]); m.sphere(c, .06, [tx, top, tz], [1, .8, 1], 6); }
  } });
  for (const s of [-1, 1]) m.cyl('wood2', .07, .07, .04, [s * .65, .07, -.35], 10, [0, 0, HALF]);
  return m;
}

// ---------------------------------------------------------------- farm

function waterWheel() {
  const m = new Model('water_wheel', { wood: mat('#8a6a44', .88), wood2: mat('#6a4a2c', .88), stone: mat('#8a867c', .95), stone2: mat('#7a766c', .95), water: mat('#7fb8d4', .3, .2), iron: mat('#3a3d41', .5, .5), moss: mat('#5a7a3a', .9) });
  const cy = 1.45, R = 1.25;
  m.box('stone2', [2.8, .15, 1.0], [0, .075, 0]); for (const s of [-1, 1]) { m.box('stone', [.5, 1.4, .8], [s * 1.15, .85, 0]); m.box('stone2', [.6, .12, .9], [s * 1.15, 1.6, 0]); m.cyl('iron', .12, .12, .1, [s * .55, cy, 0], 10, [HALF, 0, 0]); }
  m.cyl('wood2', .13, .13, 1.2, [0, cy, 0], 12, [HALF, 0, 0]);
  for (const z of [-.35, .35]) { m.torus('wood', R, .05, [0, cy, z], [0, 0, 0], Math.PI * 2, 5, 24); m.torus('wood2', R * .35, .03, [0, cy, z], [0, 0, 0], Math.PI * 2, 4, 14); for (let k = 0; k < 8; k++) { const a = k * .785; bar(m, 'wood', [Math.sin(a) * .13, cy + Math.cos(a) * .13, z], [Math.sin(a) * R, cy + Math.cos(a) * R, z], .07, .05); } }
  for (let k = 0; k < 16; k++) { const a = k * .3927 + .1; m.box(k % 2 ? 'wood2' : 'wood', [.1, .3, .66], [Math.sin(a) * R, cy + Math.cos(a) * R, 0], [0, 0, -a + .5]); }
  m.box('wood2', [1.5, .08, .5], [-1.25, 2.7, 0]); for (const z of [-.25, .25]) m.box('wood', [1.5, .2, .04], [-1.25, 2.78, z]); m.box('water', [1.44, .04, .44], [-1.25, 2.73, 0]);
  for (const x of [-1.9, -.7]) m.box('wood2', [.08, 1.3, .08], [x, 2.05, 0]);
  m.box('water', [.44, .3, .1], [-.5, 2.55, 0]); for (const dz of [-.17, 0, .17]) m.box('water', [.05, .9, .05], [-.45, 2.1, dz]);
  for (const [x, z] of [[1.0, .55], [-.9, -.5]]) m.sphere('moss', .2, [x, .2, z], [1.2, .5, 1], 6);
  return m;
}

function plow() {
  const m = new Model('plow', { wood: mat('#8a6a44', .88), wood2: mat('#5a3d24', .88), iron: mat('#3a3d41', .55, .5), steel: mat('#9aa3aa', .4, .7), rust: mat('#7a4a2c', .7, .3) });
  bar(m, 'wood', [0, .58, -.78], [0, .5, .95], .07, .1); for (const s of [-1, 1]) { bar(m, 'wood2', [s * .12, .4, -.55], [s * .12, 1.0, -.95], .04, .04); m.cyl('wood2', .025, .025, .14, [s * .12, 1.02, -.97], 8, [0, 0, HALF]); bar(m, 'wood', [s * .12, .4, -.55], [0, .55, -.2], .035, .035); }
  bar(m, 'wood2', [0, .35, -.55], [0, .6, -.78], .05, .05); m.box('iron', [.03, .5, .2], [0, .28, .3], [.15, 0, 0]);
  m.prism('iron', [[-.12, 0], [.12, 0], [0, .35]], .04, [.1, .09, .02], [HALF * 0 + .0, .0, 0]); m.box('iron', [.24, .04, .35], [.07, .07, -.05], [.15, -.3, .1]);
  bar(m, 'iron', [.06, .1, -.25], [.2, .5, -.3], .05, .03); bar(m, 'iron', [0, .5, .1], [0, .3, -.05], .03, .03);
  m.cyl('rust', .15, .15, .05, [0, .15, .82], 14, [0, 0, HALF]); m.cyl('wood2', .04, .04, .06, [0, .15, .82], 8, [0, 0, HALF]); for (const s of [-1, 1]) bar(m, 'iron', [s * .06, .15, .82], [s * .04, .5, .85], .02, .02);
  for (let k = 0; k < 6; k++) { const a = k * 1.047; bar(m, 'rust', [0, .15, .82], [Math.sin(a) * .13 * 0, .15 + Math.cos(a) * .13, .82 + Math.sin(a) * .13], .015, .015); }
  return m;
}

function milkChurns() {
  const m = new Model('milk_churns', { steel: mat('#b9c0c6', .35, .8), steel2: mat('#9aa3aa', .4, .7), wood: mat('#8a6a44', .88), wood2: mat('#6a4a2c', .88), band: mat('#3a3d41', .5, .5), paint: mat('#2f5fb5', .6) });
  m.box('wood', [1.3, .05, .8], [0, .245, 0]); for (let k = 0; k < 5; k++) m.box('wood2', [1.3, .03, .12], [0, .275, -.3 + k * .15]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood2', [.08, .22, .08], [sx * .55, .11, sz * .32]);
  for (const x of [-.4, 0, .4]) { m.cyl('steel', .19, .19, .42, [x, .275 + .24, 0], 14); cone(m, 'steel', .19, .12, .1, [x, .275 + .45, 0], 14); m.cyl('steel', .12, .1, .1, [x, .275 + .6, 0], 12); m.cyl('steel2', .14, .14, .05, [x, .275 + .69, 0], 12); m.sphere('steel2', .03, [x, .275 + .74, 0], [1, 1, 1], 6);
    for (const y of [.1, .4]) m.cyl('band', .195, .195, .03, [x, .275 + y, 0], 14); for (const s of [-1, 1]) m.box('steel2', [.05, .05, .08], [x + s * .2, .275 + .5, 0]); m.box('paint', [.1, .1, .01], [x, .275 + .25, .192]); }
  return m;
}

// ---------------------------------------------------------------- tools

function drillPress() {
  const m = new Model('drill_press', { body: mat('#4a6a5a', .55, .4), steel: mat('#b9c0c6', .35, .8), dark: mat('#1f2124', .5, .5), red: mat('#c0392b', .6), cast: mat('#3f5a4c', .6, .4) });
  m.box('cast', [.5, .06, .4], [0, .03, 0]); m.cyl('steel', .04, .04, 1.25, [0, .68, -.1], 14); m.cyl('cast', .06, .06, .06, [0, .09, -.1], 12);
  m.box('cast', [.32, .03, .3], [0, .6, .05]); m.cyl('cast', .06, .06, .1, [0, .6, -.1], 10); m.box('dark', [.2, .01, .2], [0, .62, .05]); m.box('red', [.04, .1, .04], [.12, .66, .12]);
  m.box('body', [.24, .22, .3], [0, 1.4, -.02]); m.cyl('body', .09, .09, .26, [0, 1.6, -.08], 12); m.box('body', [.26, .06, .3], [0, 1.55, -.02]); m.cyl('dark', .1, .1, .04, [0, 1.74, -.08], 12);
  m.cyl('steel', .03, .03, .2, [0, 1.15, .1], 8); m.cyl('dark', .035, .04, .08, [0, 1.0, .1], 10); m.cyl('steel', .006, .006, .12, [0, .9, .1], 5);
  m.cyl('body', .035, .035, .06, [.14, 1.3, .08], 8, [0, 0, HALF]); for (let k = 0; k < 3; k++) { const a = k * 2.094; bar(m, 'steel', [.17, 1.3, .08], [.17, 1.3 + Math.cos(a) * .2, .08 + Math.sin(a) * .2], .02, .02); m.sphere('red', .025, [.17, 1.3 + Math.cos(a) * .2, .08 + Math.sin(a) * .2], [1, 1, 1], 6); }
  m.box('steel', [.1, .08, .01], [0, 1.4, .15]); m.cyl('dark', .015, .015, .05, [.12, 1.56, .12], 6); m.box('red', [.05, .03, .03], [-.1, 1.5, .14]);
  return m;
}

function weldingCart() {
  const m = new Model('welding_cart', { frame: mat('#2a2b2e', .55, .5), cart: mat('#c98a2a', .6, .3), blue: mat('#2f5fb5', .45, .4), red: mat('#b8372b', .45, .4), steel: mat('#9aa3aa', .4, .7), dark: mat('#1f2124', .6), hose1: mat('#2f8f4a', .8), hose2: mat('#c0392b', .8), glass: mat('#2a5a3a', .3) });
  m.box('frame', [.7, .03, .8], [0, .35, 0]); m.box('frame', [.7, .03, .8], [0, .08, 0]); for (const sx of [-1, 1]) { m.box('frame', [.03, 1.0, .03], [sx * .33, .55, -.38]); bar(m, 'frame', [sx * .33, .1, .38], [sx * .33, .45, .38], .03, .03); }
  m.box('cart', [.5, .38, .5], [0, .55, .0]); for (let k = 0; k < 3; k++) m.cyl('dark', .03, .03, .03, [-.15 + k * .15, .62, .26], 8, [HALF, 0, 0]); m.box('steel', [.3, .1, .02], [0, .45, .26]);
  for (const [x, c] of [[-.14, 'blue'], [.14, 'red']]) { m.cyl(c, .08, .08, .9, [x, .8, -.3], 12); m.sphere(c, .08, [x, 1.25, -.3], [1, .6, 1], 10); m.cyl('steel', .03, .03, .08, [x, 1.31, -.3], 8); m.cyl('dark', .085, .085, .03, [x, .55, -.3], 12); }
  bar(m, 'frame', [-.25, .72, -.38], [.25, .72, -.38], .02, .02); bar(m, 'hose1', [-.14, 1.3, -.3], [-.16, 1.0, .12], .018, .018); bar(m, 'hose1', [-.16, 1.0, .12], [-.1, .7, .26], .018, .018); bar(m, 'hose2', [.14, 1.3, -.3], [.18, 1.0, .12], .018, .018); bar(m, 'hose2', [.18, 1.0, .12], [.1, .7, .26], .018, .018);
  for (const s of [-1, 1]) { m.cyl('dark', .2, .2, .05, [s * .38, .2, -.3], 14, [0, 0, HALF]); m.cyl('steel', .07, .07, .06, [s * .38, .2, -.3], 8, [0, 0, HALF]); } m.cyl('dark', .06, .06, .03, [.3, .06, .35], 8, [0, 0, HALF]);
  m.cyl('steel', .02, .02, .4, [.33, .85, .3], 6, [.4, 0, 0]); m.box('dark', [.14, .02, .12], [.33, 1.05, .38]); m.sphere('glass', .08, [-.3, 1.0, .1], [1, 1.1, .5], 8); m.box('dark', [.18, .05, .03], [-.3, 1.08, .1]);
  return m;
}
// ---------------------------------------------------------------- festival

function ramenYatai() {
  const m = new Model('ramen_yatai', { wood: mat('#8a5a30', .85), wood2: mat('#5a3d24', .88), red: mat('#c0392b', .7), lantern: mat('#d8372a', .7, 0, { emissive: '#7a1a10' }), cloth: mat('#2f3f6a', .85), cream: mat('#f4efe3', .85), pot: mat('#9aa3aa', .4, .7), bowl: mat('#f4f4f1', .6), soup: mat('#c98a3a', .5), dark: mat('#2a2b2e', .7), iron: mat('#3a3d41', .5, .5), roof: mat('#4a4f55', .6, .3) });
  m.box('wood', [2.2, .8, .8], [0, .6, 0]); m.box('wood2', [2.4, .05, 1.0], [0, 1.03, .1]); m.box('wood2', [2.3, .12, .04], [0, .92, .42]);
  for (const s of [-1, 1]) { m.cyl('wood2', .35, .35, .06, [s * 1.18, .35, 0], 16, [0, 0, HALF]); m.cyl('iron', .08, .08, .1, [s * 1.18, .35, 0], 8, [0, 0, HALF]); for (let k = 0; k < 4; k++) m.box('wood2', [.05, .6, .02], [s * 1.18, .35, 0], [k * .785, 0, 0]); bar(m, 'wood2', [s * .8, .45, -.4], [s * .8, .25, -1.0], .06, .05); }
  m.box('wood2', [1.7, .06, .06], [0, .3, -1.0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood2', [.07, 1.35, .07], [sx * 1.1, 1.72, sz * .42]);
  gable(m, 'roof', 1.6, .25, .08, 2.7, [0, 2.38, 0], TURN); m.box('roof', [2.7, .06, 1.5], [0, 2.38, 0], [0, 0, 0]);
  m.box('wood2', [2.5, .08, .08], [0, 2.22, .5]);
  [-.8, 0, .8].forEach(x => { m.box('cloth', [.7, .5, .03], [x, 1.95, .52]); m.box('cream', [.45, .12, .035], [x, 2.05, .52]); });
  for (const [x, r] of [[-.95, .22], [.95, .16]]) { m.sphere('lantern', r, [x, 2.0 - r * .4, .68], [.9, 1.15, .9], 10); m.cyl('dark', r * .5, r * .5, .03, [x, 2.0 + r * .7, .68], 8); m.cyl('dark', r * .5, r * .5, .03, [x, 2.0 - r * 1.5, .68], 8); m.box('dark', [.01, .1, .01], [x, 2.2, .68]); }
  m.cyl('pot', .28, .28, .35, [-.5, 1.23, -.1], 14); m.cyl('pot', .29, .29, .03, [-.5, 1.42, -.1], 14); m.cyl('dark', .24, .24, .02, [-.5, 1.42, -.1], 14);
  for (const x of [.2, .55]) { m.cyl('bowl', .11, .07, .07, [x, 1.09, .2], 10); m.cyl('soup', .1, .1, .005, [x, 1.125, .2], 10); }
  for (let k = 0; k < 4; k++) m.cyl('bowl', .1, .07, .06, [.6, 1.09 + k * .05, -.2], 10);
  m.box('iron', [.5, .05, .4], [.7, 1.1, -.2]); bar(m, 'pot', [.0, 1.12, -.3], [-.1, 1.5, -.35], .02, .02); m.sphere('pot', .06, [-.1, 1.52, -.35], [1, .6, 1], 6);
  for (const x of [-.7, 0, .7]) { m.cyl('red', .17, .17, .05, [x, .5, .95], 12); for (let k = 0; k < 3; k++) { const a = k * 2.094; m.cyl('wood2', .02, .02, .47, [x + Math.sin(a) * .11, .235, .95 + Math.cos(a) * .11], 6); } }
  return m;
}

function kadomatsu() {
  const m = new Model('kadomatsu', { straw: mat('#c9b27a', .95), rope: mat('#f1ede4', .9), red: mat('#c0392b', .8), bamboo: mat('#9aab4a', .75), cut: mat('#d8d0a0', .8), pine: mat('#2f6a35', .85), pine2: mat('#3f7a3d', .85), plum: mat('#f0a8c0', .75), branch: mat('#5a3d24', .88), fern: mat('#4f8a36', .8) });
  [-.65, .65].forEach((x, i) => {
    m.cyl('straw', .24, .26, .4, [x, .2, 0], 12); for (const y of [.08, .2, .32]) m.cyl('rope', .262, .262, .035, [x, y, 0], 12); m.cyl('red', .263, .263, .02, [x, .2, 0], 12);
    [[0, 0, 1.15], [-.1, .05, .95], [.1, .05, .75]].forEach(([dx, dz, h], k) => { m.cyl('bamboo', .06, .065, h, [x + dx, .4 + h / 2, dz], 10); m.cyl('cut', .055, .055, .008, [x + dx, .4 + h, dz], 10, [.6, 0, 0]); m.cyl('rope', .067, .067, .03, [x + dx, .4 + h * .3, dz], 10); });
    for (let k = 0; k < 5; k++) { const a = k * 1.256 + i; cone(m, k % 2 ? 'pine' : 'pine2', .09, .008, .42, [x + Math.sin(a) * .14, .45, Math.cos(a) * .14]); }
    bar(m, 'branch', [x - .1, .5, .12], [x - .35, .85, .2], .018, .018); for (const [dx, dy] of [[-.35, .85], [-.28, .75], [-.4, .78]]) m.sphere('plum', .03, [x + dx + .1, dy, .2], [1, 1, 1], 5);
    m.cyl('fern', .02, .04, .3, [x + .2, .55, .12], 6, [0, 0, -.6]); m.box('red', [.02, .22, .01], [x + .22, .7, .22], [0, 0, .3]);
  });
  m.box('straw', [1.6, .03, .5], [0, .015, 0]);
  return m;
}

function windChimeStand() {
  const m = new Model('wind_chime_stand', { wood: mat('#8a5a30', .85), wood2: mat('#5a3d24', .88), glass: glassMat('#bfe0ee', .5), cord: mat('#c9b27a', .9), clap: mat('#9aa3aa', .4, .7), t1: mat('#f0a8c0', .85), t2: mat('#a8d4c8', .85), t3: mat('#f2d870', .85), t4: mat('#a8b8e8', .85) });
  for (const s of [-1, 1]) { m.box('wood', [.06, 1.9, .06], [s * .55, .95, 0]); m.box('wood2', [.4, .06, .3], [s * .55, .03, 0]); bar(m, 'wood2', [s * .55, .1, 0], [s * .55, .6, 0], .03, .03); m.box('wood2', [.04, .04, .3], [s * .55, .5, 0]); }
  m.box('wood', [1.3, .07, .07], [0, 1.9, 0]); m.box('wood2', [1.14, .04, .04], [0, .55, 0]);
  const T = ['t1', 't2', 't3', 't4'];
  for (let k = 0; k < 12; k++) {
    const x = -.5 + k * .0909, drop = (k % 3) * .12, y = 1.55 - drop;
    m.box('cord', [.008, .35 + drop, .008], [x, 1.9 - (.35 + drop) / 2, 0]); m.cyl('glass', .022, .05, .08, [x, y, 0], 10); m.cyl('glass', .052, .052, .01, [x, y - .045, 0], 10); m.sphere('clap', .012, [x, y - .03, 0], [1, 1, 1], 5);
    m.box('cord', [.004, .06, .004], [x, y - .08, 0]); m.box(T[k % 4], [.04, .2, .004], [x, y - .21, 0]);
  }
  m.box('wood2', [.08, .1, .08], [0, 1.99, 0]);
  return m;
}

// ---------------------------------------------------------------- fantasy

function staffStand() {
  const m = new Model('staff_stand', { wood: mat('#7a4a2c', .85), wood2: mat('#5a3d24', .88), crystal: mat('#a070e8', .3, 0, { emissive: '#8a50e0' }), gold: mat('#c9a43a', .35, .8), white: mat('#f4f1ea', .85), blue: mat('#4f9ae0', .4, 0, { emissive: '#3f8ae0' }), iron: mat('#3a3d41', .5, .5) });
  m.cyl('wood', .35, .38, .12, [0, .06, 0], 16); for (const y of [.4, .95]) m.torus('gold', .2, .015, [0, y, 0], [HALF, 0, 0], Math.PI * 2, 5, 18);
  for (let k = 0; k < 3; k++) { const a = k * 2.094; m.cyl('wood2', .015, .015, .9, [Math.sin(a) * .2, .55, Math.cos(a) * .2], 6); }
  const staffs = [[0, .1, 1.55, 'wood'], [1.26, .12, 1.45, 'wood2'], [2.51, .1, 1.5, 'wood'], [3.77, .12, 1.35, 'wood2'], [5.03, .1, 1.5, 'wood']];
  staffs.forEach(([a, r, h, c], i) => {
    const bx = Math.sin(a) * .09, bz = Math.cos(a) * .09, tx = Math.sin(a) * .13, tz = Math.cos(a) * .13, top = [tx, .12 + h, tz];
    limb(m, c, [bx, .12, bz], top, .022, .018, 7);
    if (i === 0) { cone(m, 'crystal', .06, .005, .12, [tx, top[1], tz], 6); m.cyl('crystal', .005, .06, .1, [tx, top[1] - .1, tz], 6); m.torus('gold', .05, .008, [tx, top[1] - .05, tz], [HALF, 0, 0], Math.PI * 2, 4, 10); }
    if (i === 1) { m.torus('gold', .07, .012, [tx, top[1] + .06, tz], [0, 0, 0], Math.PI * 2, 4, 14); m.sphere('blue', .03, [tx, top[1] + .06, tz], [1, 1, 1], 6); m.torus('gold', .04, .008, [tx, top[1] - .03, tz], [HALF, 0, 0], Math.PI * 2, 4, 10); }
    if (i === 2) { blade(m, 'white', [tx, top[1], tz], a, 1.3, .3, .05, 4, .008); blade(m, 'white', [tx, top[1] - .05, tz], a + 3.1, 1.2, .24, .04, 4, .008); m.sphere('gold', .025, [tx, top[1], tz], [1, 1, 1], 5); }
    if (i === 3) { m.sphere('gold', .07, [tx, top[1] + .06, tz], [1, 1, 1], 8); for (let k = 0; k < 4; k++) { const b = k * 1.57; bar(m, 'gold', [tx, top[1] - .03, tz], [tx + Math.sin(b) * .06, top[1] + .1, tz + Math.cos(b) * .06], .012, .012); } m.sphere('blue', .035, [tx, top[1] + .06, tz], [1, 1, 1], 6); }
    if (i === 4) { m.torus('iron', .06, .012, [tx, top[1] + .05, tz], [0, 0, 0], Math.PI * 2, 4, 14); m.sphere('crystal', .025, [tx, top[1] + .08, tz], [1, 1, 1], 6); bar(m, c, [tx, top[1], tz], [tx + .05, top[1] + .1, tz], .014, .014); }
  });
  return m;
}

function armorStand() {
  const m = new Model('armor_stand', { steel: mat('#9aa3aa', .35, .8), steel2: mat('#7a838a', .4, .7), gold: mat('#c9a43a', .35, .8), red: mat('#8a2a22', .75), dark: mat('#2a2b2e', .7), wood: mat('#5a3d24', .88), leather: mat('#5a3d24', .85) });
  m.box('wood', [.5, .06, .4], [0, .03, 0]); m.cyl('wood', .025, .025, 1.2, [0, .65, -.04], 8);
  for (const s of [-1, 1]) {
    m.box('steel2', [.12, .1, .26], [s * .1, .11, .04]); limb(m, 'steel', [s * .1, .16, 0], [s * .1, .55, 0], .06, .07, 8); m.sphere('steel2', .065, [s * .1, .57, .02], [1, 1, 1], 8); limb(m, 'steel', [s * .1, .57, 0], [s * .1, .95, 0], .08, .09, 8);
    m.sphere('steel', .11, [s * .26, 1.38, 0], [1, .8, 1], 9); limb(m, 'steel', [s * .27, 1.35, 0], [s * .3, 1.12, .06], .06, .055, 7); m.sphere('steel2', .055, [s * .3, 1.12, .06], [1, 1, 1], 7); limb(m, 'steel', [s * .3, 1.12, .06], [s * .31, .9, .14], .055, .05, 7); m.box('steel2', [.07, .1, .07], [s * .31, .85, .15]);
  }
  frustum(m, 'steel', [.22, .15, .2, .12, .16], [0, .83, 0]); m.box('steel', [.4, .45, .22], [0, 1.2, 0]); m.sphere('steel', 1, [0, 1.22, .06], [.2, .22, .1], 10); m.box('gold', [.04, .4, .01], [0, 1.2, .17]); m.cyl('steel2', .1, .12, .08, [0, 1.46, 0], 10);
  m.sphere('steel', .12, [0, 1.63, 0], [1, 1.1, 1.05], 10); m.box('dark', [.15, .02, .02], [0, 1.62, .12]); m.box('steel2', [.14, .06, .05], [0, 1.55, .1]); m.sphere('red', 1, [0, 1.8, -.05], [.035, .1, .17], 6); m.box('gold', [.02, .08, .1], [0, 1.74, .0]);
  bar(m, 'steel', [.31, .72, .17], [.31, 1.0, .17], .04, .012); m.box('gold', [.2, .03, .03], [.31, 1.02, .17]); m.cyl('leather', .02, .02, .12, [.31, 1.1, .17], 6); m.sphere('gold', .025, [.31, 1.18, .17], [1, 1, 1], 6);
  m.prism('steel2', [[-.15, .15], [.15, .15], [.14, -.1], [0, -.3], [-.14, -.1]], .03, [-.36, 1.05, .16]); m.box('red', [.05, .3, .036], [-.36, 1.05, .16]); m.box('red', [.2, .05, .036], [-.36, 1.08, .16]);
  return m;
}

function swordInStone() {
  const m = new Model('sword_in_stone', { rock: mat('#8f8a80', .96), rock2: mat('#7d786e', .96), moss: mat('#5a7a3a', .9), blade: mat('#d8dde0', .25, .9), gold: mat('#c9a43a', .35, .8), grip: mat('#3a2418', .85), crack: mat('#2a2b2e', .96), grass: mat('#6f9a45', .88), glow: mat('#9fd8ff', .4, 0, { emissive: '#7fc8ff' }) });
  rock(m, 'rock', { radius: .5, seed: 5, squash: [1.2, .95, .85], rough: .13, detail: 2, floor: -.6 }, [0, .6 * .5 * .95, 0]); boulder(m, 'rock2', .3, [.5, 0, .25], { seed: 8, detail: 2 }); boulder(m, 'rock2', .22, [-.45, 0, .3], { seed: 9 });
  m.box('blade', [.07, .5, .012], [0, .98, 0]); m.box('glow', [.012, .46, .014], [0, .98, 0]); cone(m, 'blade', .035, .002, .06, [0, 1.23, 0], 4); m.box('gold', [.3, .04, .04], [0, 1.2 - .0, 0]); m.cyl('grip', .02, .02, .16, [0, 1.3, 0], 8); m.sphere('gold', .04, [0, 1.4, 0], [1, 1, 1], 8);
  for (const [x, z, a] of [[.1, .15, .4], [-.15, .12, -.5], [.05, -.2, 2.0]]) m.box('crack', [.2, .012, .012], [x, .72, z], [0, a, 0]);
  for (const [x, z] of [[.2, .3], [-.3, .2], [.0, .34]]) m.sphere('moss', .11, [x, .22, z], [1.3, .4, 1], 6);
  for (let k = 0; k < 8; k++) { const a = k * .8; blade(m, 'grass', [Math.sin(a) * .42, .02, .3 + Math.cos(a) * .3], a, 1.2, .18, .03, 2, .008); }
  return m;
}

// ---------------------------------------------------------------- SF

function pilotSeat() {
  const m = new Model('pilot_seat', { seat: mat('#2a2f36', .7), seat2: mat('#3a424c', .7), metal: mat('#9aa3aa', .4, .7), dark: mat('#1a1d21', .6, .3), floor: mat('#4a5058', .6, .4), blue: mat('#2f8fff', .5, 0, { emissive: '#2f8fff' }), green: mat('#3fe08a', .5, 0, { emissive: '#3fe08a' }), red: mat('#e0392a', .5, 0, { emissive: '#e0392a' }), amber: mat('#f2a02a', .5, 0, { emissive: '#f2a02a' }), strap: mat('#c0392b', .8) });
  m.box('floor', [1.2, .06, 1.4], [0, .03, 0]); m.cyl('dark', .15, .2, .3, [0, .21, -.35], 12); m.box('seat', [.5, .12, .5], [0, .42, -.3]); m.box('seat2', [.44, .04, .44], [0, .5, -.3]);
  m.box('seat', [.5, .8, .12], [0, .9, -.6], [-.12, 0, 0]); m.box('seat2', [.44, .7, .04], [0, .92, -.54], [-.12, 0, 0]); m.box('seat', [.3, .25, .1], [0, 1.4, -.65], [-.12, 0, 0]); for (const s of [-1, 1]) m.box('seat', [.06, .6, .16], [s * .27, .95, -.55], [-.12, 0, 0]);
  for (const s of [-1, 1]) m.box('strap', [.06, .7, .01], [s * .12, .95, -.53], [-.12, 0, 0]);
  for (const s of [-1, 1]) { m.box('dark', [.16, .14, .6], [s * .38, .58, -.25]); cyl2(s); }
  function cyl2(s) { m.cyl('metal', .015, .015, .2, [s * .38, .75, -.15], 6); m.sphere('dark', .035, [s * .38, .86, -.15], [1, 1, 1], 8); for (let k = 0; k < 3; k++) m.box(['blue', 'green', 'red'][k], [.03, .012, .03], [s * .38 + (k - 1) * .04, .66, -.38]); }
  m.box('dark', [1.1, .4, .35], [0, .8, .5], [-.6, 0, 0]);
  const onPanel = (u, v) => [u, .8 + .205 * .825 + v * .565, .5 - .205 * .565 + v * .825], rot = [-.6, 0, 0];
  m.box('blue', [.4, .01, .2], onPanel(0, 0), rot); m.box('green', [.2, .01, .15], onPanel(-.38, .02), rot); m.box('amber', [.2, .01, .15], onPanel(.38, .02), rot);
  [[-.2, 'red'], [0, 'green'], [.2, 'blue']].forEach(([u, c]) => m.box(c, [.06, .012, .04], onPanel(u, -.12), rot));
  for (const s of [-1, 1]) m.box('metal', [.05, 1.5, .05], [s * .56, .8, .55]); m.box('dark', [.8, .08, .3], [0, 1.55, .15]); for (let k = 0; k < 4; k++) m.box(k % 2 ? 'amber' : 'blue', [.08, .015, .06], [-.3 + k * .2, 1.51, .15]);
  bar(m, 'metal', [-.56, 1.5, .55], [-.35, 1.55, .15], .04, .04); bar(m, 'metal', [.56, 1.5, .55], [.35, 1.55, .15], .04, .04);
  return m;
}

function holoMapTable() {
  const m = new Model('holo_map_table', { dark: mat('#1a1d21', .55, .4), metal: mat('#9aa3aa', .4, .7), blue: mat('#3fa0ff', .5, 0, { emissive: '#3fa0ff' }), dim: mat('#1f5a9a', .5, 0, { emissive: '#1f5a9a' }), green: mat('#3fe08a', .5, 0, { emissive: '#3fe08a' }), amber: mat('#f2a02a', .5, 0, { emissive: '#f2a02a' }), red: mat('#e0392a', .5, 0, { emissive: '#e0392a' }) });
  m.cyl('dark', .5, .6, .62, [0, .31, 0], 20); m.cyl('metal', 1.0, 1.0, .12, [0, .68, 0], 28); m.cyl('dark', .9, .9, .02, [0, .75, 0], 28); m.torus('blue', .95, .025, [0, .76, 0], [HALF, 0, 0], Math.PI * 2, 5, 32);
  for (let k = 0; k < 8; k++) { const a = k * .785; m.box('dark', [.28, .03, .14], [Math.sin(a) * .8, .78, Math.cos(a) * .8], [0, a, 0]); for (let j = 0; j < 3; j++) m.box(['green', 'amber', 'blue'][(j + k) % 3], [.04, .012, .03], [Math.sin(a) * .8 + Math.cos(a) * (j - 1) * .07, .8, Math.cos(a) * .8 - Math.sin(a) * (j - 1) * .07], [0, a, 0]); }
  m.cyl('dim', .7, .7, .01, [0, .77, 0], 28); m.torus('dim', .5, .008, [0, .78, 0], [HALF, 0, 0], Math.PI * 2, 4, 28); m.torus('dim', .3, .008, [0, .78, 0], [HALF, 0, 0], Math.PI * 2, 4, 20);
  [[-.3, .1, .22, .5], [.1, .25, .25, .38], [.35, -.2, .18, .3], [-.15, -.35, .2, .26], [.05, -.05, .12, .62], [.4, .25, .13, .22], [-.45, -.15, .15, .2]].forEach(([x, z, r, h], i) => { cone(m, i % 2 ? 'blue' : 'dim', r, r * .08, h, [x, .78, z], 8); });
  for (const [x, z, c] of [[-.3, .2, 'green'], [.3, -.1, 'amber'], [.0, .4, 'red']]) { m.box(c, [.015, .35, .015], [x, 1.0, z]); m.sphere(c, .04, [x, 1.2, z], [1, 1, 1], 6); }
  m.torus('blue', .6, .01, [0, 1.3, 0], [HALF, 0, 0], Math.PI * 2, 4, 28);
  return m;
}

function robotChargingPod() {
  const m = new Model('robot_charging_pod', { dark: mat('#1a1d21', .55, .4), metal: mat('#9aa3aa', .4, .7), white: mat('#eef2f4', .5, .1), green: mat('#3fe08a', .5, 0, { emissive: '#3fe08a' }), blue: mat('#2f8fff', .5, 0, { emissive: '#2f8fff' }), glass: glassMat('#8fd0e8', .25), cable: mat('#2a2b2e', .7) });
  m.cyl('dark', .45, .45, .12, [0, .06, 0], 20); m.torus('green', .33, .02, [0, .14, 0], [HALF, 0, 0], Math.PI * 2, 5, 24); m.cyl('metal', .25, .25, .03, [0, .135, 0], 18);
  m.box('white', [.7, 1.8, .15], [0, 1.02, -.3]); for (const s of [-1, 1]) { m.box('white', [.1, 1.8, .6], [s * .4, 1.02, -.05]); m.box('blue', [.015, 1.4, .02], [s * .35, 1.05, .2]); }
  m.cyl('dark', .45, .45, .1, [0, 1.95, 0], 20); m.box('white', [.7, .05, .5], [0, 1.88, 0]); m.box('green', [.2, .03, .06], [0, 1.9, .26]);
  m.box('glass', [.7, 1.7, .03], [0, 1.02, .28]);
  for (const y of [.5, 1.0, 1.5]) { m.box('dark', [.5, .04, .04], [0, y, -.2]); m.box('green', [.3, .02, .02], [0, y, -.18]); }
  m.cyl('metal', .03, .03, .1, [0, .9, -.22], 8, [HALF, 0, 0]); m.cyl('metal', .03, .03, .1, [0, 1.2, -.22], 8, [HALF, 0, 0]);
  for (const x of [-.12, .12]) { bar(m, 'cable', [x, 1.0, -.28], [x * 1.5, 1.0, -.45], .03, .03); bar(m, 'cable', [x * 1.5, 1.0, -.45], [x * 2.5, .3, -.5], .03, .03); }
  return m;
}

// ---------------------------------------------------------------- outdoor

function drinkingFountain() {
  const m = new Model('drinking_fountain', { stone: mat('#9a968c', .95), stone2: mat('#8a867c', .95), metal: mat('#b9c0c6', .3, .85), water: mat('#9fd0e8', .2, .2), bowl: mat('#9aa3aa', .4, .7), dark: mat('#2a2b2e', .7) });
  m.box('stone2', [.5, .1, .5], [0, .05, 0]); frustum(m, 'stone', [.2, .2, .15, .15, .7], [0, .1, 0]);
  shell(m, 'stone', [[.22, .8], [.27, .92]], [[.17, .85], [.2, .92]], [0, 0, 0], 16); m.cyl('stone', .22, .22, .03, [0, .815, 0], 16);
  m.cyl('water', .15, .15, .005, [0, .875, 0], 14); m.cyl('dark', .025, .025, .008, [0, .88, .05], 8);
  m.cyl('metal', .025, .025, .14, [0, .98, -.12], 8); bar(m, 'metal', [0, 1.05, -.12], [0, 1.03, .02], .025, .025); m.sphere('metal', .03, [0, 1.03, .02], [1, 1, 1], 8); m.box('metal', [.06, .03, .04], [.08, .93, -.2]);
  m.box('water', [.01, .01, .1], [0, 1.06, .07], [.5, 0, 0]);
  m.cyl('bowl', .1, .08, .05, [.0, .125, .22], 12); m.cyl('water', .08, .08, .005, [0, .15, .22], 10);
  return m;
}

function seesaw() {
  const m = new Model('seesaw', { plank: mat('#f2c81f', .7), handle: mat('#c0392b', .6, .3), frame: mat('#2f5fb5', .6, .3), tyre: mat('#1f2124', .9), metal: mat('#9aa3aa', .4, .7), seat: mat('#c98a2a', .8) });
  m.box('plank', [.3, .06, 3.0], [0, .62, 0], [.14, 0, 0]);
  for (const e of [-1, 1]) { const z = e * 1.1, y = .62 - e * 1.1 * .14 * 1.0; for (const s of [-1, 1]) bar(m, 'handle', [s * .12, y + .03, z], [s * .12, y + .3, z], .025, .025); bar(m, 'handle', [-.12, y + .3, z], [.12, y + .3, z], .025, .025); m.box('seat', [.28, .03, .3], [0, y + .04, z + e * .2], [.14, 0, 0]); }
  for (const s of [-1, 1]) { bar(m, 'frame', [s * .14, 0, -.3], [s * .14, .6, 0], .05, .04); bar(m, 'frame', [s * .14, 0, .3], [s * .14, .6, 0], .05, .04); m.box('frame', [.04, .04, .6], [s * .14, .02, 0]); }
  m.cyl('metal', .03, .03, .4, [0, .6, 0], 8, [0, 0, HALF]);
  m.torus('tyre', .16, .055, [0, .17, 1.35], [0, HALF, 0], Math.PI * 2, 6, 14); m.torus('tyre', .16, .055, [0, .17, -1.35], [0, HALF, 0], Math.PI * 2, 6, 14);
  return m;
}

function evCharger() {
  const m = new Model('ev_charger', { white: mat('#eef2f4', .5, .1), green: mat('#3fa860', .5), dark: mat('#2a2b2e', .6), screen: mat('#3fe0a8', .5, 0, { emissive: '#3fe0a8' }), blue: mat('#2f8fff', .5, 0, { emissive: '#2f8fff' }), cable: mat('#1f2124', .7), concrete: mat('#b9b5aa', .92), metal: mat('#9aa3aa', .4, .7) });
  m.box('dark', [.4, .1, .3], [0, .05, 0]); m.box('white', [.34, 1.3, .22], [0, .75, 0]); m.box('green', [.36, .2, .24], [0, 1.5, 0]); m.box('dark', [.3, .02, .2], [0, 1.61, 0]);
  m.box('dark', [.24, .2, .015], [0, 1.2, .113]); m.box('screen', [.2, .16, .012], [0, 1.2, .12]); m.box('dark', [.12, .05, .02], [0, 1.02, .115]); m.box('blue', [.1, .02, .015], [0, 1.02, .125]);
  [[-.03, 1.4, .0], [.0, 1.36, 0], [.03, 1.32, 0]].forEach(([x, y], k) => m.box('screen', [.025, .06, .008], [x, y, .122], [0, 0, k % 2 ? .5 : -.5]));
  m.box('dark', [.14, .24, .12], [.24, .85, .02]); m.cyl('metal', .035, .04, .22, [.24, .85, .1], 8, [HALF, 0, 0]); m.cyl('dark', .045, .045, .06, [.24, .85, .2], 8, [HALF, 0, 0]);
  for (let k = 0; k < 3; k++) m.torus('cable', .13, .014, [-.24, .5 - k * .005, .0], [0, HALF, 0], Math.PI * 2, 4, 14);
  bar(m, 'cable', [.24, .75, .0], [.15, .45, .1], .03, .03); bar(m, 'cable', [.15, .45, .1], [-.2, .35, .2], .03, .03);
  m.box('concrete', [.5, .12, .18], [0, .06, .42]);
  return m;
}

// ---------------------------------------------------------------- lamps

function stageSpotlightStand() {
  const m = new Model('stage_spotlight_stand', { leg: mat('#2a2b2e', .5, .5), metal: mat('#9aa3aa', .4, .7), black: mat('#1a1d21', .6, .3), lens: mat('#fffbe8', .4, 0, { emissive: '#fff2c0' }), cable: mat('#1f2124', .7) });
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + .5; bar(m, 'leg', [0, 1.45, 0], [Math.sin(a) * .45, .0, Math.cos(a) * .45], .035, .035); m.box('leg', [.1, .03, .1], [Math.sin(a) * .45, .015, Math.cos(a) * .45]); }
  m.cyl('metal', .03, .03, 1.2, [0, 1.0, 0], 8); m.cyl('metal', .022, .022, .7, [0, 1.65, 0], 8); m.cyl('leg', .04, .04, .08, [0, 1.38, 0], 8); m.cyl('leg', .035, .035, .06, [0, 1.98, 0], 8);
  m.box('metal', [.8, .03, .03], [0, 2.02, 0]); m.cyl('leg', .03, .03, .08, [0, 2.0, 0], 8);
  for (const x of [-.28, .28]) {
    bar(m, 'metal', [x - .12, 2.0, 0], [x - .12, 1.86, 0], .02, .02); bar(m, 'metal', [x + .12, 2.0, 0], [x + .12, 1.86, 0], .02, .02); bar(m, 'metal', [x - .12, 1.86, 0], [x + .12, 1.86, 0], .02, .02);
    const axis = [0, Math.cos(1.97), Math.sin(1.97)], c = [x, 1.84, .02];
    m.cyl('black', .1, .1, .26, c, 12, pose(0, 1.97)); for (let k = 0; k < 3; k++) m.cyl('black', .105, .105, .012, [c[0] - axis[0] * (.04 + k * .04), c[1] - axis[1] * (.04 + k * .04), c[2] - axis[2] * (.04 + k * .04)], 12, pose(0, 1.97));
    m.cyl('lens', .088, .088, .01, [c[0] + axis[0] * .135, c[1] + axis[1] * .135, c[2] + axis[2] * .135], 12, pose(0, 1.97));
    for (const [du, dv] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) m.box('black', du ? [.01, .14, .09] : [.14, .01, .09], [c[0] + axis[0] * .17 + du * .1, c[1] + axis[1] * .17 + dv * .1 * .95, c[2] + axis[2] * .17], [1.97 - HALF, 0, 0]);
    bar(m, 'cable', [x, 1.8, -.1], [0, 1.4, -.04], .012, .012);
  }
  return m;
}

function wallCandleSconce() {
  const m = new Model('wall_candle_sconce', { brass: mat('#b8923a', .3, .85), wood: mat('#5a3d24', .88), candle: mat('#f1ede4', .8), flame: mat('#ffd27a', .5, 0, { emissive: '#ffb030' }), wax: mat('#e8e2d0', .85) });
  m.box('wood', [.18, .4, .03], [0, .25, -.135]); m.box('brass', [.1, .2, .015], [0, .26, -.115]); m.sphere('brass', .03, [0, .26, -.105], [1, 1, 1], 8);
  bar(m, 'brass', [0, .26, -.1], [0, .2, .0], .025, .025); bar(m, 'brass', [0, .2, .0], [0, .22, .1], .02, .02); m.torus('brass', .05, .01, [0, .17, -.03], [0, HALF, 0], Math.PI * 2, 4, 12);
  m.cyl('brass', .05, .03, .035, [0, .205, .12], 10); m.cyl('brass', .055, .055, .008, [0, .225, .12], 10); m.cyl('candle', .022, .022, .13, [0, .29, .12], 8); m.sphere('wax', .014, [.022, .26, .12], [1, 1.4, 1], 5); cone(m, 'flame', .014, .002, .05, [0, .355, .12], 6);
  m.sphere('brass', .025, [0, .12, .0], [1, 1, 1], 6); m.sphere('brass', .02, [0, .09, .0], [1, 1.2, 1], 6);
  return m;
}

function gardenPathLamp() {
  const m = new Model('garden_path_lamp', { stone: mat('#8f8b80', .95), iron: mat('#2a2b2e', .5, .5), glow: mat('#ffe3a0', .5, 0, { emissive: '#ffd27a' }), gold: mat('#b08a3c', .4, .7), flame: mat('#ffb030', .5, 0, { emissive: '#ff9a20' }) });
  m.box('stone', [.25, .14, .25], [0, .07, 0]); frustum(m, 'stone', [.1, .1, .07, .07, .1], [0, .14, 0]); m.cyl('iron', .025, .03, .5, [0, .5, 0], 10); m.cyl('iron', .05, .05, .04, [0, .27, 0], 10); m.cyl('iron', .045, .045, .03, [0, .76, 0], 10);
  m.box('iron', [.17, .03, .17], [0, .785, 0]); frustum(m, 'glow', [.07, .07, .1, .1, .2], [0, .8, 0]); cone(m, 'flame', .03, .004, .08, [0, .83, 0], 6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(m, 'iron', [sx * .07, .8, sz * .07], [sx * .1, 1.0, sz * .1], .015, .015);
  frustum(m, 'iron', [.14, .14, .03, .03, .1], [0, 1.0, 0]); m.sphere('gold', .03, [0, 1.12, 0], [1, 1, 1], 6);
  return m;
}
// ---------------------------------------------------------------- buildings

function townHall() {
  const m = new Model('town_hall', { stone: mat('#d9cfb8', .9), trim: mat('#c4b99e', .9), plinth: mat('#9a9486', .92), roof: mat('#5a6670', .6, .3), copper: mat('#4f8a78', .6, .3), glass: glassMat('#2a3e4c', .75), frame: mat('#4a463e', .7), white: mat('#f2efe7', .85), door: mat('#3a2a1c', .8), face: mat('#fbf8ee', .6), gold: mat('#c9a43a', .4, .7), black: mat('#1f2124', .7), brick: mat('#8a4a3a', .9) });
  m.box('plinth', [18.4, .6, 10.4], [0, .3, 0]); m.box('stone', [18, 8.0, 10], [0, 4.6, 0]); m.box('trim', [18.3, .3, 10.3], [0, 4.6, 0]); m.box('trim', [18.6, .5, 10.6], [0, 8.85, 0]);
  frustum(m, 'roof', [9.3, 5.3, 3.5, .6, 1.9], [0, 9.1, 0]); for (const s of [-1, 1]) m.box('brick', [.8, 1.4, .8], [s * 6.5, 10.4, -2.5]);
  m.box('stone', [3.4, 2.9, 3.4], [0, 10.95, 0]); m.box('trim', [3.8, .3, 3.8], [0, 12.55, 0]); m.box('stone', [3.0, 2.6, 3.0], [0, 14.0, 0]); m.box('trim', [3.5, .3, 3.5], [0, 15.45, 0]);
  for (let f = 0; f < 4; f++) {
    const yaw = FACES[f], p = (u, v, k) => at(yaw, [u, 14.0 + v, 1.5 + k]);
    m.cyl('gold', 1.0, 1.0, .08, p(0, 0, .03), 24, pose(yaw, HALF)); m.cyl('face', .9, .9, .1, p(0, 0, .05), 24, pose(yaw, HALF));
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; m.box('black', [.06, k % 3 ? .1 : .18, .03], p(Math.sin(a) * .75, Math.cos(a) * .75, .1), [0, yaw, -a]); }
    for (const [a, len, w] of [[5.323, .45, .08], [1.047, .7, .05]]) m.box('black', [w, len, .03], p(Math.sin(a) * len / 2, Math.cos(a) * len / 2, .1), [0, yaw, -a]);
    archWindow(m, 'trim', 'glass', at(yaw, [0, 11.2, 1.72]), .7, 1.2, yaw);
  }
  frustum(m, 'copper', [1.85, 1.85, .15, .15, 2.0], [0, 15.6, 0]); m.sphere('gold', .13, [0, 17.7, 0], [1, 1, 1], 8); m.cyl('gold', .03, .04, .7, [0, 18.1, 0], 6);
  for (const u of [-7.6, -5.8, -4.0, 4.0, 5.8, 7.6]) for (const y of [3.0, 6.7]) archWindow(m, 'trim', 'glass', [u, y, 5.03], 1.0, 1.8, 0);
  for (const u of [-7.5, -5, -2.5, 0, 2.5, 5, 7.5]) for (const y of [3.0, 6.7]) win(m, 'frame', 'glass', at(FACES[2], [u, y, 5.0]), [1.0, 1.8], FACES[2], false);
  for (const f of [1, 3]) for (const u of [-3, 0, 3]) for (const y of [3.0, 6.7]) win(m, 'frame', 'glass', at(FACES[f], [u, y, 9.0]), [1.0, 1.8], FACES[f], false);
  m.box('plinth', [8.4, .5, 2.2], [0, .85, 6.1]);
  for (const x of [-3.4, -1.3, 1.3, 3.4]) column(m, 'white', [x, 1.1, 6.6], .34, 6.2);
  m.box('trim', [8.6, .7, 2.6], [0, 7.65, 6.15]); gable(m, 'roof', 9.0, 1.6, .2, 2.8, [0, 8.0, 6.15]); m.prism('stone', [[-4.2, 0], [0, 1.3], [4.2, 0]], .3, [0, 8.0, 7.35]); m.cyl('face', .4, .4, .04, [0, 8.55, 7.52], 16, [HALF, 0, 0]);
  m.box('door', [2.2, 3.4, .15], [0, 2.4, 5.05]); arch(m, 'trim', [0, 4.1, 5.1], 1.1, .15, .3); for (const s of [-1, 1]) m.box('door', [1.0, 2.6, .12], [s * 2.5, 2.0, 5.05]);
  m.stairs('plinth', { width: 5.5, steps: 4, rise: .27, run: .25 }, [0, 0, 7.2]);
  return m;
}

function horseStable() {
  const m = new Model('horse_stable', { board: mat('#8a5a38', .9), board2: mat('#7a4a2c', .9), trim: mat('#f1ede4', .85), roof: mat('#4a4f55', .55, .3), dark: mat('#1e1f21', .9), hay: mat('#d8b44a', .95), copper: mat('#4f8a78', .6, .3), horse: mat('#8a5a30', .85), horse2: mat('#3a2a1c', .85), horse3: mat('#d8d0c0', .85), water: mat('#7fb8d4', .3, .2), wood: mat('#6a4a2c', .88), stone: mat('#8a867c', .95), metal: mat('#2a2b2e', .6, .4) });
  m.box('stone', [20.4, .4, 7.4], [0, .2, 0]); m.box('board', [20, 3.6, 7], [0, 2.2, 0]);
  for (let i = 0; i < 25; i++) { const x = -9.6 + i * .8; m.box('board2', [.07, 3.6, .03], [x, 2.2, 3.52]); m.box('board2', [.07, 3.6, .03], [x, 2.2, -3.52]); }
  gable(m, 'roof', 8.8, 2.6, .2, 20.8, [0, 4.0, 0], TURN); for (const s of [-1, 1]) m.prism('board2', [[-3.5, 0], [0, 2.4], [3.5, 0]], .3, [s * 10.0, 4.0, 0], TURN);
  for (let i = 0; i < 6; i++) {
    const x = -8.25 + i * 3.3;
    m.box('board2', [1.5, 1.35, .08], [x, 1.08, 3.56]); for (const [dx, w, h, dy] of [[0, 1.6, .08, .38], [0, 1.6, .08, 1.78], [-.76, .08, 1.4, 1.08], [.76, .08, 1.4, 1.08]]) m.box('trim', [w, h, .1], [x + dx, dy + .0, 3.6]);
    bar(m, 'trim', [x - .7, .45, 3.62], [x + .7, 1.7, 3.62], .06, .02);
    m.box('dark', [1.5, 1.2, .06], [x, 2.65, 3.52]); for (const [dx, w, h, dy] of [[0, 1.6, .08, 2.05], [0, 1.6, .08, 3.28], [-.76, .08, 1.3, 2.65], [.76, .08, 1.3, 2.65]]) m.box('trim', [w, h, .1], [x + dx, dy, 3.6]);
    if (i !== 2 && i !== 5) { const c = ['horse', 'horse2', 'horse3', 'horse', 'horse2'][i % 5]; limb(m, c, [x, 2.0, 3.2], [x + .1, 2.8, 3.5], .22, .15, 8); m.box(c, [.24, .52, .22], [x + .12, 3.0, 3.62], [.55, 0, 0]); m.box(c, [.2, .22, .2], [x + .12, 2.8, 3.84], [.55, 0, 0]); for (const s of [-1, 1]) cone(m, c, .05, .01, .14, [x + .12 + s * .09, 3.22, 3.52], 5); m.box('dark', [.1, .3, .05], [x + .12, 3.08, 3.46], [.55, 0, 0]); for (const s of [-1, 1]) m.sphere('dark', .02, [x + .12 + s * .13, 3.04, 3.68], [1, 1, 1], 4); }
  }
  for (let i = 0; i <= 6; i++) m.box('trim', [.18, 3.6, .12], [-9.9 + i * 3.3, 2.2, 3.58]);
  m.box('roof', [20.6, .1, 1.7], [0, 3.5, 4.3], [.35, 0, 0]); for (const x of [-9.7, -5, 0, 5, 9.7]) m.cyl('wood', .07, .07, 3.1, [x, 1.95, 4.95], 8); bar(m, 'wood', [-9.7, 1.2, 4.95], [9.7, 1.2, 4.95], .08, .08);
  m.box('board', [1.6, 1.6, 1.0], [0, 5.1, 2.8]); gable(m, 'roof', 2.2, .9, .1, 1.6, [0, 5.9, 2.9]); m.box('dark', [1.0, 1.0, .05], [0, 5.1, 3.32]); m.box('hay', [.8, .3, .06], [0, 4.8, 3.34]); m.box('wood', [.1, .1, .9], [0, 6.5, 3.35]); m.cyl('metal', .08, .08, .05, [0, 6.35, 3.7], 8, [0, 0, HALF]);
  m.box('board2', [1.2, 1.0, 1.2], [0, 7.1, 0]); for (let f = 0; f < 4; f++) m.box('dark', [.5, .6, .05], at(FACES[f], [0, 7.1, .62]), [0, FACES[f], 0]); frustum(m, 'copper', [.9, .9, .08, .08, .6], [0, 7.6, 0]); m.cyl('metal', .03, .03, .9, [0, 8.5, 0], 6); m.box('metal', [.5, .12, .03], [0, 8.9, 0]);
  m.box('wood', [2.4, .4, .6], [6.8, .2, 5.4]); m.box('water', [2.2, .02, .5], [6.8, .38, 5.4]); m.box('wood', [.08, .6, .08], [5.6, .3, 5.4]); m.box('wood', [.08, .6, .08], [8.0, .3, 5.4]);
  m.box('board2', [2.4, 2.8, .08], [10.06, 1.8, 0], [0, HALF, 0]); for (const dz of [-1.2, 0, 1.2]) m.box('trim', [.12, 2.9, .06], [10.1, 1.8, dz]);
  return m;
}

function smallCinema() {
  const m = new Model('small_cinema', { brick: mat('#8a4a3a', .92), brick2: mat('#7a3f30', .92), trim: mat('#e8e0cc', .88), glass: glassMat('#2a3e4c', .75), frame: mat('#3a2a1c', .8), door: mat('#1e1f21', .6), marquee: mat('#b8372b', .7), cream: mat('#f2efe4', .85), bulb: mat('#ffd27a', .5, 0, { emissive: '#ffc040' }), neon: mat('#ff4a4a', .5, 0, { emissive: '#ff3030' }), p1: mat('#2f5fb5', .7), p2: mat('#e0a02a', .7), p3: mat('#3fa860', .7), p4: mat('#c0392b', .7), dark: mat('#2a2b2e', .7), roof: mat('#5a5f66', .7), stone: mat('#8a867c', .95), sign: mat('#f4efe3', .85) });
  m.box('stone', [12.4, .5, 15.4], [0, .25, 0]); m.box('brick', [12, 8.5, 15], [0, 4.75, 0]); for (const x of [-5.7, -2.1, 2.1, 5.7]) m.box('brick2', [.6, 8.5, .2], [x, 4.75, 7.6]);
  m.box('trim', [12.4, .4, 15.4], [0, 9.2, 0]); [[12, .6, 9.4, .4], [8.4, .6, 10.0, .4], [4.6, .6, 10.6, .4]].forEach(([w, h, y, d]) => m.box('brick2', [w, h, d], [0, y, 7.35])); m.box('brick', [8, 2.0, 6], [0, 10.2, -3.5]);
  for (const x of [-2.5, 2.5]) m.box('roof', [1.8, 1.0, 1.4], [x, 11.7, -3.5]);
  m.box('door', [3.8, 2.9, .12], [0, 1.95, 7.56]); m.box('glass', [3.5, 2.6, .08], [0, 1.95, 7.62]); for (const x of [-1.2, 0, 1.2]) m.box('frame', [.08, 2.7, .1], [x, 1.95, 7.64]); m.box('trim', [4.1, .2, .2], [0, 3.5, 7.6]);
  m.box('marquee', [8, .6, 1.8], [0, 4.4, 8.4]); m.box('trim', [8.2, .12, 2.0], [0, 4.76, 8.4]); for (let k = 0; k < 16; k++) m.box(k % 2 ? 'cream' : 'marquee', [.5, .5, .05], [-3.75 + k * .5, 4.4, 9.32]);
  for (let k = 0; k < 17; k++) m.box('bulb', [.12, .12, .12], [-3.9 + k * .4875, 4.05, 9.3]); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) m.box('bulb', [.12, .12, .12], [s * 4.05, 4.05, 8.9 - k * .45]);
  for (const s of [-1, 1]) bar(m, 'frame', [s * 3.9, 4.7, 8.9], [s * 3.9, 6.4, 7.7], .05, .05);
  [[3.4, 'p1'], [5.0, 'p2']].forEach(([x, c]) => { m.box('frame', [1.4, 2.0, .1], [x, 3.4, 7.58]); m.box(c, [1.2, 1.8, .04], [x, 3.4, 7.64]); m.box('cream', [1.0, .4, .045], [x, 2.9, 7.66]); });
  [[-3.5, 'p3'], [0, 'p4'], [3.5, 'p2']].forEach(([x, c]) => { m.box('frame', [2.5, 3.1, .1], [x, 6.5, 7.58]); m.box(c, [2.3, 2.9, .04], [x, 6.5, 7.64]); m.box('cream', [1.8, .5, .045], [x, 5.7, 7.66]); });
  m.box('trim', [1.8, 2.6, 1.2], [-4.4, 1.8, 8.2]); m.box('glass', [1.2, .9, .05], [-4.4, 2.0, 8.82]); m.box('roof', [2.0, .15, 1.4], [-4.4, 3.2, 8.2]); m.box('dark', [1.4, .1, .3], [-4.4, 1.5, 8.85]);
  m.box('sign', [.25, 6.0, 1.3], [6.2, 6.6, 8.2]); for (const dz of [-.62, .62]) m.box('neon', [.3, 6.0, .08], [6.2, 6.6, 8.2 + dz]); for (const y of [3.6, 9.6]) m.box('neon', [.3, .08, 1.32], [6.2, y, 8.2]); m.box('neon', [.3, .7, .7], [6.2, 8.8, 8.2]); m.box('neon', [.3, .3, .3], [6.2, 5.0, 8.2]);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) m.box('dark', [.04, .8, .5], [s * 6.02, 7.2, -4.5 + k * 2.2]);
  return m;
}

// ---------------------------------------------------------------- plants

function negiRows() {
  const m = new Model('negi_rows', { soil: mat('#5a4430', .95), soil2: mat('#4a3624', .95), white: mat('#f4f1e6', .85), green: mat('#4f9a45', .85), green2: mat('#3f8a38', .85), straw: mat('#c9b27a', .9) });
  m.box('soil', [2.6, .08, 2.2], [0, .04, 0]);
  const rnd = seeded(71);
  for (const z of [-.75, 0, .75]) {
    m.prism('soil2', [[-.35, 0], [.35, 0], [.15, .28], [-.15, .28]], 2.4, [0, .08, z], TURN);
    for (let i = 0; i < 9; i++) {
      const x = -1.0 + i * .25 + (rnd() - .5) * .04; m.box('white', [.035, .28, .035], [x, .5, z]);
      for (let k = 0; k < 3; k++) stalk(m, (k + i) % 2 ? 'green' : 'green2', [x, .6, z], k * 2.1 + i, .08 + rnd() * .12, .42 + rnd() * .1, .032, .022);
    }
  }
  for (let k = 0; k < 6; k++) { const a = .3 + k * .12; m.box('white', [.04, .04, .35], [.95 + Math.sin(a) * .1, .1 + (k > 2 ? .04 : 0), 1.0 - k * .01], [0, a - .3, 0]); m.box('green', [.04, .04, .3], [.95 + Math.sin(a) * .1, .1 + (k > 2 ? .04 : 0), .73 - k * .01], [0, a - .3, 0]); }
  m.box('straw', [.28, .01, .01], [.95, .13, .95]);
  return m;
}

function herbGarden() {
  const m = new Model('herb_garden', { wood: mat('#8a6a44', .88), wood2: mat('#6a4a2c', .88), soil: mat('#4a3426', .95), basil: mat('#4f9a45', .85), mint: mat('#3f8a5a', .85), lav: mat('#8a6fc0', .75), lav2: mat('#a88ad8', .75), stem: mat('#7a9a5a', .85), rose: mat('#4a7a4a', .85), flower: mat('#8aa8e8', .75), plate: mat('#f4efe3', .9) });
  for (const s of [-1, 1]) { m.box('wood', [2.4, .25, .12], [0, .125, s * 1.14]); m.box('wood', [.12, .25, 2.16], [s * 1.14, .125, 0]); }
  m.box('wood2', [2.16, .2, .08], [0, .12, 0]); m.box('wood2', [.08, .2, 2.16], [0, .12, 0]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('soil', [1.0, .2, 1.0], [sx * .55, .1, sz * .55]);
  const rnd = seeded(72);
  [[-.4, -.35], [-.7, -.6], [-.3, -.75], [-.7, -.25], [-.55, -.5], [-.35, -.55], [-.75, -.8]].forEach(([x, z], i) => m.sphere('basil', .13, [x, .35 + (i % 3) * .04, z], [1, .8, 1], 7));
  for (let i = 0; i < 14; i++) { const x = .3 + rnd() * .55, z = -.85 + rnd() * .6, y = .26 + rnd() * .16; m.box('stem', [.012, y - .15, .012], [x, (y + .15) / 2, z]); m.box('mint', [.15, .012, .1], [x, y, z], [(rnd() - .5) * .6, rnd() * 3, (rnd() - .5) * .6]); }
  for (let i = 0; i < 5; i++) { const x = -.85 + i * .22, z = .4 + (i % 2) * .3; m.box('stem', [.012, .4, .012], [x, .4, z]); for (let t = 0; t < 3; t++) m.cyl(t % 2 ? 'lav' : 'lav2', .02 - t * .004, .028 - t * .004, .1, [x, .65 + t * .09, z], 6); for (let k = 0; k < 2; k++) blade(m, 'stem', [x, .2, z], k * 3 + i, 1.1, .3, .03, 2, .008); }
  for (let i = 0; i < 10; i++) { const x = .25 + (i % 5) * .15, z = .3 + Math.floor(i / 5) * .35 + (rnd() - .5) * .1; blade(m, 'rose', [x, .2, z], rnd() * 6, 1.4 - rnd() * .2, .42 + rnd() * .1, .018, 2, .01); if (i % 3 === 0) m.sphere('flower', .018, [x, .62, z], [1, 1, 1], 5); }
  for (const [x, z] of [[-.95, -.97], [.95, -.97], [-.95, .97], [.95, .97]]) { m.box('wood2', [.025, .3, .025], [x, .4, z]); m.box('plate', [.14, .09, .01], [x, .58, z + .02]); }
  return m;
}

function grapeArbor() {
  const m = new Model('grape_arbor', { post: mat('#6a4a2c', .9), beam: mat('#7a5a38', .9), vine: mat('#5a4a30', .9), leaf: mat('#4f8a36', .85), leaf2: mat('#5f9a45', .85), purple: mat('#5a2f7a', .55), green: mat('#9ab84a', .55), stone: mat('#8a867c', .95) });
  const rnd = seeded(73);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.box('stone', [.25, .1, .25], [sx * 1.5, .05, sz * 1.0]); m.box('post', [.1, 2.1, .1], [sx * 1.5, 1.15, sz * 1.0]); }
  for (const sz of [-1, 1]) m.box('beam', [3.4, .12, .1], [0, 2.15, sz * 1.0]); for (let k = 0; k < 7; k++) m.box('beam', [.08, .1, 2.4], [-1.5 + k * .5, 2.26, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bar(m, 'vine', [sx * 1.5, .1, sz * 1.0], [sx * 1.4, 1.2, sz * .95], .035, .035); bar(m, 'vine', [sx * 1.4, 1.2, sz * .95], [sx * 1.0, 2.2, sz * .6], .03, .03); }
  for (const sz of [-1, 1]) { bar(m, 'vine', [-1.5, 2.3, sz * .5], [-.5, 2.33, sz * -.3], .03, .03); bar(m, 'vine', [-.5, 2.33, sz * -.3], [.5, 2.3, sz * .4], .03, .03); bar(m, 'vine', [.5, 2.3, sz * .4], [1.5, 2.33, sz * -.4], .03, .03); }
  for (let i = 0; i < 74; i++) { const x = (rnd() - .5) * 3.2, z = (rnd() - .5) * 2.2, y = rnd() < .2 ? 2.08 + rnd() * .1 : 2.32 + rnd() * .1; m.box(i % 2 ? 'leaf' : 'leaf2', [.22, .012, .17], [x, y, z], [(rnd() - .5) * .5, rnd() * 3, (rnd() - .5) * .5]); }
  for (let k = 0; k < 10; k++) {
    const x = -1.3 + (k % 5) * .65 + (rnd() - .5) * .1, z = (k < 5 ? -.45 : .45) + (rnd() - .5) * .2, c = k % 4 === 3 ? 'green' : 'purple', y = 2.12;
    m.box('vine', [.012, .12, .012], [x, y + .04, z]);
    [[0, -.03, 0], [.06, -.08, 0], [-.06, -.08, 0], [0, -.13, .06], [0, -.2, 0]].forEach(([dx, dy, dz]) => m.sphere(c, .055, [x + dx, y + dy, z + dz], [1, 1.1, 1], 5));
  }
  return m;
}

// ---------------------------------------------------------------- rocks

function geodeRock() {
  const m = new Model('geode_rock', { rock: mat('#8f8a80', .96), rock2: mat('#7d786e', .96), lip: mat('#6a665e', .96), band1: mat('#e8e0f0', .6), band2: mat('#c9b8e0', .55), cavity: mat('#3a2a5a', .7), crystal: mat('#a070e8', .25, .1), crystal2: mat('#c9a8f5', .25, .1) });
  rock(m, 'rock', { radius: .75, seed: 12, squash: [1.1, .95, .95], rough: .12, detail: 2, floor: -.6 }, [0, .6 * .75 * .95, 0]);
  [['lip', .58, .54, .6], ['band1', .52, .48, .62], ['band2', .46, .42, .64], ['cavity', .4, .36, .66]].forEach(([c, sx, sy, z]) => m.sphere(c, 1, [0, .7, z], [sx, sy, .12], 14));
  const rnd = seeded(74);
  for (let i = 0; i < 36; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()), u = Math.sin(a) * r * .34, v = Math.cos(a) * r * .3, len = .1 + rnd() * .12; m.cyl(i % 3 ? 'crystal' : 'crystal2', .004, .028 + rnd() * .012, len, [u, .7 + v, .72 + len / 2], 6, [HALF + (rnd() - .5) * .5, (rnd() - .5) * .5, 0]); }
  [[.6, .4, .22], [-.55, .5, .18], [.1, .75, .14]].forEach(([x, z, r], i) => boulder(m, 'rock2', r, [x, 0, z], { seed: 90 + i }));
  return m;
}

function menhirStones() {
  const m = new Model('menhir_stones', { rock: mat('#8f8a80', .96), rock2: mat('#7d786e', .96), rock3: mat('#9a948a', .96), moss: mat('#5a7a3a', .9), carve: mat('#4a463e', .95), grass: mat('#6f9a45', .88) });
  rock(m, 'rock', { radius: 1.25, seed: 31, squash: [.4, 1.4, .28], rough: .1, detail: 2, floor: -.6 }, [0, .6 * 1.25 * 1.4, -.3]); rock(m, 'rock2', { radius: 1.0, seed: 32, squash: [.42, 1.38, .32], rough: .1, detail: 2, floor: -.6 }, [1.15, .6 * 1.38, .6]); rock(m, 'rock3', { radius: .8, seed: 33, squash: [.45, 1.35, .35], rough: .1, detail: 2, floor: -.6 }, [-1.1, .6 * .8 * 1.35, .55]);
  m.torus('carve', .15, .012, [0, 1.9, .06], [0, 0, 0], Math.PI * 2, 4, 14); m.torus('carve', .08, .012, [0, 1.9, .06], [0, 0, 0], Math.PI * 2, 4, 12); for (const [x0, y0, x1, y1] of [[-.1, 1.4, .1, 1.2], [.1, 1.2, -.08, 1.0], [-.08, 1.0, .1, .8]]) m.box('carve', [Math.hypot(x1 - x0, y1 - y0), .03, .02], [(x0 + x1) / 2, (y0 + y1) / 2, .06], [0, 0, Math.atan2(y1 - y0, x1 - x0)]);
  for (const [x, y, z, r] of [[.1, .25, -.05, .2], [1.2, .2, .9, .16], [-1.05, .2, .8, .14]]) m.sphere('moss', r, [x, y, z], [1.3, .5, 1], 6);
  for (let k = 0; k < 14; k++) { const a = k * .9, cx = [[0, -.3], [1.15, .6], [-1.1, .55]][k % 3]; blade(m, 'grass', [cx[0] + Math.sin(a) * .35, .02, cx[1] + Math.cos(a) * .3], a, 1.2, .25 + (k % 3) * .06, .03, 2, .008); }
  return m;
}

function tidePoolRocks() {
  const m = new Model('tide_pool_rocks', { rock: mat('#3a3d41', .94), rock2: mat('#4a4f55', .94), rock3: mat('#2f3236', .94), sand: mat('#c9b27a', .96), water: mat('#4f9ab5', .25, .2), star: mat('#e8741f', .7), star2: mat('#e8a02a', .7), shell: mat('#f1ede4', .8), weed: mat('#3a5a2f', .85), weed2: mat('#5a4a2c', .85), anem: mat('#e86aa8', .7), barn: mat('#d8d4c8', .9) });
  rock(m, 'rock2', { radius: 2.1, seed: 41, squash: [1, .1, .85], rough: .08, detail: 2, floor: -.6 }, [0, .6 * 2.1 * .1, 0]);
  m.add('sand', new THREE.CylinderGeometry(1, 1, .05, 20), [0, .3, 0], [0, 0, 0], [1.3, 1, .95]); m.add('water', new THREE.CylinderGeometry(1, 1, .05, 20), [0, .34, 0], [0, 0, 0], [1.3, 1, .95]);
  const rnd = seeded(75);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + .2; boulder(m, ['rock', 'rock2', 'rock3'][i % 3], .4 + rnd() * .25, [Math.sin(a) * 1.85, .2, Math.cos(a) * 1.4], { seed: 100 + i, squash: [1, .85, 1], detail: i % 2 ? 1 : 2 }); }
  const starShape = []; for (let k = 0; k < 10; k++) { const r = k % 2 ? .05 : .13, a = k * Math.PI / 5; starShape.push([Math.sin(a) * r, Math.cos(a) * r]); }
  m.prism('star', starShape, .03, [.4, .33, .15], [HALF, 0, .3]); m.prism('star2', starShape, .03, [-.35, .33, -.25], [HALF, 0, 1.2]);
  for (const [x, z] of [[.1, .5], [-.5, .1], [.6, -.2], [-.2, -.5], [.3, -.1], [-.7, -.35]]) { m.cyl('shell', .035, .045, .05, [x, .36, z], 7); cone(m, 'shell', .035, .005, .05, [x, .385, z], 7); }
  for (let i = 0; i < 10; i++) { const a = rnd() * 6.28, r = .3 + rnd() * .55; blade(m, i % 2 ? 'weed' : 'weed2', [Math.sin(a) * r, .34, Math.cos(a) * r * .75], a, 1.2 + rnd() * .2, .28 + rnd() * .15, .04, 3, .01); }
  for (let i = 0; i < 5; i++) m.sphere('anem', .04, [.55 + (i % 3) * .05, .38, -.45 + Math.floor(i / 3) * .05], [1, 1.2, 1], 5);
  for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, r = 1.95 + rnd() * .5; cone(m, 'barn', .03, .006, .04, [Math.sin(a) * r * .95, .24, Math.cos(a) * r * .75], 6); }
  return m;
}

// ---------------------------------------------------------------- covers

function palletStackWall() {
  const m = new Model('pallet_stack_wall', { wood: mat('#b8935a', .9), wood2: mat('#a07a44', .9), dark: mat('#8a6a3a', .92), brace: mat('#7a5a38', .9), plank: mat('#c9a77a', .9) });
  [[-1.2, .05], [0, -.04], [1.2, .06]].forEach(([cx, yaw], i) => {
    const P = (u, y, z) => { const p = at(yaw, [u, y, z]); return [cx + p[0], p[1], p[2]]; }, rot = [0, yaw, 0];
    for (const z of [-.055, .055]) for (let k = 0; k < 7; k++) m.box((k + i) % 2 ? 'wood' : 'wood2', [1.2, .1, .025], P(0, .06 + k * .18, z), rot);
    for (const u of [-.52, 0, .52]) for (const y of [.1, .6, 1.1]) m.box('dark', [.14, .14, .09], P(u, y, 0), rot);
    for (const u of [-.4, .4]) bar(m, 'brace', P(u, 1.12, -.08), P(u * 1.1, 0, -.55), .06, .04);
  });
  for (let k = 0; k < 3; k++) m.box('plank', [3.5, .05, .28], [0, 1.22 + k * .05, .0 + (k - 1) * .02], [0, (k - 1) * .02, 0]);
  return m;
}

function corrugatedSheetWall() {
  const m = new Model('corrugated_sheet_wall', { metal: mat('#9aa3aa', .45, .6), metal2: mat('#8a9097', .5, .6), rust: mat('#a8552a', .75, .3), post: mat('#6a4a2c', .9), rail: mat('#7a5a38', .9), screw: mat('#3a3d41', .5, .6) });
  const wave = w => { const top = [], bot = []; for (let i = 0; i <= 40; i++) { const x = -w / 2 + w * i / 40, z = .03 * Math.sin(x / .12 * 2 * Math.PI); top.push([x, z + .008]); bot.push([x, z - .008]); } return [...top, ...bot.reverse()]; };
  [[-1.2, 1.75], [0, 1.85], [1.2, 1.6]].forEach(([x, h], i) => { m.prism(i % 2 ? 'metal2' : 'metal', wave(1.28), h, [x, h / 2 + .05, 0], [HALF, 0, 0]); });
  const rnd = seeded(76); for (let k = 0; k < 6; k++) m.box('rust', [.18, .12, .006], [-1.7 + rnd() * 3.4, .5 + rnd() * 1.0, .035]);
  for (const x of [-1.8, -.6, .6, 1.8]) m.box('post', [.1, 1.9, .1], [x, .95, -.12]);
  for (const y of [.5, 1.4]) { m.box('rail', [3.8, .08, .05], [0, y, -.07]); for (let k = 0; k < 8; k++) m.cyl('screw', .018, .018, .03, [-1.75 + k * .5, y, .01], 6, [HALF, 0, 0]); }
  for (const x of [-1.8, 0, 1.8]) bar(m, 'post', [x, 1.25, -.12], [x, 0, -.48], .06, .05);
  return m;
}
// @@END_FUNCTIONS

export const WORLD8_MODELS = [
  { build: violinStand, role: 'prop', label: '譜面台に立てかけたヴァイオリン', description: '三脚の金属の譜面台に楽譜を載せた傾いた板と縁の受けを付け、右に立てかけた赤茶のヴァイオリン、左に弓を添えた楽器の道具。譜面の見える正面は+Z。', aliases: ['ヴァイオリン', 'バイオリン', '譜面台とヴァイオリン', '楽器のヴァイオリン', 'violin', 'violin and music stand'], family: 'violin-stand', category: 'furniture', tags: ['音楽', '楽器', '弦楽器', '練習', '演奏会', '室内'], sampleRequests: ['音楽室の隅に譜面台とヴァイオリンが置かれている', '弦楽四重奏の練習室のヴァイオリン'] },
  { build: marimba, role: 'prop', label: '共鳴管のある木琴', description: '赤茶の木の音板を十七枚並べ、下に長さの違う金属の共鳴管を吊り、黒い枠と脚、車輪、音板の上に置いたマレット二本を持つ木琴（マリンバ）。演奏する側の正面は+Z。', aliases: ['木琴', 'マリンバ', '共鳴管の木琴', '打楽器の木琴', 'marimba', 'xylophone'], family: 'marimba', category: 'furniture', tags: ['音楽', '楽器', '打楽器', '学校', '演奏会', 'オーケストラ'], sampleRequests: ['音楽室に木琴が置かれている', 'オーケストラのステージの打楽器の木琴'] },
  { build: shamisenStand, role: 'prop', label: '台に立てた三味線', description: '木の台に立てた、白い皮を張った四角い胴と細長い棹、三本の糸と三つの糸巻きを持つ三味線。糸の見える正面は+Z。', aliases: ['三味線', 'しゃみせん', '和楽器の三味線', '台に立てた三味線', 'shamisen', 'japanese lute'], family: 'shamisen', category: 'furniture', tags: ['和風', '楽器', '音楽', '伝統', '座敷', '芸妓'], sampleRequests: ['和室の座敷に三味線が置かれている', '江戸の料亭の三味線と琴'] },
  { build: acousticGuitar, role: 'prop', label: 'スタンドに立てたギター', description: '金属の三脚のスタンドに、飴色の胴と丸い響き孔、六本の弦と八つのフレットの棹を持つアコースティックギターを立てた楽器。弦の見える正面は+Z。', aliases: ['アコースティックギター', 'アコギ', 'スタンドのギター', '木のギター', 'acoustic guitar', 'guitar on stand'], family: 'acoustic-guitar', category: 'furniture', tags: ['音楽', '楽器', 'バンド', '弦楽器', 'ライブ', '部屋'], sampleRequests: ['ライブハウスの楽屋にアコースティックギターが立っている', '部屋の隅のスタンドに立てたギター'] },
  { build: stonePizzaOven, role: 'prop', label: '煉瓦のドームの石窯', description: '煉瓦の台に載る煉瓦のドームの窯に、前の小さな前室と煙突、薪を収める台の穴、窯口の熾火と、立てかけた木のピールを持つ石窯。窯口のある正面は+Z。', aliases: ['石窯', 'ピザ窯', '薪の石窯', '煉瓦の窯', 'stone pizza oven', 'wood fired oven'], family: 'stone-pizza-oven', category: 'furniture', tags: ['厨房', 'パン', 'ピザ', 'ヨーロッパ', 'レストラン', '庭'], sampleRequests: ['イタリアンレストランの庭に石窯がある', 'パン屋の裏庭の石窯でピザを焼く'] },
  { build: commercialRange, role: 'prop', label: 'フード付きの業務用コンロ', description: 'ステンレスの台に六つの口と二つのオーブン扉、つまみの列、背の板と上の換気フード、後ろの壁板を持つ業務用のガスレンジ。扉のある正面は+Z。', aliases: ['業務用コンロ', '業務用ガスレンジ', '厨房のレンジ', 'フード付きコンロ', 'commercial range', 'restaurant stove'], family: 'commercial-range', category: 'furniture', tags: ['厨房', 'レストラン', '料理', '食堂', '調理場', 'ステンレス'], sampleRequests: ['レストランの厨房に業務用コンロが並ぶ', '食堂の調理場の六口のガスレンジ'] },
  { build: steelPrepTable, role: 'prop', label: 'ステンレスの厨房の作業台', description: 'ステンレスの天板と下の棚、背の板、まな板と包丁、下の鍋、背の板に掛けた調理器具の棒を持つ厨房の作業台。作業する側の正面は+Z。', aliases: ['厨房の作業台', 'ステンレスの作業台', '厨房の仕込み台', 'ステンレス作業台', 'steel prep table', 'kitchen prep table'], family: 'steel-prep-table', category: 'furniture', tags: ['厨房', 'レストラン', '料理', '調理場', '食堂', 'ステンレス'], sampleRequests: ['レストランの厨房にステンレスの作業台がある', '食堂の調理場で野菜を切る作業台'] },
  { build: wokStove, role: 'prop', label: '中華鍋を載せたコンロ', description: '鋳鉄の台に二つの口を持ち、左に黒い中華鍋と木の柄、右に三段の蒸籠、背の板の水道の管とつまみの列を持つ中華料理のコンロ。調理する側の正面は+Z。', aliases: ['中華コンロ', '中華鍋のコンロ', '中華料理のコンロ', '蒸籠のコンロ', 'wok stove', 'chinese wok range'], family: 'wok-stove', category: 'furniture', tags: ['中華', '厨房', '料理', 'レストラン', '屋台', '調理場'], sampleRequests: ['中華料理店の厨房に中華コンロが並ぶ', '中華鍋を振る屋台のコンロ'] },
  { build: spinningWheel, role: 'prop', label: '足踏みの糸車', description: '木の台に大きな輪の車輪と八本の輻、軸受、紡錘と糸巻き、踏み板、棹に載せた羊毛の束を持つ足踏みの糸車。紡ぐ人の座る正面は+Z。', aliases: ['糸車', '紡ぎ車', '足踏みの糸車', '羊毛の糸車', 'spinning wheel', 'wool spinning wheel'], family: 'spinning-wheel', category: 'furniture', tags: ['工房', '織物', '羊毛', '民家', '昔', '手芸'], sampleRequests: ['山里の民家に糸車が置かれている', '機織り小屋で羊毛を紡ぐ糸車'] },
  { build: printingPress, role: 'prop', label: '鉄の活版印刷機', description: '黒い鉄の枠に、螺子とそれを回す赤い玉の取っ手、動く版盤と活字の版、インク皿を備えた活版印刷機。操作する側の正面は+Z。', aliases: ['活版印刷機', '印刷機', '古い活版印刷', '活版の印刷機', 'printing press', 'letterpress'], family: 'printing-press', category: 'furniture', tags: ['印刷', '工房', '出版', '古い', '新聞', '職人'], sampleRequests: ['古い印刷所に活版印刷機が据えられている', '新聞社の工房の活版印刷機'] },
  { build: glassFurnace, role: 'prop', label: '吹きガラスの炉', description: '煉瓦の炉に光る窯口と小さな補助の口、煙突、吹き竿の台、作業の腕木の付いたベンチ、でき上がったガラス瓶を並べた吹きガラスの工房の炉。炉口のある正面は+Z。', aliases: ['ガラス工房の炉', '吹きガラスの炉', 'ガラスの溶解炉', 'ガラス職人の炉', 'glass furnace', 'glassblowing furnace'], family: 'glass-furnace', category: 'furniture', tags: ['工房', 'ガラス', '職人', '炉', '工芸', '観光'], sampleRequests: ['ガラス工房に吹きガラスの炉が燃えている', '観光地のガラス体験工房の炉'] },
  { build: cobblerBench, role: 'prop', label: '靴職人の作業台', description: '木の台に引き出しと金具、背の棚に並べた革靴、木型と金槌、錐、革の巻き、釘の皿、横の丸椅子を置いた靴職人の作業台。作業する側の正面は+Z。', aliases: ['靴職人の台', '靴屋の作業台', '靴修理の台', '職人の靴台', 'cobbler bench', 'shoemaker bench'], family: 'cobbler-bench', category: 'furniture', tags: ['工房', '靴', '職人', '修理', '古い街', '店'], sampleRequests: ['古い街の靴修理の工房に靴職人の台がある', '靴屋の店の奥の作業台'] },
  { build: dentalChair, role: 'prop', label: '灯りの付いた歯科診察椅子', description: '水色のリクライニングの座面と背もたれ、頭受け、脚置き、背のポールから伸びる腕の灯り、横の器具の盆とうがいの鉢を持つ歯科診察椅子。足側の正面は+Z。', aliases: ['歯科の椅子', '歯科診察椅子', '歯医者の椅子', '診察用の歯科チェア', 'dental chair', 'dentist chair'], family: 'dental-chair', category: 'furniture', tags: ['病院', '医療', '歯科', '診療所', '歯医者', '診察'], sampleRequests: ['歯科医院の診察室に歯科の椅子がある', '街の歯医者の診察椅子と灯り'] },
  { build: examTable, role: 'prop', label: '診察台と丸椅子', description: '白い引き出しの台に水色の座面と、持ち上がる頭側、紙のシーツと枕、頭の紙ロール、足元の段、前の丸い回転椅子を持つ診察台。長さ方向は+Z（足側が前）。', aliases: ['診察台', '診察ベッド', '検査用の診察台', '診察室の台', 'exam table', 'examination couch'], family: 'exam-table', category: 'furniture', tags: ['病院', '医療', '診察', '診療所', '検査', '診察室'], sampleRequests: ['診察室に診察台と丸椅子がある', '診療所の検査用の診察台'] },
  { build: medicineCabinet, role: 'prop', label: 'ガラス戸の薬品棚', description: '白い金属の枠に三段の棚と、琥珀・青・透明の薬瓶、上の二枚のガラス戸、下の二枚の扉、上の緑の十字の印を持つ薬品棚。扉のある正面は+Z。', aliases: ['薬品棚', '薬の棚', 'ガラス戸の薬棚', '医薬品の棚', 'medicine cabinet', 'pharmacy cabinet'], family: 'medicine-cabinet', category: 'furniture', tags: ['病院', '薬', '医療', '薬局', '診療所', '保健室'], sampleRequests: ['薬局に薬品棚が並んでいる', '保健室の壁際のガラス戸の薬品棚'] },
  { build: skeletonModel, role: 'prop', label: 'キャスター付きの骨格標本', description: '五脚のキャスター付きの台と支柱に、頭蓋骨・背骨・六つの肋骨の輪・腕・骨盤・脚の骨を組んで立てた人体の骨格標本。正面は+Z。', aliases: ['骨格標本', '人体骨格', '理科室の骨格', 'ガイコツの標本', 'skeleton model', 'anatomical skeleton'], family: 'skeleton-model', category: 'furniture', tags: ['学校', '理科', '医療', '解剖', '標本', '教室'], sampleRequests: ['理科準備室に骨格標本が立っている', '医学部の教室の人体骨格'] },
  { build: vaultingBox, role: 'prop', label: '五段の跳び箱', description: '木の枠を五段重ね、継ぎ目の線と持ち手の穴、金具の角、頂に革張りの台を載せた跳び箱。持ち手の穴のある正面は+Z。', aliases: ['跳び箱', 'とび箱', '体育の跳び箱', '五段の跳び箱', 'vaulting box', 'gym vault'], family: 'vaulting-box', category: 'furniture', tags: ['学校', '体育', '体育館', '運動', '教室', '子供'], sampleRequests: ['体育館の用具室に跳び箱がしまってある', '小学校の体育の授業の跳び箱'] },
  { build: shoeLockers, role: 'prop', label: 'すのこ戸の下駄箱', description: '木の枠に二段六列の小さな扉と、すのこ状の溝、金属の取っ手、上に並ぶ赤と青の上履きを持つ学校の下駄箱。扉のある正面は+Z。', aliases: ['下駄箱', '靴箱', '学校の下駄箱', '玄関の靴箱', 'shoe locker', 'school shoe box'], family: 'shoe-lockers', category: 'furniture', tags: ['学校', '玄関', '昇降口', '教室', '子供', '日本'], sampleRequests: ['小学校の昇降口に下駄箱が並んでいる', '日本の学校の玄関の靴箱'] },
  { build: barberChair, role: 'prop', label: '赤い革の理容椅子', description: '黒い丸い台と銀色の油圧の脚、赤い革の座面と背もたれ、頭受け、銀色の肘掛けと脚置きを持つ理容椅子。足側の正面は+Z。', aliases: ['理容椅子', '床屋の椅子', 'バーバーチェア', '理髪店の椅子', 'barber chair', 'barbershop chair'], family: 'barber-chair', category: 'furniture', tags: ['理容', '床屋', '店', 'レトロ', '街', '美容'], sampleRequests: ['レトロな床屋に理容椅子が並ぶ', '街角の理髪店の赤い革の椅子'] },
  { build: capsuleToyMachines, limitWidth5: true, role: 'prop', label: '並んだガチャガチャ', description: '赤と青の二台の機械に、透明の球の中の色とりどりのカプセル、硬貨の投入口と回すつまみ、取り出し口を持つカプセル玩具の販売機。幅5m以内の一組。球の見える正面は+Z。', aliases: ['ガチャガチャ', 'カプセルトイ', 'ガチャポン', 'カプセル玩具の機械', 'capsule toy machine', 'gashapon'], family: 'capsule-toy-machines', category: 'furniture', tags: ['店', '玩具', 'ショッピングモール', '駄菓子屋', '子供', '街'], sampleRequests: ['ショッピングモールの隅にガチャガチャが並んでいる', '駄菓子屋の前のカプセルトイ'] },
  { build: flowerStand, limitWidth5: true, role: 'prop', label: '花桶を並べた花屋の台', description: '三段の木の台に、金属の花桶を並べて赤・桃・黄・白・紫の切り花を挿し、小さな値札と台の車輪を持つ花屋の売り台。幅5m以内の一組。花の見える正面は+Z。', aliases: ['花屋の台', '花屋の店先', '切り花の台', '花桶の台', 'flower stand', 'florist stand'], family: 'flower-stand', category: 'furniture', tags: ['店', '花', '商店街', '市場', '花屋', '街'], sampleRequests: ['商店街の花屋の店先に花の台が出ている', '市場の入口の切り花の売り台'] },
  { build: waterWheel, role: 'prop', label: '木の上掛け水車', description: '石の橋台に載る木の羽根と二重の輪、八本の輻と軸、上の木樋から落ちる水と、足元の苔を持つ上掛け式の木の水車。水車の面の正面は+Z。', aliases: ['水車', '木の水車', '上掛け水車', '水車小屋の水車', 'water wheel', 'overshot water wheel'], family: 'water-wheel', category: 'furniture', tags: ['農村', '水', '製粉', '古い村', '川', '田舎'], sampleRequests: ['川沿いの粉挽き小屋に木の水車が回っている', '山里の水路の水車'] },
  { build: plow, role: 'prop', label: '木の柄と鉄の刃の犂', description: '長い木の梁に二本の木の握りと、縦の刃と鉄の鋤先、前の小さな鉄の車輪と支えを持つ畑を耕す犂。長さ方向は+Z（前が車輪の側）。', aliases: ['犂', 'プラウ', '畑を耕す犂', '昔の犂', 'plow', 'walking plow'], family: 'plow', category: 'furniture', tags: ['農村', '畑', '農具', '昔', '耕作', '田舎'], sampleRequests: ['農家の納屋の脇に古い犂が置かれている', '畑で牛に引かせる犂'] },
  { build: milkChurns, role: 'prop', label: '台に載せたミルク缶', description: '木の台の上に、三本の金属のミルク缶と細い蓋、二本の金属の帯と青い札を載せた牧場のミルク缶。缶の見える正面は+Z。', aliases: ['ミルク缶', '牛乳缶', '牧場のミルク缶', '台のミルク缶', 'milk churn', 'milk cans'], family: 'milk-churns', category: 'furniture', tags: ['牧場', '農場', '酪農', '牛乳', '田舎', '納屋'], sampleRequests: ['牧場の入口にミルク缶が並んでいる', '酪農家の納屋の前の牛乳缶'] },
  { build: drillPress, role: 'prop', label: '床置きのボール盤', description: '緑灰色の鋳物の台に細い支柱、載物台と、上の頭に電動機、右の三本の腕の送りの取っ手、チャックと錐を持つ床置きのボール盤。作業する側の正面は+Z。', aliases: ['ボール盤', '穴あけ盤', '床置きの穴あけ機', '工場のボール盤', 'drill press', 'pillar drill'], family: 'drill-press', category: 'furniture', tags: ['工房', '工場', '金属', '機械', '加工', '職人'], sampleRequests: ['町工場の隅にボール盤がある', '機械工房の床置きのボール盤'] },
  { build: weldingCart, role: 'prop', label: 'ボンベを載せた溶接機の台車', description: '二段の台車に、溶接機の本体と二本のガスボンベ（青と赤）、緑と赤のホース、大きな後輪と小さな脚輪、掛けた遮光面を持つ溶接機の台車。溶接機の見える正面は+Z。', aliases: ['溶接機', '溶接機の台車', 'ガス溶接の台車', 'ボンベの台車', 'welding cart', 'oxy-acetylene cart'], family: 'welding-cart', category: 'furniture', tags: ['工房', '工場', '溶接', '金属', '修理', '工事'], sampleRequests: ['修理工場に溶接機の台車が置かれている', '金属工房のボンベを載せた溶接機'] },
  { build: ramenYatai, limitWidth5: true, role: 'prop', label: '赤提灯のラーメン屋台', description: '二つの大きな車輪の屋台に、紺の暖簾と赤い提灯、屋根、カウンターの上の寸胴とどんぶり、前の丸椅子三つ、後ろに伸びる二本の引き手を持つラーメンの屋台。幅5m以内の一組。客側の正面は+Z。', aliases: ['ラーメン屋台', 'ラーメンの屋台', '赤提灯の屋台', '夜鳴きそばの屋台', 'ramen yatai', 'ramen cart'], family: 'ramen-yatai', category: 'furniture', tags: ['屋台', '夜', 'ラーメン', '街', '昭和', '飲食'], sampleRequests: ['夜の路地にラーメン屋台が出ている', '赤提灯のラーメンの屋台で食べる'] },
  { build: kadomatsu, role: 'prop', label: '一対の門松', description: '藁を巻いた台に、斜めに切った三本の竹と松と梅の枝、飾りの紅白の縄を付けた、お正月の門松を一対並べたもの。正面は+Z。', aliases: ['門松', 'お正月の門松', '一対の門松', '正月飾りの門松', 'kadomatsu', 'new year pine decoration'], family: 'kadomatsu', category: 'furniture', tags: ['正月', '和風', '玄関', '伝統', '祝い', '日本'], sampleRequests: ['お正月の家の玄関に門松が飾られている', '新年の神社の入口の門松'] },
  { build: windChimeStand, role: 'prop', label: 'ガラスの風鈴の吊り台', description: '二本の木の柱と梁に、十二の透明なガラスの風鈴を高さを変えて吊り、色とりどりの短冊を下げた夏の風鈴の吊り台。短冊の見える正面は+Z。', aliases: ['風鈴', '風鈴の吊り台', 'ガラスの風鈴', '夏の風鈴', 'wind chime stand', 'furin'], family: 'wind-chime-stand', category: 'furniture', tags: ['夏', '和風', '祭り', '縁日', '涼', '市'], sampleRequests: ['夏祭りの縁日に風鈴の吊り台が並ぶ', '風鈴市の屋台に風鈴がたくさん下がっている'] },
  { build: staffStand, role: 'prop', label: '魔法の杖を立てる杖立て', description: '円い木の台に二つの金の輪と三本の支柱を立て、水晶・輪・羽・金の玉・鉄の輪の飾りの五本の魔法の杖を立てた杖立て。杖の見える正面は+Z。', aliases: ['杖立て', '魔法の杖立て', '魔法の杖', '魔法使いの杖立て', 'staff stand', 'wand stand'], family: 'staff-stand', category: 'furniture', tags: ['ファンタジー', '魔法', '魔法使い', '塔', '中世', '工房'], sampleRequests: ['魔法使いの塔の部屋に杖立てがある', '魔法学校の教室の魔法の杖立て'] },
  { build: armorStand, role: 'prop', label: '台に立つ騎士の甲冑', description: '木の台と支柱に、鋼の兜と赤い羽根、肩当て、胸当て、籠手、腰の草摺り、脛当てを着せ、右手に剣を下ろし左手に赤い十字の盾を持たせた騎士の甲冑。正面は+Z。', aliases: ['甲冑', '騎士の甲冑', '鎧の立像', '西洋の鎧', 'armor stand', 'suit of armor'], family: 'armor-stand', category: 'furniture', tags: ['ファンタジー', '中世', '騎士', '城', '洋館', '武具'], sampleRequests: ['城の廊下に騎士の甲冑が立っている', '中世の武具の間の甲冑'] },
  { build: swordInStone, role: 'prop', label: '石に刺さった剣', description: '苔むした灰色の岩の上に、淡く光る刃と金の鍔と柄を持つ剣が刺さり、まわりに小さな岩とひびと草がある石の剣。剣の見える正面は+Z。', aliases: ['石の剣', '石に刺さった剣', '伝説の剣', '選定の剣', 'sword in the stone', 'excalibur'], family: 'sword-in-stone', category: 'furniture', tags: ['ファンタジー', '伝説', '騎士', '森', '岩', '聖剣'], sampleRequests: ['森の奥の広場に石に刺さった剣がある', '伝説の王を選ぶ石の剣'] },
  { build: pilotSeat, role: 'prop', label: '計器盤のある操縦席', description: '暗い色のバケット式の座席に赤い安全帯と、左右の肘掛けの操縦桿とボタン、前の傾いた計器盤の青・緑・琥珀の画面、上のランプの板を持つ宇宙船の操縦席。前方は+Z。', aliases: ['操縦席', '宇宙船の操縦席', 'コックピットの席', 'パイロットシート', 'pilot seat', 'cockpit seat'], family: 'pilot-seat', category: 'furniture', tags: ['SF', '宇宙船', '操縦', '未来', '基地', 'コックピット'], sampleRequests: ['宇宙船の艦橋に操縦席がある', '未来の戦闘機のコックピットの席'] },
  { build: holoMapTable, role: 'prop', label: '立体地形の光るホログラム地図卓', description: '円形の卓の縁に光る輪と操作盤の列、中央に青く光る立体の山と地形、空中に浮かぶ三つの目印と輪を持つSFのホログラム地図卓。操作盤の列のある正面は+Z。', aliases: ['ホログラム地図卓', '作戦卓', '立体地図の卓', '指揮所の地図卓', 'holo map table', 'hologram tactical table'], family: 'holo-map-table', category: 'furniture', tags: ['SF', '宇宙', '指令室', '基地', '未来', '作戦'], sampleRequests: ['宇宙基地の指令室にホログラム地図卓がある', '艦橋の作戦卓の立体地図'] },
  { build: robotChargingPod, role: 'prop', label: 'ロボットの充電ポッド', description: '丸い台に緑の光の輪、白い背板と側柱、ガラスの前板、青い光の筋、緑のランプと充電の接点、後ろへ垂れるケーブルを持つ、ロボットが立って充電する立てた充電ポッド。前方は+Z。', aliases: ['充電ポッド', 'ロボットの充電器', 'ロボット充電ステーション', '立つ充電カプセル', 'robot charging pod', 'robot charger'], family: 'robot-charging-pod', category: 'furniture', tags: ['SF', 'ロボット', '未来', '基地', '工場', '充電'], sampleRequests: ['未来の工場にロボットの充電ポッドが並ぶ', '宇宙基地の倉庫のロボットの充電器'] },
  { build: drinkingFountain, role: 'prop', label: '石の水飲み場', description: '石の台と細い石の柱に、浅い石の水盤、上へ向く金属の蛇口と押しボタン、水の弧、足元の小さな水皿を持つ公園の水飲み場。蛇口のある正面は+Z。', aliases: ['水飲み場', '公園の水飲み', '石の水飲み場', 'ドリンキングファウンテン', 'drinking fountain', 'park water fountain'], family: 'drinking-fountain', category: 'furniture', tags: ['公園', '校庭', '広場', '水', '街', '公共'], sampleRequests: ['公園の広場に石の水飲み場がある', '校庭の隅の水飲み場'] },
  { build: seesaw, role: 'prop', label: '公園のシーソー', description: '黄色い長い板の両端に赤い握りと座の板、中央の青い支えと軸、両端の地面に埋めたタイヤの緩衝を持つ公園のシーソー。長さ方向は+Z。', aliases: ['シーソー', '公園のシーソー', '遊具のシーソー', '板のシーソー', 'seesaw', 'teeter-totter'], family: 'seesaw', category: 'furniture', tags: ['公園', '遊具', '子供', '遊び場', '校庭', '団地'], sampleRequests: ['公園の遊び場にシーソーがある', '団地の児童公園のシーソーで遊ぶ子供たち'] },
  { build: evCharger, role: 'prop', label: '電気自動車の充電スタンド', description: '白い細い箱の本体に緑の頭、緑に光る画面とカード読み取り部、青いボタン、横の差込口の収納と黒いケーブル、足元の車止めを持つ電気自動車の充電スタンド。画面のある正面は+Z。', aliases: ['充電スタンド', 'EV充電器', '電気自動車の充電器', '駐車場の充電スタンド', 'ev charger', 'electric vehicle charging station'], family: 'ev-charger', category: 'furniture', tags: ['街', '駐車場', '電気自動車', '未来', '充電', '公共'], sampleRequests: ['駐車場の端に電気自動車の充電スタンドがある', '未来の街の道路脇の充電スタンド'] },
  { build: stageSpotlightStand, role: 'prop', label: '舞台照明のスタンド', description: '黒い三脚に伸縮の支柱と横棒、二つの黒い灯体、光るレンズと四枚の遮光板、背の放熱の輪、ケーブルを持つ舞台照明のスタンド。灯体の向く正面は+Z。', aliases: ['舞台照明', 'スポットライトのスタンド', 'ステージライトスタンド', '三脚の照明', 'stage spotlight stand', 'spotlight tripod'], family: 'stage-spotlight-stand', category: 'lighting', tags: ['舞台', 'ライブ', '劇場', '照明', '演劇', 'ステージ'], sampleRequests: ['ライブハウスのステージに舞台照明のスタンドが立つ', '劇場の袖の三脚の照明'] },
  { build: wallCandleSconce, role: 'prop', label: '壁掛けの燭台', description: '木の壁板に真鍮の飾り板と、曲がった腕、蝋燭の受け皿と蝋燭、炎、垂れ飾りを付けた壁掛けの燭台。炎の見える正面は+Z。', aliases: ['燭台', '壁掛けの燭台', '壁の燭台', '蝋燭の壁灯', 'wall sconce', 'candle wall sconce'], family: 'wall-candle-sconce', category: 'lighting', tags: ['灯り', '洋館', '中世', '廊下', '城', '蝋燭'], sampleRequests: ['城の廊下の壁に燭台が掛かっている', '洋館の階段の壁の燭台'] },
  { build: gardenPathLamp, role: 'prop', label: '庭の小径の灯', description: '石の台と細い黒い鉄の柱に、四角い光る角灯と炎、角の鉄の枠、四角錐の屋根と金の玉を載せた庭の小径の灯。', aliases: ['庭園灯', '庭の小径の灯', '小径の街灯', '庭の角灯', 'garden path lamp', 'garden lamp post'], family: 'garden-path-lamp', category: 'lighting', tags: ['庭', '庭園', '公園', '灯り', '夜', '小径'], sampleRequests: ['夜の庭園の小径に庭園灯が並ぶ', '洋風の庭の石畳の角灯'] },
  { build: townHall, role: 'building', label: '時計塔のある公会堂', description: '石造りの二階建ての正面に円柱の玄関と三角の破風、アーチ窓の二列、屋根の中央に四面の時計と銅葺きの尖塔を持つ公会堂。内部は通行不可。玄関の正面は+Z。', aliases: ['公会堂', '町の公会堂', '時計塔の公会堂', '役場の建物', 'town hall', 'civic hall'], family: 'town-hall', category: 'building', tags: ['街', '公共', '時計塔', 'ヨーロッパ', '広場', '役場'], sampleRequests: ['町の広場に時計塔のある公会堂が建つ', 'ヨーロッパの町の中心の公会堂'] },
  { build: horseStable, role: 'building', label: '馬房が並ぶ牧場の厩舎', description: '細長い板壁の建物に六つの馬房、上半分が開く扉と馬の頭、前の庇と柱、屋根の小窓と屋根裏の戸、棟の小塔と風見、前の水桶を持つ牧場の厩舎。内部は通行不可。馬房のある正面は+Z。', aliases: ['厩舎', '牧場の厩舎', '馬小屋', '馬房の建物', 'horse stable', 'stable block'], family: 'horse-stable', category: 'building', tags: ['牧場', '馬', '農場', '田舎', '乗馬', '厩'], sampleRequests: ['牧場の敷地に馬房が並ぶ厩舎がある', '乗馬クラブの厩舎の前の水桶'] },
  { build: smallCinema, role: 'building', label: '庇と縦看板の小さな映画館', description: '赤煉瓦の正面に柱形、階段状の屋根の縁、突き出した赤い庇と電球の列、ガラスの扉、ポスターの枠、右の縦に光る看板（文字なし）と左の切符売り場を持つ映画館。内部は通行不可。入口の正面は+Z。', aliases: ['映画館', '小さな映画館', '街の映画館', 'レトロな映画館', 'cinema', 'movie theater'], family: 'small-cinema', category: 'building', tags: ['街', '娯楽', 'レトロ', '映画', '夜', '都会'], sampleRequests: ['レトロな商店街に小さな映画館がある', '夜の繁華街の縦看板の映画館'] },
  { build: negiRows, role: 'plant', label: '土寄せしたネギ畑の畝', description: '土を盛った三本の畝に、白い根元と緑の細長い葉のネギを九株ずつ並べ、手前に掘り上げたネギの束を置いた畑。', aliases: ['ネギ畑', 'ねぎ畑', '長ネギの畝', '葱の畑', 'negi field', 'leek rows'], family: 'negi-rows', category: 'plant', tags: ['農村', '野菜', '畑', '冬', '収穫', '田舎'], sampleRequests: ['冬の畑にネギ畑が並んでいる', '収穫を待つ長ネギの畝'] },
  { build: herbGarden, role: 'plant', label: '木枠で区切ったハーブ園', description: '木枠を十字に区切った四つの区画に、バジル・ミント・ラベンダー・ローズマリーを植え、角の杭に名札の板（文字なし）を付けたハーブの花壇。', aliases: ['ハーブ園', 'ハーブの花壇', 'ハーブガーデン', '香草の畑', 'herb garden', 'herb bed'], family: 'herb-garden', category: 'plant', tags: ['庭', 'ハーブ', '料理', 'レストラン', '家庭菜園', '香り'], sampleRequests: ['レストランの庭にハーブ園がある', '家庭菜園のハーブの花壇'] },
  { build: grapeArbor, role: 'plant', label: '房の下がるブドウ棚', description: '四本の木の柱に二本の梁と七本の垂木を渡し、蔓と葉が覆う下に、紫と緑のブドウの房を下げた庭のブドウ棚。', aliases: ['ブドウ棚', '葡萄棚', 'ぶどう棚', 'ブドウの棚', 'grape arbor', 'grape pergola'], family: 'grape-arbor', category: 'plant', tags: ['ブドウ', '農園', '庭', 'ワイン', '果物', 'ヨーロッパ'], sampleRequests: ['ブドウ園にブドウ棚が並んでいる', 'ワイナリーの庭の房の下がるブドウ棚'] },
  { build: geodeRock, role: 'rock', label: '割られた晶洞の岩', description: '灰色の岩の正面を割り、縁の暗い輪と白・薄紫の縞、奥の濃い紫の空洞に紫の結晶が並ぶ晶洞（ジオード）の岩。割れ口のある正面は+Z。', aliases: ['晶洞', 'ジオード', '紫水晶の晶洞', '割られた水晶の岩', 'geode', 'amethyst geode'], family: 'geode', category: 'rock', tags: ['鉱石', '洞窟', '水晶', '宝石', '鉱山', 'ファンタジー'], sampleRequests: ['鉱山の洞窟に割られた晶洞が光っている', '博物館の展示の紫水晶の晶洞'] },
  { build: menhirStones, role: 'rock', label: '立石の三つ組み', description: '縦長の石を三本、高さを変えて立て、一番高い石に渦と線の浅い刻み、根元に苔と草を添えた古代の立石。刻みのある正面は+Z。', aliases: ['立石', 'メンヒル', '三つの立石', '古代の立石', 'menhir stones', 'standing stones'], family: 'menhir-stones', category: 'rock', tags: ['古代', '遺跡', '巨石', 'ケルト', '丘', '先史'], sampleRequests: ['草原の丘に立石が三本立っている', '古代の遺跡のメンヒル'] },
  { build: tidePoolRocks, role: 'rock', label: '海水の溜まる潮だまりの岩礁', description: '平らな黒い岩礁と縁の岩に囲まれた砂底の水たまりに、ヒトデ・貝・海藻・イソギンチャクがあり、岩に白いフジツボが付いた潮だまり。', aliases: ['潮だまり', '潮だまりの岩礁', '磯の岩場', '岩礁のタイドプール', 'tide pool', 'tide pool rocks'], family: 'tide-pool-rocks', category: 'rock', tags: ['海', '海岸', '岩礁', '磯', '生き物', '干潮'], sampleRequests: ['干潮の海岸の磯に潮だまりがある', '子供がヒトデを探す岩礁の潮だまり'] },
  { build: palletStackWall, role: 'cover', label: '立てて並べた木のパレットの壁', description: '木のパレットを三枚立てて並べ、後ろの斜めの支えで支え、上に渡した三枚の板を載せた、倉庫や路地の急ごしらえの壁。繰り返して並べられる部品で、角は含まない。パレットの面の正面は+Z。', aliases: ['パレットの壁', '木のパレットの壁', 'パレットのバリケード', '積んだパレット', 'pallet wall', 'stacked pallets'], family: 'pallet-stack-wall', category: 'cover', tags: ['倉庫', '港', '廃墟', '運搬', 'バリケード', '路地'], sampleRequests: ['倉庫の裏にパレットの壁が立てかけてある', '港の路地を木のパレットで塞いだ壁'] },
  { build: corrugatedSheetWall, role: 'cover', label: '波板を張ったトタンの囲い', description: '波形の金属板を三枚、木の柱と二本の横木にねじで留め、後ろの斜めの杭で支え、錆の染みのあるトタンの囲い。繰り返して並べられる部品で、角は含まない。板の面の正面は+Z。', aliases: ['トタンの囲い', 'トタン塀', '波板の塀', 'トタン板の壁', 'corrugated sheet fence', 'tin sheet wall'], family: 'corrugated-sheet-wall', category: 'cover', tags: ['工事', '廃墟', '下町', '資材置き場', '塀', 'バラック'], sampleRequests: ['資材置き場の周りにトタンの囲いが続く', '下町の空き地のトタン塀'] },
  // @@END_SPECS
];
