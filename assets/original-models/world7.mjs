// World pack 7: six towers, twenty plants, twelve buildings, ten covers/barriers, four cliffs, four rocks, four trees and twenty props.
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

// ---------------------------------------------------------------- towers

function stoneGunTower() {
  const m = new Model('stone_gun_tower', { stone: mat('#9a9488', .95), stone2: mat('#85806f', .95), band: mat('#6f6b61', .95), wood: mat('#6a4a2c', .85), iron: mat('#2a2b2e', .5, .5), barrel: mat('#3a3d41', .45, .75), slit: mat('#1e1f21', .9), door: mat('#5a3d24', .8) });
  const wr = y => 3.0 - .45 * (y - .6) / 7.6;
  m.cyl('band', 3.5, 3.55, .6, [0, .3, 0], 24);
  m.cyl('stone', 2.55, 3.0, 7.6, [0, 4.4, 0], 24);
  for (const y of [2.1, 3.9, 5.7, 7.4]) m.cyl('stone2', wr(y) + .06, wr(y) + .06, .14, [0, y, 0], 24);
  m.cyl('stone2', 3.25, 2.7, .7, [0, 8.55, 0], 24); m.cyl('stone', 3.3, 3.3, .2, [0, 9.0, 0], 24);
  shell(m, 'stone', [[3.3, 9.1], [3.3, 9.8]], [[2.95, 9.1], [2.95, 9.8]], [0, 0, 0], 24);
  crenels(m, 'stone2', 3.3, 9.8, 10, .9, .6, .35, [1, 2, 8, 9]);
  for (const a of [.94, -.94]) {
    const d = [Math.sin(a), Math.cos(a)];
    m.box('wood', [.8, .65, 1.3], [d[0] * 2.1, 9.43, d[1] * 2.1], [0, a, 0]);
    m.cyl('barrel', .15, .22, 2.7, [d[0] * 2.9, 10.0, d[1] * 2.9], 14, pose(a, HALF)); m.cyl('barrel', .2, .2, .12, [d[0] * 4.15, 10.0, d[1] * 4.15], 14, pose(a, HALF));
    m.box('iron', [.9, .1, .12], [d[0] * 1.9, 9.8, d[1] * 1.9], [0, a, 0]);
  }
  for (const [y, hs] of [[3.0, [.8, 2.4, 3.9, 5.5]], [4.8, [0, 1.6, 3.14, 4.7]], [6.6, [.8, 2.4, 3.9, 5.5]]]) for (const h of hs) m.box('slit', [.22, .95, .16], [Math.sin(h) * (wr(y) + .02), y, Math.cos(h) * (wr(y) + .02)], [0, h, 0]);
  m.box('door', [1.3, 2.0, .25], [0, 1.6, 2.92]); arch(m, 'band', [0, 2.6, 2.98], .65, .15, .3); m.stairs('stone', { width: 1.8, steps: 3, rise: .2, run: .4 }, [0, 0, 3.4]);
  return m;
}

function sumiYagura() {
  const m = new Model('sumi_yagura', { stoneA: mat('#8e8a80', .95), stoneB: mat('#9c978b', .95), plaster: mat('#f1eee6', .9), black: mat('#2b2d30', .75), roof: mat('#3d4349', .6, .2), lattice: mat('#241b14', .85), gold: mat('#c9a43a', .4, .7), dark: mat('#161a1e', .9) });
  for (let i = 0; i < 4; i++) frustum(m, i % 2 ? 'stoneB' : 'stoneA', [4.1 - i * .1875, 4.1 - i * .1875, 4.1 - (i + 1) * .1875, 4.1 - (i + 1) * .1875, .8], [0, i * .8, 0]);
  m.box('plaster', [6.4, 2.3, 6.4], [0, 4.35, 0]); m.box('black', [6.48, .75, 6.48], [0, 3.575, 0]);
  for (let f = 0; f < 4; f++) for (const u of [-1.4, 1.4]) win(m, 'lattice', 'dark', at(FACES[f], [u, 4.6, 3.2]), [.8, .8], FACES[f], true);
  frustum(m, 'roof', [4.0, 4.0, 2.8, 2.8, .85], [0, 5.5, 0]);
  for (const f of [0, 1]) { m.prism('plaster', [[-1.3, 0], [0, 1.0], [1.3, 0]], .9, at(FACES[f], [0, 5.7, 3.3]), [0, FACES[f], 0]); gable(m, 'roof', 2.9, 1.1, .12, 1.0, at(FACES[f], [0, 5.72, 3.3]), [0, FACES[f], 0]); }
  m.box('plaster', [5.4, 2.1, 5.4], [0, 7.4, 0]); m.box('black', [5.46, .5, 5.46], [0, 6.6, 0]);
  for (let f = 0; f < 4; f++) for (const u of [-1.2, 1.2]) win(m, 'lattice', 'dark', at(FACES[f], [u, 7.5, 2.7]), [.8, .8], FACES[f], true);
  frustum(m, 'roof', [3.8, 3.8, 1.3, .3, 1.6], [0, 8.45, 0]); m.box('roof', [2.8, .18, .55], [0, 10.14, 0]);
  for (const x of [-1.45, 1.45]) cone(m, 'gold', .22, .04, .55, [x, 10.05, 0], 8);
  return m;
}

function fireLookoutTower() {
  const m = new Model('fire_lookout_tower', { steel: mat('#6a7077', .5, .6), wood: mat('#8a6a44', .85), roof: mat('#a8352a', .6), bell: mat('#b08a3c', .4, .7), rope: mat('#c9b27a', .9) });
  const half = y => 1.55 - .9 * y / 11, levels = [.15, 2.8, 5.4, 8.0, 10.6];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) limb(m, 'steel', [sx * 1.55, 0, sz * 1.55], [sx * .65, 11, sz * .65], .07, .05, 8);
  for (const y of levels) { const h = half(y); for (const s of [-1, 1]) { bar(m, 'steel', [-h, y, s * h], [h, y, s * h], .06, .06); bar(m, 'steel', [s * h, y, -h], [s * h, y, h], .06, .06); } }
  for (let i = 0; i < 4; i++) {
    const y0 = levels[i], y1 = levels[i + 1], h0 = half(y0), h1 = half(y1);
    for (const s of [-1, 1]) {
      bar(m, 'steel', [-h0, y0, s * h0], [h1, y1, s * h1], .05, .05); bar(m, 'steel', [h0, y0, s * h0], [-h1, y1, s * h1], .05, .05);
      bar(m, 'steel', [s * h0, y0, -h0], [s * h1, y1, h1], .05, .05); bar(m, 'steel', [s * h0, y0, h0], [s * h1, y1, -h1], .05, .05);
    }
  }
  m.box('wood', [2.0, .14, 2.0], [0, 10.9, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('steel', [.07, 1.5, .07], [sx * .92, 11.72, sz * .92]);
  for (const y of [11.4, 11.9]) for (const s of [-1, 1]) { bar(m, 'steel', [-.92, y, s * .92], [.92, y, s * .92], .05, .05); bar(m, 'steel', [s * .92, y, -.92], [s * .92, y, .92], .05, .05); }
  frustum(m, 'roof', [1.3, 1.3, .12, .12, .75], [0, 12.4, 0]); m.sphere('bell', .1, [0, 13.2, 0], [1, 1, 1], 8);
  m.box('wood', [1.8, .1, .1], [0, 12.3, 0]); m.cyl('rope', .02, .02, .18, [0, 12.2, 0], 6);
  m.lathe('bell', [[0, 0], [.28, 0], [.26, .1], [.18, .35], [.1, .5], [0, .55]], [0, 11.62, 0], 14);
  const zf = y => half(y) - .12;
  for (const s of [-1, 1]) bar(m, 'steel', [s * .28, .3, zf(.3)], [s * .28, 10.9, zf(10.9)], .05, .05);
  for (let k = 1; k <= 26; k++) { const y = .3 + k * .4; m.box('steel', [.6, .035, .035], [0, y, zf(y)]); }
  return m;
}

function beaconTower() {
  const m = new Model('beacon_tower', { stoneA: mat('#8f897c', .95), stoneB: mat('#a09a8c', .95), dark: mat('#1e1f21', .9), door: mat('#5a3d24', .8), iron: mat('#2a2b2e', .5, .5), log: mat('#5a3d24', .9), flame: mat('#ff8a1f', .5, 0, { emissive: "#ff6a00" }), core: mat('#ffd95a', .5, 0, { emissive: "#ffc21f" }), smoke: mat('#9a9a9a', .95) });
  for (let i = 0; i < 4; i++) frustum(m, i % 2 ? 'stoneB' : 'stoneA', [2.3 - i * .125, 2.3 - i * .125, 2.3 - (i + 1) * .125, 2.3 - (i + 1) * .125, 1.5], [0, i * 1.5, 0]);
  m.box('stoneB', [4.4, .22, 4.4], [0, 5.98, 0]); m.box('stoneA', [4.2, .3, 4.2], [0, 6.15, 0]);
  for (const s of [-1, 1]) { m.box('stoneB', [4.2, .6, .3], [0, 6.6, s * 1.95]); m.box('stoneB', [.3, .6, 3.6], [s * 1.95, 6.6, 0]); }
  for (let i = 0; i < 8; i++) m.box(i % 2 ? 'stoneB' : 'stoneA', [.5, (i + 1) * .4, .95], [-2.1 + i * .4, (i + 1) * .2, 2.375]);
  m.box('stoneA', [1.2, 3.2, .95], [1.2, 1.6, 2.375]);
  m.box('door', [.9, 1.7, .2], [1.4, 4.05, 2.05]); arch(m, 'stoneB', [1.4, 4.9, 2.1], .55, .13, .26);
  for (const y of [2.0, 4.5]) for (const h of [Math.PI, -HALF, HALF]) { const r = 2.3 - .0833 * y + .02; m.box('dark', [.2, .8, .14], [Math.sin(h) * r, y, Math.cos(h) * r], [0, h, 0]); }
  m.cyl('iron', .09, .09, 1.05, [0, 6.75, 0], 8);
  m.lathe('iron', [[0, 0], [.2, 0], [.55, .42], [.55, .5], [0, .5]], [0, 7.25, 0], 14); m.torus('iron', .52, .04, [0, 7.75, 0], [HALF, 0, 0], Math.PI * 2, 6, 16);
  for (const [r, y] of [[0, 0], [HALF, .08], [HALF / 2, .16]]) m.box('log', [.9, .12, .12], [0, 7.88 + y, 0], [0, r, 0]);
  cone(m, 'flame', .4, .03, 1.0, [0, 7.95, 0], 10); cone(m, 'flame', .25, .02, .7, [.22, 7.95, .05], 8); cone(m, 'flame', .25, .02, .65, [-.2, 7.95, -.1], 8); cone(m, 'core', .22, .02, .7, [0, 7.95, 0], 8);
  m.sphere('smoke', .3, [.05, 9.1, 0], [1, 1, 1], 8); m.sphere('smoke', .36, [-.1, 9.55, .05], [1, 1, 1], 8); m.sphere('smoke', .3, [.12, 9.95, -.04], [1, 1, 1], 8);
  return m;
}

function woodenTankTower() {
  const m = new Model('wooden_tank_tower', { wood: mat('#7b5a38', .88), plank: mat('#8a6a44', .85), stave: mat('#9a7048', .85), hoop: mat('#3a3d41', .5, .6), roof: mat('#5a4a3c', .85), pipe: mat('#5a6168', .45, .7), stone: mat('#8a867c', .95) });
  const hl = y => 2.45 - .7 * y / 6.5, levels = [.35, 2.5, 4.5, 6.5];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bar(m, 'wood', [sx * 2.45, 0, sz * 2.45], [sx * 1.75, 6.5, sz * 1.75], .34, .34); m.box('stone', [.8, .35, .8], [sx * 2.45, .175, sz * 2.45]); }
  for (const y of levels) { const h = hl(y); for (const s of [-1, 1]) { bar(m, 'plank', [-h, y, s * h], [h, y, s * h], .2, .12); bar(m, 'plank', [s * h, y, -h], [s * h, y, h], .2, .12); } }
  for (let i = 0; i < 3; i++) {
    const y0 = levels[i], y1 = levels[i + 1], h0 = hl(y0), h1 = hl(y1);
    for (const s of [-1, 1]) {
      bar(m, 'plank', [-h0, y0, s * (h0 + .08)], [h1, y1, s * (h1 + .08)], .17, .08); bar(m, 'plank', [h0, y0, s * (h0 + .08)], [-h1, y1, s * (h1 + .08)], .17, .08);
      bar(m, 'plank', [s * (h0 + .08), y0, -h0], [s * (h1 + .08), y1, h1], .17, .08); bar(m, 'plank', [s * (h0 + .08), y0, h0], [s * (h1 + .08), y1, -h1], .17, .08);
    }
  }
  m.box('plank', [4.2, .3, 4.2], [0, 6.65, 0]);
  const prof = [[0, 0], [1.5, 0], [1.66, .8], [1.72, 1.6], [1.66, 2.4], [1.5, 3.2], [0, 3.2]];
  m.lathe('stave', prof, [0, 6.8, 0], 20);
  const rAt = y => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1] || i === prof.length - 1) { const [r0, y0] = prof[i - 1], [r1, y1] = prof[i]; return y1 === y0 ? r0 : r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return 1.5; };
  for (const y of [.35, 1.2, 2.1, 2.85]) m.cyl('hoop', rAt(y) + .05, rAt(y) + .05, .12, [0, 6.8 + y, 0], 20);
  cone(m, 'roof', 2.0, .1, 1.0, [0, 10.0, 0], 16); m.sphere('hoop', .15, [0, 11.1, 0], [1, 1, 1], 8); m.cyl('hoop', .03, .03, .3, [0, 11.3, 0], 6);
  m.cyl('pipe', .1, .1, 5.9, [0, 3.85, 0], 8); bar(m, 'pipe', [0, 1.2, 0], [0, 1.2, 1.7], .16, .16); m.cyl('pipe', .08, .08, .5, [0, .95, 1.7], 8);
  for (const s of [-1, 1]) bar(m, 'wood', [s * .3, .35, hl(.35) + .2], [s * .3, 6.8, hl(6.5) + .2], .06, .06);
  for (let k = 1; k <= 14; k++) { const y = .35 + k * .44; m.box('wood', [.62, .04, .04], [0, y, hl(y) + .2]); }
  return m;
}

function whiteClockTurret() {
  const m = new Model('white_clock_turret', { stone: mat('#9b9588', .95), plaster: mat('#f2efe7', .9), trim: mat('#b8b0a0', .9), glass: mat('#1b2630', .6), roof: mat('#4d5560', .6, .2), face: mat('#fbf8ee', .6), gold: mat('#c9a43a', .4, .7), black: mat('#1f2124', .7), wood: mat('#5a3d24', .85) });
  m.box('stone', [4.6, .9, 4.6], [0, .45, 0]); m.box('plaster', [3.6, 7.5, 3.6], [0, 4.65, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('trim', [.36, 7.5, .36], [sx * 1.74, 4.65, sz * 1.74]);
  for (let f = 0; f < 4; f++) for (const y of f ? [3.4, 6.2] : [5.6]) archWindow(m, 'trim', 'glass', at(FACES[f], [0, y, 1.82]), .9, 1.3, FACES[f]);
  m.box('wood', [1.2, 2.0, .2], [0, 1.9, 1.82]); arch(m, 'trim', [0, 2.9, 1.85], .6, .14, .2);
  m.box('trim', [4.2, .4, 4.2], [0, 8.6, 0]); m.box('plaster', [3.4, 3.0, 3.4], [0, 10.3, 0]); m.box('trim', [3.9, .3, 3.9], [0, 12.0, 0]);
  for (let f = 0; f < 4; f++) {
    const yaw = FACES[f], p = (u, v, k) => at(yaw, [u, 10.3 + v, 1.7 + k]);
    m.cyl('gold', 1.2, 1.2, .08, p(0, 0, .03), 24, pose(yaw, HALF)); m.cyl('face', 1.08, 1.08, .1, p(0, 0, .05), 24, pose(yaw, HALF));
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; m.box('black', [.07, k % 3 ? .12 : .2, .03], p(Math.sin(a) * .9, Math.cos(a) * .9, .1), [0, yaw, -a]); }
    for (const [a, len, w] of [[5.323, .55, .09], [1.047, .85, .06]]) m.box('black', [w, len, .03], p(Math.sin(a) * len / 2, Math.cos(a) * len / 2, .1), [0, yaw, -a]);
  }
  frustum(m, 'roof', [2.0, 2.0, .12, .12, 2.4], [0, 12.15, 0]); m.sphere('gold', .18, [0, 14.65, 0], [1, 1, 1], 8); m.cyl('gold', .03, .04, .55, [0, 14.95, 0], 6);
  return m;
}

// ---------------------------------------------------------------- trees

function dogwood() {
  const m = new Model('dogwood', { bark: mat('#5c4636', .92), leaf: mat('#5f8f42', .85), leaf2: mat('#6fa04a', .85), white: mat('#fbf6f2', .8), pink: mat('#f2b8c6', .8), eye: mat('#e0b02f', .7) });
  limb(m, 'bark', [0, 0, 0], [.08, 1.5, 0], .17, .13, 8); limb(m, 'bark', [.08, 1.5, 0], [-.05, 2.6, .05], .13, .09, 8);
  for (const [a, y, r] of [[0, 2.1, 1.1], [1.7, 2.3, 1.2], [3.3, 2.6, 1.0], [4.8, 2.9, .9], [2.4, 3.6, .8]]) limb(m, 'bark', [0, y - .3, 0], [Math.sin(a) * r, y + .15, Math.cos(a) * r], .07, .035, 6);
  const rnd = seeded(7), tiers = [[2.45, 1.75, 1.5], [3.15, 1.6, 1.4], [3.85, 1.3, 1.25], [4.5, .95, 1.1], [5.0, .55, .8]];
  tiers.forEach(([y, r], i) => {
    const lumps = [[0, 0, .78 * r, y], ...[0, 1, 2].map(k => { const a = i * 1.3 + k * 2.1 + .4; return [Math.sin(a) * .4 * r, Math.cos(a) * .4 * r, .58 * r, y + (k - 1) * .05]; })];
    lumps.forEach(([x, z, lr, ly], k) => m.sphere(k % 2 ? 'leaf2' : 'leaf', lr, [x, ly, z], [1, .26, 1], 8));
    const n = 14 - i * 2;
    for (let k = 0; k < n; k++) {
      const [x, z, lr, ly] = lumps[1 + k % 3], a = rnd() * 6.28, rho = .35 + .6 * rnd(), pos = [x + Math.sin(a) * rho * lr, ly + lr * .26 * Math.sqrt(1 - rho * rho) + .03, z + Math.cos(a) * rho * lr], col = (k + i) % 3 ? 'white' : 'pink', yaw = rnd() * 3;
      m.box(col, [.32, .035, .15], pos, [0, yaw, 0]); m.box(col, [.15, .035, .32], pos, [0, yaw, 0]); m.box('eye', [.07, .05, .07], [pos[0], pos[1] + .02, pos[2]]);
    }
  });
  return m;
}

function baobab() {
  const m = new Model('baobab', { bark: mat('#8a7a68', .95), bark2: mat('#76675a', .95), leaf: mat('#6f8a3a', .85), leaf2: mat('#82994a', .85) });
  m.lathe('bark', [[0, 0], [1.05, 0], [1.0, .8], [1.0, 2.5], [.88, 4.6], [.72, 6.0], [.62, 6.8], [0, 6.8]], [0, 0, 0], 20);
  for (let k = 0; k < 6; k++) { const a = k * 1.05; m.sphere('bark2', .38, [Math.sin(a) * .95, 1.2 + (k % 3) * 1.4, Math.cos(a) * .95], [.4, 1.3, .4], 7); }
  const ends = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + .2, r1 = 1.65 + (k % 2) * .8, y1 = 8.0 + (k % 3) * .45;
    limb(m, 'bark', [Math.sin(a) * .35, 6.6, Math.cos(a) * .35], [Math.sin(a) * r1, y1, Math.cos(a) * r1], .26, .1, 7); ends.push([Math.sin(a) * r1, y1, Math.cos(a) * r1]);
  }
  ends.forEach(([x, y, z], i) => m.sphere(i % 2 ? 'leaf' : 'leaf2', .75, [x * 1.1, y + .35, z * 1.1], [1, .6, 1], 9));
  m.sphere('leaf2', .85, [0, 9.2, 0], [1, .62, 1], 9); m.sphere('leaf', .7, [.5, 8.9, -.4], [1, .6, 1], 9);
  return m;
}

function metasequoia() {
  const m = new Model('metasequoia', { bark: mat('#8a5a3a', .92), leaf: mat('#6b9a3a', .85), leaf2: mat('#7aa845', .85), leaf3: mat('#5d8a34', .85) });
  cone(m, 'bark', .55, .28, 1.6, [0, 0, 0], 10); m.cyl('bark', .12, .28, 11.2, [0, 6.8, 0], 10);
  for (let i = 0; i < 8; i++) {
    const y = 1.9 + i * 1.3, rb = 2.55 * (1 - i / 8.6), h = 2.1 - i * .04;
    cone(m, i % 3 === 0 ? 'leaf3' : i % 2 ? 'leaf' : 'leaf2', rb, rb * .35, h, [0, y, 0], 12);
  }
  cone(m, 'leaf2', .5, .02, 1.2, [0, 12.1, 0], 8);
  return m;
}

function eucalyptus() {
  const m = new Model('eucalyptus', { bark: mat('#d9d4c6', .9), bark2: mat('#a89a82', .92), tan: mat('#b9a27c', .9), leaf: mat('#7a9a8a', .8), leaf2: mat('#8aa89a', .8) });
  limb(m, 'bark', [0, 0, 0], [.12, 2.5, 0], .3, .22, 8); limb(m, 'bark', [.12, 2.5, 0], [-.1, 5.0, .08], .22, .15, 8); limb(m, 'bark', [-.1, 5.0, .08], [0, 7.0, 0], .15, .09, 8);
  for (const [y, a] of [[.9, 0], [1.9, 2.2], [3.0, 4.1], [4.0, 1.0], [5.2, 3.5], [6.0, 5.4]]) m.box(a % 2 ? 'tan' : 'bark2', [.14, .85, .05], [Math.sin(a) * (.27 - y * .02), y, Math.cos(a) * (.27 - y * .02)], [0, a, 0]);
  const br = [[0, 5.6, 1.4, 7.1], [1.5, 5.0, 1.2, 6.5], [3.0, 5.8, 1.3, 7.4], [4.4, 6.2, 1.1, 7.8], [5.6, 4.6, 1.4, 6.2], [.8, 6.6, .7, 8.0], [2.3, 4.2, 1.5, 5.4], [3.8, 4.8, 1.5, 6.0], [5.0, 6.4, .8, 8.2]];
  br.forEach(([a, y0, r, y1], i) => {
    const e = [Math.sin(a) * r, y1, Math.cos(a) * r];
    limb(m, 'bark2', [0, y0, 0], e, .1, .05, 6);
    for (let k = 0; k < 6; k++) blade(m, i % 2 ? 'leaf' : 'leaf2', e, a + (k - 2.5) * .55, -1.0 + (k % 2) * .3, 1.0 + (k % 3) * .2, .14, 4, .02);
  });
  return m;
}

// ---------------------------------------------------------------- plants

// A hexagonal flower spike: stacked small cylinders narrowing to the tip.
function spike(m, materials, [x, y, z], h, r, tiers = 4) {
  const seg = h / tiers;
  for (let i = 0; i < tiers; i++) m.cyl(materials[i % materials.length], r * (1 - (i + 1) * .18), r * (1 - i * .18), seg, [x, y + seg * (i + .5), z], 6);
}

function hyacinthBed() {
  const m = new Model('hyacinth_bed', { brick: mat('#9a4a3a', .9), soil: mat('#4a3426', .95), stem: mat('#5f9a3f', .8), leaf: mat('#4f8a36', .8), p1: mat('#7a4fb0', .7), p2: mat('#e58fb5', .7), p3: mat('#f1ece6', .7), p4: mat('#6a8fd4', .7) });
  for (const s of [-1, 1]) { m.box('brick', [2.2, .22, .2], [0, .11, s * 1.0]); m.box('brick', [.2, .22, 1.8], [s * 1.0, .11, 0]); }
  m.box('soil', [1.8, .18, 1.8], [0, .09, 0]);
  const cols = ['p1', 'p2', 'p3', 'p4'], rnd = seeded(3);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = -.66 + i * .44 + (rnd() - .5) * .08, z = -.66 + j * .44 + (rnd() - .5) * .08, h = .18 + rnd() * .06;
    m.box('stem', [.035, h, .035], [x, .18 + h / 2, z]); spike(m, [cols[(i + j * 2) % 4]], [x, .18 + h, z], .26, .065);
    for (let k = 0; k < 2; k++) blade(m, 'leaf', [x, .18, z], k * 3.1 + i, 1.1, .34, .05, 2, .015);
  }
  return m;
}

function pampasGrass() {
  const m = new Model('pampas_grass', { blade: mat('#9aa85a', .85), blade2: mat('#b5b46a', .85), stalk: mat('#c9b27a', .85), plume: mat('#e8e2d2', .9), plume2: mat('#d6cdb4', .9), soil: mat('#5a4a36', .95) });
  m.cyl('soil', .4, .5, .14, [0, .07, 0], 10);
  const rnd = seeded(11);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4 + rnd(), len = 1.1 + rnd() * .5, mid = blade(m, i % 2 ? 'blade' : 'blade2', [Math.sin(a) * .08, .1, Math.cos(a) * .08], a, 1.2 - rnd() * .2, len * .55, .045, 3, .015);
    blade(m, i % 2 ? 'blade' : 'blade2', mid, a, .55 - rnd() * .25, len * .5, .04, 3, .015);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * .8 + .3, lean = .12 + (i % 3) * .1, h = .8 + rnd() * .4, top = [Math.sin(a) * lean * h, .1 + h, Math.cos(a) * lean * h];
    limb(m, 'stalk', [Math.sin(a) * .06, .1, Math.cos(a) * .06], top, .018, .01, 5);
    m.sphere(i % 2 ? 'plume' : 'plume2', .12, [top[0], top[1] + .2, top[2]], [1, 2.2, 1], 7);
  }
  return m;
}

function hydrangeaShrub() {
  const m = new Model('hydrangea_shrub', { bark: mat('#6a5238', .9), leaf: mat('#4f8a3a', .8), leaf2: mat('#5f9a45', .8), blue: mat('#6a8fd9', .75), violet: mat('#9a7fd0', .75), pink: mat('#e08fb0', .75), soil: mat('#4a3426', .95) });
  m.cyl('soil', .34, .4, .1, [0, .05, 0], 10);
  const rnd = seeded(5);
  [[0, .22, 1.2], [1.3, .3, 1.0], [2.6, .28, 1.1], [3.9, .3, .95], [5.1, .25, 1.05]].forEach(([a, lean, h]) => limb(m, 'bark', [0, .08, 0], [Math.sin(a) * lean * h, .08 + h, Math.cos(a) * lean * h], .045, .03, 6));
  for (let i = 0; i < 44; i++) {
    const a = rnd() * 6.28, rr = .1 + rnd() * .3, y = .45 + rnd() * .95 * (1 - rr * .5);
    m.box(i % 2 ? 'leaf' : 'leaf2', [.26, .014, .18], [Math.sin(a) * rr, y, Math.cos(a) * rr], [(rnd() - .5) * .8, a, (rnd() - .5) * .8]);
  }
  [[0, 1.55, 0, 'blue'], [.28, 1.35, .1, 'violet'], [-.28, 1.3, -.05, 'blue'], [.1, 1.22, .3, 'pink'], [-.12, 1.2, -.32, 'violet'], [.32, 1.12, -.22, 'pink'], [-.32, 1.05, .22, 'blue'], [0, 1.05, -.05, 'violet']].forEach(([x, y, z, c]) => m.sphere(c, .22, [x, y, z], [1, .85, 1], 8));
  return m;
}

function riceStubble() {
  const m = new Model('rice_stubble', { dirt: mat('#6a5a3e', .95), water: mat('#7a8f94', .3, .2), stubble: mat('#b9a45a', .9), cut: mat('#d6c27a', .9), ridge: mat('#5f6f3a', .95), straw: mat('#cdb766', .9) });
  m.box('dirt', [2.6, .12, 2.6], [0, .06, 0]); m.box('ridge', [2.6, .26, .3], [0, .13, -1.15]);
  for (const [x, z, w, d] of [[-.6, .5, .9, .6], [.7, -.3, .8, .7], [-.2, -.7, .7, .45]]) m.box('water', [w, .02, d], [x, .13, z]);
  const rnd = seeded(4);
  for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) {
    const x = -1.1 + c * .27 + (rnd() - .5) * .08, z = -.85 + r * .32 + (rnd() - .5) * .08, h = .16 + rnd() * .1, tip = stalk(m, 'stubble', [x, .12, z], rnd() * 6.28, (rnd() - .5) * .3, h, .028);
    m.box('cut', [.04, .012, .04], tip);
  }
  for (const [x, z, r] of [[.9, .9, .3], [-.95, -.4, -.5], [.2, 1.05, .1]]) m.box('straw', [.55, .06, .13], [x, .15, z], [0, r, 0]);
  return m;
}

function cabbagePatch() {
  const m = new Model('cabbage_patch', { soil: mat('#4f3a28', .95), head: mat('#8fb85a', .8), head2: mat('#a4c96a', .8), outer: mat('#5f8f3f', .8) });
  m.box('soil', [2.4, .06, 2.4], [0, .03, 0]);
  for (const z of [-.75, 0, .75]) m.box('soil', [2.4, .16, .55], [0, .1, z]);
  const rnd = seeded(2);
  for (const z of [-.75, 0, .75]) for (let i = 0; i < 4; i++) {
    const x = -.85 + i * .57 + (rnd() - .5) * .08;
    m.sphere('outer', .27, [x, .27, z], [1, .5, 1], 8); m.sphere(i % 2 ? 'head' : 'head2', .2, [x, .33, z], [1, 1, 1], 8);
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; m.box('outer', [.3, .02, .18], [x + Math.sin(a) * .22, .3, z + Math.cos(a) * .22], [.3, a, 0]); }
  }
  return m;
}

function dandelionPatch() {
  const m = new Model('dandelion_patch', { grass: mat('#6a9a45', .9), leaf: mat('#4f8a36', .85), stem: mat('#7aa855', .85), yellow: mat('#f2c81f', .6), seed: mat('#f4f1e6', .8), core: mat('#c9c4b0', .8) });
  m.cyl('grass', .74, .78, .06, [0, .03, 0], 14);
  const rnd = seeded(8), rosettes = [[-.35, -.25], [.35, .1], [-.1, .45], [.25, -.4]];
  rosettes.forEach(([x, z], r) => { for (let k = 0; k < 6; k++) blade(m, 'leaf', [x, .06, z], k * 1.05 + r, .18, .34, .06, 4, .015); });
  for (let i = 0; i < 14; i++) {
    const [x, z] = rosettes[i % 4], a = rnd() * 6.28, d = .1 + rnd() * .22, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, h = .25 + rnd() * .3;
    m.box('stem', [.014, h, .014], [px, .06 + h / 2, pz]);
    if (i % 3 === 2) { m.sphere('seed', .1, [px, .06 + h + .05, pz], [1, 1, 1], 7); m.sphere('core', .03, [px, .06 + h + .05, pz], [1, 1, 1], 5); }
    else m.sphere('yellow', .075, [px, .06 + h + .02, pz], [1, .55, 1], 6);
  }
  return m;
}

function irisMarsh() {
  const m = new Model('iris_marsh', { mud: mat('#4a3a2a', .95), water: mat('#4f6f78', .25, .2), leaf: mat('#4f8a3a', .8), leaf2: mat('#5f9a45', .8), stem: mat('#5f9a3f', .8), purple: mat('#6a3fb0', .65), violet: mat('#8a5fd0', .65), yellow: mat('#f0d23a', .65) });
  m.cyl('mud', 1.0, 1.0, .12, [0, .06, 0], 18); m.cyl('water', .88, .88, .04, [0, .13, 0], 18);
  const rnd = seeded(6);
  for (let i = 0; i < 28; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * .78; blade(m, i % 2 ? 'leaf' : 'leaf2', [Math.sin(a) * r, .12, Math.cos(a) * r], a + 2, 1.35 - rnd() * .25, .65 + rnd() * .3, .06, 2, .015); }
  for (let i = 0; i < 11; i++) {
    const a = rnd() * 6.28, r = Math.sqrt(rnd()) * .7, h = .55 + rnd() * .3, x = Math.sin(a) * r, z = Math.cos(a) * r, c = i % 2 ? 'purple' : 'violet';
    m.box('stem', [.02, h, .02], [x, .12 + h / 2, z]); const y = .12 + h + .04, yaw = rnd() * 3;
    m.box(c, [.22, .02, .1], [x, y + .03, z], [0, yaw, .35]); m.box(c, [.22, .02, .1], [x, y + .03, z], [0, yaw + 1.6, -.35]); m.box(c, [.1, .1, .02], [x, y + .08, z], [0, yaw, 0]); m.box('yellow', [.05, .02, .12], [x, y + .01, z], [0, yaw, 0]);
  }
  return m;
}

function roseShrub() {
  const m = new Model('rose_shrub', { cane: mat('#5a6a3a', .85), leaf: mat('#3f7a3a', .8), leaf2: mat('#4f8a40', .8), red: mat('#c0262d', .6), dark: mat('#8a1a20', .6), stake: mat('#7a5a38', .88), soil: mat('#4a3426', .95), tie: mat('#c9b27a', .9) });
  m.cyl('soil', .3, .36, .1, [0, .05, 0], 10); m.cyl('stake', .02, .025, 1.5, [0, .75, 0], 6);
  for (const y of [.6, 1.0, 1.35]) m.box('tie', [.06, .03, .06], [0, y, 0]);
  const rnd = seeded(9);
  [[0, .25, 1.15], [1.4, .35, 1.0], [2.8, .3, 1.1], [4.2, .35, .95], [5.4, .3, 1.05]].forEach(([a, lean, h]) => limb(m, 'cane', [0, .08, 0], [Math.sin(a) * lean * h, .08 + h, Math.cos(a) * lean * h], .03, .018, 5));
  for (let i = 0; i < 42; i++) { const a = rnd() * 6.28, rr = .1 + rnd() * .28, y = .35 + rnd() * .9; m.box(i % 2 ? 'leaf' : 'leaf2', [.2, .012, .12], [Math.sin(a) * rr, y, Math.cos(a) * rr], [(rnd() - .5) * .9, a, (rnd() - .5) * .9]); }
  [[0, 1.4, .02], [.22, 1.15, .12], [-.2, 1.1, -.1], [.1, .95, -.28], [-.28, .85, .2], [.3, .72, -.1], [0, .65, .3], [-.12, 1.25, .26], [.24, 1.3, -.18], [-.3, 1.2, -.15], [.12, .5, -.3], [-.18, .55, -.1]].forEach(([x, y, z]) => { m.sphere('red', .09, [x, y, z], [1, .85, 1], 7); m.sphere('dark', .05, [x, y + .05, z], [1, .7, 1], 5); });
  for (const [x, y, z] of [[.3, 1.0, .2], [-.1, .9, .3], [.05, 1.45, -.2]]) cone(m, 'red', .04, .005, .13, [x, y, z], 6);
  return m;
}

function topiaryTrio() {
  const m = new Model('topiary_trio', { pot: mat('#b5603a', .85), rim: mat('#a05030', .85), soil: mat('#4a3426', .95), leaf: mat('#2f6a35', .85), leaf2: mat('#3a7a3d', .85), stem: mat('#5a4430', .9) });
  const pot = (x, z, r) => { m.cyl('pot', r, r * .75, r * 1.2, [x, r * .6, z], 12); m.cyl('rim', r * 1.08, r * 1.08, r * .22, [x, r * 1.1, z], 12); m.cyl('soil', r * .9, r * .9, .02, [x, r * 1.21, z], 12); return r * 1.2; };
  let top = pot(0, -.1, .24); m.cyl('stem', .035, .04, .5, [0, top + .22, -.1], 6);
  [[.3, .75], [.27, .97], [.24, 1.17], [.2, 1.35], [.15, 1.5], [.1, 1.62]].forEach(([r, y], i) => m.sphere(i % 2 ? 'leaf2' : 'leaf', r, [Math.sin(i * 1.5) * .05, y, -.1 + Math.cos(i * 1.5) * .05], [1, 1.3, 1], 10));
  cone(m, 'leaf2', .07, .005, .22, [0, 1.74, -.1], 8);
  top = pot(-.3, .22, .2); m.cyl('stem', .03, .035, .45, [-.3, top + .2, .22], 6); m.sphere('leaf', .28, [-.3, .85, .22], [1, 1, 1], 12);
  top = pot(.3, .22, .2); [[.3, .45, .4], [.24, .8, .4], [.17, 1.15, .4]].forEach(([r, y, h], i) => cone(m, i % 2 ? 'leaf2' : 'leaf', r, r * .35, h, [.3, y - .12, .22], 12));
  return m;
}

function teaRows() {
  const m = new Model('tea_rows', { soil: mat('#6a4f36', .95), leaf: mat('#2f6a35', .85), tip: mat('#8fc05a', .85), straw: mat('#b9a45a', .9) });
  m.box('soil', [3.0, .1, 2.4], [0, .05, 0]);
  const hump = []; for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI; hump.push([Math.cos(t) * .4, Math.sin(t) * .75]); }
  const rnd = seeded(12);
  for (const x of [-.95, 0, .95]) {
    m.prism('leaf', hump, 2.2, [x, .1, 0]);
    for (let i = 0; i < 26; i++) { const px = x + (rnd() - .5) * .5, hy = .75 * Math.sqrt(Math.max(0, 1 - ((px - x) / .4) ** 2)); m.box('tip', [.09, .04, .09], [px, .1 + hy * .97 + .01, (rnd() - .5) * 2.0], [0, rnd() * 3, 0]); }
  }
  for (const x of [-.48, .48]) m.box('straw', [.3, .02, 2.2], [x, .11, 0]);
  return m;
}

function pumpkinPatch() {
  const m = new Model('pumpkin_patch', { soil: mat('#5a4430', .95), p1: mat('#e8801f', .7), p2: mat('#d9741a', .7), p3: mat('#f0902a', .7), green: mat('#7a9a3a', .75), stem: mat('#5a6a2a', .85), leaf: mat('#4f8a36', .8), vine: mat('#5f7a2f', .85) });
  m.box('soil', [2.4, .08, 2.4], [0, .04, 0]);
  const pumpkins = [[-.6, .5, .32, 'p1'], [.55, .35, .27, 'p2'], [.1, -.5, .34, 'p3'], [-.75, -.6, .24, 'p2'], [.8, -.7, .22, 'p1'], [-.1, .75, .2, 'green'], [.95, .8, .18, 'p3']];
  pumpkins.forEach(([x, z, r, c]) => {
    m.sphere(c, r, [x, .08 + r * .78, z], [1, .78, 1], 10); m.cyl('stem', .035, .045, .12, [x, .08 + r * 1.56 + .04, z], 6);
  });
  const pts = [[-.6, .5], [-.1, .75], [.55, .35], [.1, -.5], [-.75, -.6]];
  for (let i = 0; i < pts.length - 1; i++) bar(m, 'vine', [pts[i][0], .1, pts[i][1]], [pts[i + 1][0], .1, pts[i + 1][1]], .04, .03);
  for (const [x, z, a] of [[-.3, .6, .5], [.2, .55, 1.6], [.2, -.2, 2.4], [-.4, -.1, .9], [.7, -.2, 2.9], [-.8, -.2, .2], [.4, 1.0, 1.2], [-.4, 1.0, 2.0]]) m.box('leaf', [.4, .015, .34], [x, .2, z], [.2, a, .15]);
  return m;
}

function tomatoTrellis() {
  const m = new Model('tomato_trellis', { stake: mat('#b9a85a', .85), leaf: mat('#3f7a3a', .8), leaf2: mat('#4f8a40', .8), red: mat('#d12f24', .55), green: mat('#9ab84a', .6), soil: mat('#4a3426', .95), hoop: mat('#8a9097', .5, .6) });
  m.cyl('soil', .3, .36, .1, [0, .05, 0], 10); m.cyl('stake', .022, .025, 1.8, [0, .9, 0], 6);
  for (const y of [.5, 1.0, 1.45]) m.torus('hoop', .42, .012, [0, y, 0], [HALF, 0, 0], Math.PI * 2, 4, 16);
  const rnd = seeded(14);
  for (let i = 0; i < 54; i++) { const a = rnd() * 6.28, rr = .08 + rnd() * .33, y = .3 + rnd() * 1.4; m.box(i % 2 ? 'leaf' : 'leaf2', [.22, .012, .12], [Math.sin(a) * rr, y, Math.cos(a) * rr], [(rnd() - .5) * 1.0, a, (rnd() - .5) * 1.0]); }
  for (let k = 0; k < 14; k++) { const a = k * 2.4, rr = .16 + (k % 3) * .08, y = .35 + (k / 14) * 1.1; m.sphere(k % 4 === 3 ? 'green' : 'red', .06, [Math.sin(a) * rr, y, Math.cos(a) * rr], [1, .9, 1], 6); }
  return m;
}

function strawberryBed() {
  const m = new Model('strawberry_bed', { soil: mat('#4a3426', .95), mulch: mat('#26282b', .6), leaf: mat('#3f7a3a', .8), leaf2: mat('#4f8a40', .8), red: mat('#d12f24', .55), white: mat('#f4f1e6', .7), straw: mat('#cdb766', .9) });
  m.box('soil', [2.4, .05, 1.4], [0, .025, 0]);
  m.prism('mulch', [[-.55, 0], [-.4, .14], [.4, .14], [.55, 0]], 2.2, [0, .05, 0], [0, HALF, 0]);
  const rnd = seeded(15);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) {
    const x = -.95 + c * .38 + (rnd() - .5) * .06, z = (r ? 1 : -1) * .26 + (rnd() - .5) * .04, y = .19;
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + c; m.box(k % 2 ? 'leaf' : 'leaf2', [.2, .015, .14], [x + Math.sin(a) * .1, y + .06 + k * .01, z + Math.cos(a) * .1], [.25, a, 0]); }
    cone(m, 'red', .05, .01, .09, [x + .14, y, z + (r ? .08 : -.08)], 6); if (c % 2) cone(m, 'red', .045, .01, .08, [x - .13, y, z + (r ? .1 : -.1)], 6);
    m.box('white', [.05, .02, .05], [x - .05, y + .13, z], [0, c * .7, 0]);
  }
  for (let i = 0; i < 7; i++) m.box('straw', [.3, .015, .03], [-.9 + i * .3, .06, i % 2 ? .62 : -.62], [0, rnd() * 3, 0]);
  return m;
}

function poppyField() {
  const m = new Model('poppy_field', { grass: mat('#5f8f3f', .9), stem: mat('#5f8a3a', .85), red: mat('#d3262a', .6), red2: mat('#e8452a', .6), black: mat('#1d1d20', .8), tuft: mat('#4f8a36', .85) });
  m.cyl('grass', 1.2, 1.25, .06, [0, .03, 0], 18);
  const rnd = seeded(16);
  for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 1.05; blade(m, 'tuft', [Math.sin(a) * r, .06, Math.cos(a) * r], rnd() * 6.28, 1.0, .3, .045, 2, .012); }
  for (let i = 0; i < 34; i++) {
    const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 1.05, h = .4 + rnd() * .35, tip = stalk(m, 'stem', [Math.sin(a) * r, .06, Math.cos(a) * r], rnd() * 6.28, (rnd() - .5) * .3, h, .018);
    cone(m, i % 7 === 0 ? 'red2' : 'red', .035, .11, .09, [tip[0], tip[1] - .02, tip[2]], 7); m.box('black', [.05, .02, .05], [tip[0], tip[1] + .06, tip[2]]);
  }
  return m;
}

function sasaThicket() {
  const m = new Model('sasa_thicket', { culm: mat('#8a9a4a', .85), leaf: mat('#4f8a3a', .8), leaf2: mat('#5f9a45', .8), soil: mat('#4a3426', .95) });
  m.cyl('soil', .3, .4, .1, [0, .05, 0], 10);
  const rnd = seeded(17);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, lean = .06 + rnd() * .1, h = 1.5 + rnd() * .5, base = [Math.sin(a) * .06, .08, Math.cos(a) * .06], tip = stalk(m, 'culm', base, a, lean, h, .022);
    for (const t of [.45, .7, .95]) { const node = base.map((v, k) => v + (tip[k] - v) * t); for (let k = 0; k < 2; k++) blade(m, (i + k) % 2 ? 'leaf' : 'leaf2', node, a + k * 3.1 + t * 2, .35, .3, .05, 2, .012); }
  }
  return m;
}

function agavePlant() {
  const m = new Model('agave_plant', { leaf: mat('#6f9a8a', .8), leaf2: mat('#5a8474', .8), spine: mat('#5a3d2a', .85), stalk: mat('#8a9a5a', .85), flower: mat('#e6c43a', .65), soil: mat('#7a6a50', .95) });
  m.cyl('soil', .5, .6, .1, [0, .05, 0], 12); m.sphere('leaf2', .24, [0, .3, 0], [1, 1, 1], 8);
  [[1.25, 6, .8, 0], [.85, 8, .85, .3], [.5, 8, .85, .7]].forEach(([e, n, len, off], ri) => { for (let k = 0; k < n; k++) { const a = k / n * 6.28 + off, tip = blade(m, (k + ri) % 2 ? 'leaf' : 'leaf2', [0, .28, 0], a, e, len, .14, 6, .06); cone(m, 'spine', .03, .004, .1, tip, 5); } });
  limb(m, 'stalk', [0, .3, 0], [0, 2.5, 0], .05, .03, 6);
  for (const [a, y0, r, y1] of [[0, 1.9, .3, 2.25], [1.6, 2.0, .3, 2.35], [3.2, 2.1, .28, 2.45], [4.7, 1.95, .28, 2.3]]) { const e = [Math.sin(a) * r, y1, Math.cos(a) * r]; limb(m, 'stalk', [0, y0, 0], e, .025, .018, 5); for (const k of [0, 1, 2]) m.sphere('flower', .07, [e[0] + Math.sin(a + k * 2) * .06, e[1] + .05 + k * .05, e[2] + Math.cos(a + k * 2) * .06], [1, 1.2, 1], 6); }
  m.sphere('flower', .08, [0, 2.6, 0], [1, 1.3, 1], 6);
  return m;
}

function pricklyPear() {
  const m = new Model('prickly_pear', { pad: mat('#5f9a6a', .8), pad2: mat('#4f8a5a', .8), spine: mat('#efe6c0', .8), fruit: mat('#b8264a', .65), soil: mat('#8a7a5a', .95) });
  m.cyl('soil', .3, .4, .1, [0, .05, 0], 10);
  const pads = [[0, .45, 0, 0, 0, 1], [-.18, 1.0, .02, .2, .45, 1], [.18, 1.02, -.02, -.3, -.4, 1], [-.34, 1.44, 0, .4, .3, .9], [.32, 1.45, 0, -.2, -.3, .9], [0, 1.28, .1, 1.0, 0, .75]], rnd = seeded(18);
  pads.forEach(([x, y, z, ry, rz, s], i) => {
    m.sphere(i % 2 ? 'pad' : 'pad2', 1, [x, y, z], [.26 * s, .34 * s, .06], 8, [0, ry, rz]);
    for (let k = 0; k < 5; k++) { const u = (rnd() - .5) * .3 * s, v = (rnd() - .5) * .45 * s; m.box('spine', [.02, .06, .02], [x + u * Math.cos(rz) - v * Math.sin(rz), y + u * Math.sin(rz) + v * Math.cos(rz), z + .07]); }
  });
  for (const [x, y, z] of [[-.16, 1.31, .0], [.28, 1.33, .0], [-.42, 1.75, .0], [.38, 1.76, 0], [-.05, 1.58, .08]]) m.sphere('fruit', .055, [x, y, z], [1, 1.2, 1], 6);
  return m;
}

function waterLilyPond() {
  const m = new Model('water_lily_pond', { mud: mat('#4a3a2a', .95), water: mat('#3b6b78', .2, .3), stone: mat('#8a867c', .95), pad: mat('#4f8f3f', .8), pad2: mat('#5fa04a', .8), white: mat('#f6f0f2', .65), pink: mat('#f0a8c0', .65), core: mat('#f0c93a', .65) });
  m.cyl('mud', 1.5, 1.5, .2, [0, .1, 0], 22); m.cyl('water', 1.28, 1.28, .04, [0, .2, 0], 22);
  const rnd = seeded(19);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + rnd() * .2; m.sphere('stone', .22, [Math.sin(a) * 1.4, .13, Math.cos(a) * 1.4], [1, .6, .8 + rnd() * .3], 6, [0, a, 0]); }
  for (const [x, z, r] of [[-.5, .4, .3], [.5, -.2, .32], [-.2, -.6, .28], [.6, .6, .26], [-.7, -.3, .27], [.1, .1, .3], [-.1, .85, .24], [.9, -.6, .22]]) m.cyl(r > .28 ? 'pad' : 'pad2', r, r, .02, [x, .23, z], 14);
  [[-.2, .3, 'white'], [.45, -.3, 'pink'], [-.5, -.5, 'white'], [.7, .55, 'pink'], [.0, -.75, 'white']].forEach(([x, z, c], i) => {
    for (let k = 0; k < 7; k++) blade(m, c, [x, .24, z], k / 7 * 6.28 + i, .45, .17, .05, 2, .012);
    for (let k = 0; k < 5; k++) blade(m, c, [x, .25, z], k / 5 * 6.28 + .3, 1.0, .13, .04, 2, .012);
    m.cyl('core', .03, .03, .05, [x, .27, z], 6);
  });
  return m;
}

function fairyRing() {
  const m = new Model('fairy_ring', { grass: mat('#5f8f3f', .9), stem: mat('#efe9d8', .85), cap: mat('#c8322b', .65), cap2: mat('#e8801f', .65), dot: mat('#f4f1e6', .8) });
  m.cyl('grass', 1.2, 1.22, .06, [0, .03, 0], 18);
  const rnd = seeded(20);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * 6.28 + rnd() * .15, r = .85 + rnd() * .2, x = Math.sin(a) * r, z = Math.cos(a) * r, h = .15 + rnd() * .3, cr = .1 + rnd() * .07;
    m.cyl('stem', .035, .045, h, [x, .06 + h / 2, z], 7); m.sphere(i % 5 === 4 ? 'cap2' : 'cap', cr, [x, .06 + h + cr * .2, z], [1, .6, 1], 8);
    for (let k = 0; k < 3; k++) { const b = k * 2.1 + i, rho = .45 + .25 * (k % 2); m.box('dot', [.035, .012, .035], [x + Math.sin(b) * rho * cr, .06 + h + cr * .2 + cr * .6 * Math.sqrt(1 - rho * rho) + .004, z + Math.cos(b) * rho * cr]); }
  }
  return m;
}

function hasagakeRack() {
  const m = new Model('hasagake_rack', { bamboo: mat('#b9a85a', .85), rope: mat('#6a5a3a', .9), rice: mat('#d8b44a', .8), rice2: mat('#c9a53c', .8), soil: mat('#5a4a36', .95) });
  const rnd = seeded(21);
  for (const x of [-1.5, -.5, .5, 1.5]) for (const s of [-1, 1]) { limb(m, 'bamboo', [x, 0, s * .4], [x, 2.15, 0], .045, .035, 8); m.box('soil', [.2, .06, .2], [x, .03, s * .4]); }
  for (const y of [.55, 1.0, 1.45, 1.9]) {
    m.cyl('bamboo', .032, .032, 3.3, [0, y, 0], 8, [0, 0, HALF]);
    for (let i = 0; i < 9; i++) { const x = -1.35 + i * .34 + (rnd() - .5) * .04; m.box(i % 2 ? 'rice' : 'rice2', [.3, .42, .05], [x, y - .22, .05], [.12, 0, 0]); m.box(i % 2 ? 'rice' : 'rice2', [.3, .42, .05], [x, y - .22, -.05], [-.12, 0, 0]); m.box('rope', [.3, .04, .13], [x, y + .03, 0]); }
  }
  return m;
}
// ---------------------------------------------------------------- buildings

function mosque() {
  const m = new Model('mosque', { white: mat('#f2efe7', .9), stone: mat('#d9d1c0', .9), trim: mat('#c9bfa8', .9), dome: mat('#6f9aa6', .5, .2), gold: mat('#c9a43a', .4, .7), dark: mat('#18222c', .8), floor: mat('#bdb5a4', .95) });
  m.box('floor', [19.8, .5, 18.4], [0, .25, 1.4]);
  m.box('white', [14, 7, 14], [0, 4.0, 0]); m.box('trim', [14.4, .35, 14.4], [0, 7.68, 0]);
  m.box('white', [13, 4.2, 2.5], [0, 2.6, 8.25]); m.box('trim', [13.4, .3, 2.9], [0, 4.85, 8.25]);
  for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) archWindow(m, 'trim', 'dark', [x, 2.2, 9.5], 1.6, 2.6, 0);
  for (const x of [-3, 0, 3]) archWindow(m, 'trim', 'dark', [x, 5.9, 7.02], 1.0, 1.1, 0);
  for (const f of [1, 2, 3]) for (const u of [-4.2, 0, 4.2]) archWindow(m, 'trim', 'dark', at(FACES[f], [u, 4.0, 7.02]), 1.2, 3.0, FACES[f]);
  m.cyl('white', 4.3, 4.3, 2.6, [0, 8.8, 0], 24); m.cyl('trim', 4.7, 4.7, .3, [0, 10.2, 0], 24);
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; m.box('dark', [.5, 1.2, .12], [Math.sin(a) * 4.3, 8.9, Math.cos(a) * 4.3], [0, a, 0]); }
  dome(m, 'dome', 4.6, 4.4, [0, 10.1, 0], 24);
  m.cyl('gold', .06, .06, 1.4, [0, 15.2, 0], 6); m.sphere('gold', .22, [0, 14.8, 0], [1, 1, 1], 8); m.torus('gold', .3, .05, [0, 16.0, 0], [0, 0, 0], Math.PI * 2, 6, 16);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.cyl('white', 1.4, 1.4, 1.0, [sx * 5.4, 8.0, sz * 5.6], 16); dome(m, 'dome', 1.6, 1.6, [sx * 5.4, 8.5, sz * 5.6], 16, 5); m.cyl('gold', .03, .03, .6, [sx * 5.4, 10.4, sz * 5.6], 6); }
  const minaret = (x, z) => {
    m.box('stone', [2.2, 3.2, 2.2], [x, 2.1, z]); m.cyl('white', .75, .9, 11.5, [x, 9.45, z], 20);
    for (const y of [5.5, 8.5, 11.5]) m.cyl('trim', .95, .95, .2, [x, y, z], 20);
    m.cyl('trim', 1.35, 1.0, .35, [x, 15.35, z], 20); shell(m, 'trim', [[1.35, 15.5], [1.35, 16.1]], [[1.2, 15.5], [1.2, 16.1]], [x, 0, z], 20);
    m.cyl('white', .6, .65, 5.0, [x, 18.0, z], 20); m.cyl('trim', 1.0, .85, .3, [x, 20.6, z], 20);
    cone(m, 'dome', .85, .06, 4.2, [x, 20.75, z], 20); m.sphere('gold', .16, [x, 25.05, z], [1, 1, 1], 8); m.cyl('gold', .03, .03, .9, [x, 25.6, z], 6);
  };
  minaret(-8.6, 8.0); minaret(8.6, 8.0);
  m.stairs('stone', { width: 5, steps: 3, rise: .17, run: .45 }, [0, 0, 9.5]);
  return m;
}

function departmentStore() {
  const m = new Model('department_store', { stone: mat('#d6cdb9', .9), band: mat('#b8ae98', .9), plinth: mat('#6f6a60', .9), glass: glassMat('#2a3e4c', .75), frame: mat('#4a463e', .7), copper: mat('#4f8a78', .6, .3), awnR: mat('#b8372b', .8), awnW: mat('#f2efe6', .8), door: mat('#222628', .6), sign: mat('#efe9dc', .8), dark: mat('#2c2e31', .7), gold: mat('#c9a43a', .4, .7), steel: mat('#9aa3aa', .45, .6) });
  m.box('plinth', [20.6, .6, 16.6], [0, .3, 0]); m.box('stone', [20, 17.6, 16], [0, 9.4, 0]); m.box('band', [20.6, .5, 16.6], [0, 18.45, 0]); m.box('stone', [19.4, .9, 15.4], [0, 19.15, 0]);
  for (const y of [4.6, 9.9]) m.box('band', [20.3, .3, 16.3], [0, y, 0]);
  const rows = [6.0, 8.8, 11.6, 14.4, 16.9], cols = n => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 2.5);
  facade(m, 'frame', 'glass', 0, [-8.75, -6.25, -3.75, -1.25, 1.25, 3.75], rows, 8.0, [1.3, 1.7], false);
  facade(m, 'frame', 'glass', 2, cols(8), rows, 8.0, [1.3, 1.7], false);
  facade(m, 'frame', 'glass', 3, cols(6), rows, 10.0, [1.3, 1.7], false);
  facade(m, 'frame', 'glass', 1, cols(6).filter(u => u > -3), rows, 10.0, [1.3, 1.7], false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('band', [.7, 17.6, .7], [sx * 9.9, 9.4, sz * 7.9]);
  [-8.4, -6.0, 1.0, 3.4].forEach((x, i) => {
    m.box('frame', [2.4, 3.1, .1], [x, 2.2, 7.98]); m.box('glass', [2.1, 2.8, .12], [x, 2.2, 8.02]);
    for (let k = -1; k <= 1; k++) m.box((k + i) % 2 ? 'awnR' : 'awnW', [.7, .08, 1.2], [x + k * .7, 4.0, 8.55], [-.5, 0, 0]);
  });
  m.box('door', [3.4, 3.4, .2], [-2.5, 2.3, 8.0]); m.box('band', [4.8, .3, 2.6], [-2.5, 4.4, 9.2]);
  for (const x of [-4.7, -.3]) m.cyl('band', .1, .1, 3.8, [x, 2.5, 10.3], 8);
  m.box('sign', [10, 2.4, .3], [-3.2, 21.0, 5.0]); for (const x of [-7.8, 1.4]) m.box('steel', [.3, 2.4, .3], [x, 20.4, 5.0]);
  const tx = 8.6, tz = 6.4;
  m.cyl('stone', 3.1, 3.1, 17.2, [tx, 9.2, tz], 24); for (const y of [4.6, 9.9]) m.cyl('band', 3.3, 3.3, .35, [tx, y, tz], 24);
  m.cyl('band', 3.6, 3.4, .5, [tx, 18.05, tz], 24); cone(m, 'copper', 3.5, .1, 4.0, [tx, 18.3, tz], 24);
  m.cyl('gold', .05, .05, 1.2, [tx, 22.9, tz], 6); m.sphere('gold', .2, [tx, 22.4, tz], [1, 1, 1], 8);
  for (const y of rows) for (const a of [0, .79, 1.57]) win(m, 'frame', 'glass', [tx + Math.sin(a) * 3.1, y, tz + Math.cos(a) * 3.1], [1.1, 1.5], a, false);
  m.box('door', [2.0, 3.0, .2], [tx, 2.1, tz + 3.1]); m.box('band', [3.0, .25, 1.6], [tx, 3.9, tz + 3.7]);
  return m;
}

function chemicalPlant() {
  const m = new Model('chemical_plant', { slab: mat('#9a9890', .95), steel: mat('#b9c1c7', .35, .75), steel2: mat('#9aa3aa', .4, .7), white: mat('#e8e8e4', .55, .2), red: mat('#b8372b', .6, .3), yellow: mat('#d9a82a', .6, .3), blue: mat('#2f6fb5', .6, .3), grey: mat('#6a7077', .5, .6), beige: mat('#d8d0bc', .9), glass: glassMat('#2a3e4c', .8), dark: mat('#2a2b2e', .7), flame: mat('#ff8a1f', .5, 0, { emissive: '#ff6a00' }), conc: mat('#bdbab0', .9) });
  m.box('slab', [24, .4, 22], [0, .2, 0]);
  const column = (x, z, r, hb, platforms, ladder) => {
    m.cyl('steel2', r * 1.25, r * 1.35, .8, [x, .8, z], 20); m.cyl('steel', r, r, hb, [x, 1.2 + hb / 2, z], 20); dome(m, 'steel', r, r * .5, [x, 1.2 + hb, z], 20, 5);
    for (let y = 3.5; y < hb; y += 3.5) m.cyl('steel2', r + .04, r + .04, .12, [x, 1.2 + y, z], 20);
    for (const y of platforms) m.cyl('steel2', r + .9, r + .9, .14, [x, y, z], 20);
    if (ladder) { for (const s of [-1, 1]) m.box('grey', [.06, hb - 1, .06], [x + s * .25, 1.2 + hb / 2, z + r + .15]); for (let y = 1.8; y < hb; y += .7) m.box('grey', [.5, .04, .04], [x, y + 1.2, z + r + .15]); }
  };
  column(-7.5, -6, 1.5, 24.5, [7, 13, 19, 24], true); m.cyl('steel', .15, .15, 1.8, [-7.5, 27.1, -6], 8);
  column(-2.5, -8, 1.0, 15.5, [8, 14], false);
  bar(m, 'yellow', [-6.0, 14.6, -6.2], [-3.5, 14.6, -7.8], .26, .26); m.cyl('red', .13, .13, 20, [-5.6, 12, -4.3], 8);
  const sphere = (x, z, r, yc, legs) => {
    m.sphere('white', r, [x, yc, z], [1, 1, 1], 20); m.cyl('red', r + .02, r + .02, .15, [x, yc, z], 20); m.cyl('steel2', .4, .4, .3, [x, yc + r + .1, z], 10);
    for (let k = 0; k < legs; k++) { const a = k / legs * Math.PI * 2, rr = r * .76, sy = yc - Math.sqrt(r * r - rr * rr), h = sy - .4; m.cyl('grey', .17, .17, h, [x + Math.sin(a) * rr, .4 + h / 2, z + Math.cos(a) * rr], 8); }
    m.cyl('grey', r * .76 + .1, r * .76 + .1, .12, [x, 1.8, z], 16);
  };
  sphere(6.5, -5.5, 3.0, 6.4, 8); sphere(7.2, 3.4, 2.5, 5.5, 6);
  for (const x of [-10.5, -7.5, -4.5, -1.5, 1.5]) { for (const s of [-1, 1]) m.box('grey', [.3, 4.6, .3], [x, 2.7, .5 + s * .9]); m.box('grey', [.3, .3, 2.1], [x, 5.0, .5]); }
  [['red', -.6, 5.4, .2], ['yellow', -.2, 5.4, .2], ['blue', .2, 5.4, .2], ['steel2', .6, 5.4, .2], ['grey', 0, 5.95, .32]].forEach(([c, dz, y, r]) => m.cyl(c, r, r, 14, [-3.5, y, .5 + dz], 10, [0, 0, HALF]));
  m.cyl('steel', .22, .3, 20, [-10.5, 10.4, 6], 10); cone(m, 'flame', .35, .03, 1.2, [-10.5, 20.5, 6], 8);
  for (const z of [3.3, 6.5]) { m.cyl('white', 1.3, 1.3, 7, [-3, 1.9, z], 20, [0, 0, HALF]); for (const s of [-1, 1]) m.sphere('white', 1.3, [-3 + s * 3.5, 1.9, z], [.4, 1, 1], 14); for (const s of [-1, 1]) m.box('conc', [.5, .8, 2.4], [-3 + s * 2.3, .8, z]); }
  m.box('beige', [7, 4.4, 4.6], [7.5, 2.6, 8.4]); m.box('conc', [7.3, .3, 4.9], [7.5, 4.95, 8.4]); m.box('glass', [5.5, 1.1, .1], [8.2, 2.9, 10.72]); m.box('dark', [1.2, 2.2, .1], [5.0, 1.5, 10.72]);
  for (const x of [6.2, 8.8]) m.box('steel2', [1.4, .9, 1.2], [x, 5.55, 8.4]);
  return m;
}

function barn() {
  const m = new Model('barn', { red: mat('#9a2f26', .85), red2: mat('#7e241d', .85), white: mat('#f1ede4', .85), roof: mat('#5a5f66', .55, .35), stone: mat('#8a867c', .95), glass: glassMat('#2a3a46', .7), silo: mat('#cfcac0', .8), silo2: mat('#8c939a', .45, .6), hoop: mat('#4a4d52', .6, .5), dark: mat('#2c2e31', .8) });
  m.box('stone', [9.4, .4, 12.4], [0, .2, 0]);
  m.prism('red', [[-4.5, 0], [4.5, 0], [4.5, 4.6], [3.3, 6.6], [0, 8.3], [-3.3, 6.6], [-4.5, 4.6]], 12, [0, .4, 0]);
  m.prism('roof', [[-4.9, 4.45], [-3.55, 6.7], [0, 8.5], [3.55, 6.7], [4.9, 4.45], [4.9, 4.23], [3.55, 6.48], [0, 8.28], [-3.55, 6.48], [-4.9, 4.23]], 12.8, [0, .4, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('white', [.2, 4.7, .2], [sx * 4.55, 2.75, sz * 6.05]);
  for (const z of [-6.08, 6.08]) for (const s of [-1, 1]) { bar(m, 'white', [s * 4.5, 5.0, z], [s * 3.3, 7.0, z], .14, .06); bar(m, 'white', [s * 3.3, 7.0, z], [0, 8.7, z], .14, .06); }
  for (const x of [-2.5, 0, 2.5]) m.box('white', [.15, 3.9, .2], [x, 2.35, 6.1]); m.box('white', [5.2, .15, .2], [0, 4.35, 6.1]);
  for (const s of [-1, 1]) { m.box('red2', [2.2, 3.6, .15], [s * 1.25, 2.2, 6.05]); bar(m, 'white', [s * 1.25 - 1.0, .6, 6.15], [s * 1.25 + 1.0, 3.9, 6.15], .12, .05); bar(m, 'white', [s * 1.25 - 1.0, 3.9, 6.15], [s * 1.25 + 1.0, .6, 6.15], .12, .05); }
  m.box('white', [1.8, 1.8, .1], [0, 7.0, 6.04]); m.box('red2', [1.5, 1.5, .12], [0, 7.0, 6.07]); m.box('white', [.12, .12, 1.5], [0, 8.1, 6.7]); m.cyl('hoop', .12, .12, .1, [0, 8.0, 7.35], 10, [0, 0, HALF]);
  for (const f of [1, 3]) for (const u of [-3.6, -1.2, 1.2, 3.6]) win(m, 'white', 'glass', at(FACES[f], [u, 3.0, 4.5]), [.9, 1.2], FACES[f], true);
  m.box('red', [.95, .9, .95], [0, 9.25, 0]); m.box('dark', [.5, .5, 1.0], [0, 9.25, 0]); m.box('dark', [1.0, .5, .5], [0, 9.25, 0]); frustum(m, 'roof', [.75, .75, .08, .08, .6], [0, 9.7, 0]);
  m.cyl('dark', .03, .03, .8, [0, 10.6, 0], 6); m.box('dark', [.5, .12, .03], [0, 10.9, 0]);
  const sx = 7.4, sz = -1.5;
  m.cyl('silo', 1.6, 1.6, 8.6, [sx, 4.7, sz], 20); for (let y = 1.6; y < 8.8; y += 1.2) m.cyl('hoop', 1.66, 1.66, .1, [sx, y, sz], 20);
  dome(m, 'silo2', 1.65, 1.1, [sx, 9.0, sz], 20, 5); m.cyl('silo2', .25, .25, .4, [sx, 10.2, sz], 8); m.box('dark', [.5, 8.4, .08], [sx, 4.6, sz + 1.62]);
  m.box('red2', [1.8, 3.2, 3.2], [5.4, 2.0, sz]);
  return m;
}

function sento() {
  const m = new Model('sento', { wall: mat('#e8e0cc', .9), wood: mat('#5a3d24', .85), tile: mat('#3b4148', .55, .3), tile2: mat('#4a525a', .55, .3), brick: mat('#8a4a3a', .9), white: mat('#f1ede4', .85), noren: mat('#2f4f8f', .85), glass: mat('#aebbc2', .4), gold: mat('#c9a43a', .4, .7), lantern: mat('#c0392b', .7), stone: mat('#8a867c', .95), dark: mat('#1e1f21', .85), lattice: mat('#3a2a1c', .85) });
  m.box('stone', [14.4, .4, 9.4], [0, .2, 0]); m.box('wood', [14.04, 1.6, 9.04], [0, 1.2, 0]); m.box('wall', [14, 2.6, 9], [0, 3.3, 0]);
  frustum(m, 'tile', [7.9, 5.4, 4.9, .35, 3.1], [0, 4.6, 0]); m.box('tile2', [10.2, .3, .6], [0, 7.85, 0]);
  for (const s of [-1, 1]) m.box('tile2', [.5, .75, .5], [s * 5.1, 8.0, 0]);
  m.box('wood', [5.0, 3.4, 2.4], [0, 2.1, 5.7]);
  const arc = []; for (let k = 0; k <= 12; k++) { const x = -3.2 + 6.4 * k / 12; arc.push([x, 4.0 + 1.0 * (1 - (x / 3.2) ** 2)]); }
  m.prism('tile', [...arc, ...arc.map(([x, y]) => [x, y - .3]).reverse()], 3.4, [0, 0, 5.5]); m.sphere('gold', .2, [0, 5.25, 7.2], [1, 1, 1], 8);
  m.box('dark', [3.2, 2.4, .12], [0, 1.6, 6.92]); m.box('wood', [3.6, .2, .16], [0, 3.35, 6.94]);
  for (const s of [-1, 1]) { m.box('noren', [1.45, 1.7, .06], [s * .78, 2.45, 7.0]); m.box('white', [1.45, .22, .07], [s * .78, 2.95, 7.0]); m.sphere('lantern', .28, [s * 2.6, 3.0, 7.05], [.8, 1, .8], 8); m.box('dark', [.03, .4, .03], [s * 2.6, 3.4, 7.05]); }
  m.stairs('stone', { width: 3.6, steps: 2, rise: .2, run: .4 }, [0, 0, 6.9]);
  for (const f of [1, 3]) for (const u of [-2.4, 0, 2.4]) win(m, 'lattice', 'glass', at(FACES[f], [u, 3.2, 7.0]), [1.1, 1.0], FACES[f], true);
  for (const u of [-4, -1.3, 1.3, 4]) win(m, 'lattice', 'glass', at(FACES[2], [u, 3.2, 4.5]), [1.1, 1.0], FACES[2], true);
  for (const x of [-5.2, 5.2]) win(m, 'lattice', 'glass', [x, 3.2, 4.5], [1.1, 1.0], 0, true);
  frustum(m, 'brick', [.95, .95, .6, .6, 16.8], [-5.5, .4, -2.5]); m.box('white', [1.3, .35, 1.3], [-5.5, 15.4, -2.5]); m.box('brick', [1.3, .4, 1.3], [-5.5, 17.4, -2.5]); m.box('dark', [.9, .25, .9], [-5.5, 17.75, -2.5]);
  return m;
}

function aquarium() {
  const m = new Model('aquarium', { white: mat('#eef2f4', .6, .1), concrete: mat('#c9cfd2', .85), blue: mat('#2f7fb5', .5, .1), deep: mat('#143f66', .7), glass: glassMat('#4f9ab5', .5), frame: mat('#dfe5e8', .5, .3), orange: mat('#f08a2a', .6), yellow: mat('#f2c81f', .6), whale: mat('#5f8fb0', .6), belly: mat('#e8eef2', .6), dark: mat('#1e2a33', .7), kelp: mat('#3f8f5a', .8), door: mat('#25323c', .6) });
  m.box('concrete', [23.2, .5, 15], [0, .25, .5]); m.box('white', [17, 4.0, 12.5], [-3, 2.5, -.75]);
  const top = x => 6.3 + 1.2 * Math.sin(x * .8 + .4), pts = [], low = [];
  for (let k = 0; k <= 22; k++) { const x = -11.6 + 17.4 * k / 22; pts.push([x, top(x + 3)]); low.push([x, top(x + 3) - .8]); }
  m.prism('blue', [...pts, ...low.reverse()], 13, [0, 0, -.5]);
  m.box('deep', [15, 3.6, .3], [-3, 2.4, 5.6]); m.box('concrete', [15.4, .3, 1.8], [-3, 4.35, 6.3]); m.box('blue', [15, .2, 1.4], [-3, .6, 6.3]);
  m.box('glass', [15, 3.6, .1], [-3, 2.4, 7.05]); for (let k = 0; k <= 7; k++) m.box('frame', [.14, 3.8, .2], [-10.5 + k * 2.143, 2.4, 7.1]);
  for (const s of [-1, 1]) m.box('glass', [.1, 3.6, 1.4], [-3 + s * 7.5, 2.4, 6.3]);
  const fishShape = new THREE.Shape([[-.45, 0], [-.25, .17], [.1, .2], [.35, .08], [.62, .28], [.62, -.28], [.35, -.08], [.1, -.2], [-.25, -.17]].map(([x, y]) => new THREE.Vector2(x, y)));
  const fish = (c, x, y, z, s, flip) => { const g = new THREE.ExtrudeGeometry(fishShape, { depth: .06, bevelEnabled: false }); g.translate(0, 0, -.03); m.add(c, g, [x, y, z], [0, flip ? Math.PI : 0, 0], [s, s, 1]); };
  [['orange', -8.5, 2.6, 6.2, 1.1, 0], ['yellow', -6.3, 3.4, 6.5, .9, 1], ['orange', -4.8, 1.8, 6.3, 1.3, 1], ['yellow', -1.5, 3.2, 6.4, 1.0, 0], ['orange', 1.8, 2.2, 6.2, 1.2, 1], ['yellow', 3.6, 3.0, 6.5, .8, 0], ['orange', -9.2, 1.4, 6.6, .8, 1], ['yellow', .3, 1.3, 6.4, 1.1, 0]].forEach(a => fish(...a));
  const whale = new THREE.Shape([[-2.6, 0], [-2.2, .55], [-1.2, .9], [.2, .9], [1.4, .6], [2.2, .55], [2.7, 1.2], [3.1, 1.1], [2.8, .3], [2.5, 0], [2.8, -.3], [3.1, -1.1], [2.7, -1.2], [2.2, -.55], [1.4, -.6], [.2, -.9], [-1.2, -.9], [-2.2, -.55]].map(([x, y]) => new THREE.Vector2(x, y)));
  const wg = new THREE.ExtrudeGeometry(whale, { depth: .1, bevelEnabled: false }); wg.translate(0, 0, -.05); m.add('whale', wg, [-3.5, 2.3, 5.9], [0, 0, 0], [.7, .7, 1]);
  for (let k = 0; k < 7; k++) m.box('kelp', [.1, 1.6 + (k % 3) * .5, .06], [-9.6 + k * 2.9, .8 + (k % 3) * .25, 5.8], [0, 0, (k % 2 ? .1 : -.1)]);
  m.box('white', [6, 4.4, 5.5], [8.5, 2.7, 4.25]); m.box('door', [2.4, 3.0, .1], [8.5, 1.9, 7.05]); m.box('concrete', [6.4, .3, 6.0], [8.5, 5.05, 4.25]); m.box('concrete', [5.6, .3, 1.6], [8.5, 4.2, 7.7]);
  for (const x of [6.0, 11.0]) m.cyl('concrete', .12, .12, 3.7, [x, 2.35, 8.4], 8);
  m.cyl('glass', 3.0, 3.0, 10.5, [8.6, 5.75, -2.5], 24); m.cyl('white', 3.2, 3.2, .5, [8.6, 11.25, -2.5], 24); m.cyl('concrete', 3.2, 3.2, .5, [8.6, .75, -2.5], 24);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; m.box('frame', [.14, 10.5, .14], [8.6 + Math.sin(a) * 3.02, 5.75, -2.5 + Math.cos(a) * 3.02]); m.box('kelp', [.12, 3.0 + (k % 3), .08], [8.6 + Math.sin(a) * 1.2, 2.2 + (k % 3) * .5, -2.5 + Math.cos(a) * 1.2]); }
  for (const y of [3.5, 7.0]) m.cyl('frame', 3.06, 3.06, .15, [8.6, y, -2.5], 24);
  for (const [dy, a] of [[2.2, 0], [4.6, 2.1], [6.2, 4.2], [8.4, 1.0]]) fish(dy % 2 ? 'orange' : 'yellow', 8.6 + Math.sin(a) * 1.6, dy, -2.5 + Math.cos(a) * 1.6, 1.0, a > 2);
  m.cyl('concrete', 1.5, 1.5, .6, [-7, .3, 9.0], 18); m.sphere('whale', 1.0, [-7, 1.75, 9.0], [1.0, .9, 1.8], 14); m.sphere('belly', 1.0, [-7, 1.45, 9.0], [.96, .55, 1.72], 12);
  m.sphere('whale', .45, [-7, 2.15, 10.6], [.7, .8, 1.2], 10, [-.5, 0, 0]); for (const s of [-1, 1]) m.sphere('whale', .5, [-7 + s * .5, 2.7, 11.2], [1, .15, .5], 8); m.sphere('dark', .08, [-6.4, 1.95, 7.6], [1, 1, 1], 6);
  return m;
}
function bakery() {
  const m = new Model('bakery', { brick: mat('#a8553d', .9), plaster: mat('#f0e6cf', .9), roof: mat('#9a4a32', .75), trim: mat('#f4efe3', .85), glass: glassMat('#324a5a', .55), wood: mat('#5a3d24', .85), awnR: mat('#c0392b', .8), awnW: mat('#f4efe3', .8), bread: mat('#c98a3a', .8), bread2: mat('#a86a2a', .8), sign: mat('#3a2a1c', .8), gold: mat('#c9a43a', .4, .7), shelf: mat('#8a6a44', .85), stone: mat('#8a867c', .95), green: mat('#4f8a3a', .8), flower: mat('#e86a8a', .7) });
  m.box('stone', [4.7, .25, 5.4], [0, .125, 0]); m.box('brick', [4.6, 2.6, 5.2], [0, 1.55, 0]); m.box('plaster', [4.6, 1.9, 5.2], [0, 3.8, 0]); m.box('trim', [4.72, .16, 5.32], [0, 2.85, 0]);
  m.prism('plaster', [[-2.3, 0], [0, 1.4], [2.3, 0]], 5.2, [0, 4.75, 0]); gable(m, 'roof', 4.9, 1.55, .2, 5.7, [0, 4.75, 0]);
  m.box('trim', [2.1, 1.5, .1], [-.85, 1.5, 2.62]); m.box('glass', [1.9, 1.3, .08], [-.85, 1.5, 2.66]);
  for (const y of [.95, 1.35]) m.box('shelf', [1.9, .05, .4], [-.85, y, 2.45]);
  for (let k = 0; k < 5; k++) { m.sphere(k % 2 ? 'bread' : 'bread2', .1, [-1.55 + k * .35, 1.04, 2.45], [1.5, .8, .8], 6); if (k < 4) m.sphere(k % 2 ? 'bread2' : 'bread', .09, [-1.4 + k * .35, 1.43, 2.45], [1.4, .8, .8], 6); }
  m.box('wood', [.95, 2.1, .1], [1.5, 1.3, 2.62]); m.box('glass', [.55, .9, .06], [1.5, 1.65, 2.68]); m.box('gold', [.06, .16, .06], [1.15, 1.2, 2.7]); m.box('stone', [1.2, .12, .5], [1.5, .31, 2.85]);
  m.box('sign', [3.9, .55, .12], [0, 3.25, 2.64]); for (const y of [2.95, 3.55]) m.box('gold', [3.95, .06, .14], [0, y, 2.64]);
  for (const x of [-.9, .9]) win(m, 'trim', 'glass', [x, 4.1, 2.62], [.9, .9], 0, true);
  m.box('wood', [1.0, .18, .25], [-.9, 3.6, 2.75]); for (let k = 0; k < 4; k++) m.sphere(k % 2 ? 'flower' : 'green', .09, [-1.25 + k * .24, 3.75, 2.75], [1, 1, 1], 6);
  for (let k = 0; k < 5; k++) m.box(k % 2 ? 'awnW' : 'awnR', [.9, .08, 1.15], [-1.8 + k * .9, 2.7, 3.15], [-.5, 0, 0]);
  m.box('awnR', [4.5, .2, .05], [0, 2.3, 3.62]);
  m.box('brick', [.6, 2.2, .6], [1.3, 5.7, -1.2]); m.box('trim', [.8, .12, .8], [1.3, 6.85, -1.2]);
  for (const f of [1, 3]) for (const u of [-1.0, 1.0]) win(m, 'trim', 'glass', at(FACES[f], [u, 1.6, 2.3]), [.8, .9], FACES[f], true);
  return m;
}

function dangoTeaHouse() {
  const m = new Model('dango_tea_house', { floor: mat('#8a6a44', .85), post: mat('#5a3d24', .88), thatch: mat('#b49a5a', .95), thatch2: mat('#9a8248', .95), wall: mat('#7a5a38', .88), red: mat('#c0392b', .75), cloth: mat('#f4efe3', .85), navy: mat('#2f4f8f', .85), stone: mat('#8a867c', .95), d1: mat('#f0a8b8', .7), d2: mat('#f4f1e6', .7), d3: mat('#8fbf6a', .7), stick: mat('#c9b27a', .85), dark: mat('#2a2b2e', .7), umb2: mat('#f4efe3', .8), metal: mat('#6a7077', .5, .6), pot: mat('#3a3d41', .5, .5) });
  m.box('stone', [4.5, .2, 4.0], [0, .1, 0]); m.box('floor', [4.2, .3, 3.4], [0, .35, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('post', [.18, 2.4, .18], [sx * 1.9, 1.7, sz * 1.4]);
  m.box('wall', [4.0, 2.2, .12], [0, 1.6, -1.4]); m.box('wall', [.12, 2.2, 2.6], [-1.9, 1.6, 0]);
  frustum(m, 'thatch', [2.45, 2.2, 1.95, 1.7, .55], [0, 2.9, 0]); frustum(m, 'thatch2', [1.95, 1.7, 1.4, 1.15, .55], [0, 3.45, 0]); frustum(m, 'thatch', [1.4, 1.15, .9, .15, .55], [0, 4.0, 0]); m.box('thatch2', [1.9, .2, .3], [0, 4.6, 0]);
  m.box('post', [3.8, .12, .12], [0, 2.8, 1.4]);
  [-1.2, 0, 1.2].forEach((x, i) => { m.box('navy', [1.1, .7, .04], [x, 2.38, 1.45]); m.box('cloth', [.6, .12, .05], [x, 2.38, 1.45]); });
  m.box('wall', [1.5, .8, .6], [.8, .9, -.9]); m.sphere('pot', .22, [.5, 1.5, -.9], [1, .85, 1], 10); m.cyl('metal', .06, .06, .3, [.5, 1.7, -.9], 6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('post', [.08, .44, .08], [-.7 + sx * .85, .22, 2.1 + sz * .2]);
  for (const z of [1.9, 2.1, 2.3]) m.box('floor', [1.9, .05, .15], [-.7, .46, z]);
  for (const x of [-1.15, -.25]) m.box('red', [.75, .07, .5], [x, .52, 2.1]);
  m.box('post', [.5, .03, .3], [-.7, .51, 2.1]);
  for (let k = 0; k < 3; k++) { const x = -.85 + k * .15; m.cyl('stick', .01, .01, .38, [x, .72, 2.1], 5, [.2, 0, 0]); [['d1', .56], ['d2', .64], ['d3', .72]].forEach(([c, y], j) => m.sphere(c, .05, [x, y + .02, 2.1 - .03 + j * .02], [1, 1, 1], 6)); }
  m.sphere('red', .22, [1.7, 2.3, 1.55], [.8, 1.1, .8], 8); m.box('dark', [.02, .3, .02], [1.7, 2.7, 1.55]);
  m.cyl('stone', .25, .3, .12, [1.1, .26, 2.4], 10); m.cyl('post', .03, .03, 2.3, [1.1, 1.3, 2.4], 6); cone(m, 'red', .95, .04, .45, [1.1, 1.85, 2.4], 14); cone(m, 'umb2', .5, .04, .25, [1.1, 2.1, 2.4], 10); m.sphere('post', .05, [1.1, 2.4, 2.4], [1, 1, 1], 6);
  return m;
}

function observatory() {
  const m = new Model('observatory', { white: mat('#f1f1ee', .85), trim: mat('#c9c9c4', .85), dome: mat('#c5ccd2', .35, .7), slit: mat('#1a1d21', .8), door: mat('#3a4a5a', .7), glass: glassMat('#2a3a46', .7), roof: mat('#bdbab0', .9), tube: mat('#e8e8e4', .5, .3), stone: mat('#8a867c', .95), steel: mat('#9aa3aa', .45, .6) });
  const tx = -1.6, tz = -.5;
  m.cyl('stone', 3.4, 3.5, .6, [tx, .3, tz], 24); m.cyl('white', 3.1, 3.1, 5.6, [tx, 3.4, tz], 24); m.cyl('trim', 3.25, 3.25, .25, [tx, 6.3, tz], 24); m.cyl('trim', 3.45, 3.45, .3, [tx, 6.45, tz], 28);
  for (const a of [0, -.785, -1.57, -2.36, 3.14, 2.36]) win(m, 'trim', 'glass', [tx + Math.sin(a) * 3.1, 3.4, tz + Math.cos(a) * 3.1], [.7, 1.2], a, true);
  dome(m, 'dome', 3.35, 3.15, [tx, 6.6, tz], 28, 8);
  const outer = [], inner = [];
  for (let k = 0; k <= 8; k++) { const t = .12 + k * (1.5 - .12) / 8; outer.push([3.35 * 1.02 * Math.cos(t), 3.15 * 1.02 * Math.sin(t)]); inner.push([3.35 * .97 * Math.cos(t), 3.15 * .97 * Math.sin(t)]); }
  m.prism('slit', [...outer, ...inner.reverse()], 1.0, [tx, 6.6, tz], TURN);
  m.cyl('tube', .3, .34, 3.6, [tx, 8.1, tz + 2.1], 14, pose(0, 1.0)); m.cyl('trim', .38, .38, .15, [tx, 9.1, tz + 3.5], 14, pose(0, 1.0));
  m.box('white', [4.6, 3.4, 4.6], [3.4, 1.7, 1.2]); m.box('roof', [4.9, .25, 4.9], [3.4, 3.52, 1.2]);
  m.cyl('trim', 1.5, 1.5, .6, [3.9, 3.95, .6], 18); dome(m, 'dome', 1.45, 1.3, [3.9, 4.25, .6], 18, 5);
  m.box('door', [1.3, 2.3, .1], [2.4, 1.3, 3.55]); m.stairs('stone', { width: 2, steps: 2, rise: .15, run: .4 }, [2.4, 0, 3.6]);
  win(m, 'trim', 'glass', [4.6, 1.9, 3.52], [1.0, 1.0], 0, true); win(m, 'trim', 'glass', at(FACES[1], [-.2, 1.9, 5.7]), [1.0, 1.0], FACES[1], true);
  m.box('door', [1.1, 2.1, .15], [tx, 1.65, tz + 3.12]);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .39; m.box('trim', [.3, 5.6, .3], [tx + Math.sin(a) * 3.15, 3.4, tz + Math.cos(a) * 3.15], [0, a, 0]); }
  for (const z of [-1.1, 3.5]) m.box('trim', [4.9, .25, .2], [3.4, 3.75, z]); for (const x of [1.0, 5.8]) m.box('trim', [.2, .25, 4.6], [x, 3.75, 1.2]);
  for (const x of [1.0, 2.6, 4.2, 5.8]) for (const z of [-1.1, 3.5]) m.box('trim', [.14, .5, .14], [x, 3.7, z]);
  return m;
}

function greenhouse() {
  const m = new Model('greenhouse', { brick: mat('#9a4a3a', .9), white: mat('#f4f4f1', .6), glass: glassMat('#a8d4c8', .28), glass2: glassMat('#9ecfc2', .25), path: mat('#bdb5a4', .95), trunk: mat('#6a4a2c', .9), frond: mat('#3f8a3a', .8), frond2: mat('#4f9a45', .8), pot: mat('#b5603a', .85), leafy: mat('#5faa4a', .8), flower: mat('#e05a8a', .7), flower2: mat('#f0c93a', .7), bench: mat('#8a6a44', .85), door: mat('#e8e8e4', .6), stone: mat('#8a867c', .95) });
  m.box('path', [18.4, .12, 8.2], [0, .06, 0]); m.box('brick', [18.2, .8, 7.8], [0, .52, 0]);
  m.prism('glass', [[-3.8, .9], [3.8, .9], [3.8, 3.9], [0, 6.5], [-3.8, 3.9]], 18, [0, 0, 0], TURN);
  for (let i = 0; i <= 12; i++) { const x = -9 + i * 1.5; for (const s of [-1, 1]) { m.box('white', [.1, 3.0, .1], [x, 2.4, s * 3.8]); bar(m, 'white', [x, 3.9, s * 3.8], [x, 6.5, 0], .09, .09); } }
  for (const s of [-1, 1]) { m.box('white', [18, .1, .1], [0, 3.9, s * 3.8]); m.box('white', [18, .08, .08], [0, 1.0, s * 3.8]); m.box('white', [18, .06, .06], [0, 5.2, s * 1.9]); }
  m.box('white', [18, .14, .14], [0, 6.5, 0]);
  for (const x of [-9, 9]) for (const z of [-1.9, 0, 1.9]) m.box('white', [.1, 3.0, .1], [x, 2.4, z]);
  m.box('white', [1.8, 2.5, .1], [0, 2.17, 3.84]); m.box('door', [1.5, 2.3, .14], [0, 2.1, 3.86]); m.stairs('stone', { width: 1.9, steps: 2, rise: .12, run: .4 }, [0, .06, 3.95]);
  dome(m, 'glass2', 3.4, 4.4, [0, 4.3, 0], 20, 6); m.cyl('white', 3.45, 3.45, .12, [0, 4.32, 0], 20);
  const P = (th, ph) => [3.4 * Math.cos(th) * Math.sin(ph), 4.3 + 4.4 * Math.sin(th), 3.4 * Math.cos(th) * Math.cos(ph)];
  for (let k = 0; k < 8; k++) for (let j = 0; j < 6; j++) bar(m, 'white', P(j * HALF / 6, k * Math.PI / 4), P((j + 1) * HALF / 6 - .001, k * Math.PI / 4), .07, .07);
  m.sphere('white', .2, [0, 8.78, 0], [1, 1, 1], 8);
  m.cyl('trunk', .16, .22, 5.5, [0, 3.67, 0], 10);
  for (let k = 0; k < 10; k++) blade(m, k % 2 ? 'frond' : 'frond2', [0, 6.35, 0], k * .63, .55 + (k % 3) * .25, 2.3, .3, 6, .04);
  for (const x of [-5.2, 5.2]) { m.cyl('trunk', .13, .17, 3.0, [x, 2.42, 0], 8); for (let k = 0; k < 7; k++) blade(m, k % 2 ? 'frond' : 'frond2', [x, 3.9, 0], k * .9, .5 + (k % 3) * .25, 1.6, .25, 6, .04); }
  for (const [x, z, r] of [[-2.8, 1.5, .6], [2.8, -1.5, .6], [-3.4, -1.4, .5], [3.4, 1.4, .55], [-7.2, 1.2, .5], [7.2, -1.2, .5]]) m.sphere('leafy', r, [x, .92 + r * .8, z], [1, .8, 1], 8);
  for (const s of [-1, 1]) {
    m.box('bench', [14, .1, .9], [0, 1.6, s * 2.7]); for (const x of [-6, -2, 2, 6]) for (const dz of [-.4, .4]) m.box('bench', [.08, .68, .08], [x, 1.26, s * 2.7 + dz]);
    for (let k = 0; k < 7; k++) { const x = -5.7 + k * 1.9; m.cyl('pot', .16, .12, .3, [x, 1.81, s * 2.7], 10); m.sphere(k % 3 === 0 ? 'flower' : k % 3 === 1 ? 'flower2' : 'leafy', .2, [x, 2.15, s * 2.7], [1, .9, 1], 7); }
  }
  return m;
}

function mushroomHouse() {
  const m = new Model('mushroom_house', { stem: mat('#f2e8d0', .9), cap: mat('#c8322b', .7), spot: mat('#f6f1e6', .75), under: mat('#e8d8b8', .9), wood: mat('#6a4a2c', .85), frame: mat('#8a6a44', .85), glass: mat('#e8c36a', .35, 0, { emissive: '#e8a62a' }), stone: mat('#8a867c', .95), grass: mat('#5f8f3f', .9), brick: mat('#8a4a3a', .9), flower: mat('#f0a8c0', .7), flower2: mat('#f0d23a', .7), sstem: mat('#efe9d8', .85), green: mat('#4f8a3a', .8) });
  m.cyl('grass', 3.6, 3.7, .14, [0, .07, 0], 24);
  m.lathe('stem', [[0, .1], [2.2, .1], [2.5, .7], [2.45, 2.8], [2.25, 5.2], [0, 5.2]], [0, 0, 0], 24);
  m.lathe('cap', [[0, .15], [3.4, 0], [3.8, .35], [3.7, 1.0], [3.2, 1.8], [2.3, 2.55], [1.0, 3.0], [0, 3.15]], [0, 5.1, 0], 28); m.cyl('under', 3.35, 3.35, .05, [0, 5.12, 0], 28);
  const S = [[3.7, 1.0, 1.0, .45], [3.2, 1.8, .785, .4], [2.3, 2.55, .37, .35], [1.0, 3.0, .2, .3]];
  for (let i = 0; i < 14; i++) { const [r, y, b, sr] = S[i % 4], a = i * 2.4; m.sphere('spot', sr, [Math.sin(a) * (r - .05), 5.1 + y, Math.cos(a) * (r - .05)], [1, .3, 1], 8, pose(a, b)); }
  for (const [yaw, y] of [[1.0, 3.4], [-1.0, 3.4], [2.6, 3.4], [-2.6, 3.4], [0, 4.5]]) { m.cyl('frame', .6, .6, .18, at(yaw, [0, y, 2.48]), 14, pose(yaw, HALF)); m.cyl('glass', .46, .46, .22, at(yaw, [0, y, 2.48]), 14, pose(yaw, HALF)); }
  const semi = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; semi.push([Math.cos(a) * .6, Math.sin(a) * .6]); }
  m.box('wood', [1.2, 1.5, .2], [0, .95, 2.42]); m.prism('wood', semi, .2, [0, 1.7, 2.42]); arch(m, 'stone', [0, 1.7, 2.46], .66, .1, .3); m.sphere('glass', .06, [.4, 1.0, 2.55], [1, 1, 1], 6);
  m.stairs('stone', { width: 1.8, steps: 2, rise: .12, run: .4 }, [0, .06, 2.7]);
  m.cyl('brick', .35, .35, 1.6, [1.5, 8.2, -.6], 10); m.cyl('brick', .45, .45, .2, [1.5, 9.1, -.6], 10);
  for (let k = 0; k < 10; k++) { const a = k / 10 * 6.28 + .3, r = 3.05 + (k % 2) * .25, x = Math.sin(a) * r, z = Math.cos(a) * r; m.box('green', [.02, .3, .02], [x, .29, z]); m.sphere(k % 2 ? 'flower' : 'flower2', .09, [x, .47, z], [1, 1, 1], 6); }
  for (const [a, r] of [[2.1, 3.0], [3.4, 3.1], [4.6, 3.0]]) { const x = Math.sin(a) * r, z = Math.cos(a) * r; m.cyl('sstem', .04, .05, .22, [x, .25, z], 7); m.sphere('cap', .14, [x, .38, z], [1, .6, 1], 8); }
  return m;
}

function yurt() {
  const m = new Model('yurt', { felt: mat('#f1ede2', .95), felt2: mat('#e4ded0', .95), rope: mat('#a82f2a', .85), wood: mat('#d9702a', .8), wood2: mat('#7a3f22', .85), paint: mat('#d9a82a', .7), crown: mat('#6a4a2c', .85), pipe: mat('#2a2b2e', .6, .4), stone: mat('#8a867c', .95), step: mat('#8a6a44', .85) });
  m.cyl('stone', 3.5, 3.55, .15, [0, .075, 0], 24); m.cyl('felt', 3.2, 3.2, 2.0, [0, 1.15, 0], 28);
  for (const y of [.6, 1.1, 1.6]) m.cyl('rope', 3.23, 3.23, .1, [0, y, 0], 28);
  cone(m, 'felt2', 3.35, 1.7, 1.1, [0, 2.15, 0], 28); cone(m, 'felt', 1.7, .6, .75, [0, 3.25, 0], 28);
  for (const [y, r] of [[2.5, 2.83], [2.9, 2.23], [3.5, 1.33]]) m.cyl('rope', r + .03, r + .03, .08, [0, y, 0], 28);
  m.cyl('crown', .75, .75, .12, [0, 3.98, 0], 16); dome(m, 'crown', .7, .35, [0, 4.04, 0], 16, 5);
  m.cyl('pipe', .1, .1, 1.5, [.9, 3.75, -.8], 8); cone(m, 'pipe', .2, .05, .15, [.9, 4.5, -.8], 8);
  m.box('wood2', [1.4, 1.9, .18], [0, 1.1, 3.2]); m.box('wood', [1.1, 1.65, .12], [0, 1.0, 3.3]); m.box('paint', [.5, .5, .02], [0, 1.1, 3.37], [0, 0, .785]); m.box('wood2', [1.5, .12, .22], [0, 2.1, 3.2]); m.sphere('paint', .05, [.4, 1.0, 3.38], [1, 1, 1], 6);
  m.box('step', [1.2, .15, .6], [0, .22, 3.55]);
  return m;
}
// ---------------------------------------------------------------- barriers and covers (2-5 m long parts, repeatable along x)

function woodPalisade() {
  const m = new Model('wood_palisade', { log: mat('#7a5a38', .92), log2: mat('#6a4a2c', .92), tip: mat('#9a7a52', .9), rope: mat('#c9b27a', .9), rail: mat('#5a3d24', .9) });
  const heights = [3.0, 3.15, 2.95, 3.2, 3.05, 3.15, 2.95, 3.1, 3.0];
  heights.forEach((h, i) => { const x = -1.76 + i * .44; m.cyl(i % 2 ? 'log' : 'log2', .22, .22, h - .35, [x, (h - .35) / 2, 0], 8); cone(m, 'tip', .22, .02, .35, [x, h - .35, 0], 8); });
  for (const y of [.8, 2.1]) { m.box('rail', [3.98, .14, .1], [0, y, -.27]); for (let i = 0; i < 9; i += 2) m.box('rope', [.12, .12, .06], [-1.76 + i * .44, y, -.3]); }
  return m;
}

function bambooFence() {
  const m = new Model('bamboo_fence', { cane: mat('#b9b65a', .85), cane2: mat('#a8a64a', .85), post: mat('#9a9840', .85), rope: mat('#2a2420', .9) });
  for (let i = 0; i < 11; i++) m.cyl(i % 2 ? 'cane' : 'cane2', .026, .026, 1.5, [-1.5 + i * .3, .75, 0], 6);
  for (const x of [-1.5, 0, 1.5]) m.cyl('post', .05, .055, 1.65, [x, .825, 0], 7);
  for (const y of [.35, .8, 1.25]) { m.cyl('post', .03, .03, 3.06, [0, y, .07], 6, [0, 0, HALF]); for (let i = 0; i < 11; i++) m.box('rope', [.06, .06, .06], [-1.5 + i * .3, y, .07]); }
  return m;
}

function ironRailing() {
  const m = new Model('iron_railing', { iron: mat('#1f2124', .45, .6), stone: mat('#8f8b80', .9), gold: mat('#b08a3c', .4, .7) });
  m.box('stone', [3.0, .22, .22], [0, .11, 0]);
  for (const y of [.35, 1.28]) m.box('iron', [2.9, .06, .06], [0, y, 0]);
  for (let i = 0; i < 24; i++) { const x = -1.38 + i * .12; m.box('iron', [.028, 1.2, .028], [x, .82, 0]); cone(m, 'iron', .03, .004, .1, [x, 1.42, 0], 4); }
  for (const x of [-.55, 0, .55]) m.torus('iron', .1, .012, [x, .8, 0], [0, 0, 0], Math.PI * 2, 4, 12);
  for (const x of [-1.46, 1.46]) { m.box('iron', [.09, 1.3, .09], [x, .87, 0]); m.sphere('gold', .06, [x, 1.55, 0], [1, 1, 1], 6); }
  return m;
}

function guardrail() {
  const m = new Model('guardrail', { steel: mat('#b9c0c6', .45, .7), post: mat('#8a9097', .5, .6), refl: mat('#e8871a', .5), bolt: mat('#6a7077', .5, .6) });
  m.box('steel', [4.0, .3, .03], [0, .62, .1]); m.box('steel', [4.0, .08, .05], [0, .74, .12]); m.box('steel', [4.0, .08, .05], [0, .5, .12]);
  for (const x of [-1.8, 0, 1.8]) { m.box('post', [.1, .8, .15], [x, .4, -.04]); m.box('post', [.1, .15, .15], [x, .62, .04]); for (const dx of [-.03, .03]) m.cyl('bolt', .02, .02, .04, [x + dx, .62, .14], 6, [HALF, 0, 0]); }
  for (const x of [-1.95, 1.95]) for (const y of [.55, .69]) m.cyl('bolt', .02, .02, .04, [x, y, .14], 6, [HALF, 0, 0]);
  for (const x of [-1.2, 1.2]) m.box('refl', [.1, .05, .02], [x, .62, .14]);
  return m;
}

function stoneChainPosts() {
  const m = new Model('stone_chain_posts', { stone: mat('#8f8b80', .92), stone2: mat('#7f7b70', .92), chain: mat('#2f3236', .45, .7) });
  const xs = [-1.35, -.45, .45, 1.35];
  xs.forEach((x, i) => { m.box(i % 2 ? 'stone' : 'stone2', [.28, .75, .28], [x, .375, 0]); frustum(m, i % 2 ? 'stone' : 'stone2', [.16, .16, .05, .05, .15], [x, .75, 0]); m.sphere('chain', .04, [x, .62, .15], [1, 1, 1], 5); });
  for (let s = 0; s < 3; s++) {
    const x0 = xs[s] + .15, x1 = xs[s + 1] - .15, N = 9;
    for (let k = 0; k < N; k++) {
      const t = (k + .5) / N, dy = -.14 * Math.PI * Math.cos(Math.PI * t) / (x1 - x0), a = Math.atan2(dy, 1);
      m.box('chain', [.09, .025, .025], [x0 + (x1 - x0) * t, .62 - .14 * Math.sin(Math.PI * t), .15], [(k % 2) * HALF, 0, a]);
    }
  }
  return m;
}

function trenchSection() {
  const m = new Model('trench_section', { earth: mat('#7a5f40', .97), plank: mat('#8a6a44', .88), plank2: mat('#6a4a2c', .88), bag: mat('#b9a77a', .95), bag2: mat('#a8966a', .95), duck: mat('#7a5a38', .9), floor: mat('#5a4630', .97) });
  m.box('floor', [4.0, .1, 2.0], [0, .05, 0]);
  const rnd = seeded(41);
  for (const s of [-1, 1]) {
    m.prism('earth', s > 0 ? [[-.35, 0], [.35, 0], [.2, .95], [-.35, .95]] : [[.35, 0], [-.35, 0], [-.2, .95], [.35, .95]], 4.0, [0, .1, s * .66], TURN);
    for (let i = 0; i < 20; i++) m.box(i % 2 ? 'plank' : 'plank2', [.19, .9, .05], [-1.9 + i * .2, .55, s * .285]);
    for (const x of [-1.9, -.95, 0, .95, 1.9]) m.box('plank2', [.1, 1.0, .1], [x, .6, s * .26]);
    for (let i = 0; i < 10; i++) m.box(i % 2 ? 'bag' : 'bag2', [.38, .17, .24], [-1.8 + i * .4, 1.135, s * .56], [0, (rnd() - .5) * .3, 0]);
    for (let i = 0; i < 9; i++) m.box(i % 2 ? 'bag2' : 'bag', [.38, .17, .24], [-1.6 + i * .4, 1.305, s * .56], [0, (rnd() - .5) * .3, 0]);
  }
  m.box('duck', [3.9, .04, .5], [0, .12, 0]); for (let i = 0; i < 10; i++) m.box('plank2', [.08, .05, .56], [-1.8 + i * .4, .14, 0]);
  return m;
}

function czechHedgehog() {
  const m = new Model('czech_hedgehog', { steel: mat('#4a4f55', .6, .5), rust: mat('#6a4a3a', .85, .3), plate: mat('#3a3d41', .6, .5) });
  const L = 1.4, up = .577, hz = .816, cy = .9;
  for (const cx of [-1.125, 1.125]) {
    const q = [];
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + (cx > 0 ? .5 : 0), d = [Math.sin(a) * hz, up, Math.cos(a) * hz], p0 = [cx - d[0] * L, cy - d[1] * L, -d[2] * L], p1 = [cx + d[0] * L, cy + d[1] * L, d[2] * L];
      bar(m, k % 2 ? 'steel' : 'rust', p0, p1, .13, .13); m.box('plate', [.22, .05, .22], [p0[0], p0[1] - .08, p0[2]]); m.box('plate', [.18, .05, .18], [p1[0], p1[1] + .06, p1[2]]);
      q.push([cx + d[0] * L * .55, cy + d[1] * L * .55, d[2] * L * .55]);
    }
    for (let k = 0; k < 3; k++) bar(m, 'plate', q[k], q[(k + 1) % 3], .05, .05);
    m.box('plate', [.3, .3, .3], [cx, cy, 0], [.6, .3, .2]);
  }
  return m;
}

function gabionWall() {
  const m = new Model('gabion_wall', { wire: mat('#6a7077', .5, .6), s1: mat('#9a948a', .95), s2: mat('#8a857a', .95), s3: mat('#a8a296', .95), s4: mat('#7a756b', .95), core: mat('#8f8a80', .95) });
  const rnd = seeded(33), stones = ['s1', 's2', 's3', 's4'];
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 3; i++) {
    const cx = -1.0 + i, y0 = layer * .75;
    m.box('core', [.96, .73, .86], [cx, y0 + .375, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.box('wire', [.04, .75, .04], [cx + sx * .5, y0 + .375, sz * .45]); for (const y of [0, .75]) { m.box('wire', [1.0, .04, .04], [cx, y0 + y, sz * .45]); m.box('wire', [.04, .04, .9], [cx + sx * .5, y0 + y, 0]); } }
    for (let k = 0; k < 10; k++) { const sx = cx - .38 + (k % 5) * .19 + (rnd() - .5) * .04, sy = y0 + .17 + Math.floor(k / 5) * .4 + (rnd() - .5) * .06; m.box(stones[k % 4], [.17 + rnd() * .04, .16 + rnd() * .05, .1], [sx, sy, .46], [(rnd() - .5) * .5, (rnd() - .5) * .5, (rnd() - .5) * .5]); }
  }
  return m;
}

function oilDrumWall() {
  const m = new Model('oil_drum_wall', { d1: mat('#8a3a2a', .7, .3), d2: mat('#2f4f7a', .7, .3), d3: mat('#3f6a4a', .7, .3), d4: mat('#c98a2a', .7, .3), d5: mat('#6a7077', .6, .4), ring: mat('#3a3d41', .6, .5) });
  const cols = ['d1', 'd2', 'd3', 'd4', 'd5', 'd2'], drum = (x, y, c) => { m.cyl(c, .3, .3, .75, [x, y, 0], 14, [HALF, 0, 0]); for (const z of [-.22, .22]) m.cyl('ring', .31, .31, .06, [x, y, z], 14, [HALF, 0, 0]); };
  for (let i = 0; i < 6; i++) drum(-1.55 + i * .62, .3, cols[i]);
  for (let i = 0; i < 5; i++) drum(-1.24 + i * .62, .814, cols[(i + 2) % 6]);
  return m;
}

function tableBarricade() {
  const m = new Model('table_barricade', { wood: mat('#8a6a44', .88), wood2: mat('#6a4a2c', .88), plank: mat('#a07a4a', .9), dark: mat('#3a2a1c', .9), seat: mat('#b08a5a', .88) });
  const table = (cx, w, h, yaw) => {
    const P = (u, y, z) => { const p = at(yaw, [u, y, z]); return [cx + p[0], p[1], p[2]]; };
    m.box('wood', [w, h, .08], P(0, h / 2, .1), [0, yaw, 0]);
    for (const s of [-1, 1]) for (const y of [.12, h - .12]) m.box('wood2', [.07, .07, .75], P(s * (w / 2 - .09), y, -.31), [0, yaw, 0]);
    for (const y of [.12, h - .12]) m.box('dark', [w - .3, .09, .04], P(0, y, -.5), [0, yaw, 0]);
    for (const s of [-1, 1]) m.box('dark', [.04, h - .3, .04], P(s * (w / 2 - .09), h / 2, -.6), [0, yaw, 0]);
  };
  table(-.85, 2.0, 1.15, .08); table(1.0, 1.6, 1.05, -.35);
  m.box('seat', [.46, .05, .46], [.35, .45, -.55]); m.box('seat', [.46, .5, .05], [.35, .73, -.78]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood2', [.05, .45, .05], [.35 + sx * .2, .225, -.55 + sz * .2]);
  m.box('wood2', [.46, .05, .05], [.35, .3, -.35]); m.box('wood2', [.46, .05, .05], [.35, .3, -.75]);
  bar(m, 'plank', [-1.6, 0, .55], [-.9, 1.0, .3], .22, .04); bar(m, 'plank', [1.6, 0, .4], [1.2, .9, .2], .2, .04);
  return m;
}
// ---------------------------------------------------------------- cliffs (flat bottom) and rocks

// A boulder whose flat bottom rests on y0.
const boulder = (m, material, r, [x, y0, z], options = {}) => { const sy = options.squash?.[1] ?? 1, floor = options.floor ?? -.5; return rock(m, material, { radius: r, seed: 1, rough: .14, detail: 1, floor, ...options }, [x, y0 - floor * r * sy, z], options.rotation); };

function waterfallCliff() {
  const m = new Model('waterfall_cliff', { rock: mat('#8a857a', .96), rock2: mat('#7a756b', .96), rock3: mat('#9a948a', .96), grass: mat('#6f9a45', .9), water: mat('#bfe0ee', .25, .1), foam: mat('#f4f9fb', .6), pool: mat('#4f93a8', .3, .2), earth: mat('#6a5236', .97), bush: mat('#4f8a3a', .85) });
  m.box('earth', [11.5, .4, 6.0], [0, .2, 0]);
  const strata = [[11.0, 2.2, 4.0, 0, 1.5, -1.0, 'rock'], [10.2, 2.0, 3.2, -.3, 3.6, -1.4, 'rock2'], [8.6, 1.8, 2.6, -.6, 5.5, -1.7, 'rock3'], [6.8, 1.6, 2.2, .4, 7.2, -1.9, 'rock2'], [4.8, 1.4, 1.8, 1.4, 8.7, -2.1, 'rock']];
  strata.forEach(([w, h, d, x, y, z, c], i) => {
    m.box(c, [w, h, d], [x, y, z]);
    const next = strata[i + 1], front = z + d / 2, nf = next ? next[5] + next[2] / 2 : null;
    if (next) m.box('grass', [w - .3, .12, front - nf], [x, y + h / 2 + .06, (front + nf) / 2]); else m.box('grass', [w - .2, .12, d - .2], [x, y + h / 2 + .06, z]);
    for (const k of [-.3, .3]) m.box('rock3', [w + .04, .1, d + .04], [x, y + k * h * .9 / 1, z]);
  });
  m.box('water', [1.3, .1, 1.4], [-1.2, 8.05, -1.5]);
  [[1.3, 1.65, 7.2, -.65], [1.5, 1.85, 5.5, -.25], [1.7, 2.05, 3.6, .35], [1.9, 2.25, 1.5, 1.15]].forEach(([w, h, y, z]) => { m.box('water', [w, h, .3], [-1.2, y, z]); m.box('foam', [w * .9, .16, .4], [-1.2, y - h / 2 + .1, z + .05]); });
  m.box('pool', [5.2, .08, 3.6], [-1.2, .44, 1.2]);
  for (const [x, z, r] of [[-1.2, 1.5, .7], [-.5, 1.9, .5], [-1.9, 1.9, .5], [-1.2, 2.3, .4], [-2.4, 1.3, .3]]) m.sphere('foam', r, [x, .5, z], [1, .35, 1], 7);
  [[4.6, .7, 1.6, 'rock3'], [-4.8, .3, 1.4, 'rock'], [5.1, -1.2, 1.4, 'rock2']].forEach(([x, z, r, c], i) => boulder(m, c, r, [x, .4, z], { squash: [1.2, .9, 1], seed: 2 + i, detail: 2 }));
  boulder(m, 'rock3', 1.3, [4.3, 4.6, -1.0], { squash: [1.1, .9, 1], seed: 6 }); boulder(m, 'rock', 1.1, [-4.2, 4.6, -1.4], { squash: [1.2, .8, 1], seed: 7 });
  [[-3.6, 1.6], [-3.4, 2.6], [-2.4, 3.0], [1.2, 2.7], [.2, 3.0], [1.4, 1.5]].forEach(([x, z], i) => boulder(m, i % 2 ? 'rock2' : 'rock', .5, [x, .4, z], { seed: 10 + i }));
  for (const [x, y, z] of [[3.0, 9.6, -2.1], [-3.6, 4.9, -.2], [3.8, 2.8, 0], [-2.0, 6.7, -1.2]]) m.sphere('bush', .5, [x, y, z], [1, .8, 1], 6);
  return m;
}

function seaCaveCliff() {
  const m = new Model('sea_cave_cliff', { rock: mat('#8f8a80', .96), rock2: mat('#7d786e', .96), rock3: mat('#a09a8e', .96), dark: mat('#12161a', .95), sea: mat('#3f8aa0', .25, .2), foam: mat('#f4f9fb', .6), sand: mat('#b9a77a', .97), grass: mat('#6f8a45', .9), wet: mat('#5a5a52', .96) });
  m.box('sand', [13.0, .4, 6.5], [0, .2, 0]);
  m.box('rock', [4.5, 7.4, 5.0], [-4.25, 4.1, -.7]); m.box('rock2', [4.5, 6.6, 5.0], [4.25, 3.7, -.7]); m.box('rock3', [4.0, 3.6, 5.0], [0, 6.0, -.7]);
  for (const [x, w, top] of [[-4.25, 4.5, 7.8], [4.25, 4.5, 7.0], [0, 4.0, 7.8]]) { m.box('grass', [w - .2, .14, 4.8], [x, top + .07, -.7]); for (const y of [2.2, 3.8, 5.4]) if (y < top - .5) m.box('wet', [w + .04, .1, 5.04], [x, y, -.7]); }
  arch(m, 'rock3', [0, 2.6, 1.8], 1.7, .3, .5); for (const s of [-1, 1]) m.box('rock3', [.6, 2.2, .5], [s * 1.7, 1.5, 1.8]);
  m.box('dark', [4.0, 3.8, 4.4], [0, 2.3, -.4]); m.box('sea', [3.8, .06, 4.2], [0, .43, -.2]);
  const rnd = seeded(44);
  for (let i = 0; i < 8; i++) m.cyl('rock3', .18, .02, .5 + rnd() * .5, [-1.5 + i * .43, 4.0 - .3, -1.4 + rnd() * 2.4], 6);
  m.box('foam', [12.6, .12, .3], [0, .46, 2.5]); m.box('wet', [13.0, .4, .12], [0, .7, 1.9]);
  boulder(m, 'rock', 1.2, [5.3, .4, 2.2], { squash: [1, 1.3, 1], seed: 12, detail: 2 }); boulder(m, 'rock2', .8, [-5.2, .4, 2.5], { squash: [1, 1.2, 1], seed: 13 }); boulder(m, 'rock3', .6, [2.6, .4, 2.6], { seed: 14 });
  boulder(m, 'rock2', .7, [-2.8, .4, 2.4], { seed: 15 }); boulder(m, 'rock', .5, [3.7, .4, 2.9], { seed: 16 });
  [[-4.9, 7.6, 1.5, 1.3, 'rock'], [-2.9, 7.7, 1.0, 1.1, 'rock3'], [-4.2, 7.6, -2.6, 1.3, 'rock2'], [5.0, 6.8, 1.4, 1.4, 'rock2'], [2.4, 7.6, .8, 1.1, 'rock3'], [3.6, 6.8, -2.7, 1.2, 'rock'], [-5.5, 1.2, 1.0, .85, 'rock2'], [5.5, 2.4, 1.3, .85, 'rock3'], [-5.5, 4.6, 1.4, .85, 'rock'], [5.5, 5.0, 1.6, .8, 'rock2']].forEach(([x, y, z, r, c], i) => boulder(m, c, r, [x, y, z], { seed: 100 + i, detail: 2, squash: [1.2, .8, 1.1] }));
  return m;
}

function terracedCliff() {
  const m = new Model('terraced_cliff', { rock: mat('#9a9486', .96), rock2: mat('#8a8578', .96), rock3: mat('#a8a294', .96), grass: mat('#6f9a45', .9), grass2: mat('#7aa850', .9), stone: mat('#a8a294', .95), bush: mat('#4f8a3a', .85), dark: mat('#6a665e', .96) });
  m.box('rock2', [13.5, .4, 8.0], [0, .2, 0]);
  const tiers = [[13.4, 8.0, 0, 0, 'rock'], [11.8, 6.2, .4, -.9, 'rock2'], [10.0, 4.4, -.3, -1.8, 'rock3'], [8.0, 2.6, .3, -2.7, 'rock']];
  tiers.forEach(([w, d, x, z, c], i) => {
    const y = .4 + i * 1.9;
    m.box(c, [w, 1.9, d], [x, y + .95, z]);
    const front = z + d / 2, nf = tiers[i + 1] ? tiers[i + 1][3] + tiers[i + 1][1] / 2 : null;
    if (nf !== null) m.box(i % 2 ? 'grass2' : 'grass', [w - .3, .14, front - nf - .2], [x, y + 1.97, (front + nf) / 2 - .1]); else m.box('grass', [w - .3, .14, d - .3], [x, y + 1.97, z]);
    for (const k of [.45, 1.2, 1.65]) m.box('dark', [w + .04, .08, d + .04], [x, y + k, z]);
  });
  m.stairs('stone', { width: 1.3, steps: 4, rise: .47, run: .45 }, [5.0, 2.3, 2.2]); m.stairs('stone', { width: 1.3, steps: 4, rise: .47, run: .45 }, [-4.5, 4.2, .4]); m.stairs('stone', { width: 1.3, steps: 4, rise: .47, run: .45 }, [4.0, 6.1, -1.4]);
  const rnd = seeded(45);
  for (let i = 0; i < 12; i++) { const t = i % 4, [w, d, x, z] = tiers[t], front = z + d / 2, bx = x + (rnd() - .5) * (w - 1.5); boulder(m, i % 3 ? 'rock3' : 'rock', .45 + rnd() * .3, [bx, .4 + t * 1.9, front + .1], { seed: 20 + i }); }
  for (const [x, y, z] of [[-4.5, 2.7, 3.0], [-1.5, 4.6, 1.0], [2.5, 4.6, 1.2], [-3.0, 6.5, -.6], [-1.0, 8.4, -3.0], [2.0, 8.4, -2.2]]) m.sphere('bush', .5, [x, y, z], [1, .8, 1], 6);
  return m;
}

function redMesa() {
  const m = new Model('red_mesa', { red: mat('#b5532f', .95), orange: mat('#c9743a', .95), cream: mat('#d9b080', .95), dark: mat('#8a3a24', .95), talus: mat('#c9916a', .96), cap: mat('#7a4a30', .95), sand: mat('#d2b48a', .97), scrub: mat('#7a8a4a', .9) });
  m.box('sand', [13.5, .4, 9.0], [0, .2, 0]);
  const bx = 1.2;
  frustum(m, 'talus', [5.6, 4.4, 4.7, 3.5, 3.0], [bx, .4, 0]);
  const layers = [['red', 4.5, 3.3, 4.4, 3.2, 1.6], ['cream', 4.1, 3.0, 4.0, 2.95, 1.4], ['orange', 4.4, 3.2, 4.3, 3.15, 1.9], ['dark', 4.15, 3.05, 4.05, 3.0, 1.5], ['red', 4.3, 3.1, 4.2, 3.05, 1.4]];
  let y = 3.4; for (const [c, a, b, d, e, h] of layers) { frustum(m, c, [a, b, d, e, h], [bx, y, 0]); y += h; }
  m.box('cap', [8.0, .4, 6.0], [bx, y + .2, 0]);
  for (const gx of [-2.9, -1.0, .9, 2.8]) m.box('dark', [.22, 7.2, .1], [bx + gx, 7.0, 3.25]);
  frustum(m, 'talus', [2.6, 2.4, 1.9, 1.7, 1.6], [-4.2, .4, 1.2]); let y2 = 2.0;
  for (const [c, h] of [['orange', 1.2], ['cream', 1.0], ['red', 1.3]]) { frustum(m, c, [1.9, 1.7, 1.8, 1.6, h], [-4.2, y2, 1.2]); y2 += h; } m.box('cap', [3.4, .3, 3.0], [-4.2, y2 + .15, 1.2]);
  [[5.2, 3.2, 1.0], [-1.8, 3.6, .9], [2.8, 3.8, 1.1], [-2.6, 1.4, .8], [5.4, -1.8, .9], [.6, 3.9, .7], [-.8, 4.1, .5], [3.6, 4.0, .6], [5.0, 2.0, .6], [-3.8, 3.8, .55]].forEach(([x, z, r], i) => boulder(m, i % 3 ? 'dark' : i % 2 ? 'red' : 'talus', r, [x, .4, z], { seed: 30 + i, detail: 2, squash: [1, .9, 1] }));
  for (const [x, z] of [[3.8, 2.6], [-.5, 3.0], [-3.0, 2.8], [5.6, .4]]) m.sphere('scrub', .4, [x, .7, z], [1, .7, 1], 6);
  return m;
}

function splitBoulder() {
  const m = new Model('split_boulder', { rock: mat('#8f8a80', .96), rock2: mat('#7d786e', .96), dark: mat('#1c1f22', .96), moss: mat('#5a7a3a', .9), chip: mat('#a09a8e', .96) });
  rock(m, 'rock', { radius: 1.3, seed: 3, squash: [.9, 1.3, 1.0], rough: .12, detail: 2, floor: -.6 }, [-.75, .6 * 1.3 * 1.3, 0], [0, 0, .09]);
  rock(m, 'rock2', { radius: 1.3, seed: 9, squash: [.9, 1.25, .95], rough: .12, detail: 2, floor: -.6 }, [.75, .6 * 1.3 * 1.25, .05], [0, 0, -.09]);
  m.box('dark', [.14, 2.3, 1.9], [0, 1.15, .02]);
  [[.2, 1.0, .35], [-.2, .9, .4], [.6, .5, .5]].forEach(([x, z, r], i) => boulder(m, 'chip', r * .6, [x, 0, z + 1.5], { seed: 50 + i }));
  for (const [x, z] of [[-.2, .6], [.2, -.4]]) m.sphere('moss', .3, [x, .12, z], [1, .35, 1], 6);
  return m;
}

function petroglyphRock() {
  const m = new Model('petroglyph_rock', { rock: mat('#9a8f80', .96), face: mat('#a89c8a', .95), carve: mat('#5a4e42', .95), chip: mat('#8a7f70', .96) });
  rock(m, 'rock', { radius: 1.45, seed: 4, squash: [.83, 1.1, .42], rough: .1, detail: 2, floor: -.6 }, [0, .6 * 1.45 * 1.1, 0]);
  m.box('face', [1.5, 1.7, .12], [0, 1.3, .58]);
  const z = .66, ln = (x0, y0, x1, y1, w = .045) => m.box('carve', [Math.hypot(x1 - x0, y1 - y0), w, .03], [(x0 + x1) / 2, (y0 + y1) / 2, z], [0, 0, Math.atan2(y1 - y0, x1 - x0)]);
  m.cyl('carve', .07, .07, .03, [-.4, 1.82, z], 8, [HALF, 0, 0]); ln(-.4, 1.74, -.4, 1.3); ln(-.62, 1.78, -.4, 1.6); ln(-.4, 1.6, -.18, 1.78); ln(-.4, 1.3, -.52, .95); ln(-.4, 1.3, -.28, .95);
  ln(.0, 1.0, .5, 1.0, .06); for (const x of [.04, .14, .4, .48]) ln(x, 1.0, x - .02, .72); ln(.5, 1.0, .58, 1.25); ln(.58, 1.25, .68, 1.22); ln(.58, 1.25, .55, 1.45); ln(.55, 1.45, .49, 1.55); ln(.55, 1.45, .63, 1.53);
  m.torus('carve', .17, .018, [.38, 1.72, z], [0, 0, 0], Math.PI * 2, 4, 14); m.torus('carve', .09, .018, [.38, 1.72, z], [0, 0, 0], Math.PI * 2, 4, 12);
  m.torus('carve', .12, .018, [-.42, .68, z], [0, 0, 0], Math.PI * 2, 4, 14); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ln(-.42 + Math.sin(a) * .17, .68 + Math.cos(a) * .17, -.42 + Math.sin(a) * .26, .68 + Math.cos(a) * .26); }
  for (let k = 0; k < 5; k++) ln(-.1 + k * .16, k % 2 ? .52 : .66, -.1 + (k + 1) * .16, k % 2 ? .66 : .52);
  [[.9, .5, .3], [-1.0, .4, .25]].forEach(([x, zz, r], i) => boulder(m, 'chip', r, [x, 0, zz + .3], { seed: 60 + i }));
  return m;
}

function hotSpringRocks() {
  const m = new Model('hot_spring_rocks', { rock: mat('#7a756b', .96), rock2: mat('#8a857a', .96), rock3: mat('#6a665e', .96), water: mat('#bfe6e4', .25, .15), crust: mat('#d8d29a', .95), steam: mat('#eef0f2', .9), dirt: mat('#6a5a42', .97), wood: mat('#8a6a44', .88), moss: mat('#5a7a3a', .9) });
  m.add('dirt', new THREE.CylinderGeometry(2.1, 2.1, .3, 24), [0, .15, 0], [0, 0, 0], [1.0, 1, .85]);
  m.add('water', new THREE.CylinderGeometry(1.5, 1.5, .1, 24), [0, .36, .05], [0, 0, 0], [1.3, 1, .95]);
  const rnd = seeded(46);
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + .3, r = 1.0 + rnd() * .35; boulder(m, ['rock', 'rock2', 'rock3'][i % 3], .38 + rnd() * .25, [Math.sin(a) * (2.15 + (r - 1) * .5), .3, Math.cos(a) * (1.7 + (r - 1) * .4)], { seed: 70 + i, squash: [1, .9, 1] }); }
  boulder(m, 'rock', 1.1, [-.4, .3, -1.3], { seed: 90, detail: 2, squash: [1.4, 1.1, .9] }); boulder(m, 'rock2', .8, [1.2, .3, -1.2], { seed: 91, detail: 2 });
  for (const [x, z] of [[-1.5, .8], [1.6, .6], [.4, 1.5], [-.9, -.9]]) m.box('crust', [.5, .04, .3], [x, .43, z], [0, x, 0]);
  for (const [x, y, z, r] of [[.2, 1.2, .1, .35], [.0, 1.65, .0, .42], [.3, 2.15, -.1, .45], [-.3, 2.55, .1, .35]]) m.sphere('steam', r, [x, y, z], [1, .8, 1], 7);
  m.cyl('wood', .18, .15, .2, [1.5, .75, 1.0], 8); m.sphere('moss', .3, [-1.7, .55, -.6], [1, .4, 1], 6);
  return m;
}

function mushroomRock() {
  const m = new Model('mushroom_rock', { s1: mat('#c9a66a', .97), s2: mat('#d6b478', .97), s3: mat('#b8935a', .97), s4: mat('#c9a66a', .97), band: mat('#9a7a4a', .96), rub: mat('#b8a07a', .97) });
  const prof = [[1.3, 0], [1.1, .6], [.78, 1.4], [.62, 2.1], [.65, 2.6], [.9, 3.0], [1.35, 3.35], [1.62, 3.65], [1.5, 3.95], [.8, 4.2]];
  [[0, 4, 's1'], [4, 9, 's3']].forEach(([i, j, c]) => { const p = prof.slice(i, j + 1); m.lathe(c, [[0, p[0][1]], ...p, [0, p[p.length - 1][1]]], [0, 0, 0], 22); });
  const rAt = y => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) { const [r0, y0] = prof[i - 1], [r1, y1] = prof[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return .8; };
  for (const y of [.5, .9, 1.35, 1.8, 2.3, 2.75, 3.1, 3.55, 3.85]) m.cyl(y > 2.5 ? 'band' : 's2', rAt(y) + .025, rAt(y) + .025, .06, [0, y, 0], 22);
  [[1.9, .6, .45], [-1.8, -.5, .4], [.5, 1.9, .35], [-.9, -1.8, .38], [1.5, -1.5, .3], [-1.6, 1.4, .32]].forEach(([x, z, r], i) => boulder(m, 'rub', r, [x, 0, z], { seed: 80 + i, detail: 2 }));
  return m;
}
// ---------------------------------------------------------------- props

function kamadoStove() {
  const m = new Model('kamado_stove', { clay: mat('#b89a76', .95), clay2: mat('#a58763', .95), stone: mat('#8a867c', .95), soot: mat('#2a2b2e', .9), pot: mat('#2c2e31', .55, .5), lid: mat('#8a6a44', .85), ember: mat('#ff7a1f', .5, 0, { emissive: '#ff5a00' }), log: mat('#5a3d24', .9), cut: mat('#c9a77a', .9) });
  m.box('stone', [1.4, .12, .98], [0, .06, 0]); m.box('clay', [1.3, .8, .9], [0, .52, 0]); m.box('clay2', [1.34, .06, .94], [0, .95, 0]);
  m.cyl('pot', .42, .42, .05, [-.3, 1.005, 0], 18); m.cyl('pot', .33, .33, .3, [-.3, 1.18, 0], 18); m.cyl('lid', .34, .34, .06, [-.3, 1.36, 0], 18); m.sphere('lid', .05, [-.3, 1.43, 0], [1, 1, 1], 8);
  m.cyl('pot', .3, .3, .05, [.38, 1.005, .02], 16); m.cyl('pot', .22, .22, .22, [.38, 1.14, .02], 16); m.cyl('lid', .23, .23, .05, [.38, 1.275, .02], 16);
  m.cyl('soot', .09, .09, .52, [.52, 1.24, -.3], 10);
  m.box('soot', [.5, .3, .05], [0, .32, .465]); const semi = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; semi.push([Math.cos(a) * .25, Math.sin(a) * .25]); }
  m.prism('soot', semi, .05, [0, .47, .465]); m.box('ember', [.4, .03, .12], [0, .15, .5]); for (const x of [-.1, .08]) m.box('ember', [.1, .06, .1], [x, .2, .5]);
  for (const [x, z, y] of [[-.55, .62, .1], [-.48, .66, .17], [.55, .64, .1]]) m.cyl('log', .045, .045, .42, [x, y, z], 8, [0, 0, HALF]);
  m.cyl('cut', .045, .045, .02, [-.34, .1, .62], 8, [0, 0, HALF]);
  return m;
}

function sewingMachine() {
  const m = new Model('sewing_machine', { iron: mat('#1f2124', .45, .6), gold: mat('#b08a3c', .4, .7), wood: mat('#8a6a44', .85), steel: mat('#b9c0c6', .35, .8), belt: mat('#3a2a1c', .9), thread: mat('#c0392b', .8) });
  m.box('wood', [.92, .04, .5], [0, .68, 0]);
  for (const s of [-1, 1]) { const x = s * .38; m.box('iron', [.04, .04, .42], [x, .03, 0]); for (const z of [-.17, .17]) m.box('iron', [.04, .62, .04], [x, .35, z]); m.box('iron', [.04, .06, .4], [x, .64, 0]); m.box('iron', [.04, .04, .34], [x, .3, 0]); }
  m.box('iron', [.74, .03, .26], [0, .16, 0]); m.cyl('iron', .2, .2, .03, [.44, .34, .05], 16, [0, 0, HALF]);
  for (let k = 0; k < 6; k++) { const a = k * 1.047; bar(m, 'iron', [.44, .34, .05], [.44, .34 + Math.cos(a) * .18, .05 + Math.sin(a) * .18], .015, .015); }
  bar(m, 'iron', [.1, .17, 0], [.44, .4, .12], .02, .02); bar(m, 'belt', [.44, .54, .05], [.27, .94, .09], .02, .02);
  m.box('iron', [.5, .04, .22], [-.05, .72, 0]); m.box('iron', [.1, .17, .14], [.17, .805, 0]); m.box('iron', [.46, .1, .14], [-.03, .94, 0]); m.box('iron', [.1, .16, .14], [-.23, .88, 0]); m.box('gold', [.3, .02, .145], [-.03, .94, 0]);
  m.cyl('steel', .008, .008, .1, [-.23, .8, 0], 6); m.box('steel', [.04, .02, .03], [-.23, .745, 0]); m.cyl('iron', .07, .07, .03, [.27, .94, .09], 14, [0, 0, HALF]); m.cyl('gold', .02, .02, .04, [.29, .94, .09], 8, [0, 0, HALF]);
  m.cyl('steel', .008, .008, .08, [0, 1.03, 0], 6); m.cyl('thread', .03, .03, .05, [0, 1.06, 0], 10);
  return m;
}

function metalLathe() {
  const m = new Model('metal_lathe', { body: mat('#4a5d6a', .55, .4), steel: mat('#b9c0c6', .35, .8), dark: mat('#1f2124', .5, .5), red: mat('#c0392b', .6), cab: mat('#3f4a52', .6, .4) });
  for (const x of [-.7, .7]) m.box('cab', [.5, .8, .5], [x, .4, 0]);
  m.box('body', [1.9, .14, .42], [0, .87, 0]); m.box('steel', [1.8, .03, .34], [0, .955, 0]); m.box('body', [.5, .36, .4], [-.7, 1.12, 0]); m.box('dark', [.16, .34, .36], [-1.0, 1.1, 0]);
  m.cyl('steel', .12, .12, .14, [-.37, 1.12, 0], 16, [0, 0, HALF]); for (let k = 0; k < 3; k++) { const a = k * 2.094; m.box('dark', [.05, .07, .04], [-.3, 1.12 + Math.cos(a) * .1, Math.sin(a) * .1], [a, 0, 0]); }
  m.box('body', [.4, .16, .4], [-.1, 1.02, 0]); m.box('body', [.4, .2, .05], [-.1, .92, .22]); m.box('steel', [.3, .05, .3], [-.1, 1.12, 0]); m.cyl('steel', .04, .04, .1, [-.1, 1.2, 0], 8); m.box('steel', [.02, .02, .14], [-.1, 1.24, .08]);
  m.cyl('dark', .08, .08, .04, [-.1, .92, .27], 14, [HALF, 0, 0]); m.cyl('red', .015, .015, .08, [-.1, .98, .3], 6);
  m.box('body', [.3, .28, .32], [.62, 1.08, 0]); m.cyl('steel', .04, .04, .3, [.4, 1.12, 0], 10, [0, 0, HALF]); m.cyl('dark', .07, .07, .03, [.79, 1.12, 0], 12, [0, 0, HALF]); m.cyl('red', .015, .015, .08, [.82, 1.12, .05], 6);
  m.cyl('steel', .02, .02, 1.7, [0, .84, .24], 8, [0, 0, HALF]); m.cyl('steel', .015, .015, 1.7, [0, .84, .19], 8, [0, 0, HALF]);
  return m;
}

function wheelchair() {
  const m = new Model('wheelchair', { frame: mat('#8a9097', .4, .7), seat: mat('#2f4f7a', .85), tyre: mat('#1f2124', .85), rim: mat('#b9c0c6', .35, .8), grip: mat('#1f2124', .8) });
  m.box('seat', [.46, .05, .44], [0, .5, .02]); m.box('seat', [.44, .38, .04], [0, .75, -.2]);
  for (const s of [-1, 1]) {
    const x = s * .26;
    m.box('frame', [.04, .04, .36], [x, .72, 0]); for (const z of [.14, -.15]) m.box('frame', [.03, .2, .03], [x, .62, z]); m.box('frame', [.03, .03, .46], [x, .46, 0]);
    bar(m, 'frame', [x, .46, -.2], [x, .95, -.25], .03, .03); m.cyl('grip', .02, .02, .12, [x, .95, -.3], 8, [HALF, 0, 0]);
    bar(m, 'frame', [x, .46, .22], [x, .17, .36], .03, .03); bar(m, 'frame', [x, .4, .26], [x * .85, .17, .5], .025, .025); m.box('frame', [.12, .02, .14], [x * .85, .15, .52]);
    m.cyl('tyre', .08, .08, .03, [x, .08, .36], 10, [0, 0, HALF]);
    const wx = s * .31; m.cyl('tyre', .3, .3, .04, [wx, .3, -.1], 16, [0, 0, HALF]); m.cyl('frame', .04, .04, .06, [wx, .3, -.1], 8, [0, 0, HALF]); m.torus('rim', .26, .008, [s * .35, .3, -.1], [0, HALF, 0], Math.PI * 2, 4, 16);
    for (let k = 0; k < 4; k++) m.box('rim', [.012, .54, .012], [wx, .3, -.1], [k * .785, 0, 0]);
    bar(m, 'frame', [x, .46, -.15], [wx, .3, -.1], .025, .025);
  }
  return m;
}

function stretcher() {
  const m = new Model('stretcher', { mattress: mat('#8fb8c4', .85), sheet: mat('#f1f1ee', .9), frame: mat('#b9c0c6', .4, .7), wheel: mat('#1f2124', .85), rail: mat('#9aa3aa', .4, .7) });
  for (const s of [-1, 1]) { m.box('frame', [.05, .05, 1.9], [s * .28, .52, 0]); for (const z of [-.75, .75]) { m.box('frame', [.05, .34, .05], [s * .26, .35, z]); m.cyl('wheel', .08, .08, .04, [s * .28, .08, z], 10, [0, 0, HALF]); m.box('rail', [.03, .1, .06], [s * .28, .15, z]); } m.box('frame', [.04, .04, 1.5], [s * .26, .2, 0]); }
  for (const z of [-.8, 0, .8]) m.box('frame', [.56, .04, .05], [0, .52, z]); for (const z of [-.75, .75]) m.box('frame', [.52, .04, .05], [0, .2, z]);
  m.box('mattress', [.6, .1, 1.85], [0, .6, 0]); m.box('sheet', [.6, .03, 1.2], [0, .665, .3]); m.box('sheet', [.4, .07, .28], [0, .7, -.7]);
  for (const s of [-1, 1]) { for (const z of [-.5, 0, .5]) m.box('rail', [.02, .26, .02], [s * .31, .75, z]); m.box('rail', [.03, .03, 1.1], [s * .31, .88, 0]); }
  m.cyl('rail', .015, .015, .5, [.25, .8, -.9], 6);
  return m;
}

function microscope() {
  const m = new Model('microscope', { black: mat('#1f2124', .4, .5), brass: mat('#b08a3c', .4, .7), steel: mat('#b9c0c6', .35, .8), wood: mat('#8a6a44', .85), wood2: mat('#6a4a2c', .85), glass: mat('#cfe0e8', .3) });
  m.box('wood', [.5, .1, .35], [0, .05, 0]); m.box('wood2', [.14, .04, .2], [-.18, .12, 0]); for (let k = 0; k < 4; k++) m.box('glass', [.02, .002, .08], [-.18 + (k - 1.5) * .03, .142, 0]);
  m.box('black', [.16, .03, .26], [.04, .115, -.02]); limb(m, 'black', [.04, .13, -.09], [.04, .27, -.1], .03, .026); limb(m, 'black', [.04, .27, -.1], [.0, .21, .0], .028, .02, 8);
  limb(m, 'black', [0, .19, .02], [0, .4, -.07], .03, .028, 10); limb(m, 'steel', [0, .4, -.07], [0, .46, -.09], .02, .018, 8);
  m.cyl('black', .04, .04, .025, [0, .2, .02], 12); for (const [x, z] of [[-.025, .0], [.025, .0], [0, .04]]) m.cyl('steel', .012, .01, .045, [x, .17, .02 + z], 6);
  m.box('black', [.14, .015, .12], [0, .16, .02]); m.box('glass', [.05, .004, .02], [0, .17, .02]); m.sphere('brass', .03, [0, .135, .02], [1, .6, 1], 8); m.cyl('black', .008, .008, .04, [0, .14, .0], 6);
  for (const s of [-1, 1]) m.cyl('brass', .028, .028, .02, [s * .055, .2, -.09], 10, [0, 0, HALF]);
  m.cyl('steel', .006, .006, .12, [.05, .22, -.1], 6, [0, 0, HALF]); m.sphere('brass', .015, [.09, .22, -.1], [1, 1, 1], 6);
  return m;
}

function stoneMill() {
  const m = new Model('stone_mill', { wood: mat('#8a6a44', .88), stone: mat('#9a968c', .95), stone2: mat('#8a867c', .95), dark: mat('#2a2b2e', .9), flour: mat('#f1ece0', .95), peg: mat('#6a4a2c', .9) });
  m.cyl('wood', .38, .4, .3, [0, .15, 0], 16); m.cyl('stone2', .39, .39, .15, [0, .375, 0], 20); m.cyl('stone', .36, .37, .17, [0, .535, 0], 20); m.cyl('stone2', .3, .3, .03, [0, .635, 0], 20);
  for (let k = 0; k < 12; k++) { const a = k / 12 * 6.28; m.box('stone2', [.02, .15, .03], [Math.sin(a) * .365, .535, Math.cos(a) * .365], [0, a, 0]); }
  m.cyl('dark', .05, .05, .02, [0, .65, .1], 10); m.cyl('peg', .02, .02, .14, [.3, .66, 0], 8); bar(m, 'peg', [.3, .74, 0], [.3, .74, -.38], .03, .03);
  m.box('stone2', [.1, .04, .12], [0, .39, .45]); m.sphere('flour', .09, [0, .25, .52], [1.2, .5, 1], 8); m.box('stone2', [.12, .03, .14], [0, .32, .5]);
  for (let k = 0; k < 3; k++) m.cyl('wood', .03, .03, .1, [Math.sin(k * 2.1) * .4, .05, Math.cos(k * 2.1) * .4], 6);
  return m;
}

function beehiveBoxes() {
  const m = new Model('beehive_boxes', { white: mat('#f1f1ee', .85), blue: mat('#bcd6e6', .85), yellow: mat('#f0e0a0', .85), wood: mat('#8a6a44', .9), roof: mat('#9aa3aa', .45, .6), dark: mat('#1f2124', .8), board: mat('#d8d0b8', .9) });
  [-.52, .52].forEach((x, i) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood', [.04, .28, .04], [x + sx * .22, .14, sz * .18]);
    m.box('wood', [.54, .04, .44], [x, .3, 0]); m.box('board', [.5, .03, .5], [x, .335, .04]);
    ['white', 'blue', 'yellow'].forEach((c, k) => { m.box(i ? c : ['yellow', 'white', 'blue'][k], [.46, .22, .38], [x, .37 + .11 + k * .22, 0]); m.box('dark', [.1, .02, .005], [x, .37 + .11 + k * .22, .192]); });
    m.box('white', [.5, .04, .42], [x, 1.07, 0]); m.box('roof', [.54, .03, .46], [x, 1.1, 0]);
    m.box('dark', [.3, .025, .02], [x, .345, .205]);
  });
  m.cyl('roof', .05, .06, .12, [0, .06, .22], 8);
  return m;
}

function koto() {
  const m = new Model('koto', { wood: mat('#7a4a2c', .75), wood2: mat('#5a3320', .8), ivory: mat('#efe6d0', .6), string: mat('#f4f1e6', .5), bridge: mat('#efe6d0', .6), gold: mat('#c9a43a', .4, .7), foot: mat('#3a2418', .85) });
  const pts = []; for (let k = 0; k <= 10; k++) { const x = .2 - .4 * k / 10; pts.push([x, .06 + .08 * (1 - (x / .2) ** 2)]); }
  m.prism('wood', [[-.2, 0], [.2, 0], ...pts], 1.85, [0, .12, 0]);
  for (const z of [-.8, .8]) m.box('foot', [.34, .12, .08], [0, .06, z]);
  m.box('ivory', [.42, .02, .05], [0, .275, -.9]); m.box('ivory', [.42, .02, .05], [0, .275, .9]); m.box('wood2', [.4, .016, .1], [0, .274, -.8]); m.box('gold', [.05, .02, .05], [-.12, .29, .9]);
  for (let k = 0; k < 13; k++) { const x = -.16 + k * .0267; m.box('string', [.005, .005, 1.62], [x, .345, 0]); m.box('bridge', [.024, .075, .026], [x, .305, -.55 + k * .09]); }
  return m;
}

function pipeOrgan() {
  const m = new Model('pipe_organ', { wood: mat('#6a4a2c', .85), wood2: mat('#4a3220', .85), gold: mat('#c9a43a', .3, .8), silver: mat('#c5ccd2', .3, .8), dark: mat('#1e1f21', .8), white: mat('#f1ede4', .7), black: mat('#1a1a1c', .6), seat: mat('#7a2f2a', .85) });
  m.box('wood', [3.0, 1.0, .9], [0, .5, 0]); m.box('wood2', [3.1, .1, 1.0], [0, 1.05, 0]);
  const pipe = (x, h, c) => { const r = .045 + .02 * h / 2.4; m.cyl(c, r, r, h - .12, [x, 1.1 + .12 + (h - .12) / 2, 0], 8); cone(m, c, .01, r, .12, [x, 1.1, 0], 8); m.box('dark', [r * 1.2, .06, .02], [x, 1.1 + .25, r + .005]); };
  [-1.45, -1.28, -1.11, -.94, -.77].forEach((x, i) => pipe(x, [1.4, 1.6, 1.8, 2.0, 2.2][i], 'silver')); [.77, .94, 1.11, 1.28, 1.45].forEach((x, i) => pipe(x, [2.2, 2.0, 1.8, 1.6, 1.4][i], 'silver'));
  [-.4, -.2, 0, .2, .4].forEach((x, i) => pipe(x, [2.2, 2.4, 2.4, 2.4, 2.2][i], 'gold'));
  for (const [x0, x1, y] of [[-1.5, -.7, 2.5], [-.5, .5, 3.45], [.7, 1.5, 2.5]]) m.box('wood2', [x1 - x0, .1, .14], [(x0 + x1) / 2, y, 0]);
  m.box('wood', [1.6, .7, .5], [0, .35, .65]); m.box('wood2', [1.4, .06, .38], [0, .73, .9]); m.box('white', [1.3, .03, .3], [0, .775, .92]);
  for (let k = 0; k < 10; k++) m.box('black', [.03, .02, .14], [-.55 + k * .123, .8, .86]);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) m.cyl('white', .025, .025, .08, [s * (.65 + k * .1), .55, .92], 8, [HALF, 0, 0]);
  m.box('wood2', [.6, .3, .03], [0, 1.08, .78], [-.3, 0, 0]);
  m.box('seat', [.9, .08, .4], [0, .5, 1.35]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood2', [.05, .46, .05], [sx * .4, .23, 1.35 + sz * .15]);
  return m;
}
function bonOdoriYagura() {
  const m = new Model('bon_odori_yagura', { wood: mat('#8a6a44', .88), wood2: mat('#6a4a2c', .88), red: mat('#c0392b', .8), white: mat('#f4efe3', .8), lantern: mat('#d8372a', .7, 0, { emissive: '#7a1a10' }), rope: mat('#c9b27a', .9), drum: mat('#7a4a2c', .8), skin: mat('#efe6d0', .8), stick: mat('#e8d8b0', .85) });
  m.box('wood2', [3.2, 1.0, 3.2], [0, .5, 0]);
  for (let f = 0; f < 4; f++) for (let i = 0; i < 10; i++) m.box(i % 2 ? 'white' : 'red', [.32, .8, .04], at(FACES[f], [-1.44 + i * .32, .5, 1.62]), [0, FACES[f], 0]);
  m.box('wood', [3.4, .1, 3.4], [0, 1.05, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('wood2', .05, .05, 1.0, [sx * 1.6, 1.6, sz * 1.6], 8);
  for (const y of [1.5, 2.0]) for (const s of [-1, 1]) { bar(m, 'wood2', [-1.6, y, s * 1.6], [1.6, y, s * 1.6], .05, .05); bar(m, 'wood2', [s * 1.6, y, -1.6], [s * 1.6, y, 1.6], .05, .05); }
  m.cyl('wood2', .06, .06, 2.1, [0, 2.15, 0], 8); m.sphere('red', .08, [0, 3.25, 0], [1, 1, 1], 8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bar(m, 'rope', [0, 3.15, 0], [sx * 1.6, 2.1, sz * 1.6], .015, .015);
    for (const t of [.25, .5, .75, 1.0]) m.sphere('lantern', .14, [sx * 1.6 * t * .94, 3.15 - 1.05 * t - .2, sz * 1.6 * t * .94], [.8, 1, .8], 7);
  }
  for (const s of [-1, 1]) m.box('wood2', [.08, .5, .5], [s * .4, 1.35, -.3]);
  m.cyl('drum', .5, .5, .62, [0, 1.75, -.3], 18, [0, 0, HALF]); for (const s of [-1, 1]) m.cyl('skin', .5, .5, .02, [s * .32, 1.75, -.3], 18, [0, 0, HALF]);
  for (const s of [-1, 1]) m.cyl('stick', .02, .02, .45, [s * .15, 1.28, .35], 6, [HALF, 0, 0]);
  m.stairs('wood', { width: 1.2, steps: 4, rise: .25, run: .3 }, [0, 0, 1.66]);
  return m;
}

function alchemyTable() {
  const m = new Model('alchemy_table', { wood: mat('#5a3d24', .88), wood2: mat('#4a3220', .88), copper: mat('#b5703a', .4, .7), glass: glassMat('#7fd8a0', .4), liquid1: mat('#4fbf6a', .5), liquid2: mat('#4f8fe0', .5), red: mat('#c0392b', .7), book1: mat('#7a2f2a', .85), book2: mat('#2f4f7a', .85), book3: mat('#3f6a4a', .85), paper: mat('#e8dcc0', .9), candle: mat('#f1ede4', .8), flame: mat('#ffd27a', .5, 0, { emissive: '#ffb030' }), skull: mat('#e8e0cc', .85), iron: mat('#2a2b2e', .6, .5), stone: mat('#8a867c', .95) });
  m.box('wood', [1.7, .1, .9], [0, .8, 0]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('wood2', .06, .06, .75, [sx * .75, .375, sz * .38], 8);
  m.box('wood2', [1.5, .04, .7], [0, .25, 0]); for (const [x, c] of [[-.5, 'book1'], [-.3, 'book2'], [.2, 'book3']]) m.box(c, [.18, .25, .3], [x, .39, -.05]);
  m.cyl('copper', .1, .1, .25, [.55, .385, .1], 10);
  m.sphere('glass', .12, [-.55, .97, .12], [1, 1, 1], 10); m.sphere('liquid1', .1, [-.55, .95, .12], [1, .8, 1], 8); m.cyl('glass', .04, .04, .15, [-.55, 1.15, .12], 8);
  cone(m, 'liquid2', .1, .03, .22, [-.25, .85, .2], 10); m.cyl('glass', .03, .03, .12, [-.25, 1.07, .2], 8);
  for (let k = 0; k < 3; k++) { const a = k * 2.094; bar(m, 'iron', [.3 + Math.sin(a) * .1, .85, Math.cos(a) * .1], [.3, .95, 0], .02, .02); }
  m.cyl('stone', .06, .06, .05, [.3, .875, 0], 8); cone(m, 'flame', .04, .005, .1, [.3, .9, 0], 6);
  m.sphere('copper', .16, [.3, 1.1, 0], [1, .9, 1], 10); cone(m, 'copper', .1, .03, .18, [.3, 1.22, 0], 10);
  bar(m, 'copper', [.3, 1.38, 0], [.52, 1.34, 0], .03, .03); bar(m, 'copper', [.52, 1.34, 0], [.62, 1.0, 0], .03, .03); m.sphere('glass', .09, [.62, .9, 0], [1, 1, 1], 8); m.sphere('liquid2', .06, [.62, .87, 0], [1, .8, 1], 6);
  m.cyl('stone', .08, .06, .08, [-.05, .89, -.25], 10); bar(m, 'wood2', [-.05, .9, -.25], [.02, 1.04, -.2], .03, .03);
  m.sphere('skull', .07, [.6, .92, -.28], [1, 1.05, 1], 8); m.box('skull', [.07, .04, .06], [.6, .85, -.25]);
  m.cyl('candle', .02, .02, .14, [.05, .92, .3], 6); cone(m, 'flame', .015, .002, .05, [.05, .99, .3], 5);
  m.cyl('paper', .03, .03, .3, [-.1, .87, .3], 8, [0, 0, HALF]);
  m.box('wood2', [1.6, .03, .2], [0, 1.12, -.38]); for (let k = 0; k < 6; k++) m.cyl(['liquid1', 'liquid2', 'red'][k % 3], .04, .04, .14, [-.65 + k * .26, 1.2, -.38], 8);
  return m;
}

function dragonStatue() {
  const m = new Model('dragon_statue', { stone: mat('#8a8a86', .95), stone2: mat('#7a7a76', .95), plinth: mat('#6f6f6a', .95), moss: mat('#5a7a3a', .9), eye: mat('#c0392b', .5, 0, { emissive: '#7a1a10' }), claw: mat('#5a5a56', .95) });
  m.box('plinth', [1.5, .18, 1.4], [0, .09, 0]); m.box('plinth', [1.3, .17, 1.2], [0, .265, 0]);
  m.sphere('stone', .4, [0, .8, -.2], [1.0, 1.05, 1.3], 12); m.sphere('stone', .3, [0, 1.1, .15], [1, 1.1, 1], 10);
  limb(m, 'stone', [0, 1.15, .2], [0, 1.55, .38], .17, .13, 8); limb(m, 'stone', [0, 1.55, .38], [0, 1.85, .55], .13, .11, 8);
  m.box('stone', [.2, .17, .3], [0, 1.95, .68]); m.box('stone', [.15, .12, .18], [0, 1.9, .86]); m.box('stone2', [.17, .05, .26], [0, 1.82, .78]);
  for (const s of [-1, 1]) { m.sphere('eye', .03, [s * .1, 1.99, .74], [1, 1, 1], 6); limb(m, 'stone', [s * .07, 2.02, .6], [s * .14, 2.3, .35], .04, .01, 6); m.sphere('stone2', .04, [s * .05, 1.92, .99], [1, 1, 1], 5); }
  for (const s of [-1, 1]) {
    limb(m, 'stone', [s * .22, 1.0, .2], [s * .2, .45, .4], .11, .08, 8); m.box('stone', [.14, .06, .22], [s * .2, .38, .46]); for (const k of [-1, 0, 1]) m.cyl('claw', .002, .015, .07, [s * .2 + k * .045, .37, .6], 5, [HALF, 0, 0]);
    m.sphere('stone', .27, [s * .34, .7, -.38], [.8, 1, 1], 9); limb(m, 'stone', [s * .34, .55, -.38], [s * .3, .4, -.1], .14, .08, 8); m.box('stone', [.15, .06, .24], [s * .3, .38, -.02]);
    m.prism('stone2', [[-.5, 0], [.4, 0], [.35, .9], [-.1, 1.15], [-.5, .5]], .05, [s * .4, 1.1, -.4], TURN); limb(m, 'stone', [s * .4, 1.15, -.3], [s * .4, 2.2, -.2], .035, .02, 5);
  }
  const tail = [[0, .5, -.55, .16], [.35, .3, -.75, .13], [.65, .22, -.5, .1], [.65, .18, -.1, .07], [.45, .16, .2, .02]];
  for (let i = 0; i < tail.length - 1; i++) limb(m, 'stone', tail[i].slice(0, 3), tail[i + 1].slice(0, 3), tail[i][3], tail[i + 1][3], 8);
  [[1.22, -.05], [1.2, -.25], [1.12, -.45], [.95, -.62], [.75, -.72]].forEach(([y, z], i) => cone(m, 'stone2', .05, .005, .14 + (i % 2) * .03, [0, y, z], 6));
  m.sphere('moss', .12, [.5, .36, .5], [1, .4, 1], 6); m.sphere('moss', .1, [-.55, .36, -.4], [1, .4, 1], 6);
  return m;
}

function spaceSuitStand() {
  const m = new Model('space_suit_stand', { suit: mat('#f4f4f1', .7), grey: mat('#c5ccd2', .5, .2), visor: mat('#d9a82a', .2, .8), dark: mat('#2a2b2e', .6, .4), red: mat('#c0392b', .6), blue: mat('#2f4f9a', .6), metal: mat('#9aa3aa', .4, .7) });
  m.cyl('dark', .4, .42, .06, [0, .03, 0], 20); m.cyl('metal', .03, .03, 1.1, [0, .6, -.22], 8); m.box('metal', [.2, .06, .12], [0, 1.25, -.2]);
  for (const s of [-1, 1]) { m.box('suit', [.16, .1, .26], [s * .12, .11, .03]); limb(m, 'suit', [s * .12, .16, 0], [s * .12, .56, 0], .08, .09, 10); limb(m, 'suit', [s * .12, .56, 0], [s * .1, .98, 0], .09, .11, 10); m.cyl('grey', .1, .1, .04, [s * .12, .2, 0], 10); }
  m.box('suit', [.34, .2, .26], [0, 1.0, 0]); m.box('suit', [.46, .5, .28], [0, 1.35, 0]); m.box('grey', [.2, .14, .04], [0, 1.4, .16]); for (const [x, c] of [[-.05, 'red'], [0, 'blue'], [.05, 'red']]) m.box(c, [.03, .03, .02], [x, 1.37, .185]);
  m.box('grey', [.4, .5, .2], [0, 1.38, -.24]); m.cyl('metal', .12, .12, .06, [0, 1.6, 0], 12);
  m.sphere('suit', .17, [0, 1.74, 0], [1, 1, 1], 12); m.sphere('visor', .14, [0, 1.74, .12], [1.05, .85, .6], 12);
  for (const s of [-1, 1]) { m.sphere('suit', .09, [s * .27, 1.5, 0], [1, 1, 1], 8); limb(m, 'suit', [s * .27, 1.5, 0], [s * .36, 1.22, .05], .075, .065, 8); limb(m, 'suit', [s * .36, 1.22, .05], [s * .4, .98, .2], .065, .06, 8); m.cyl('grey', .075, .075, .03, [s * .4, .99, .19], 10, [0, 0, 0]); m.sphere('suit', .07, [s * .4, .93, .22], [1, 1, 1], 8); }
  m.box('blue', [.08, .05, .01], [.3, 1.46, .02]); m.box('red', [.08, .02, .01], [.3, 1.5, .02]);
  bar(m, 'dark', [.1, 1.3, -.14], [.1, 1.45, .16], .03, .03); bar(m, 'dark', [-.1, 1.3, -.14], [-.1, 1.45, .16], .03, .03);
  return m;
}

function cryoPod() {
  const m = new Model('cryo_pod', { white: mat('#eef2f4', .5, .1), grey: mat('#8a9097', .5, .5), dark: mat('#2a2f36', .6, .4), glass: glassMat('#8fd0e8', .32), blue: mat('#2f8fff', .5, 0, { emissive: '#2f8fff' }), green: mat('#3fe08a', .5, 0, { emissive: '#3fe08a' }), suit: mat('#d9dee2', .8), skin: mat('#e0b896', .8), hair: mat('#3a2a1c', .9), pipe: mat('#2a2b2e', .7) });
  m.box('dark', [.88, .1, 2.0], [0, .05, 0]); m.box('white', [.88, .5, 2.0], [0, .35, 0]);
  for (const s of [-1, 1]) m.sphere('white', 1, [0, .4, s * 1.0], [.44, .3, .22], 10);
  m.box('glass', [.76, .3, 1.6], [0, .75, 0]);
  for (const s of [-1, 1]) { bar(m, 'white', [s * .38, .9, -.8], [s * .38, .9, .8], .04, .04); bar(m, 'white', [s * .38, .6, -.8], [s * .38, .6, .8], .04, .04); m.box('blue', [.02, .06, 1.2], [s * .45, .35, 0]); }
  for (const z of [-.8, 0, .8]) m.box('white', [.76, .04, .04], [0, .9, z]);
  m.sphere('skin', .09, [0, .72, -.6], [1, 1, 1], 8); m.sphere('hair', .095, [0, .74, -.63], [1, .8, 1], 8); m.box('suit', [.4, .14, .5], [0, .68, -.2]); for (const s of [-1, 1]) { m.box('suit', [.1, .1, .4], [s * .25, .68, -.15]); m.box('suit', [.15, .12, .7], [s * .1, .67, .5]); }
  m.box('dark', [.5, .55, .3], [0, .275, -1.15]); m.box('green', [.4, .2, .02], [0, .42, -1.31]); m.box('blue', [.3, .03, .02], [0, .25, -1.31]); m.box('green', [.1, .05, .1], [0, .93, .9]);
  for (const s of [-1, 1]) { bar(m, 'pipe', [s * .15, .55, 1.0], [s * .3, .3, 1.25], .04, .04); m.cyl('grey', .05, .05, .06, [s * .3, .27, 1.27], 8); }
  return m;
}

function phoneBooth() {
  const m = new Model('phone_booth', { red: mat('#c0261e', .5), glass: glassMat('#9ec0c8', .35), cream: mat('#f2efe4', .8), gold: mat('#c9a43a', .4, .7), floor: mat('#8a867c', .95), phone: mat('#2a2b2e', .6, .3), wood: mat('#6a4a2c', .85) });
  m.box('floor', [.95, .08, .95], [0, .04, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('red', [.09, 1.95, .09], [sx * .43, 1.05, sz * .43]);
  for (let f = 0; f < 4; f++) {
    const at0 = (u, y, z) => at(FACES[f], [u, y, z]), rot = [0, FACES[f], 0];
    m.box('red', [.78, .36, .04], at0(0, .3, .44), rot); m.box('cream', [.78, .2, .05], at0(0, 1.95, .44), rot); m.box('glass', [.78, 1.4, .03], at0(0, 1.15, .44), rot);
    for (const u of [-.13, .13]) m.box('red', [.03, 1.4, .04], at0(u, 1.15, .45), rot); for (let k = 0; k < 5; k++) m.box('red', [.78, .03, .04], at0(0, .6 + k * .23, .45), rot);
  }
  m.box('gold', [.04, .12, .03], [.28, 1.0, .47]); m.box('red', [.95, .1, .95], [0, 2.08, 0]); dome(m, 'red', .46, .2, [0, 2.13, 0], 16, 5); m.sphere('gold', .04, [0, 2.37, 0], [1, 1, 1], 6);
  m.box('phone', [.2, .28, .08], [0, 1.2, -.38]); m.box('phone', [.04, .16, .04], [-.14, 1.22, -.34]); m.box('gold', [.08, .06, .02], [0, 1.02, -.33]);
  return m;
}

function ticketGate() {
  const m = new Model('ticket_gate', { body: mat('#3a3f45', .55, .3), top: mat('#2a2f35', .55, .3), panel: mat('#c5ccd2', .5, .3), blue: mat('#2f7fd0', .5, 0, { emissive: '#2f7fd0' }), green: mat('#3fe08a', .5, 0, { emissive: '#3fe08a' }), flap: glassMat('#4f9ad0', .55) });
  [-.67, 0, .67].forEach((x, i) => {
    m.box('body', [.22, .95, 1.4], [x, .475, 0]); m.box('top', [.24, .05, 1.42], [x, .975, 0]); m.box('panel', [.02, .5, 1.0], [x + .115, .55, 0]); m.box('panel', [.02, .5, 1.0], [x - .115, .55, 0]);
    m.box('green', [.14, .02, .2], [x, 1.01, .4], [-.4, 0, 0]); m.box('blue', [.12, .02, .12], [x, 1.0, -.1]); m.box('green', [.1, .02, .06], [x, 1.0, -.45]);
    m.box('top', [.04, .1, .04], [x, 1.0, .68]);
  });
  for (const xc of [-.335, .335]) for (const z of [.5, -.5]) m.box('flap', [.44, .34, .015], [xc, .72, z]);
  return m;
}

function andon() {
  const m = new Model('andon', { wood: mat('#5a3d24', .88), frame: mat('#3a2a1c', .88), paper: mat('#fff1c0', .8, 0, { emissive: '#ffcf7a' }), metal: mat('#2a2b2e', .5, .6) });
  m.box('wood', [.38, .08, .38], [0, .04, 0]); m.box('frame', [.34, .06, .34], [0, .11, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('frame', [.03, .42, .03], [sx * .16, .35, sz * .16]);
  for (let f = 0; f < 4; f++) { const r = [0, FACES[f], 0]; m.box('paper', [.29, .4, .006], at(FACES[f], [0, .35, .165]), r); m.box('frame', [.015, .4, .02], at(FACES[f], [0, .35, .172]), r); m.box('frame', [.3, .015, .02], at(FACES[f], [0, .35, .172]), r); }
  m.box('wood', [.38, .04, .38], [0, .58, 0]); frustum(m, 'wood', [.18, .18, .08, .08, .06], [0, .6, 0]); m.torus('metal', .05, .008, [0, .71, 0], [0, 0, 0], Math.PI * 2, 4, 14);
  return m;
}

function chandelier() {
  const m = new Model('chandelier', { brass: mat('#b8923a', .3, .85), candle: mat('#f1ede4', .8), flame: mat('#ffd27a', .5, 0, { emissive: '#ffb030' }), crystal: mat('#dcebf5', .15, .1), chain: mat('#8a7a4a', .4, .8) });
  m.cyl('brass', .12, .12, .05, [0, 1.175, 0], 12);
  for (let k = 0; k < 6; k++) m.box('chain', [.02, .07, .008], [0, 1.1 - k * .08, 0], [0, k * .8, 0]);
  m.lathe('brass', [[0, .45], [.07, .45], [.1, .55], [.06, .7], [.05, .85], [0, .85]], [0, 0, 0], 14);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * 6.28, s = [Math.sin(a), Math.cos(a)];
    bar(m, 'brass', [s[0] * .07, .58, s[1] * .07], [s[0] * .38, .5, s[1] * .38], .03, .03); bar(m, 'brass', [s[0] * .38, .5, s[1] * .38], [s[0] * .5, .6, s[1] * .5], .025, .025);
    m.cyl('brass', .035, .02, .04, [s[0] * .5, .62, s[1] * .5], 8); m.cyl('candle', .02, .02, .12, [s[0] * .5, .7, s[1] * .5], 6); cone(m, 'flame', .015, .002, .06, [s[0] * .5, .76, s[1] * .5], 5);
    for (const t of [.5, .85]) m.cyl('crystal', .02, .006, .1, [s[0] * .5 * t, .5 * (1 - .15 * t) - .02 - .05, s[1] * .5 * t], 5);
  }
  m.cyl('crystal', .03, .005, .18, [0, .36, 0], 6); m.sphere('brass', .05, [0, .43, 0], [1, 1, 1], 8);
  return m;
}

function gasLamp() {
  const m = new Model('gas_lamp', { iron: mat('#1f2124', .45, .6), stone: mat('#8a867c', .95), glow: mat('#ffe3a0', .5, 0, { emissive: '#ffd27a' }), gold: mat('#b08a3c', .4, .7), flame: mat('#ffb030', .5, 0, { emissive: '#ff9a20' }) });
  m.box('stone', [.4, .3, .4], [0, .15, 0]); m.lathe('iron', [[0, 0], [.17, 0], [.16, .08], [.09, .2], [.07, .55], [.055, .65], [0, .65]], [0, .3, 0], 12);
  m.cyl('iron', .05, .055, 1.9, [0, 1.9, 0], 10); m.cyl('iron', .08, .08, .06, [0, 2.3, 0], 10); m.box('iron', [.5, .03, .03], [0, 2.4, 0]); for (const s of [-1, 1]) m.sphere('iron', .03, [s * .25, 2.4, 0], [1, 1, 1], 6);
  m.cyl('iron', .04, .06, .08, [0, 2.88, 0], 10); m.box('iron', [.26, .04, .26], [0, 2.94, 0]);
  frustum(m, 'glow', [.11, .11, .17, .17, .45], [0, 2.96, 0]); cone(m, 'flame', .04, .005, .12, [0, 3.0, 0], 6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(m, 'iron', [sx * .12, 2.96, sz * .12], [sx * .18, 3.41, sz * .18], .02, .02);
  frustum(m, 'iron', [.22, .22, .04, .04, .14], [0, 3.41, 0]); m.sphere('gold', .045, [0, 3.58, 0], [1, 1, 1], 6);
  return m;
}
// @@END_FUNCTIONS

export const WORLD7_MODELS = [
  { build: stoneGunTower, role: 'tower', label: '石造りの砲台塔', description: '段の帯と矢狭間を持つ円筒形の石の塔の頂に、張り出した床と胸壁を巡らし、胸壁の切れ目から砲身を突き出した大砲二門を載せた海岸や城の砲台塔。扉と石段のある正面は+Z。', aliases: ['砲台', '石の砲台塔', '海岸砲台', '大砲のある塔', 'gun tower', 'cannon tower'], family: 'stone-gun-tower', category: 'tower', tags: ['砦', '海岸', '防衛', '中世', '城', '要塞'], sampleRequests: ['海沿いの砦に石造りの砲台がある', '岬の先に大砲を載せた石の塔が立つ'] },
  { build: sumiYagura, role: 'tower', label: '白壁の隅櫓', description: '段々に傾く石垣の上に、黒い腰板と格子窓のある白漆喰の二層を重ね、瓦の屋根と千鳥破風、棟の金の鯱を載せた城の隅櫓。千鳥破風のある正面は+Z。', aliases: ['隅櫓', '城の隅櫓', '白壁の櫓', '城郭の櫓', 'corner turret', 'castle yagura'], family: 'sumi-yagura', category: 'tower', tags: ['城', '和風', '城郭', '日本', '戦国', '石垣'], sampleRequests: ['城の石垣の角に隅櫓が立っている', '白壁の隅櫓を持つ日本の城郭'] },
  { build: fireLookoutTower, role: 'tower', label: '半鐘のある火の見櫓', description: '鋼材の四本脚を筋交いでつないだ細い格子の塔の頂に、手すり付きの床と赤い四角錐の屋根、吊るした半鐘を載せ、片側にはしごを掛けた火の見櫓。はしごのある正面は+Z。', aliases: ['火の見櫓', '火の見やぐら', '半鐘の櫓', '消防の見張り櫓', 'fire lookout tower', 'fire watchtower'], family: 'fire-lookout', category: 'tower', tags: ['村', '消防', '見張り', '昭和', '町', '田舎'], sampleRequests: ['村の集会所の脇に火の見櫓が立っている', '昭和の町の半鐘のある火の見櫓'] },
  { build: beaconTower, role: 'tower', label: '狼煙を焚く石の塔', description: '上へ細る石積みの四角い塔の頂に張り出した床と低い胸壁を持ち、鉄の火鉢に炎を上げて灰色の煙を立てる、外階段付きの狼煙台。階段と扉のある正面は+Z。', aliases: ['狼煙台', '烽火台', '狼煙の塔', '石の狼煙台', 'beacon tower', 'signal fire tower'], family: 'beacon-tower', category: 'tower', tags: ['砦', '国境', '中世', '合図', '山', '防衛'], sampleRequests: ['国境の丘に狼煙台が立っている', '山の稜線に煙を上げる石の狼煙台'] },
  { build: woodenTankTower, role: 'tower', label: '木樽を載せた給水櫓', description: '四本の斜めの木脚を筋交いと横木でつないだ高い櫓の上に、鉄の箍を巻いた大きな木樽と円錐の屋根を載せ、樽の底から下りる管と前へ出た注ぎ口、片側のはしごを持つ給水櫓。注ぎ口のある正面は+Z。', aliases: ['給水櫓', '木樽の給水塔', '西部劇の給水タンク', '木の水タンク塔', 'wooden water tower', 'wood tank tower'], family: 'wooden-tank-tower', category: 'tower', tags: ['西部', '鉄道', '駅', '農場', '荒野', '蒸気機関車'], sampleRequests: ['西部の荒野の線路脇に給水櫓が立つ', '蒸気機関車の駅に木樽の給水塔がある'] },
  { build: whiteClockTurret, role: 'tower', label: '漆喰の小さな時計塔', description: '石の基部に白い漆喰の細い角柱を立て、四隅の隅石とアーチ窓、四面に金縁の文字盤と針を持つ時計の段、スレート色の細い四角錐の屋根を載せた小さな時計塔。扉のある正面は+Z。', aliases: ['漆喰の時計台', '小さな時計塔', '白い時計塔', '広場の小さな時計台', 'small clock turret', 'white clock tower'], family: 'white-clock-turret', category: 'tower', tags: ['広場', '街', 'ヨーロッパ', '時計', '町', '駅前'], sampleRequests: ['町の広場に白い漆喰の小さな時計塔が立っている', '駅前に四面時計のある細い時計塔'] },
  { build: dogwood, role: 'tree', label: '白とピンクの花のハナミズキ', description: '細い幹の中央から横に層をなして広がる枝に、白とピンクの四枚の花びらの花をたくさん付けた、街路や庭に植えるハナミズキ。幹は樹冠の中央に立つ。', aliases: ['ハナミズキ', '花水木', '白い花のハナミズキ', '街路樹のハナミズキ', 'dogwood', 'flowering dogwood'], family: 'dogwood', category: 'tree', tags: ['街路樹', '春', '花', '庭', '公園', '住宅地'], sampleRequests: ['春の住宅街の道にハナミズキが並んでいる', '庭に白とピンクのハナミズキが咲いている'] },
  { build: baobab, role: 'tree', label: '瓶の形の太い幹のバオバブ', description: '根元から中ほどまで太く、上へ細る瓶の形の灰褐色の幹の頂に、短い枝を放射状に出して小さな葉の塊を載せたバオバブの木。幹は樹冠の中央に立つ。', aliases: ['バオバブ', 'バオバブの木', '瓶の木', 'アフリカの大木', 'baobab', 'baobab tree'], family: 'baobab', category: 'tree', tags: ['アフリカ', 'サバンナ', '乾燥地', '大木', '荒野', '動物園'], sampleRequests: ['アフリカのサバンナに巨大なバオバブが立つ', '乾燥した大地のバオバブの木'] },
  { build: metasequoia, role: 'tree', label: '円錐形のメタセコイア', description: '赤褐色のまっすぐな幹の根元が広がり、淡い緑の羽毛のような葉を円錐形に何段も重ねた、背の高いメタセコイアの木。', aliases: ['メタセコイア', 'メタセコイアの並木', '円錐形の針葉樹', '水杉', 'metasequoia', 'dawn redwood'], family: 'metasequoia', category: 'tree', tags: ['並木', '公園', '針葉樹', '秋', '街路樹', '高木'], sampleRequests: ['公園にメタセコイアの並木が続いている', '秋の並木道に円錐形のメタセコイアが立つ'] },
  { build: eucalyptus, role: 'tree', label: '樹皮が剥がれるユーカリ', description: '白と灰とベージュのまだらに樹皮が剥がれる細い幹が少し曲がって立ち、枝先から青灰色の細長い葉の房が垂れ下がるユーカリの木。', aliases: ['ユーカリ', 'ユーカリの木', '剥がれ樹皮の木', 'コアラの木', 'eucalyptus', 'gum tree'], family: 'eucalyptus', category: 'tree', tags: ['オーストラリア', '乾燥地', '森', '動物園', '公園', '高木'], sampleRequests: ['オーストラリアの乾いた丘にユーカリの木が立つ', '動物園のコアラの森にユーカリが並ぶ'] },
  { build: hyacinthBed, role: 'plant', label: '煉瓦で縁取ったヒヤシンスの花壇', description: '赤茶の煉瓦で四方を囲んだ土の花壇に、紫・桃・白・青の花房を付けたヒヤシンスを四列に植えた花壇。', aliases: ['ヒヤシンス', 'ヒヤシンスの花壇', '煉瓦の花壇', '春の球根の花壇', 'hyacinth bed', 'hyacinth'], family: 'hyacinth', category: 'plant', tags: ['春', '花壇', '庭', '公園', '球根', '花'], sampleRequests: ['春の公園にヒヤシンスの花壇が並んでいる', '煉瓦で縁取った花壇に紫のヒヤシンスが咲く庭'] },
  { build: pampasGrass, role: 'plant', label: '銀の穂が揺れるススキの株', description: '細長い葉が弧を描いて広がる株の中から、銀白色の大きな穂を付けた茎を何本も立てた、秋の野のススキの株。', aliases: ['ススキ', 'すすき', 'ススキの株', '秋の野のススキ', 'pampas grass', 'silver grass'], family: 'pampas-grass', category: 'plant', tags: ['秋', '野原', '草原', '河原', '月見', '和風'], sampleRequests: ['秋の河原にススキの穂が揺れている', '月見の丘にススキの株が並ぶ'] },
  { build: hydrangeaShrub, shrub: true, role: 'plant', label: '青と紫の毬状の花のアジサイ', description: '数本の茎が株元の中央から立ち、大きな葉の間に青・紫・桃の丸い毬状の花房を付けた、梅雨のアジサイの低木。', aliases: ['アジサイ', '紫陽花', '青いアジサイ', '梅雨の花', 'hydrangea', 'hortensia'], family: 'hydrangea', category: 'plant', tags: ['梅雨', '庭', '寺', '花', '低木', '初夏'], sampleRequests: ['梅雨の寺の参道にアジサイが咲いている', '雨に濡れた紫陽花の咲く庭'] },
  { build: riceStubble, role: 'plant', label: '稲の刈り株が残る田の一角', description: '稲を刈り取った後の短い刈り株が列をなして残り、水たまりと畦、寝かせた藁の束が見える、収穫後の田んぼの一角。', aliases: ['刈り田', '稲の刈り株', '収穫後の田', '稲刈り後の田んぼ', 'rice stubble', 'harvested paddy'], family: 'rice-stubble', category: 'plant', tags: ['農村', '秋', '田んぼ', '収穫', '田舎', '稲'], sampleRequests: ['稲刈りを終えた秋の田んぼが広がっている', '収穫後の刈り田に水たまりが残る農村'] },
  { build: cabbagePatch, role: 'plant', label: '丸いキャベツが並ぶ畑', description: '三本の高い畝の上に、淡い緑の丸い結球と外側の大きな葉を持つキャベツを並べた野菜畑の一角。', aliases: ['キャベツ畑', 'キャベツの畝', '野菜畑のキャベツ', '結球したキャベツの畑', 'cabbage patch', 'cabbage field'], family: 'cabbage-patch', category: 'plant', tags: ['農村', '野菜', '畑', '家庭菜園', '収穫', '田舎'], sampleRequests: ['農家の野菜畑にキャベツ畑が広がっている', '畝に丸いキャベツが並ぶ畑'] },
  { build: dandelionPatch, role: 'plant', label: '黄花と綿毛のタンポポの群れ', description: '地面に広がるぎざぎざの葉の中から、黄色い花と白い綿毛の球を付けた細い茎が伸びた、草地のタンポポの群れ。', aliases: ['タンポポ', 'タンポポの群れ', '綿毛のタンポポ', '春の野のタンポポ', 'dandelion', 'dandelion patch'], family: 'dandelion', category: 'plant', tags: ['春', '野原', '草地', '公園', '花', '綿毛'], sampleRequests: ['春の野原にタンポポが咲いて綿毛が飛ぶ', '公園の草地にタンポポの群れがある'] },
  { build: irisMarsh, role: 'plant', label: '花菖蒲の咲く水辺', description: '泥の縁と浅い水面に、剣の形の細長い葉を立て、紫の花菖蒲の花を付けた、初夏の水辺の一角。', aliases: ['花菖蒲', '花菖蒲の水辺', '菖蒲園', 'あやめの池', 'iris marsh', 'japanese iris'], family: 'iris-marsh', category: 'plant', tags: ['初夏', '水辺', '池', '庭園', '花', '和風'], sampleRequests: ['初夏の庭園の池のほとりに花菖蒲が咲く', '菖蒲園の水辺に紫の花菖蒲が並ぶ'] },
  { build: roseShrub, shrub: true, role: 'plant', label: '赤い花の咲くバラ', description: '支柱に誘引した数本の棘のある枝に、濃い緑の葉と赤い花、いくつかの蕾を付けた、庭のバラの低木。株元は中央に立つ。', aliases: ['バラ', '薔薇', '赤いバラ', 'バラの低木', 'rose bush', 'red rose'], family: 'rose-shrub', category: 'plant', tags: ['庭', '洋風', '花', 'バラ園', '低木', '公園'], sampleRequests: ['洋館の庭にバラが咲いている', 'バラ園に赤いバラの低木が並ぶ'] },
  { build: topiaryTrio, shrub: true, role: 'plant', label: '刈り込んだ庭木の三つ組み', description: '素焼きの鉢に植えた、段々の螺旋の木・丸い玉の木・段のある円錐の木の三つを寄せ、刈り込んで形を整えた庭木のトピアリー。', aliases: ['トピアリー', '刈り込みの庭木', '庭木の三つ組み', '玉づくりの庭木', 'topiary', 'clipped garden trees'], family: 'topiary', category: 'plant', tags: ['庭', '洋風', '庭園', '鉢', '整形式庭園', '玄関'], sampleRequests: ['洋風の庭園の入口にトピアリーが置かれている', '玄関前に刈り込んだ庭木の鉢が並ぶ'] },
  { build: teaRows, role: 'plant', label: '丸く刈った茶樹の畝', description: '丸みのある帯状に刈りそろえた濃い緑の茶樹の畝を三本並べ、畝の間に藁を敷き、新芽の薄緑をのぞかせた茶畑の一角。', aliases: ['茶畑', '茶畑の畝', '茶摘みの畑', '茶樹の畝', 'tea plantation', 'tea field'], family: 'tea-rows', category: 'plant', tags: ['農村', 'お茶', '山里', '畑', '和風', '茶摘み'], sampleRequests: ['丘の斜面に茶畑が広がっている', '茶摘みの季節の茶畑の畝が並ぶ'] },
  { build: pumpkinPatch, role: 'plant', label: '橙のかぼちゃと蔓の畑', description: '大小七つのかぼちゃを蔓と大きな葉の間に転がし、橙・濃い橙・緑のかぼちゃが見える、秋の畑の一角。', aliases: ['かぼちゃ畑', 'カボチャ畑', 'ハロウィンのかぼちゃ畑', 'かぼちゃの蔓', 'pumpkin patch', 'pumpkin field'], family: 'pumpkin-patch', category: 'plant', tags: ['秋', 'ハロウィン', '畑', '農場', '収穫', '野菜'], sampleRequests: ['ハロウィンの前の農場にかぼちゃ畑がある', '秋の畑に橙のかぼちゃが転がっている'] },
  { build: tomatoTrellis, shrub: true, role: 'plant', label: '支柱に誘引したトマト', description: '一本の支柱に添って伸びたトマトの茎に、輪の支えと緑の葉、赤く熟した実と青い実を付けた家庭菜園のトマト。株元は中央に立つ。', aliases: ['トマト', 'トマトの支柱栽培', '支柱のトマト', '家庭菜園のトマト', 'tomato plant', 'tomato trellis'], family: 'tomato-trellis', category: 'plant', tags: ['家庭菜園', '夏', '野菜', '畑', '収穫', '庭'], sampleRequests: ['夏の家庭菜園にトマトが赤く実っている', '畑の支柱にトマトを誘引している'] },
  { build: strawberryBed, role: 'plant', label: '黒いマルチの苺の畝', description: '黒いマルチを張った台形の畝に二列で苺を植え、三枚の葉と赤い実と白い花を付け、畝の脇に藁を敷いたイチゴの畝。', aliases: ['イチゴ畑', '苺の畝', 'イチゴの畝', '苺狩りの畝', 'strawberry bed', 'strawberry rows'], family: 'strawberry-bed', category: 'plant', tags: ['春', '苺狩り', '畑', '農園', 'ハウス', '果物'], sampleRequests: ['苺狩りの農園にイチゴの畝が並んでいる', '黒いマルチの畝で赤い苺が実る畑'] },
  { build: poppyField, role: 'plant', label: '赤いポピーの花畑', description: '緑の草地に、赤とだいだいの薄い花びらと黒い芯の花を、細い茎の先に三十ほど咲かせたポピーの花畑。', aliases: ['ポピー', 'ポピー畑', '赤いポピーの花畑', 'ひなげしの野原', 'poppy field', 'red poppies'], family: 'poppy-field', category: 'plant', tags: ['春', '花畑', '野原', '丘', '花', 'ヨーロッパ'], sampleRequests: ['初夏の丘に赤いポピーの花畑が広がる', '野原一面にポピーが咲いている'] },
  { build: sasaThicket, shrub: true, role: 'plant', label: '笹の茂み', description: '株元の中央から細い茎を何本も斜めに立て、節ごとに細長い葉を付けた、背の低い竹である笹の茂み。', aliases: ['笹', '笹の茂み', '笹藪', '熊笹', 'bamboo grass', 'sasa thicket'], family: 'sasa-thicket', category: 'plant', tags: ['和風', '山', '竹', '庭', '森', '植物'], sampleRequests: ['山道の脇に笹の茂みが続いている', '和風庭園の隅に笹が茂る'] },
  { build: agavePlant, shrub: true, role: 'plant', label: '青緑の肉厚の葉のアガベ', description: '短い幹から放射状に青緑の太い剣状の葉を広げ、中央から長い花茎を立てて先に黄色い花を付けた、乾燥地のアガベ（竜舌蘭）。株元は中央にある。', aliases: ['アガベ', '竜舌蘭', 'リュウゼツラン', '砂漠のアガベ', 'agave', 'century plant'], family: 'agave', category: 'plant', tags: ['砂漠', '乾燥地', 'メキシコ', '荒野', '多肉', '西部'], sampleRequests: ['メキシコの乾いた荒野にアガベが生えている', '砂漠の庭に竜舌蘭が立つ'] },
  { build: pricklyPear, shrub: true, role: 'plant', label: '団扇状のウチワサボテン', description: '平たい団扇の形の緑の茎節を重ね、小さな棘と赤い実を付けた乾燥地のウチワサボテン。株元は中央に立つ。', aliases: ['ウチワサボテン', '団扇サボテン', '赤い実のサボテン', '乾燥地のサボテン', 'prickly pear', 'opuntia'], family: 'prickly-pear', category: 'plant', tags: ['砂漠', '乾燥地', '荒野', 'メキシコ', '西部', '植物'], sampleRequests: ['メキシコの荒野にウチワサボテンが生えている', '赤い実を付けたウチワサボテンの茂み'] },
  { build: waterLilyPond, role: 'plant', label: '睡蓮の浮かぶ池の一角', description: '泥の縁を石で囲んだ丸い池に、青緑の丸い葉と白とピンクの睡蓮の花を浮かべた、庭の池の一角。', aliases: ['睡蓮', '睡蓮の池', 'スイレンの池', 'モネの池', 'water lily pond', 'lily pond'], family: 'water-lily', category: 'plant', tags: ['池', '庭園', '夏', '水辺', '花', '公園'], sampleRequests: ['公園の池に睡蓮が咲いている', '庭園の丸い池に白とピンクの睡蓮が浮かぶ'] },
  { build: fairyRing, role: 'plant', label: '毒キノコが輪になった妖精の輪', description: '草地に、赤とだいだいの傘に白い斑点を持つキノコが、円を描くように十四本並んだ妖精の輪。', aliases: ['妖精の輪', 'キノコの輪', '毒キノコの輪', 'フェアリーリング', 'fairy ring', 'mushroom ring'], family: 'fairy-ring', category: 'plant', tags: ['ファンタジー', '森', '妖精', '童話', 'キノコ', '秋'], sampleRequests: ['森の奥に妖精の輪が現れる童話の世界', '草地に赤いキノコが輪になって並ぶ'] },
  { build: hasagakeRack, role: 'plant', label: '稲束を掛けた稲架', description: '竹のA字の脚に四段の竹の横木を渡し、金色の稲束を二つ折りに掛けて並べた、稲を天日で干す稲架（はざ掛け）。', aliases: ['稲架', 'はざ掛け', '稲の天日干し', '稲干し', 'hasagake', 'rice drying rack'], family: 'hasagake', category: 'plant', tags: ['農村', '秋', '収穫', '田んぼ', '和風', '田舎'], sampleRequests: ['秋の田んぼの脇に稲架が並んでいる', '稲刈り後に稲を天日干しする稲架'] },
  { build: mosque, role: 'building', label: '大ドームと二本の塔のモスク', description: '白い礼拝堂の中央に青灰色の大きなドームと四隅の小ドームを載せ、正面の列柱廊と、前の左右に立つ二本の細い尖塔（ミナレット）を持つモスク。内部は通行不可。入口の列柱廊のある正面は+Z。', aliases: ['モスク', 'イスラム寺院', 'ミナレットのある礼拝堂', '大ドームの礼拝堂', 'mosque', 'minaret mosque'], family: 'mosque', category: 'building', tags: ['イスラム', '礼拝', 'ドーム', '中東', '宗教', '都市'], sampleRequests: ['中東の町の中心に大きなドームと二本のミナレットのモスクがある', 'モスクの前の広場に人々が集まる街'] },
  { build: departmentStore, role: 'building', label: '角に塔のある駅前の百貨店', description: '石張りの六階建ての正面に、窓の列と帯、一階の縞の庇のある売り場、右前の角の銅葺きの円い塔、屋根の看板台（文字なし）を持つ百貨店。内部は通行不可。入口の正面は+Z。', aliases: ['百貨店', 'デパート', '駅前の百貨店', '角に塔のある百貨店', 'department store', 'shopping department store'], family: 'department-store', category: 'building', tags: ['都市', '街', '店', '駅前', '昭和', '商業'], sampleRequests: ['駅前の大通りに角に塔のある百貨店が建つ', 'レトロな商店街の端のデパート'] },
  { build: chemicalPlant, role: 'building', label: '蒸留塔と球形タンクの化学プラント', description: '高い蒸留塔二本と梯子、白い球形タンク二基、配管の架台と横置きのタンク、煙突の炎、制御棟を一つの敷地にまとめた化学プラント。内部は通行不可。制御棟のある正面は+Z。', aliases: ['化学プラント', '石油化学コンビナート', '蒸留塔のある工場', 'プラントの敷地', 'chemical plant', 'refinery plant'], family: 'chemical-plant', category: 'building', tags: ['工場', '工業', 'コンビナート', '石油', '臨海', '産業'], sampleRequests: ['臨海工業地帯に化学プラントが立ち並ぶ', '蒸留塔と球形タンクのある石油化学コンビナート'] },
  { build: barn, role: 'building', label: '赤い板壁の納屋', description: '赤い板壁に白い縁取りと大きな引き戸のX字の筋交い、屋根裏の戸と滑車の梁、折れ屋根と棟の小塔、脇に灰色のサイロを寄せた農場の納屋。内部は通行不可。大戸の正面は+Z。', aliases: ['納屋', '赤い納屋', '農場の納屋', '牧場の納屋', 'barn', 'red barn'], family: 'barn', category: 'building', tags: ['農場', '牧場', '田舎', 'アメリカ', 'サイロ', '収穫'], sampleRequests: ['アメリカの農場に赤い納屋とサイロが立つ', '牧場の牧草地の端にある赤い納屋'] },
  { build: sento, role: 'building', label: '煙突のある銭湯', description: '黒い板の腰壁と白い漆喰の壁に瓦の入母屋の屋根を載せ、正面に曲線の唐破風の玄関、暖簾と赤い提灯、屋根の奥に高い煉瓦の煙突を立てた銭湯。内部は通行不可。玄関の正面は+Z。', aliases: ['銭湯', '風呂屋', '町の銭湯', '煙突のある銭湯', 'public bathhouse', 'sento'], family: 'sento', category: 'building', tags: ['和風', '昭和', '下町', '風呂', '町', '煙突'], sampleRequests: ['下町の路地の奥に煙突のある銭湯がある', '昭和の商店街の外れの風呂屋'] },
  { build: aquarium, role: 'building', label: '波形屋根の水族館', description: '波打つ曲面の屋根の下に大きな観覧窓と魚の影、右奥に円筒の大水槽、入口の庇と前庭のクジラの像を持つ水族館。内部は通行不可。観覧窓と入口のある正面は+Z。', aliases: ['水族館', '海の水族館', '大水槽のある水族館', 'クジラの像のある水族館', 'aquarium', 'sea life aquarium'], family: 'aquarium', category: 'building', tags: ['海', '観光', '魚', '公共', '臨海', 'レジャー'], sampleRequests: ['海辺の観光地に波形屋根の水族館がある', '大水槽とクジラの像がある水族館'] },
  { build: bakery, limitWidth5: true, role: 'building', label: '煉瓦の小さなパン屋', description: '煉瓦の腰壁と淡黄の漆喰の壁、赤茶の切妻屋根と煙突、縞の庇、パンを並べた陳列窓と木の扉、文字のない看板板を持つ、間口五メートル以内の小さなパン屋。内部は通行不可。入口の正面は+Z。', aliases: ['パン屋', 'ベーカリー', '煉瓦のパン屋', '街角のパン屋', 'bakery', 'bread shop'], family: 'bakery', category: 'building', tags: ['街', '店', '商店街', 'パン', 'ヨーロッパ', '小さな店'], sampleRequests: ['商店街の角に煉瓦の小さなパン屋がある', '朝焼きたてのパンを売るパン屋のある通り'] },
  { build: dangoTeaHouse, limitWidth5: true, role: 'building', label: '縁台と野点傘の茶屋', description: '四本の柱と茅葺きの屋根で覆った木の床の茶屋に、前の縁台と赤い座布団、団子の盆、紺の暖簾、赤い提灯、赤い野点傘を添えた街道沿いの小さな茶屋。内部は通行不可。縁台のある正面は+Z。', aliases: ['茶屋', '団子の茶屋', '街道の茶屋', '峠の茶屋', 'dango tea house', 'roadside tea stall'], family: 'dango-tea-house', category: 'building', tags: ['和風', '街道', '団子', '江戸', '休憩所', '茶店'], sampleRequests: ['街道の峠に茶屋があり縁台で団子を食べる', '江戸の宿場の茶屋と野点傘'] },
  { build: observatory, role: 'building', label: '銀のドームの天文台', description: '白い円筒の塔に銀色のドームを載せ、前に細い開口と斜めに突き出した望遠鏡の筒、右に平屋の付属棟と小さな第二のドームを持つ天文台。内部は通行不可。望遠鏡の向く正面は+Z。', aliases: ['天文台', '銀のドームの天文台', '望遠鏡のドーム', '山の天文台', 'observatory', 'astronomical observatory'], family: 'observatory', category: 'building', tags: ['科学', '星', '山', '研究', '夜空', '望遠鏡'], sampleRequests: ['山頂に銀のドームの天文台が立つ', '星空の下に望遠鏡のドームがある天文台'] },
  { build: greenhouse, role: 'building', label: 'ガラス張りの温室', description: '煉瓦の低い基礎に白い鉄骨のガラスの細長い切妻の建物を載せ、中央にガラスのドーム、中に椰子と鉢植えを並べた植物園の温室。内部は通行不可。入口の正面は+Z。', aliases: ['温室', 'ガラスの温室', '植物園の温室', 'ビクトリア朝の温室', 'greenhouse', 'glasshouse'], family: 'greenhouse', category: 'building', tags: ['植物園', 'ガラス', '庭園', 'ヨーロッパ', '熱帯', '公園'], sampleRequests: ['植物園の中に白い鉄骨の温室がある', 'ガラス張りの温室で熱帯の植物を育てる'] },
  { build: mushroomHouse, role: 'building', label: '巨大な傘の屋根のキノコの家', description: '赤い傘に白い斑点の巨大な屋根を載せた生成り色の太い柱状の家に、丸窓と丸い扉、石の段、傘から出る煉瓦の煙突と花を添えたファンタジーのキノコの家。内部は通行不可。扉のある正面は+Z。', aliases: ['キノコの家', 'きのこの家', 'キノコの形の家', '童話のキノコの家', 'mushroom house', 'fairy mushroom house'], family: 'mushroom-house', category: 'building', tags: ['ファンタジー', '童話', '森', '妖精', 'かわいい', '住居'], sampleRequests: ['森の奥の童話の世界にキノコの家がある', '赤い傘の屋根のキノコの家が並ぶ妖精の村'] },
  { build: yurt, role: 'building', label: '白いフェルトのゲル', description: '白いフェルトの円筒の壁に赤い縄を巻き、円錐の屋根の頂に木の天窓の輪と煙突、橙の木の扉を付けた遊牧民の円形の住居ゲル。内部は通行不可。扉のある正面は+Z。', aliases: ['ゲル', 'パオ', '遊牧民のゲル', 'モンゴルのゲル', 'yurt', 'ger tent'], family: 'yurt', category: 'building', tags: ['モンゴル', '遊牧民', '草原', 'テント', '中央アジア', '住居'], sampleRequests: ['モンゴルの草原にゲルが並ぶ', '遊牧民の白いゲルの野営地'] },
  { build: woodPalisade, role: 'barrier', label: '先を尖らせた丸太の防壁', description: '先を尖らせた丸太を隙間なく並べ、二本の横木と縄で結んだ高さ約三メートルの砦の防壁。繰り返して並べられる部品で、角や門は含まない。丸太の面のある正面は+Z（横木と縄は背面）。', aliases: ['丸太の防壁', '砦の木柵', '尖り丸太の壁', '木製の防壁', 'log palisade', 'wooden palisade'], family: 'wood-palisade', category: 'barrier', tags: ['砦', '中世', '防御', '村', '木造', '城壁'], sampleRequests: ['木の砦の周りを丸太の防壁で囲む', '中世の村の入口に尖った丸太の防壁を並べる'] },
  { build: bambooFence, role: 'barrier', label: '四つ目垣の竹垣', description: '太い竹の柱に細い竹を縦に並べ、三本の横竹を黒い縄で結んだ四つ目垣風の竹垣。繰り返して並べられる部品で、角や門は含まない。横竹のある正面は+Z。', aliases: ['竹垣', '四つ目垣', '竹の垣根', '和風の竹垣', 'bamboo fence', 'yotsume fence'], family: 'bamboo-fence', category: 'barrier', tags: ['和風', '庭園', '竹', '垣根', '寺', '町家'], sampleRequests: ['和風の庭に竹垣を巡らせる', '京都の町家の脇に四つ目垣の竹垣が続く'] },
  { build: ironRailing, noFront: true, role: 'barrier', label: '槍先の鉄の格子柵', description: '石の低い土台に黒い鉄の縦格子を並べ、槍先と三つの輪飾り、両端の金の玉付きの柱を持つ鉄柵。繰り返して並べられる部品で、角や門は含まない。', aliases: ['鉄柵', '鉄の格子柵', '槍先の柵', '洋館の鉄柵', 'wrought iron fence', 'iron railing'], family: 'iron-railing', category: 'barrier', tags: ['洋館', '庭園', '公園', '洋風', '街', '墓地'], sampleRequests: ['洋館の庭の周りに黒い鉄の格子柵が続く', '公園の縁に槍先の鉄柵が並ぶ'] },
  { build: guardrail, role: 'barrier', label: '波形鋼板のガードレール', description: '二本の山の付いた波形の鋼板を三本の鋼の支柱で支え、反射板とボルトを付けた道路脇のガードレール。繰り返して並べられる部品で、角や門は含まない。道路側の正面は+Z。', aliases: ['ガードレール', '道路の防護柵', '波形のガードレール', '道端のガードレール', 'guardrail', 'road guardrail'], family: 'guardrail', category: 'barrier', tags: ['道路', '街', '山道', '交通', 'インフラ', '高速道路'], sampleRequests: ['山道の崖側にガードレールが続いている', '高速道路の脇にガードレールが並ぶ'] },
  { build: stoneChainPosts, noFront: true, role: 'barrier', label: '石柱を鎖で結んだ柵', description: '低い四角い石柱を四本、頭に四角錐の笠を載せて並べ、三つの区間に鎖をたるませて渡した、公園や神社の鎖の柵。繰り返して並べられる部品で、角や門は含まない。', aliases: ['鎖の柵', '石柱と鎖の柵', '鎖付きの石柱', '神社の鎖柵', 'chain fence posts', 'stone chain barrier'], family: 'stone-chain-posts', category: 'barrier', tags: ['神社', '公園', '和風', '境内', '石', '入口'], sampleRequests: ['神社の境内に石柱と鎖の柵がある', '公園の花壇の周りに鎖の柵を巡らせる'] },
  { build: trenchSection, noFront: true, role: 'cover', label: '土嚢で補強した塹壕の一区画', description: '木の板で土留めした底の平らな溝の両側に、土の土手と二段の土嚢を積み、底に踏み板を敷いた塹壕の一区画。長い向きに繰り返してつなげられる部品で、角や出入口は含まない。', aliases: ['塹壕', '塹壕の一区画', '土嚢の塹壕', '戦場の溝', 'trench section', 'war trench'], family: 'trench-section', category: 'cover', tags: ['戦場', '軍事', '防御', '戦争', '土嚢', '陣地'], sampleRequests: ['戦場に土嚢を積んだ塹壕が続いている', '野戦陣地の塹壕で兵士が身を伏せる'] },
  { build: czechHedgehog, noFront: true, role: 'cover', label: '対戦車障害物の二基', description: '三本の鋼のはりを互いに直角に組み合わせ、先に脚板を付けた対戦車障害物（鉄の針鼠）を二基、横に並べた部品。繰り返して並べられる。', aliases: ['対戦車障害物', 'チェコの針鼠', '鉄の針鼠', '戦車止め', 'czech hedgehog', 'tank trap'], family: 'czech-hedgehog', category: 'cover', tags: ['戦場', '軍事', '防御', '戦争', '海岸', '陣地'], sampleRequests: ['海岸の防御線に対戦車障害物が並ぶ', '戦場の道に鉄の針鼠が置かれている'] },
  { build: gabionWall, role: 'cover', label: '石を詰めた蛇籠の壁', description: '針金の枠に石を詰めた箱を、三つ並べて二段に積んだ高さ一・五メートルの蛇籠の壁。繰り返して並べられる部品で、角は含まない。石の見える正面は+Z。', aliases: ['蛇籠', '石詰めの籠の壁', 'ふとん籠', 'ギャビオン', 'gabion wall', 'gabion'], family: 'gabion-wall', category: 'cover', tags: ['河川', '土木', '防御', '石', '治水', '護岸'], sampleRequests: ['川岸に蛇籠の壁が続いている', '陣地の前に石を詰めた籠の壁を並べる'] },
  { build: oilDrumWall, noFront: true, role: 'cover', label: '二段積みのドラム缶の壁', description: '色の違う錆びたドラム缶を横に寝かせて一列に六本並べ、その上のくぼみに五本を重ねた二段のドラム缶の壁。繰り返して並べられる部品。', aliases: ['ドラム缶の壁', '積んだドラム缶', 'ドラム缶のバリケード', 'ドラム缶の山', 'oil drum wall', 'stacked drums'], family: 'oil-drum-wall', category: 'cover', tags: ['廃墟', '工場', '荒廃', 'バリケード', '港', '倉庫'], sampleRequests: ['廃工場の入口にドラム缶の壁が積まれている', '荒れた港にドラム缶を積んだ壁がある'] },
  { build: tableBarricade, role: 'cover', label: '机を倒したバリケード', description: '大小二つの机を天板を表にして立てて斜めにずらし、脚と幕板を背面に見せ、背後に椅子を添え、板を立てかけた学校や事務所の急ごしらえのバリケード。繰り返して並べられる部品。天板のある正面は+Z。', aliases: ['机のバリケード', '倒した机のバリケード', '机と椅子のバリケード', '急ごしらえのバリケード', 'desk barricade', 'overturned table barricade'], family: 'table-barricade', category: 'cover', tags: ['学校', '廃墟', '占拠', 'ゾンビ', '避難', '室内'], sampleRequests: ['廃校の廊下に倒した机のバリケードが築かれている', '教室の入口を机と椅子で塞いだバリケード'] },
  { build: waterfallCliff, role: 'cliff', label: '滝のある崖', description: '平らな底に五段の岩の層を重ねた崖の中央に、白い滝を四段に落とし、足元に青い滝つぼと飛沫、岩と草の肩を持つ長さ約十一メートルの崖。滝のある正面は+Z。', aliases: ['滝のある崖', '滝のある岩壁', '段瀑', '滝つぼのある崖', 'waterfall cliff', 'cascade cliff'], family: 'waterfall-cliff', category: 'cliff', tags: ['滝', '渓谷', '山', '自然', '水', '森'], sampleRequests: ['山奥の渓谷に滝のある崖がある', '滝つぼのある崖の前で休む'] },
  { build: seaCaveCliff, role: 'cliff', label: '波に削られた海蝕洞の崖', description: '平らな砂の底の上に岩の断崖を左右に立て、中央に波に削られた洞窟のアーチと暗い奥、鍾乳石、足元の白い波と海の水面、前の岩を持つ崖。洞窟のある正面は+Z。', aliases: ['海蝕洞', '海蝕洞の崖', '海岸の洞窟', '波に削られた崖', 'sea cave cliff', 'sea cave'], family: 'sea-cave-cliff', category: 'cliff', tags: ['海岸', '洞窟', '断崖', '海', '岩', '自然'], sampleRequests: ['海辺の断崖に海蝕洞が口を開けている', '波が打ち寄せる海蝕洞の崖'] },
  { build: terracedCliff, role: 'cliff', label: '段々の岩棚の段丘の崖', description: '平らな底から四段の岩の段を重ね、各段の上に草を載せ、右・左・右に石の段を設け、縁に岩と低木を並べた段丘の崖。石の段のある正面は+Z。', aliases: ['段丘の崖', '段丘', '段々の崖', '岩棚の崖', 'terraced cliff', 'stepped escarpment'], family: 'terraced-cliff', category: 'cliff', tags: ['山', '丘', '台地', '自然', '段々', '農村'], sampleRequests: ['川沿いの段丘の崖に草の段が重なる', '段々になった岩棚の崖を登る道'] },
  { build: redMesa, role: 'cliff', label: '赤褐色の縞のあるメサ', description: '平らな底から砂色の裾野と、赤・クリーム・橙・暗赤の縞を重ねた平らな頂の台地、左の小さな台地、転がった岩と灌木を持つ赤褐色のメサ。正面は+Z。', aliases: ['メサ', '赤い台地', '縞模様のメサ', '荒野の台地', 'red mesa', 'butte'], family: 'red-mesa', category: 'cliff', tags: ['砂漠', '荒野', '西部', '台地', 'アメリカ', '乾燥地'], sampleRequests: ['西部の荒野に赤いメサが並ぶ', '砂漠の彼方に平らな頂の赤い台地がある'] },
  { build: splitBoulder, role: 'rock', label: '縦に割れた大岩', description: '二つの楕円の岩が中央の暗い割れ目を挟んで並ぶ、縦に割れた大きな丸い岩。割れ目の足元に苔と欠片がある。', aliases: ['割れた岩', '縦に割れた大岩', '真っ二つの岩', '割れ目のある巨岩', 'split boulder', 'cleft rock'], family: 'split-boulder', category: 'rock', tags: ['岩', '森', '山', '伝説', '自然', '祠'], sampleRequests: ['山道に縦に割れた大岩がある', '伝説の剣が刺さる割れた岩'] },
  { build: petroglyphRock, role: 'rock', label: '線刻のあるペトログリフの岩', description: '立つ平たい岩の滑らかな面に、人・鹿・渦巻き・太陽・波の線を浅く彫った古代のペトログリフの岩。彫刻のある正面は+Z。', aliases: ['ペトログリフ', '線刻の岩', '岩絵', '古代の岩絵', 'petroglyph', 'rock carving'], family: 'petroglyph', category: 'rock', tags: ['古代', '遺跡', '先史', '岩', '砂漠', '考古学'], sampleRequests: ['砂漠の遺跡にペトログリフの岩が立つ', '古代の人が彫った岩絵のある岩'] },
  { build: hotSpringRocks, role: 'rock', label: '湯けむりの上がる岩場の湯だまり', description: '岩に囲まれた楕円の乳白色の湯だまりから白い湯気が立ち上り、縁に硫黄の黄色い結晶、手桶と苔を添えた岩場の温泉。', aliases: ['湯けむりの岩場', '岩場の温泉', '露天の湯だまり', '野天風呂', 'hot spring rocks', 'rock hot spring'], family: 'hot-spring-rocks', category: 'rock', tags: ['温泉', '湯', '山', '自然', '露天風呂', '火山'], sampleRequests: ['山奥に湯けむりの上がる岩場の温泉がある', '猿が浸かる岩場の湯だまり'] },
  { build: mushroomRock, role: 'rock', label: '風に削られた砂岩のキノコ岩', description: '細くくびれた根元に、傘のように広がる頭を載せた、風と砂に削られた縞模様の砂岩のキノコ岩。足元に砂岩の欠片がある。', aliases: ['キノコ岩', '砂岩のキノコ岩', '風化した岩', '砂漠のキノコ岩', 'mushroom rock', 'pedestal rock'], family: 'mushroom-rock', category: 'rock', tags: ['砂漠', '荒野', '風化', '岩', '乾燥地', '奇岩'], sampleRequests: ['砂漠にキノコの形の岩が立っている', '風に削られた砂岩のキノコ岩'] },
  { build: kamadoStove, role: 'prop', label: '羽釜を載せたかまど', description: '土を塗り固めた台に大小二つの鉄の羽釜と木蓋を載せ、前の焚き口に熾火と薪、後ろに煙突を立てた、昔の台所のかまど。焚き口のある正面は+Z。', aliases: ['かまど', '竈', '羽釜のかまど', '昔の台所のかまど', 'kamado stove', 'clay stove'], family: 'kamado', category: 'furniture', tags: ['台所', '和風', '民家', '昔', '厨房', '料理'], sampleRequests: ['古い民家の土間にかまどがある', '羽釜を載せたかまどでご飯を炊く台所'] },
  { build: sewingMachine, role: 'prop', label: '足踏み式のミシン台', description: '鋳鉄の脚に踏み板とはずみ車、木の天板を載せ、金の飾りの付いた黒いミシン本体と糸巻きを置いた足踏み式のミシン台。縫う人の座る正面は+Z。', aliases: ['ミシン', '足踏みミシン', '古いミシン', 'ミシン台', 'sewing machine', 'treadle sewing machine'], family: 'sewing-machine', category: 'furniture', tags: ['洋裁', '工房', '昔', '仕立て', '手芸', '室内'], sampleRequests: ['仕立て屋の工房に足踏みミシンが置かれている', '古い家の部屋の隅のミシン台'] },
  { build: metalLathe, role: 'prop', label: '床置きの旋盤', description: '二つの鋼板の脚の台に長い寝台を渡し、左に主軸台と三つ爪のチャック、中央に刃物台の載る往復台、右に心押し台と送りねじを持つ金属加工の旋盤。作業する側の正面は+Z。', aliases: ['旋盤', '金属旋盤', '床置きの旋盤', '機械工場の旋盤', 'metal lathe', 'lathe'], family: 'metal-lathe', category: 'furniture', tags: ['工房', '工場', '金属', '機械', '職人', '加工'], sampleRequests: ['町工場に旋盤が並んでいる', '機械工房の奥の金属旋盤'] },
  { build: wheelchair, role: 'prop', label: '車椅子', description: '青い座面と背もたれ、銀色の細い枠と肘掛け、大きな後輪とハンドリム、前の小さなキャスターと足置きを持つ車椅子。前方は+Z。', aliases: ['車椅子', '車いす', '介助用の車椅子', '病院の車椅子', 'wheelchair', 'hospital wheelchair'], family: 'wheelchair', category: 'furniture', tags: ['病院', '医療', '介護', '福祉', '診療所', '施設'], sampleRequests: ['病院の廊下に車椅子が置かれている', '介護施設の入口の車いす'] },
  { build: stretcher, role: 'prop', label: '車輪付きの担架', description: '銀色の枠に水色のマットレスと白いシーツ、枕、折りたたみの柵、四つの車輪と点滴の掛け金を持つ病院のストレッチャー。長さ方向は+Z。', aliases: ['ストレッチャー', '担架', '救急のストレッチャー', '病院の担架', 'stretcher', 'hospital gurney'], family: 'stretcher', category: 'furniture', tags: ['病院', '医療', '救急', '運搬', '診療所', '搬送'], sampleRequests: ['救急病棟の廊下にストレッチャーが置かれている', '救急車の前の車輪付きの担架'] },
  { build: microscope, role: 'prop', label: '顕微鏡と標本箱', description: '木の収納箱の上に、黒い鏡筒と真鍮の対物レンズ、載物台、反射鏡、焦点ハンドルを持つ顕微鏡と、木のプレパラート箱を置いた理科の道具。覗く側の正面は+Z。', aliases: ['顕微鏡', '古い顕微鏡', '理科室の顕微鏡', '実験の顕微鏡', 'microscope', 'lab microscope'], family: 'microscope', category: 'furniture', tags: ['理科', '実験', '学校', '研究', '医療', '科学'], sampleRequests: ['理科室の机に顕微鏡が置かれている', '研究所の実験台の顕微鏡と標本箱'] },
  { build: stoneMill, role: 'prop', label: '石臼', description: '木の台に下の石と上の石を二段に重ね、側面の溝と挽き手の棒、上の給穀の穴、前の粉受けと白い粉の山を持つ石臼。粉の出る正面は+Z。', aliases: ['石臼', '挽き臼', '粉挽きの石臼', '昔の石臼', 'stone mill', 'millstone'], family: 'stone-mill', category: 'furniture', tags: ['農村', '製粉', '民家', '昔', '和風', '粉'], sampleRequests: ['古い民家の土間に石臼が置かれている', 'そば粉を挽く石臼のある粉挽き小屋'] },
  { build: beehiveBoxes, role: 'prop', label: '台に載った養蜂の巣箱', description: '木の脚の台に、三段重ねの白・水色・淡黄の巣箱と金属の屋根、下の出入口を持つ養蜂の巣箱を二基並べたもの。出入口の正面は+Z。', aliases: ['養蜂箱', '巣箱', '養蜂の巣箱', 'ミツバチの巣箱', 'beehive boxes', 'beekeeping hives'], family: 'beehive-boxes', category: 'furniture', tags: ['養蜂', '農場', '蜂蜜', '庭', '田舎', '牧場'], sampleRequests: ['農場の花畑の脇に養蜂箱が並んでいる', '蜂蜜を採る養蜂家の巣箱'] },
  { build: koto, role: 'prop', label: '十三弦の琴', description: '桐の長い胴の上に、十三本の白い弦と象牙色の柱を斜めに並べ、頭と尾に飾りの板を付けて二つの脚に載せた琴。長さ方向は+Z。', aliases: ['琴', '箏', '十三弦の琴', '和楽器の琴', 'koto', 'japanese zither'], family: 'koto', category: 'furniture', tags: ['和風', '楽器', '音楽', '伝統', '座敷', '茶室'], sampleRequests: ['和室に琴が置かれている', 'お正月の座敷で琴を奏でる'] },
  { build: pipeOrgan, role: 'prop', label: '金のパイプ列のパイプオルガン', description: '金と銀のパイプを三つの群れに並べた木の筐体の前に、白と黒の鍵盤と譜面台、ストップ、赤い腰掛けを置いたパイプオルガン。鍵盤側は+Z。', aliases: ['パイプオルガン', '教会のオルガン', '礼拝堂のオルガン', '金のパイプのオルガン', 'pipe organ', 'church organ'], family: 'pipe-organ', category: 'furniture', tags: ['教会', '音楽', '楽器', '礼拝堂', 'ホール', '西洋'], sampleRequests: ['教会の礼拝堂の奥にパイプオルガンがある', 'コンサートホールの壁にパイプオルガンが並ぶ'] },
  { build: bonOdoriYagura, limitWidth5: true, role: 'prop', label: '紅白幕と提灯の盆踊りの櫓', description: '木の台に紅白の幕を巡らせ、高い欄干と中央の柱、四隅へ張った綱に赤い提灯を連ね、上に和太鼓と撥を置いた盆踊りの櫓。幅五メートル以内の一組。階段のある正面は+Z。', aliases: ['盆踊りの櫓', '盆踊り櫓', '夏祭りの櫓', '祭りの太鼓櫓', 'bon odori yagura', 'festival stage tower'], family: 'bon-odori-yagura', category: 'furniture', tags: ['祭り', '夏祭り', '盆踊り', '和風', '神社', '提灯'], sampleRequests: ['夏祭りの神社の広場に盆踊りの櫓が立つ', '提灯が下がる盆踊り会場の櫓と和太鼓'] },
  { build: alchemyTable, role: 'prop', label: '蒸留器とフラスコの錬金の机', description: '古い木の机に、フラスコと蒸留器、乳鉢、蝋燭、骸骨、巻物、背の棚の薬瓶を並べ、下の棚に本を置いた錬金術師の机。実験する側の正面は+Z。', aliases: ['錬金の机', '錬金術師の机', '蒸留器の机', '魔術の実験机', 'alchemy table', 'alchemist desk'], family: 'alchemy-table', category: 'furniture', tags: ['ファンタジー', '錬金術', '魔法', '工房', '中世', '実験'], sampleRequests: ['魔法使いの塔に錬金の机がある', '錬金術師の工房の蒸留器とフラスコの机'] },
  { build: dragonStatue, role: 'prop', label: '台座に座る竜の石像', description: '二段の石の台座に、翼を畳み尾を巻いて座り、長い首と二本の角の頭をもたげた灰色の石造りの竜の像。頭の向く正面は+Z。', aliases: ['竜の像', '竜の石像', 'ドラゴンの像', '台座の竜', 'dragon statue', 'stone dragon'], family: 'dragon-statue', category: 'furniture', tags: ['ファンタジー', '竜', '神殿', '遺跡', '城', '中世'], sampleRequests: ['城の中庭に竜の石像が座っている', '神殿の入口に竜の像が並ぶ'] },
  { build: spaceSuitStand, role: 'prop', label: 'スタンドに立つ白い宇宙服', description: '白い船外活動服にヘルメットと金色のバイザー、背中の生命維持装置、胸の操作盤、手袋と長靴を付け、後ろの支柱のスタンドに立てた宇宙服。前方は+Z。', aliases: ['宇宙服', '船外活動服', '白い宇宙服', '宇宙服のスタンド', 'space suit', 'eva suit'], family: 'space-suit', category: 'furniture', tags: ['SF', '宇宙', '宇宙船', '基地', '展示', '未来'], sampleRequests: ['宇宙基地のロッカールームに宇宙服が立っている', '宇宙船のエアロックの脇の宇宙服'] },
  { build: cryoPod, role: 'prop', label: 'ガラス蓋の冷凍睡眠ポッド', description: '白い長いカプセルにガラスの蓋と青い光の帯、中に眠る人影、頭側の緑に光る制御盤、足側の管を持つSFの冷凍睡眠ポッド。長さ方向は+Z。', aliases: ['冷凍睡眠ポッド', 'コールドスリープ', '睡眠カプセル', '宇宙船の睡眠ポッド', 'cryo pod', 'cryosleep pod'], family: 'cryo-pod', category: 'furniture', tags: ['SF', '宇宙船', '未来', '冷凍', '研究所', '基地'], sampleRequests: ['宇宙船の睡眠室に冷凍睡眠ポッドが並ぶ', '研究所の地下の冷凍睡眠ポッド'] },
  { build: phoneBooth, role: 'prop', label: '赤い縁の電話ボックス', description: '赤い四本の柱と細い格子のガラス窓、四面の文字のない白い帯、丸い屋根、中の黒い電話機と、金の取っ手のある扉を持つ電話ボックス。扉のある正面は+Z。', aliases: ['電話ボックス', '公衆電話ボックス', '赤い電話ボックス', 'ロンドンの電話ボックス', 'phone booth', 'telephone box'], family: 'phone-booth', category: 'furniture', tags: ['街', 'イギリス', 'ロンドン', '通信', '街角', '公共'], sampleRequests: ['ロンドンの街角に赤い電話ボックスがある', '駅前の電話ボックス'] },
  { build: ticketGate, role: 'prop', label: '二連の自動改札', description: '灰色の三台の改札機を並べて二つの通路を作り、表示灯と読み取り部、通路を閉じる青い扉を持つ駅の自動改札。長さ方向は+Z。', aliases: ['自動改札', '改札機', '駅の自動改札', '二連の改札', 'ticket gate', 'fare gate'], family: 'ticket-gate', category: 'furniture', tags: ['駅', '電車', '交通', '街', '都会', '公共'], sampleRequests: ['駅の改札口に自動改札が並ぶ', '通勤電車の駅の改札機'] },
  { build: andon, role: 'prop', label: '和紙の角形の行灯', description: '木の台に四本の細い柱を立て、四面に和紙を張って暖かい光を放ち、格子の桟と上の笠、吊り輪を持つ四角い行灯。', aliases: ['行灯', 'あんどん', '和風の行灯', '和紙の行灯', 'andon lantern', 'paper andon'], family: 'andon', category: 'lighting', tags: ['和風', '灯り', '旅館', '江戸', '茶室', '夜'], sampleRequests: ['旅館の廊下の隅に行灯が灯っている', '江戸の宿の座敷の行灯'] },
  { build: chandelier, role: 'prop', label: '真鍮のシャンデリア', description: '上の鎖と飾り板から壺形の軸を吊り、六本の曲がった腕の先に蝋燭と炎、ガラスの飾りを垂らした真鍮のシャンデリア。', aliases: ['シャンデリア', '真鍮のシャンデリア', '吊り下げ灯', '洋館のシャンデリア', 'chandelier', 'candle chandelier'], family: 'chandelier', category: 'lighting', tags: ['洋館', '舞踏会', 'ホール', '豪華', '室内', '灯り'], sampleRequests: ['舞踏会の広間にシャンデリアが吊るされている', '洋館の食堂の天井のシャンデリア'] },
  { build: gasLamp, role: 'prop', label: 'ガラスの角灯のガス灯', description: '石の台と細い鋳鉄の柱に、はしご掛けの横木と、四面のガラスと炎、屋根と金の玉を持つ角灯を載せた、街角の一灯式のガス灯。', aliases: ['ガス灯', 'ガス街灯', '鋳鉄のガス灯', '街角のガス灯', 'gas lamp', 'gas street lamp'], family: 'gas-lamp', category: 'lighting', tags: ['街', 'レトロ', '夜', 'ヨーロッパ', '明治', '街灯'], sampleRequests: ['明治の町の通りにガス灯が並ぶ', 'ヨーロッパの石畳の街角のガス灯'] },
  // @@END_SPECS
];
