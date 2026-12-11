// World pack 4: twelve buildings, eight trees, eight plants, three cliffs, four rocks, six vehicles, covers/barriers/a tower and six landmarks.
// Own shapes from primitives; no external assets. Front faces +Z (a building's entrance side, a vehicle's nose, a cliff's face).
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';
import { glassMat, seeded, limb, bar, frustum, rock } from './helpers.mjs';

const HALF = Math.PI / 2, TURN = [0, -HALF, 0];
// A local point turned about Y by yaw, so one detail can be put on any of the four faces.
const at = (yaw, [x, y, z]) => [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)];
const FACES = [0, HALF, Math.PI, -HALF];

// A window: a frame, a pane set just proud of the wall, and a cross of bars. yaw turns it to face +Z (0), +X (pi/2), -Z (pi), -X (-pi/2).
function win(m, frame, glass, pos, [w, h], yaw = 0, bars = true) {
  const f = [Math.sin(yaw), 0, Math.cos(yaw)], on = k => [pos[0] + f[0] * k, pos[1], pos[2] + f[2] * k];
  m.box(frame, [w + .18, h + .18, .1], pos, [0, yaw, 0]);
  m.box(glass, [w, h, .08], on(.03), [0, yaw, 0]);
  if (bars) { m.box(frame, [.05, h, .05], on(.07), [0, yaw, 0]); m.box(frame, [w, .05, .05], on(.07), [0, yaw, 0]); }
}
// Windows in rows along one face (0 front, 1 right, 2 back, 3 left): us run along the face, ys are heights, off is the wall's distance from the centre.
function facade(m, frame, glass, face, us, ys, off, size, bars = true) {
  for (const u of us) for (const y of ys) win(m, frame, glass, at(FACES[face], [u, y, off]), size, FACES[face], bars);
}
// A closed arch band (a half ring of thickness 2t around radius r), extruded depth along z, centred at pos.
function arch(m, material, pos, r, t, depth) {
  const outer = [], inner = [];
  for (let i = 0; i <= 12; i++) { const a = i * Math.PI / 12; outer.push([Math.cos(a) * (r + t), Math.sin(a) * (r + t)]); inner.push([Math.cos(a) * (r - t), Math.sin(a) * (r - t)]); }
  return m.prism(material, [...outer, ...inner.reverse()], depth, pos);
}
// A gabled roof slab: ridge along z, section across x, overhanging by `over` past the span. y is the eave line.
const gable = (m, material, span, rise, thick, length, position, rotation) => m.prism(material, [[-span / 2, 0], [0, rise], [span / 2, 0], [span / 2, -thick], [0, rise - thick], [-span / 2, -thick]], length, position, rotation);
// A column: base block, shaft, capital block.
function column(m, material, [x, y, z], r, h) {
  m.box(material, [r * 3, r * .8, r * 3], [x, y + r * .4, z]); m.cyl(material, r, r * 1.05, h - r * 1.6, [x, y + h / 2, z], 14); m.box(material, [r * 3, r * .8, r * 3], [x, y + h - r * .4, z]);
}
// A tapering round limb whose axis is straight up: a cone with the base radius r0 and top radius r1.
const cone = (m, material, r0, r1, h, [x, y, z], seg = 12) => m.cyl(material, r1, r0, h, [x, y + h / 2, z], seg);

// ---------------------------------------------------------------- buildings

function castleKeep() {
  const m = new Model('castle_keep', {
    stone: mat('#8f8b83', .95), stone_dark: mat('#6c6963', .95), plaster: mat('#f2efe7', .9), tile: mat('#3b4046', .55, .15), edge: mat('#23262a', .6, .1),
    wood: mat('#2a211b', .85), glass: mat('#1d2125', .6), gold: mat('#d8a82b', .35, .7),
  });
  frustum(m, 'stone', [8.6, 8.6, 7.9, 7.9, 3], [0, 0, 0]);
  frustum(m, 'stone', [7.9, 7.9, 7.4, 7.4, 2.6], [0, 3, 0]);
  m.box('stone_dark', [15.2, .3, 15.2], [0, 5.75, 0]);
  // the gate in the stone base: a dark wooden door between two heavy posts, with a lintel
  m.box('wood', [2.4, 3.1, .5], [0, 1.55, 8.15]); m.box('stone_dark', [.5, 3.3, .7], [-1.45, 1.65, 8.2]); m.box('stone_dark', [.5, 3.3, .7], [1.45, 1.65, 8.2]); m.box('stone_dark', [3.4, .5, .7], [0, 3.3, 8.2]);
  for (const y of [.8, 1.7, 2.6]) m.box('edge', [2.2, .08, .06], [0, y, 8.42]);
  const tier = (half, y0, h) => {
    m.box('plaster', [half * 2, h, half * 2], [0, y0 + h / 2, 0]);
    m.box('wood', [half * 2 + .14, .3, half * 2 + .14], [0, y0 + .15, 0]); m.box('wood', [half * 2 + .14, .26, half * 2 + .14], [0, y0 + h - .13, 0]);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box('wood', [.28, h, .28], [sx * half, y0 + h / 2, sz * half]);
  };
  const hip = (bx, tx, h, y) => { frustum(m, 'tile', [bx, bx, tx, tx, h], [0, y, 0]); m.box('edge', [bx * 2 + .16, .22, bx * 2 + .16], [0, y + .05, 0]); };
  tier(6.4, 5.9, 4.6); hip(8, 4.8, 1.9, 10.5);
  tier(4.7, 12.4, 3.8); hip(6.4, 3.1, 1.6, 16.2);
  tier(3.2, 17.8, 3.2);
  frustum(m, 'tile', [5.4, 5.4, .25, 2.6, 2.8], [0, 21, 0]); m.box('edge', [10.96, .22, 10.96], [0, 21.05, 0]);
  for (let f = 0; f < 4; f++) {
    facade(m, 'wood', 'glass', f, [-3.6, 0, 3.6], [8.3], 6.4, [1.3, 1.5]); facade(m, 'wood', 'glass', f, [-2.4, 0, 2.4], [14.4], 4.7, [1.2, 1.4]); facade(m, 'wood', 'glass', f, [-1.2, 1.2], [19.4], 3.2, [1, 1.2]);
    const yaw = FACES[f];
    m.prism('plaster', [[-1.7, 0], [1.7, 0], [0, 1.5]], 2, at(yaw, [0, 11, 6.7]), [0, yaw, 0]); gable(m, 'tile', 4.6, 1.95, .23, 2.7, at(yaw, [0, 11.05, 6.7]), [0, yaw, 0]);
    m.prism('plaster', [[-1.3, 0], [1.3, 0], [0, 1.15]], 1.6, at(yaw, [0, 16.5, 5.2]), [0, yaw, 0]); gable(m, 'tile', 3.6, 1.55, .21, 2.2, at(yaw, [0, 16.55, 5.2]), [0, yaw, 0]);
  }
  for (const s of [-1, 1]) { cone(m, 'gold', .28, .04, .95, [0, 23.8, s * 2.6], 8); m.sphere('gold', .2, [0, 24.9, s * 2.6], [1, 1.5, 1], 8); m.box('gold', [.1, .1, .5], [0, 23.85, s * 2.35]); }
  return m;
}

function glassTower() {
  const m = new Model('glass_tower', {
    glass: mat('#6f9fbd', .12, .55), dark: mat('#34556b', .12, .6), mull: mat('#d3dade', .45, .4), concrete: mat('#bdb9b0', .8), podium: mat('#4b5056', .6, .2), steel: mat('#8d949a', .4, .7), lamp: mat('#c8372f', .5, 0, { emissive: '#7a1812' }),
  });
  m.box('concrete', [17.2, .5, 14.2], [0, .25, 0]);
  m.box('dark', [16, 5.3, 13], [0, 3.15, 0]); m.box('concrete', [16.3, .5, 13.3], [0, 5.9, 0]);
  for (const x of [-7.5, -3.75, 0, 3.75, 7.5]) m.box('mull', [.35, 5.3, .3], [x, 3.15, 6.6]);
  m.box('steel', [7, .3, 3.6], [0, 4.2, 8.2]); for (const x of [-3.2, 3.2]) m.cyl('steel', .09, .09, 3.6, [x, 2.3, 9.7], 8);
  m.box('podium', [5, 3, .1], [0, 2.1, 6.55]);
  const base = 6.15, height = 30;
  m.box('glass', [11.6, height, 11.6], [0, base + height / 2, 0]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box('mull', [.55, height, .55], [sx * 5.8, base + height / 2, sz * 5.8]);
  for (let i = 1; i <= 9; i++) m.box('mull', [11.8, .22, 11.8], [0, base + i * 3, 0]);
  for (let f = 0; f < 4; f++) for (const u of [-4.35, -2.9, -1.45, 0, 1.45, 2.9, 4.35]) m.box('mull', [.12, height, .12], at(FACES[f], [u, base + height / 2, 5.85]), [0, FACES[f], 0]);
  const top = base + height;
  m.box('concrete', [9.4, 3, 9.4], [0, top + 1.5, 0]); m.box('steel', [4.6, 1.7, 4.6], [0, top + 3.85, 0]);
  for (const y of [top + .9, top + 2.1]) m.box('dark', [9.5, .5, 9.5], [0, y, 0]);
  cone(m, 'steel', .12, .04, 2.4, [0, top + 4.7, 0], 8); m.sphere('lamp', .16, [0, top + 7.1, 0], [1, 1, 1], 8);
  return m;
}

function stationBuilding() {
  const m = new Model('station_building', {
    brick: mat('#a05a45', .9), cream: mat('#e4d9bd', .85), slate: mat('#3c4248', .6, .1), iron: mat('#27403a', .6, .3), glass: glassMat('#25343f', .75), wood: mat('#3a2a1e', .85),
    clock: mat('#f4f1e8', .6), black: mat('#1d1d1f', .6), stone: mat('#b2aa98', .9), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }),
  });
  m.box('stone', [18.4, .7, 8.4], [0, .35, 0]);
  m.box('brick', [18, 5.4, 8], [0, 3.4, 0]); m.box('cream', [18.2, .3, 8.2], [0, 6.2, 0]);
  m.box('brick', [7.2, 7.6, 8.8], [0, 4.5, .4]); m.box('cream', [7.4, .3, 9], [0, 8.4, .4]);
  m.box('cream', [7.6, .5, 9.2], [0, .85, .4]);
  // wings: low gabled roofs with the ridge along x
  for (const s of [-1, 1]) {
    m.prism('slate', [[-4.6, 0], [0, 2.2], [4.6, 0], [4.6, -.25], [0, 1.95], [-4.6, -.25]], 5.6, [s * 6.2, 6.35, 0], [0, HALF, 0]);
    m.box('brick', [.9, 2.2, .9], [s * 8, 7.2, -2]);
  }
  // central block: front gable with the clock, slate roof, cream pediment
  gable(m, 'slate', 8.2, 3, .28, 9.4, [0, 8.5, .4]);
  m.prism('cream', [[-3.7, 0], [3.7, 0], [0, 2.7]], .5, [0, 8.5, 4.55]);
  m.cyl('black', 1.02, 1.02, .16, [0, 9.4, 4.85], 20, [HALF, 0, 0]); m.cyl('clock', .9, .9, .2, [0, 9.4, 4.9], 20, [HALF, 0, 0]);
  m.box('black', [.08, .62, .06], [0, 9.65, 5.02]); m.box('black', [.45, .08, .06], [.2, 9.4, 5.02], [0, 0, .5]);
  // arched openings: three doorways in the middle, tall windows in the wings
  for (const x of [-2, 0, 2]) { m.box('glass', [1.3, 2.6, .1], [x, 2.0, 4.8]); m.cyl('glass', .65, .65, .1, [x, 3.3, 4.8], 14, [HALF, 0, 0]); arch(m, 'cream', [x, 3.3, 4.85], .8, .15, .25); m.box('cream', [.16, 2.6, .25], [x - .72, 2.0, 4.85]); m.box('cream', [.16, 2.6, .25], [x + .72, 2.0, 4.85]); }
  for (const x of [-8, -6.2, -4.4, 4.4, 6.2, 8]) {
    m.box('glass', [1.1, 2.2, .1], [x, 2.8, 4.05]); m.cyl('glass', .55, .55, .1, [x, 3.9, 4.05], 14, [HALF, 0, 0]); arch(m, 'cream', [x, 3.9, 4.08], .7, .13, .2);
    m.box('cream', [.14, 2.2, .2], [x - .62, 2.8, 4.07]); m.box('cream', [.14, 2.2, .2], [x + .62, 2.8, 4.07]);
  }
  for (const x of [-1.9, 1.9]) win(m, 'cream', 'glass', [x, 6.9, 4.8], [1.1, 1.3]);
  // platform canopy on slender posts, with a lit band along its edge
  m.box('iron', [15.6, .22, 3.6], [0, 4.9, 5.9]); m.box('iron', [15.6, .16, .2], [0, 4.6, 7.7]);
  for (let i = 0; i < 6; i++) { const x = -7.2 + i * 2.88; m.cyl('iron', .09, .09, 4.8, [x, 2.4, 7.5], 8); m.box('lamp', [.36, .14, .2], [x, 4.3, 7.62]); }
  for (const x of [-8.6, 8.6]) m.box('stone', [.4, .5, 8.6], [x, .95, 0]);
  return m;
}

function libraryBuilding() {
  const m = new Model('library_building', {
    stone: mat('#e6dfcf', .88), stone_dark: mat('#bdb5a2', .9), copper: mat('#5d9c8a', .55, .35), roof: mat('#4f5359', .6, .1), glass: glassMat('#243541', .78), wood: mat('#3b2b1e', .85), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), gold: mat('#d3a62e', .4, .7),
  });
  m.stairs('stone_dark', { width: 8.4, steps: 5, rise: .44, run: .5 }, [0, 0, 6.9]);
  m.box('stone_dark', [16.6, 1.1, 10], [0, .55, 0]);
  m.box('stone', [16, 7.4, 9], [0, 4.8, 0]); m.box('stone_dark', [16.3, .45, 9.3], [0, 8.7, 0]); m.box('stone_dark', [16.3, .3, 9.3], [0, 1.2, 0]);
  // balustrade along the roof edge
  for (let i = 0; i < 17; i++) m.box('stone', [.22, .6, .22], [-7.9 + i * .98, 9.2, 4.45]);
  m.box('stone', [16.3, .16, .3], [0, 9.55, 4.45]);
  // portico: six columns, entablature and pediment
  m.box('stone', [9.6, 1.1, 2.4], [0, 1.65, 5.7]);
  for (let i = 0; i < 6; i++) column(m, 'stone', [-3.9 + i * 1.56, 2.2, 6.5], .36, 6.2);
  m.box('stone_dark', [9.8, .9, 2.4], [0, 8.85, 5.7]);
  m.prism('stone', [[-4.9, 0], [4.9, 0], [0, 1.9]], 2.4, [0, 9.3, 5.7]);
  m.prism('stone_dark', [[-3.8, 0], [3.8, 0], [0, 1.3]], .2, [0, 9.45, 6.95]);
  m.box('wood', [2.2, 4.2, .2], [0, 3.3, 4.55]); m.box('stone_dark', [2.8, .3, .3], [0, 5.5, 4.6]);
  for (const s of [-1, 1]) { m.box('lamp', [.3, .3, .3], [s * 1.7, 4.6, 4.7]); }
  // tall windows of the reading rooms in both wings, two storeys
  for (const x of [-6.5, -4.4, 4.4, 6.5]) for (const y of [3.4, 7.3]) { win(m, 'stone_dark', 'glass', [x, y, 4.52], [1.1, y > 5 ? 1.5 : 2.6]); if (y < 5) m.box('stone_dark', [1.5, .2, .35], [x, 4.95, 4.58]); }
  for (const f of [1, 3]) facade(m, 'stone_dark', 'glass', f, [-2.8, 0, 2.8], [3.4, 7.3], 8, [1.1, 1.8]);
  facade(m, 'stone_dark', 'glass', 2, [-6.5, -4.3, -2.1, 0, 2.1, 4.3, 6.5], [3.4, 7.3], 4.5, [1.1, 1.8]);
  // low dome on a drum, with a gold lantern
  m.cyl('stone', 3.2, 3.2, 1.8, [0, 10.3, -.4], 20); m.cyl('stone_dark', 3.4, 3.4, .3, [0, 9.45, -.4], 20); m.cyl('stone_dark', 3.3, 3.3, .22, [0, 11.3, -.4], 20);
  m.lathe('copper', [[0, 0], [3, 0], [3.1, .25], [2.7, 1.4], [1.9, 2.4], [1, 3], [.4, 3.3], [0, 3.4]], [0, 11.4, -.4], 20);
  m.cyl('stone', .35, .45, .9, [0, 15.2, -.4], 10); cone(m, 'gold', .3, .03, .9, [0, 15.6, -.4], 8);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; m.box('glass', [.5, .8, .1], [Math.cos(a) * 3.2, 10.3, -.4 + Math.sin(a) * 3.2], [0, -a + HALF, 0]); }
  return m;
}

function artMuseum() {
  const m = new Model('art_museum', {
    white: mat('#efeeea', .75), concrete: mat('#aeb0b0', .85), glass: mat('#5b7f97', .12, .5), dark: mat('#2c3035', .6, .2), steel: mat('#8d949a', .4, .7),
    red: mat('#c43a2e', .7), yellow: mat('#e1b53a', .7), blue: mat('#2b5e9b', .7), wood: mat('#6e5139', .8),
  });
  m.box('concrete', [22, .5, 14], [0, .25, 0]);
  m.stairs('concrete', { width: 7, steps: 3, rise: .17, run: .5 }, [0, 0, 5.2]);
  m.box('glass', [14, 4.2, 9], [0, 2.6, -.4]);
  for (const x of [-6.5, -4.3, -2.1, 0, 2.1, 4.3, 6.5]) { m.box('white', [.4, 4.2, .4], [x, 2.6, 4.3]); }
  m.box('dark', [2.4, 3.2, .12], [0, 2.1, 4.1]);
  // the cantilevered upper volume with a long slot window and blind side panels
  m.box('white', [20, 5.6, 11.5], [0, 7.6, 1.5]);
  m.box('dark', [14.5, .9, .1], [0, 8.4, 7.28]); m.box('glass', [14.3, .7, .08], [0, 8.4, 7.3]);
  for (const x of [-9, -6, -3, 3, 6, 9]) m.box('dark', [.14, 5.6, .12], [x, 7.6, 7.27]);
  m.box('dark', [20.2, .3, 11.7], [0, 4.7, 1.5]);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) m.box('concrete', [.1, 5.2, .5], [s * 10.04, 7.6, -3.2 + i * 2.4]);
  // saw-tooth skylights on the flat roof
  for (let i = 0; i < 3; i++) m.prism('glass', [[-3.4, 0], [3.4, 0], [3.4, .9], [-3.4, 1.6]], 2.6, [0, 10.4, -2.6 + i * 3.4], [0, HALF, 0]);
  m.box('concrete', [20.2, .25, 11.7], [0, 10.5, 1.5]);
  // hanging banners
  for (const [x, c] of [[-4.6, 'red'], [0, 'yellow'], [4.6, 'blue']]) { m.box(c, [1.5, 3.4, .06], [x, 6.4, 7.42]); m.box('steel', [1.7, .08, .08], [x, 8.15, 7.42]); }
  return m;
}

function victorianMansion() {
  const m = new Model('victorian_mansion', {
    wall: mat('#e8dcc2', .85), trim: mat('#f4f2ea', .8), green: mat('#3e5f4f', .8), roof: mat('#4b4f5b', .6, .1), stone: mat('#8d867a', .95), brick: mat('#8d4a3b', .9),
    glass: glassMat('#26343f', .78), wood: mat('#40301f', .85), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), copper: mat('#5d9c8a', .55, .35),
  });
  m.box('stone', [11.4, .7, 8.9], [0, .35, 0]);
  m.box('wall', [11, 5.6, 8.5], [0, 3.5, 0]); m.box('trim', [11.2, .22, 8.7], [0, 3.55, 0]); m.box('trim', [11.2, .3, 8.7], [0, 6.35, 0]);
  gable(m, 'roof', 9.6, 3.6, .3, 11.6, [0, 6.5, 0], [0, HALF, 0]);
  // front cross-gable over a projecting bay
  m.box('wall', [4.4, 5.6, 2.2], [2.2, 3.5, 5.3]); m.prism('wall', [[-2.2, 0], [2.2, 0], [0, 2.4]], 2.2, [2.2, 6.3, 5.3]); gable(m, 'roof', 5.4, 2.55, .28, 3.2, [2.2, 6.4, 5.2]);
  win(m, 'trim', 'glass', [2.2, 2.5, 6.42], [1.4, 1.8]); win(m, 'trim', 'glass', [2.2, 5.0, 6.42], [1.4, 1.5]); win(m, 'trim', 'glass', [2.2, 7.4, 6.42], [.7, .9]);
  // round corner turret with a conical roof
  m.cyl('wall', 1.6, 1.6, 7.2, [-4.1, 4.3, 3.6], 16); m.cyl('trim', 1.75, 1.75, .25, [-4.1, 7.9, 3.6], 16);
  m.cyl('roof', .04, 2.05, 3.4, [-4.1, 9.7, 3.6], 16); cone(m, 'copper', .12, .02, .8, [-4.1, 11.3, 3.6], 6);
  for (const y of [2.8, 5.2]) for (const ang of [-1.25, -.45, .35]) { win(m, 'trim', 'glass', [-4.1 + Math.sin(ang) * 1.6, y, 3.6 + Math.cos(ang) * 1.6], [.55, 1.1], ang, false); }
  // wraparound porch on slim posts
  m.box('wood', [2.6, .25, 2.2], [-1.1, 1.0, 5.4]); m.box('wood', [3, .2, 2.5], [-1.1, 3.6, 5.4], [.06, 0, 0]);
  for (const x of [-2.2, 0]) { m.cyl('trim', .09, .09, 2.5, [x, 2.3, 6.4], 8); m.box('trim', [.12, .55, .06], [x, 1.5, 6.4]); }
  m.stairs('stone', { width: 1.6, steps: 3, rise: .37, run: .4 }, [-1.1, 0, 6.5]);
  m.box('wood', [1.1, 2.2, .1], [-1.1, 2.0, 4.28]);
  win(m, 'trim', 'glass', [-1.1, 5.2, 4.28], [.9, 1.4]);
  for (const f of [1, 3]) facade(m, 'trim', 'glass', f, [-2.4, 0, 2.4], [2.7, 5.2], 5.5, [.9, 1.5]);
  facade(m, 'trim', 'glass', 2, [-3, 0, 3], [2.7, 5.2], 4.25, [.9, 1.5]);
  for (const x of [-3.6, 4.2]) { m.box('brick', [.9, 3.4, .9], [x, 8.4, -1.3]); m.box('stone', [1.1, .16, 1.1], [x, 10.15, -1.3]); }
  return m;
}

function apartmentBlock() {
  const m = new Model('apartment_block', {
    wall: mat('#d9d2c2', .88), wall2: mat('#b7aea0', .88), concrete: mat('#a8a8a5', .85), glass: glassMat('#2c3d49', .78), rail: glassMat('#9bb7c4', .55),
    a: mat('#c5573d', .75), b: mat('#3f7a8c', .75), c: mat('#d6a73a', .75), dark: mat('#3a3d42', .7), tank: mat('#b9bec2', .5, .5), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }),
  });
  m.box('dark', [17.4, .7, 8.4], [0, .35, 0]);
  m.box('wall', [14, 15.4, 8], [-1.5, 8.4, 0]); m.box('wall2', [3.4, 16.4, 8.4], [7.9, 8.9, 0]); m.box('concrete', [14.2, .35, 8.2], [-1.5, 16.25, 0]); m.box('concrete', [3.6, .35, 8.6], [7.9, 17.25, 0]);
  const accents = ['a', 'b', 'c', 'b'];
  for (let floor = 0; floor < 5; floor++) {
    const y = 3.6 + floor * 2.95;
    for (let i = 0; i < 4; i++) {
      const x = -6.3 + i * 3.6;
      m.box('glass', [1.9, 2.1, .1], [x, y, 4.05]); m.box('concrete', [3, .22, 1.5], [x, y - 1.2, 4.75]);
      m.box(accents[(i + floor) % 4], [3, 1, .08], [x, y - .55, 5.47]);
      for (const s of [-1.45, 1.45]) m.box('concrete', [.08, 1, 1.5], [x + s, y - .55, 4.75]);
      m.box('wall2', [1.9, .1, 1.2], [x, y + 1.5, 4.7]);
    }
    facade(m, 'concrete', 'glass', 3, [-2.4, 2.4], [y], 8.5, [1.1, 1.3], false); facade(m, 'concrete', 'glass', 2, [-6.3, -2.7, 0.9, 4.5], [y], 4, [1.4, 1.3], false);
    m.box('glass', [.7, 1.5, .08], [7.9, y, 4.26]);
  }
  m.box('dark', [3, 3.3, .12], [-1.5, 1.95, 4.05]); m.box('concrete', [4.4, .25, 2], [-1.5, 3.7, 4.9]);
  for (const x of [-3, 0]) m.cyl('concrete', .08, .08, 3.4, [x, 2, 5.8], 8);
  m.box('lamp', [.4, .2, .2], [-1.5, 3.5, 4.2]);
  // roof: parapet, water tank on a frame, ventilation boxes
  m.box('wall2', [14.2, .5, .25], [-1.5, 16.6, 4.1]); m.box('wall2', [14.2, .5, .25], [-1.5, 16.6, -4.1]);
  m.cyl('tank', 1.2, 1.2, 2.2, [-3.5, 18.6, -1], 16); for (const [x, z] of [[-4.4, -1.9], [-2.6, -1.9], [-4.4, -.1], [-2.6, -.1]]) m.cyl('dark', .08, .08, 1.5, [x, 17.2, z], 6);
  m.box('concrete', [1.8, 1.1, 1.4], [2.5, 17, -1.5]); m.box('concrete', [1.2, .9, 1.2], [4.5, 16.9, 1]);
  return m;
}

function timberTavern() {
  const m = new Model('timber_tavern', {
    stone: mat('#8a8579', .95), plaster: mat('#eadfc4', .9), beam: mat('#4a3322', .88), roof: mat('#6a3b2c', .75), wood: mat('#5b4028', .85), glass: glassMat('#3a4a52', .7), iron: mat('#2a2a2c', .5, .6),
    lamp: mat('#ffd98a', .3, 0, { emissive: '#d99b3a' }), barrel: mat('#7a5230', .8), sign: mat('#c9a14a', .7), red: mat('#8a2a24', .8),
  });
  m.box('stone', [9.4, 3.2, 7.4], [0, 1.6, 0]);
  m.box('plaster', [10.2, 3, 8.2], [0, 4.7, 0]); m.box('beam', [10.4, .3, 8.4], [0, 3.35, 0]); m.box('beam', [10.4, .3, 8.4], [0, 6.2, 0]);
  // half-timbering: posts, a rail and braces on the front and the sides
  for (let i = 0; i < 6; i++) m.box('beam', [.22, 2.8, .22], [-4.5 + i * 1.8, 4.7, 4.18]);
  for (const x of [-3.6, 3.6]) { bar(m, 'beam', [x - .9, 3.5, 4.2], [x + .9, 5.9, 4.2], .18, .14); bar(m, 'beam', [x + .9, 3.5, 4.2], [x - .9, 5.9, 4.2], .18, .14); }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) m.box('beam', [.14, 2.8, .22], [s * 5.12, 4.7, -3.3 + i * 1.65]);
  for (const x of [-1.8, 1.8]) win(m, 'beam', 'glass', [x, 4.8, 4.2], [.9, 1.2]);
  // steep roof with the ridge along x, a stone chimney and two dormers
  m.prism('roof', [[-5.1, 0], [0, 3.9], [5.1, 0], [5.1, -.3], [0, 3.6], [-5.1, -.3]], 10.8, [0, 6.35, 0], [0, HALF, 0]);
  m.box('stone', [1, 3.6, 1], [3.8, 7.6, -1.6]); m.box('stone', [1.2, .2, 1.2], [3.8, 9.5, -1.6]);
  for (const x of [-2.6, 2.4]) { m.box('plaster', [1.5, 1.4, 1.4], [x, 7.5, 3.6]); gable(m, 'roof', 2, .9, .15, 1.8, [x, 8.2, 3.6]); win(m, 'beam', 'glass', [x, 7.5, 4.32], [.6, .7], 0, false); }
  // entrance: plank door under a small hood, stone steps, a hanging sign on an iron bracket
  m.box('wood', [1.4, 2.4, .14], [-.3, 1.4, 3.75]); m.box('beam', [1.8, .2, 1.1], [-.3, 2.85, 4.2], [.0, 0, 0]);
  m.stairs('stone', { width: 2.2, steps: 2, rise: .2, run: .4 }, [-.3, 0, 3.9]);
  win(m, 'beam', 'glass', [-3.1, 2.1, 3.72], [1.0, 1.1]); win(m, 'beam', 'glass', [2.5, 2.1, 3.72], [1.0, 1.1]);
  bar(m, 'iron', [3.6, 3.1, 4.2], [3.6, 3.1, 5.7], .07);
  m.box('sign', [.08, 1, .9], [3.6, 2.4, 5.4]); m.cyl('red', .22, .22, .5, [3.6, 2.4, 5.4], 10, [0, 0, HALF]);
  for (const x of [-3.3, 3.7]) { cone(m, 'barrel', .38, .42, .9, [x, 0, 4.8], 12); for (const y of [.25, .65]) m.cyl('iron', .43, .43, .05, [x, y, 4.8], 12); }
  m.box('lamp', [.22, .3, .22], [-1.4, 2.7, 3.9]); m.box('lamp', [.22, .3, .22], [.8, 2.7, 3.9]);
  return m;
}

function brickWarehouse() {
  const m = new Model('brick_warehouse', {
    brick: mat('#8f3f33', .92), course: mat('#a85647', .92), stone: mat('#b7ae9b', .9), roof: mat('#454a50', .6, .1), wood: mat('#3b2a1b', .85), iron: mat('#27282a', .55, .5), glass: glassMat('#222e36', .75), white: mat('#e8e3d5', .85),
  });
  m.box('stone', [9.6, .8, 20.6], [0, .4, 0]);
  m.box('brick', [9, 6.8, 20], [0, 4.2, 0]);
  for (let i = 0; i < 5; i++) m.box('course', [9.04, .12, 20.04], [0, 1.6 + i * 1.3, 0]);
  m.box('white', [9.2, .3, 20.2], [0, 7.5, 0]);
  m.prism('brick', [[-4.5, 0], [4.5, 0], [0, 2.4]], 20, [0, 7.6, 0]); gable(m, 'roof', 10.4, 2.7, .26, 20.8, [0, 7.65, 0]);
  m.prism('white', [[-3.6, 0], [3.6, 0], [0, 1.9]], .2, [0, 7.7, 10.05]);
  // big arched cart door in the gable end, with a hoist beam and a loft door above
  m.box('wood', [3, 3.2, .14], [0, 2.4, 10.05]); m.cyl('wood', 1.5, 1.5, .14, [0, 4, 10.05], 18, [HALF, 0, 0]); arch(m, 'stone', [0, 4, 10.1], 1.65, .2, .3);
  m.box('stone', [.4, 3.2, .3], [-1.7, 2.4, 10.1]); m.box('stone', [.4, 3.2, .3], [1.7, 2.4, 10.1]);
  for (const x of [-.75, .75]) { m.box('iron', [.06, 4.4, .06], [x, 2.9, 10.14]); }
  m.box('iron', [3, .06, .06], [0, 2.4, 10.14]);
  m.box('wood', [1.2, 1.6, .12], [0, 6.2, 10.05]); m.box('white', [1.5, .2, .3], [0, 7.1, 10.1]);
  m.box('wood', [.22, .22, 1.6], [0, 8.9, 10.7]); m.cyl('iron', .18, .18, .1, [0, 8.9, 11.3], 10, [0, HALF, 0]); m.box('iron', [.05, 1.2, .05], [0, 8.2, 11.3]);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = -8 + i * 3.2;
    for (const y of [2.9, 5.7]) { m.box('glass', [.1, 1.4, .8], [s * 4.5, y, z]); m.cyl('glass', .4, .4, .1, [s * 4.5, y + .7, z], 12, [0, 0, HALF]); arch(m, 'stone', [s * 4.52, y + .7, z], .5, .1, .12); }
  }
  m.box('wood', [.14, 2, 2], [4.55, 1.9, -9.0]);
  for (const x of [-1.6, 1.6]) { m.box('stone', [1, .24, 1], [x, .3, 10.2]); }
  return m;
}

function concreteWarehouse() {
  const m = new Model('concrete_warehouse', {
    concrete: mat('#b4b3ae', .88), joint: mat('#8c8b87', .9), shutter: mat('#7f8a93', .5, .5), shutter_dark: mat('#5e676e', .5, .5), dock: mat('#9c9a95', .9), yellow: mat('#e1b92f', .65), glass: glassMat('#2c3d49', .75), dark: mat('#34373b', .7), vent: mat('#c2c6c9', .5, .5), red: mat('#c0392b', .7),
  });
  m.box('dock', [18.4, 1.2, 2.2], [0, .6, 7.1]);
  m.box('concrete', [20, 7, 12], [0, 4.7, 0]); m.box('joint', [20.2, .3, 12.2], [0, 8.35, 0]);
  for (let i = 1; i < 10; i++) m.box('joint', [.1, 6.8, .06], [-10 + i * 2, 4.7, 6.02]);
  for (let i = 0; i < 4; i++) { const x = -6 + i * 4; m.box('shutter', [3.2, 3.6, .14], [x, 3.4, 6.08]); for (let k = 0; k < 8; k++) m.box('shutter_dark', [3.2, .06, .16], [x, 1.8 + k * .45, 6.08]); m.box('dark', [3.8, .3, .3], [x, 5.35, 6.12]); m.box('red', [3.2, .25, 2.3], [x, 5.1, 7.2]); }
  for (const x of [-8.2, -4, 0, 4, 8.2]) m.cyl('yellow', .12, .12, 1.1, [x, 1.75, 8.1], 8);
  for (let i = 0; i < 4; i++) m.box('vent', [1.4, 1, 1.4], [-6 + i * 4, 9, -1 + (i % 2) * 2]);
  m.box('dark', [20.4, .5, .3], [0, 8.9, 6]); m.box('dark', [20.4, .5, .3], [0, 8.9, -6]);
  // office annex
  m.box('concrete', [4.4, 4, 5], [-12.2, 2, 2]); m.box('glass', [3.8, 2, .1], [-12.2, 2.4, 4.55]); m.box('dark', [4.6, .3, 5.2], [-12.2, 4.15, 2]); m.box('dark', [1.1, 2.2, .1], [-13.6, 1.3, 4.55]);
  return m;
}

function hospitalBuilding() {
  const m = new Model('hospital_building', {
    wall: mat('#f1f1ee', .8), band: glassMat('#5f8fae', .6), frame: mat('#cfd4d6', .6), red: mat('#c8352e', .65), green: mat('#3e7d5a', .75), concrete: mat('#b2b3b0', .85),
    glass: glassMat('#25343f', .75), dark: mat('#3a3d42', .7), white: mat('#ffffff', .6), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), steel: mat('#8d949a', .4, .7),
  });
  m.box('concrete', [22.4, .6, 11.4], [0, .3, 0]);
  m.box('wall', [22, 14.4, 10.6], [0, 7.8, 0]); m.box('frame', [22.3, .4, 10.9], [0, 15.2, 0]);
  m.box('wall', [8, 15.6, 3.2], [0, 8.4, 6.5]); m.box('frame', [8.3, .4, 3.5], [0, 16.4, 6.5]);
  for (const s of [-1, 1]) for (let f = 0; f < 4; f++) {
    const y = 3.4 + f * 3.4;
    for (let i = 0; i < 3; i++) { const x = s * (5.2 + i * 2.2); m.box('frame', [1.7, 1.5, .1], [x, y, 5.35]); m.box('band', [1.5, 1.3, .08], [x, y, 5.39]); m.box('frame', [.06, 1.3, .06], [x, y, 5.45]); }
  }
  for (let f = 0; f < 4; f++) { const y = 3.4 + f * 3.4; m.box('frame', [6.6, 1.7, .1], [0, y, 8.12]); m.box('band', [6.4, 1.5, .08], [0, y, 8.16]); for (const x of [-2.1, 0, 2.1]) m.box('frame', [.07, 1.5, .06], [x, y, 8.22]); }
  m.box('glass', [3.4, 2.8, .12], [0, 1.9, 8.12]); m.box('dark', [5, .3, 2.2], [0, 3.6, 8.9]); for (const x of [-2.2, 2.2]) m.cyl('steel', .08, .08, 3.6, [x, 1.8, 9.9], 8);
  // red cross high on the central bay
  m.box('red', [1.6, .5, .06], [0, 14.5, 8.14]); m.box('red', [.5, 1.6, .06], [0, 14.5, 8.14]);
  m.box('green', [3.6, .5, .08], [0, 13.1, 8.14]);
  // ambulance canopy on the left wing
  m.box('dark', [8, .3, 4.4], [-7.5, 3.9, 7.4]); for (const [x, z] of [[-11, 9.4], [-4, 9.4]]) m.cyl('steel', .09, .09, 3.8, [x, 1.9, z], 8);
  m.box('red', [8, .22, .1], [-7.5, 3.75, 9.64]); m.box('glass', [2.2, 2.4, .1], [-7.5, 1.7, 5.35]);
  // helipad on the roof
  m.box('green', [7, .12, 7], [-5.5, 15.5, -.4]); m.box('white', [.45, .06, 3.2], [-6.9, 15.58, -.4]); m.box('white', [.45, .06, 3.2], [-4.1, 15.58, -.4]); m.box('white', [2.4, .06, .45], [-5.5, 15.58, -.4]);
  m.box('concrete', [3, 1.4, 2.4], [6.5, 16.2, -1.5]);
  return m;
}

function nagayaRow() {
  const m = new Model('nagaya_row', {
    plaster: mat('#efe9db', .9), wood: mat('#4a3322', .88), dark: mat('#2c2119', .9), tile: mat('#383c42', .6, .1), tile_edge: mat('#23262a', .6, .1), glass: glassMat('#2b3640', .6),
    stone: mat('#807a70', .95), lamp: mat('#ffd98a', .3, 0, { emissive: '#d99b3a' }), indigo: mat('#2a3c6e', .9), red: mat('#a62b2b', .9), green: mat('#3c6b4a', .9), brown: mat('#7b5434', .9),
  });
  const w = 4.6, n = 4, total = w * n;
  m.box('stone', [total + .4, .35, 7.4], [0, .18, 0]);
  m.box('dark', [total, 3.5, 7], [0, 2.1, 0]); m.box('plaster', [total, 3.3, 7], [0, 5.5, 0]); m.box('wood', [total + .2, .3, 7.2], [0, 3.85, 0]);
  gable(m, 'tile', 8.8, 2.8, .3, total + 1.4, [0, 7.15, 0], [0, HALF, 0]); gable(m, 'tile_edge', 8.9, 2.85, .12, total + 1.5, [0, 7.2, 0], [0, HALF, 0]);
  m.prism('plaster', [[-3.4, 0], [3.4, 0], [0, 2.4]], total, [0, 7.15, 0], [0, HALF, 0]);
  // hisashi: the lean-to eave over the shopfronts
  m.box('tile', [total + .6, .16, 1.9], [0, 3.55, 4.1], [.3, 0, 0]);
  const noren = ['indigo', 'red', 'green', 'brown'];
  for (let i = 0; i < n; i++) {
    const x = -total / 2 + w * (i + .5);
    m.box('wood', [.22, 3.5, .22], [x - w / 2, 2.1, 3.6]);
    m.box('wood', [1.6, 2.5, .1], [x - 1, 1.6, 3.55]); for (let k = 0; k < 7; k++) m.box('dark', [.05, 2.5, .06], [x - 1.7 + k * .23, 1.6, 3.62]);
    m.box(noren[i], [1.5, .95, .06], [x + 1, 2.6, 3.66]); m.box('wood', [1.7, .1, .1], [x + 1, 3.15, 3.66]);
    for (let k = 0; k < 6; k++) m.box('dark', [.05, 1.05, .06], [x + .3 + k * .28, 1.3, 3.6]); m.box('wood', [1.7, .06, .08], [x + 1, 1.7, 3.6]);
    m.box('wood', [1.9, .45, .08], [x - 1, 3.1, 3.64]);
    m.box('stone', [2.2, .2, .6], [x - 1, .3, 3.9]);
    // upper floor: a lattice window with a small sill
    m.box('wood', [1.7, 1.3, .12], [x, 5.35, 3.52]); for (let k = 0; k < 6; k++) m.box('dark', [.05, 1.2, .06], [x - .65 + k * .26, 5.35, 3.6]);
    m.box('wood', [2, .12, .3], [x, 4.65, 3.65]);
    m.box('lamp', [.26, .4, .26], [x + 1.9, 2.9, 3.9]);
  }
  for (const x of [-total / 2, total / 2]) m.box('wood', [.26, 6.8, .26], [x, 3.8, 3.5]);
  return m;
}

// ---------------------------------------------------------------- foliage helpers

// An Euler for a part whose local +y should point along azimuth `yaw` (0 = +Z, pi/2 = +X) after tilting `pitch` away from straight up.
const pose = (yaw, pitch) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))); return [e.x, e.y, e.z]; };
const aim = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
// A thin flat box standing from `base`, leaning `lean` radians toward azimuth a (a grass blade, a straw, a stem).
function stalk(m, material, [x, y, z], a, lean, h, w, t = w) {
  const d = [Math.sin(a) * Math.sin(lean), Math.cos(lean), Math.cos(a) * Math.sin(lean)];
  m.box(material, [w, h, t], [x + d[0] * h / 2, y + d[1] * h / 2, z + d[2] * h / 2], pose(a, lean));
  return [x + d[0] * h, y + d[1] * h, z + d[2] * h];
}
// A flat feathery leaf lying along azimuth a and elevation e from `base`, with a notched outline; returns its tip.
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
// A flat fan (a palm leaf): a notched sector of radius r spreading `spread` radians about its local +y, lying along (a, e).
function fan(m, material, base, a, e, r, spread = 3.3, teeth = 14) {
  const pts = [[0, 0]];
  for (let k = 0; k <= teeth; k++) { const t = -spread / 2 + spread * k / teeth, rr = r * (k % 2 ? .72 : 1); pts.push([Math.sin(t) * rr, Math.cos(t) * rr]); }
  m.prism(material, pts, .03, base, pose(a + Math.PI, -HALF + e));
}
// Places geometry in a tilted local frame (for a flower head that faces a direction).
function framed(origin, pitch, yaw = 0) {
  const frame = new THREE.Matrix4().compose(new THREE.Vector3(...origin), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  return (m, material, geometry, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
    geometry.applyMatrix4(frame.clone().multiply(local));
    return m.add(material, geometry);
  };
}
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d), cylGeo = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);

// ---------------------------------------------------------------- trees

function cherrySapling() {
  const m = new Model('cherry_sapling', {
    bark: mat('#4b3527', .9), pink: mat('#f2b0c6', .85), pink2: mat('#f7cfdc', .85), white: mat('#fcebf0', .85), leaf: mat('#86b86b', .85), stake: mat('#8c6e48', .85), tie: mat('#d2bd84', .9), petal: mat('#f3bfd0', .95),
  });
  const rnd = seeded(11);
  limb(m, 'bark', [0, 0, 0], [.04, 2.5, -.03], .15, .07, 8);
  const ends = [[-1.0, 3.1, .25], [.95, 3.3, -.3], [.15, 4.2, .45], [-.4, 3.8, -.85], [.55, 3.7, .85]];
  [[1.6, -.02], [1.9, 0], [2.2, .04], [2.3, -.02], [2.0, .03]].forEach(([y, x], i) => limb(m, 'bark', [x, y, 0], ends[i], .07, .03, 6));
  for (const [x, y, z] of ends) for (let k = 0; k < 3; k++) {
    const roll = rnd(), tint = roll < .4 ? 'pink' : roll < .75 ? 'pink2' : 'white';
    m.sphere(tint, .3 + rnd() * .22, [x + (rnd() - .5) * .8, y + (rnd() - .35) * .6, z + (rnd() - .5) * .8], [1, .85, 1], 9);
  }
  for (let k = 0; k < 3; k++) m.sphere('leaf', .22, [(rnd() - .5) * 1.6, 3 + rnd() * 1.2, (rnd() - .5) * 1.6], [1, .8, 1], 8);
  for (let k = 0; k < 9; k++) m.cyl('petal', .13, .13, .012, [(rnd() - .5) * 2.2, .01, (rnd() - .5) * 2.2], 7);
  limb(m, 'stake', [.5, 0, .18], [.48, 2.1, .16], .045, .035, 6); bar(m, 'tie', [.5, 1.5, .17], [.02, 1.5, .02], .04); bar(m, 'tie', [.49, 1.0, .17], [.03, 1.0, .01], .04);
  return m;
}

function japaneseMaple() {
  const m = new Model('japanese_maple', {
    bark: mat('#4a3a30', .9), red: mat('#b81f24', .85), crimson: mat('#d2362b', .85), orange: mat('#e0702a', .85), deep: mat('#8f1a22', .88), gold: mat('#e8a22e', .85), litter: mat('#c3452b', .95),
  });
  const rnd = seeded(23);
  limb(m, 'bark', [0, 0, 0], [-.3, 1.7, .1], .2, .1, 8); limb(m, 'bark', [.1, 0, .05], [.55, 1.9, -.1], .16, .09, 8); limb(m, 'bark', [-.1, 1.2, 0], [-1.2, 2.2, .3], .09, .05, 6); limb(m, 'bark', [.3, 1.4, 0], [1.3, 2.3, -.4], .09, .05, 6);
  const tones = ['red', 'crimson', 'orange', 'red', 'deep', 'gold', 'crimson'];
  const ring = (count, radius, y, size, jitter) => { for (let i = 0; i < count; i++) { const a = i * Math.PI * 2 / count + rnd() * .5; m.sphere(tones[Math.floor(rnd() * tones.length)], size * (.85 + rnd() * .3), [Math.cos(a) * radius, y + (rnd() - .5) * jitter, Math.sin(a) * radius], [1.15, .5, 1.15], 9); } };
  ring(7, 1.7, 2.1, 1.0, .3); ring(6, 1.05, 2.75, .95, .25); ring(4, .5, 3.3, .8, .2); m.sphere('red', .85, [0, 3.45, 0], [1.2, .5, 1.2], 9); m.sphere('orange', .7, [-.1, 1.95, 0], [1.4, .45, 1.4], 9);
  for (let k = 0; k < 10; k++) m.cyl('litter', .16, .16, .012, [(rnd() - .5) * 4.4, .01, (rnd() - .5) * 4.4], 7);
  return m;
}

function lombardyPoplar() {
  const m = new Model('lombardy_poplar', { bark: mat('#5a4a3a', .9), a: mat('#4e7d36', .85), b: mat('#5f9142', .85), c: mat('#456f30', .85), d: mat('#78a653', .85) });
  const rnd = seeded(3);
  limb(m, 'bark', [0, 0, 0], [0, 2.8, 0], .24, .12, 8);
  const radii = [.95, 1.15, 1.22, 1.18, 1.08, .95, .8, .6, .38], tones = ['a', 'b', 'c', 'a', 'd', 'b', 'a', 'c', 'b'];
  radii.forEach((r, i) => m.sphere(tones[i], r, [(rnd() - .5) * .2, 1.9 + i * 1.05, (rnd() - .5) * .2], [1, 1.4, 1], 9));
  m.cyl('b', .02, .3, 1.3, [0, 11.3, 0], 8);
  return m;
}

function japaneseCedar() {
  const m = new Model('japanese_cedar', { bark: mat('#7a4a34', .92), a: mat('#2f5a35', .88), b: mat('#3a6b3d', .88), c: mat('#2c5030', .88), d: mat('#476f3f', .88) });
  m.cyl('bark', .2, .5, 13, [0, 6.5, 0], 10);
  const tones = ['a', 'b', 'c', 'd'];
  for (let i = 0; i < 9; i++) { const r = 2.15 * Math.pow(1 - i / 10.5, 1.05); m.cyl(tones[i % 4], .08, r, 2.3, [0, 3.2 + i * 1.12, 0], 12); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26; m.cyl('c', .05, .55, 1.0, [Math.cos(a) * 1.1, 2.7 + i * .5, Math.sin(a) * 1.1], 8, [Math.sin(a) * .3, 0, -Math.cos(a) * .3]); }
  return m;
}

function hollowDeadOak() {
  const m = new Model('hollow_dead_oak', { bark: mat('#5e5448', .95), dark: mat('#403830', .95), light: mat('#8a7e6c', .95), hollow: mat('#14110e', .95), fungus: mat('#c8a46a', .8), moss: mat('#5c6b3a', .95) });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .3; limb(m, 'bark', [Math.cos(a) * .5, .8, Math.sin(a) * .5], [Math.cos(a) * 2.0, 0, Math.sin(a) * 2.0], .4, .16, 7); }
  m.cyl('bark', .95, 1.3, 4.6, [0, 2.7, 0], 12);
  for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; m.box('dark', [.16, 3.8, .22], [Math.cos(a) * 1.14, 2.6, Math.sin(a) * 1.14], [0, -a, 0]); }
  [[.62, .95, 1.6, 0], [.35, .8, .9, 1.1], [.7, -.3, 2.1, 2.2], [.5, -.9, .6, 3.3], [.3, .1, 1.3, 4.4], [.6, .6, .8, 5.5]].forEach(([r, x, h, a]) => m.cyl('light', .1, .42, h, [Math.cos(a) * .62, 4.9 + h / 2 - .1, Math.sin(a) * .62], 6, [(Math.sin(a) * x) * .2, 0, 0]));
  m.sphere('hollow', .6, [0, 2.2, 1.02], [.85, 1.6, .5], 10);
  m.add('light', new THREE.TorusGeometry(.6, .12, 6, 14), [0, 2.2, 1.18], [0, 0, 0], [.9, 1.6, .55]);
  limb(m, 'bark', [.3, 4.1, 0], [2.5, 5.2, .4], .4, .15, 7); limb(m, 'bark', [-.3, 3.8, -.2], [-2.1, 4.7, -.6], .34, .13, 7);
  limb(m, 'bark', [1.6, 4.7, .25], [2.2, 6.1, .1], .13, .05, 5); limb(m, 'bark', [2.0, 5.0, .35], [3.0, 5.6, .3], .1, .04, 5); limb(m, 'bark', [-1.3, 4.4, -.4], [-1.8, 5.9, -.2], .12, .05, 5);
  for (const [x, y, z] of [[1.0, 2.0, .6], [-.9, 1.4, .7], [.8, 3.3, -.8]]) m.cyl('fungus', .42, .42, .09, [x, y, z], 10, [0, 0, 0]);
  for (let i = 0; i < 4; i++) m.sphere('moss', .35, [Math.cos(i * 1.7) * 1.15, .25, Math.sin(i * 1.7) * 1.15], [1.2, .5, 1.2], 7);
  return m;
}

function snowyFir() {
  const m = new Model('snowy_fir', { bark: mat('#4a3a2c', .9), green: mat('#2a4d36', .88), green2: mat('#34603f', .88), snow: mat('#f4f7fa', .95), ice: mat('#dfe9f2', .9) });
  m.cyl('bark', .22, .38, 2.6, [0, 1.3, 0], 8);
  for (let i = 0; i < 7; i++) {
    const r = 2.25 - i * .3, y = 1.5 + i * .95;
    m.cyl(i % 2 ? 'green2' : 'green', .06, r, 1.9, [0, y + .95, 0], 12); m.cyl('snow', .05, r * .88, 1.15, [0, y + 1.28, 0], 12); m.cyl('ice', r * .7, r * .78, .08, [0, y + .55, 0], 12);
  }
  m.cyl('snow', .02, .22, .55, [0, 8.55, 0], 8);
  for (const [x, z, s] of [[1.7, .9, .55], [-1.4, 1.3, .6], [.6, -1.8, .5], [-1.2, -1.2, .45]]) m.sphere('snow', s, [x, .1, z], [1.5, .35, 1.2], 8);
  return m;
}

function coconutPalm() {
  const m = new Model('coconut_palm', { trunk: mat('#8a7a64', .92), trunk2: mat('#6e5f4c', .92), frond: mat('#3e8a3c', .8), frond2: mat('#559b45', .8), rib: mat('#7a8a45', .85), nut: mat('#6b5a2c', .85), nut2: mat('#7fa04a', .85) });
  const top = [1.7, 8.2, 0], pts = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [top[0] * Math.pow(t, 1.7), top[1] * t, 0]; });
  for (let i = 0; i < 10; i++) limb(m, i % 2 ? 'trunk2' : 'trunk', pts[i], pts[i + 1], .36 - i * .017, .36 - (i + 1) * .017, 8);
  const rnd = seeded(31);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI * 2 / 12 + rnd() * .25, up = .42 + rnd() * .22, tip1 = blade(m, i % 2 ? 'frond' : 'frond2', top, a, up, 2.6, .78, 9);
    bar(m, 'rib', top, tip1, .06, .04); blade(m, i % 2 ? 'frond' : 'frond2', tip1, a, -.38 - rnd() * .2, 2.4, .66, 9);
  }
  for (let i = 0; i < 5; i++) { const a = i * 1.3; m.sphere(i % 2 ? 'nut' : 'nut2', .24, [top[0] + Math.cos(a) * .38, top[1] - .45 + (i % 2) * .08, Math.sin(a) * .38], [1, 1.15, 1], 8); }
  return m;
}

function windmillPalm() {
  const m = new Model('windmill_palm', { fibre: mat('#5b4631', .95), fibre2: mat('#74593a', .95), leaf: mat('#3f7a3a', .8), leaf2: mat('#4f8d45', .8), stalk: mat('#6f8a3f', .85), dead: mat('#8a7048', .95) });
  limb(m, 'fibre', [0, 0, 0], [.1, 4.7, 0], .3, .22, 10);
  for (let i = 0; i < 9; i++) m.box(i % 2 ? 'fibre2' : 'fibre', [.1, 1.2, .16], [Math.cos(i * .7) * .27 + .02, .7 + i * .42, Math.sin(i * .7) * .27], [0, -i * .7, 0]);
  const top = [.1, 4.7, 0], rnd = seeded(9);
  for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9 + rnd() * .2, ed = aim(a, .95), end = [top[0] + ed[0] * 1.0, top[1] + ed[1] * 1.0, top[2] + ed[2] * 1.0]; bar(m, 'stalk', top, end, .05, .04); fan(m, i % 2 ? 'leaf' : 'leaf2', end, a, 1.0, 1.35); }
  for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7 + .4, ed = aim(a, .4), end = [top[0] + ed[0] * 1.2, top[1] - .1 + ed[1] * 1.2, top[2] + ed[2] * 1.2]; bar(m, 'stalk', [top[0], top[1] - .1, top[2]], end, .05, .04); fan(m, i % 2 ? 'leaf2' : 'leaf', end, a, .1, 1.25); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05; m.box('dead', [.1, .8, .22], [Math.cos(a) * .3 + .1, 4.2, Math.sin(a) * .3], [0, -a, .25]); }
  return m;
}

// ---------------------------------------------------------------- plants

function ricePlants() {
  const m = new Model('rice_plants', { mud: mat('#5a4a32', .35), leaf: mat('#6fa845', .85), leaf2: mat('#82b955', .85), head: mat('#cbb45a', .8), head2: mat('#a89a4c', .85) });
  m.cyl('mud', 1.1, 1.15, .14, [0, .07, 0], 18);
  const rnd = seeded(5);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = -.7 + i * .47 + (rnd() - .5) * .1, z = -.7 + j * .47 + (rnd() - .5) * .1;
    for (let k = 0; k < 5; k++) {
      const a = rnd() * Math.PI * 2, lean = .2 + rnd() * .35, h = .7 + rnd() * .35, tip = stalk(m, k % 2 ? 'leaf' : 'leaf2', [x, .12, z], a, lean, h, .05, .014);
      if (k === 0) stalk(m, i % 2 ? 'head' : 'head2', tip, a, lean + 1, .32, .08, .06);
    }
  }
  return m;
}

function wheatSheaf() {
  const m = new Model('wheat_sheaf', { straw: mat('#c9ab5c', .85), ear: mat('#a8812f', .85), rope: mat('#6b4a2a', .9), stubble: mat('#a58f50', .95) });
  m.cyl('stubble', 1.0, 1.0, .05, [0, .03, 0], 14);
  for (let s = 0; s < 3; s++) {
    const sa = s * Math.PI * 2 / 3 + .3, cx = Math.cos(sa) * .42, cz = Math.sin(sa) * .42, shift = [-cx * .42, -cz * .42];
    for (let j = 0; j < 11; j++) {
      const a = j * Math.PI * 2 / 11, ca = Math.cos(a), sn = Math.sin(a), b = [cx + ca * .24, .05, cz + sn * .24], t = [cx + ca * .05 + shift[0], .74, cz + sn * .05 + shift[1]], h = [cx + ca * .17 + shift[0], 1.13, cz + sn * .17 + shift[1]], e = [cx + ca * .21 + shift[0], 1.4, cz + sn * .21 + shift[1]];
      bar(m, 'straw', b, t, .035); bar(m, 'straw', t, h, .035); bar(m, 'ear', h, e, .075, .05);
    }
    m.cyl('rope', .11, .11, .08, [cx + shift[0] * .9, .66, cz + shift[1] * .9], 8);
  }
  return m;
}

function cosmosPatch() {
  const m = new Model('cosmos_patch', { stem: mat('#5d8a3e', .85), leaf: mat('#6f9b4a', .85), pink: mat('#e8689c', .8), light: mat('#f4a6c4', .8), white: mat('#f6f1f4', .8), magenta: mat('#c93a7e', .8), eye: mat('#e8b92a', .8) });
  const rnd = seeded(17), tones = ['pink', 'light', 'white', 'magenta', 'pink', 'light'];
  for (let i = 0; i < 9; i++) {
    const x = (rnd() - .5) * 1.8, z = (rnd() - .5) * 1.8, h = .8 + rnd() * .5, top = [x + (rnd() - .5) * .3, h, z + (rnd() - .5) * .3];
    limb(m, 'stem', [x, 0, z], top, .025, .018, 5);
    for (let k = 0; k < 3; k++) { const a = rnd() * 6.28; stalk(m, 'leaf', [x + (top[0] - x) * (.2 + k * .2), h * (.2 + k * .2), z + (top[2] - z) * (.2 + k * .2)], a, 1.0, .3, .05, .012); }
    for (let f = 0; f < (i < 2 ? 2 : 1); f++) {
      const fx = top[0] + f * .18, fy = h - f * .22 + .03, fz = top[2] + f * .08, tone = tones[Math.floor(rnd() * tones.length)];
      m.sphere('eye', .05, [fx, fy + .02, fz], [1, .6, 1], 6);
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m.box(tone, [.19, .012, .075], [fx + Math.cos(a) * .115, fy, fz + Math.sin(a) * .115], [0, -a, .12]); }
    }
  }
  return m;
}

function sunflowerCluster() {
  const m = new Model('sunflower_cluster', { stem: mat('#5c8a38', .85), leaf: mat('#4f8035', .85), disc: mat('#4a2f1a', .9), petal: mat('#f1bf1f', .75), petal2: mat('#e5a512', .75), soil: mat('#6a5238', .95) });
  m.cyl('soil', .8, .9, .08, [0, .04, 0], 12);
  [[-.35, -.1, 1.95], [.4, .15, 2.25], [.05, .5, 1.7], [.55, -.4, 2.05]].forEach(([x, z, h], n) => {
    limb(m, 'stem', [x, 0, z], [x, h, z - .12], .06, .045, 6);
    for (const [k, y] of [[0, .55], [1, .95], [2, 1.4]]) { const a = k * 2.1 + n; stalk(m, 'leaf', [x, y, z - .02], a, 1.15, .5, .34, .014); }
    const place = framed([x, h + .02, z - .12], HALF - .35, 0);
    place(m, 'disc', cylGeo(.27, .27, .1, 14));
    for (let k = 0; k < 14; k++) { const a = k * Math.PI * 2 / 14; place(m, k % 2 ? 'petal' : 'petal2', boxGeo(.22, .014, .1), [Math.cos(a) * .33, 0, Math.sin(a) * .33], [0, -a, 0]); }
  });
  return m;
}

function wisteriaPergola() {
  const m = new Model('wisteria_pergola', { wood: mat('#6a5038', .88), leaf: mat('#5a8a3c', .85), leaf2: mat('#6f9b48', .85), violet: mat('#8a63c7', .8), lilac: mat('#a98ade', .8), white: mat('#e8def5', .8), stone: mat('#9a9286', .95) });
  for (const x of [-2, 0, 2]) for (const z of [-1.4, 1.4]) { m.box('wood', [.18, 2.6, .18], [x, 1.3, z]); m.box('stone', [.4, .14, .4], [x, .07, z]); }
  for (const z of [-1.4, 1.4]) m.box('wood', [4.6, .16, .16], [0, 2.6, z]);
  for (let i = 0; i < 9; i++) m.box('wood', [.1, .1, 3.4], [-2.1 + i * .525, 2.74, 0]);
  const rnd = seeded(19);
  for (let i = 0; i < 16; i++) m.sphere(i % 2 ? 'leaf' : 'leaf2', .5 + rnd() * .3, [(rnd() - .5) * 4.2, 2.95 + rnd() * .25, (rnd() - .5) * 2.8], [1.3, .5, 1.2], 8);
  for (let i = 0; i < 38; i++) {
    const x = (rnd() - .5) * 4.0, z = (rnd() - .5) * 2.6, len = .55 + rnd() * .65, tone = rnd() < .55 ? 'violet' : rnd() < .8 ? 'lilac' : 'white';
    m.cyl(tone, .08, .015, len, [x, 2.62 - len / 2, z], 6); m.cyl('leaf', .025, .025, .3, [x + .05, 2.5, z], 4);
  }
  m.box('wood', [3.2, .1, .5], [0, .5, 1.1]); for (const x of [-1.4, 1.4]) m.box('wood', [.1, .5, .4], [x, .25, 1.1]);
  return m;
}

function lotusPatch() {
  const m = new Model('lotus_patch', { water: mat('#3d5e57', .15, .3), pad: mat('#4f8a49', .8), pad2: mat('#5f9a55', .8), stem: mat('#6a8a4a', .85), pink: mat('#f2a3c0', .75), pink2: mat('#f8c5d8', .75), eye: mat('#e8c240', .8), pod: mat('#7a8a3a', .85) });
  m.cyl('water', 1.8, 1.8, .12, [0, .06, 0], 22);
  const rnd = seeded(41);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, rad = .4 + (i % 4) * .38, x = Math.cos(a) * rad, z = Math.sin(a) * rad, r = .4 + rnd() * .25; m.cyl(i % 2 ? 'pad' : 'pad2', r, r, .04, [x, .15 + (i % 3) * .01, z], 14); m.cyl('stem', .012, .012, .12, [x, .12, z], 4); }
  [[-.6, -.3, 1.25, 0], [.7, .4, 1.05, 1], [.1, -.9, 1.35, 2], [-.3, .85, .9, 3]].forEach(([x, z, h, n]) => {
    limb(m, 'stem', [x, .1, z], [x + .05, h, z], .025, .02, 5);
    const place = framed([x + .05, h, z], .12 * (n - 1.5), 0);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + n * .2; place(m, k % 2 ? 'pink' : 'pink2', boxGeo(.3, .02, .12), [Math.cos(a) * .17, .08, Math.sin(a) * .17], [0, -a, .65]); }
    for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; place(m, 'pink2', boxGeo(.22, .02, .1), [Math.cos(a) * .08, .12, Math.sin(a) * .08], [0, -a, 1.15]); }
    place(m, 'eye', cylGeo(.05, .07, .08, 8), [0, .1, 0]);
  });
  for (const [x, z, h] of [[.95, -.55, .7], [-1.0, .35, .8], [.2, 1.1, .6]]) { limb(m, 'stem', [x, .1, z], [x, h, z], .02, .02, 5); m.sphere('pink', .1, [x, h + .08, z], [1, 1.5, 1], 7); }
  for (const [x, z] of [[-.9, -.8], [.5, -1.1]]) { limb(m, 'stem', [x, .1, z], [x, .85, z], .02, .02, 5); m.cyl('pod', .12, .07, .1, [x, .9, z], 8); }
  return m;
}

function reedClump() {
  const m = new Model('reed_clump', { mud: mat('#4e4332', .4), reed: mat('#8aa05a', .85), reed2: mat('#a2b46a', .85), dry: mat('#b5a678', .9), plume: mat('#bdae88', .9) });
  m.cyl('mud', .8, .92, .1, [0, .05, 0], 12);
  const rnd = seeded(13);
  for (let i = 0; i < 28; i++) {
    const a = rnd() * Math.PI * 2, rad = rnd() * .55, x = Math.cos(a) * rad, z = Math.sin(a) * rad, h = 1.6 + rnd() * 1.0, lean = .05 + rnd() * .3, la = rnd() * 6.28;
    const tip = stalk(m, i % 3 ? 'reed' : i % 2 ? 'reed2' : 'dry', [x, .08, z], la, lean, h, .055, .02);
    if (i % 3 === 0) m.sphere('plume', .07, [tip[0], tip[1] + .1, tip[2]], [.6, 2.6, .6], 6);
  }
  return m;
}

function treeFern() {
  const m = new Model('tree_fern', { fibre: mat('#5a4330', .95), frond: mat('#2f7d3a', .8), frond2: mat('#3f9247', .8), crook: mat('#6fa04a', .8) });
  m.cyl('fibre', .3, .36, 1.6, [0, .8, 0], 9);
  for (let i = 0; i < 6; i++) { const a = i * 1.05; m.box('fibre', [.07, 1.2, .1], [Math.cos(a) * .3, .7 + (i % 2) * .15, Math.sin(a) * .3], [0, -a, 0]); }
  const top = [0, 1.6, 0], rnd = seeded(27);
  for (let i = 0; i < 11; i++) {
    const a = i * Math.PI * 2 / 11 + rnd() * .3, mat1 = i % 2 ? 'frond' : 'frond2', tip = blade(m, mat1, top, a, .55 + rnd() * .2, 1.7, .52, 10);
    bar(m, 'fibre', top, tip, .04, .03); blade(m, mat1, tip, a, -.28 - rnd() * .2, 1.6, .42, 10);
  }
  for (let i = 0; i < 3; i++) m.sphere('crook', .12, [Math.cos(i * 2.1) * .12, 1.85, Math.sin(i * 2.1) * .12], [1, 1.4, 1], 6);
  return m;
}

// ---------------------------------------------------------------- cliffs and rocks

function cliffFacePanel() {
  const m = new Model('cliff_face_panel', {
    s1: mat('#8a8173', .95), s2: mat('#9c917f', .95), s3: mat('#7b7265', .95), s4: mat('#a89f8c', .95), s5: mat('#6c655a', .95), moss: mat('#5d7040', .95), grass: mat('#6f9a4a', .95), soil: mat('#6d5a43', .95),
  });
  const rnd = seeded(8), layers = [1.45, 1.2, 1.5, 1.1, 1.35], tones = ['s1', 's2', 's3', 's4', 's5'];
  let y = 0;
  layers.forEach((h, li) => {
    let x = -6;
    while (x < 5.9) {
      let w = 1.5 + rnd() * 1.6; if (6 - (x + w) < 1.2) w = 6 - x;
      const depth = 3.0 + rnd() * 1.3, hh = h + (rnd() - .5) * .3, front = -2.1 + depth, tone = rnd() < .22 ? tones[(li + 1) % 5] : tones[li % 5];
      m.box(tone, [w + .02, hh, depth], [x + w / 2, y + hh / 2, -2.1 + depth / 2]);
      if (rnd() < .4) m.sphere('moss', .38, [x + w / 2 + (rnd() - .5) * .6, y + hh, front - .25], [1.6, .3, .8], 6);
      x += w;
    }
    y += h;
  });
  [[-4.2, 1.5, 1.2, 71], [-.8, 3.4, 1.4, 72], [3.1, 2.2, 1.3, 73], [4.6, 4.6, 1.0, 74], [-3.6, 5.3, 1.1, 75]].forEach(([x, hy, r, sd], i) => rock(m, tones[(i + 1) % 5], { radius: r, seed: sd, squash: [1.4, .85, 1], rough: .3, detail: 1 }, [x, hy, 1.2 + (i % 2) * .5]));
  m.box('soil', [12.04, .35, 3.6], [0, y + .1, -.5]);
  for (let i = 0; i < 6; i++) m.sphere('grass', 1.15, [-5 + i * 2 + 1, y + .4, -.4 + (i % 2) * .5], [1.4, .4, 1.5], 8);
  for (const [x, z, r, s] of [[-4.5, 2.4, .8, 31], [-1.6, 2.7, .6, 32], [1.5, 2.5, .9, 33], [4.2, 2.3, .7, 34], [5.4, 1.6, .5, 35]]) rock(m, rnd() < .5 ? 's3' : 's1', { radius: r, seed: s, squash: [1.3, .8, 1.1], rough: .3, detail: 1 }, [x, r * .35, z]);
  return m;
}

function craggyRockMountain() {
  const m = new Model('craggy_rock_mountain', { r1: mat('#7d766b', .95), r2: mat('#8f877a', .95), r3: mat('#6a645a', .95), r4: mat('#9a9284', .95), moss: mat('#5d7040', .95), grass: mat('#6f9a4a', .95), scree: mat('#85796a', .95) });
  const lumps = [
    [4.3, 1, [1.05, 1.55, 1], [0, 4.2, 0], 'r2', 3], [3.0, 2, [1.1, 1.4, 1], [-3.3, 2.6, 1.2], 'r1', 2], [2.8, 3, [1, 1.35, 1.1], [3.4, 2.4, -1], 'r3', 2], [2.4, 4, [1.2, 1.1, 1], [1.0, 1.8, 3.6], 'r4', 2],
    [2.4, 5, [1, 1.25, 1], [-2.2, 3.5, -3.0], 'r1', 2], [1.9, 6, [1, 1.5, 1], [1.8, 7.4, .3], 'r3', 2], [1.6, 7, [1, 1.7, 1], [-1.0, 8.9, -.2], 'r4', 2], [1.3, 8, [1, 1.4, 1], [.4, 10.2, .1], 'r2', 2],
    [1.6, 9, [1.3, .9, 1.1], [-4.0, 1.1, -2.0], 'r3', 1], [1.4, 10, [1.3, .9, 1.2], [4.1, 1.0, 1.8], 'r1', 1], [1.2, 11, [1.2, .8, 1.2], [-2.9, .8, 3.7], 'r4', 1],
  ];
  for (const [radius, seed, squash, pos, tone, detail] of lumps) rock(m, tone, { radius, seed, squash, rough: .3, detail }, pos);
  for (const [x, y, z, r] of [[-3.3, 4.9, 2.7, 1.0], [2.0, 3.6, 3.1, .9], [-4.4, 2.5, .8, .8]]) m.sphere('grass', r, [x, y, z], [1.6, .45, 1.3], 8);
  for (let i = 0; i < 6; i++) { const a = i * 1.1; rock(m, 'scree', { radius: .35 + (i % 3) * .1, seed: 40 + i, squash: [1.2, .8, 1], rough: .3, detail: 1 }, [Math.cos(a) * 4.6, .1, Math.sin(a) * 4.4]); }
  return m;
}

function naturalRockArch() {
  const m = new Model('natural_rock_arch', { r1: mat('#8c7e6a', .95), r2: mat('#a09078', .95), r3: mat('#7a6d5b', .95), r4: mat('#b3a48c', .95), moss: mat('#5d7040', .95), grass: mat('#6f9a4a', .95) });
  const tones = ['r1', 'r2', 'r3', 'r4'], rnd = seeded(6);
  for (const s of [-1, 1]) {
    [[.9, 1.8, 1.25, 1], [2.5, 1.7, 1.2, 2], [3.9, 1.55, 1.1, 3]].forEach(([y, r, sy, k]) => rock(m, tones[(k + (s > 0 ? 1 : 0)) % 4], { radius: r, seed: k * 3 + (s > 0 ? 1 : 0), squash: [1.05, sy, 1.15], rough: .3, detail: 2 }, [s * 4.3 + (rnd() - .5) * .3, y, (rnd() - .5) * .4]));
  }
  for (let i = 0; i < 11; i++) {
    const th = Math.PI * (.93 - i * .086), x = Math.cos(th) * 4.2, y = 4.3 + Math.sin(th) * 3.3, r = 1.45 - Math.abs(i - 5) * .02;
    rock(m, tones[i % 4], { radius: r, seed: 20 + i, squash: [1.0, 1.0, 1.2], rough: .3, detail: 1 }, [x, y, (rnd() - .5) * .3]);
  }
  for (const [x, y, z, r] of [[-1.6, 7.4, 0, 1.0], [1.0, 7.6, -.2, .9], [-3.6, 6.2, .2, .7]]) m.sphere('grass', r, [x, y, z], [1.6, .45, 1.4], 8);
  for (const [x, z, r, s] of [[-2.2, 1.8, .6, 51], [2.4, 2.0, .7, 52], [.3, 2.4, .45, 53]]) rock(m, 'r3', { radius: r, seed: s, squash: [1.3, .8, 1.1], rough: .3, detail: 1 }, [x, r * .3, z]);
  return m;
}

function megalithBoulder() {
  const m = new Model('megalith_boulder', { stone: mat('#7e7a72', .95), stone2: mat('#908b82', .95), stone3: mat('#6c6861', .95), moss: mat('#5d7040', .95), crack: mat('#1d1b19', .95), grass: mat('#6f9a4a', .95) });
  const main = rock(m, 'stone', { radius: 3.1, seed: 2, squash: [1.25, .95, 1.0], rough: .34, detail: 1, floor: -.5 }, [0, 2.2, 0]);
  rock(m, 'stone2', { radius: 1.6, seed: 5, squash: [1.2, .85, 1.1], rough: .32, detail: 1 }, [-3.7, .9, 1.3]); rock(m, 'stone3', { radius: 1.3, seed: 8, squash: [1.3, .8, 1.1], rough: .32, detail: 1 }, [3.5, .7, 2.0]);
  rock(m, 'stone2', { radius: .8, seed: 12, squash: [1.3, .8, 1.1], rough: .3, detail: 1 }, [-1.5, .3, 3.9]); rock(m, 'stone3', { radius: .65, seed: 14, squash: [1.3, .8, 1.1], rough: .3, detail: 1 }, [2.2, .25, 3.6]);
  const [fx, fy, fz] = main.point(0, .25, 1);
  m.box('crack', [.14, 2.4, .5], [fx, 2.2 + fy, fz - .12], [0, 0, .05]);
  const [tx, ty, tz] = main.point(-.2, 1, .1); m.sphere('moss', 1.0, [tx, 2.2 + ty - .1, tz], [1.5, .3, 1.3], 8);
  const [sx, sy, sz] = main.point(.9, .5, .3); m.sphere('moss', .5, [sx, 2.2 + sy - .1, sz], [.6, 1.3, 1], 7);
  for (let i = 0; i < 4; i++) m.sphere('grass', .55, [-3.8 + i * 2.3, .15, 4.6 - (i % 2) * .5], [1.4, .45, 1.2], 7);
  return m;
}

function rockLedge() {
  const m = new Model('rock_ledge', { r1: mat('#857b6c', .95), r2: mat('#968c7b', .95), r3: mat('#716859', .95), r4: mat('#a39a88', .95), shadow: mat('#1e1b18', .98), moss: mat('#5d7040', .95), grass: mat('#6f9a4a', .95) });
  rock(m, 'r2', { radius: 3.3, seed: 3, squash: [1.5, 1.15, .9], rough: .28, detail: 2 }, [0, 2.7, -1.9]);
  rock(m, 'r1', { radius: 1.7, seed: 7, squash: [1, 1.5, 1.1], rough: .3, detail: 2 }, [-3.5, 1.9, .3]); rock(m, 'r3', { radius: 1.6, seed: 9, squash: [1, 1.4, 1.1], rough: .3, detail: 2 }, [3.4, 1.7, .5]);
  m.box('shadow', [4.6, 2.5, 2.6], [0, 1.45, -.3]);
  m.box('r1', [8.2, .7, 3.8], [0, 3.1, .3]); m.box('r4', [7.4, .55, 3.4], [.1, 3.75, .1]); m.box('r3', [6.4, .6, 3.0], [-.2, 4.3, -.1]);
  for (const x of [-2, 0, 2]) m.box('r3', [.35, .5, .3], [x, 2.62, 2.0 + (x === 0 ? .1 : 0)]);
  for (const [x, y, z, r] of [[-1.8, 4.75, -.3, 1.0], [1.5, 4.7, .1, .9], [3.2, 3.6, .8, .6]]) m.sphere('grass', r, [x, y, z], [1.6, .4, 1.4], 8);
  m.sphere('moss', .6, [-3.0, 3.5, 2.1], [1.7, .3, .9], 7);
  for (const [x, z, r, s] of [[-2.8, 2.4, .7, 61], [2.6, 2.3, .8, 62], [.6, 2.9, .5, 63]]) rock(m, 'r3', { radius: r, seed: s, squash: [1.3, .8, 1.1], rough: .3, detail: 1 }, [x, r * .3, z]);
  return m;
}

function quartzCluster() {
  const m = new Model('quartz_cluster', { base: mat('#4d4a46', .95), base2: mat('#615d57', .95), quartz: mat('#e6e0ef', .12, .1), rose: mat('#e9c4d4', .12, .1), smoky: mat('#9a8aa6', .12, .1), amethyst: mat('#7c58b8', .12, .1) });
  rock(m, 'base', { radius: .95, seed: 4, squash: [1.5, .5, 1.3], rough: .3, detail: 1 }, [0, .22, 0]); rock(m, 'base2', { radius: .6, seed: 6, squash: [1.4, .5, 1.2], rough: .3, detail: 1 }, [-.9, .12, .4]);
  const rnd = seeded(15), tones = ['quartz', 'quartz', 'rose', 'smoky', 'amethyst', 'quartz'];
  const crystal = (tone, [x, y, z], a, tilt, len, r) => {
    const d = [Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)], body = len * .7, tip = len * .3, rot = pose(a, tilt);
    m.cyl(tone, r, r, body, [x + d[0] * body / 2, y + d[1] * body / 2, z + d[2] * body / 2], 6, rot);
    m.cyl(tone, .02, r, tip, [x + d[0] * (body + tip / 2), y + d[1] * (body + tip / 2), z + d[2] * (body + tip / 2)], 6, rot);
  };
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2, rad = rnd() * .7, big = i < 6;
    crystal(tones[Math.floor(rnd() * tones.length)], [Math.cos(a) * rad, .3, Math.sin(a) * rad], a + (rnd() - .5) * .6, .12 + rnd() * .5, big ? 2.0 + rnd() * 1.1 : .8 + rnd() * 1.2, big ? .2 + rnd() * .1 : .1 + rnd() * .08);
  }
  return m;
}

function gravestoneRow() {
  const m = new Model('gravestone_row', { grass: mat('#5f8a40', .95), soil: mat('#6d5a43', .95), stone: mat('#aaa79f', .92), stone2: mat('#8e8b84', .92), moss: mat('#5d7040', .95), flower: mat('#d6d0c4', .85), red: mat('#b8362d', .85) });
  m.box('grass', [6.8, .15, 2.2], [0, .075, 0]);
  [-2.6, -1.3, 0, 1.3, 2.6].forEach((x, i) => {
    m.sphere('soil', .5, [x, .16, .65], [.8, .22, 1.2], 7); m.box('stone2', [.9, .2, .4], [x, .25, -.1]);
    if (i % 2 === 0) { m.box(i === 2 ? 'stone2' : 'stone', [.7, .9, .16], [x, .8, -.1]); m.cyl(i === 2 ? 'stone2' : 'stone', .35, .35, .16, [x, 1.25, -.1], 10, [HALF, 0, 0]); }
    else { m.box('stone', [.2, 1.25, .14], [x, .95, -.1]); m.box('stone', [.78, .2, .14], [x, 1.2, -.1]); }
    m.sphere('moss', .2, [x + (i % 2 ? .25 : -.25), .45, .02], [1.2, .5, .6], 5);
  });
  for (const [x, c] of [[-1.3, 'flower'], [1.3, 'red'], [2.6, 'flower']]) { m.cyl('grass', .015, .015, .22, [x + .1, .26, .9], 4); m.sphere(c, .06, [x + .1, .4, .9], [1, .7, 1], 5); }
  return m;
}

// ---------------------------------------------------------------- vehicles

// A flat plan shape (x, z points, bow at +z) as a slab of thickness t whose middle is at y; sx and sz scale it.
const plan = (m, material, pts, t, y, sx = 1, sz = sx) => m.prism(material, pts.map(([x, z]) => [x * sx, z * sz]), t, [0, y, 0], [HALF, 0, 0]);
// A wheel with its axle along x: tyre and hub. w is the tread width.
function wheel(m, tyre, hub, [x, y, z], r, w) {
  m.cyl(tyre, r, r, w, [x, y, z], 16, [0, 0, HALF]); m.cyl(hub, r * .55, r * .55, w + .03, [x, y, z], 10, [0, 0, HALF]);
}

function rowboat() {
  const m = new Model('rowboat', { hull: mat('#3f6d8c', .7), hull2: mat('#f0ece0', .7), dark: mat('#5a3d22', .85), wood: mat('#9a6a3c', .8), inner: mat('#c9a56a', .8), rope: mat('#d6c9a0', .9), iron: mat('#2b2b2d', .5, .6) });
  const outline = [[0, 2.3], [.38, 1.75], [.6, .75], [.64, -.3], [.57, -1.35], [.42, -1.95], [-.42, -1.95], [-.57, -1.35], [-.64, -.3], [-.6, .75], [-.38, 1.75]];
  [[.08, .6, 'dark'], [.22, .78, 'hull'], [.36, .9, 'hull'], [.5, 1, 'hull2']].forEach(([y, s, c]) => plan(m, c, outline, .16, y, s, .88 + s * .12));
  plan(m, 'inner', outline, .04, .6, .92, .94);
  for (const y of [.68, .8]) outline.forEach((a, i) => { const b = outline[(i + 1) % outline.length]; bar(m, y > .75 ? 'hull2' : 'hull', [a[0] * 1.02, y, a[1]], [b[0] * 1.02, y, b[1]], .07, .13); });
  for (const z of [1.0, -.1, -1.15]) m.box('wood', [1.1 - Math.max(0, z - 1) * .5, .07, .3], [0, .82, z]);
  for (const s of [-1, 1]) { bar(m, 'wood', [s * .3, .88, 1.5], [s * .34, .88, -1.8], .05); m.box('wood', [.14, .03, .55], [s * .3, .88, 1.7]); m.box('iron', [.06, .09, .1], [s * .62, .8, -.1]); }
  m.torus('rope', .13, .035, [0, .66, 1.6], [HALF, 0, 0], Math.PI * 2, 5, 12); m.box('iron', [.2, .08, .08], [0, .7, 2.0]);
  return m;
}

function cargoShip() {
  const m = new Model('cargo_ship', {
    red: mat('#8e2b25', .7), hull: mat('#2b3a4a', .65, .2), deck: mat('#7d8a85', .8), white: mat('#eeeeea', .6), glass: glassMat('#1f2c36', .85), funnel: mat('#b23a2c', .6), black: mat('#1b1c1e', .6), iron: mat('#444a4f', .6, .3),
    c1: mat('#b5372c', .7), c2: mat('#2f5b8a', .7), c3: mat('#d09a2b', .7), c4: mat('#3f7a52', .7), c5: mat('#8a8f93', .7), c6: mat('#e8e2d0', .7), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }),
  });
  const outline = [[0, 10.8], [1.0, 9.3], [1.7, 6.8], [1.9, 2], [1.9, -8], [1.75, -10.2], [-1.75, -10.2], [-1.9, -8], [-1.9, 2], [-1.7, 6.8], [-1.0, 9.3]];
  plan(m, 'red', outline, .8, .4, .96, .985); plan(m, 'hull', outline, 1.7, 1.65); plan(m, 'deck', outline, .14, 2.55, .97, .98);
  outline.forEach((a, i) => { const b = outline[(i + 1) % outline.length]; bar(m, 'iron', [a[0] * .96, 2.85, a[1] * .97], [b[0] * .96, 2.85, b[1] * .97], .07, .5); });
  for (const [w, h, d, y, z] of [[3.2, 1.2, 3.4, 3.25, -7.9], [2.9, 1.1, 2.9, 4.4, -8.0], [2.5, 1.0, 2.4, 5.45, -8.1], [3.5, .8, 1.5, 6.35, -7.3]]) {
    m.box('white', [w, h, d], [0, y, z]); m.box('glass', [w - .3, h * .38, .06], [0, y + .1, z + d / 2 + .03]);
    for (const s of [-1, 1]) m.box('glass', [.06, h * .38, d - .5], [s * (w / 2 + .03), y + .1, z]);
  }
  m.cyl('funnel', .6, .68, 2.0, [0, 6.35, -9.0], 12); m.cyl('black', .58, .6, .38, [0, 7.5, -9.0], 12); bar(m, 'iron', [0, 6.75, -7.3], [0, 9.0, -7.3], .1); m.box('iron', [1.1, .06, .06], [0, 8.4, -7.3]); m.box('lamp', [.2, .12, .12], [0, 6.9, -6.6]);
  const rnd = seeded(33), tones = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
  for (const z of [5.3, 2.2, -.9, -4.0]) for (const x of [-.88, .88]) { const stack = 2 + Math.floor(rnd() * 2); for (let k = 0; k < stack; k++) m.box(tones[Math.floor(rnd() * 6)], [1.4, .98, 2.9], [x, 3.2 + k * 1.0, z]); }
  m.box('iron', [1.4, .7, 1.0], [0, 2.95, 8.5]); m.cyl('iron', .12, .12, .5, [0, 3.45, 8.5], 8, [0, 0, HALF]);
  return m;
}

function tram() {
  const m = new Model('tram', {
    cream: mat('#efe6cf', .55, .15), green: mat('#2f6b4f', .55, .15), roof: mat('#c9ccc8', .6, .3), glass: glassMat('#1f2a33', .85), dark: mat('#222427', .6, .3), door: mat('#3b4a42', .55, .3), iron: mat('#3a3d41', .5, .6),
    tyre: mat('#1b1b1d', .9), hub: mat('#9aa1a6', .4, .7), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }), sign: mat('#ffb347', .4, 0, { emissive: '#8a4a10' }),
  });
  m.prism('cream', [[-6.1, .55], [6.1, .55], [6.3, 1.0], [6.3, 3.1], [5.9, 3.45], [-5.9, 3.45], [-6.3, 3.1], [-6.3, 1.0]], 2.4, [0, 0, 0], TURN);
  m.prism('green', [[-6.12, .55], [6.12, .55], [6.32, 1.0], [6.32, 1.5], [-6.32, 1.5], [-6.32, 1.0]], 2.44, [0, 0, 0], TURN);
  m.box('roof', [2.0, .14, 11.8], [0, 3.5, 0]); for (const z of [2.8, -4.4]) m.box('roof', [1.2, .3, .9], [0, 3.7, z]);
  for (const s of [-1, 1]) {
    for (const z of [-5.0, -3.4, -1.8, 1.8, 3.4, 5.0]) m.box('glass', [.05, 1.0, 1.4], [s * 1.22, 2.45, z]);
    m.box('door', [.07, 2.0, 1.5], [s * 1.22, 1.6, 0]); m.box('glass', [.08, .9, 1.2], [s * 1.23, 2.1, 0]); m.box('dark', [.06, 2.0, .05], [s * 1.25, 1.6, 0]);
    m.box('dark', [.1, .3, 3.4], [s * 1.2, .9, 3.9]); m.box('dark', [.1, .3, 3.4], [s * 1.2, .9, -3.9]);
  }
  m.box('glass', [2.0, 1.25, .05], [0, 2.35, 6.32]); m.box('glass', [2.0, 1.25, .05], [0, 2.35, -6.32]);
  for (const x of [-.8, .8]) { m.box('lamp', [.3, .2, .08], [x, .95, 6.34]); m.box('tail', [.3, .2, .08], [x, .95, -6.34]); }
  m.box('sign', [1.2, .3, .05], [0, 3.15, 6.32]); m.box('iron', [1.6, .18, .22], [0, .62, 6.4]); m.box('iron', [1.6, .18, .22], [0, .62, -6.4]);
  for (const z of [3.9, -3.9]) for (const dz of [-.55, .55]) for (const s of [-1, 1]) wheel(m, 'tyre', 'hub', [s * .85, .4, z + dz], .4, .14);
  bar(m, 'iron', [0, 3.6, -1.6], [0, 4.15, -2.6], .07, .05); bar(m, 'iron', [0, 4.15, -2.6], [0, 4.75, -1.9], .07, .05); m.box('iron', [1.5, .06, .24], [0, 4.8, -1.9]); for (const z of [-1.6, -3.2]) m.box('dark', [.3, .12, .3], [0, 3.62, z]);
  return m;
}

function doubleDecker() {
  const m = new Model('double_decker_bus', {
    red: mat('#c4262e', .5, .2), cream: mat('#e9e0c5', .6), dark: mat('#202225', .6, .3), glass: glassMat('#1f2a33', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8),
    lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }), sign: mat('#ffb347', .4, 0, { emissive: '#8a4a10' }), ad: mat('#e8c34a', .7), iron: mat('#3a3d41', .5, .6),
  });
  m.prism('red', [[-4.7, .5], [4.7, .5], [4.8, .9], [4.8, 4.1], [4.55, 4.4], [-4.55, 4.4], [-4.8, 4.1], [-4.8, .9]], 2.4, [0, 0, 0], TURN);
  m.box('cream', [2.44, .18, 9.7], [0, 2.7, 0]); m.box('cream', [2.0, .1, 9.2], [0, 4.45, 0]); m.box('dark', [2.44, .22, 9.7], [0, .62, 0]);
  for (const s of [-1, 1]) {
    for (const z of [-3.6, -1.8, 0, 1.8, 3.6]) { m.box('glass', [.05, .95, 1.4], [s * 1.21, 1.9, z]); m.box('glass', [.05, .85, 1.4], [s * 1.21, 3.5, z]); }
    m.box('ad', [.05, .35, 5.4], [s * 1.21, 4.12, -.4]); m.box('dark', [.05, 1.8, .06], [s * 1.22, 1.6, -4.4]);
  }
  m.box('glass', [2.1, .85, .05], [0, 1.9, 4.82]); m.box('glass', [2.1, .8, .05], [0, 3.5, 4.82]); m.box('sign', [1.7, .28, .05], [0, 4.1, 4.82]);
  for (const x of [-.8, .8]) { m.box('lamp', [.35, .2, .08], [x, .95, 4.83]); m.box('tail', [.3, .3, .08], [x, 1.1, -4.83]); }
  m.cyl('iron', .04, .04, 2.4, [.8, 1.75, -4.95], 6); m.box('dark', [2.4, .9, .06], [0, 1.6, -4.81]);
  for (const z of [3.2, -2.9]) for (const s of [-1, 1]) { m.cyl('dark', .62, .62, .03, [s * 1.2, .55, z], 16, [0, 0, HALF]); wheel(m, 'tyre', 'hub', [s * 1.12, .5, z], .5, .3); }
  for (const s of [-1, 1]) { m.box('iron', [.2, .06, .12], [s * 1.4, 2.3, 4.5]); m.box('iron', [.04, .5, .1], [s * 1.5, 2.2, 4.5]); }
  return m;
}

function farmTractor() {
  const m = new Model('farm_tractor', {
    body: mat('#3d7a3c', .5, .2), yellow: mat('#e3c13a', .5, .3), dark: mat('#222427', .6, .3), tyre: mat('#1b1b1d', .95), glass: glassMat('#2a3a46', .6), seat: mat('#2d2a27', .85), metal: mat('#7d8387', .4, .7), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }),
  });
  m.prism('body', [[-1.0, .85], [1.9, .85], [2.0, 1.4], [1.85, 1.95], [.9, 2.0], [-1.0, 2.0]], 1.0, [0, .25, 0], TURN);
  m.box('metal', [.9, .7, .06], [0, 1.65, 1.9]); for (let i = 0; i < 4; i++) m.box('dark', [.8, .04, .08], [0, 1.45 + i * .17, 1.93]);
  for (const x of [-.4, .4]) m.box('lamp', [.22, .2, .1], [x, 2.15, 1.95]);
  m.box('dark', [.7, .5, .35], [0, 1.1, 2.25]); m.box('body', [1.0, .5, 1.5], [0, .95, -.75]);
  m.box('glass', [1.45, 1.35, 1.5], [0, 3.1, -.7]); for (const [x, z] of [[-.75, -1.4], [.75, -1.4], [-.75, .0], [.75, .0]]) m.box('body', [.1, 1.45, .1], [x, 3.1, z]); m.box('body', [1.7, .12, 1.9], [0, 3.85, -.7]);
  m.box('seat', [.55, .12, .5], [0, 2.4, -1.0]); m.box('seat', [.55, .55, .1], [0, 2.7, -1.3]); bar(m, 'dark', [0, 2.35, .15], [0, 2.75, .2], .08); m.torus('dark', .22, .03, [0, 2.8, .22], [.7, 0, 0], Math.PI * 2, 5, 12);
  m.cyl('metal', .05, .05, .9, [.38, 2.5, 1.35], 8); m.cyl('dark', .09, .06, .1, [.38, 3.0, 1.35], 8);
  const lug = (x, y, z, R, w, count) => { for (let i = 0; i < count; i++) { const t = i * Math.PI * 2 / count; m.box('tyre', [w, .1, R * .5], [x, y + Math.cos(t) * R, z + Math.sin(t) * R], [t, 0, 0]); } };
  for (const s of [-1, 1]) {
    m.cyl('tyre', .8, .8, .5, [s * 1.2, .85, -.8], 18, [0, 0, HALF]); m.cyl('yellow', .5, .5, .54, [s * 1.2, .85, -.8], 14, [0, 0, HALF]); lug(s * 1.2, .85, -.8, .83, .5, 14);
    m.cyl('tyre', .5, .5, .28, [s * .85, .5, 1.4], 14, [0, 0, HALF]); m.cyl('yellow', .3, .3, .32, [s * .85, .5, 1.4], 10, [0, 0, HALF]);
  }
  m.box('metal', [1.9, .12, .12], [0, .85, 1.4]);
  bar(m, 'metal', [-.45, .8, -1.45], [-.4, 1.0, -2.3], .08); bar(m, 'metal', [.45, .8, -1.45], [.4, 1.0, -2.3], .08); bar(m, 'metal', [0, 1.9, -1.3], [0, 1.2, -2.3], .07); m.box('metal', [1.1, .1, .1], [0, 1.0, -2.3]);
  return m;
}

function helicopter() {
  const m = new Model('rescue_helicopter', {
    white: mat('#f0f0ee', .4, .2), red: mat('#c4262e', .45, .2), glass: mat('#2a4a63', .15, .4), dark: mat('#27292c', .6, .3), skid: mat('#3a3d41', .5, .6), blade: mat('#1d1f22', .55, .2), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), strobe: mat('#c4262e', .4, 0, { emissive: '#8a0f16' }),
  });
  m.sphere('white', 1.1, [0, 1.9, 0], [.95, 1.0, 1.55], 26); m.sphere('glass', 1.02, [0, 2.0, .55], [.9, .92, 1.15], 26);
  m.sphere('white', .9, [0, 1.75, -.9], [.95, .9, 1.4], 14); m.box('red', [2.1, .22, 3.0], [0, 1.4, -.2]);
  limb(m, 'white', [0, 1.9, -1.6], [0, 2.2, -5.6], .46, .14, 10); m.prism('white', [[-.5, 0], [.4, 0], [-.2, 1.9], [-.7, 1.9]], .24, [0, 2.3, -5.5], TURN);
  m.prism('red', [[-.62, 1.05], [-.05, 1.05], [-.2, 1.9], [-.7, 1.9]], .26, [0, 2.3, -5.5], TURN); m.box('white', [1.8, .08, .7], [0, 2.3, -5.3]);
  m.cyl('dark', .12, .12, .06, [.2, 3.7, -5.7], 10, [0, 0, HALF]); for (let k = 0; k < 2; k++) m.box('blade', [.03, .95, .1], [.26, 3.7, -5.7], [k * HALF, 0, 0]);
  m.cyl('dark', .2, .3, .5, [0, 3.1, -.1], 10); m.cyl('skid', .08, .08, .3, [0, 3.45, -.1], 8); m.cyl('dark', .3, .3, .12, [0, 3.65, -.1], 10);
  for (let k = 0; k < 4; k++) { const a = .5 + k * HALF; bar(m, 'blade', [Math.sin(a) * .2, 3.7, -.1 + Math.cos(a) * .2], [Math.sin(a) * 4.7, 3.62, -.1 + Math.cos(a) * 4.7], .26, .04); }
  for (const s of [-1, 1]) { m.cyl('skid', .06, .06, 3.6, [s * 1.1, .25, .1], 8, [HALF, 0, 0]); bar(m, 'skid', [s * .85, 1.05, .9], [s * 1.1, .3, .9], .07); bar(m, 'skid', [s * .85, 1.05, -.8], [s * 1.1, .3, -.8], .07); m.sphere('skid', .07, [s * 1.1, .27, 1.9], [1, 1, 1], 6); }
  m.box('lamp', [.3, .18, .1], [0, 1.45, 1.95]); m.sphere('strobe', .09, [0, 2.9, -5.9], [1, 1, 1], 6);
  return m;
}

// ---------------------------------------------------------------- covers, barriers and a scaffold tower

function sandbagEmplacement() {
  const m = new Model('sandbag_emplacement', { bag: mat('#a08c63', .95), bag2: mat('#92805a', .95), bag3: mat('#b09b72', .95), crate: mat('#5f5a3c', .85), dark: mat('#3a3a32', .9), strap: mat('#4a4636', .9) });
  const rnd = seeded(12), tones = ['bag', 'bag2', 'bag3'], put = (x, y, z, yaw) => m.box(tones[Math.floor(rnd() * 3)], [.62, .24, .42], [x, y, z], [0, yaw + (rnd() - .5) * .08, 0]);
  for (let c = 0; c < 4; c++) {
    const y = .12 + c * .235, off = (c % 2) * .5;
    for (const R of c < 2 ? [1.7, 2.12] : [1.78]) {
      const n = Math.round(Math.PI * R / .62);
      for (let i = 0; i < n; i++) {
        const phi = Math.PI + (i + .5 + off) * Math.PI / n; if (phi > Math.PI * 2 - .02) continue;
        put(Math.cos(phi) * R, y, Math.sin(phi) * R, Math.atan2(-Math.cos(phi), -Math.sin(phi)));
      }
      for (const s of [-1, 1]) for (let k = 0; k < 3 - (c > 1 ? 1 : 0); k++) put(s * R, y, .35 + k * .62 + off * .3, HALF);
    }
  }
  m.box('crate', [.7, .45, .45], [.35, .23, -.7]); m.box('strap', [.72, .06, .12], [.35, .47, -.7]); m.sphere('dark', .16, [-.45, .16, -.55], [1, .75, 1], 8);
  return m;
}

function stackedContainers() {
  const m = new Model('stacked_containers', {
    red: mat('#a53a2f', .6, .3), redR: mat('#8a2e25', .6, .3), blue: mat('#2f5b8a', .6, .3), blueR: mat('#254a70', .6, .3), orange: mat('#c98a2b', .6, .3), orangeR: mat('#a67020', .6, .3), door: mat('#3a3d41', .55, .5), dark: mat('#1d1e20', .6, .4), steel: mat('#8d949a', .4, .7),
  });
  const container = (tone, rib, [x, y, z], yaw) => {
    const put = (local, size, material) => m.box(material, size, at(yaw, local).map((v, i) => v + [x, y, z][i]), [0, yaw, 0]);
    put([0, 1.275, 0], [2.4, 2.55, 6.0], tone);
    for (const s of [-1, 1]) for (let k = 0; k < 12; k++) put([s * 1.215, 1.275, -2.75 + k * .5], [.05, 2.3, .22], rib);
    for (let k = 0; k < 4; k++) put([-.9 + k * .6, 2.58, 0], [.3, .04, 5.6], rib);
    put([0, 1.275, 3.02], [2.3, 2.4, .06], 'door'); put([0, 1.275, 3.06], [.05, 2.4, .04], 'dark');
    for (const dx of [-.9, -.4, .4, .9]) put([dx, 1.275, 3.07], [.04, 2.2, .04], 'steel');
    for (const dx of [-.28, .28]) put([dx, 1.2, 3.08], [.1, .12, .05], 'dark');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { put([sx * 1.15, 2.58, sz * 2.95], [.14, .16, .14], 'dark'); put([sx * 1.15, .08, sz * 2.95], [.14, .16, .14], 'dark'); }
  };
  container('red', 'redR', [-1.25, 0, 0], 0); container('blue', 'blueR', [1.25, 0, 0.3], 0); container('orange', 'orangeR', [0, 2.55, 0], HALF);
  return m;
}

function fenceCorner() {
  const m = new Model('fence_corner', { wood: mat('#8a6a44', .9), wood2: mat('#76593a', .9), cap: mat('#5d442b', .9), stone: mat('#8a867c', .95) });
  const post = (x, z) => { m.box('wood', [.18, 1.35, .18], [x, .68, z]); m.box('cap', [.26, .08, .26], [x, 1.4, z]); m.box('stone', [.32, .12, .32], [x, .06, z]); };
  for (const [x, z] of [[0, 0], [1.6, 0], [3.2, 0], [0, 1.6], [0, 3.2]]) post(x, z);
  for (const y of [.45, .85, 1.2]) { bar(m, 'wood2', [0, y, .1], [3.2, y, .1], .1, .08); bar(m, 'wood2', [.1, y, 0], [.1, y, 3.2], .1, .08); }
  bar(m, 'wood', [1.6, .45, -.1], [3.2, 1.2, -.1], .08, .05); bar(m, 'wood', [-.1, .45, 1.6], [-.1, 1.2, 3.2], .08, .05);
  bar(m, 'wood', [0, .4, -.1], [1.6, 1.2, -.1], .08, .05); bar(m, 'wood', [-.1, .4, 0], [-.1, 1.2, 1.6], .08, .05);
  return m;
}

function farmGate() {
  const m = new Model('farm_gate', { post: mat('#6e5a40', .9), wood: mat('#9a7a50', .88), brace: mat('#85663f', .88), cap: mat('#4f3f2c', .9), iron: mat('#2b2b2d', .5, .6), stone: mat('#8a867c', .95) });
  for (const s of [-1, 1]) {
    m.box('post', [.32, 1.9, .32], [s * 2.4, .95, 0]); frustum(m, 'cap', [.24, .24, .1, .1, .2], [s * 2.4, 1.9, 0]); m.box('stone', [.5, .16, .5], [s * 2.4, .08, 0]);
    m.box('wood', [.1, 1.4, .08], [s * 2.18, .85, 0]); m.box('wood', [.1, 1.4, .08], [s * .16, .85, 0]);
    for (const y of [.3, .65, 1.0, 1.35]) m.box('wood', [2.02, .1, .07], [s * 1.17, y, 0]);
    bar(m, 'brace', [s * 2.18, .3, .06], [s * .16, 1.35, .06], .1, .05);
    for (const y of [.45, 1.2]) m.box('iron', [.5, .07, .1], [s * 2.1, y, .07]);
  }
  m.box('iron', [.22, .14, .12], [0, 1.0, .07]); m.torus('iron', .07, .015, [.13, .92, .09], [0, 0, 0], Math.PI * 2, 5, 10);
  return m;
}

function scaffoldTower() {
  const m = new Model('scaffold_tower', { pipe: mat('#aab0b4', .5, .6), plank: mat('#a98a57', .85), rail: mat('#d9a21a', .6, .4), plate: mat('#555a5e', .7, .4), dark: mat('#34373b', .7) });
  const h = 1.3;
  for (const [x, z] of [[-h, -h], [h, -h], [h, h], [-h, h]]) { m.cyl('pipe', .05, .05, 8.3, [x, 4.15, z], 6); m.box('plate', [.28, .05, .28], [x, .03, z]); m.cyl('dark', .1, .1, .12, [x, .12, z], 6); }
  const corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
  for (const y of [.5, 2.7, 4.9, 7.1]) corners.forEach(([x, z], i) => { const [bx, bz] = corners[(i + 1) % 4]; bar(m, 'pipe', [x, y, z], [bx, y, bz], .07, .07); });
  for (let lift = 0; lift < 3; lift++) corners.forEach(([x, z], i) => { const [bx, bz] = corners[(i + 1) % 4], lo = .5 + lift * 2.2, hi = lo + 2.2; bar(m, 'pipe', (i + lift) % 2 ? [x, lo, z] : [bx, lo, bz], (i + lift) % 2 ? [bx, hi, bz] : [x, hi, z], .06, .06); });
  for (const y of [2.7, 4.9, 7.1]) { m.box('plank', [2.7, .06, 2.7], [0, y + .07, 0]); for (let k = 0; k < 3; k++) m.box('plank', [2.5, .02, .02], [0, y + .11, -.9 + k * .9]); }
  for (const y of [7.7, 8.25]) corners.forEach(([x, z], i) => { const [bx, bz] = corners[(i + 1) % 4]; bar(m, 'rail', [x, y, z], [bx, y, bz], .06, .06); });
  m.box('plank', [2.7, .15, .03], [0, 7.3, h + .05]); m.box('plank', [2.7, .15, .03], [0, 7.3, -h - .05]);
  for (const x of [-.3, .3]) m.cyl('pipe', .035, .035, 7.0, [x, 3.6, h + .2], 5);
  for (let k = 0; k < 23; k++) m.box('pipe', [.6, .035, .035], [0, .35 + k * .3, h + .2]);
  return m;
}

// ---------------------------------------------------------------- landmarks

function castleGate() {
  const m = new Model('castle_gate', {
    stone: mat('#8a867c', .95), stone2: mat('#6f6b63', .95), stone3: mat('#9a958a', .95), wood: mat('#4a3322', .88), iron: mat('#2b2b2d', .5, .6), roof: mat('#8a3b2c', .75), dark: mat('#14110f', .95), cobble: mat('#6a665e', .95), flag: mat('#b8323a', .8), gold: mat('#d3a62e', .4, .7),
  });
  for (const s of [-1, 1]) m.box('stone', [1.9, 9.0, 5.6], [s * 2.55, 4.5, 0]);
  m.box('stone', [7.0, 4.8, 5.6], [0, 6.6, 0]); m.box('stone2', [7.5, .45, 6.1], [0, 9.2, 0]); m.box('cobble', [3.2, .12, 5.6], [0, .06, 0]); m.box('stone2', [3.4, .3, 5.6], [0, 4.35, 0]);
  for (let i = 0; i < 7; i++) for (const z of [-2.8, 2.8]) m.box('stone', [.7, .9, .5], [-3.0 + i, 9.9, z]);
  for (const x of [-3.4, 3.4]) for (let k = 0; k < 3; k++) m.box('stone', [.5, .9, .7], [x, 9.9, -1.9 + k * 1.9]);
  arch(m, 'stone3', [0, 4.35, 2.88], 1.75, .18, .22);
  for (let k = 0; k < 7; k++) m.box('iron', [.07, 1.7, .07], [-1.35 + k * .45, 3.35, 2.3]); for (const y of [2.8, 3.5, 4.1]) m.box('iron', [3.1, .07, .07], [0, y, 2.3]);
  for (const s of [-1, 1]) { m.box('wood', [.12, 3.2, 1.5], [s * 1.52, 1.7, 1.0]); m.box('iron', [.14, .08, 1.5], [s * 1.52, 1.0, 1.0]); m.box('iron', [.14, .08, 1.5], [s * 1.52, 2.4, 1.0]); m.box('flag', [.8, 2.6, .06], [s * 2.2, 6.8, 2.84]); m.box('gold', [.9, .08, .1], [s * 2.2, 8.15, 2.86]); }
  for (const s of [-1, 1]) {
    const tx = s * 5.2, tz = .2;
    m.cyl('stone', 2.3, 2.3, 10.2, [tx, 5.1, tz], 18); for (const y of [3.4, 7.0]) m.cyl('stone3', 2.4, 2.4, .25, [tx, y, tz], 18);
    for (const y of [2.0, 5.4, 8.3]) for (const a of [-.55, 0, .55]) m.box('dark', [.14, .9, .14], [tx + Math.sin(a) * 2.32, y, tz + Math.cos(a) * 2.32], [0, a, 0]);
    m.cyl('stone2', 2.65, 2.4, .5, [tx, 10.4, tz], 18);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; m.box('stone', [.75, .8, .45], [tx + Math.sin(a) * 2.5, 11.05, tz + Math.cos(a) * 2.5], [0, a, 0]); }
    m.cyl('roof', .06, 2.9, 3.2, [tx, 12.2, tz], 18); m.cyl('iron', .03, .03, 1.3, [tx, 14.45, tz], 5); m.box('flag', [.8, .45, .04], [tx + s * .4, 14.7, tz]);
    m.box('stone2', [2.6, 6.2, 2.6], [s * 8.25, 3.1, .2]); for (let k = 0; k < 2; k++) for (const z of [-1.1, 1.5]) m.box('stone', [.8, .8, .45], [s * (7.6 + k * 1.3), 6.6, z]);
  }
  return m;
}

function stripedLighthouse() {
  const m = new Model('striped_lighthouse', {
    red: mat('#b8302a', .6), white: mat('#f0eee6', .6), iron: mat('#2a2c30', .5, .5), glass: glassMat('#bfe2ee', .45), lamp: mat('#fff0c0', .3, 0, { emissive: '#d9a62a' }), roof: mat('#8a2c25', .7), rock: mat('#6a665e', .95), rock2: mat('#7c776d', .95), wood: mat('#4a3322', .88), stone: mat('#9a958a', .95), moss: mat('#5d7040', .95),
  });
  rock(m, 'rock', { radius: 3.4, seed: 3, squash: [1.6, .55, 1.3], rough: .3, detail: 2 }, [1.4, .4, 0]); rock(m, 'rock2', { radius: 2.0, seed: 9, squash: [1.3, .6, 1.2], rough: .3, detail: 1 }, [-3.4, .3, 1.4]); rock(m, 'rock2', { radius: 1.6, seed: 12, squash: [1.3, .6, 1.2], rough: .3, detail: 1 }, [6.2, .2, 1.8]);
  m.sphere('moss', 1.2, [-2.5, 1.0, 1.0], [1.4, .3, 1.2], 7);
  const base = 1.0, bands = 7, h = 2.0;
  for (let i = 0; i < bands; i++) { const r0 = 2.2 - (2.2 - 1.4) * i / bands, r1 = 2.2 - (2.2 - 1.4) * (i + 1) / bands; m.cyl(i % 2 ? 'white' : 'red', r1, r0, h, [0, base + h / 2 + i * h, 0], 20); }
  const top = base + bands * h;
  m.cyl('iron', 2.1, 1.7, .35, [0, top + .12, 0], 20); m.cyl('white', 1.5, 1.4, .0 + .2, [0, top - .1, 0], 20);
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; m.box('iron', [.05, .9, .05], [Math.cos(a) * 1.95, top + .8, Math.sin(a) * 1.95]); bar(m, 'iron', [Math.cos(a) * 1.95, top + 1.22, Math.sin(a) * 1.95], [Math.cos(a + Math.PI / 6) * 1.95, top + 1.22, Math.sin(a + Math.PI / 6) * 1.95], .06, .05); }
  m.cyl('white', 1.05, 1.15, .3, [0, top + .45, 0], 16); m.cyl('glass', 1.0, 1.0, 1.7, [0, top + 1.45, 0], 16); m.sphere('lamp', .5, [0, top + 1.45, 0], [1, 1.2, 1], 10);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m.box('iron', [.06, 1.7, .06], [Math.cos(a) * 1.02, top + 1.45, Math.sin(a) * 1.02]); }
  m.cyl('roof', .08, 1.35, 1.1, [0, top + 2.85, 0], 16); m.sphere('iron', .17, [0, top + 3.5, 0], [1, 1, 1], 8); m.cyl('iron', .03, .03, 1.1, [0, top + 4.0, 0], 5);
  m.box('stone', [.9, 1.8, .2], [0, base + .9, 2.2], [0, 0, 0]); m.box('wood', [.7, 1.6, .12], [0, base + .85, 2.18]);
  for (let i = 0; i < 4; i++) m.box('iron', [.3, .6, .06], [Math.sin((i - 1.5) * .42) * 1.9, base + 3 + i * 2.8, Math.cos((i - 1.5) * .42) * 1.9], [0, (i - 1.5) * .42, 0]);
  // keeper's house at the foot of the tower
  m.box('white', [3.6, 2.7, 3.2], [4.0, base + 1.35, 0]); gable(m, 'roof', 4.4, 1.5, .2, 3.8, [4.0, base + 2.7, 0]);
  m.box('wood', [.8, 1.6, .1], [4.0, base + .8, 1.65]); win(m, 'stone', 'glass', [2.9, base + 1.5, 1.62], [.7, .8]); win(m, 'stone', 'glass', [5.2, base + 1.5, 1.62], [.7, .8]);
  m.box('stone', [.7, 1.4, .7], [5.3, base + 3.5, -.6]); m.box('stone', [.9, .12, .9], [5.3, base + 4.2, -.6]);
  return m;
}

function postWindmill() {
  const m = new Model('post_windmill', { timber: mat('#6a5238', .92), timber2: mat('#8a6d48', .9), white: mat('#e8e2d0', .85), roof: mat('#4a3a2a', .9), dark: mat('#1d1812', .9), iron: mat('#2a2a2d', .5, .6), stone: mat('#8a867c', .95) });
  m.cyl('timber', .38, .42, 4.6, [0, 2.3, 0], 8); m.box('timber', [.32, .32, 6.2], [0, .8, 0]); m.box('timber', [6.2, .32, .32], [0, .8, 0]);
  for (const [ex, ez] of [[3.0, 0], [-3.0, 0], [0, 3.0], [0, -3.0]]) { bar(m, 'timber2', [0, 3.7, 0], [ex * .9, .85, ez * .9], .26, .22); m.box('stone', [.6, .3, .6], [ex, .15, ez]); }
  m.box('timber', [3.0, 3.2, 3.8], [0, 5.8, 0]); for (let k = 0; k < 6; k++) { m.box('timber2', [.06, 3.0, .12], [-1.52, 5.8, -1.6 + k * .64]); m.box('timber2', [.06, 3.0, .12], [1.52, 5.8, -1.6 + k * .64]); }
  gable(m, 'roof', 3.8, 1.6, .2, 4.4, [0, 7.4, 0]); m.box('dark', [.9, 1.6, .08], [0, 5.0, 1.93]); m.box('timber2', [1.2, .12, .5], [0, 4.1, 2.1]);
  const hub = [0, 6.6, 2.7];
  m.cyl('iron', .17, .2, 1.6, [hub[0], hub[1], 2.35], 8, [HALF, 0, 0]); m.cyl('iron', .32, .32, .3, [hub[0], hub[1], hub[2]], 8, [HALF, 0, 0]);
  for (let k = 0; k < 4; k++) {
    const a = .45 + k * HALF, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
    bar(m, 'timber', [hub[0] + ux * .3, hub[1] + uy * .3, hub[2]], [hub[0] + ux * 4.7, hub[1] + uy * 4.7, hub[2]], .22, .16);
    const mid = [hub[0] + ux * 2.95 + px * .65, hub[1] + uy * 2.95 + py * .65, hub[2] + .05];
    m.box('white', [3.2, 1.0, .04], mid, [0, 0, a]); for (const o of [-.52, .52]) m.box('timber', [3.3, .06, .07], [mid[0] + px * o, mid[1] + py * o, mid[2] + .03], [0, 0, a]);
    for (let r = 0; r < 6; r++) { const t = -1.45 + r * .58; m.box('timber', [.05, 1.04, .06], [mid[0] + ux * t, mid[1] + uy * t, mid[2] + .03], [0, 0, a]); }
  }
  bar(m, 'timber', [0, 5.0, -1.95], [0, .5, -6.0], .2, .2); m.cyl('iron', .32, .32, .16, [0, .35, -6.0], 10, [0, 0, HALF]);
  for (const s of [-1, 1]) bar(m, 'timber2', [s * .38, .2, 3.9], [s * .38, 4.1, 2.2], .09, .06); for (let k = 0; k < 8; k++) m.box('timber2', [.76, .05, .05], [0, .5 + k * .45, 3.8 - k * .21]);
  return m;
}

function templeSanmon() {
  const m = new Model('temple_sanmon', {
    red: mat('#a3281f', .7), red2: mat('#8a2018', .7), wall: mat('#e9e0c9', .88), tile: mat('#3a3f45', .55, .15), edge: mat('#23262a', .6, .1), stone: mat('#9a958a', .95), stone2: mat('#7a766e', .95), dark: mat('#1b1410', .95), gold: mat('#c9a227', .4, .7), wood: mat('#4a3322', .88),
  });
  m.box('stone', [13.2, .9, 7.2], [0, .45, 0]); m.box('stone2', [13.5, .2, 7.5], [0, .1, 0]); m.stairs('stone', { width: 4.2, steps: 4, rise: .22, run: .5 }, [0, 0, 3.6]);
  const xs = [-5.4, -3.24, -1.08, 1.08, 3.24, 5.4];
  for (const x of xs) for (const z of [-2.4, 2.4]) { m.cyl('red', .3, .32, 4.0, [x, 2.9, z], 10); m.box('stone2', [.7, .16, .7], [x, .98, z]); }
  m.box('wall', [10.8, 3.6, .3], [0, 2.7, -2.4]); for (const s of [-1, 1]) m.box('wall', [.3, 3.6, 4.8], [s * 5.4, 2.7, 0]);
  for (const [x0, x1] of [[-5.4, -3.24], [-3.24, -1.08], [1.08, 3.24], [3.24, 5.4]]) {
    const cx = (x0 + x1) / 2; m.box('dark', [1.9, 3.0, .1], [cx, 2.5, 2.2]); for (let k = 0; k < 7; k++) m.box('wood', [.05, 3.0, .06], [cx - .85 + k * .283, 2.5, 2.3]);
    m.box('wood', [1.95, .08, .08], [cx, 2.2, 2.32]); m.box('wood', [1.95, .08, .08], [cx, 3.5, 2.32]);
  }
  for (const s of [-1, 1]) { m.box('wood', [.98, 3.2, .12], [s * .5, 2.5, 2.3]); for (const y of [1.5, 2.5, 3.5]) m.box('gold', [.1, .1, .06], [s * .2, y, 2.38]); }
  for (const z of [-2.4, 2.4]) { m.box('red', [11.6, .32, .32], [0, 4.7, z]); m.box('red2', [11.8, .22, .4], [0, 5.0, z]); }
  for (const s of [-1, 1]) m.box('red', [.32, .32, 5.2], [s * 5.4, 4.7, 0]);
  for (let k = 0; k < 12; k++) m.box('wood', [.4, .35, .55], [-5.4 + k * .98, 5.25, 2.7]);
  frustum(m, 'tile', [7.4, 4.5, 5.0, .4, 2.2], [0, 5.4, 0]); m.box('edge', [14.9, .2, 9.1], [0, 5.5, 0]);
  for (const s of [-1, 1]) { m.box('dark', [.6, .9, .6], [s * 5.2, 7.9, 0]); m.box('gold', [.12, .5, .12], [s * 5.2, 8.55, 0]); }
  m.box('wood', [8.8, .2, 4.8], [0, 7.7, 0]);
  m.box('wall', [6.6, 2.8, 3.4], [0, 9.2, 0]); for (const x of [-3.3, -1.1, 1.1, 3.3]) for (const z of [-1.7, 1.7]) m.box('red', [.24, 2.9, .24], [x, 9.2, z]);
  for (const x of [-2.2, 0, 2.2]) { m.box('dark', [1.3, 1.7, .08], [x, 9.2, 1.75]); for (let k = 0; k < 5; k++) m.box('wood', [.04, 1.7, .05], [x - .5 + k * .25, 9.2, 1.8]); }
  for (const z of [-2.4, 2.4]) { m.box('red', [8.8, .1, .1], [0, 8.2, z]); m.box('red', [8.8, .1, .1], [0, 8.65, z]); }
  for (const s of [-1, 1]) { m.box('red', [.1, .1, 4.8], [s * 4.4, 8.2, 0]); m.box('red', [.1, .1, 4.8], [s * 4.4, 8.65, 0]); }
  for (let k = 0; k < 9; k++) { m.box('red', [.1, .6, .1], [-4.4 + k * 1.1, 8.2, 2.4]); m.box('red', [.1, .6, .1], [-4.4 + k * 1.1, 8.2, -2.4]); }
  m.box('red', [7.4, .3, 4.0], [0, 10.75, 0]);
  frustum(m, 'tile', [5.0, 3.1, 3.2, .3, 1.8], [0, 10.9, 0]); m.box('edge', [10.2, .2, 6.4], [0, 11.0, 0]);
  for (const s of [-1, 1]) { m.box('dark', [.45, .7, .45], [s * 3.2, 12.9, 0]); m.box('gold', [.1, .5, .1], [s * 3.2, 13.5, 0]); }
  return m;
}

function radioTower() {
  const m = new Model('radio_tower', { white: mat('#eeeeea', .55, .1), orange: mat('#e0541f', .55, .1), steel: mat('#8d949a', .4, .7), deck: mat('#cfd6da', .5, .3), glass: glassMat('#26323b', .8), lamp: mat('#ff3b30', .4, 0, { emissive: '#a31208' }), concrete: mat('#a8a8a5', .85) });
  const H = 36, w = hh => 3.9 * Math.pow(1 - hh / H, 1.15) + .35, levels = [0, 6, 12, 18, 24, 30, 36];
  const corners = hh => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [sx * w(hh), hh, sz * w(hh)]);
  for (let i = 0; i < 6; i++) {
    const lo = corners(levels[i]), hi = corners(levels[i + 1]), colour = i % 2 ? 'white' : 'orange';
    for (let k = 0; k < 4; k++) limb(m, colour, lo[k], hi[k], .22 - i * .012, .21 - i * .012, 6);
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4; bar(m, 'steel', hi[k], hi[n], .12, .12);
      bar(m, 'steel', lo[k], hi[n], .09, .09); if (i < 3) bar(m, 'steel', lo[n], hi[k], .09, .09);
    }
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box('concrete', [1.1, .4, 1.1], [sx * w(0), .2, sz * w(0)]);
  m.cyl('white', .5, .55, 36, [0, 18, 0], 8);
  const deck = (y, width, tall) => { m.box('deck', [width, tall, width], [y === 0 ? 0 : 0, y, 0]); m.box('glass', [width + .12, tall * .45, width + .12], [0, y + .1, 0]); m.box('deck', [width + .9, .22, width + .9], [0, y + tall / 2 + .1, 0]); m.box('steel', [width + .5, .2, width + .5], [0, y - tall / 2 - .1, 0]); };
  deck(18.6, 5.4, 1.7); deck(27.4, 3.6, 1.3);
  const spire = [[36, 3.0, 'orange', .3], [39, 2.5, 'white', .2]]; for (const [y, hgt, c, r] of spire) m.cyl(c, r * .7, r, hgt, [0, y + hgt / 2, 0], 8);
  m.sphere('lamp', .22, [0, 41.7, 0], [1, 1, 1], 8);
  return m;
}

function ferrisWheel() {
  const m = new Model('ferris_wheel', {
    steel: mat('#d8dde0', .45, .5), frame: mat('#4a6fa5', .5, .3), dark: mat('#2f3338', .6, .3), platform: mat('#8a8d90', .85), glass: mat('#2a3f52', .2, .4), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }),
    a: mat('#c4262e', .55), b: mat('#e3b32a', .55), c: mat('#2f6fb5', .55), d: mat('#3f9a5a', .55),
  });
  const R = 8, hubY = 10.2, tones = ['a', 'b', 'c', 'd'];
  for (const z of [-.55, .55]) m.torus('steel', R, .13, [0, hubY, z], [0, 0, 0], Math.PI * 2, 5, 40);
  m.cyl('dark', .6, .6, 1.5, [0, hubY, 0], 12, [HALF, 0, 0]); m.cyl('dark', .22, .22, 4.4, [0, hubY, 0], 8, [HALF, 0, 0]);
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6, rx = Math.cos(a) * R, ry = hubY + Math.sin(a) * R;
    for (const z of [-.55, .55]) bar(m, 'steel', [0, hubY, z * .6], [rx, ry, z], .08, .06);
    m.box('steel', [.1, .1, 1.1], [rx, ry, 0]);
    const cx = rx, cy = ry - 1.45;
    for (const z of [-.5, .5]) bar(m, 'dark', [rx, ry, z], [cx, cy + .6, z * .6], .06, .05);
    m.box(tones[k % 4], [1.3, 1.1, 1.1], [cx, cy, 0]); m.box(tones[(k + 1) % 4], [1.45, .12, 1.25], [cx, cy + .6, 0]); m.box('glass', [1.0, .5, 1.14], [cx, cy + .12, 0]); m.box('dark', [1.34, .1, 1.14], [cx, cy - .55, 0]);
  }
  for (const z of [-1.7, 1.7]) {
    for (const s of [-1, 1]) { limb(m, 'frame', [s * 4.2, 0, z], [s * .15, hubY, z * .8], .3, .22, 8); m.box('platform', [.9, .2, .9], [s * 4.2, .1, z]); }
    bar(m, 'frame', [-3.2, 3.2, z], [3.2, 3.2, z], .2, .14);
  }
  for (const s of [-1, 1]) bar(m, 'frame', [s * 4.2, .3, -1.7], [s * 4.2, .3, 1.7], .25, .2);
  m.box('platform', [7.0, .5, 3.4], [0, .25, 3.6]); m.stairs('platform', { width: 3.2, steps: 2, rise: .25, run: .5 }, [0, 0, 5.3]);
  for (const x of [-3.2, 3.2]) { m.cyl('frame', .06, .06, 1.2, [x, 1.1, 5.1], 6); m.box('lamp', [.2, .2, .2], [x, 1.8, 5.1]); }
  return m;
}

// @@END_FUNCTIONS

export const WORLD4_MODELS = [
  { build: castleKeep, approach: true, role: 'building', label: '石垣の上の城郭の天守', description: '曲線を描く石垣の上に、白漆喰の壁と黒い腰板の三層の天守が重なり、各層に黒瓦の寄棟屋根と千鳥破風、最上層の棟に金の鯱を載せる日本の城。内部は通行不可。入口側の正面は+Z。', aliases: ['天守', '天守閣', '日本の城', '城郭', 'castle keep', 'japanese castle'], family: 'castle-keep', category: 'building', tags: ['城', '和風', '戦国', '城下町', '歴史', '観光'] },
  { build: glassTower, approach: true, role: 'building', label: 'ガラス張りの高層ビル', description: '低い基壇の上に、青いガラスの外壁に縦の方立と階ごとの横帯が並ぶ細長い塔がそびえ、頂部に機械室とアンテナを載せる都心のオフィスビル。内部は通行不可。入口側の正面は+Z。', aliases: ['高層ビル', '超高層ビル', 'オフィスタワー', '摩天楼', 'skyscraper', 'office tower'], family: 'glass-tower', category: 'building', tags: ['都会', 'オフィス', '近未来', '街', '現代', 'ビジネス'] },
  { build: stationBuilding, approach: true, role: 'building', label: '煉瓦造りの駅舎', description: '赤い煉瓦の壁と白い石の縁取り、中央に時計のある破風、アーチの入口と窓、前面に鉄柱の長いホーム屋根を持つ古い鉄道の駅舎。内部は通行不可。入口側の正面は+Z。', aliases: ['駅舎', '鉄道駅舎', '古い駅舎', '煉瓦の駅舎', 'station building', 'railway station'], family: 'station-building', category: 'building', tags: ['鉄道', '駅', '街', '歴史', '旅', '大正'] },
  { build: libraryBuilding, approach: true, role: 'building', label: '円柱の並ぶ図書館', description: '白い石の二階建てに六本の円柱と三角破風の玄関、広い石段、両翼の縦長窓、屋根の手すりと緑青の小さなドームを備えた古典様式の図書館。内部は通行不可。入口側の正面は+Z。', aliases: ['図書館', '市立図書館', '古い図書館', '公共図書館', 'library', 'public library'], family: 'library-building', category: 'building', tags: ['街', '学び', '古典', '公共施設', '文化', '本'] },
  { build: artMuseum, approach: true, role: 'building', label: '現代的な美術館', description: '白い大きな箱が一階のガラスの玄関ホールの上に張り出し、細長い横長窓、側面の縦の柱、屋根ののこぎり型天窓、前面に垂れる三色の幕を持つ現代建築の美術館。内部は通行不可。入口側の正面は+Z。', aliases: ['美術館', '現代美術館', 'アートミュージアム', 'ギャラリー棟', 'art museum', 'museum'], family: 'art-museum', category: 'building', tags: ['芸術', '文化', '現代', '街', '展示', '観光'] },
  { build: victorianMansion, approach: true, role: 'building', label: '塔のある洋館', description: '淡い黄色の下見板張りに白い縁取り、急な切妻屋根、円い角の塔と円錐の屋根、前面の張り出し、柱の並ぶ玄関ポーチ、煉瓦の煙突を持つ明治の洋館。内部は通行不可。入口側の正面は+Z。', aliases: ['洋館', '西洋館', '古い洋館', '異人館', 'victorian mansion', 'western mansion'], family: 'mansion', category: 'building', tags: ['洋風', '明治', '港町', '屋敷', '歴史', '住宅'] },
  { build: apartmentBlock, approach: true, role: 'building', label: '五階建ての集合住宅', description: '淡い灰色の壁に五層のバルコニーが色違いの手すりで並び、右端に階段室、屋上に給水タンクを載せる団地風の集合住宅。内部は通行不可。入口側の正面は+Z。', aliases: ['集合住宅', 'マンション', '団地', 'アパート', 'apartment block', 'apartment building'], family: 'apartment-block', category: 'building', tags: ['住宅', '街', '都会', '団地', '現代', '暮らし'] },
  { build: timberTavern, approach: true, role: 'building', label: '木骨組みの酒場', description: '石の一階の上に、木の梁が見える漆喰の二階がせり出し、急な茶色の屋根、石の煙突、二つの屋根窓、入口の看板と樽を持つ中世風の酒場。内部は通行不可。入口側の正面は+Z。', aliases: ['酒場', '中世の酒場', 'パブ', 'タバーン', 'tavern', 'pub'], family: 'tavern', category: 'building', tags: ['中世', 'ファンタジー', '宿場', '街', '酒', '木骨'] },
  { build: brickWarehouse, approach: true, role: 'building', label: '赤煉瓦の倉庫', description: '赤い煉瓦の壁に白い帯とアーチの窓が二段に並び、切妻の端にアーチの大扉と巻き上げ梁、屋根裏の扉を持つ港の古い倉庫。内部は通行不可。大扉のある正面は+Z。', aliases: ['赤煉瓦倉庫', '煉瓦の倉庫', '港の倉庫', '古い倉庫', 'brick warehouse', 'red brick warehouse'], family: 'brick-warehouse', category: 'building', tags: ['港', '倉庫', '煉瓦', '歴史', '物流', '横浜'] },
  { build: concreteWarehouse, approach: true, role: 'building', label: 'コンクリートの物流倉庫', description: '灰色のコンクリート壁に縦の目地が並び、前面の荷さばき台に五つの巻き上げ式シャッターと赤い庇、左に小さな事務所棟、屋上に換気塔を載せる低い倉庫。内部は通行不可。荷さばき側の正面は+Z。', aliases: ['物流倉庫', 'コンクリートの倉庫', '配送センター', '荷さばき場', 'logistics warehouse', 'distribution center'], family: 'concrete-warehouse', category: 'building', tags: ['物流', '倉庫', '工業', '近代', '配送', '港'] },
  { build: hospitalBuilding, approach: true, role: 'building', label: '四階建ての総合病院', description: '白い壁に青いガラスの窓の帯が四層に並び、中央に突き出た玄関棟に赤い十字、左に救急車の車寄せ、屋上にヘリポートを持つ大きな病院。内部は通行不可。玄関側の正面は+Z。', aliases: ['総合病院', '大きな病院', '病院', '救急病院', 'general hospital', 'hospital'], family: 'hospital', category: 'building', tags: ['医療', '街', '現代', '救急', '公共施設', '病院'] },
  { build: nagayaRow, approach: true, role: 'building', label: '和風の商店長屋', description: '黒い腰板と白い漆喰の二階建てが四軒つながり、一階に格子戸と色違いの暖簾と庇、二階に格子窓、連続する黒瓦の切妻屋根を持つ城下町の長屋。内部は通行不可。店先の正面は+Z。', aliases: ['商店長屋', '和風の長屋', '町屋の連なり', '城下町の商店街', 'nagaya', 'japanese shop row'], family: 'nagaya', category: 'building', tags: ['和風', '城下町', '商店', '江戸', '長屋', '街並み'] },
  { build: cherrySapling, role: 'tree', label: '花をつけた桜の若木', description: '細い幹に支柱と結び紐を添え、五本の細い枝の先に淡い桃色と白の花の塊が少しずつ付き、足元に花びらが散る植えたばかりの桜の若木。', aliases: ['桜の若木', '若い桜', '桜の苗木', '小さな桜', 'young cherry tree', 'cherry sapling'], family: 'cherry-sapling', category: 'tree', tags: ['春', '花見', '公園', '学校', '桜', '植樹'] },
  { build: japaneseMaple, role: 'tree', label: '紅葉したモミジ', description: '二本に分かれた低い幹の上に、赤・朱・黄の葉の塊が水平に何段も重なって傘のように広がり、足元に紅い落ち葉が散るモミジ。', aliases: ['モミジ', 'もみじ', '紅葉', '紅葉の木', 'japanese maple', 'red maple'], family: 'maple-tree', category: 'tree', tags: ['秋', '紅葉', '庭園', '和風', '寺社', '山'] },
  { build: lombardyPoplar, role: 'tree', label: '細く高いポプラ', description: '短い幹から細長い卵形の濃淡のある緑の葉の塊が縦に九段積み重なり、先の尖る炎のような形に立ち上がる背の高いポプラ。', aliases: ['ポプラ', 'ポプラ並木', '細長いポプラ', '高いポプラ', 'lombardy poplar', 'poplar'], family: 'poplar', category: 'tree', tags: ['並木', '田園', '北国', '街道', '高原', '自然'] },
  { build: japaneseCedar, role: 'tree', label: '真っすぐな杉の木', description: '赤褐色の細い幹がまっすぐ伸び、濃い緑の円錐形の枝葉が九段に重なって上へ細くなる高い杉。', aliases: ['杉', '杉の木', '杉並木', '日本杉', 'sugi', 'japanese cedar'], family: 'cedar', category: 'tree', tags: ['山', '森', '神社', '林道', '和風', '自然'] },
  { build: hollowDeadOak, role: 'tree', label: '洞のある太い枯れ木', description: '地面に太い根を張った幹の正面に暗い洞が開き、上は折れてささくれ、葉のない太い枝が二本横へ伸び、幹に茸と苔が付く朽ちた古木。', aliases: ['太い枯れ木', '枯れ木', '朽ちた古木', '枯れた大木', 'hollow dead tree', 'dead oak'], family: 'dead-oak', category: 'tree', tags: ['荒野', '廃墟', '森', 'ホラー', '枯れ', '古木'] },
  { build: snowyFir, role: 'tree', label: '雪の積もったモミ', description: '濃い緑の円錐形の枝葉が七段に重なり、各段に白い雪が積もって氷の縁が下がり、足元に雪の吹き溜まりが付く高いモミ。', aliases: ['雪のモミ', '雪を被ったモミ', '雪の針葉樹', '雪の積もった木', 'snowy fir', 'snow covered fir'], family: 'snowy-fir', category: 'tree', tags: ['冬', '雪', '雪山', '極地', '森', 'クリスマス'] },
  { build: coconutPalm, role: 'tree', label: '実のなる背の高いココヤシ', description: '節のある幹が緩く傾いて高く伸び、先に羽状の長い葉が十二枚放射状に垂れ、付け根に緑と茶の大きな実が付くココヤシ。', aliases: ['ココヤシ', 'ココナッツの木', 'ココナッツヤシ', 'coconut palm', 'coconut tree'], family: 'coconut-palm', category: 'tree', tags: ['南国', '海辺', 'ビーチ', 'リゾート', '島', '熱帯'] },
  { build: windmillPalm, role: 'tree', label: '扇状の葉の棕櫚', description: '褐色の繊維に覆われたまっすぐな幹の先に、長い葉柄の先で扇状に開く緑の葉が十六枚付き、下に枯れ葉の房が垂れる棕櫚。', aliases: ['棕櫚', 'シュロ', 'しゅろ', '棕櫚の木', 'fan palm', 'chusan palm'], family: 'fan-palm', category: 'tree', tags: ['庭', '和風', '南国', '街路', '寺', '自然'] },
  { build: ricePlants, role: 'plant', label: '稲の株が並ぶ田んぼの一角', description: '泥の水面に、細い緑の葉を広げた稲の株が四列に並び、先に金色の穂が垂れ始めた小さな水田の一角。', aliases: ['稲', '稲の株', '田んぼの稲', '水田の稲', 'rice plants', 'rice paddy'], family: 'rice-plant', category: 'plant', tags: ['農村', '田んぼ', '里山', '米', '農業', '夏'] },
  { build: wheatSheaf, role: 'plant', label: '立てた麦の束', description: '刈り取った黄金色の麦を縄で束ね、三束を寄りかからせて立てた、先に穂の付いた麦の束。', aliases: ['麦の束', '刈り入れた麦の束', '麦束', '収穫した麦', 'wheat sheaf', 'wheat stook'], family: 'wheat-sheaf', category: 'plant', tags: ['収穫', '農村', '秋', '畑', '麦', '田舎'] },
  { build: cosmosPatch, role: 'plant', label: 'コスモスの群れ', description: '細い茎と羽のような細い葉の先に、桃色・薄桃・白・濃い桃色の八枚花びらの花が咲く、ひと塊のコスモス。', aliases: ['コスモス', '秋桜', 'コスモス畑', 'cosmos', 'cosmos flowers'], family: 'cosmos', category: 'plant', tags: ['秋', '花畑', '花', '野原', '公園', '田舎'] },
  { build: sunflowerCluster, role: 'plant', label: '背の高いひまわり', description: '太い茎と大きな葉の先に、黄色い花びらと茶色い中心の大きな花を付けた四本のひまわり。花の向く正面は+Z。', aliases: ['ひまわり', '向日葵', 'ヒマワリ', 'ひまわり畑', 'sunflower', 'sunflowers'], family: 'sunflower', category: 'plant', tags: ['夏', '花畑', '農村', '花', '野原', '田舎'] },
  { build: wisteriaPergola, role: 'plant', label: '紫の花房が垂れる藤棚', description: '六本の木の柱と格子の天井の上に葉が茂り、紫・薄紫・白の長い花房が何本も垂れ下がる、ベンチの付いた藤棚。', aliases: ['藤棚', '藤の花', '藤の花棚', 'wisteria pergola', 'wisteria'], family: 'wisteria', category: 'plant', tags: ['庭園', '和風', '春', '公園', '寺社', '花'] },
  { build: lotusPatch, role: 'plant', label: '蓮の咲く池の一角', description: '暗い水面に大きな丸い緑の葉が浮かび、長い茎の先に桃色の蓮の花が四輪開き、蕾と蓮の実が立つ池の一角。', aliases: ['蓮の花', '蓮池', 'ハスの花', 'lotus', 'lotus pond'], family: 'lotus', category: 'plant', tags: ['池', '庭園', '寺', '夏', '水辺', '和風'] },
  { build: reedClump, role: 'plant', label: '水辺の葦の群生', description: '泥の足元から細長い緑と枯れ色の葉が斜めに束になって立ち、先に灰色の穂が付く葦の群生。', aliases: ['葦の群生', '葦原', '水辺の葦', 'reeds', 'reed bed'], family: 'reed', category: 'plant', tags: ['水辺', '湿地', '川', '沼', '自然', '秋'] },
  { build: treeFern, role: 'plant', label: '放射状に葉を広げる木性シダ', description: '繊維に覆われた短い太い幹の先に、羽状に細かく切れ込んだ濃い緑の大きな葉が十一枚放射状に弧を描いて広がる木性シダ。', aliases: ['木性シダ', 'ヘゴ', '大型シダ', '大きなシダ', 'tree fern', 'giant fern'], family: 'tree-fern', category: 'plant', tags: ['森', '熱帯', '湿地', 'ジャングル', '原生林', '自然'] },
  { build: cliffFacePanel, role: 'cliff', label: '地層の見える崖面', description: '灰色や黄土色の岩の層が段になって積み重なり、層ごとに凹凸と苔の筋がある切り立った崖の壁と、頂部の草地、足元に崩れた岩が転がる崖面。切り立った面の正面は+Z。', aliases: ['崖面', '崖の壁', '岩壁', '地層の崖', 'cliff face', 'cliff wall'], family: 'cliff-face', category: 'cliff', tags: ['崖', '山', '渓谷', '地層', '自然', '背景'] },
  { build: craggyRockMountain, role: 'cliff', label: '尖った岩山', description: '灰褐色のごつごつした岩の峰が中央の高い峰を囲んで重なり、中腹に草の茂る棚と、足元に崩れた岩片が散らばる岩山。', aliases: ['岩山', '岩の山', '岩峰', 'ごつごつした山', 'rocky mountain', 'rock peak'], family: 'rock-mountain', category: 'cliff', tags: ['山', '荒野', '背景', '岩場', '登山', '自然'] },
  { build: naturalRockArch, role: 'cliff', label: '岩のアーチ', description: '二本の太い岩の脚から丸い岩の塊が弧を描いて重なり、真ん中が通り抜けられる大きな開口になった、上に草の載る天然の岩のアーチ。開口の正面は+Z。', aliases: ['天然の岩のアーチ', '自然の岩門', '岩の門', 'ロックアーチ', 'natural arch', 'rock arch'], family: 'rock-arch', category: 'cliff', tags: ['砂漠', '荒野', '峡谷', '観光', '自然', '景勝'] },
  { build: megalithBoulder, role: 'rock', label: '角ばった巨石', description: '大きく角ばった灰色の岩の正面に縦の割れ目、上面と脇に苔が付き、周りに二つの岩と小石が寄り添う巨石。', aliases: ['巨石', '巨岩', '大岩', '巨大な岩', 'giant boulder', 'megalith'], family: 'megalith', category: 'rock', tags: ['山', '森', '遺跡', '神聖', '自然', '荒野'] },
  { build: rockLedge, role: 'rock', label: '張り出した岩棚', description: '三段に重なった平らな岩が前へ張り出して庇になり、下に暗い窪みがあり、両脇を岩の塊が支え、上に草が載る岩棚。窪みのある正面は+Z。', aliases: ['岩棚', '岩の庇', '張り出した岩', '岩のひさし', 'rock ledge', 'rock overhang'], family: 'rock-ledge', category: 'rock', tags: ['山', '洞窟', '崖', '雨宿り', '自然', '峡谷'] },
  { build: quartzCluster, role: 'rock', label: '石英の結晶群', description: '暗い岩の台の上から、半透明に近い白・桃・煙色・紫の六角柱の結晶が、先を尖らせて二十本ほど斜めに突き出す石英の結晶群。', aliases: ['石英', '水晶の結晶', '結晶群', '水晶のクラスター', 'quartz cluster', 'crystal cluster'], family: 'quartz', category: 'rock', tags: ['洞窟', '鉱山', 'ファンタジー', '宝石', '魔法', '地下'] },
  { build: gravestoneRow, role: 'rock', label: '墓石の列', description: '草地に丸い頭の墓石と十字の墓石が五つ並び、それぞれ手前に土の盛り、苔と供えた花が添えられた墓地の一列。墓標の面の正面は+Z。', aliases: ['墓石', '墓石の列', '墓地', '共同墓地', 'gravestones', 'graveyard'], family: 'gravestone', category: 'rock', tags: ['墓地', '教会', 'ホラー', '寺', '夜', '墓'] },
  { build: rowboat, role: 'vehicle', label: '木の小舟', description: '青い船体に白い縁、内側に明るい木の床と三枚の腰掛け、二本の櫂、船首に巻いた綱を載せた小さな手漕ぎの舟。前方（船首）は+Z。', aliases: ['手漕ぎボート', '手漕ぎの小舟', '木の舟', 'オール付きの舟', 'rowboat', 'row boat'], family: 'rowboat', category: 'vehicle', tags: ['湖', '川', '釣り', '港', '水辺', '舟'] },
  { build: cargoShip, role: 'vehicle', label: '甲板にコンテナを積んだ貨物船', description: '黒い船体に赤い船底、甲板にいろいろな色のコンテナを二段三段に積み、船尾に白い四層の船橋と赤い煙突を持つ貨物船。前方（船首）は+Z。', aliases: ['貨物船', 'コンテナ船', 'コンテナを積んだ船', '大型貨物船', 'cargo ship', 'container ship'], family: 'cargo-ship', category: 'vehicle', tags: ['港', '海', '物流', '船', '貿易', '埠頭'] },
  { build: tram, role: 'vehicle', label: '緑と白の路面電車', description: '白とクリーム色の車体に緑の帯、側面に並ぶ窓と中央の乗降扉、前面の大きなガラスと行き先表示、屋根の集電装置を持つ一両の路面電車。前方は+Z。', aliases: ['路面電車', '市電', 'チンチン電車', 'トラム', 'tram', 'streetcar'], family: 'tram', category: 'vehicle', tags: ['街', '鉄道', '交通', '都会', '電車', '古い街'] },
  { build: doubleDecker, role: 'vehicle', label: '赤い二階建てバス', description: '赤い車体にクリーム色の帯が入り、上下二段に窓が並び、屋根の下の広告板、後部の開いた乗降口、前面の行き先表示を持つ二階建てバス。前方は+Z。', aliases: ['二階建てバス', 'ダブルデッカー', 'ロンドンバス', '赤い二階建てバス', 'double decker bus', 'london bus'], family: 'double-decker', category: 'vehicle', tags: ['街', '観光', '交通', 'ロンドン', 'バス', '都会'] },
  { build: farmTractor, role: 'vehicle', label: '緑のトラクター', description: '緑の車体に黄色い車輪、大きな後輪と小さな前輪、透明な運転台、前のおもり、後ろの作業機取り付け腕を持つ農業用トラクター。前方は+Z。', aliases: ['トラクター', '農業用トラクター', '農耕トラクター', '緑のトラクター', 'tractor', 'farm tractor'], family: 'tractor', category: 'vehicle', tags: ['農村', '畑', '農業', '田舎', '牧場', '機械'] },
  { build: helicopter, role: 'vehicle', label: '赤白の救助ヘリコプター', description: '白い丸い機体に赤い帯、透明な前面、細い尾部と尾翼、四枚の大きな回転翼、二本のそりを持つ救助用ヘリコプター。前方は+Z。', aliases: ['ヘリコプター', '救助ヘリコプター', '救助ヘリ', '回転翼機', 'helicopter', 'chopper'], family: 'helicopter', category: 'vehicle', tags: ['救助', '空', '病院', '山', '緊急', '空輸'] },
  { build: sandbagEmplacement, role: 'cover', label: '半円形の土のう陣地', description: '砂色の土のうを四段に積み上げ、奥が半円、手前が左右に伸びる形の壁にし、内側に弾薬箱と鉄兜を置いた射撃用の陣地。開口側の正面は+Z。', aliases: ['土のう陣地', '土のうの陣地', '土のうの掩体', '半円の土のう壁', 'sandbag emplacement', 'sandbag nest'], family: 'sandbag-emplacement', category: 'cover', tags: ['戦場', '軍事', '防御', '掩体', '射撃', '要塞'] },
  { build: stackedContainers, role: 'cover', label: '積み重ねた輸送コンテナ', description: '赤と青の二つの輸送コンテナを並べ、その上に橙のコンテナを直角に載せた三つの積み重ね。波形の側面、扉の錠前棒、隅金具を持つ。扉側の正面は+Z。', aliases: ['コンテナの積み', '積まれたコンテナ', 'コンテナの山', 'コンテナ置き場', 'stacked containers', 'container stack'], family: 'container-stack', category: 'cover', tags: ['港', '倉庫', '物流', '遮蔽', '工場', '埠頭'] },
  { build: fenceCorner, role: 'barrier', label: '木の柵の角', description: '角の杭から二方向へ三段の横木を渡した木の柵で、杭の上に帽子、足元に石の台、横木に筋交いを付けた直角の柵の角。', aliases: ['柵の角', '木柵のコーナー', 'L字の柵', 'フェンスの角', 'fence corner', 'corner fence'], family: 'fence-corner', category: 'barrier', tags: ['牧場', '農村', '囲い', '田舎', '庭', '境界'] },
  { build: farmGate, role: 'barrier', label: '木の両開き門', description: '二本の太い門柱の間に、筋交いの入った五本横木の木の扉が二枚並び、蝶番の鉄帯と掛け金を持つ農場の門。閉じた門の正面は+Z。', aliases: ['農場の門', '木の門', '両開きの門', '牧場の門', 'farm gate', 'wooden gate'], family: 'farm-gate', category: 'barrier', tags: ['農村', '牧場', '田舎', '出入口', '囲い', '門'] },
  { build: scaffoldTower, role: 'tower', label: '鋼管の足場の櫓', description: '四本の鋼管の柱に三層の板張りの床と筋交い、最上段の黄色い手すり、正面のはしごを持つ工事用の足場の櫓。はしごのある正面は+Z。', aliases: ['足場の櫓', '足場塔', '工事用の足場', '鋼管足場', 'scaffold tower', 'scaffolding tower'], family: 'scaffold-tower', category: 'tower', tags: ['工事', '建設', '高台', '足場', '現場', '街'] },
  { build: castleGate, role: 'landmark', label: '二つの丸塔に挟まれた城門', description: '灰色の石の門楼の開口に上げた鉄格子と開いた木の扉、上に銃眼、左右に円錐屋根の丸塔と低い城壁が付く中世の城門。門の正面は+Z。', aliases: ['城門', '城塞の門', '中世の城門', '門楼', 'castle gate', 'gatehouse'], family: 'castle-gate', category: 'landmark', tags: ['中世', 'ファンタジー', '城', '城塞', '要塞', '入口'] },
  { build: stripedLighthouse, role: 'landmark', label: '赤白縞の灯台と番人の家', description: '岩の上に赤と白の縞で細くなる塔が立ち、頂部に手すりの回廊、ガラスの灯室と赤い屋根、足元に白い番人の家と煙突を持つ灯台。入口側の正面は+Z。', aliases: ['赤白縞の灯台', '岬の灯台', '縞模様の灯台', '大きな灯台', 'striped lighthouse', 'lighthouse tower'], family: 'striped-lighthouse', category: 'landmark', tags: ['海', '岬', '港', '航路', '海岸', '夜'] },
  { build: postWindmill, role: 'landmark', label: '木造の支柱式風車', description: '十字に組んだ土台の上に中心の太い柱が立ち、その上に回る板張りの小屋を載せ、前に格子の帆を四枚付け、後ろに長い尾柱とはしごを持つ風車。羽根のある正面は+Z。', aliases: ['木造の風車', '支柱式の風車', 'ポストミル', '木の風車', 'post mill', 'wooden windmill'], family: 'post-mill', category: 'landmark', tags: ['田園', '農村', 'ヨーロッパ', '粉挽き', '丘', '歴史'] },
  { build: templeSanmon, role: 'landmark', label: '朱塗りの二重の山門', description: '石の基壇と階段の上に、朱塗りの柱と中央の扉、左右の格子の間を持つ下層、その上に高欄を巡らせた上層と、黒瓦の二重の屋根に金の飾りを載せた寺院の山門。参道側の正面は+Z。', aliases: ['山門', '寺院の山門', '寺の山門', '二重門', 'temple gate', 'sanmon'], family: 'sanmon', category: 'landmark', tags: ['寺', '和風', '参道', '京都', '仏閣', '歴史'] },
  { build: radioTower, role: 'landmark', label: '赤白に塗り分けた電波塔', description: '四本の脚が細く立ち上がる鉄骨の格子に赤と白の帯を塗り分け、二層の展望台と先端のアンテナ、赤い灯を持つ電波塔。', aliases: ['電波塔', '送信塔', '放送塔', 'テレビ塔', 'radio tower', 'broadcast tower'], family: 'radio-tower', category: 'landmark', tags: ['街', '都会', '放送', '近代', '展望', '鉄塔'] },
  { build: ferrisWheel, role: 'landmark', label: '十二の箱を吊るした観覧車', description: '二本の輪と放射状の支柱の周りに赤・黄・青・緑の十二の箱が吊られ、二組のA字の脚で支え、手前に乗り場の台と階段を持つ大きな観覧車。乗り場のある正面は+Z。', aliases: ['観覧車', '大観覧車', '遊園地の観覧車', 'ferris wheel'], family: 'ferris-wheel', category: 'landmark', tags: ['遊園地', '観光', '街', '娯楽', '夜景', '港'] },
  // @@END_SPECS
];
