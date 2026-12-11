// World pack 9: twelve props that real generations lacked (a bicycle repair shop, a fish market and a bakery): a repair stand with a bicycle in it,
// a pegboard of hung tools, a parts-bin shelf, a floor pump, a tyre rack; an iced fish counter, a hanging scale, foam ice boxes, an auction block.
// Own shapes from primitives; no external assets. Front faces +Z (the side people work or buy from). A stall or shop piece is at most 5 m wide.
import { Model, mat } from './lib.mjs';
import { bar, limb, frustum } from './helpers.mjs';

const HALF = Math.PI / 2;
const wheel = (m, tyre, rim, [x, y, z], r) => {
  m.cyl(tyre, r, r, .05, [x, y, z], 20, [0, 0, HALF]); m.cyl(rim, r * .8, r * .8, .056, [x, y, z], 20, [0, 0, HALF]);
  m.cyl(tyre, r * .74, r * .74, .06, [x, y, z], 20, [0, 0, HALF]); m.cyl(rim, .035, .035, .09, [x, y, z], 8, [0, 0, HALF]);
  for (let k = 0; k < 6; k++) m.box(rim, [.012, r * 1.5, .012], [x, y, z], [0, 0, k * .52]);
};

function bikeRepairStand() {
  const m = new Model('bike_repair_stand', { steel: mat('#9aa3aa', .4, .7), dark: mat('#26282c', .6, .4), red: mat('#c0392b', .55, .3), frame: mat('#2f6fae', .45, .4), tyre: mat('#1b1c1f', .85), rim: mat('#c8ced3', .3, .8), grip: mat('#3a3d42', .8) });
  for (const k of [0, 1, 2]) { const a = k * 2.094 + .5; limb(m, 'dark', [0, .08, 0], [Math.sin(a) * .5, .02, Math.cos(a) * .5], .03, .022, 6); m.cyl('grip', .035, .035, .02, [Math.sin(a) * .5, .01, Math.cos(a) * .5], 8); }
  m.cyl('steel', .035, .035, .12, [0, .12, 0], 10); m.cyl('steel', .028, .028, 1.1, [0, .66, 0], 10); m.cyl('red', .04, .04, .1, [0, .55, 0], 10);
  bar(m, 'steel', [0, 1.18, 0], [0, 1.18, -.5], .04, .04); m.box('dark', [.1, .1, .14], [0, 1.2, .08]); m.box('red', [.04, .1, .1], [0, 1.26, .08]);
  wheel(m, 'tyre', 'rim', [0, .36, .66], .34); wheel(m, 'tyre', 'rim', [0, .36, -.66], .34);
  bar(m, 'frame', [0, .36, .66], [0, .86, .12], .035, .035); bar(m, 'frame', [0, .86, .12], [0, .84, -.34], .035, .035); bar(m, 'frame', [0, .36, -.66], [0, .84, -.34], .035, .035);
  bar(m, 'frame', [0, .36, -.66], [0, .86, .12], .03, .03); bar(m, 'frame', [0, .84, -.34], [0, .3, -.1], .03, .03);
  bar(m, 'dark', [0, .86, .12], [0, .96, .2], .03, .03); m.box('dark', [.5, .03, .03], [0, .98, .2]); m.box('grip', [.12, .05, .26], [0, .95, -.34]);
  m.box('dark', [.04, .26, .04], [0, 1.06, -.34]); m.box('grip', [.1, .035, .26], [0, 1.2, -.34]);
  return m;
}

function toolPegboard() {
  const m = new Model('tool_pegboard', { wood: mat('#b88c5a', .85), board: mat('#cdb892', .9), dark: mat('#3b2f26', .85), steel: mat('#9aa3aa', .35, .75), red: mat('#c0392b', .55), yellow: mat('#e0b02a', .55), blue: mat('#2f5fb5', .55), grip: mat('#26282c', .7) });
  m.box('board', [1.5, 1.15, .04], [0, 1.1, 0]); m.box('wood', [1.58, .05, .08], [0, 1.7, 0]); m.box('wood', [1.58, .05, .08], [0, .52, 0]);
  for (const s of [-1, 1]) { m.box('wood', [.05, 1.3, .06], [s * .78, 1.1, 0]); m.box('wood', [.07, .1, .5], [s * .78, .05, 0]); }
  m.box('wood', [1.44, .05, .22], [0, .4, .1]);
  for (const [x, c] of [[-.55, 'red'], [-.3, 'yellow'], [-.05, 'blue']]) { m.box('grip', [.035, .26, .03], [x, 1.5, .05]); m.box('steel', [.07, .12, .02], [x, 1.52, .05]); m.box(c, [.04, .1, .04], [x, 1.33, .05]); }
  for (let k = 0; k < 4; k++) { const x = .15 + k * .13; m.box('steel', [.018, .3, .012], [x, 1.5, .04]); m.box('grip', [.03, .1, .03], [x, 1.32, .045]); }
  for (let k = 0; k < 3; k++) { const x = -.6 + k * .18; m.cyl('steel', .06, .06, .02, [x, 1.1, .045], 14, [HALF, 0, 0]); m.cyl('steel', .035, .035, .025, [x, 1.1, .05], 10, [HALF, 0, 0]); }
  m.box('steel', [.4, .03, .015], [.35, .95, .04]); m.box('red', [.1, .06, .03], [.6, .95, .045]); m.box('yellow', [.2, .08, .03], [.2, .8, .045]); m.box('steel', [.06, .22, .015], [-.3, .85, .04]); m.box('blue', [.04, .12, .03], [-.3, .72, .045]);
  for (const [x, c] of [[-.45, 'red'], [-.1, 'yellow'], [.25, 'blue'], [.55, 'steel']]) m.box(c, [.16, .12, .12], [x, .475, .1]);
  return m;
}

function partsBinShelf() {
  const m = new Model('parts_bin_shelf', { wood: mat('#9a7448', .85), wood2: mat('#6f5233', .88), red: mat('#c0392b', .6), blue: mat('#2f5fb5', .6), yellow: mat('#e0b02a', .6), green: mat('#2f8f4a', .6), grey: mat('#8d949a', .5, .3), label: mat('#f1ede2', .9) });
  for (const s of [-1, 1]) m.box('wood2', [.05, 1.9, .42], [s * .58, .95, 0]);
  m.box('wood', [1.2, 1.8, .03], [0, .95, -.19]); m.box('wood2', [1.2, .05, .42], [0, 1.9, 0]);
  const colors = ['red', 'blue', 'yellow', 'green', 'grey'];
  for (let r = 0; r < 5; r++) {
    const y = .08 + r * .4; m.box('wood2', [1.2, .04, .4], [0, y, 0]);
    for (let c = 0; c < 5; c++) { const x = -.46 + c * .23, h = .2 + ((r + c) % 3) * .03; m.box(colors[(r + c * 2) % 5], [.2, h, .3], [x, y + .02 + h / 2, .04]); m.box('label', [.12, .05, .01], [x, y + .02 + h * .55, .195]); }
  }
  return m;
}

function floorPump() {
  const m = new Model('floor_pump', { red: mat('#c0392b', .5, .3), steel: mat('#b9c0c6', .35, .8), dark: mat('#1f2124', .6), grip: mat('#26282c', .8), dial: mat('#f4f4f1', .5) });
  m.box('dark', [.34, .04, .16], [0, .02, 0]); m.cyl('red', .035, .035, .62, [0, .35, 0], 12); m.cyl('steel', .012, .012, .38, [0, .86, 0], 8);
  m.box('grip', [.34, .045, .045], [0, 1.06, 0]); m.cyl('dark', .02, .02, .05, [-.17, 1.06, 0], 8, [0, 0, HALF]); m.cyl('dark', .02, .02, .05, [.17, 1.06, 0], 8, [0, 0, HALF]);
  m.cyl('dial', .05, .05, .02, [0, .72, .05], 14, [HALF, 0, 0]); m.cyl('steel', .055, .055, .015, [0, .72, .042], 14, [HALF, 0, 0]);
  bar(m, 'dark', [.03, .55, .03], [.2, .12, .22], .018, .018); m.box('steel', [.05, .05, .04], [.2, .1, .23]);
  m.box('dark', [.1, .035, .1], [-.1, .06, .05]); m.box('dark', [.1, .035, .1], [.1, .06, .05]);
  return m;
}

function tireRack() {
  const m = new Model('tire_rack', { wood: mat('#8a5a30', .85), wood2: mat('#5a3d24', .88), tyre: mat('#1b1c1f', .85), rim: mat('#c8ced3', .3, .8), steel: mat('#9aa3aa', .4, .7), tube: mat('#d9d4c8', .8) });
  for (const s of [-1, 1]) { m.box('wood2', [.07, 1.8, .07], [s * 1.0, .9, -.15]); m.box('wood2', [.07, .07, .6], [s * 1.0, .035, 0]); m.box('wood2', [.06, .07, .62], [s * 1.0, 1.0, .06]); }
  m.box('wood', [2.1, .07, .5], [0, .35, 0]); m.box('wood', [2.1, .08, .06], [0, 1.78, -.15]); m.box('wood', [2.1, .06, .06], [0, 1.0, -.15]);
  for (let k = 0; k < 4; k++) { const x = -.75 + k * .5; m.torus('tyre', .3, .045, [x, .75, .08], [0, 0, 0], Math.PI * 2, 8, 24); m.torus('tyre', .3, .045, [x, 1.3, .06], [0, 0, 0], Math.PI * 2, 8, 24); m.cyl('steel', .012, .012, .12, [x, 1.0, .06], 6, [HALF, 0, 0]); }
  for (let k = 0; k < 5; k++) m.torus('tube', .12, .025, [-.9 + k * .45, .43, .1], [HALF, 0, 0], Math.PI * 2, 6, 14);
  m.cyl('tyre', .26, .26, .09, [.5, .445, .08], 20, [HALF, 0, 0]); m.cyl('rim', .2, .2, .095, [.5, .445, .08], 14, [HALF, 0, 0]);
  return m;
}

function icedFishCounter() {
  const m = new Model('iced_fish_counter', { wood: mat('#9a7448', .85), wood2: mat('#6f5233', .88), tray: mat('#cfd6da', .45, .5), ice: mat('#dff1f7', .25, .1, { opacity: .85 }), fish: mat('#8fa6b4', .35, .3), fish2: mat('#d98a6a', .5), fish3: mat('#3f5a70', .4, .2), dark: mat('#1f2124', .6), cloth: mat('#f4efe3', .85), sign: mat('#e8dcc0', .85), red: mat('#c0392b', .6) });
  m.box('wood2', [2.4, .78, .8], [0, .39, 0]); m.box('wood', [2.5, .05, .9], [0, .805, .02]); m.box('tray', [2.2, .08, .65], [0, .87, 0]);
  for (const s of [-1, 1]) m.box('tray', [.04, .1, .65], [s * 1.08, .9, 0]);
  m.box('tray', [2.2, .1, .04], [0, .91, .31]); m.box('tray', [2.2, .1, .04], [0, .91, -.31]); m.box('ice', [2.12, .1, .58], [0, .93, 0]);
  const fishes = ['fish', 'fish2', 'fish3'];
  for (let k = 0; k < 9; k++) { const x = -.92 + k * .23, z = ((k % 3) - 1) * .16, c = fishes[k % 3]; m.sphere(c, .1, [x, 1.0, z], [1.7, .6, .6], 10, [0, k % 2 ? .3 : -.3, 0]); m.box(c, [.06, .09, .015], [x - .17, 1.0, z]); m.sphere('dark', .012, [x + .12, 1.02, z + .05], [1, 1, 1], 5); }
  for (const s of [-1, 1]) m.box('wood', [.07, 1.5, .07], [s * 1.18, 1.5, -.3]);
  m.box('wood', [2.5, .05, .8], [0, 2.28, -.15]); m.box('cloth', [2.5, .02, .9], [0, 2.32, -.12], [-.12, 0, 0]);
  m.box('sign', [.6, .26, .03], [0, 1.95, .38]); m.box('red', [.5, .05, .035], [0, 2.0, .385]); m.box('dark', [.4, .03, .035], [0, 1.9, .385]);
  for (const s of [-1, 1]) m.box('tray', [.5, .16, .36], [s * .75, .08, .6]);
  return m;
}

function hangingScale() {
  const m = new Model('hanging_scale', { wood: mat('#8a5a30', .85), steel: mat('#b9c0c6', .35, .8), dark: mat('#26282c', .6, .4), brass: mat('#c9a13b', .35, .8), dial: mat('#f4f4f1', .5), red: mat('#c0392b', .55), tray: mat('#cfd6da', .45, .5) });
  m.box('wood', [.7, .06, .5], [0, .03, 0]); m.cyl('dark', .05, .06, 1.0, [0, .55, 0], 12); m.box('wood', [.5, .1, .4], [0, .11, 0]);
  bar(m, 'dark', [0, 1.05, 0], [0, 1.05, .45], .05, .05); m.cyl('brass', .16, .16, .05, [0, 1.25, 0], 20, [HALF, 0, 0]); m.cyl('dial', .14, .14, .02, [0, 1.25, .03], 20, [HALF, 0, 0]); m.box('red', [.01, .12, .008], [.02, 1.26, .045], [0, 0, -.4]);
  for (let k = 0; k < 12; k++) m.box('dark', [.008, .025, .008], [Math.sin(k * .52) * .12, 1.25 + Math.cos(k * .52) * .12, .045], [0, 0, -k * .52]);
  for (const s of [-1, 1]) bar(m, 'steel', [0, 1.05, .45], [s * .18, .72, .45], .012, .012);
  m.cyl('tray', .24, .2, .06, [0, .66, .45], 20); m.sphere('dark', .04, [0, .9, .45], [1, 1, 1], 8);
  m.box('wood', [.18, .1, .12], [.34, .11, .2]); m.box('dark', [.16, .02, .1], [.34, .17, .2]);
  return m;
}

function foamIceBoxes() {
  const m = new Model('foam_ice_boxes', { foam: mat('#f2f1ec', .9), ice: mat('#dff1f7', .25, .1, { opacity: .88 }), fish: mat('#8fa6b4', .35, .3), fish2: mat('#d98a6a', .5), strap: mat('#2f5fb5', .7), label: mat('#e8dcc0', .85) });
  const box = (x, y, z, open, yaw) => {
    m.box('foam', [.8, .35, .5], [x, y + .175, z], [0, yaw, 0]);
    if (open) { m.box('ice', [.7, .06, .4], [x, y + .36, z], [0, yaw, 0]); m.sphere('fish', .08, [x - .1, y + .42, z], [1.7, .55, .6], 8); m.sphere('fish2', .08, [x + .14, y + .42, z + .05], [1.7, .55, .6], 8); }
    else { m.box('foam', [.84, .05, .54], [x, y + .375, z], [0, yaw, 0]); m.box('strap', [.04, .42, .56], [x - .15, y + .2, z], [0, yaw, 0]); m.box('label', [.2, .1, .01], [x + .15, y + .22, z + .26], [0, yaw, 0]); }
  };
  box(-.45, 0, 0, false, 0); box(.45, 0, 0, false, 0); box(0, .4, 0, false, .08); box(-.45, .8, 0, false, -.05); box(.45, .8, 0, true, 0);
  box(1.35, 0, .1, true, 0); box(1.35, .4, .1, false, .05);
  return m;
}

function auctionBlock() {
  const m = new Model('auction_block', { wood: mat('#9a7448', .85), wood2: mat('#6f5233', .88), brass: mat('#c9a13b', .35, .8), dark: mat('#26282c', .6), cloth: mat('#c0392b', .8), cream: mat('#f4efe3', .85) });
  m.box('wood2', [1.5, .3, 1.2], [0, .15, 0]); m.box('wood', [1.3, .3, 1.0], [0, .45, -.05]); m.box('wood', [1.1, .3, .8], [0, .75, -.1]);
  m.box('wood2', [.8, .9, .06], [0, 1.2, -.42]); m.box('wood2', [.8, .05, .08], [0, 1.68, -.42]);
  m.cyl('brass', .05, .08, .1, [.3, 1.0, .05], 12); m.sphere('brass', .015, [.3, 1.07, .05], [1, 1, 1], 6);
  m.box('cloth', [.5, .02, .3], [-.2, .91, 0]); m.box('cream', [.4, .01, .24], [-.2, .925, 0]);
  m.cyl('wood2', .035, .035, .3, [-.4, 1.06, .1], 8, [0, 0, HALF]);
  return m;
}

function breadDisplayShelf() {
  const m = new Model('bread_display_shelf', { wood: mat('#a87a48', .85), wood2: mat('#6f5233', .88), crust: mat('#c98a3a', .8), crust2: mat('#a8672a', .8), cream: mat('#f0d9a8', .85), cloth: mat('#f4efe3', .9), board: mat('#d8c39a', .85), label: mat('#f1ede2', .9) });
  for (const s of [-1, 1]) m.box('wood2', [.06, 1.7, .5], [s * .72, .85, 0]);
  m.box('wood', [1.5, 1.6, .03], [0, .85, -.23]); m.box('wood2', [1.5, .06, .5], [0, 1.72, 0]);
  for (let r = 0; r < 4; r++) {
    const y = .1 + r * .4; m.box('wood2', [1.5, .05, .5], [0, y, 0]); m.box('cloth', [1.4, .01, .4], [0, y + .03, .02]); m.box('wood2', [1.46, .08, .03], [0, y + .06, .22]);
    for (let c = 0; c < 4; c++) { const x = -.55 + c * .37, kind = (r + c) % 3; if (kind === 0) { m.sphere('crust', .12, [x, y + .12, 0], [1.5, .7, .8], 10); m.sphere('crust2', .1, [x + .02, y + .13, .12], [1.4, .6, .7], 8); } else if (kind === 1) { for (let k = 0; k < 3; k++) m.cyl('crust', .045, .045, .32, [x - .1 + k * .1, y + .09, 0], 8, [0, 0, Math.PI / 2 + .1]); } else { m.sphere('cream', .11, [x, y + .11, 0], [1.2, .75, 1.2], 10); m.sphere('crust', .06, [x, y + .17, 0], [1, .5, 1], 8); } }
    m.box('label', [.3, .07, .01], [0, y + .08, .245]);
  }
  return m;
}

function breadBasketTable() {
  const m = new Model('bread_basket_table', { wood: mat('#a87a48', .85), wood2: mat('#6f5233', .88), wicker: mat('#b98a4e', .9), crust: mat('#c98a3a', .8), crust2: mat('#a8672a', .8), cloth: mat('#c0392b', .8), cream: mat('#f0d9a8', .85), label: mat('#f1ede2', .9) });
  m.box('wood', [1.6, .06, .9], [0, .8, 0]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood2', [.07, .78, .07], [sx * .72, .39, sz * .38]);
  m.box('wood2', [1.5, .05, .8], [0, .3, 0]); m.box('cloth', [1.5, .015, .8], [0, .84, 0]);
  for (const [x, z] of [[-.45, -.15], [.1, -.2], [.5, .1], [-.3, .22]]) { m.cyl('wicker', .2, .16, .13, [x, .92, z], 14); m.sphere('crust', .1, [x - .04, 1.0, z], [1.4, .7, .9], 8); m.sphere('crust2', .09, [x + .06, 1.0, z + .03], [1.3, .7, .9], 8); m.sphere('cream', .07, [x, 1.03, z - .05], [1, .6, 1], 8); }
  m.box('label', [.3, .12, .015], [.55, .9, .38]); m.box('crust', [.5, .05, .12], [-.65, .86, .32]);
  return m;
}

function glassBreadCase() {
  const m = new Model('glass_bread_case', { wood: mat('#8a5a30', .85), wood2: mat('#5a3d24', .88), glass: mat('#cfe3ea', .1, .1, { opacity: .35, doubleSided: true }), crust: mat('#c98a3a', .8), crust2: mat('#a8672a', .8), cream: mat('#f0d9a8', .85), steel: mat('#b9c0c6', .35, .8), board: mat('#d8c39a', .85), label: mat('#f1ede2', .9), cake: mat('#e8b6c0', .6) });
  m.box('wood2', [2.0, .8, .7], [0, .4, 0]); m.box('wood', [2.1, .05, .78], [0, .825, 0]);
  for (const sx of [-1, 1]) m.box('steel', [.03, .7, .03], [sx * .98, 1.2, .3]); for (const sx of [-1, 1]) m.box('steel', [.03, .7, .03], [sx * .98, 1.2, -.3]);
  m.box('glass', [1.96, .7, .02], [0, 1.2, .32]); m.box('glass', [1.96, .02, .66], [0, 1.56, 0]); m.box('glass', [.02, .7, .64], [-.98, 1.2, 0]); m.box('glass', [.02, .7, .64], [.98, 1.2, 0]);
  m.box('board', [1.9, .03, .6], [0, .87, 0]); m.box('steel', [1.9, .02, .5], [0, 1.2, -.05]);
  for (let c = 0; c < 6; c++) { const x = -.8 + c * .32; m.sphere(c % 2 ? 'crust2' : 'crust', .1, [x, .97, .05], [1.5, .75, .9], 10); m.sphere('cream', .08, [x, 1.3, -.05], [1.3, .75, 1], 8); if (c % 3 === 0) m.cyl('cake', .1, .11, .1, [x, 1.35, .15], 12); }
  m.box('label', [.3, .08, .01], [-.5, .93, .34]); m.box('label', [.3, .08, .01], [.4, .93, .34]);
  return m;
}

function gazebo() {
  const m = new Model('garden_gazebo', { wood: mat('#9a7448', .85), wood2: mat('#6f5233', .88), stone: mat('#b8b4a8', .9), roof: mat('#5f6f78', .8), roof2: mat('#4a5860', .8), white: mat('#ece7dc', .85) });
  m.box('stone', [4.2, .25, 4.2], [0, .125, 0]); m.box('stone', [3.8, .08, 3.8], [0, .29, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.box('wood2', [.2, 2.4, .2], [sx * 1.8, 1.5, sz * 1.8]); m.box('white', [.3, .12, .3], [sx * 1.8, .35, sz * 1.8]); }
  for (const s of [-1, 1]) { m.box('wood2', [3.9, .16, .16], [0, 2.62, s * 1.8]); m.box('wood2', [.16, .16, 3.9], [s * 1.8, 2.62, 0]); }
  for (const s of [-1, 1]) { m.box('wood', [3.4, .06, .06], [0, 1.0, s * 1.8]); m.box('wood', [.06, .06, 1.2], [s * 1.8, 1.0, -.6]); for (let k = 0; k < 6; k++) m.box('wood', [.05, .6, .05], [-1.4 + k * .56, .68, s * 1.8]); }
  m.box('wood', [3.2, .1, .5], [0, .5, -1.5]); m.box('wood', [.5, .1, 2.4], [-1.5, .5, 0]); m.box('wood', [.5, .1, 2.4], [1.5, .5, 0]);
  frustum(m, 'roof', [2.5, 2.5, .2, .2, 1.1], [0, 2.7, 0]); m.box('roof2', [.5, .25, .5], [0, 3.95, 0]); m.cyl('wood2', .04, .04, .4, [0, 4.2, 0], 8);
  return m;
}

function potteryKiln() {
  const m = new Model('pottery_kiln', { brick: mat('#b9674a', .85), brick2: mat('#9a5239', .88), steel: mat('#9aa3aa', .4, .7), dark: mat('#26282c', .6), ash: mat('#d8d2c4', .9), fire: mat('#e8742a', .5, 0, { emissive: '#9a3a10' }), stone: mat('#b8b4a8', .9) });
  m.box('stone', [1.7, .12, 1.4], [0, .06, 0]); m.box('brick', [1.5, 1.3, 1.2], [0, .77, 0]);
  for (let r = 0; r < 6; r++) m.box('brick2', [1.52, .03, 1.22], [0, .3 + r * .2, 0]);
  m.box('dark', [.9, .85, .06], [0, .72, .62]); m.box('steel', [.96, .05, .08], [0, 1.17, .63]); m.box('steel', [.96, .05, .08], [0, .27, .63]);
  m.cyl('steel', .035, .035, .3, [.35, .72, .68], 8, [Math.PI / 2, 0, 0]); m.sphere('dark', .05, [.35, .72, .84], [1, 1, 1], 8);
  m.box('fire', [.12, .12, .02], [-.25, .9, .66]);
  m.box('brick', [1.54, .08, 1.24], [0, 1.45, 0]); m.cyl('steel', .09, .09, .6, [-.45, 1.85, -.3], 12); m.cyl('dark', .12, .12, .05, [-.45, 2.17, -.3], 12);
  m.box('dark', [.3, .22, .05], [.45, 1.1, .62]); m.box('ash', [.22, .14, .02], [.45, 1.1, .655]);
  return m;
}

function greenwareShelf() {
  const m = new Model('greenware_shelf', { wood: mat('#a87a48', .85), wood2: mat('#6f5233', .88), clay: mat('#d9b48a', .9), clay2: mat('#c98f62', .9), glaze: mat('#4f7a8a', .5), white: mat('#efe9dc', .8) });
  for (const s of [-1, 1]) m.box('wood2', [.06, 1.8, .5], [s * .88, .9, 0]);
  m.box('wood', [1.8, 1.7, .03], [0, .9, -.23]); m.box('wood2', [1.8, .06, .5], [0, 1.83, 0]);
  for (let r = 0; r < 4; r++) {
    const y = .1 + r * .45; m.box('wood2', [1.8, .05, .5], [0, y, 0]);
    for (let c = 0; c < 5; c++) {
      const x = -.7 + c * .35, kind = (r + c) % 3, mat1 = r < 2 ? 'clay' : (c % 2 ? 'glaze' : 'white');
      if (kind === 0) { m.lathe(mat1, [[0, 0], [.1, 0], [.14, .1], [.11, .22], [.06, .3], [.07, .34], [0, .34]], [x, y + .03, 0], 12); }
      else if (kind === 1) { m.cyl(mat1, .13, .08, .13, [x, y + .095, 0], 12); }
      else { m.cyl(mat1, .07, .09, .24, [x, y + .15, 0], 12); m.sphere('clay2', .05, [x, y + .29, 0], [1, .6, 1], 8); }
    }
  }
  return m;
}

function parkingBays() {
  const m = new Model('parking_bays', { asphalt: mat('#4a4d52', .95), line: mat('#f1efe8', .8), kerb: mat('#b8b4a8', .9), post: mat('#c0392b', .6) });
  m.box('asphalt', [4.9, .05, 5.2], [0, .025, 0]);
  for (const x of [-2.45, 0, 2.45]) m.box('line', [.1, .055, 4.6], [x, .028, 0]);
  m.box('line', [4.9, .055, .1], [0, .028, -2.3]);
  for (const x of [-1.2, 1.2]) { m.box('kerb', [1.1, .12, .2], [x, .08, -2.2]); }
  for (let k = 0; k < 10; k++) m.box('kerb', [.4, .08, .14], [-2.2 + k * .49, .09, 2.5]);
  for (const x of [-1.2, 1.2]) for (let k = 0; k < 4; k++) m.box('line', [.5, .056, .06], [x, .03, -1.6 + k * .35], [0, k % 2 ? .6 : -.6, 0]);
  m.box('post', [.08, .9, .08], [-2.4, .45, 2.5]); m.box('line', [.3, .3, .03], [-2.3, 1.05, 2.5]);
  return m;
}

function gatePost() {
  const m = new Model('gate_post', { wood: mat('#8a5a30', .85), wood2: mat('#5a3d24', .88), stone: mat('#b8b4a8', .9), iron: mat('#2a2b2e', .5, .6), lamp: mat('#e8c46a', .5, 0, { emissive: '#a07a20' }) });
  m.box('stone', [.7, .3, .7], [0, .15, 0]); m.box('wood', [.45, 2.1, .45], [0, 1.35, 0]);
  for (let k = 0; k < 3; k++) m.box('wood2', [.5, .06, .5], [0, .75 + k * .6, 0]);
  m.box('wood2', [.62, .1, .62], [0, 2.45, 0]); m.box('wood', [.4, .12, .4], [0, 2.56, 0]);
  m.box('iron', [.04, .3, .04], [.26, 1.5, 0]); m.box('lamp', [.16, .2, .16], [.34, 1.3, 0]); m.box('iron', [.2, .04, .2], [.34, 1.43, 0]);
  for (let k = 0; k < 3; k++) for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) m.box('iron', [.07, .07, .07], [sx * .2, .75 + k * .6, sz * .27]);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) m.box('stone', [.2, .1, .2], [sx * .3, .35, sz * .3]);
  return m;
}

function busStopSign() {
  const m = new Model('bus_stop_sign', { pole: mat('#9aa3aa', .4, .7), red: mat('#c0392b', .55), white: mat('#f4f4f1', .6), blue: mat('#2f5fb5', .55), dark: mat('#26282c', .6), base: mat('#b8b4a8', .9) });
  m.cyl('base', .22, .26, .12, [0, .06, 0], 14); m.cyl('pole', .035, .035, 2.9, [0, 1.55, 0], 10);
  m.cyl('red', .3, .3, .06, [0, 3.0, 0], 20, [Math.PI / 2, 0, 0]); m.cyl('white', .22, .22, .066, [0, 3.0, 0], 20, [Math.PI / 2, 0, 0]);
  m.box('red', [.34, .1, .07], [0, 3.0, 0]); m.box('blue', [.5, .3, .04], [0, 2.5, .03]); m.box('white', [.36, .06, .045], [0, 2.55, .04]); m.box('white', [.36, .06, .045], [0, 2.45, .04]);
  m.box('dark', [.5, .05, .05], [0, 2.34, .03]);
  return m;
}

function directionSign() {
  const m = new Model('direction_sign', { wood: mat('#8a5a30', .85), wood2: mat('#5a3d24', .88), green: mat('#2f7a4f', .6), white: mat('#f4f4f1', .6), blue: mat('#2f5fb5', .55), yellow: mat('#e0b02a', .55) });
  m.box('wood2', [.14, 2.6, .14], [0, 1.3, 0]); m.box('wood', [.5, .1, .5], [0, .05, 0]);
  const board = (y, c, dir) => { m.box(c, [1.25, .42, .06], [dir * .5, y, .08]); m.box('white', [1.05, .05, .07], [dir * .5, y + .1, .09]); m.box('white', [.7, .05, .07], [dir * .5 - dir * .15, y - .08, .09]); const tip = [[0, .21], [dir * .3, 0], [0, -.21]]; m.prism(c, tip, .06, [dir * 1.12, y, .08]); };
  board(2.2, 'green', 1); board(1.65, 'blue', -1); board(1.1, 'yellow', 1);
  for (const [y, dir] of [[2.2, 1], [1.65, -1], [1.1, 1]]) for (const k of [-1, 1]) m.box('wood2', [.07, .07, .07], [dir * .5 + k * .5, y, .12]);
  for (let k = 0; k < 4; k++) m.box('wood', [.2, .05, .4], [0, .2 + k * .0, 0], [0, k * .4, 0]);
  return m;
}

export const WORLD9_MODELS = [
  { build: bikeRepairStand, role: 'prop', label: '自転車を載せた修理スタンド', description: '三本脚の黒い台に縦の支柱とクランプ付きの腕を付け、青い自転車を吊り上げて車輪を宙に浮かせた、自転車の整備の台。作業する側の正面は+Z。', aliases: ['自転車修理スタンド', '修理スタンド', '自転車の整備台', '自転車のメンテナンススタンド', 'ワークスタンド', 'bike repair stand', 'bicycle repair stand'], family: 'bike-repair-stand', category: 'furniture', tags: ['自転車', '修理', '整備', '工房', '店', '作業'], sampleRequests: ['自転車修理店の作業スペースに修理スタンドを置く', '奥の整備台で自転車を直す小さな店'] },
  { build: toolPegboard, role: 'prop', label: '工具を掛けたペグボード', description: '木枠の穴あき板に、ハンマー・レンチ・ドライバー・プライヤーを掛け、下の棚に缶と箱を並べた、工具を壁のように立てて見せる板。見える正面は+Z。', aliases: ['ペグボード', '工具掛けの板', '工具の壁パネル', '工具パネル', '道具掛け', 'pegboard', 'tool wall'], family: 'tool-pegboard', category: 'furniture', tags: ['工具', '修理', '工房', '作業場', '店', '整備'], sampleRequests: ['作業台の横に工具を掛けた板がある修理店', '工房の壁に道具が並ぶ'] },
  { build: partsBinShelf, role: 'prop', label: '部品ビンの棚', description: '木の棚の五段に、赤・青・黄・緑・灰色の小さな部品ケースを並べ、ラベルを付けた、ねじや小さな部品の整理棚。取り出す側の正面は+Z。', aliases: ['部品棚', '小物ケースの棚', 'ネジや部品の棚', 'パーツ棚', '部品置き場', '部品の収納棚', 'parts shelf', 'parts bins'], family: 'parts-bin-shelf', category: 'storage', tags: ['部品', '収納', '工房', '修理', '店', '倉庫'], sampleRequests: ['修理店の部品置き場に部品の棚がある', '作業台の横に細かい部品を整理する棚'] },
  { build: floorPump, role: 'prop', label: 'タイヤの空気入れ', description: '赤い筒に黒い握りの棒と丸い圧力計、ホースと足を付けた、床に立てる手押しの空気入れ。圧力計の見える正面は+Z。', aliases: ['空気入れ', 'フロアポンプ', 'タイヤの空気入れ', '自転車の空気入れ', 'floor pump', 'tire pump', 'bicycle pump'], family: 'floor-pump', category: 'furniture', tags: ['自転車', '空気', 'タイヤ', '修理', '店', '整備'], sampleRequests: ['入口の近くにタイヤの空気入れがある自転車店', '空気入れを置いた店先'] },
  { build: tireRack, role: 'prop', label: 'タイヤを掛けた木のラック', description: '木の柱と横板の棚に、黒いタイヤを上下二段に掛け、下の段にチューブと車輪を置いた、タイヤの置き場。見える正面は+Z。', aliases: ['タイヤラック', 'タイヤ掛け', 'タイヤ置き場', 'タイヤの陳列', 'tire rack', 'tyre rack', 'tire display'], family: 'tire-rack', category: 'storage', tags: ['タイヤ', '自転車', '修理', '店', '倉庫', '部品'], sampleRequests: ['自転車屋の壁際にタイヤが並ぶ', '修理店の部品置き場にタイヤの置き場'] },
  { build: icedFishCounter, role: 'prop', label: '氷を敷いた魚の陳列台', description: '木の台に銀色のトレーを載せ、氷の上に青や赤みのある魚を並べ、上に布の日よけと値札の看板、足元に箱を置いた、鮮魚の売り台。売る側と買う側の正面は+Z。', aliases: ['魚の陳列台', '氷の魚台', '鮮魚台', '魚売り場', '鮮魚の売り台', '魚屋の台', 'fish counter', 'fish stall', 'iced fish display'], family: 'iced-fish-counter', category: 'market', tags: ['魚', '市場', '鮮魚', '氷', '売り場', '朝'], sampleRequests: ['朝の魚市場に氷を敷いた魚の売り台が並ぶ', '魚屋の店先で氷の上に魚を並べる'] },
  { build: hangingScale, role: 'prop', label: '皿の付いた吊り秤', description: '木の台に黒い柱を立て、上の腕から丸い目盛り盤と皿を吊るした、重さを量る秤。台の脇に小さな分銅の箱がある。目盛りの見える正面は+Z。', aliases: ['吊り秤', '秤', 'はかり', '皿秤', '計量台', '市場の秤', 'hanging scale', 'weighing scale', 'market scale'], family: 'hanging-scale', category: 'market', tags: ['秤', '計量', '市場', '売り場', '魚', '店'], sampleRequests: ['魚市場の売り場で重さを量る秤', '市場の計量台に秤が置いてある'] },
  { build: foamIceBoxes, role: 'prop', label: '積み重ねた発泡の氷箱', description: '白い発泡の箱を二段から三段に積み、青い帯を巻いたものと、蓋を開けて氷と魚を見せたものを並べた、保冷の荷箱。ラベルの見える正面は+Z。', aliases: ['発泡スチロールの箱', '氷の箱', '保冷箱', '魚の氷箱', '発泡箱', '積んだ氷箱', 'ice boxes', 'foam fish boxes', 'styrofoam boxes'], family: 'foam-ice-boxes', category: 'storage', tags: ['氷', '魚', '市場', '荷', '保冷', '朝'], sampleRequests: ['魚市場の作業場所に氷と魚箱が積まれている', '朝の港で氷の入った箱を運ぶ'] },
  { build: auctionBlock, role: 'prop', label: '段のある競り台', description: '三段の木の台に背板を立て、台の上に赤い布の敷物と真鍮の鐘を置いた、競りを取り仕切る人が立つ台。人の来る側の正面は+Z。', aliases: ['競り台', 'せり台', '競りの台', 'セリ場の台', '競り場', '鐘のある競り台', 'auction block', 'auction podium'], family: 'auction-block', category: 'market', tags: ['競り', 'セリ', '市場', '台', '朝', '港'], sampleRequests: ['朝の魚市場の奥に競り場の台がある', '競りをする場所に鐘のある台'] },
  { build: breadDisplayShelf, role: 'prop', label: 'パンを並べた木の陳列棚', description: '木の四段の棚に白い布を敷き、丸いパン・細長いバゲット・クリームを載せたパンを段ごとに並べ、手前の縁に値札を付けた、パン屋の売り棚。見える正面は+Z。', aliases: ['パンの陳列棚', 'パン棚', 'パンの売り棚', 'ベーカリーの棚', 'パンを並べた棚', 'bread shelf', 'bakery shelf', 'bread display'], family: 'bread-display-shelf', category: 'storage', tags: ['パン', 'パン屋', 'ベーカリー', '店', '朝', '焼きたて'], sampleRequests: ['朝のパン屋の入口にパンを並べた棚がある', '焼きたてのパンが棚に並ぶベーカリー'] },
  { build: breadBasketTable, role: 'prop', label: '籠にパンを盛った木の台', description: '木の低い台に赤い布を敷き、編み籠に丸パンとバゲットを盛って四つ並べ、値札を立てた、パンを手に取って選ぶ台。見える正面は+Z。', aliases: ['パン籠の台', 'パンの籠', 'パンを盛った籠の台', 'ブレッドバスケットの台', '籠のパン', 'bread basket table', 'bread baskets'], family: 'bread-basket-table', category: 'table', tags: ['パン', 'パン屋', '籠', '店', '朝', '売り場'], sampleRequests: ['パン屋の店内で籠に入ったパンを選ぶ', '朝のベーカリーの売り場の台'] },
  { build: glassBreadCase, role: 'prop', label: 'パンとケーキのガラスの売り台', description: '木の台にガラスのケースを載せ、中の段にパンとクリームのパン、小さなケーキを並べ、前面に値札を付けた、パンや菓子の売り台。選ぶ側の正面は+Z。', aliases: ['パンのショーケース', 'ガラスのパンケース', 'ケーキのショーケース', 'パン屋の売り台', 'ベーカリーのカウンター', 'bread case', 'bakery display case'], family: 'glass-bread-case', category: 'fixture', tags: ['パン', 'パン屋', 'ケーキ', 'ガラス', '店', '朝', '売り場'], sampleRequests: ['小さなパン屋のガラスの売り台にパンが並ぶ', 'ベーカリーのカウンターのショーケース'] },
  { build: gazebo, role: 'prop', label: '四本柱の木の東屋', description: '石の床に四本の木の柱を立て、灰青の四角錐の屋根を載せ、柱の間に低い手すりとコの字のベンチを巡らせた、庭や展望所で休む小さな東屋。出入りの正面は+Z。', aliases: ['東屋', 'あずまや', '四阿', 'ガゼボ', '休憩の東屋', '展望所の東屋', 'garden gazebo', 'gazebo', 'pavilion'], family: 'garden-gazebo', category: 'outdoor', tags: ['東屋', '休憩', '展望', '庭', '公園', '屋外'], sampleRequests: ['展望所に小さな東屋があって休める', '庭の奥の東屋でお茶を飲む'] },
  { build: potteryKiln, role: 'prop', label: '煙突のある煉瓦の陶芸窯', description: '石の土台に煉瓦を積んだ四角い窯に、黒い鉄の扉と取っ手、覗き窓と温度計、上に煙突を付けた、器を焼く電気・ガスの窯。扉の見える正面は+Z。', aliases: ['陶芸窯', '陶芸の窯', '焼き物の窯', '素焼きの窯', '電気窯', '本焼きの窯', 'pottery kiln', 'ceramic kiln'], family: 'pottery-kiln', category: 'furniture', tags: ['陶芸', '窯', '焼成', '工房', '作品', '焼き物'], sampleRequests: ['陶芸工房の奥に器を焼く窯がある', '焼き物を焼く窯と作品棚の工房'] },
  { build: greenwareShelf, role: 'prop', label: '素焼きの器を並べた作品棚', description: '木の四段の棚に、素焼きの茶色い器と青い釉薬・白い器、壺や花瓶を段ごとに並べた、陶芸の作品や焼成待ちの器を置く棚。見える正面は+Z。', aliases: ['作品棚', '陶芸の作品棚', '器の棚', '素焼きの棚', '焼成待ちの棚', '陶器の棚', 'pottery shelf', 'ceramics shelf'], family: 'greenware-shelf', category: 'storage', tags: ['陶芸', '器', '作品', '工房', '展示', '焼き物'], sampleRequests: ['陶芸工房の壁際に作品を並べる棚', '焼き上がった器を並べて展示する棚'] },
  { build: parkingBays, role: 'prop', label: '白線の駐車区画', description: '黒い舗装の板に白線で二台分の区画を引き、奥に二つの縁石と角の赤い案内柱を置いた、入口の近くの駐車スペース。入る側の正面は+Z。', aliases: ['駐車区画', '駐車スペース', '駐車場の区画', '二台分の駐車場', 'parking bay', 'parking spaces', 'parking lot'], family: 'parking-bays', category: 'outdoor', tags: ['駐車', '車', '入口', 'キャンプ場', '広場', '屋外'], sampleRequests: ['キャンプ場の入口に駐車スペースがある', '店の前に二台分の駐車場'] },
  { build: gatePost, role: 'prop', label: '石の台に立つ木の門柱', description: '石の台に角の木の柱を立て、帯の金具を巻き、頭に笠木と小さなランプを付けた、道の入口の両脇に一本ずつ対で立てる門柱。ランプの付く正面は+Z。', aliases: ['門柱', '木の門柱', '門の柱', '入口の門柱', 'gate post', 'gatepost'], family: 'gate-post', category: 'outdoor', tags: ['門', '入口', '牧場', '庭', '柵', '屋外'], sampleRequests: ['麓の門から牧草地へ入る', '庭の入口に門柱が二本立つ'] },
  { build: busStopSign, role: 'prop', label: '赤い丸のバス停の標識', description: '灰色の鉄の柱の上に赤い丸の乗り場標識を付け、下に青い時刻表の板を掛けた、バス停を遠くから知らせる細い標識。見える面は+Z。', aliases: ['バス停の標識', 'バス停標識', '乗り場標識', 'バス停の丸い標識', 'bus stop sign'], family: 'bus-stop-sign', category: 'sign', tags: ['バス停', '乗り場', '駅前', '標識', '待合所', '広場'], sampleRequests: ['駅前広場の待合所の脇にバス停の標識がある', '夕方のバス乗り場の標識'] },
  { build: directionSign, role: 'prop', label: '色板を並べた行き先案内標識', description: '木の柱に緑・青・黄の矢印形の行き先板を三枚、左右に振り分けて掛けた、改札・出口・乗り場などの方向を示す案内標識。見える面は+Z。', aliases: ['行き先案内標識', '案内標識', '方向標識', '駅の案内標識', '出口の案内', 'direction sign', 'wayfinding sign'], family: 'direction-sign', category: 'sign', tags: ['案内', '標識', '改札', '出口', '駅前', '駅', '広場', '行き先'], sampleRequests: ['改札の前に出口を示す案内標識がある', '駅前広場の入口に行き先の案内標識'] },
];
