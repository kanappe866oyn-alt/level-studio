// Laboratory, shop and gallery pieces plus a market cart. Own shapes from primitives; no external assets.
import * as THREE from 'three';
import { Model, mat } from './lib.mjs';

const glass = (tint = '#cfe6f0', opacity = .3) => mat(tint, .05, .1, { opacity, doubleSided: true });

function labBench() {
  const m = new Model('lab_bench', {
    laminate: mat('#e6eaed', .6), top: mat('#2b3238', .35, .2), metal: mat('#a9b3ba', .35, .8), dark: mat('#20252a', .5, .3),
    glass: glass(), liquid_a: mat('#5ad1a0', .2, 0, { opacity: .75 }), liquid_b: mat('#e07a5f', .2, 0, { opacity: .75 }),
    screen: mat('#0e2a3a', .3, 0, { emissive: '#3fb6e8', emissiveIntensity: .9 }), cap: mat('#d94f4f', .6), label: mat('#f1f1ea', .9),
  });
  m.box('laminate', [2.6, .8, .85], [0, .4, 0]);
  for (const x of [-.65, .65]) m.box('dark', [1.2, .74, .02], [x, .4, .43]);
  for (const x of [-.65, .65]) m.box('metal', [.5, .03, .02], [x, .6, .44]);
  m.box('top', [2.7, .06, .95], [0, .83, 0]);
  m.box('top', [2.7, .5, .05], [0, 1.11, -.45]);
  // microscope
  m.box('dark', [.24, .03, .3], [-.95, .875, .05]); m.cyl('metal', .02, .02, .34, [-.95, 1.05, -.05], 10);
  m.cyl('dark', .03, .03, .3, [-.95, 1.17, .08], 10, [-.5, 0, 0]); m.cyl('metal', .025, .025, .1, [-.95, 1.06, .17], 10, [-.5, 0, 0]);
  m.box('metal', [.18, .02, .16], [-.95, .98, .08]);
  // glassware
  for (const [x, z, liquid] of [[-.35, .1, 'liquid_a'], [-.2, .15, 'liquid_b'], [-.28, -.05, 'liquid_a']]) {
    m.cyl('glass', .055, .05, .17, [x, .945, z], 14); m.cyl(liquid, .047, .045, .08, [x, .91, z], 14);
  }
  m.sphere('glass', .1, [.1, .96, .05], [1, 1, 1], 14); m.cyl('glass', .03, .03, .14, [.1, 1.1, .05], 10); m.sphere('liquid_b', .085, [.1, .94, .05], [1, .6, 1], 12);
  m.cyl('cap', .035, .035, .02, [.1, 1.18, .05], 10);
  // test-tube rack
  m.box('metal', [.34, .03, .1], [.55, .865, .2]); m.box('metal', [.34, .03, .1], [.55, .96, .2]);
  for (let i = 0; i < 5; i++) { m.cyl('glass', .016, .016, .16, [.42 + i * .065, .93, .2], 8); m.cyl(i % 2 ? 'liquid_a' : 'liquid_b', .013, .013, .07, [.42 + i * .065, .905, .2], 8); }
  // monitor
  m.box('dark', [.5, .32, .03], [1.0, 1.1, -.1]); m.box('screen', [.45, .27, .01], [1.0, 1.1, -.083]);
  m.cyl('metal', .03, .05, .1, [1.0, .91, -.1], 10); m.box('dark', [.2, .02, .16], [1.0, .865, -.07]);
  // reagent shelf above
  for (const x of [-1.15, 1.15]) m.box('metal', [.04, .55, .04], [x, 1.62, -.4]);
  m.box('laminate', [2.4, .04, .22], [0, 1.74, -.38]);
  for (let i = 0; i < 9; i++) { const h = .14 + (i % 3) * .04; m.cyl(i % 2 ? 'liquid_a' : 'glass', .04, .04, h, [-1.0 + i * .25, 1.76 + h / 2, -.38], 12); m.cyl('cap', .03, .03, .03, [-1.0 + i * .25, 1.78 + h, -.38], 10); }
  return m;
}

function specimenCapsule() {
  const m = new Model('specimen_capsule', {
    base: mat('#2a3037', .4, .6), trim: mat('#9aa6ae', .35, .8), glass: glass('#bfe3ef', .28), fluid: mat('#3fd0d8', .2, 0, { opacity: .5, emissive: '#2ab4c8', emissiveIntensity: .45 }),
    organism: mat('#8ae06a', .5, 0, { emissive: '#4ca83a', emissiveIntensity: .5 }), led: mat('#9ff6ff', .3, 0, { emissive: '#57e3ff', emissiveIntensity: 1.6 }), tube: mat('#16191d', .6),
  });
  m.cyl('base', .62, .7, .32, [0, .16, 0], 24); m.cyl('trim', .6, .6, .06, [0, .35, 0], 24); m.torus('led', .55, .018, [0, .38, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 40);
  m.cyl('glass', .5, .5, 1.85, [0, 1.3, 0], 32); m.cyl('fluid', .46, .46, 1.65, [0, 1.25, 0], 28);
  m.sphere('organism', .24, [0, 1.15, 0], [1, 1.4, 1], 14); m.sphere('organism', .1, [.13, 1.5, .05], [1, 1, 1], 10); m.sphere('organism', .07, [-.12, .85, -.06], [1, 1, 1], 10);
  for (let i = 0; i < 6; i++) m.sphere('led', .02 + (i % 3) * .008, [(i % 2 ? .22 : -.2) + i * .01, .7 + i * .22, i % 3 * .1 - .1], [1, 1, 1], 6);
  m.cyl('trim', .55, .52, .08, [0, 2.26, 0], 24); m.cyl('base', .5, .55, .22, [0, 2.37, 0], 24);
  for (const [x, z] of [[-.28, .0], [.0, -.3], [.28, .05]]) { m.cyl('tube', .04, .04, .3, [x, 2.62, z], 10); m.cyl('tube', .04, .04, .35, [x * 1.6, 2.78, z * 1.6], 10, [z * 1.5, 0, -x * 1.5]); }
  m.torus('led', .5, .015, [0, 2.2, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 40);
  return m;
}

function hologramTable() {
  const m = new Model('hologram_table', {
    body: mat('#2b3138', .4, .6), trim: mat('#a3afb7', .3, .85), glow: mat('#9ff6ff', .3, 0, { emissive: '#4fdcff', emissiveIntensity: 1.7 }),
    holo: mat('#6fe6ff', .2, 0, { opacity: .35, emissive: '#2fc8f0', emissiveIntensity: 1.1, doubleSided: true }), lens: mat('#10262e', .2, .3),
  });
  m.cyl('body', .78, .85, .18, [0, .09, 0], 28); m.cyl('trim', .55, .7, .62, [0, .49, 0], 28);
  m.cyl('body', .78, .6, .14, [0, .87, 0], 28); m.torus('glow', .72, .02, [0, .95, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 48);
  m.cyl('lens', .5, .5, .03, [0, .96, 0], 28); m.torus('glow', .5, .012, [0, .98, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 6, 40);
  m.add('holo', new THREE.IcosahedronGeometry(.46, 1), [0, 1.62, 0]);
  for (let i = 0; i < 3; i++) m.torus('holo', .62 + i * .06, .012, [0, 1.62, 0], [Math.PI / 2 + i * .5, i * .8, 0], Math.PI * 2, 6, 48);
  m.cyl('holo', .02, .35, .55, [0, 1.2, 0], 20);
  return m;
}

function serverRack() {
  const m = new Model('server_rack', {
    frame: mat('#22262b', .5, .4), unit: mat('#31373e', .45, .5), vent: mat('#14171a', .8), green: mat('#3dff8a', .3, 0, { emissive: '#2cff7a', emissiveIntensity: 1.5 }),
    blue: mat('#6fb6ff', .3, 0, { emissive: '#3d8bff', emissiveIntensity: 1.5 }), cable: mat('#101214', .7), handle: mat('#9aa4ab', .35, .8),
  });
  m.box('frame', [.76, .08, .9], [0, .04, 0]); m.box('frame', [.76, .08, .9], [0, 2.0, 0]);
  for (const x of [-.36, .36]) for (const z of [-.42, .42]) m.box('frame', [.05, 1.9, .05], [x, 1.0, z]);
  m.box('vent', [.7, 1.84, .03], [0, 1.0, -.43]);
  for (const x of [-.37, .37]) m.box('frame', [.02, 1.84, .8], [x, 1.0, 0]);
  for (let i = 0; i < 12; i++) {
    const y = .18 + i * .15;
    m.box('unit', [.66, .12, .72], [0, y + .06, -.02]);
    m.box('vent', [.5, .05, .01], [-.04, y + .06, .345]);
    m.box(i % 3 === 1 ? 'blue' : 'green', [.025, .025, .012], [.25, y + .06, .346]); m.box('green', [.02, .02, .012], [.29, y + .06, .346]);
    m.box('handle', [.03, .1, .02], [-.31, y + .06, .355]);
  }
  for (let i = 0; i < 5; i++) m.cyl('cable', .015, .015, .24, [-.2 + i * .1, 2.1, -.3], 6, [.9, 0, 0]);
  return m;
}

function cafeCounter() {
  const m = new Model('cafe_counter', {
    wood: mat('#7a5233', .75), wood_light: mat('#c9a47a', .7), top: mat('#e4d6bf', .45), metal: mat('#b7bec4', .3, .85), dark: mat('#2a2523', .5, .3),
    glass: glass('#e8f3f5', .3), cake: mat('#f0c9a6', .7), cream: mat('#fff4e2', .7), cup: mat('#f5f2ec', .5), coffee: mat('#4a2e1d', .4), chalk: mat('#2f3a33', .9), red: mat('#c4503a', .6),
  });
  m.box('wood', [3.2, .98, .66], [0, .49, 0]);
  for (let i = 0; i < 16; i++) m.box(i % 2 ? 'wood_light' : 'wood', [.19, .9, .04], [-1.5 + i * .2, .5, .35]);
  m.box('top', [3.3, .07, .86], [0, 1.015, .06]);
  m.box('metal', [3.1, .04, .04], [0, .2, .46]); for (const x of [-1.5, 0, 1.5]) m.cyl('metal', .02, .02, .22, [x, .1, .42], 8);
  // espresso machine
  m.box('metal', [.7, .4, .45], [-.9, 1.27, -.05]); m.box('dark', [.7, .1, .47], [-.9, 1.52, -.05]);
  for (const x of [-1.07, -.73]) { m.cyl('metal', .03, .03, .1, [x, 1.1, .12], 10); m.cyl('cup', .045, .035, .06, [x, 1.07, .15], 12); }
  m.box('dark', [.1, .06, .08], [-.9, 1.3, .2]);
  // cake dome
  m.cyl('wood_light', .26, .3, .06, [.7, 1.07, .0], 20); m.cyl('cake', .2, .2, .1, [.7, 1.15, 0], 20); m.cyl('cream', .15, .15, .05, [.7, 1.23, 0], 20); m.sphere('red', .03, [.7, 1.28, 0], [1, 1, 1], 8);
  m.add('glass', new THREE.SphereGeometry(.27, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), [.7, 1.1, 0]); m.sphere('metal', .03, [.7, 1.38, 0], [1, 1, 1], 8);
  // cups and chalk menu
  for (const x of [.05, .25]) { m.cyl('cup', .055, .04, .09, [x, 1.095, .2], 14); m.cyl('coffee', .048, .048, .01, [x, 1.14, .2], 14); }
  m.box('chalk', [.6, .5, .04], [1.2, 1.3, -.2], [-.1, 0, 0]); m.box('wood', [.66, .56, .03], [1.2, 1.3, -.22], [-.1, 0, 0]);
  return m;
}

function displayCase() {
  const m = new Model('display_case', {
    plinth: mat('#f1efe9', .6), frame: mat('#8f9aa2', .3, .85), glass: glass('#dff0f5', .22), felt: mat('#6f2d3a', .9), vase: mat('#2e6f8e', .35),
    gold: mat('#c9a227', .3, .85), light: mat('#fff1c9', .4, 0, { emissive: '#ffe7a1', emissiveIntensity: 1.2 }),
  });
  m.box('plinth', [1.1, .62, .62], [0, .31, 0]); m.box('frame', [1.16, .04, .68], [0, .64, 0]);
  m.box('glass', [1.08, .5, .6], [0, .91, 0]);
  for (const x of [-.54, .54]) for (const z of [-.3, .3]) m.box('frame', [.03, .5, .03], [x, .91, z]);
  m.box('frame', [1.14, .03, .66], [0, 1.175, 0]); m.box('light', [.9, .01, .08], [0, 1.15, -.2]);
  m.box('felt', [.5, .08, .35], [-.2, .70, 0]);
  m.lathe('vase', [[0, 0], [.07, 0], [.12, .1], [.1, .2], [.05, .26], [.06, .32], [.075, .34], [.05, .34], [0, .3]], [-.2, .74, 0], 18);
  m.cyl('gold', .06, .06, .02, [.25, .67, .05], 16); m.torus('gold', .06, .012, [.25, .75, .05], [0, 0, 0], Math.PI * 2, 6, 16);
  m.sphere('gold', .035, [.25, .81, .05], [1, 1, 1], 10);
  return m;
}

function sculpturePlinth() {
  const m = new Model('sculpture_on_plinth', {
    marble: mat('#e9e6e0', .45), marble_dark: mat('#a9a69f', .5), bronze: mat('#a8743c', .35, .85), plate: mat('#c9a227', .3, .85),
  });
  m.box('marble_dark', [.9, .1, .9], [0, .05, 0]); m.box('marble', [.7, .95, .7], [0, .575, 0]); m.box('marble_dark', [.78, .06, .78], [0, 1.08, 0]);
  m.box('plate', [.28, .1, .02], [0, .55, .36]);
  m.add('bronze', new THREE.TorusKnotGeometry(.3, .09, 96, 10, 2, 3), [0, 1.5, 0], [Math.PI / 2, .3, 0]);
  return m;
}

function easelPainting() {
  const m = new Model('easel_painting', {
    wood: mat('#9a6a3d', .8), canvas: mat('#f0ece2', .9), sky: mat('#79b8e6', .8), hill: mat('#5f9a4e', .8), hill2: mat('#3f7a3d', .8), sun: mat('#f7c83a', .6), water: mat('#3f82b8', .5), frame: mat('#5c3b22', .7),
  });
  for (const [x, z, tz] of [[-.4, .3, .1], [.4, .3, -.1]]) m.cyl('wood', .025, .03, 1.75, [x, .87, z - .05], 8, [-.12, 0, tz]);
  m.cyl('wood', .025, .03, 1.7, [0, .85, -.45], 8, [.28, 0, 0]);
  m.box('wood', [.95, .04, .05], [0, .55, .22]);
  m.box('frame', [1.0, .78, .04], [0, 1.05, .2]); m.box('canvas', [.92, .7, .03], [0, 1.05, .225]);
  m.box('sky', [.88, .38, .01], [0, 1.2, .245]); m.box('water', [.88, .12, .012], [0, .87, .245]);
  m.prism('hill', [[-.44, 0], [.44, 0], [.44, .16], [.15, .28], [-.1, .14], [-.44, .24]], .012, [0, .88, .252]);
  m.prism('hill2', [[-.44, 0], [.44, 0], [.44, .1], [.1, .16], [-.44, .08]], .012, [0, .79, .258]);
  m.cyl('sun', .07, .07, .012, [.28, 1.28, .252], 18, [Math.PI / 2, 0, 0]);
  return m;
}

function woodenCart() {
  const m = new Model('wooden_cart', {
    plank: mat('#a77a4a', .85), plank_dark: mat('#6e4a2b', .9), iron: mat('#3a3d40', .5, .7), sack: mat('#c8b48a', .95), hay: mat('#d6bf62', .95), rope: mat('#8d7650', .95),
  });
  m.box('plank_dark', [1.5, .12, 2.1], [0, .78, -.2]);
  for (const x of [-.74, .74]) m.box('plank', [.08, .36, 2.1], [x, .96, -.2]);
  m.box('plank', [1.5, .36, .08], [0, .96, -1.22]);
  for (let i = 0; i < 5; i++) m.box('plank', [1.4, .04, .34], [0, .86, -1.0 + i * .42]);
  for (const x of [-.78, .78]) {
    m.torus('plank_dark', .55, .06, [x, .58, -.1], [0, Math.PI / 2, 0], Math.PI * 2, 8, 28); m.cyl('iron', .08, .08, .1, [x * 1.07, .58, -.1], 10, [0, 0, Math.PI / 2]);
    for (let k = 0; k < 8; k++) m.box('plank_dark', [.05, .5, .06], [x, .58, -.1], [k * Math.PI / 8, 0, 0]);
    m.torus('iron', .59, .02, [x * 1.03, .58, -.1], [0, Math.PI / 2, 0], Math.PI * 2, 6, 28);
  }
  m.cyl('iron', .035, .035, 1.7, [0, .58, -.1], 8, [0, 0, Math.PI / 2]);
  for (const x of [-.45, .45]) m.cyl('plank', .035, .045, 1.9, [x, .82, 1.5], 8, [Math.PI / 2 - .12, 0, 0]);
  m.cyl('plank', .03, .03, 1.0, [0, .72, 2.35], 8, [0, 0, Math.PI / 2]);
  for (const [x, z, s] of [[-.35, -.6, 1], [.15, -.7, 1.1], [-.1, -.2, .9]]) { m.sphere('sack', .28 * s, [x, 1.3, z], [1.1, .9, .9], 12); m.cyl('rope', .05 * s, .05 * s, .05, [x, 1.5, z], 8); }
  m.sphere('hay', .4, [.3, 1.2, -.3], [1.3, .7, 1.2], 12);
  return m;
}

export const SCENE_MODELS = [
  { build: labBench, label: '実験台', description: '白い収納の上に黒い作業面、顕微鏡、ガラスの試験管ラックとビーカー・フラスコ、小型モニター、背面の試薬棚を載せた実験台。正面は+Z。', aliases: ['実験台', '実験机', 'ラボ台', 'lab bench', '研究机'], family: 'labBench', category: 'table', tags: ['研究所', '実験室', 'SF', '科学', '室内'] },
  { build: specimenCapsule, label: '培養カプセル', description: '金属の台座とキャップの間に、青緑の培養液と発光する生体を入れたガラス円筒。上部に配管、底に発光リング。', aliases: ['培養カプセル', '培養槽', 'カプセル', '培養タンク', 'specimen tank', '水槽（研究）'], family: 'specimenTank', category: 'machine', tags: ['研究所', '実験室', 'SF', '科学', '医療'] },
  { build: hologramTable, label: 'ホログラム投影台', description: '円形の金属台に発光リングとレンズを持ち、上に半透明の多面体と軌道リングの立体映像を浮かべた投影台。', aliases: ['ホログラム', 'ホログラム投影台', 'ホログラムテーブル', 'hologram', '投影台'], family: 'hologram', category: 'machine', tags: ['SF', '近未来', '研究所', '基地', '展示'] },
  { build: serverRack, label: 'サーバーラック', description: '黒い枠に12段のサーバーユニット、通気口、緑と青の動作灯、取っ手を持つ縦長のラック。正面は+Z。', aliases: ['サーバーラック', 'サーバー', 'server rack', 'データセンター機器'], family: 'serverRack', category: 'machine', tags: ['SF', '近未来', '研究所', '基地', '室内', '電算室'] },
  { build: cafeCounter, approach: true, label: 'カフェカウンター', description: '縦板張りの木製カウンターに天板、エスプレッソマシン、ガラスのケーキドーム、カップ、チョークの品書きを載せた接客カウンター。客側は+Z。', aliases: ['カフェカウンター', 'cafe counter', '喫茶カウンター', 'バーカウンター'], family: 'cafeCounter', category: 'table', tags: ['カフェ', '店', '商店', '喫茶', '室内', '接客'] },
  { build: displayCase, label: 'ガラス展示ケース', description: '白い台座の上に金属枠のガラスケースを載せ、内部に布敷きの青い壺と金の置物、照明を入れた展示ケース。正面は+Z。', aliases: ['展示ケース', 'ガラスケース', 'ショーケース', 'display case', '陳列棚', '展示台'], family: 'displayCase', category: 'fixture', tags: ['美術館', '博物館', '展示', '店', '室内', '商店'] },
  { build: sculpturePlinth, label: '台座の彫刻', description: '白い大理石の台座とプレートの上に、ねじれた輪の形の青銅彫刻を載せた展示用の彫刻。', aliases: ['彫刻台', '台座の彫刻', 'sculpture', '展示彫刻'], family: 'sculpturePlinth', category: 'fixture', tags: ['美術館', '博物館', '展示', '広場', '庭園'] },
  { build: easelPainting, label: 'イーゼルの絵', description: '3本脚の木製イーゼルに、空・丘・水・太陽を描いた額付きのキャンバスを立てたもの。正面は+Z。', aliases: ['イーゼル', 'easel', 'キャンバス', 'アトリエの絵'], family: 'easel', category: 'fixture', tags: ['美術館', 'アトリエ', '展示', '室内', '制作'] },
  { build: woodenCart, label: '木製の荷馬車', description: '板張りの荷台、鉄輪付きの2つの木車輪、前へ伸びる引き棒、麻袋と干し草を積んだ荷馬車。前方は+Z。', aliases: ['荷馬車', '馬車', '荷車', '手押し車', 'cart', 'wooden cart', '台車'], family: 'cart', category: 'vehicle', tags: ['市場', '村', '農村', '港', '荷物', '広場'] },
];
