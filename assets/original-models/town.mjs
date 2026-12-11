// Town, harbour, camp and interior pieces: vehicles, a pier and lighthouse, street furniture,
// camp gear, a fireplace, a piano and a bathtub. Own shapes from primitives; no external assets.
import { Model, mat } from './lib.mjs';

const glassMat = (tint = '#bcd7e2', opacity = .45) => mat(tint, .05, .1, { opacity, doubleSided: true });
const wheel = (m, x, y, z, r, w, tyre = 'tyre', hub = 'hub') => {
  m.cyl(tyre, r, r, w, [x, y, z], 20, [0, 0, Math.PI / 2]); m.cyl(hub, r * .55, r * .55, w + .02, [x, y, z], 14, [0, 0, Math.PI / 2]);
};

function sedan() {
  const m = new Model('town_sedan', { body: mat('#2f6fb5', .35, .5), glass: glassMat('#222c35', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8), lamp: mat('#ffe9a8', .3, 0, { emissive: '#ffd36b', emissiveIntensity: .8 }), tail: mat('#c0222b', .4, 0, { emissive: '#8f1118', emissiveIntensity: .5 }), trim: mat('#17191c', .6, .3) });
  m.prism('body', [[-2.2, .32], [2.2, .32], [2.2, .78], [1.75, .92], [.95, .98], [-1.0, .98], [-1.75, .92], [-2.2, .82]], 1.78, [0, 0, 0], [0, -Math.PI / 2, 0]);
  m.prism('glass', [[.62, .96], [.38, 1.42], [-.95, 1.42], [-1.3, .96]], 1.66, [0, 0, 0], [0, -Math.PI / 2, 0]);
  m.prism('body', [[.4, 1.42], [-.9, 1.42], [-.9, 1.47], [.4, 1.47]], 1.5, [0, 0, 0], [0, -Math.PI / 2, 0]);
  for (const z of [-1.0, .1]) for (const x of [-.86, .86]) m.box('body', [.03, .45, .05], [x, 1.2, z + .0]);
  for (const x of [-.7, .7]) { m.box('lamp', [.35, .12, .06], [x, .78, 2.2]); m.box('tail', [.4, .12, .06], [x, .8, -2.2]); }
  m.box('trim', [1.7, .16, .08], [0, .42, 2.2]); m.box('trim', [1.7, .16, .08], [0, .42, -2.2]);
  m.box('trim', [.5, .1, .05], [0, .62, 2.22]);
  for (const x of [-.82, .82]) for (const z of [-1.4, 1.4]) wheel(m, x, .33, z, .33, .24);
  return m;
}

function deliveryVan() {
  const m = new Model('town_delivery_van', { body: mat('#eee9dc', .5, .2), stripe: mat('#c8452d', .5), glass: glassMat('#222c35', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8), lamp: mat('#ffe9a8', .3, 0, { emissive: '#ffd36b', emissiveIntensity: .8 }), tail: mat('#c0222b', .4, 0, { emissive: '#8f1118', emissiveIntensity: .5 }), trim: mat('#17191c', .6, .3) });
  m.prism('body', [[-2.5, .4], [2.5, .4], [2.5, .85], [2.2, 1.0], [1.55, 1.15], [.9, 2.0], [-2.5, 2.0]], 1.9, [0, 0, 0], [0, -Math.PI / 2, 0]);
  m.prism('glass', [[1.5, 1.2], [.95, 1.9], [.5, 1.9], [.5, 1.2]], 1.94, [0, 0, 0], [0, -Math.PI / 2, 0]);
  m.box('stripe', [1.94, .16, 3.5], [0, .95, -.7]);
  for (const x of [-.7, .7]) { m.box('lamp', [.38, .14, .06], [x, .85, 2.5]); m.box('tail', [.14, .35, .06], [x, 1.0, -2.5]); }
  m.box('trim', [1.8, .18, .1], [0, .5, 2.5]); m.box('trim', [1.8, .18, .1], [0, .5, -2.5]);
  m.box('trim', [.04, 1.3, .03], [0, 1.3, -2.51]);
  for (const x of [-.86, .86]) for (const z of [-1.6, 1.55]) wheel(m, x, .38, z, .38, .26);
  return m;
}

function fishingBoat() {
  const m = new Model('fishing_boat', { hull: mat('#2c5d8f', .5), hull_top: mat('#f1ede1', .55), deck: mat('#a98557', .85), cabin: mat('#f4f1e8', .55), roof: mat('#c2402b', .55), glass: glassMat('#1f2a33', .8), rope: mat('#c9b27c', .95), iron: mat('#40454a', .5, .6), net: mat('#5b8a7a', .9), buoy: mat('#e2531e', .6) });
  const plan = (l, w, stern) => [[-w / 2 * stern, -l / 2], [w / 2 * stern, -l / 2], [w / 2, l * .12], [w * .2, l / 2 - .6], [0, l / 2], [-w * .2, l / 2 - .6], [-w / 2, l * .12]];
  m.prism('hull', plan(6, 2.2, .85), .5, [0, .25, 0], [Math.PI / 2, 0, 0]);
  m.prism('hull_top', plan(6, 2.4, .88), .35, [0, .675, 0], [Math.PI / 2, 0, 0]);
  m.prism('deck', plan(5.8, 2.1, .85), .06, [0, .87, 0], [Math.PI / 2, 0, 0]);
  m.box('cabin', [1.5, 1.2, 1.4], [0, 1.5, -1.3]); m.box('roof', [1.7, .08, 1.6], [0, 2.15, -1.3]);
  m.box('glass', [1.2, .5, .02], [0, 1.7, -.59]); for (const x of [-.76, .76]) m.box('glass', [.02, .5, .8], [x, 1.7, -1.3]);
  m.cyl('iron', .05, .06, 3.0, [0, 2.4, .6], 10); m.box('iron', [1.2, .05, .05], [0, 3.4, .6]); m.box('iron', [.04, .04, 1.5], [0, 3.1, -.1], [.45, 0, 0]);
  for (const x of [-.95, .95]) m.box('hull_top', [.05, .35, 3.6], [x, 1.1, .4]);
  for (let i = 0; i < 3; i++) m.sphere('buoy', .17, [.5 + i * .3, 1.12, 1.4], [1, 1, 1], 10);
  m.sphere('net', .5, [-.45, 1.1, 1.5], [1.2, .7, 1], 10); m.torus('rope', .22, .045, [.1, .93, -.2], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 16);
  return m;
}

function pierDock() {
  const m = new Model('wooden_pier', { plank: mat('#9a7a52', .9), plank2: mat('#836445', .9), post: mat('#55412e', .95), rope: mat('#c9b27c', .95), iron: mat('#35393d', .5, .6) });
  for (let i = 0; i < 30; i++) m.box(i % 2 ? 'plank' : 'plank2', [.18, .08, 2.4], [-2.9 + i * .2, 1.0, 0]);
  for (const z of [-1.1, 1.1]) m.box('post', [6.0, .14, .14], [0, .9, z]);
  for (let i = 0; i < 5; i++) for (const z of [-1.1, 1.1]) m.cyl('post', .1, .12, 1.7, [-2.6 + i * 1.3, .85, z], 10);
  for (const x of [-2.6, 2.6]) { m.cyl('iron', .1, .12, .35, [x, 1.22, 1.1], 10); m.sphere('iron', .12, [x, 1.43, 1.1], [1, .6, 1], 10); m.torus('rope', .12, .03, [x, 1.27, 1.1], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 14); }
  return m;
}

function lighthouse() {
  const m = new Model('harbor_lighthouse', { white: mat('#f1efe8', .6), red: mat('#c43a2e', .55), stone: mat('#8d8a84', .95), glass: glassMat('#d8f1f5', .35), lamp: mat('#fff0b8', .3, 0, { emissive: '#ffd966', emissiveIntensity: 1.6 }), iron: mat('#33383d', .5, .6), roof: mat('#7a2a22', .6), door: mat('#5b3b24', .8) });
  m.cyl('stone', 2.4, 2.6, .7, [0, .35, 0], 28);
  const bands = [[0, 'white'], [1, 'red'], [2, 'white'], [3, 'red'], [4, 'white']];
  for (const [i, c] of bands) { const r0 = 1.8 - i * .22, r1 = 1.8 - (i + 1) * .22; m.cyl(c, r1, r0, 1.8, [0, .7 + i * 1.8 + .9, 0], 28); }
  m.cyl('iron', 1.1, 1.0, .25, [0, 9.95, 0], 28); m.cyl('white', .75, .85, .2, [0, 10.2, 0], 28);
  m.cyl('glass', .65, .65, 1.1, [0, 10.9, 0], 20); m.cyl('lamp', .3, .3, .7, [0, 10.9, 0], 14);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; m.cyl('iron', .03, .03, 1.1, [Math.cos(a) * .66, 10.9, Math.sin(a) * .66], 6); }
  m.cyl('roof', .0, .8, .7, [0, 11.8, 0], 20); m.sphere('iron', .1, [0, 12.2, 0], [1, 1, 1], 8);
  m.cyl('iron', 1.12, 1.12, .05, [0, 10.1, 0], 28);
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; m.cyl('iron', .025, .025, .6, [Math.cos(a) * 1.1, 10.4, Math.sin(a) * 1.1], 5); }
  m.box('door', [.7, 1.3, .12], [0, 1.35, 1.9]);
  for (const y of [3.2, 5.4, 7.6]) m.box('glass', [.3, .55, .06], [0, y, 1.5 - (y - 3.2) * .05]);
  return m;
}

function bollard() {
  const m = new Model('mooring_bollard', { iron: mat('#2f3337', .55, .6), rope: mat('#c9b27c', .95), base: mat('#6a6a66', .9) });
  m.cyl('base', .3, .32, .08, [0, .04, 0], 16); m.cyl('iron', .14, .2, .48, [0, .32, 0], 16); m.sphere('iron', .17, [0, .6, 0], [1, .55, 1], 14);
  for (let i = 0; i < 4; i++) m.torus('rope', .19, .035, [0, .3 + i * .045, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 18);
  return m;
}

function fishCrates() {
  const m = new Model('fish_crates', { crate: mat('#c9a773', .9), crate_dark: mat('#8c6a41', .9), fish: mat('#b9c7cf', .35, .5), fish2: mat('#8fa3ad', .4, .4), ice: mat('#e8f4f8', .5, 0, { opacity: .85 }) });
  const crate = (x, y, z) => {
    m.box('crate_dark', [.7, .04, .5], [x, y + .02, z]);
    for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) { m.box('crate', [.7, .07, .02], [x, y + .1 + k * .09, z + s * .24]); m.box('crate', [.02, .07, .5], [x + s * .34, y + .1 + k * .09, z]); } }
    for (const [dx, dz] of [[-.33, -.23], [.33, -.23], [-.33, .23], [.33, .23]]) m.box('crate_dark', [.05, .3, .05], [x + dx, y + .16, z + dz]);
  };
  for (const [x, y, z] of [[-.4, 0, 0], [.4, 0, 0], [0, .31, 0]]) crate(x, y, z);
  m.box('ice', [.6, .06, .4], [0, .64, 0]); m.box('ice', [.6, .06, .4], [-.4, .33, 0]);
  for (let i = 0; i < 6; i++) m.sphere(i % 2 ? 'fish' : 'fish2', .09, [-.2 + i * .08, .7 + (i % 2) * .02, -.1 + (i % 3) * .08], [1.9, .6, .7], 8, [0, i * .4, 0]);
  for (let i = 0; i < 4; i++) m.sphere('fish', .08, [-.55 + i * .1, .4, -.1 + (i % 2) * .1], [1.9, .6, .7], 8, [0, i * .5, 0]);
  return m;
}

function vendingMachine() {
  const m = new Model('vending_machine', { body: mat('#c93a35', .45, .2), panel: mat('#f4f4ee', .5, 0, { emissive: '#f2f6ff', emissiveIntensity: .55 }), dark: mat('#1e2024', .6), can_blue: mat('#2e6fb5', .5), can_green: mat('#3f9a57', .5), can_orange: mat('#e58a2c', .5), can_white: mat('#f2f2f2', .5), metal: mat('#a8b0b6', .35, .8), button: mat('#f6e19a', .5, 0, { emissive: '#ffd24d', emissiveIntensity: .5 }) });
  m.box('body', [.9, 1.85, .78], [0, .93, 0]); m.box('dark', [.9, .08, .78], [0, .04, 0]);
  m.box('dark', [.76, 1.15, .02], [-.0, 1.18, .39]); m.box('panel', [.72, 1.1, .01], [0, 1.18, .402]);
  const colors = ['can_blue', 'can_green', 'can_orange', 'can_white'];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) m.cyl(colors[(r + c) % 4], .035, .035, .12, [-.3 + c * .12, 1.52 - r * .24, .395], 10);
  for (let c = 0; c < 6; c++) m.box('button', [.06, .035, .015], [-.3 + c * .12, 1.0 - 0, .405]);
  m.box('dark', [.5, .22, .03], [-.12, .35, .39]); m.box('dark', [.34, .06, .02], [.28, .55, .395]); m.box('metal', [.1, .22, .02], [.3, .85, .395]);
  m.box('dark', [.86, .06, .7], [0, 1.88, 0]);
  return m;
}

function postBox() {
  const m = new Model('post_box', { red: mat('#c9302c', .45, .2), dark: mat('#1d1f22', .6), gold: mat('#d4b04a', .35, .8) });
  m.cyl('red', .3, .3, 1.1, [0, .75, 0], 24); m.sphere('red', .3, [0, 1.3, 0], [1, .6, 1], 20);
  m.cyl('dark', .26, .3, .2, [0, .1, 0], 20);
  m.box('dark', [.3, .035, .04], [0, 1.0, .295]); m.box('dark', [.28, .04, .04], [0, .85, .298]);
  m.box('gold', [.18, .05, .01], [0, 1.15, .295]);
  m.box('red', [.1, .5, .02], [0, .55, .3]);
  return m;
}

function bicycle() {
  const m = new Model('city_bicycle', { frame: mat('#2a6f5c', .4, .5), tyre: mat('#18181a', .9), rim: mat('#c4cbd0', .3, .85), seat: mat('#2b2b2d', .7), metal: mat('#9aa3a9', .35, .8), basket: mat('#b8a47a', .9) });
  for (const z of [-.6, .6]) { m.torus('tyre', .34, .028, [0, .36, z], [0, Math.PI / 2, 0], Math.PI * 2, 8, 28); m.torus('rim', .3, .008, [0, .36, z], [0, Math.PI / 2, 0], Math.PI * 2, 5, 28); m.cyl('metal', .03, .03, .06, [0, .36, z], 8, [0, 0, Math.PI / 2]); }
  m.cyl('frame', .015, .015, 1.26, [0, .56, 0], 8, [Math.PI / 2, 0, 0]); m.cyl('frame', .015, .015, .66, [0, .5, -.28], 8, [.6, 0, 0]); m.cyl('frame', .015, .015, .6, [0, .6, .0], 8, [-.2, 0, 0]);
  m.cyl('frame', .015, .015, .5, [0, .6, .55], 8, [-.25, 0, 0]);
  m.cyl('frame', .014, .014, .5, [0, .85, .5], 8, [0, 0, Math.PI / 2]); m.box('seat', [.14, .04, .26], [0, .92, -.3]);
  m.cyl('metal', .014, .014, .3, [0, .75, -.3], 8);
  m.box('basket', [.34, .2, .26], [0, .9, .74]);
  m.cyl('metal', .02, .02, .06, [0, .22, 0], 8); m.box('frame', [.03, .01, .35], [0, .46, -.55]);
  return m;
}

function campChair() {
  const m = new Model('camp_chair', { canvas: mat('#3a5f46', .9), frame: mat('#3a3f44', .5, .7), cup: mat('#8f959a', .4, .8) });
  m.box('canvas', [.5, .03, .44], [0, .44, 0]); m.box('canvas', [.5, .45, .03], [0, .72, -.23], [-.12, 0, 0]);
  for (const x of [-.25, .25]) { m.cyl('frame', .012, .012, .66, [x, .22, .17], 8, [.0, 0, x > 0 ? .0 : 0]); m.cyl('frame', .012, .012, .66, [x, .22, -.17], 8); m.cyl('frame', .012, .012, .44, [x, .46, 0], 8, [Math.PI / 2, 0, 0]); m.cyl('frame', .012, .012, .56, [x, .74, -.24], 8, [-.12, 0, 0]); m.cyl('frame', .012, .012, .38, [x, .6, .1], 8, [Math.PI / 2, 0, 0]); }
  m.cyl('cup', .04, .03, .09, [.3, .62, .1], 12);
  return m;
}

function campLantern() {
  const m = new Model('camp_lantern', { metal: mat('#2e3237', .45, .7), glass: glassMat('#ffe6a6', .5), flame: mat('#ffd24d', .4, 0, { emissive: '#ffae2b', emissiveIntensity: 1.8 }) });
  m.cyl('metal', .11, .12, .05, [0, .025, 0], 14); m.cyl('glass', .09, .09, .2, [0, .15, 0], 14); m.cyl('flame', .045, .045, .12, [0, .12, 0], 10);
  m.cyl('metal', .1, .08, .03, [0, .265, 0], 14); m.cyl('metal', 0, .075, .06, [0, .31, 0], 14); m.torus('metal', .07, .008, [0, .36, 0], [0, 0, 0], Math.PI, 6, 14);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; m.cyl('metal', .005, .005, .2, [Math.cos(a) * .09, .15, Math.sin(a) * .09], 5); }
  return m;
}

function fireplace() {
  const m = new Model('stone_fireplace', { stone: mat('#8f8b84', .95), stone_dark: mat('#6c6963', .95), soot: mat('#171413', .95), wood: mat('#6c4a2d', .85), log: mat('#4d3320', .95), fire: mat('#ff9a2e', .4, 0, { emissive: '#ff7a1a', emissiveIntensity: 2 }), metal: mat('#2c2f33', .5, .6) });
  m.box('stone_dark', [1.9, .12, .75], [0, .06, 0.0]);
  m.box('stone', [1.7, 1.15, .6], [0, .69, -.05]); m.box('soot', [.9, .75, .1], [0, .6, .26]);
  m.box('stone', [.4, 1.15, .1], [-.65, .69, .29]); m.box('stone', [.4, 1.15, .1], [.65, .69, .29]); m.box('stone', [1.7, .3, .1], [0, 1.1, .29]);
  m.box('wood', [1.9, .1, .75], [0, 1.31, .0]);
  m.box('stone', [1.1, 1.0, .5], [0, 1.85, -.1]); m.box('stone', [.8, .9, .4], [0, 2.8, -.12]);
  for (let i = 0; i < 3; i++) m.cyl('log', .07, .07, .7, [-.2 + i * .2, .24 + (i % 2) * .08, .1], 10, [0, 0, Math.PI / 2 - (i - 1) * .1]);
  m.sphere('fire', .18, [0, .4, .1], [1.2, 1.4, .8], 10); m.sphere('fire', .1, [.22, .35, .08], [1, 1.5, .8], 8); m.sphere('fire', .1, [-.22, .35, .1], [1, 1.3, .8], 8);
  for (const x of [-.42, .42]) m.cyl('metal', .02, .02, .45, [x, .35, .32], 8);
  m.box('metal', [.9, .03, .03], [0, .56, .33]);
  return m;
}

function upright_piano() {
  const m = new Model('upright_piano', { lacquer: mat('#191a1d', .25, .3), key: mat('#f3f1ea', .35), black: mat('#101112', .4), brass: mat('#c9a227', .35, .8), felt: mat('#7a2b2b', .9) });
  m.box('lacquer', [1.55, 1.15, .62], [0, .83, 0]); m.box('lacquer', [1.6, .05, .66], [0, 1.43, 0]);
  m.box('lacquer', [1.5, .07, .3], [0, .72, .46]); m.box('lacquer', [.08, .25, .62], [-.78, .6, 0]);
  for (const x of [-.7, .7]) m.box('lacquer', [.1, .3, .55], [x, .27, 0]);
  m.box('lacquer', [1.5, .12, .55], [0, .15, 0]);
  for (let i = 0; i < 36; i++) m.box('key', [.036, .035, .26], [-.7 + i * .0405, .78, .47]);
  for (let i = 0; i < 36; i++) if ([1, 2, 4, 5, 6].includes(i % 7)) m.box('black', [.022, .035, .15], [-.7 + i * .0405 + .02, .81, .42]);
  m.box('lacquer', [1.2, .5, .02], [0, 1.15, .32]); m.box('brass', [.18, .02, .01], [0, 1.0, .33]);
  for (const x of [-.3, 0, .3]) m.box('brass', [.04, .12, .02], [x, .1, .33]);
  m.box('felt', [1.5, .05, .02], [0, .81, .33]);
  return m;
}

function bathtub() {
  const m = new Model('bathtub', { enamel: mat('#f5f4ef', .3), water: mat('#7fc6d9', .15, 0, { opacity: .75 }), metal: mat('#c6ccd0', .3, .85), foot: mat('#b0a37a', .4, .6) });
  m.box('enamel', [1.7, .52, .09], [0, .42, .35]); m.box('enamel', [1.7, .52, .09], [0, .42, -.35]);
  m.box('enamel', [.09, .52, .7], [-.8, .42, 0]); m.box('enamel', [.09, .52, .7], [.8, .42, 0]);
  m.box('enamel', [1.62, .1, .62], [0, .24, 0]);
  m.box('water', [1.55, .02, .6], [0, .5, 0]);
  for (const x of [-.7, .7]) for (const z of [-.28, .28]) m.cyl('foot', .05, .07, .15, [x, .075, z], 10);
  m.cyl('metal', .02, .02, .22, [-.55, .78, -.4], 8); m.cyl('metal', .02, .02, .14, [-.5, .85, -.34], 8, [Math.PI / 2, 0, 0]);
  m.cyl('metal', .03, .03, .04, [-.62, .7, -.4], 10, [Math.PI / 2, 0, 0]); m.cyl('metal', .03, .03, .04, [-.48, .7, -.4], 10, [Math.PI / 2, 0, 0]);
  return m;
}

export const TOWN_MODELS = [
  { build: sedan, role: 'vehicle', label: '乗用車', description: '青い車体に暗い窓、前後の灯火、4つの車輪を持つセダンの外観。運転・移動機能はない。前方は+Z。', aliases: ['乗用車', '自動車', 'セダン', 'sedan', '車（乗用車）'], family: 'car', category: 'vehicle', tags: ['街', '町', '市街', '道路', '駐車', '住宅街', '郊外'] },
  { build: deliveryVan, role: 'vehicle', label: '配達バン', description: '白い荷室と赤い帯、前部の運転席、前後の灯火を持つ配達用の小型バンの外観。運転・移動機能はない。前方は+Z。', aliases: ['配達バン', 'バン', 'delivery van', '配達車', 'ワゴン'], family: 'van', category: 'vehicle', tags: ['街', '町', '市場', '商店', '荷物', '道路', '港'] },
  { build: fishingBoat, role: 'vehicle', label: '漁船', description: '青い船体と白い舷、後部の操舵室、マスト、浮き球、網とロープを載せた小型の漁船。水上へ置く外観で、航行機能はない。前方は+Z。', aliases: ['漁船', '船', 'fishing boat', '小型船'], family: 'boat', category: 'vehicle', tags: ['港', '海辺', '漁港', '水辺', '湖畔', '桟橋'] },
  { build: pierDock, role: 'prop', label: '木の桟橋', description: '板張りの甲板を杭で持ち上げ、鉄のボラードと綱を備えた桟橋の1区画。水辺で船をつなぐ足場。', aliases: ['桟橋', '船着き場', 'pier', 'dock', '埠頭'], family: 'pier', category: 'outdoor', tags: ['港', '海辺', '漁港', '水辺', '湖畔'] },
  { build: lighthouse, role: 'prop', label: '灯台', description: '赤白の縞の塔、手すり付きの展望台、光る灯室とドーム屋根、石の基礎を持つ灯台。', aliases: ['灯台', 'lighthouse', '港の灯台'], family: 'lighthouse', category: 'architecture', tags: ['港', '海辺', '漁港', '岬', '夜', '景観'] },
  { build: bollard, role: 'prop', label: '係留ボラード', description: '鉄の柱と丸い頭に綱を巻いた岸壁の係留杭。', aliases: ['ボラード', '係留杭', 'bollard', '係留ボラード'], family: 'bollard', category: 'outdoor', tags: ['港', '海辺', '漁港', '岸壁'] },
  { build: fishCrates, role: 'prop', label: '魚の木箱', description: '氷と魚を入れた木箱を3つ積んだ漁港の荷。', aliases: ['魚箱', '魚の木箱', 'fish crates', '鮮魚の箱'], family: 'fishCrates', category: 'market', tags: ['港', '市場', '漁港', '海辺', '荷物'] },
  { build: vendingMachine, approach: true, role: 'prop', label: '自動販売機', description: '赤い本体に明るい見本窓、缶の列、ボタン、取出口を持つ飲料の自動販売機。正面は+Z。', aliases: ['自動販売機', '自販機', 'vending machine'], family: 'vendingMachine', category: 'appliance', tags: ['街', '町', '駅', '商店', '現代', '通り'] },
  { build: postBox, approach: true, role: 'prop', label: '郵便ポスト', description: '赤い円筒形の胴と丸い天面、投函口と取出口を持つ郵便ポスト。正面は+Z。', aliases: ['郵便ポスト', 'ポスト', 'post box', 'mailbox'], family: 'postBox', category: 'fixture', tags: ['街', '町', '村', '住宅街', '通り'] },
  { build: bicycle, role: 'prop', label: '自転車', description: '緑の車体に前かご、サドル、2つの車輪を持つ街乗りの自転車。長さ方向は+Z。', aliases: ['自転車', 'bicycle', 'bike', 'チャリ'], family: 'bicycle', category: 'outdoor', tags: ['街', '町', '駅', '住宅街', '公園', '通り'] },
  { build: campChair, role: 'prop', label: 'キャンプチェア', description: '緑の布張りの座面と背、金属脚、カップホルダーを持つ折りたたみ式の野営用椅子。座る向きは+Z。', aliases: ['キャンプチェア', '折りたたみ椅子', 'camp chair'], family: 'campChair', category: 'seat', tags: ['キャンプ', '野営', '屋外', '森', '湖畔'] },
  { build: campLantern, role: 'prop', label: 'キャンプランタン', description: '金属の枠と丸いガラス、中で光る炎、持ち手を持つ野営用のランタン。', aliases: ['キャンプランタン', 'ランタン', 'camp lantern', '野営灯'], family: 'campLantern', category: 'lighting', tags: ['キャンプ', '野営', '夜', '屋外', '森', '湖畔'] },
  { build: fireplace, role: 'prop', label: '石造りの暖炉', description: '石積みの炉床と開口、中の薪と炎、木のマントル棚、上に伸びる煙突の胸壁を持つ暖炉。正面は+Z。', aliases: ['暖炉', 'fireplace', '炉', '石の暖炉'], family: 'fireplace', category: 'fixture', tags: ['室内', '山小屋', '洋館', '居間', '冬', '夜'] },
  { build: upright_piano, role: 'prop', label: 'アップライトピアノ', description: '黒い漆塗りの筐体に白鍵と黒鍵、譜面台、ペダルを持つ縦型のピアノ。演奏用の椅子は別。鍵盤側は+Z。', aliases: ['ピアノ', 'アップライトピアノ', 'piano', '鍵盤楽器'], family: 'piano', category: 'fixture', tags: ['室内', '音楽', '居間', '学校', '洋館'] },
  { build: bathtub, role: 'prop', label: '浴槽', description: '白い琺瑯の縁と底、水面、猫脚、金属の蛇口を持つ置き型の浴槽。', aliases: ['浴槽', 'バスタブ', 'bathtub'], family: 'bathtub', category: 'fixture', tags: ['室内', '浴室', '住宅', '洋館'] },
];
