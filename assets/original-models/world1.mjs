// First world batch (format trial): a machiya townhouse, a cherry tree, a city bus, a concrete road barrier
// and a windmill. Own shapes from primitives; no external assets. Front faces +Z.
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';

const glassMat = (tint = '#26323b', opacity = .8) => mat(tint, .08, .1, { opacity, doubleSided: true });
const seeded = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// A tapering round limb between two points (bottom radius r0 at a, top radius r1 at b).
function limb(m, material, a, b, r0, r1, segments = 8) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from), length = dir.length();
  const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return m.cyl(material, r1, r0, length, from.clone().add(to).multiplyScalar(.5).toArray(), segments, [euler.x, euler.y, euler.z]);
}

function machiya() {
  const m = new Model('machiya_townhouse', {
    plaster: mat('#e8ddc6', .92), wood: mat('#47301f', .85), wood_light: mat('#8d6a47', .85), tile: mat('#3a4046', .6, .1), tile_cap: mat('#262b30', .55, .15),
    stone: mat('#77726a', .95), noren: mat('#1d3557', .95), dark: mat('#17120f', .9),
  });
  const eaveY = 5.18, ridgeY = 6.95, half = 4.7, slope = Math.atan((ridgeY - eaveY) / half), ribLength = Math.hypot(half, ridgeY - eaveY);
  m.box('stone', [5.4, .4, 8.2], [0, .2, 0]);
  m.box('plaster', [5.2, 2.7, 8], [0, 1.75, 0]);
  m.box('wood', [5.3, .16, 8.1], [0, 3.1, 0]);
  m.box('plaster', [5.2, 1.9, 8], [0, 4.13, 0]);
  const turn = [0, -Math.PI / 2, 0];
  // gable-end infill under the roof, then the roof slab (both across x)
  m.prism('plaster', [[-4, 5], [4, 5], [4, 5.244], [0, 6.75], [-4, 5.244]], 5.2, [0, 0, 0], turn);
  m.prism('tile', [[-half, eaveY], [0, ridgeY], [half, eaveY], [half, eaveY - .2], [0, ridgeY - .2], [-half, eaveY - .2]], 5.9, [0, 0, 0], turn);
  for (const side of [1, -1]) for (let i = 0; i < 14; i++)
    m.box('tile_cap', [.06, .05, ribLength], [-2.73 + i * .42, (eaveY + ridgeY) / 2 + .04, side * (half / 2 + .015)], [side * slope, 0, 0]);
  m.box('tile_cap', [6, .2, .3], [0, ridgeY + .08, 0]);
  for (const x of [-2.95, 2.95]) m.box('dark', [.22, .42, .3], [x, ridgeY + .2, 0]);
  // lower front roof over the shopfront
  m.prism('tile', [[3.9, 3.45], [5.15, 2.98], [5.15, 2.84], [3.9, 3.31]], 5.5, [0, 0, 0], turn);
  m.box('wood', [5.5, .14, .05], [0, 2.91, 5.15]);
  // ground floor: wooden lattice, doorway with a short curtain
  m.box('dark', [3.7, 2.15, .05], [-.75, 1.6, 4.025]);
  for (let i = 0; i < 34; i++) m.box('wood', [.045, 2.05, .07], [-2.55 + i * .108, 1.6, 4.07]);
  for (const y of [.62, 2.6]) m.box('wood', [3.8, .07, .09], [-.7, y, 4.08]);
  m.box('dark', [1.2, 2.3, .05], [1.9, 1.6, 4.025]);
  for (const x of [1.28, 2.52]) m.box('wood', [.09, 2.4, .1], [x, 1.6, 4.05]);
  m.box('wood', [1.45, .14, .1], [1.9, 2.78, 4.05]);
  for (const x of [1.65, 2.15]) m.box('noren', [.48, .75, .03], [x, 2.22, 4.13]);
  m.box('stone', [1.4, .2, .5], [1.9, .1, 4.4]);
  // upper floor: two low lattice windows in the plaster
  for (const cx of [-1.25, 1.25]) {
    m.box('dark', [1.5, .66, .07], [cx, 4.15, 4.02]);
    for (let i = 0; i < 10; i++) m.box('wood_light', [.035, .54, .05], [cx - .63 + i * .14, 4.15, 4.07]);
  }
  return m;
}

function cherryTree() {
  const m = new Model('cherry_blossom_tree', {
    bark: mat('#4a3a33', .95), pink_a: mat('#f6c3d3', .85), pink_b: mat('#f1a9c0', .85), pink_c: mat('#fbdbe5', .85),
  });
  const rnd = seeded(7);
  m.cyl('bark', .3, .44, .35, [0, .175, 0], 12);
  limb(m, 'bark', [0, .3, 0], [0, 1.8, 0], .3, .22, 12);
  const crown = [], mids = [];
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + .25, mid = [Math.cos(a) * 1.3, 3.0, Math.sin(a) * 1.3];
    limb(m, 'bark', [0, 1.7, 0], mid, .2, .12); mids.push(mid);
    for (const spread of [-.5, .5]) {
      const b = a + spread, tip = [Math.cos(b) * 2.6, 4.2 + rnd() * .5, Math.sin(b) * 2.6];
      limb(m, 'bark', mid, tip, .12, .06);
      crown.push(tip);
    }
  }
  const pinks = ['pink_a', 'pink_b', 'pink_c'], blob = (i, r, x, y, z) => m.sphere(pinks[i % 3], r, [x, y, z], [1, .8, 1], 8);
  crown.forEach((tip, i) => {
    const a = Math.atan2(tip[2], tip[0]), ox = Math.cos(a), oz = Math.sin(a);
    blob(i, .95 + rnd() * .2, tip[0] + ox * .3, tip[1] + .3, tip[2] + oz * .3);
    blob(i + 1, .8 + rnd() * .2, tip[0] * .62, tip[1] + .75 + rnd() * .3, tip[2] * .62);
    blob(i + 2, .7 + rnd() * .15, tip[0] * .85 - oz * .5, tip[1] - .35, tip[2] * .85 + ox * .5);
  });
  mids.forEach((mid, i) => blob(i, .75, mid[0] * .9, mid[1] + .85, mid[2] * .9));
  [[0, 5.5, 0, 1.2], [.7, 4.9, -.6, 1], [-.7, 5, .6, 1], [.1, 4.5, .9, .9]].forEach(([x, y, z, r], i) => blob(i, r, x, y, z));
  return m;
}

function cityBus() {
  const m = new Model('city_bus', {
    body: mat('#efe9d6', .45, .15), band: mat('#2f7a4f', .45, .15), glass: glassMat('#1f2a33', .85), tyre: mat('#1b1b1d', .9), hub: mat('#b9c0c6', .35, .8),
    arch: mat('#101214', .9), trim: mat('#202428', .6, .3), lamp: mat('#fff0c0', .3, 0, { emissive: '#cca956' }), tail: mat('#c0222b', .4, 0, { emissive: '#47080c' }),
    sign: mat('#2a1c08', .4, 0, { emissive: '#ff9a1f' }), roof: mat('#c9ced2', .5, .3),
  });
  const turn = [0, -Math.PI / 2, 0];
  m.prism('body', [[-5.3, .8], [-5.25, .42], [5.25, .42], [5.3, .8], [5.3, 2.85], [5.15, 3.1], [-4.9, 3.1], [-5.3, 2.85]], 2.5, [0, 0, 0], turn);
  m.box('band', [2.52, .55, 10.64], [0, .95, 0]);
  m.box('glass', [.04, .88, 9.4], [-1.255, 1.95, -.3]);
  m.box('glass', [.04, .88, 7.9], [1.255, 1.95, -1.05]);
  for (const x of [-1.262, 1.262]) for (let i = 0; i < 7; i++) {
    const z = -4.2 + i * 1.2;
    if (x > 0 && z > 2.8) continue;
    m.box('body', [.03, .9, .12], [x, 1.95, z]);
  }
  // passenger door on the kerb (+X) side near the front
  m.box('glass', [.05, 1.7, 1.3], [1.26, 1.4, 3.85]); m.box('trim', [.06, 1.74, .04], [1.262, 1.4, 3.85]);
  for (const z of [3.18, 4.52]) m.box('trim', [.06, 1.74, .06], [1.262, 1.4, z]);
  m.box('glass', [2.3, 1.3, .05], [0, 2.15, 5.31]);
  m.box('trim', [1.8, .32, .03], [0, 2.96, 5.31]); m.box('sign', [1.7, .24, .03], [0, 2.96, 5.33]);
  m.box('glass', [2.0, .7, .04], [0, 2.1, -5.31]);
  for (const x of [-.95, .95]) { m.box('lamp', [.38, .2, .06], [x, .85, 5.32]); m.box('tail', [.4, .3, .06], [x, .95, -5.32]); }
  m.box('trim', [2.4, .22, .14], [0, .52, 5.32]); m.box('trim', [2.4, .22, .14], [0, .52, -5.32]);
  m.box('roof', [1.5, .32, 2.6], [0, 3.26, -2.4]); m.box('roof', [.9, .06, .9], [0, 3.13, 1.5]);
  for (const s of [-1, 1]) { m.box('trim', [.3, .05, .05], [s * 1.4, 2.6, 5.0]); m.box('trim', [.06, .46, .2], [s * 1.55, 2.4, 5.0]); }
  for (const [z, w, x] of [[3.4, .3, 1.12], [-3.2, .4, 1.07]]) for (const s of [-1, 1]) {
    m.cyl('arch', .62, .62, .02, [s * 1.25, .52, z], 20, [0, 0, Math.PI / 2]);
    m.cyl('tyre', .52, .52, w, [s * x, .52, z], 20, [0, 0, Math.PI / 2]); m.cyl('hub', .29, .29, w + .03, [s * x, .52, z], 14, [0, 0, Math.PI / 2]);
  }
  return m;
}

function jerseyBarrier() {
  const m = new Model('concrete_jersey_barrier', {
    concrete: mat('#aaa79f', .95), yellow: mat('#e3b82b', .6), black: mat('#1d1d1f', .7), steel: mat('#4a4f55', .5, .6),
  });
  const turn = [0, -Math.PI / 2, 0], tilt = Math.atan2(.18, .38);
  m.prism('concrete', [[.3, 0], [.3, .17], [.12, .55], [.1, .81], [-.1, .81], [-.12, .55], [-.3, .17], [-.3, 0]], 3, [0, 0, 0], turn);
  for (const s of [1, -1]) for (let i = 0; i < 8; i++)
    m.box(i % 2 ? 'black' : 'yellow', [.3, .44, .02], [-1.05 + i * .3, .365, s * .2185], [-s * tilt, 0, 0]);
  for (const x of [-1.05, 1.05]) m.torus('steel', .085, .02, [x, .82, 0], [0, 0, 0], Math.PI * 2, 6, 14);
  return m;
}

function windmill() {
  const m = new Model('stone_windmill', {
    wall: mat('#ece5d5', .92), stone: mat('#85807a', .95), wood: mat('#6b4a31', .85), wood_dark: mat('#3d2a1c', .85), cap: mat('#4a3a30', .8),
    sail: mat('#8b6a45', .85), cloth: mat('#f0ebdd', .9), window: mat('#222a30', .3, .1),
  });
  m.cyl('stone', 3.0, 3.05, .3, [0, .15, 0], 28); m.cyl('stone', 2.8, 2.9, .3, [0, .45, 0], 28);
  const bottom = .6, height = 5.8, rBottom = 2.55, rTop = 1.8, hubY = 7.3;
  m.cyl('wall', rTop, rBottom, height, [0, bottom + height / 2, 0], 28);
  const radiusAt = y => rBottom + (rTop - rBottom) * (y - bottom) / height;
  for (const y of [2.3, 4.5]) m.cyl('wood_dark', radiusAt(y) + .04, radiusAt(y) + .04, .1, [0, y, 0], 28);
  const taper = Math.atan((rBottom - rTop) / height);
  m.box('wood_dark', [1.1, 1.8, .2], [0, bottom + .9, radiusAt(bottom + .9)], [-taper, 0, 0]);
  m.box('wood', [1.3, .16, .3], [0, bottom + 1.85, radiusAt(bottom + 1.85) + .04], [-taper, 0, 0]);
  for (const [angle, y] of [[0, 3.4], [Math.PI / 2, 3.4], [-Math.PI / 2, 3.4], [.7, 5.4], [-.7, 5.4], [Math.PI, 3.4]]) {
    const r = radiusAt(y) + .02;
    m.box('window', [.42, .62, .16], [Math.sin(angle) * r, y, Math.cos(angle) * r], [0, angle, 0]);
    m.box('wood', [.54, .08, .22], [Math.sin(angle) * (r + .02), y - .38, Math.cos(angle) * (r + .02)], [0, angle, 0]);
  }
  m.cyl('wood_dark', 2.05, 2.05, .2, [0, bottom + height + .1, 0], 28);
  m.lathe('cap', [[0, 0], [1.95, 0], [1.95, .12], [1.88, .5], [1.55, 1], [1.0, 1.38], [.4, 1.55], [0, 1.6]], [0, bottom + height + .2, 0], 28);
  m.cyl('wood_dark', .17, .17, 1.9, [0, hubY, 1.55], 12, [Math.PI / 2, 0, 0]);
  m.cyl('wood', .34, .34, .4, [0, hubY, 2.5], 14, [Math.PI / 2, 0, 0]);
  m.sphere('wood_dark', .2, [0, hubY, 2.75], [1, 1, 1], 10);
  const arm = 4.1, z = 2.55;
  for (let k = 0; k < 4; k++) {
    const angle = k * Math.PI / 2 + .38;
    const place = (material, size, u, v) => {
      const dx = Math.sin(angle), dy = Math.cos(angle), px = Math.cos(angle), py = -Math.sin(angle);
      m.box(material, size, [dx * u + px * v, hubY + dy * u + py * v, z], [0, 0, -angle]);
    };
    place('wood', [.16, arm, .12], arm / 2, 0);
    place('sail', [.06, arm - .9, .07], .9 + (arm - .9) / 2, 1.05);
    for (let i = 0; i < 9; i++) place('sail', [1.1, .05, .07], 1.0 + i * .36, .55);
    place('cloth', [.9, 1.0, .02], 1.3, .6);
    place('cloth', [.9, 1.0, .02], 2.6, .6);
  }
  return m;
}

export const WORLD1_MODELS = [
  { build: machiya, approach: true, role: 'building', label: '二階建ての木造町家', description: '黒い瓦の切妻屋根と、一階前面の細い木格子・藍の暖簾が掛かる入口、二階の漆喰壁に並ぶ低い格子窓を持つ、間口の狭い二階建ての町家。外観専用で内部は通行不可。入口側の正面は+Z。', aliases: ['町家', '京町家', '木造町家', '町屋', 'machiya', '古い町並みの家'], family: 'machiya', category: 'architecture', tags: ['和風', '京都', '古い町並み', '城下町', '商店街', '観光', '歴史'] },
  { build: cherryTree, role: 'tree', label: '花を満開にした桜の木', description: '短い灰褐色の幹から枝が広がり、薄紅色の花の塊が丸く重なって傘のように咲く桜の木。', aliases: ['桜', '桜の木', '桜の樹', 'さくら', 'cherry tree', 'cherry blossom tree'], family: 'cherry-tree', category: 'nature', tags: ['春', '花見', '公園', '和風', '庭園', '並木道'] },
  { build: cityBus, role: 'vehicle', label: '路線バス', description: 'クリーム色の車体に緑の帯、側面の大きな窓、前方の乗降扉と行先表示、屋根の空調機を備えた市街地の路線バス。運転・移動機能はない。前方は+Z。', aliases: ['路線バス', '市営バス', '乗合バス', '都市バス', 'city bus', 'route bus'], family: 'bus', category: 'vehicle', tags: ['街', '道路', '市街地', '停留所', '交通', '通勤'] },
  { build: jerseyBarrier, role: 'cover', label: 'コンクリートの道路バリア', description: '台形の断面を持つ灰色のコンクリート製の低い壁で、斜面に黄黒の警告帯、上面に吊り上げ用の鉄の輪が付く。道路の分離や工事現場、検問で並べて使う。', aliases: ['ジャージーバリア', 'コンクリートバリア', '道路バリア', 'コンクリート防護壁', 'jersey barrier', 'concrete barrier'], family: 'jersey-barrier', category: 'barrier', tags: ['道路', '工事現場', '検問', '軍事', '都市', '遮蔽'] },
  { build: windmill, role: 'landmark', label: '白い塔と四枚羽根の風車', description: '白い漆喰塗りの円筒形の塔に石の基礎と入口の扉、濃い茶の丸いドーム屋根、前面に突き出した軸と木枠の四枚の羽根を持つ風車。回転はしない。羽根と入口側の正面は+Z。', aliases: ['風車', '風車小屋', 'オランダ風車', 'windmill'], family: 'windmill', category: 'landmark', tags: ['田園', '牧場', 'ヨーロッパ', '丘', '農村', '景観'] },
];
