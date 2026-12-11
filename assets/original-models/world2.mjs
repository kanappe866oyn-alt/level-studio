// World pack 2: eight buildings, eight trees and seven rocks. Own shapes from primitives; no external assets. Front faces +Z.
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';
import { glassMat, seeded, limb, bar, frustum, rock } from './helpers.mjs';

// A window: a frame, a pane set just proud of the wall, and a cross of bars. yaw turns it to face +Z (0), +X (pi/2), -X (-pi/2).
function win(m, frame, glass, pos, [w, h], yaw = 0, bars = true) {
  const f = [Math.sin(yaw), 0, Math.cos(yaw)], at = k => [pos[0] + f[0] * k, pos[1], pos[2] + f[2] * k];
  m.box(frame, [w + .18, h + .18, .1], pos, [0, yaw, 0]);
  m.box(glass, [w, h, .08], at(.03), [0, yaw, 0]);
  if (bars) { m.box(frame, [.05, h, .05], at(.07), [0, yaw, 0]); m.box(frame, [w, .05, .05], at(.07), [0, yaw, 0]); }
}

// A closed arch band (a half ring of thickness 2t around radius r), extruded depth along z, centred at pos.
function arch(m, material, pos, r, t, depth) {
  const outer = [], inner = [];
  for (let i = 0; i <= 12; i++) { const a = i * Math.PI / 12; outer.push([Math.cos(a) * (r + t), Math.sin(a) * (r + t)]); inner.push([Math.cos(a) * (r - t), Math.sin(a) * (r - t)]); }
  return m.prism(material, [...outer, ...inner.reverse()], depth, pos);
}

// ---------------------------------------------------------------- buildings

function kuraStorehouse() {
  const m = new Model('kura_storehouse', {
    plaster: mat('#f2efe6', .92), band: mat('#3b3834', .9), tile: mat('#34383d', .6, .1), tile_edge: mat('#1f2226', .6, .1), wood: mat('#4a3220', .85),
    door: mat('#2c2119', .85), stone: mat('#837d73', .95), iron: mat('#25272a', .5, .6),
  });
  m.box('stone', [5.4, .4, 6.8], [0, .2, 0]);
  m.box('band', [5.06, 1.1, 6.46], [0, .95, 0]);
  m.box('plaster', [5, 3.2, 6.4], [0, 3.1, 0]);
  m.box('wood', [5.3, .18, 6.7], [0, 4.8, 0]);
  m.prism('plaster', [[-2.5, 4.7], [2.5, 4.7], [0, 5.95]], 6.4, [0, 0, 0]);
  m.prism('tile', [[-3, 4.75], [0, 7], [3, 4.75], [3, 4.4], [0, 6.65], [-3, 4.4]], 7.2, [0, 0, 0]);
  m.box('tile_edge', [.35, .22, 7.4], [0, 7.05, 0]);
  for (const z of [-3.75, 3.75]) m.box('tile_edge', [.5, .55, .3], [0, 7.2, z]);
  for (const s of [-1, 1]) m.box('tile_edge', [.12, .12, 7.2], [s * 3.0, 4.72, 0]);
  // the heavy double door in a thick plaster frame, with a small hood over it
  m.box('door', [2.1, 2.8, .12], [0, 1.9, 3.26]);
  for (const x of [-.52, .52]) { m.box('wood', [.98, 2.7, .1], [x, 1.9, 3.31]); for (const y of [.9, 1.9, 2.8]) m.box('iron', [.8, .07, .05], [x, y, 3.37]); }
  m.box('plaster', [2.7, .3, .36], [0, 3.45, 3.3]);
  for (const x of [-1.2, 1.2]) m.box('plaster', [.28, 3.1, .36], [x, 1.95, 3.3]);
  m.box('tile', [3.2, .12, 1.0], [0, 3.85, 3.65], [.28, 0, 0]);
  // small barred windows high on the long sides
  for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) {
    m.box('plaster', [.2, 1.1, .95], [s * 2.55, 3.4, z]);
    m.box('door', [.12, .9, .72], [s * 2.62, 3.4, z]);
    for (let i = 0; i < 4; i++) m.box('iron', [.08, .9, .04], [s * 2.68, 3.4, z - .27 + i * .18]);
  }
  return m;
}

function brickShopfront() {
  const m = new Model('brick_shopfront', {
    brick: mat('#9a4a38', .9), course: mat('#b46c54', .9), stone: mat('#c9c2b3', .9), wood: mat('#3d2a1c', .85), white: mat('#efe9dc', .8),
    glass: glassMat('#2c3b47', .75), awn_a: mat('#a82a2a', .85), awn_b: mat('#efe3cc', .85), sign: mat('#2d2a26', .8), roof: mat('#4a4a4f', .8),
  });
  m.box('stone', [7.2, .3, 9.2], [0, .15, 0]);
  m.box('brick', [7, 3.4, 9], [0, 2, 0]);
  m.box('stone', [7.24, .25, 9.24], [0, 3.8, 0]);
  m.box('brick', [7, 3.2, 9], [0, 5.5, 0]);
  for (let i = 0; i < 7; i++) m.box('course', [7.04, .06, 9.04], [0, .75 + i * .92, 0]);
  m.box('stone', [7.5, .3, 9.5], [0, 7.25, 0]);
  m.box('brick', [7.2, .6, 9.2], [0, 7.7, 0]);
  m.box('stone', [7.4, .12, 9.4], [0, 8.06, 0]);
  m.box('brick', [.8, 1.6, .8], [-2.4, 8.85, -2.5]); m.box('stone', [1, .14, 1], [-2.4, 9.72, -2.5]);
  // shopfront: big window on a stall riser, a door, a sign board, a striped awning
  m.box('stone', [4.8, .6, .16], [-.8, .75, 4.55]);
  m.box('glass', [4.6, 2.2, .08], [-.8, 2.15, 4.52]);
  for (const x of [-3.1, -.8, 1.5]) m.box('wood', [.12, 2.4, .14], [x, 2.15, 4.56]);
  m.box('wood', [4.8, .12, .14], [-.8, 3.3, 4.56]); m.box('wood', [4.8, .12, .14], [-.8, 1.05, 4.56]);
  m.box('wood', [1.2, 2.5, .1], [2.9, 1.65, 4.52]); m.box('glass', [.8, 1.3, .06], [2.9, 1.95, 4.58]);
  m.box('stone', [1.6, .18, .7], [2.9, .21, 4.85]);
  m.box('sign', [4.6, .5, .1], [-.8, 4.1, 4.54]);
  for (let i = 0; i < 8; i++) m.box(i % 2 ? 'awn_b' : 'awn_a', [.62, .06, 1.4], [-3.3 + i * .66 + .31, 3.55, 5.12], [.35, 0, 0]);
  for (const x of [-3.4, 1.9]) bar(m, 'wood', [x, 3.4, 4.6], [x, 3.0, 5.7], .06);
  for (const x of [-2.1, 0, 2.1]) { win(m, 'white', 'glass', [x, 5.5, 4.52], [1.1, 1.7]); m.box('stone', [1.4, .2, .2], [x, 6.5, 4.55]); m.box('stone', [1.4, .12, .3], [x, 4.6, 4.62]); }
  for (const s of [-1, 1]) for (const z of [-2.8, 0, 2.8]) { win(m, 'white', 'glass', [s * 3.5, 5.5, z], [.9, 1.5], s * Math.PI / 2); if (z !== 0) win(m, 'white', 'glass', [s * 3.5, 2.1, z], [.9, 1.3], s * Math.PI / 2); }
  return m;
}

function stoneChurch() {
  const m = new Model('stone_church', {
    stone: mat('#a09c92', .95), stone_dark: mat('#85817a', .95), slate: mat('#454a52', .6, .1), wood: mat('#5a3b26', .85), glass: glassMat('#324a63', .85),
    glass_red: glassMat('#8a2f3a', .85), gold: mat('#c9a84a', .4, .6),
  });
  const turn = [0, -Math.PI / 2, 0];
  m.box('stone_dark', [7.4, .4, 9.6], [0, .2, 1.4]); m.box('stone_dark', [5, .4, 5], [0, .2, 8.3]);
  m.box('stone', [7, 6.2, 9.2], [0, 3.5, 1.4]);
  for (const s of [-1, 1]) for (const z of [-2.6, -.5, 1.6, 3.7]) m.box('stone_dark', [.5, 4.6, .5], [s * 3.75, 2.7, z]);
  m.prism('slate', [[-4.2, 6.6], [0, 10.4], [4.2, 6.6], [4.2, 6.2], [0, 10], [-4.2, 6.2]], 9.8, [0, 0, 1.4]);
  m.prism('stone', [[-3.5, 6.6], [3.5, 6.6], [0, 9.7]], .5, [0, 0, -3.0]);
  m.cyl('stone', 2.0, 2.0, 5, [0, 2.9, -3.6], 12); m.cyl('slate', .1, 2.3, 2.2, [0, 6.5, -3.6], 12);
  // the tower: shaft, belfry with open arches on four sides, a pyramid spire and a cross
  m.box('stone', [4.6, 11.2, 4.6], [0, 6, 8.3]);
  m.box('stone_dark', [5, .3, 5], [0, 11.75, 8.3]);
  m.box('stone', [4.2, 3, 4.2], [0, 13.4, 8.3]);
  for (const [x, z, yaw] of [[0, 10.4, 0], [0, 6.2, Math.PI], [2.1, 8.3, Math.PI / 2], [-2.1, 8.3, -Math.PI / 2]]) {
    const f = [Math.sin(yaw), Math.cos(yaw)];
    m.box('glass', [1.4, 2.0, .12], [x - f[0] * .02 + f[0] * .03, 13.3, z + f[1] * .03], [0, yaw, 0]);
    m.prism('glass', [[-.7, 0], [.7, 0], [0, .8]], .12, [x + f[0] * .03, 14.3, z + f[1] * .03], [0, yaw, 0]);
  }
  frustum(m, 'slate', [2.5, 2.5, .12, .12, 5.5], [0, 14.9, 8.3]);
  m.box('gold', [.14, 1.1, .14], [0, 20.95, 8.3]); m.box('gold', [.6, .14, .14], [0, 20.8, 8.3]);
  // the portal, a rose window and pointed windows along the nave
  m.box('wood', [1.8, 3, .2], [0, 1.9, 10.75]); m.cyl('wood', .9, .9, .2, [0, 3.4, 10.75], 14, [Math.PI / 2, 0, 0]);
  arch(m, 'stone_dark', [0, 3.4, 10.78], .98, .12, .3);
  for (const x of [-1.05, 1.05]) m.box('stone_dark', [.3, 3.4, .4], [x, 2.1, 10.72]);
  m.box('stone_dark', [.8, .14, .9], [0, .32, 11.1]);
  m.cyl('glass_red', .9, .9, .12, [0, 8.4, 10.68], 16, [Math.PI / 2, 0, 0]); m.torus('stone_dark', .95, .08, [0, 8.4, 10.7], [0, 0, 0], Math.PI * 2, 6, 16);
  for (const s of [-1, 1]) for (const z of [-1.6, .5, 2.6, 4.7]) {
    m.box('glass', [.12, 2.6, 1.0], [s * 3.5, 3.6, z]);
    m.prism('glass', [[-.5, 0], [.5, 0], [0, .75]], .12, [s * 3.5, 4.9, z], turn);
  }
  return m;
}

function woodenSchoolhouse() {
  const m = new Model('wooden_schoolhouse', {
    siding: mat('#d9c9a0', .9), trim: mat('#8a6a45', .85), white: mat('#f1efe8', .8), roof: mat('#5a5f66', .7, .1), glass: glassMat('#3c5566', .8),
    door: mat('#6b4a2e', .85), found: mat('#8b8a85', .95), clock: mat('#f6f2e6', .6), hand: mat('#1c1c1c', .6),
  });
  const turn = [0, -Math.PI / 2, 0];
  m.box('found', [24.4, .5, 8.9], [0, .25, 0]);
  m.box('siding', [24, 7.2, 8.5], [0, 4.1, 0]);
  m.box('trim', [24.2, .2, 8.7], [0, 4.2, 0]);
  m.prism('roof', [[-4.9, 7.7], [0, 10.4], [4.9, 7.7], [4.9, 7.35], [0, 10.05], [-4.9, 7.35]], 25, [0, 0, 0], turn);
  for (const s of [-1, 1]) m.prism('siding', [[-4.3, 7.7], [4.3, 7.7], [0, 9.9]], .4, [s * 12.05, 0, 0], turn);
  // entrance block with its own gable, a clock and a porch
  m.box('siding', [6, 7.2, 3], [0, 4.1, 5.75]);
  m.prism('roof', [[-3.4, 7.7], [0, 10.8], [3.4, 7.7], [3.4, 7.35], [0, 10.45], [-3.4, 7.35]], 3.9, [0, 0, 5.75]);
  m.prism('siding', [[-3.2, 7.7], [3.2, 7.7], [0, 10.2]], .3, [0, 0, 7.1]);
  m.cyl('clock', .6, .6, .1, [0, 9.0, 7.27], 20, [Math.PI / 2, 0, 0]); m.torus('trim', .62, .05, [0, 9.0, 7.3], [0, 0, 0], Math.PI * 2, 6, 20);
  m.box('hand', [.05, .45, .03], [0, 9.2, 7.34]); m.box('hand', [.35, .05, .03], [.15, 9.0, 7.34]);
  m.box('door', [2.2, 3.0, .12], [0, 2.0, 7.28]); m.box('glass', [1.8, .6, .08], [0, 3.8, 7.3]);
  for (const x of [-1.9, 1.9]) m.box('white', [.3, 3.6, .3], [x, 2.3, 7.5]);
  m.box('trim', [4.6, .2, .8], [0, 4.2, 7.5]);
  for (let i = 0; i < 3; i++) m.box('found', [3.2, .17, .6 + .3 * (2 - i)], [0, .59 + i * .17, 7.8 - i * .1 + .15]);
  for (const row of [2.4, 5.95]) {
    for (const x of [-10.8, -8.6, -6.4, -4.2, 4.2, 6.4, 8.6, 10.8]) win(m, 'white', 'glass', [x, row, 4.27], [1.2, 1.5], 0, false);
    for (const s of [-1, 1]) for (const z of [-1.6, 1.6]) win(m, 'white', 'glass', [s * 12.02, row, z], [1.2, 1.5], s * Math.PI / 2, false);
    for (const s of [-1, 1]) win(m, 'white', 'glass', [s * 3.02, row, 5.75], [1.1, 1.4], s * Math.PI / 2, false);
  }
  m.box('siding', [1.4, 1.4, 1.4], [-7, 11.1, 0]); frustum(m, 'roof', [1.2, 1.2, .1, .1, .9], [-7, 11.8, 0]); m.box('hand', [.05, .8, .05], [-7, 13.1, 0]);
  return m;
}

function smallClinic() {
  const m = new Model('small_clinic', {
    white: mat('#f0f2ef', .85), green: mat('#6fa38a', .8), roof: mat('#5b7f6e', .75), glass: glassMat('#35505c', .75), frame: mat('#dfe5e2', .8), found: mat('#bdbdb8', .95),
    door: mat('#cfd8d5', .6), rail: mat('#8fa3a8', .4, .5),
  });
  m.box('found', [12.2, .3, 7.7], [0, .15, 0]);
  m.box('white', [12, 3.6, 7.5], [0, 2.1, 0]);
  m.box('green', [12.06, .5, 7.56], [0, 3.35, 0]);
  frustum(m, 'roof', [6.7, 4.2, 3.4, .3, 1.8], [0, 3.9, 0]);
  m.box('green', [13.4, .18, 8.4], [0, 3.82, 0]);
  // entrance canopy on two pillars, a double glass door and a few steps
  m.box('white', [3.8, .22, 2.6], [-2.2, 3.1, 4.8]);
  for (const x of [-3.9, -.5]) m.box('white', [.2, 2.9, .2], [x, 1.7, 5.9]);
  m.box('frame', [2.2, 2.4, .1], [-2.2, 1.5, 3.78]); m.box('glass', [1.9, 2.1, .08], [-2.2, 1.5, 3.82]); m.box('frame', [.06, 2.1, .06], [-2.2, 1.5, 3.86]);
  for (let i = 0; i < 2; i++) m.box('found', [3.6, .15, .9 - i * .3], [-2.2, .375 + i * .15, 4.75 + i * .2]);
  for (const x of [1.2, 3.4, 5.0]) win(m, 'frame', 'glass', [x, 2.1, 3.77], [1.4, 1.4]);
  for (const x of [-5.0]) win(m, 'frame', 'glass', [x, 2.1, 3.77], [1.2, 1.4]);
  for (const s of [-1, 1]) for (const z of [-1.8, 1.4]) win(m, 'frame', 'glass', [s * 6.02, 2.1, z], [1.4, 1.4], s * Math.PI / 2);
  // a green plus on a round plate over the right-hand window, and a ramp with a rail along the front
  m.cyl('white', .62, .62, .1, [5.2, 3.45, 3.84], 18, [Math.PI / 2, 0, 0]);
  m.box('green', [.22, .8, .06], [5.2, 3.45, 3.92]); m.box('green', [.8, .22, .06], [5.2, 3.45, 3.92]);
  m.box('found', [4.4, .15, 1.2], [3.4, .225, 4.5], [0, 0, .07]);
  for (let i = 0; i < 6; i++) m.box('rail', [.05, .8, .05], [1.3 + i * .85, .85, 5.05]);
  m.box('rail', [4.4, .06, .06], [3.4, 1.25, 5.05]);
  return m;
}

function logCabin() {
  const m = new Model('log_cabin', {
    log: mat('#8a5a34', .9), log_dark: mat('#6e4527', .9), plank: mat('#a77a4d', .9), shingle: mat('#4a3626', .85), stone: mat('#85807a', .95), glass: glassMat('#2f4048', .8),
    door: mat('#5a3a22', .85), frame: mat('#d8c9a8', .85),
  });
  const turn = [0, -Math.PI / 2, 0], r = .17;
  m.box('stone', [7.4, .3, 6.4], [0, .15, 0]);
  for (let i = 0; i < 9; i++) {
    const y = .3 + r + i * .32;
    for (const z of [-3, 3]) m.cyl(i % 2 ? 'log' : 'log_dark', r, r, 7.7, [0, y, z], 10, [0, 0, Math.PI / 2]);
    for (const x of [-3.5, 3.5]) m.cyl(i % 2 ? 'log_dark' : 'log', r, r, 6.7, [x, y + .16, 0], 10, [Math.PI / 2, 0, 0]);
  }
  m.prism('shingle', [[-3.6, 3.7], [0, 5.7], [3.6, 3.7], [3.6, 3.4], [0, 5.4], [-3.6, 3.4]], 8.2, [0, 0, 0], turn);
  for (const s of [-1, 1]) m.prism('plank', [[-3.1, 3.3], [3.1, 3.3], [0, 5.2]], .3, [s * 3.45, 0, 0], turn);
  m.box('log_dark', [8.4, .3, .3], [0, 5.65, 0]);
  // front: a door with a window each side, a porch with two posts, a shed roof and steps
  m.box('door', [1.1, 2.1, .14], [0, 1.4, 3.27]); m.box('frame', [1.3, .12, .16], [0, 2.5, 3.28]);
  for (const x of [-2.1, 2.1]) win(m, 'frame', 'glass', [x, 1.8, 3.26], [.9, .9]);
  win(m, 'frame', 'glass', [-3.67, 1.8, 0], [.9, .9], -Math.PI / 2); win(m, 'frame', 'glass', [3.67, 1.8, -1.6], [.9, .9], Math.PI / 2);
  m.box('plank', [4.6, .18, 2], [0, .3, 4.1]);
  for (const x of [-2.1, 2.1]) m.cyl('log', .09, .09, 2.7, [x, 1.55, 5.0], 8);
  m.box('shingle', [5, .15, 2.6], [0, 2.95, 4.35], [.15, 0, 0]);
  m.box('stone', [1.6, .17, .5], [0, .085, 5.4]);
  // a stone chimney against the right-hand wall
  m.box('stone', [.9, 6.4, .9], [4.15, 3.35, -1], [0, 0, 0]); m.box('stone', [1.1, .16, 1.1], [4.15, 6.6, -1]);
  return m;
}

function thatchedFarmhouse() {
  const m = new Model('thatched_farmhouse', {
    plaster: mat('#e6dcc4', .92), timber: mat('#4a3524', .88), thatch: mat('#b79255', .98), thatch_dark: mat('#8f7040', .98), stone: mat('#807a70', .95), shoji: mat('#efe6cf', .9),
    dark: mat('#1e1713', .9), deck: mat('#7a5a3a', .9),
  });
  m.box('stone', [9.2, .35, 6.7], [0, .175, 0]);
  m.box('plaster', [9, 2.5, 6.5], [0, 1.6, 0]);
  for (let i = 0; i < 9; i++) { const x = -4.4 + i * 1.1; for (const z of [-3.26, 3.26]) m.box('timber', [.16, 2.5, .12], [x, 1.6, z]); }
  for (let i = 0; i < 7; i++) { const z = -3 + i; for (const x of [-4.52, 4.52]) m.box('timber', [.12, 2.5, .16], [x, 1.6, z]); }
  for (const y of [.5, 1.6, 2.8]) m.box('timber', [9.2, .14, 6.7], [0, y, 0]);
  frustum(m, 'thatch', [6, 4.7, 3.2, .35, 4.2], [0, 2.95, 0]);
  frustum(m, 'thatch_dark', [6.08, 4.78, 5.9, 4.5, .35], [0, 2.9, 0]);
  m.box('thatch_dark', [6.6, .35, .55], [0, 7.3, 0]);
  for (const x of [-3.3, 3.3]) for (const t of [-.55, .55]) m.box('timber', [.1, 1, .12], [x, 7.9, 0], [0, 0, t]);
  // the long front: an engawa deck, sliding shoji doors in the middle and lattice windows either side
  m.box('deck', [8, .22, 1.5], [0, .46, 3.95]);
  for (const x of [-3.8, -1.3, 1.3, 3.8]) m.box('timber', [.14, .35, .14], [x, .17, 4.6]);
  m.box('dark', [3.4, 2.1, .1], [0, 1.6, 3.2]);
  for (const x of [-.85, .85]) { m.box('shoji', [1.6, 2.0, .08], [x, 1.6, 3.28]); for (let i = 0; i < 3; i++) m.box('timber', [.05, 2.0, .06], [x - .5 + i * .5, 1.6, 3.32]); for (const y of [1.0, 1.6, 2.2]) m.box('timber', [1.6, .05, .06], [x, y, 3.32]); }
  for (const x of [-3.2, 3.2]) { m.box('dark', [1.5, 1.0, .1], [x, 1.8, 3.2]); for (let i = 0; i < 7; i++) m.box('timber', [.05, 1.0, .06], [x - .6 + i * .2, 1.8, 3.28]); }
  for (const s of [-1, 1]) { m.box('dark', [.1, 1, 1.4], [s * 4.54, 1.8, 0]); for (let i = 0; i < 6; i++) m.box('timber', [.06, 1, .05], [s * 4.58, 1.8, -.5 + i * .2]); }
  m.box('stone', [1.5, .2, .6], [0, .1, 5.0]);
  return m;
}

function threeStoryInn() {
  const m = new Model('three_story_inn', {
    wood: mat('#4b3322', .88), plaster: mat('#eee5d0', .9), tile: mat('#3a3e44', .65, .1), stone: mat('#7b756c', .95), rail: mat('#6d4a2c', .85), shoji: mat('#f1e9d2', .9),
    glass: glassMat('#2a3a44', .75), lantern: mat('#c0392b', .5, 0, { emissive: '#7a1d12' }), noren: mat('#1d3557', .95), door: mat('#2a1e16', .85),
  });
  m.box('stone', [9.4, .5, 11.2], [0, .25, 0]);
  m.box('wood', [9, 3.2, 11], [0, 2.1, 0]);
  m.box('plaster', [9, 3.2, 11], [0, 5.3, 0]);
  m.box('plaster', [8.6, 3.2, 10.6], [0, 8.5, 0]);
  for (const y of [3.7, 6.9]) m.box('wood', [9.2, .2, 11.2], [0, y, 0]);
  frustum(m, 'tile', [5.6, 6.7, 3.4, .4, 2.8], [0, 10.05, 0]);
  m.box('tile', [6.9, .3, .6], [0, 12.9, 0]);
  // two balconies on the front, each on its own posts with a railing
  for (const [y, h] of [[3.7, 3.2], [6.9, 3.2]]) {
    m.box('rail', [9.4, .15, 1.4], [0, y + .07, 6.2]);
    for (let i = 0; i < 6; i++) m.box('wood', [.14, h, .14], [-4.5 + i * 1.8, y - h / 2 + .1, 6.8]);
    m.box('rail', [9.4, .08, .08], [0, y + 1.05, 6.85]);
    for (let i = 0; i < 24; i++) m.box('rail', [.04, .9, .04], [-4.6 + i * .4, y + .55, 6.85]);
  }
  for (const y of [5.3, 8.5]) for (const x of [-3.2, -1.1, 1.1, 3.2]) { m.box('wood', [1.6, 2.2, .1], [x, y - .1, 5.5]); m.box('shoji', [1.4, 2.0, .08], [x, y - .1, 5.55]); m.box('wood', [.05, 2.0, .05], [x, y - .1, 5.6]); m.box('wood', [1.4, .05, .05], [x, y - .1, 5.6]); }
  for (const s of [-1, 1]) for (const z of [-3, 0, 3]) for (const y of [2.4, 5.3, 8.5]) win(m, 'wood', 'glass', [s * (y > 8 ? 4.32 : 4.52), y, z], [.9, 1.1], s * Math.PI / 2, false);
  // the entrance: a door with a short noren, two lantern lamps and a small roof over it
  m.box('door', [2.4, 2.4, .12], [0, 1.7, 5.53]);
  for (const x of [-.6, 0, .6]) m.box('noren', [.5, .8, .03], [x, 2.55, 5.62]);
  m.box('tile', [3.4, .12, 1.4], [0, 3.15, 6.05], [.2, 0, 0]);
  for (const x of [-1.9, 1.9]) { m.box('lantern', [.36, .6, .36], [x, 2.3, 5.8]); m.box('wood', [.05, .3, .05], [x, 2.75, 5.8]); }
  m.box('stone', [2.4, .2, .8], [0, .1, 6.1]);
  return m;
}

// ---------------------------------------------------------------- trees

function whiteBirch() {
  const m = new Model('white_birch', { bark: mat('#e9e6dc', .9), mark: mat('#2a2724', .9), leaf_a: mat('#9fbf5a', .85), leaf_b: mat('#b4cf6a', .85), leaf_c: mat('#86a84a', .85) });
  const rnd = seeded(11);
  limb(m, 'bark', [0, 0, 0], [.1, 6.2, 0], .17, .08, 10);
  for (let i = 0; i < 9; i++) { const y = .5 + i * .62; m.cyl('mark', .165 - i * .008, .165 - i * .008, .06, [i * .015, y, 0], 10); }
  for (const [y, a, len] of [[3.6, .5, 1.6], [4.6, 2.6, 1.7], [5.3, 4.4, 1.3], [2.8, 3.6, 1.1]]) limb(m, 'bark', [.05, y, 0], [Math.cos(a) * len, y + .9, Math.sin(a) * len], .06, .03, 6);
  const leaves = ['leaf_a', 'leaf_b', 'leaf_c'];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, h = 3.4 + (i / 13) * 5.2, rad = (.4 + Math.sin((i / 13) * Math.PI) * 1.3) * (.7 + rnd() * .4);
    m.sphere(leaves[i % 3], .55 + rnd() * .3, [Math.cos(a) * rad, h, Math.sin(a) * rad], [1, .8, 1], 8);
  }
  m.sphere('leaf_a', .7, [.1, 8.6, 0], [1, .8, 1], 8);
  return m;
}

function weepingWillow() {
  const m = new Model('weeping_willow', { bark: mat('#5a4a3c', .95), leaf: mat('#a5bd5a', .85), leaf_dark: mat('#8aa24a', .85) });
  const rnd = seeded(5);
  limb(m, 'bark', [0, 0, 0], [0, 2.6, 0], .38, .26, 10);
  for (let i = 0; i < 3; i++) { const a = i * 2.1; limb(m, 'bark', [0, 2.2, 0], [Math.cos(a) * 1.3, 4.6, Math.sin(a) * 1.3], .22, .1, 8); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05; m.sphere(i % 2 ? 'leaf' : 'leaf_dark', 1.3, [Math.cos(a) * 1.5, 4.9 + (i % 2) * .3, Math.sin(a) * 1.5], [1.2, .75, 1.2], 8); }
  m.sphere('leaf', 1.7, [0, 5.5, 0], [1.1, .7, 1.1], 8);
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4 + rnd(), ring = 2.0 + rnd() * .9, top = [Math.cos(a) * ring, 5.0 - rnd() * .3, Math.sin(a) * ring], sway = rnd() * .4 - .2;
    limb(m, i % 3 ? 'leaf' : 'leaf_dark', top, [top[0] * 1.08 + sway, 1.2 + rnd() * 1.4, top[2] * 1.08 + sway], .06, .02, 5);
  }
  return m;
}

function bambooClump() {
  const m = new Model('bamboo_clump', { culm: mat('#7ea04c', .75), node: mat('#5d7f35', .8), leaf: mat('#9bc25a', .85), leaf_dark: mat('#7fa84a', .85) });
  const rnd = seeded(21);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r0 = .25 + rnd() * .35, h = 6 + rnd() * 3.5, lean = .35 + rnd() * .5;
    const base = [Math.cos(a) * r0, 0, Math.sin(a) * r0], tip = [Math.cos(a) * (r0 + lean), h, Math.sin(a) * (r0 + lean)];
    limb(m, 'culm', base, tip, .07, .035, 6);
    for (let k = 1; k <= 9; k += 2) { const t = k / 10; if (t * h < 1) continue; m.cyl('node', .062 - t * .02, .062 - t * .02, .05, [base[0] + (tip[0] - base[0]) * t, h * t, base[2] + (tip[2] - base[2]) * t], 6); }
    for (let k = 0; k < 3; k++) {
      const t = .66 + k * .1, p = [base[0] + (tip[0] - base[0]) * t, h * t, base[2] + (tip[2] - base[2]) * t], b = a + k * 1.7;
      m.sphere(k % 2 ? 'leaf' : 'leaf_dark', .5, [p[0] + Math.cos(b) * .55, p[1], p[2] + Math.sin(b) * .55], [1.2, .28, .55], 5, [0, -b, 0]);
    }
    m.sphere('leaf', .6, [tip[0], h + .15, tip[2]], [1, .45, 1], 5);
  }
  return m;
}

function smallPalm() {
  const m = new Model('small_palm', { trunk: mat('#8a6c4a', .95), ring: mat('#6f553a', .95), frond: mat('#4f8f3c', .85), frond_dark: mat('#3d7a30', .85), nut: mat('#5b3b22', .8) });
  const points = [[0, 0, 0], [.1, 1.1, 0], [.3, 2.2, .1], [.7, 3.2, .1], [1.2, 4, .1]];
  for (let i = 0; i < 4; i++) limb(m, 'trunk', points[i], points[i + 1], .26 - i * .025, .24 - i * .025, 10);
  for (let k = 0; k < 8; k++) { const t = k / 8, p = [points[Math.min(3, Math.floor(t * 4))][0], t * 3.9, .05]; m.cyl('ring', .27 - t * .06, .27 - t * .06, .05, [p[0] + (t * 4 - Math.floor(t * 4)) * .2, p[1], p[2]], 10); }
  const top = [1.25, 4.05, .1];
  m.sphere('trunk', .3, top, [1, .8, 1], 8);
  for (let k = 0; k < 9; k++) {
    const a = k * 0.7 + .2, dir = [Math.cos(a), Math.sin(a)];
    let prev = [top[0], top[1] + .1, top[2]];
    for (let s = 1; s <= 4; s++) {
      const out = s * .75, drop = Math.max(0, (s - 1)) * (s - 1) * .09, next = [top[0] + dir[0] * out, top[1] + .35 + s * .12 - drop, top[2] + dir[1] * out];
      limb(m, k % 2 ? 'frond' : 'frond_dark', prev, next, .06 - s * .008, .05 - s * .008, 5);
      m.sphere(k % 2 ? 'frond' : 'frond_dark', .36 - s * .03, [(prev[0] + next[0]) / 2, (prev[1] + next[1]) / 2 - .05, (prev[2] + next[2]) / 2], [1, .2, 1], 6, [0, -a, 0]);
      prev = next;
    }
  }
  for (const [x, z] of [[.2, .1], [-.15, -.1], [.05, -.3]]) m.sphere('nut', .17, [top[0] + x, top[1] - .15, top[2] + z], [1, 1, 1], 8);
  return m;
}

function ginkgoGolden() {
  const m = new Model('ginkgo_golden', { bark: mat('#6b5b4b', .95), gold_a: mat('#e8c53a', .85), gold_b: mat('#f0d24f', .85), gold_c: mat('#d9b02a', .85), fallen: mat('#e6c64a', .9) });
  const rnd = seeded(31);
  limb(m, 'bark', [0, 0, 0], [0, 3.4, 0], .36, .2, 10);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + .4; limb(m, 'bark', [0, 2.6, 0], [Math.cos(a) * 1.1, 5, Math.sin(a) * 1.1], .16, .08, 6); }
  const golds = ['gold_a', 'gold_b', 'gold_c'];
  for (let i = 0; i < 22; i++) {
    const t = i / 21, h = 3.4 + t * 6.4, w = Math.sin(Math.min(1, t * 1.1 + .1) * Math.PI) * 2.4 + .4, a = i * 2.4 + rnd();
    m.sphere(golds[i % 3], .8 + rnd() * .4, [Math.cos(a) * w * .6, h, Math.sin(a) * w * .6], [1, .85, 1], 8);
  }
  m.sphere('gold_b', .8, [0, 10.2, 0], [1, .8, 1], 8);
  m.cyl('fallen', 2.3, 2.3, .03, [0, .015, 0], 20);
  return m;
}

function gardenPineNiwaki() {
  const m = new Model('garden_pine_niwaki', { bark: mat('#5c4636', .95), needle: mat('#355a32', .9), needle_b: mat('#3f6b3a', .9), stake: mat('#8a6a45', .9) });
  limb(m, 'bark', [0, 0, 0], [.2, 1.2, 0], .3, .22, 10); limb(m, 'bark', [.2, 1.1, 0], [-.3, 2.2, .1], .22, .16, 10); limb(m, 'bark', [-.3, 2.1, .1], [.35, 3.1, 0], .16, .1, 8);
  for (const [a, b, r] of [[[.2, 1.4, 0], [1.5, 1.9, .3], .1], [[-.3, 2.3, .1], [-1.6, 2.7, -.3], .09], [[.3, 3.0, 0], [1.1, 3.5, .5], .07], [[.2, 2.8, 0], [-.9, 3.4, -.6], .07]]) limb(m, 'bark', a, b, r, r * .6, 6);
  for (const [x, y, z, rx, rz, mm] of [[1.6, 2.0, .3, 1.15, .95, 'needle'], [-1.7, 2.8, -.3, 1.2, 1, 'needle_b'], [1.2, 3.6, .5, .95, .8, 'needle'], [-1, 3.5, -.6, .9, .8, 'needle_b'], [.2, 4.0, 0, 1.1, .95, 'needle']])
    m.sphere(mm, 1, [x, y, z], [rx, .38, rz], 10);
  m.sphere('needle', .75, [-.1, 4.5, 0], [1, .45, .9], 8);
  limb(m, 'stake', [1.5, 0, -.5], [1.5, 1.7, -.5], .035, .03, 6);
  return m;
}

function youngBroadleafSapling() {
  const m = new Model('young_broadleaf_sapling', { bark: mat('#6d5a47', .95), leaf_a: mat('#79a84a', .85), leaf_b: mat('#8bba58', .85), stake: mat('#9a7a52', .9), tie: mat('#d8c890', .9) });
  limb(m, 'bark', [0, 0, 0], [.06, 2.9, 0], .06, .035, 8);
  limb(m, 'stake', [.28, 0, 0], [.28, 2.1, 0], .03, .025, 6);
  for (const y of [.6, 1.3, 1.9]) m.torus('tie', .1, .015, [.17, y, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 5, 10);
  for (const [x, y, z, r] of [[0, 3.5, 0, .8], [.55, 3.1, .2, .6], [-.5, 3.2, -.2, .62], [.1, 2.8, -.55, .5], [.15, 3.0, .6, .5]]) m.sphere(r > .7 ? 'leaf_a' : 'leaf_b', r, [x, y, z], [1, .85, 1], 8);
  return m;
}

function lowFruitTree() {
  const m = new Model('low_fruit_tree', { bark: mat('#5d4a3a', .95), leaf: mat('#5f8f3a', .85), leaf_b: mat('#6fa045', .85), fruit: mat('#c8402e', .5), fruit_b: mat('#e08a2e', .5) });
  const rnd = seeded(9);
  limb(m, 'bark', [0, 0, 0], [0, 1.2, 0], .17, .13, 10);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + .3; limb(m, 'bark', [0, 1, 0], [Math.cos(a) * .9, 2.0, Math.sin(a) * .9], .1, .06, 6); }
  const blobs = [[0, 2.7, 0, 1.1], [.9, 2.3, .3, .85], [-.8, 2.4, -.3, .9], [.2, 2.4, -.9, .8], [-.2, 2.3, .9, .8], [.6, 3.1, -.4, .7], [-.6, 3.1, .4, .7]];
  blobs.forEach(([x, y, z, r], i) => m.sphere(i % 2 ? 'leaf_b' : 'leaf', r, [x, y, z], [1, .9, 1], 9));
  for (let i = 0; i < 16; i++) {
    const [x, y, z, r] = blobs[i % blobs.length], a = i * 2.4 + rnd(), el = (rnd() - .3) * 1.1, d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
    m.sphere(i % 3 ? 'fruit' : 'fruit_b', .1, [x + d[0] * r * .98, y + d[1] * r * .9, z + d[2] * r * .98], [1, 1, 1], 6);
  }
  return m;
}

// ---------------------------------------------------------------- rocks

function roundBoulder() {
  const m = new Model('round_boulder', { stone: mat('#8d8b84', .95), stone_dark: mat('#6f6d68', .95), moss: mat('#5f7f3d', 1) });
  const shape = rock(m, 'stone', { radius: .95, seed: 3, squash: [1.12, .85, 1], rough: .09, detail: 2, floor: -.55 });
  const top = shape.point(.15, 1, .05);
  m.sphere('moss', .5, [top[0], top[1] - .13, top[2]], [1, .28, .9], 8);
  rock(m, 'stone_dark', { radius: .26, seed: 9, rough: .2, detail: 1, floor: -.6 }, [1.2, -.284, .55]);
  rock(m, 'stone_dark', { radius: .2, seed: 4, rough: .2, detail: 1, floor: -.6 }, [-1.1, -.32, .75], [0, .8, 0]);
  return m;
}

function steppingStones() {
  const m = new Model('stepping_stones', { stone: mat('#8a8780', .95), stone_b: mat('#777468', .95), stone_c: mat('#9a968c', .95) });
  const list = [[.05, -1.8, .42], [-.1, -1.0, .36], [.12, -.2, .4], [0, .65, .34], [-.12, 1.4, .38], [.05, 2.1, .32]], mats = ['stone', 'stone_b', 'stone_c'];
  list.forEach(([x, z, r], i) => rock(m, mats[i % 3], { radius: r, seed: i * 3 + 1, squash: [1, .3, .85], rough: .12, detail: 1, floor: -.8 }, [x, .24 * r, z], [0, i * .9, 0]));
  return m;
}

function rockSpire() {
  const m = new Model('rock_spire', { stone: mat('#7a766f', .95), stone_b: mat('#6c6862', .95), stone_c: mat('#8a867e', .95) });
  const stack = [[0, 1.0, 0, 1.0, [1, 1.25, 1], 2], [.1, 2.4, -.05, .92, [1, 1.3, .95], 5], [-.05, 3.7, .05, .82, [1, 1.35, .9], 7], [.05, 4.9, 0, .7, [1, 1.4, .9], 11], [0, 5.9, 0, .5, [.9, 1.2, .9], 13]], mats = ['stone', 'stone_b', 'stone_c'];
  stack.forEach(([x, y, z, r, squash, seed], i) => rock(m, mats[i % 3], { radius: r, seed, squash, rough: .14, detail: 2, floor: -1 }, [x, y, z]));
  [[1.0, .0, .5, .45], [-.9, .0, .6, .38], [.3, .0, -1.0, .4], [-.5, .0, -.8, .3]].forEach(([x, , z, r], i) => rock(m, mats[(i + 1) % 3], { radius: r, seed: i + 20, rough: .2, detail: 1, floor: -.6 }, [x, .25 * r - .18, z]));
  return m;
}

function sandstoneMass() {
  const m = new Model('sandstone_mass', { sand_a: mat('#c8a678', .95), sand_b: mat('#b88f5e', .95), sand_c: mat('#d6b98a', .95), shadow: mat('#9a7a52', .95) });
  const layers = ['sand_a', 'sand_b', 'sand_c', 'sand_a', 'shadow', 'sand_c', 'sand_b'];
  // weathered strata: flattened lumps, each a little smaller and turned, stacked so the edges overlap like eroded beds
  layers.forEach((mm, i) => rock(m, mm, { radius: 1.45 - i * .1, seed: i * 5 + 2, squash: [1.05, .24, .85], rough: .1, detail: 1, floor: -.9 }, [(i % 2 ? .1 : -.08) * i, .22 + i * .34, (i % 3 - 1) * .07], [0, i * .35, 0]));
  rock(m, 'sand_b', { radius: .6, seed: 3, squash: [1.3, .7, 1], rough: .2, detail: 1, floor: -.7 }, [1.9, .25, .5]);
  rock(m, 'shadow', { radius: .45, seed: 8, squash: [1.2, .6, 1], rough: .2, detail: 1, floor: -.7 }, [-1.9, .18, -.6]);
  rock(m, 'sand_c', { radius: .3, seed: 11, squash: [1.2, .7, 1], rough: .2, detail: 1, floor: -.7 }, [1.5, .12, -.9]);
  return m;
}

function iceBlock() {
  const m = new Model('ice_block', { ice: mat('#b3e0f2', .08, .05, { opacity: .9 }), ice_deep: mat('#86c9e8', .1, .05, { opacity: .9 }), frost: mat('#e8f6fb', .6) });
  rock(m, 'ice', { radius: 1.1, seed: 4, squash: [1, 1.15, .9], rough: .28, detail: 0, floor: -.7 });
  rock(m, 'ice_deep', { radius: .75, seed: 8, squash: [1, 1.2, 1], rough: .3, detail: 1, floor: -.7 }, [1.05, -.3, .3], [0, .5, 0]);
  rock(m, 'ice', { radius: .55, seed: 12, squash: [1, 1.3, 1], rough: .3, detail: 1, floor: -.7 }, [-.9, -.45, .6]);
  for (const [x, z, h, r, tilt] of [[.1, -.5, 1.5, .24, .1], [-.4, .3, 1.1, .2, -.2], [.5, .5, .9, .18, .25]]) limb(m, 'ice_deep', [x, .3, z], [x + tilt, .3 + h, z], r, .02, 5);
  m.sphere('frost', .5, [.1, .85, 0], [1, .12, .8], 7);
  return m;
}

function lavaRock() {
  const m = new Model('lava_rock', { rock: mat('#2b2523', .95), rock_b: mat('#3a312d', .95), lava: mat('#ff6a1a', .5, 0, { emissive: '#ff4a05' }) });
  const shape = rock(m, 'rock', { radius: 1, seed: 6, squash: [1.15, .8, 1], rough: .22, detail: 2, floor: -.55 });
  rock(m, 'rock_b', { radius: .5, seed: 14, rough: .25, detail: 1, floor: -.6 }, [1.15, -.3, .5]);
  const dirs = [[.3, .8, .2], [-.4, .7, .5], [.1, .9, -.4], [-.6, .5, -.4], [.7, .5, -.3], [.8, .3, .5], [-.8, .35, .1], [0, .45, .9], [.2, .3, -.95]];
  dirs.forEach(([x, y, z], i) => { const p = shape.point(x, y, z), a = Math.atan2(x, z); m.sphere('lava', .12 + (i % 3) * .03, [p[0] * .98, p[1] * .98, p[2] * .98], [2.6 - (i % 2) * .6, .45, .6], 6, [0, a + 1.2, 0]); });
  const top = shape.point(0, 1, 0);
  m.sphere('lava', .4, [top[0], top[1] - .08, top[2]], [1, .18, .8], 8);
  return m;
}

function oreOutcrop() {
  const m = new Model('ore_outcrop', { rock: mat('#6d6a64', .95), rock_b: mat('#807c74', .95), crystal: mat('#3fb7b0', .25, .1), gold: mat('#d8b13a', .35, .8) });
  const shape = rock(m, 'rock', { radius: 1.1, seed: 12, squash: [1.15, .85, 1], rough: .18, detail: 2, floor: -.55 });
  rock(m, 'rock_b', { radius: .55, seed: 5, rough: .22, detail: 1, floor: -.6 }, [1.3, -.35, .4]);
  [[.2, .9, .15, .8], [-.45, .75, .35, .6], [.5, .7, -.4, .7], [-.2, .8, -.55, .55], [.75, .5, .3, .5], [-.75, .5, -.1, .45]].forEach(([x, y, z, len], i) => {
    const p = shape.point(x, y, z), n = new THREE.Vector3(x, y, z).normalize();
    limb(m, 'crystal', [p[0] * .92, p[1] * .92, p[2] * .92], [p[0] + n.x * len, p[1] + n.y * len, p[2] + n.z * len], .13 - i * .008, .02, 6);
  });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, p = shape.point(Math.cos(a), .35 + (i % 3) * .2, Math.sin(a)); m.sphere('gold', .07, [p[0] * 1.0, p[1], p[2] * 1.0], [1, 1, 1], 5); }
  return m;
}

export const WORLD2_MODELS = [
  { build: kuraStorehouse, approach: true, role: 'building', label: '白壁の土蔵', description: '厚い白漆喰の壁と黒い下見、黒瓦の切妻屋根に鬼瓦、鉄の飾りの付いた重い両開きの扉と、長辺の高い所に鉄格子の小窓を持つ日本の蔵。内部は通行不可。入口側の正面は+Z。', aliases: ['土蔵', '蔵', '白壁の蔵', '漆喰の蔵', 'kura', 'storehouse'], family: 'kura', category: 'architecture', tags: ['和風', '蔵', '農村', '城下町', '倉庫', '歴史'] },
  { build: brickShopfront, approach: true, role: 'building', label: '煉瓦造りの二階建て店舗', description: '赤い煉瓦の壁に明るい目地の帯、一階の大きなショーウィンドウと縞の日よけ、看板板、二階に石の縁取りの縦長窓が三つ並ぶ、平らな屋上と煉瓦の煙突の町の店。内部は通行不可。入口側の正面は+Z。', aliases: ['煉瓦の店舗', 'レンガ造りの商店', '赤煉瓦の店', '洋風の商店', 'brick shop', 'shopfront'], family: 'brick_shop', category: 'architecture', tags: ['洋風', '商店街', '街', '店', '古い街並み', '港町'] },
  { build: stoneChurch, approach: true, role: 'building', label: '石造りの教会', description: '灰色の石積みの身廊に黒い石板の切妻屋根、控え壁と尖頭アーチの窓が並び、正面に尖塔のある鐘楼、アーチの木の扉、薔薇窓を持つ教会。内部は通行不可。入口側の正面は+Z。', aliases: ['教会', '石の教会', '礼拝堂', 'チャペル', 'church', 'stone church'], family: 'church', category: 'architecture', tags: ['洋風', '宗教', '教会', '街', '中世', '結婚式'] },
  { build: woodenSchoolhouse, approach: true, role: 'building', label: '木造の学校校舎', description: '淡い板張りの横長の二階建てで、等間隔に並ぶ白い窓、中央に突き出た玄関と時計のある切妻、屋根の小さな鐘楼を持つ古い校舎。内部は通行不可。玄関側の正面は+Z。', aliases: ['学校校舎', '木造校舎', '小学校', '校舎', 'schoolhouse', 'wooden school'], family: 'school', category: 'architecture', tags: ['学校', '教育', '田舎', '昭和', '街', '子ども'] },
  { build: smallClinic, approach: true, role: 'building', label: '平屋の診療所', description: '白い壁に緑の帯と低い寄棟屋根、二本の柱の車寄せ、ガラスの自動扉風の入口、緑の十字の円い看板、スロープを備えた平屋の診療所。内部は通行不可。入口側の正面は+Z。', aliases: ['診療所', 'クリニック', '町の病院', '医院', 'clinic', 'small clinic'], family: 'clinic', category: 'architecture', tags: ['医療', '病院', '街', '住宅街', '福祉', '現代'] },
  { build: logCabin, approach: true, role: 'building', label: 'ログハウス', description: '角を突き出して積み上げた丸太の壁、板葺きの切妻屋根、二本の柱の屋根付きポーチと階段、石の煙突を持つ山小屋。内部は通行不可。入口側の正面は+Z。', aliases: ['ログハウス', '丸太小屋', '山小屋', 'ログキャビン', 'log cabin', 'cabin'], family: 'log_cabin', category: 'architecture', tags: ['山', '森', 'キャンプ', '別荘', '素朴', '自然'] },
  { build: thatchedFarmhouse, approach: true, role: 'building', label: '茅葺きの民家', description: '分厚い茅葺きの寄棟屋根、漆喰と木の柱が見える低い壁、前面の縁側と障子の引き戸、格子窓を持つ日本の古い農家。内部は通行不可。縁側のある正面は+Z。', aliases: ['茅葺き民家', '茅葺きの家', '古民家', '農家', 'thatched house', 'farmhouse'], family: 'thatched_house', category: 'architecture', tags: ['和風', '農村', '里山', '古民家', '歴史', '田舎'] },
  { build: threeStoryInn, approach: true, role: 'building', label: '三階建ての宿', description: '暗い木の一階と白い漆喰の二・三階、前面の二段の縁側風の手すり付き回廊、瓦の寄棟屋根、入口の暖簾と赤い提灯を持つ三階建ての旅館。内部は通行不可。入口側の正面は+Z。', aliases: ['三階建ての旅館', '旅館', '宿屋', '温泉宿', 'inn', 'ryokan'], family: 'inn', category: 'architecture', tags: ['和風', '宿', '温泉', '観光', '城下町', '旅'] },
  { build: whiteBirch, role: 'tree', label: '白い幹の白樺', description: '白い樹皮に黒い横の斑紋が並ぶ細い幹と、明るい黄緑の小さな葉の塊がまばらに付く高い白樺の木。', aliases: ['白樺', '白樺の木', 'シラカバ', 'birch', 'white birch'], family: 'birch-tree', category: 'tree', tags: ['自然', '森', '高原', '北国', '林'] },
  { build: weepingWillow, role: 'tree', label: '枝垂れる柳', description: '太い幹から広がる丸い樹冠から、細い黄緑の枝が地面近くまで垂れ下がる柳の木。', aliases: ['柳', '枝垂れ柳', 'しだれ柳', 'weeping willow', 'willow'], family: 'willow-tree', category: 'tree', tags: ['水辺', '川', '池', '公園', '和風', '自然'] },
  { build: bambooClump, role: 'tree', label: '竹の一株', description: '緑の節のある細い竹が九本ほど斜めに伸び、先に笹の葉が束になって付く竹の株立ち。', aliases: ['竹', '竹の株', '竹藪', '笹竹', 'bamboo', 'bamboo clump'], family: 'bamboo', category: 'tree', tags: ['和風', '竹林', '庭園', '里山', '自然'] },
  { build: smallPalm, role: 'tree', label: '小型のヤシ', description: '緩く曲がった環状の模様のある幹の先に、八〜九枚の羽状の葉が垂れて広がり、茶色の実が付く背の低いヤシ。', aliases: ['小型のヤシ', '低いヤシ', '小さなヤシ', '南国の小さな木', 'small palm', 'dwarf palm'], family: 'palm-small', category: 'tree', tags: ['南国', '海辺', 'リゾート', '港', '熱帯'] },
  { build: ginkgoGolden, role: 'tree', label: '黄葉したイチョウ', description: '太い幹から上へ広がる卵形の樹冠が一面に黄金色の葉の塊で覆われ、足元に黄色い落ち葉が敷かれたイチョウの大木。', aliases: ['イチョウ', '銀杏', '黄葉のイチョウ', '秋のイチョウ', 'ginkgo', 'gingko'], family: 'ginkgo-tree', category: 'tree', tags: ['秋', '紅葉', '並木', '神社', '公園', '和風'] },
  { build: gardenPineNiwaki, role: 'tree', label: '庭木の松', description: 'くねった幹と支え棒を持ち、雲のように刈り込まれた濃い緑の葉の段を何層も重ねた、日本庭園の手入れされた松。', aliases: ['庭木の松', '庭園の松', '盆栽風の松', '刈り込んだ松', 'garden pine', 'niwaki'], family: 'garden-pine', category: 'tree', tags: ['庭園', '和風', '旅館', '神社', '日本庭園'] },
  { build: youngBroadleafSapling, role: 'tree', label: '支柱のある広葉樹の若木', description: '細い幹に支柱を添えて紐で結び、小さな丸い葉の塊を載せた植えたばかりの広葉樹の若木。', aliases: ['若木', '広葉樹の若木', '苗木', '街路樹の若木', 'sapling', 'young tree'], family: 'sapling', category: 'tree', tags: ['公園', '街路', '植樹', '新しい街', '住宅街'] },
  { build: lowFruitTree, role: 'tree', label: '実のなる背の低い果樹', description: '低い幹から枝を張った丸い樹冠に、赤とだいだい色の小さな実がいくつも付く背の低い果樹。', aliases: ['果樹', '果樹園の木', 'りんごの木', '実のなる木', 'fruit tree', 'apple tree'], family: 'fruit-tree', category: 'tree', tags: ['果樹園', '農村', '庭', '田舎', '収穫'] },
  { build: roundBoulder, role: 'rock', label: '苔むした丸い岩', description: '角の取れた灰色の大きな丸い岩に、上面の苔と、足元の二つの小石が添えられた岩。', aliases: ['丸い岩', '丸石', '苔むした岩', '大きな丸石', 'round boulder', 'mossy boulder'], family: 'boulder', category: 'rock', tags: ['自然', '川辺', '庭', '山', '森'] },
  { build: steppingStones, role: 'rock', label: '飛び石の列', description: '平たい灰色の石が六つ、緩い間隔で一列に並んだ庭の飛び石。', aliases: ['飛び石', '飛石', '踏み石', '庭の飛び石', 'stepping stones', 'stepping stone path'], family: 'stepping-stones', category: 'rock', tags: ['庭園', '和風', '庭', '小道', '川'] },
  { build: rockSpire, role: 'rock', label: '積み重なった岩柱', description: '丸みのある岩が五段に積み重なって細く高く立ち上がり、足元に小さな岩が散らばる岩の柱。', aliases: ['岩柱', '岩の柱', '奇岩', '積み岩', 'rock spire', 'rock pillar'], family: 'rock-spire', category: 'rock', tags: ['山', '荒野', '谷', '自然', '観光'] },
  { build: sandstoneMass, role: 'rock', label: '縞模様の砂岩の塊', description: '黄土色や赤茶色の平たい砂岩が七段に積み重なり、上へ行くほど少しずつ小さくなる地層状の塊と、足元の岩片。', aliases: ['砂岩', '砂岩の塊', '縞の岩', '地層の岩', 'sandstone', 'layered rock'], family: 'sandstone', category: 'rock', tags: ['砂漠', '荒野', '峡谷', '乾燥地', '自然'] },
  { build: iceBlock, role: 'rock', label: '透き通った氷塊', description: '青白く半透明の角ばった氷の塊が重なり、上へ尖る氷柱が数本伸び、上面に霜が載った氷塊。', aliases: ['氷塊', '氷の塊', '流氷', '氷の岩', 'ice block', 'ice chunk'], family: 'ice', category: 'rock', tags: ['雪', '氷', '極地', '冬', '洞窟'] },
  { build: lavaRock, role: 'rock', label: '亀裂の光る溶岩岩', description: '黒く荒れた岩の表面に、橙色に光る亀裂と上面の溶けた溜まりが走る溶岩の岩。', aliases: ['溶岩岩', '溶岩の岩', '火山岩', '赤熱した岩', 'lava rock', 'magma rock'], family: 'lava-rock', category: 'rock', tags: ['火山', '溶岩', '地獄', '荒野', 'ファンタジー'] },
  { build: oreOutcrop, role: 'rock', label: '結晶と金が覗く鉱石の露頭', description: '灰色の岩の表面から青緑の結晶が数本斜めに突き出し、金色の粒が散らばる鉱石の露頭。', aliases: ['鉱石の露頭', '鉱脈', '鉱石の岩', '結晶の岩', 'ore outcrop', 'ore vein'], family: 'ore-rock', category: 'rock', tags: ['鉱山', '洞窟', '洞窟探検', 'ファンタジー', '資源'] },
];
