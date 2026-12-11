// World pack 3: eight vehicles, seven covers and barriers, and six landmarks and towers. Own shapes from primitives; no external assets.
// Front faces +Z (a vehicle's nose, a gate's approach side, a tower's ladder side).
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';
import { glassMat, seeded, limb, bar, frustum, rock } from './helpers.mjs';

const TURN = [0, -Math.PI / 2, 0];
// A wheel with its axle along x: tyre and hub. w is the tread width.
function wheel(m, tyre, hub, [x, y, z], r, w) {
  m.cyl(tyre, r, r, w, [x, y, z], 18, [0, 0, Math.PI / 2]);
  m.cyl(hub, r * .55, r * .55, w + .03, [x, y, z], 12, [0, 0, Math.PI / 2]);
}

// ---------------------------------------------------------------- vehicles

function boxTruck() {
  const m = new Model('box_truck', {
    cab: mat('#2f5d8c', .5, .2), cargo: mat('#f2f2f0', .55, .1), rib: mat('#cfd3d6', .5, .2), chassis: mat('#25282b', .8, .3), glass: glassMat('#1f2a33', .85),
    tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8), trim: mat('#202428', .6, .3), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }),
  });
  m.box('chassis', [2.2, .4, 7.8], [0, .8, -.1]);
  m.prism('cab', [[1.2, .9], [3.8, .9], [3.8, 1.9], [3.55, 2.9], [2.1, 3.2], [1.2, 3.2]], 2.4, [0, 0, 0], TURN);
  m.box('glass', [2.2, .95, .06], [0, 2.4, 3.67], [-.34, 0, 0]);
  for (const s of [-1, 1]) { m.box('glass', [.05, .9, 1.3], [s * 1.21, 2.45, 2.35]); m.box('trim', [.06, .12, 2.4], [s * 1.21, 1.5, 2.5]); bar(m, 'trim', [s * 1.35, 2.9, 3.4], [s * 1.55, 2.6, 3.4], .06); m.box('trim', [.1, .5, .16], [s * 1.55, 2.45, 3.4]); }
  m.box('cargo', [2.5, 2.6, 5.4], [0, 2.3, -1.7]);
  for (let i = 0; i < 6; i++) m.box('rib', [2.54, 2.6, .05], [0, 2.3, -4.2 + i * 1.0]);
  m.box('rib', [2.54, .1, 5.4], [0, 1.05, -1.7]);
  m.box('trim', [2.3, .3, .4], [0, .62, -4.6]); m.box('trim', [2.4, .25, .3], [0, .62, 3.95]);
  for (const x of [-.8, .8]) { m.box('lamp', [.4, .25, .1], [x, 1.4, 3.82]); m.box('tail', [.25, .4, .06], [x * 1.4, 1.2, -4.42]); }
  for (const z of [2.7, -2.3, -3.5]) for (const s of [-1, 1]) {
    m.box('trim', [.3, .95, 1.15], [s * 1.08, .95, z]);
    wheel(m, 'tyre', 'hub', [s * 1.1, .5, z], .5, .3);
  }
  return m;
}

function patrolCar() {
  const m = new Model('patrol_car', {
    white: mat('#ececea', .45, .2), black: mat('#1d1f22', .5, .2), glass: glassMat('#1c2630', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8),
    lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }), red: mat('#d1242e', .4, 0, { emissive: '#8a0f16' }), blue: mat('#2147d6', .4, 0, { emissive: '#0f2a8a' }), trim: mat('#2a2d31', .6, .3),
  });
  m.prism('white', [[-2.35, .4], [2.35, .4], [2.4, .8], [1.3, .92], [-2.2, .95], [-2.4, .8]], 1.85, [0, 0, 0], TURN);
  m.prism('white', [[-1.3, .9], [1.0, .9], [.55, 1.45], [-.7, 1.5], [-1.2, 1.2]], 1.7, [0, 0, 0], TURN);
  for (const s of [-1, 1]) {
    m.box('black', [.05, .42, 1.15], [s * .93, .72, .55]); m.box('black', [.05, .42, 1.1], [s * .93, .72, -.7]);
    m.box('glass', [.04, .32, 1.5], [s * .87, 1.17, -.12]);
  }
  m.box('glass', [1.6, .5, .05], [0, 1.2, .93], [-.55, 0, 0]); m.box('glass', [1.6, .4, .05], [0, 1.18, -1.28], [.6, 0, 0]);
  m.box('trim', [.9, .12, .3], [0, 1.57, -.1]);
  m.box('red', [.4, .1, .28], [-.22, 1.67, -.1]); m.box('blue', [.4, .1, .28], [.22, 1.67, -.1]);
  m.box('black', [1.5, .25, .1], [0, .62, 2.43]);
  for (const x of [-.7, .7]) { m.box('lamp', [.4, .2, .08], [x, .75, 2.42]); m.box('tail', [.4, .15, .06], [x, .8, -2.43]); }
  m.box('trim', [1.9, .2, .14], [0, .5, 2.4]); m.box('trim', [1.9, .2, .14], [0, .5, -2.4]);
  for (const z of [1.45, -1.5]) for (const s of [-1, 1]) { m.cyl('black', .4, .4, .02, [s * .93, .36, z], 16, [0, 0, Math.PI / 2]); wheel(m, 'tyre', 'hub', [s * .86, .34, z], .34, .24); }
  return m;
}

function ambulanceVan() {
  const m = new Model('ambulance_van', {
    body: mat('#f3f3f1', .45, .2), stripe: mat('#d1242e', .5, .1), glass: glassMat('#1f2a33', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8),
    trim: mat('#25282b', .6, .3), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }), red: mat('#d1242e', .4, 0, { emissive: '#8a0f16' }), white: mat('#ffffff', .4, 0, { emissive: '#8a8a8a' }), blue: mat('#2a5fb5', .5, .1),
  });
  m.prism('body', [[-2.9, .45], [2.9, .45], [2.95, 1.2], [2.5, 1.35], [1.6, 2.35], [-2.9, 2.35]], 2.1, [0, 0, 0], TURN);
  for (const s of [-1, 1]) {
    m.box('stripe', [.04, .3, 4.5], [s * 1.06, 1.2, -.6]); m.box('blue', [.04, .12, 4.5], [s * 1.06, .95, -.6]);
    m.box('glass', [.04, .6, 1.0], [s * 1.06, 1.75, 1.95]);
    m.box('trim', [.04, 1.7, .05], [s * 1.06, 1.45, -.7]); m.box('trim', [.04, 1.7, .05], [s * 1.06, 1.45, .6]);
  }
  m.box('glass', [1.9, .9, .05], [0, 1.9, 2.18], [-.62, 0, 0]);
  m.box('trim', [1.9, .06, .05], [0, 1.4, -2.92]); m.box('trim', [.05, 1.8, .05], [0, 1.45, -2.93]);
  m.box('stripe', [2.0, .3, .06], [0, 1.2, -2.92]);
  m.box('trim', [1.4, .12, .3], [0, 2.4, 1.4]);
  m.box('red', [.45, .13, .3], [-.5, 2.48, 1.4]); m.box('white', [.45, .13, .3], [.5, 2.48, 1.4]);
  m.box('trim', [2.1, .25, .3], [0, .55, 2.95]); m.box('trim', [2.1, .25, .3], [0, .55, -2.95]);
  for (const x of [-.75, .75]) { m.box('lamp', [.4, .25, .08], [x, 1.0, 2.97]); m.box('tail', [.2, .5, .06], [x * 1.25, 1.2, -2.93]); }
  for (const z of [1.9, -1.8]) for (const s of [-1, 1]) { m.box('trim', [.12, .8, 1.0], [s * 1.0, .8, z]); wheel(m, 'tyre', 'hub', [s * .95, .4, z], .4, .26); }
  return m;
}

function streetMotorcycle() {
  const m = new Model('street_motorcycle', {
    tank: mat('#b6232b', .35, .3), frame: mat('#2a2d31', .5, .5), seat: mat('#1c1c1e', .8), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .3, .8), chrome: mat('#c7ccd1', .25, .9),
    lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }), engine: mat('#555a60', .5, .6),
  });
  for (const z of [.8, -.8]) { m.torus('tyre', .24, .1, [0, .34, z], [0, Math.PI / 2, 0], Math.PI * 2, 8, 20); m.cyl('hub', .2, .2, .12, [0, .34, z], 12, [0, 0, Math.PI / 2]); }
  for (const s of [-1, 1]) limb(m, 'chrome', [s * .1, .34, .8], [s * .1, 1.0, .5], .03, .03, 6);
  m.box('frame', [.14, .1, 1.0], [0, .55, -.3]);
  limb(m, 'frame', [0, .55, -.9], [0, .45, .35], .05, .05, 6); limb(m, 'frame', [0, 1.0, .5], [0, .6, -.1], .05, .05, 6);
  m.box('engine', [.34, .42, .5], [0, .5, .0]);
  m.sphere('tank', .27, [0, .98, .12], [.85, .7, 1.4], 10);
  m.box('seat', [.28, .1, .7], [0, .9, -.45]);
  m.box('frame', [.16, .08, .45], [0, .94, -.95], [.2, 0, 0]); m.box('tail', [.1, .06, .05], [0, .9, -1.2]);
  m.cyl('chrome', .02, .02, .8, [0, 1.07, .5], 6, [0, 0, Math.PI / 2]);
  m.sphere('lamp', .1, [0, .95, .72], [1, 1, .8], 8);
  limb(m, 'chrome', [.17, .3, -.1], [.17, .27, -.95], .045, .035, 8); limb(m, 'chrome', [-.17, .3, -.1], [-.17, .27, -.95], .045, .035, 8);
  m.box('frame', [.4, .04, .22], [0, .62, 1.0]);
  return m;
}

function commuterTrainCar() {
  const m = new Model('commuter_train_car', {
    body: mat('#dfe3e6', .5, .3), band: mat('#2b6cb0', .5, .2), glass: glassMat('#1f2e3a', .85), door: mat('#8fa0ad', .5, .3), under: mat('#2a2d31', .8, .3), roof: mat('#9aa3aa', .6, .3),
    tyre: mat('#3a3d41', .7, .6), steel: mat('#4a4f55', .5, .6), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }),
  });
  m.prism('body', [[-9.8, .95], [9.8, .95], [9.8, 3.3], [9.2, 3.95], [8.6, 4.05], [-9.8, 4.05]], 2.9, [0, 0, 0], TURN);
  m.box('under', [2.7, .5, 15], [0, .75, 0]);
  for (const s of [-1, 1]) {
    m.box('band', [.04, .35, 18.4], [s * 1.46, 1.45, -.2]);
    for (let i = 0; i < 8; i++) { const z = -8.2 + i * 2.2 - (i > 3 ? 0 : 0); if (Math.abs(z - -3) < .9 || Math.abs(z - 4.2) < .9) continue; m.box('glass', [.04, 1.0, 1.4], [s * 1.46, 2.75, z]); }
    for (const z of [-3, 4.2]) { m.box('door', [.05, 2.3, 1.3], [s * 1.46, 2.2, z]); m.box('glass', [.05, 1.5, 1.0], [s * 1.47, 2.5, z]); }
  }
  m.box('glass', [2.4, 1.1, .05], [0, 3.1, 9.62], [-.5, 0, 0]);
  m.box('lamp', [.3, .2, .06], [-.9, 1.7, 9.82]); m.box('lamp', [.3, .2, .06], [.9, 1.7, 9.82]);
  m.box('tail', [.3, .2, .06], [-.9, 1.7, -9.82]); m.box('door', [1.1, 2.6, .05], [0, 2.4, -9.82]);
  for (const z of [-6, -1.5, 3, 7.5]) m.box('roof', [1.8, .3, 1.8], [0, 4.2, z]);
  for (const z of [5.2, 8]) { limb(m, 'steel', [.6, 4.05, z], [.1, 4.9, z - .5], .05, .04, 6); limb(m, 'steel', [-.6, 4.05, z], [-.1, 4.9, z - .5], .05, .04, 6); m.box('steel', [1.8, .06, .1], [0, 4.95, z - .5]); }
  for (const z of [-6.4, 6.4]) { m.box('steel', [2.2, .3, 2.2], [0, .7, z]); for (const dz of [-.85, .85]) for (const s of [-1, 1]) m.cyl('tyre', .46, .46, .15, [s * .75, .46, z + dz], 16, [0, 0, Math.PI / 2]); }
  return m;
}

function sailingShip() {
  const m = new Model('sailing_ship', {
    hull: mat('#6b4426', .85), hull_dark: mat('#3e2916', .85), deck: mat('#9b7a4f', .85), rail: mat('#7a5530', .85), mast: mat('#5a3d22', .85), sail: mat('#efe9d8', .9), sail_b: mat('#e3dac0', .9),
    cabin: mat('#8a6238', .85), glass: glassMat('#2a3238', .8), flag: mat('#b3342c', .85), rope: mat('#2c2418', .9), gold: mat('#c9a24a', .5, .5),
  });
  m.prism('hull_dark', [[-5.8, .5], [3.5, .15], [6.2, .8], [7.6, 2.7], [6, 2.3], [0, 1.9], [-5, 2.3], [-6.6, 3.4], [-6.6, 1.2]], 3.0, [0, 0, 0], TURN);
  m.prism('hull', [[-6.5, 1], [6.6, 1], [7.6, 2.7], [6, 2.3], [0, 1.9], [-5, 2.3], [-6.6, 3.4]], 4.4, [0, 0, 0], TURN);
  m.box('deck', [3.9, .1, 11], [0, 2.02, .1]);
  for (const s of [-1, 1]) { m.box('rail', [.12, .55, 11.5], [s * 2.14, 2.4, .3]); m.box('rail', [.14, .14, 11.8], [s * 2.14, 2.72, .3]); }
  const masts = [[0, 12.4, .2], [3.9, 10.4, .17], [-3.7, 8.6, .15]];
  masts.forEach(([z, h, r]) => limb(m, 'mast', [0, 2, z], [0, 2 + h, z], r, r * .6, 8));
  m.box('cabin', [3.2, 1.2, 2.2], [0, 4, -5.3]); m.box('rail', [3.4, .12, 2.4], [0, 4.65, -5.3]);
  for (const x of [-.9, 0, .9]) m.box('glass', [.5, .5, .06], [x, 4.0, -6.42]);
  m.box('hull_dark', [.18, 1.8, .7], [0, 1.4, -6.9]);
  // square sails on the main and fore masts, a smaller one on the mizzen, a jib and a pennant
  [[0, 4.9, 3.2, 5.2, .55], [0, 8.4, 2.8, 4.2, .4], [3.9, 4.6, 2.8, 4.4, .5], [3.9, 7.7, 2.4, 3.6, .38], [-3.7, 5.8, 3.0, 3.6, .5]].forEach(([z, y, h, w, bulge], i) => {
    m.cyl('mast', .08, .08, w + .6, [0, y + h / 2 + .1, z + .12], 8, [0, 0, Math.PI / 2]);
    m.box(i % 2 ? 'sail_b' : 'sail', [w, h, .08], [0, y - .1, z + .16 + bulge * .1], [0, 0, 0]);
    m.sphere(i % 2 ? 'sail_b' : 'sail', 1, [0, y - .1, z + .2 + bulge * .1], [w / 2, h / 2, .16 + bulge * .1], 8);
  });
  limb(m, 'mast', [0, 2.4, 6.9], [0, 4.0, 9.6], .12, .07, 6);
  m.prism('sail', [[4.6, 4.2], [9.3, 4.0], [4.7, 9.4]], .06, [0, 0, 0], TURN);
  m.prism('flag', [[0, 0], [1.2, .2], [0, .4]], .04, [0, 14.6, 0.2]);
  m.sphere('gold', .14, [0, 14.45, 0], [1, 1, 1], 8);
  for (const [x, z] of [[-1.9, 4.5], [1.9, 4.5], [-1.9, -2], [1.9, -2]]) limb(m, 'rope', [x, 2.7, z], [0, 7, z > 0 ? 3.9 : 0], .025, .02, 4);
  return m;
}

function lightAircraft() {
  const m = new Model('light_aircraft', {
    skin: mat('#f0f0ea', .45, .2), stripe: mat('#c0392b', .45, .2), glass: glassMat('#2a3a46', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8), dark: mat('#2a2d31', .5, .4), prop: mat('#2b2b2e', .6, .3),
  });
  m.lathe('skin', [[0, -3.4], [.12, -3.3], [.3, -2.4], [.5, -1.0], [.62, .3], [.58, 1.4], [.5, 2.3], [.3, 2.9], [0, 3.0]], [0, 1.45, 0], 14, [Math.PI / 2, 0, 0]);
  m.cyl('dark', .52, .5, .6, [0, 1.45, 2.85], 14, [Math.PI / 2, 0, 0]);
  m.cyl('prop', .02, .2, .3, [0, 1.45, 3.35], 10, [Math.PI / 2, 0, 0]);
  m.box('prop', [.14, 2.0, .04], [0, 1.45, 3.22]); m.box('prop', [2.0, .14, .04], [0, 1.45, 3.22], [0, 0, .5]);
  for (const s of [1, -1]) {
    m.prism('skin', [[0, -.6], [4.3, -.3], [4.3, .6], [0, .9]].map(([x, y]) => [x * s, y]), .12, [0, 2.05, .3], [-Math.PI / 2, 0, 0]);
    m.prism('skin', [[0, -.4], [1.6, -.2], [1.6, .4], [0, .6]].map(([x, y]) => [x * s, y]), .1, [0, 1.65, -2.9], [-Math.PI / 2, 0, 0]);
    limb(m, 'dark', [s * .5, 1.0, .4], [s * 2.2, 2.0, .3], .04, .04, 5);
    limb(m, 'dark', [s * .5, .7, .3], [s * 1.0, .32, .3], .05, .04, 6);
    wheel(m, 'tyre', 'hub', [s * 1.05, .3, .3], .3, .15);
  }
  m.box('stripe', [1.28, .12, 5.6], [0, 1.5, -.3]);
  m.prism('skin', [[-3.0, 1.0], [-2.0, 1.0], [-3.1, 2.5], [-3.5, 2.5]], .1, [0, 0, 0], TURN);
  m.sphere('glass', .5, [0, 1.95, .6], [1.05, .75, 1.7], 10);
  limb(m, 'dark', [0, 1.0, 2.3], [0, .32, 2.3], .05, .04, 6); wheel(m, 'tyre', 'hub', [0, .28, 2.3], .26, .12);
  return m;
}

function battleTank() {
  const m = new Model('battle_tank', {
    hull: mat('#5a6b3c', .75, .2), hull_dark: mat('#3a4528', .8, .2), track: mat('#26282a', .85, .4), wheel: mat('#33372f', .8, .3), steel: mat('#2f3236', .5, .6), glass: glassMat('#1c2428', .8),
  });
  m.prism('hull', [[-3.6, .6], [3.4, .6], [3.9, 1.1], [3.5, 1.6], [2.2, 1.85], [-3.4, 1.85], [-3.7, 1.4]], 2.6, [0, 0, 0], TURN);
  for (const s of [-1, 1]) {
    m.box('track', [.75, 1.0, 7.0], [s * 1.65, .55, 0]);
    for (const z of [-3.5, 3.5]) m.cyl('track', .5, .5, .75, [s * 1.65, .55, z], 16, [0, 0, Math.PI / 2]);
    for (let i = 0; i < 6; i++) m.cyl('wheel', .38, .38, .16, [s * 2.07, .5, -3 + i * 1.2], 12, [0, 0, Math.PI / 2]);
    m.cyl('wheel', .42, .42, .16, [s * 2.07, .65, 3.6], 12, [0, 0, Math.PI / 2]);
    m.box('hull_dark', [.12, .7, 6.6], [s * 2.05, 1.3, -.1]);
  }
  m.add('hull', new THREE.CylinderGeometry(1.0, 1.25, .8, 8), [0, 2.25, -.2], [0, Math.PI / 8, 0], [1.2, 1, 1.15]);
  m.box('hull', [1.1, .8, .5], [0, 2.2, 1.45]);
  limb(m, 'steel', [0, 2.2, 1.7], [0, 2.2, 6.0], .13, .12, 10);
  m.cyl('steel', .17, .17, .5, [0, 2.2, 6.2], 10, [Math.PI / 2, 0, 0]);
  m.cyl('hull_dark', .32, .36, .2, [.6, 2.75, -.4], 10); m.box('glass', [.3, .1, .1], [.6, 2.78, -.15]);
  m.box('hull_dark', [.5, .2, .6], [-.6, 2.7, -1.1]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.cyl('steel', .06, .06, .3, [s * 1.3, 2.35, .3 + i * .22], 6, [0, 0, Math.PI / 2]);
  limb(m, 'steel', [-.9, 2.8, -1.5], [-1.2, 5.2, -1.7], .025, .015, 5);
  m.box('hull_dark', [1.8, .3, 1.2], [0, 2.0, -3.4]);
  return m;
}

// ---------------------------------------------------------------- covers and barriers

function lowStoneWall() {
  const m = new Model('low_stone_wall', { stone_a: mat('#8a867e', .95), stone_b: mat('#76726b', .95), stone_c: mat('#9a968c', .95), cap: mat('#a8a49a', .95), moss: mat('#5f7f3d', 1) });
  const rnd = seeded(14), mats = ['stone_a', 'stone_b', 'stone_c'];
  for (let row = 0; row < 3; row++) {
    let x = -2 + (row % 2) * .25;
    while (x < 1.8) {
      const w = .5 + rnd() * .4, d = .56 + rnd() * .1;
      m.box(mats[Math.floor(rnd() * 3)], [w - .03, .32, d], [x + w / 2, .17 + row * .33, (rnd() - .5) * .05], [0, (rnd() - .5) * .08, 0]);
      x += w;
    }
  }
  for (let i = 0; i < 5; i++) m.box('cap', [.88, .14, .64 + rnd() * .06], [-1.7 + i * .85, 1.06, (rnd() - .5) * .04], [0, (rnd() - .5) * .06, 0]);
  for (const x of [-1.2, .5, 1.5]) m.sphere('moss', .22, [x, 1.12, 0], [1.4, .35, 1], 6);
  return m;
}

function woodenStakeFence() {
  const m = new Model('wooden_stake_fence', { wood: mat('#8a6a45', .92), wood_dark: mat('#6a4f31', .92), rope: mat('#c9b68a', .9) });
  const rnd = seeded(8);
  for (let i = 0; i < 11; i++) {
    const x = -2.1 + i * .42, h = 1.1 + rnd() * .25;
    limb(m, i % 2 ? 'wood' : 'wood_dark', [x, 0, 0], [x, h, 0], .075, .07, 6);
    limb(m, i % 2 ? 'wood' : 'wood_dark', [x, h, 0], [x, h + .22, 0], .07, .012, 6);
  }
  for (const y of [.45, .95]) m.box('wood', [4.4, .1, .08], [0, y, .09]);
  for (let i = 0; i < 11; i++) for (const y of [.45, .95]) m.box('rope', [.1, .1, .12], [-2.1 + i * .42, y, .09]);
  return m;
}

function chainLinkFence() {
  const m = new Model('chain_link_fence', { post: mat('#7c858c', .5, .6), wire: mat('#a7b0b6', .45, .7), foot: mat('#9a9890', .95) });
  for (const x of [-2, 0, 2]) { m.cyl('post', .05, .05, 2.2, [x, 1.1, 0], 8); m.cyl('foot', .14, .16, .2, [x, .1, 0], 8); }
  m.cyl('post', .035, .035, 4.1, [0, 2.0, 0], 8, [0, 0, Math.PI / 2]);
  m.cyl('post', .03, .03, 4.1, [0, .22, 0], 8, [0, 0, Math.PI / 2]);
  // two crossing sets of diagonal wires across the panel, clipped to the rectangle (u from the left post, v up from the bottom rail)
  const W = 3.9, H = 1.76, step = .36, at = (u, v) => [u - W / 2, v + .24, 0];
  for (let c = -W; c <= H; c += step) {
    const u0 = Math.max(0, -c), u1 = Math.min(W, H - c);
    if (u1 - u0 > .15) bar(m, 'wire', at(u0, u0 + c), at(u1, u1 + c), .02);
  }
  for (let c = 0; c <= H + W; c += step) {
    const u0 = Math.max(0, c - H), u1 = Math.min(W, c);
    if (u1 - u0 > .15) bar(m, 'wire', at(u0, c - u0), at(u1, c - u1), .02);
  }
  return m;
}

function constructionBarricade() {
  const m = new Model('construction_barricade', { white: mat('#f1f1ee', .6), orange: mat('#e8631a', .55), leg: mat('#4a4f55', .5, .6), lamp: mat('#ffb11a', .4, 0, { emissive: '#d98a00' }), base: mat('#2a2d31', .7) });
  for (const y of [.95, .55]) {
    m.box('white', [2.4, .24, .06], [0, y, 0]);
    for (let i = 0; i < 6; i++) m.box('orange', [.2, .26, .075], [-1.05 + i * .42, y, 0], [0, 0, .7]);
  }
  for (const x of [-1.0, 1.0]) for (const z of [-.42, .42]) limb(m, 'leg', [x, 1.05, 0], [x, 0, z], .04, .04, 6);
  for (const x of [-1.0, 1.0]) m.box('base', [.12, .06, 1.0], [x, .03, 0]);
  m.cyl('base', .09, .09, .12, [0, 1.2, 0], 10); m.sphere('lamp', .1, [0, 1.3, 0], [1, 1.1, 1], 8);
  return m;
}

function checkpointGate() {
  const m = new Model('checkpoint_gate', {
    red: mat('#c4262e', .55), white: mat('#f1f1ee', .6), post: mat('#4a4f55', .5, .6), base: mat('#2a2d31', .7), lamp: mat('#ffb11a', .4, 0, { emissive: '#d98a00' }),
    booth: mat('#cfd6da', .65), roof: mat('#5a6a72', .6), glass: glassMat('#26343c', .8), door: mat('#7a858c', .6), found: mat('#9a9890', .95),
  });
  m.box('found', [1.8, .15, 1.8], [-4.4, .075, 0]);
  m.box('booth', [1.6, 2.4, 1.6], [-4.4, 1.35, 0]);
  m.box('roof', [2.1, .15, 2.1], [-4.4, 2.62, 0]);
  m.box('glass', [1.1, .8, .06], [-4.4, 1.7, .83]); m.box('glass', [.06, .8, 1.1], [-3.57, 1.7, 0]);
  m.box('door', [.7, 1.8, .05], [-4.7, 1.05, .83]);
  m.box('post', [.4, 1.0, .4], [-2.8, .5, .4]); m.box('base', [.5, .1, .5], [-2.8, .05, .4]);
  m.sphere('lamp', .13, [-2.8, 1.13, .4], [1, 1.1, 1], 8);
  for (let i = 0; i < 10; i++) m.box(i % 2 ? 'white' : 'red', [.5, .12, .1], [-2.4 + i * .5 + .25, 1.05, .4]);
  m.box('post', [.3, .3, .6], [-3.0, 1.05, .4]);
  m.box('post', [.16, 1.0, .16], [2.9, .5, .4]); m.box('base', [.4, .08, .4], [2.9, .04, .4]);
  return m;
}

function tireWall() {
  const m = new Model('tire_wall', { tyre: mat('#1e1e20', .95), tyre_b: mat('#2a2a2d', .95), paint: mat('#d9d6cc', .8) });
  const rows = [[5, 0], [4, .45], [5, 0]];
  rows.forEach(([count, shift], row) => { for (let i = 0; i < count; i++) m.torus(i % 2 ? 'tyre_b' : 'tyre', .38, .14, [-1.8 + shift + i * .9, .14 + row * .28, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 14); });
  for (const x of [-1.8, -.9, 0, .9, 1.8]) m.box('paint', [.5, .02, .02], [x, .56 + .02, .0]);
  return m;
}

function brokenBrickWall() {
  const m = new Model('broken_brick_wall', { brick: mat('#8c4c3b', .92), brick_b: mat('#a05a45', .92), mortar: mat('#b9aa94', .95), rebar: mat('#4a3a30', .6, .5), chunk: mat('#8f8a80', .95) });
  const rnd = seeded(19);
  const heights = [.9, 1.5, 2.2, 1.7, 1.1, .6, 1.3, .8];
  heights.forEach((h, i) => { m.box(i % 2 ? 'brick_b' : 'brick', [.5, h, .38], [-1.9 + i * .54, h / 2, 0], [0, (rnd() - .5) * .04, 0]); if (i % 3 === 0) limb(m, 'rebar', [-1.9 + i * .54, h - .05, 0], [-1.9 + i * .54 + (rnd() - .5) * .2, h + .5 + rnd() * .3, .05], .02, .015, 5); });
  m.box('mortar', [4.4, .12, .46], [0, .06, 0]);
  for (let i = 0; i < 9; i++) m.box(i % 2 ? 'brick' : 'brick_b', [.2, .1, .1], [-1.9 + rnd() * 3.8, .05, .45 + rnd() * .6], [0, rnd() * 3, 0]);
  m.box('mortar', [1.0, .14, .8], [1.6, .2, .7], [.1, .5, .12]);
  for (let i = 0; i < 4; i++) rock(m, 'chunk', { radius: .2 + rnd() * .1, seed: i + 5, squash: [1.2, .7, 1], rough: .3, detail: 1, floor: -.6 }, [-1.2 + i * .9, .09, -.7 + rnd() * .3]);
  return m;
}

// ---------------------------------------------------------------- landmarks and towers

// A clock face on one side of the tower: a disc, a ring, two hands and four tick marks, turned by yaw (0 faces +Z).
function clockFace(m, yaw, y, offset) {
  const f = [Math.sin(yaw), Math.cos(yaw)], right = [Math.cos(yaw), -Math.sin(yaw)], p = (k, u = 0, v = 0) => [f[0] * (offset + k) + right[0] * u, y + v, f[1] * (offset + k) + right[1] * u];
  const disc = new THREE.CylinderGeometry(1.6, 1.6, .1, 28); disc.rotateX(Math.PI / 2);
  m.add('face', disc, p(.03), [0, yaw, 0]);
  m.torus('stone_dark', 1.62, .1, p(.05), [0, yaw, 0], Math.PI * 2, 6, 28);
  const hand = (len, angle, k, w) => m.box('hand', [w, len, .05], p(k, Math.sin(angle) * len / 2, Math.cos(angle) * len / 2), [0, yaw, -angle]);
  hand(1.2, .5, .1, .1); hand(.9, -1.2, .12, .08);
  for (const [u, v] of [[0, 1.3], [0, -1.3], [1.3, 0], [-1.3, 0]]) m.box('hand', [.12, .12, .05], p(.1, u, v), [0, yaw, 0]);
}

function clockTower() {
  const m = new Model('clock_tower', {
    brick: mat('#9a5a44', .92), stone: mat('#c9c2b3', .9), stone_dark: mat('#8f8a80', .92), face: mat('#f6f2e6', .6), hand: mat('#1c1c1c', .6), dark: mat('#262a2e', .8), roof: mat('#4f8f7d', .6, .3), gold: mat('#c9a24a', .5, .5),
  });
  m.box('stone_dark', [5.6, .5, 5.6], [0, .25, 0]); m.box('stone', [5.0, .5, 5.0], [0, .75, 0]);
  m.box('brick', [4.4, 10.5, 4.4], [0, 6.25, 0]);
  for (const y of [3.5, 7.0, 10.9]) m.box('stone', [4.6, .25, 4.6], [0, y, 0]);
  for (const [dx, dz, yaw] of [[0, 2.22, 0], [0, -2.22, Math.PI], [2.22, 0, Math.PI / 2], [-2.22, 0, -Math.PI / 2]]) for (const y of [4.8, 8.6]) { m.box('dark', [.5, 1.5, .1], [dx, y, dz], [0, yaw, 0]); m.box('stone', [.8, .12, .16], [dx, y + .8, dz], [0, yaw, 0]); }
  m.box('stone', [4.8, 4.4, 4.8], [0, 13.2, 0]);
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) clockFace(m, yaw, 13.2, 2.4);
  m.box('stone_dark', [5.0, .3, 5.0], [0, 15.5, 0]);
  m.box('stone', [3.8, 2.4, 3.8], [0, 16.85, 0]);
  for (const [dx, dz, yaw] of [[0, 1.92, 0], [0, -1.92, Math.PI], [1.92, 0, Math.PI / 2], [-1.92, 0, -Math.PI / 2]]) { m.box('dark', [1.2, 1.7, .1], [dx, 16.85, dz], [0, yaw, 0]); m.prism('dark', [[-.6, 0], [.6, 0], [0, .5]], .1, [dx, 17.7, dz], [0, yaw, 0]); }
  frustum(m, 'roof', [2.9, 2.9, .12, .12, 3.8], [0, 18.05, 0]);
  m.cyl('gold', .05, .05, 1.4, [0, 22.5, 0], 8); m.sphere('gold', .16, [0, 21.9, 0], [1, 1, 1], 8); m.box('gold', [.9, .08, .08], [0, 23.0, 0]);
  return m;
}

function woodenWatchtower() {
  const m = new Model('wooden_watchtower', { wood: mat('#7a5a38', .9), wood_dark: mat('#5a4129', .9), plank: mat('#9a7a52', .9), roof: mat('#5b3f2a', .85), rope: mat('#c9b68a', .9) });
  const corners = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]];
  const top = ([x, z]) => [x * .72, 6, z * .72];
  corners.forEach(c => limb(m, 'wood', [c[0], 0, c[1]], top(c), .15, .12, 8));
  for (const level of [1.8, 3.9]) {
    const k = 1 - level / 6 * .28;
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4];
      bar(m, 'wood_dark', [a[0] * k, level - .5, a[1] * k], [b[0] * k, level + .5, b[1] * k], .1); bar(m, 'wood_dark', [a[0] * k, level + .5, a[1] * k], [b[0] * k, level - .5, b[1] * k], .1);
    }
  }
  m.box('plank', [3.2, .18, 3.2], [0, 6.05, 0]);
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) limb(m, 'wood', [x, 6.1, z], [x, 8.3, z], .1, .09, 6);
  for (const s of [-1, 1]) { m.box('wood_dark', [2.3, .1, .08], [0, 6.8, s * 1.1]); m.box('wood_dark', [.08, .1, 2.3], [s * 1.1, 6.8, 0]); m.box('wood_dark', [2.3, .08, .08], [0, 7.5, s * 1.1]); m.box('wood_dark', [.08, .08, 2.3], [s * 1.1, 7.5, 0]); }
  frustum(m, 'roof', [2.0, 2.0, .15, .15, 1.6], [0, 8.3, 0]);
  limb(m, 'wood_dark', [0, 9.8, 0], [0, 10.6, 0], .04, .02, 5);
  // the ladder up the +Z side: two rails and rungs
  for (const s of [-1, 1]) bar(m, 'wood', [s * .38, 0, 2.1], [s * .38, 6.2, 1.2], .09);
  for (let i = 0; i < 15; i++) { const t = (i + .5) / 15; m.box('wood_dark', [.76, .06, .08], [0, t * 6.2, 2.1 - t * .9]); }
  m.box('plank', [1.0, .12, .7], [0, 6.2, 1.55]);
  return m;
}

function rivetedWaterTower() {
  const m = new Model('riveted_water_tower', { tank: mat('#7f9b8e', .6, .4), band: mat('#5f7a6d', .6, .4), steel: mat('#5a6168', .55, .6), roof: mat('#4a5a52', .6, .4), rail: mat('#c9ced2', .5, .5) });
  const legs = Array.from({ length: 6 }, (_, i) => i * Math.PI / 3), foot = a => [Math.cos(a) * 3.0, 0, Math.sin(a) * 3.0], head = a => [Math.cos(a) * 2.0, 9.4, Math.sin(a) * 2.0];
  legs.forEach(a => limb(m, 'steel', foot(a), head(a), .17, .14, 8));
  for (const y of [3.4, 6.4]) legs.forEach((a, i) => {
    const k = 1 - y / 9.4 * (1 / 3), b = legs[(i + 1) % 6];
    bar(m, 'steel', [Math.cos(a) * 3.0 * k, y, Math.sin(a) * 3.0 * k], [Math.cos(b) * 3.0 * k, y, Math.sin(b) * 3.0 * k], .1);
    const k2 = 1 - (y + 3) / 9.4 * (1 / 3);
    bar(m, 'steel', [Math.cos(a) * 3.0 * k, y, Math.sin(a) * 3.0 * k], [Math.cos(b) * 3.0 * k2, Math.min(y + 3, 9.4), Math.sin(b) * 3.0 * k2], .06);
  });
  m.cyl('steel', .22, .22, 9.4, [0, 4.7, 0], 10);
  m.cyl('band', .4, 2.2, .9, [0, 9.85, 0], 20);
  m.cyl('tank', 2.2, 2.2, 3.4, [0, 12.0, 0], 24);
  for (const y of [10.9, 12.0, 13.1]) m.cyl('band', 2.25, 2.25, .1, [0, y, 0], 24);
  m.cyl('roof', .12, 2.4, 1.3, [0, 14.35, 0], 24); m.cyl('steel', .06, .06, .8, [0, 15.4, 0], 6);
  m.torus('rail', 2.6, .05, [0, 10.6, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 5, 28); m.cyl('rail', 2.6, 2.6, .08, [0, 10.35, 0], 24);
  for (const [x, z] of [[2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]]) limb(m, 'rail', [x, 10.4, z], [x, 11.2, z], .035, .035, 5);
  // a ladder on the +Z side
  for (const s of [-1, 1]) bar(m, 'rail', [s * .3, .2, 3.3], [s * .3, 10.6, 2.45], .06);
  for (let i = 0; i < 20; i++) { const t = (i + .5) / 20; m.box('rail', [.6, .05, .05], [0, .2 + t * 10.4, 3.3 - t * .85]); }
  return m;
}

function memorialObelisk() {
  const m = new Model('memorial_obelisk', { granite: mat('#9c978d', .9), granite_b: mat('#857f75', .9), shaft: mat('#bdb8ae', .8), plaque: mat('#26292c', .5, .4), bronze: mat('#8a6a3a', .45, .6) });
  m.box('granite_b', [6.2, .3, 6.2], [0, .15, 0]); m.box('granite', [5.0, .3, 5.0], [0, .45, 0]); m.box('granite_b', [3.8, .35, 3.8], [0, .775, 0]);
  m.box('granite_b', [3.4, .2, 1.0], [0, .1, 3.5]); m.box('granite', [3.2, .2, .8], [0, .3, 3.1]);
  m.box('granite', [2.4, 1.4, 2.4], [0, 1.65, 0]);
  m.box('granite_b', [2.7, .2, 2.7], [0, 2.45, 0]);
  frustum(m, 'shaft', [1.0, 1.0, .6, .6, 5.6], [0, 2.55, 0]);
  frustum(m, 'shaft', [.6, .6, .04, .04, .95], [0, 8.15, 0]);
  m.box('plaque', [1.3, .9, .08], [0, 1.7, 1.24]); m.torus('bronze', .3, .04, [0, 2.2, 1.25], [0, 0, 0], Math.PI * 2, 6, 18);
  m.box('bronze', [1.4, .08, .1], [0, 1.15, 1.25]);
  return m;
}

function plazaFountainStatue() {
  const m = new Model('plaza_fountain_statue', { stone: mat('#b9b5aa', .9), stone_b: mat('#a29e93', .9), water: mat('#7fbfe0', .15, .1, { opacity: .75 }), bronze: mat('#6e8b6a', .55, .4) });
  m.cyl('stone_b', 3.3, 3.4, .8, [0, .4, 0], 28);
  m.torus('stone', 3.05, .22, [0, .85, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 32);
  m.cyl('water', 2.95, 2.95, .06, [0, .86, 0], 28);
  m.cyl('stone', 1.3, 1.4, .6, [0, 1.1, 0], 16); m.cyl('stone_b', .8, .9, 1.5, [0, 2.15, 0], 14); m.cyl('stone', 1.0, 1.0, .3, [0, 3.05, 0], 14);
  m.lathe('bronze', [[0, 0], [.5, 0], [.4, .8], [.3, 1.4], [.26, 1.75], [0, 1.8]], [0, 3.2, 0], 14);
  m.sphere('bronze', .2, [0, 5.1, 0], [1, 1.1, 1], 10);
  limb(m, 'bronze', [.18, 4.7, 0], [.55, 5.5, .15], .07, .05, 6); limb(m, 'bronze', [-.18, 4.7, 0], [-.45, 4.2, .2], .07, .05, 6);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; limb(m, 'water', [Math.cos(a) * .6, 2.4, Math.sin(a) * .6], [Math.cos(a) * 1.9, 1.5, Math.sin(a) * 1.9], .035, .025, 5); }
  return m;
}

function fiveStoryPagoda() {
  const m = new Model('five_story_pagoda', {
    base: mat('#8d8a82', .95), wall: mat('#efe5cf', .9), pillar: mat('#a83a2c', .8), roof: mat('#4a4f55', .6, .1), rafter: mat('#3a2a22', .85), gold: mat('#c9a24a', .45, .6), stair: mat('#9a968c', .95), door: mat('#5a3a26', .85),
  });
  m.box('base', [11, .8, 11], [0, .4, 0]); m.box('base', [8.4, .3, 8.4], [0, .95, 0]);
  for (let i = 0; i < 3; i++) m.box('stair', [3.0, .2, .7 + (2 - i) * .1], [0, .1 + i * .2, 5.9 - i * .1]);
  let y = 1.1;
  for (let i = 0; i < 5; i++) {
    const w = 3.0 - i * .38, wall = 2.3, roofHalf = w + 1.45;
    m.box('wall', [w * 2 - .3, wall, w * 2 - .3], [0, y + wall / 2, 0]);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.box('pillar', [.28, wall, .28], [sx * (w - .15), y + wall / 2, sz * (w - .15)]);
    for (const s of [-1, 1]) { m.box('pillar', [w * 2, .2, .3], [0, y + wall - .1, s * (w - .15)]); m.box('pillar', [.3, .2, w * 2], [s * (w - .15), y + wall - .1, 0]); }
    if (i === 0) { m.box('door', [1.2, 1.7, .1], [0, y + .85, w - .1]); }
    else for (const s of [-1, 1]) m.box('door', [.1, 1.0, 1.0], [s * (w - .13), y + 1.2, 0]);
    for (const k of [-1, 0, 1]) for (const s of [-1, 1]) { m.box('rafter', [.2, .2, .5], [k * w * .55, y + wall + .1, s * (w + .2)]); m.box('rafter', [.5, .2, .2], [s * (w + .2), y + wall + .1, k * w * .55]); }
    frustum(m, 'rafter', [roofHalf - .1, roofHalf - .1, w + .3, w + .3, .22], [0, y + wall, 0]);
    frustum(m, 'roof', [roofHalf, roofHalf, w * .45, w * .45, .95], [0, y + wall + .2, 0]);
    y += wall + 1.1;
  }
  m.cyl('gold', .13, .13, 3.2, [0, y + 1.2, 0], 10);
  for (let k = 0; k < 7; k++) m.cyl('gold', .42 - k * .035, .42 - k * .035, .08, [0, y + .5 + k * .35, 0], 12);
  m.sphere('gold', .2, [0, y + 2.95, 0], [1, 1.5, 1], 8);
  return m;
}

export const WORLD3_MODELS = [
  { build: boxTruck, role: 'vehicle', label: '箱型の中型トラック', description: '青い運転席と、白い箱形の荷台、後部のバンパー、六つの車輪を持つ中型の貨物トラック。運転・移動機能はない。前方は+Z。', aliases: ['トラック', '箱型トラック', '貨物トラック', '配送トラック', 'box truck', 'cargo truck'], family: 'truck', category: 'vehicle', tags: ['街', '道路', '物流', '工場', '港', '工事'] },
  { build: patrolCar, role: 'vehicle', label: '白黒のパトカー', description: '白い車体に黒いドアパネル、屋根に赤と青の警光灯を載せた四ドアの警察の巡回車。運転・移動機能はない。前方は+Z。', aliases: ['パトカー', '警察車両', '白黒パトカー', 'patrol car', 'police car'], family: 'patrol-car', category: 'vehicle', tags: ['街', '警察', '道路', '事件', '都市'] },
  { build: ambulanceVan, role: 'vehicle', label: '救急車', description: '白いバン型の車体に赤い帯と青い細帯、屋根の赤と白の警光灯、後部の観音開きの扉を持つ救急車。運転・移動機能はない。前方は+Z。', aliases: ['救急車', '救急搬送車', '救急バン', 'ambulance', 'ambulance van'], family: 'ambulance', category: 'vehicle', tags: ['街', '医療', '緊急', '道路', '病院'] },
  { build: streetMotorcycle, role: 'vehicle', label: '赤い燃料タンクのバイク', description: '赤い燃料タンクと黒いシート、銀色の前輪フォークとマフラー、丸い前照灯を持つ街乗りの二輪のオートバイ。運転・移動機能はない。前方は+Z。', aliases: ['バイク', 'オートバイ', '二輪車', 'モーターサイクル', 'motorcycle', 'motorbike'], family: 'motorcycle', category: 'vehicle', tags: ['街', '道路', '趣味', 'ツーリング', '都市'] },
  { build: commuterTrainCar, role: 'vehicle', label: '通勤電車の一両', description: '銀白色の車体に青い帯、側面の連続する窓と四か所の乗降扉、屋根のパンタグラフと空調機、運転台の斜めの前面窓を持つ一両の通勤電車。線路・走行機能はない。前方は+Z。', aliases: ['電車', '通勤電車', '電車の一両', '鉄道車両', 'commuter train', 'train car'], family: 'train', category: 'vehicle', tags: ['駅', '鉄道', '街', '通勤', '都市'] },
  { build: sailingShip, role: 'vehicle', label: '三本マストの帆船', description: '茶色の船体に三本のマストと白い四角い帆、船首の斜檣と三角帆、船尾の船室を持つ古い帆船。航行機能はない。前方は+Z（船首）。', aliases: ['帆船', '帆かけ船', '大航海時代の船', '海賊船', 'sailing ship', 'galleon'], family: 'sailing-ship', category: 'vehicle', tags: ['港', '海', '海賊', '冒険', 'ファンタジー', '歴史'] },
  { build: lightAircraft, role: 'vehicle', label: '高翼の小型プロペラ機', description: '白い胴体に赤い帯、上に張り出す高翼と尾翼、機首の二枚羽根のプロペラ、三つの車輪を持つ小型の単発機。飛行機能はない。前方は+Z（機首）。', aliases: ['小型飛行機', 'プロペラ機', '軽飛行機', '飛行機', 'light aircraft', 'propeller plane'], family: 'aircraft', category: 'vehicle', tags: ['空港', '飛行場', '空', '冒険', '戦前'] },
  { build: battleTank, role: 'vehicle', label: 'オリーブ色の戦車', description: 'オリーブ色の車体に左右の無限軌道と転輪、八角形の砲塔と長い砲身、側面の装甲板を持つ主力戦車。走行・射撃機能はない。砲身の向く前方は+Z。', aliases: ['戦車', '主力戦車', '装甲戦闘車', 'battle tank', 'tank'], family: 'tank', category: 'vehicle', tags: ['戦争', '戦場', '軍事', '荒野', '基地'] },
  { build: lowStoneWall, role: 'cover', label: '低い石垣', description: '大きさの違う灰色の石を三段に積み、上に平たい笠石を並べ、所々に苔が付いた腰の高さの石垣。', aliases: ['石垣', '低い石垣', '石積みの塀', '野面積みの塀', 'stone wall', 'dry stone wall'], family: 'stone-wall', category: 'cover', tags: ['田舎', '畑', '城', '庭', '自然', '境界'] },
  { build: woodenStakeFence, role: 'barrier', label: '木の杭柵', description: '先の尖った丸い杭を並べ、縄で二本の横木に縛った木製の柵。', aliases: ['杭柵', '木の杭の柵', '尖った柵', '丸太の柵', 'stake fence', 'palisade'], family: 'stake-fence', category: 'barrier', tags: ['砦', '村', '農村', '中世', '境界', '防御'] },
  { build: chainLinkFence, role: 'barrier', label: '金網の防護柵', description: '三本の金属の支柱と上下の横管に、斜めに交差する細い金網を張った高さ二メートルほどの金網の柵。', aliases: ['金網', '金網の柵', '防護フェンス', '網フェンス', 'chain link fence', 'wire fence'], family: 'chain-fence', category: 'barrier', tags: ['工場', '学校', '空き地', '基地', '現代', '境界'] },
  { build: constructionBarricade, role: 'barrier', label: '橙と白の工事用柵', description: '橙と白の斜め縞を塗った二段の横板を、折りたたみ脚で支え、上に黄色の点滅灯を載せた工事用の柵。', aliases: ['工事用柵', '工事用の柵', '工事現場の柵', '通行止めの柵', 'road barricade', 'construction barrier'], family: 'construction-barricade', category: 'barrier', tags: ['工事', '道路', '街', '通行止め', '現代'] },
  { build: checkpointGate, role: 'barrier', label: '遮断棒と詰所の検問ゲート', description: '赤と白の縞の遮断棒を支柱で支え、横に窓付きの小さな詰所を備えた検問ゲート。通り抜ける側の正面は+Z。', aliases: ['検問ゲート', '検問所', '遮断機', '遮断棒', 'checkpoint gate', 'boom barrier'], family: 'checkpoint-gate', category: 'barrier', tags: ['検問', '国境', '基地', '駐車場', '警備'] },
  { build: tireWall, role: 'cover', label: '積み重ねたタイヤの壁', description: '黒いタイヤを横に寝かせて三段に互い違いに積んだ低い壁。上面に白い目印の線がある。', aliases: ['タイヤの壁', 'タイヤ積み', 'タイヤバリア', '古タイヤの壁', 'tire wall', 'tire barrier'], family: 'tire-wall', category: 'cover', tags: ['サーキット', '荒野', '廃墟', '戦場', '遮蔽'] },
  { build: brokenBrickWall, role: 'cover', label: '折れた煉瓦壁の瓦礫', description: '高さがばらばらに折れた煉瓦の壁の列と、そこから突き出た鉄筋、足元に散らばった煉瓦と砕けた石片と倒れた漆喰の板。', aliases: ['瓦礫', '壊れた壁', '煉瓦の瓦礫', '崩れた壁', 'rubble wall', 'broken wall'], family: 'rubble-wall', category: 'cover', tags: ['廃墟', '戦場', '災害', '荒廃', '遮蔽'] },
  { build: clockTower, role: 'landmark', label: '四面時計の煉瓦の時計塔', description: '石の基壇に赤茶色の煉瓦の塔身が立ち、上部の石の階に四面の文字盤、その上の鐘楼と緑青色の四角錐の屋根、金色の風見を持つ時計塔。四方とも同じ作り。', aliases: ['時計塔', '煉瓦の時計塔', '市庁舎の塔', '駅前の時計塔', 'clock tower', 'bell tower'], family: 'clock-tower', category: 'landmark', tags: ['街', '広場', 'ヨーロッパ', '歴史', '駅前', '市庁舎'] },
  { build: woodenWatchtower, role: 'tower', label: '木造の見張り台', description: '四本の斜めの脚に筋交いを渡し、上に手すり付きの床と四本柱の屋根を載せ、正面にはしごを掛けた木造の見張り台。はしごのある正面は+Z。', aliases: ['見張り台', '物見やぐら', '木の櫓', '監視塔', 'watchtower', 'lookout tower'], family: 'watchtower', category: 'tower', tags: ['砦', '村', '国境', '山', '防御', '中世'] },
  { build: rivetedWaterTower, role: 'landmark', label: '鋲打ちの給水塔', description: '六本の鉄脚に筋交いを渡して丸い貯水槽を載せ、下すぼまりの底と円錐の屋根、足場の手すり、側面のはしごを持つ鋼板の給水塔。', aliases: ['給水塔', '貯水塔', '水塔', '高架水槽', 'water tower', 'elevated water tank'], family: 'water-tower', category: 'landmark', tags: ['街', '工業', '田舎', 'アメリカ', '給水', '遠景'] },
  { build: memorialObelisk, role: 'landmark', label: '三段の基壇の記念碑', description: '三段の花崗岩の基壇に台座が載り、細く立ち上がる四角い石の碑身の先が尖り、台座の正面に黒い銘板と青銅の円環を付けた記念碑。銘板のある正面は+Z。', aliases: ['記念碑', 'オベリスク', '慰霊碑', '顕彰碑', 'memorial', 'obelisk'], family: 'obelisk', category: 'landmark', tags: ['広場', '公園', '街', '歴史', '戦没者', '観光'] },
  { build: plazaFountainStatue, role: 'landmark', label: '噴水つきの広場像', description: '丸い石の水盤の縁の内側に水を張り、中央の石の台座の上に緑青色の人物像が立ち、台座から水が六方へ噴き出す広場の噴水像。四方とも同じ作り。', aliases: ['噴水つきの像', '広場の噴水像', '噴水の彫像', '噴水の像', 'fountain statue', 'plaza fountain'], family: 'fountain-statue', category: 'landmark', tags: ['広場', '公園', '街', 'ヨーロッパ', '観光', '水'] },
  { build: fiveStoryPagoda, role: 'landmark', label: '五重塔', description: '石の基壇に朱の柱と白壁の五つの層が積み重なり、上へ行くほど小さくなる反った屋根の下に斗拱が並び、頂に金色の相輪を戴く五重塔。内部は通行不可。階段のある正面は+Z。', aliases: ['五重塔', '仏塔', '塔の寺院', 'パゴダ', 'five-story pagoda', 'pagoda'], family: 'pagoda', category: 'landmark', tags: ['和風', '寺院', '仏閣', '京都', '歴史', '観光'] },
];
