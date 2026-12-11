// Shrine set: torii, worship hall, main hall, stone lantern, guardian lion-dog,
// purification pavilion, offering box, votive plaque rack, amulet office.
// All shapes are authored here from primitives. No external assets.
import { Model, mat } from './lib.mjs';

const palette = () => ({
  vermilion: mat('#c4391f', .55), vermilion_dark: mat('#8e2a18', .6), lacquer: mat('#1d1d20', .4, .1),
  plaster: mat('#ece6d8', .9), cypress: mat('#b88f5d', .8), wood_dark: mat('#6b4a2f', .85),
  tile: mat('#434a50', .7, .1), bark: mat('#715238', .95), stone: mat('#908f89', .95), stone_dark: mat('#6d6c68', .95),
  gold: mat('#c9a227', .35, .8), water: mat('#4aa3b8', .2, 0, { opacity: .8 }), paper: mat('#f6f3ea', .9, 0, { doubleSided: true }),
  rope: mat('#d6c28f', .95), glow: mat('#ffd37a', .5, 0, { emissive: '#ffb347', emissiveIntensity: 1.4 }), interior: mat('#2a211b', .95),
});

function torii() {
  const m = new Model('torii_gate', palette());
  for (const s of [-1, 1]) {
    m.cyl('vermilion', .17, .2, 3.9, [s * 1.45, 1.95, 0], 20);
    m.cyl('lacquer', .215, .225, .3, [s * 1.45, .15, 0], 20);
  }
  m.box('vermilion', [3.9, .2, .22], [0, 3.0, 0]);
  m.box('vermilion', [.2, .62, .2], [0, 3.41, 0]);
  m.box('gold', [.58, .64, .04], [0, 3.41, .13]); m.box('lacquer', [.5, .56, .03], [0, 3.41, .15]);
  m.box('vermilion', [4.1, .22, .32], [0, 3.81, 0]);
  const top = [], steps = 16;
  for (let i = 0; i <= steps; i++) { const x = -2.45 + 4.9 * i / steps; top.push([x, 4.04 + .3 * Math.pow(Math.abs(x) / 2.45, 3)]); }
  const upper = top, lower = top.map(([x, y]) => [x, y - .2 - .12 * Math.pow(Math.abs(x) / 2.45, 3)]).reverse();
  m.prism('lacquer', [...upper, ...lower], .46, [0, 0, 0]);
  return m;
}

// Gabled hall with a curved roof. Shared by the worship hall and the main hall.
function hall(id, o) {
  const m = new Model(id, palette()), { w, d, base, pillarH, roofRise, bays, roof, rail, fullWalls } = o;
  const hw = w / 2, hd = d / 2, floorY = base + .12, top = floorY + pillarH;
  m.box('stone', [w + .5, base, d + .5], [0, base / 2, 0]);
  m.box('cypress', [w, .12, d], [0, base + .06, 0]);
  const xs = Array.from({ length: bays + 1 }, (_, i) => -hw + .25 + (w - .5) * i / bays), zs = [-hd + .25, hd - .25];
  for (const x of xs) for (const z of zs) m.cyl('vermilion', .14, .15, pillarH, [x, floorY + pillarH / 2, z], 16);
  for (const z of zs) { m.box('vermilion_dark', [w - .1, .2, .24], [0, top - .15, z]); m.box('vermilion_dark', [w - .1, .14, .26], [0, floorY + pillarH * .78, z]); }
  m.box('vermilion_dark', [.24, .2, d - .1], [-hw + .25, top - .15, 0]); m.box('vermilion_dark', [.24, .2, d - .1], [hw - .25, top - .15, 0]);
  // Walls: a plaster back and sides; the front stays open unless fullWalls.
  m.box('plaster', [w - .5, pillarH - .2, .12], [0, floorY + pillarH / 2 - .1, -hd + .25]);
  for (const s of [-1, 1]) m.box('plaster', [.12, pillarH - .2, d - .5], [s * (hw - .25), floorY + pillarH / 2 - .1, 0]);
  if (fullWalls) {
    m.box('plaster', [w - .5, pillarH - .2, .12], [0, floorY + pillarH / 2 - .1, hd - .25]);
    m.box('wood_dark', [1.0, pillarH * .62, .16], [0, floorY + pillarH * .31, hd - .22]);
    m.box('gold', [.08, .12, .05], [-.12, floorY + pillarH * .32, hd - .12]); m.box('gold', [.08, .12, .05], [.12, floorY + pillarH * .32, hd - .12]);
  } else {
    m.box('interior', [w - .8, pillarH - .3, .06], [0, floorY + pillarH / 2 - .15, -hd + .33]);
    for (const x of [-1, 1]) m.box('wood_dark', [1.5, pillarH * .56, .1], [x * (w * .22), floorY + pillarH * .3, -hd + .38]);
  }
  // Roof and gable.
  const eave = top + .02;
  m.roof(roof, { span: w + (o.overhang ?? 2.1), length: d + (o.overhang ?? 2.1) * .76, rise: roofRise, thickness: .22, flick: .16 }, [0, eave, 0]);
  const gh = roofRise * .8;
  for (const s of [-1, 1]) {
    m.prism('plaster', [[-hw - .2, 0], [hw + .2, 0], [0, gh]], .1, [0, eave, s * (hd - .3)]);
    m.cyl('vermilion_dark', .06, .06, hw * 2 + .5, [0, eave + .02, s * (hd - .22)], 10, [0, 0, Math.PI / 2]);
    m.box('gold', [.36, .46, .05], [0, eave + gh * .42, s * (hd - .22) + s * .06]);
  }
  if (o.chigi) for (const s of [-1, 1]) for (const k of [-1, 1]) {
    m.box('bark', [.09, 1.1, .09], [k * .22, eave + roofRise + .4, s * ((d + (o.overhang ?? 2.1) * .76) / 2 - .12)], [0, 0, k * -.55]);
  }
  if (o.katsuogi) for (let i = 0; i < o.katsuogi; i++) m.cyl('cypress', .1, .1, .9, [0, eave + roofRise + .12, -d / 2 + 1 + i * (d - 1.2) / Math.max(1, o.katsuogi - 1)], 10, [0, 0, Math.PI / 2]);
  // Front steps and a veranda rail.
  const stairW = o.stairW ?? Math.min(2.6, w * .42);
  m.stairs('cypress', { width: stairW, steps: o.steps ?? 4, rise: (base + .12) / (o.steps ?? 4), run: .34 }, [0, 0, hd + .25]);
  if (rail) {
    const rz = hd + .1;
    for (const s of [-1, 1]) m.box('vermilion', [(w - stairW) / 2, .08, .08], [s * (stairW / 2 + (w - stairW) / 4), floorY + .92, rz]);
    for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) m.cyl('vermilion', .035, .035, .85, [s * (stairW / 2 + (w - stairW) / 2 * (i / 8) + .02), floorY + .45, rz], 8);
  }
  if (o.shimenawa) {
    m.cyl('rope', .1, .1, w * .8, [0, floorY + pillarH - .45, hd - .05], 12, [0, 0, Math.PI / 2]);
    for (let i = 0; i < 6; i++) m.box('paper', [.14, .42, .01], [-w * .3 + i * w * .12, floorY + pillarH - .78, hd - .02], [0, 0, i % 2 ? .12 : -.12]);
    m.box('wood_dark', [.9, .08, .5], [0, floorY + .5, hd + .12]);
  }
  return m;
}

const haiden = () => hall('shrine_haiden', { w: 7.2, d: 5.6, base: .55, pillarH: 3.3, roofRise: 1.65, bays: 3, roof: 'tile', rail: true, shimenawa: true, steps: 5 });
const honden = () => hall('shrine_honden', { w: 3.2, d: 3.6, base: .95, pillarH: 2.6, roofRise: 1.25, bays: 1, roof: 'bark', rail: true, fullWalls: true, chigi: true, katsuogi: 5, stairW: 1.4, steps: 6, overhang: 1.1 });

function stoneLantern() {
  const m = new Model('stone_lantern', palette());
  m.box('stone_dark', [.9, .08, .9], [0, .04, 0]);
  m.cyl('stone', .24, .34, .25, [0, .205, 0], 8, [0, Math.PI / 8, 0]);
  m.cyl('stone', .1, .12, .8, [0, .73, 0], 8, [0, Math.PI / 8, 0]);
  m.cyl('stone', .155, .155, .07, [0, .92, 0], 8, [0, Math.PI / 8, 0]);
  m.cyl('stone', .34, .2, .1, [0, 1.18, 0], 8, [0, Math.PI / 8, 0]);
  m.cyl('stone', .26, .26, .05, [0, 1.275, 0], 8, [0, Math.PI / 8, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box('stone', [.07, .36, .07], [x * .17, 1.475, z * .17]);
  m.box('glow', [.24, .3, .24], [0, 1.47, 0]);
  m.cyl('stone', .26, .26, .05, [0, 1.675, 0], 8, [0, Math.PI / 8, 0]);
  m.lathe('stone', [[0, 1.70], [.5, 1.70], [.58, 1.77], [.4, 1.93], [.14, 2.03], [0, 2.03]], [0, 0, 0], 8, [0, Math.PI / 8, 0]);
  m.cyl('stone', .05, .08, .08, [0, 2.07, 0], 8); m.sphere('stone', .085, [0, 2.17, 0], [1, 1.25, 1], 10);
  return m;
}

function komainu() {
  const m = new Model('komainu_guardian', palette());
  m.box('stone_dark', [.85, .42, .62], [0, .21, 0]); m.box('stone', [.95, .06, .7], [0, .03, 0]);
  const y = .42;
  m.sphere('stone', .27, [-.2, y + .27, -.12], [1, 1.05, 1.25]); m.sphere('stone', .27, [.2, y + .27, -.12], [1, 1.05, 1.25]);
  m.sphere('stone', .31, [0, y + .5, 0], [.92, 1.35, 1.1]);
  m.sphere('stone', .27, [0, y + .75, .14], [1.08, 1, 1]);
  for (const s of [-1, 1]) {
    m.cyl('stone', .075, .085, .5, [s * .15, y + .27, .24], 10); m.box('stone', [.13, .06, .2], [s * .15, y + .03, .32]);
  }
  m.sphere('stone', .21, [0, y + .98, .2], [1.1, 1, 1.05], 16);
  m.box('stone', [.22, .12, .2], [0, y + .91, .38]);
  m.box('stone_dark', [.16, .05, .13], [0, y + .86, .4]);
  m.box('stone', [.19, .045, .17], [0, y + .79, .38], [.28, 0, 0]);
  for (const s of [-1, 1]) { m.sphere('lacquer', .028, [s * .1, y + 1.02, .37], [1, 1, 1], 8); m.cyl('stone', 0, .05, .13, [s * .15, y + 1.2, .14], 8, [.15, 0, s * .25]); }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * .1 + i * Math.PI * .1, r = .24;
    m.cyl('stone', 0, .055, .2, [Math.cos(a) * r * 1.1, y + .98 + Math.sin(a) * r, .12], 8, [0, 0, a - Math.PI / 2 + Math.PI]);
  }
  m.torus('stone', .17, .05, [0, y + .5, -.3], [0, 0, 0], Math.PI * 1.3, 8, 16);
  return m;
}

function purificationPavilion() {
  const m = new Model('temizuya_pavilion', palette());
  m.box('stone', [2.4, .18, 1.6], [0, .09, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.cyl('cypress', .09, .1, 2.35, [x * 1.0, .18 + 1.175, z * .62], 12);
  m.box('wood_dark', [2.3, .14, .16], [0, 2.4, .62]); m.box('wood_dark', [2.3, .14, .16], [0, 2.4, -.62]);
  m.box('wood_dark', [.16, .14, 1.3], [-1.0, 2.4, 0]); m.box('wood_dark', [.16, .14, 1.3], [1.0, 2.4, 0]);
  m.roof('bark', { span: 2.1, length: 3.0, rise: .8, thickness: .16, flick: .1 }, [0, 2.46, 0], [0, Math.PI / 2, 0]);
  // Basin: stone block with a real recess and water.
  m.box('stone_dark', [1.2, .12, .62], [0, .24, 0]);
  m.box('stone', [1.1, .5, .12], [0, .55, .25]); m.box('stone', [1.1, .5, .12], [0, .55, -.25]);
  m.box('stone', [.12, .5, .38], [-.49, .55, 0]); m.box('stone', [.12, .5, .38], [.49, .55, 0]);
  m.box('stone', [.9, .2, .4], [0, .4, 0]);
  m.box('water', [.86, .02, .36], [0, .51, 0]);
  m.cyl('gold', .03, .03, .22, [0, .78, -.2], 10); m.cyl('gold', .02, .02, .18, [0, .86, -.12], 10, [Math.PI / 2, 0, 0]);
  for (const x of [-.32, .32]) { m.cyl('cypress', .012, .012, .5, [x, .84, .25], 8, [Math.PI / 2 - .35, 0, 0]); m.cyl('cypress', .055, .045, .06, [x, .8, .02], 12); }
  return m;
}

function offeringBox() {
  const m = new Model('offering_box', palette());
  for (const x of [-1, 1]) m.box('wood_dark', [.1, .12, .78], [x * .6, .06, 0]);
  m.box('cypress', [1.3, .62, .7], [0, .43, 0]);
  m.box('wood_dark', [1.4, .06, .8], [0, .77, 0], [0, 0, 0]);
  for (let i = 0; i < 9; i++) m.box('cypress', [1.3, .06, .045], [0, .83, -.3 + i * .075]);
  m.box('wood_dark', [1.3, .05, .06], [0, .83, -.34]); m.box('wood_dark', [1.3, .05, .06], [0, .83, .34]);
  m.box('wood_dark', [.06, .05, .66], [-.65, .83, 0]); m.box('wood_dark', [.06, .05, .66], [.65, .83, 0]);
  m.box('interior', [1.1, .03, .5], [0, .79, 0]);
  m.box('gold', [.4, .2, .02], [0, .45, .36]); m.box('lacquer', [.34, .14, .02], [0, .45, .37]);
  return m;
}

function votiveRack() {
  const m = new Model('votive_plaque_rack', palette());
  for (const x of [-1, 1]) m.cyl('cypress', .07, .08, 2.1, [x * 1.1, 1.05, 0], 10);
  m.box('wood_dark', [2.5, .1, .14], [0, 2.05, 0]);
  m.roof('bark', { span: .9, length: 2.7, rise: .4, thickness: .1, flick: .06 }, [0, 2.1, 0], [0, Math.PI / 2, 0]);
  for (const y of [.75, 1.4]) m.box('cypress', [2.3, .06, .06], [0, y, 0]);
  const colors = ['cypress', 'plaster', 'vermilion_dark', 'cypress', 'plaster'];
  for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
    const x = -.9 + i * .225, y = row ? 1.12 : 1.75, tilt = (i % 3 - 1) * .05;
    m.box(colors[(i + row) % colors.length], [.2, .17, .015], [x, y - .18, .06 * (i % 2 ? 1 : -1)], [0, tilt, 0]);
    m.cyl('rope', .006, .006, .2, [x, y - .02, 0], 6);
  }
  return m;
}

function amuletOffice() {
  const m = new Model('shrine_amulet_office', palette());
  m.box('stone', [4.8, .3, 3.3], [0, .15, 0]);
  m.box('plaster', [4.4, 2.3, 2.9], [0, 1.45, 0]);
  for (const x of [-2.2, -.7, .7, 2.2]) m.box('wood_dark', [.16, 2.3, .16], [x, 1.45, 1.46]);
  m.box('wood_dark', [4.5, .14, .2], [0, 2.52, 1.46]);
  m.box('interior', [2.4, 1.0, .08], [0, 1.65, 1.46]);
  m.box('cypress', [2.7, .08, .6], [0, 1.15, 1.7]); m.box('wood_dark', [2.7, .8, .08], [0, .75, 1.42]);
  for (let i = 0; i < 4; i++) m.box(i % 2 ? 'vermilion' : 'paper', [.2, .3, .03], [-.8 + i * .52, 1.35, 1.62], [0, 0, .06]);
  m.box('lacquer', [.9, .26, .04], [0, 2.2, 1.55]); m.box('gold', [.7, .06, .045], [0, 2.2, 1.57]);
  m.roof('tile', { span: 5.8, length: 3.9, rise: .95, thickness: .2, flick: .1 }, [0, 2.58, 0]);
  m.prism('plaster', [[-2.3, 0], [2.3, 0], [0, .7]], .1, [0, 2.6, 1.42]);
  return m;
}

export const SHRINE_MODELS = [
  { build: torii, label: '朱塗りの鳥居', description: '朱の丸柱2本、黒い台輪、貫と額束の額、黒く反った笠木と島木を持つ明神鳥居。正面は+Z。', aliases: ['鳥居', 'torii', '朱の鳥居', '神社の門'], family: 'torii', category: 'architecture', tags: ['神社', '和風', '参道', '入口', '門', '境内'] },
  { build: haiden, approach: true, label: '神社の拝殿', description: '石の基壇と木の床、朱の丸柱、白い壁、曲がった瓦屋根の切妻、正面の石段と朱の手すり、注連縄と紙垂を持つ参拝用の建物。正面は+Z。', aliases: ['拝殿', '神社の社殿', 'haiden', '神社の建物', '社殿'], family: 'shrineHall', category: 'architecture', tags: ['神社', '和風', '境内', '参拝'] },
  { build: honden, approach: true, label: '神社の本殿', description: '高い基壇に載った小ぶりな社。朱の柱と白壁、檜皮色の反り屋根、棟の千木と鰹木、正面の階段と朱の高欄。正面は+Z。', aliases: ['本殿', 'honden', '御神殿', 'ほこら', '祠'], family: 'shrineMain', category: 'architecture', tags: ['神社', '和風', '境内', '祭神'] },
  { build: stoneLantern, label: '石灯籠', description: '八角の基礎と竿、中台、火袋に灯る明かり、反った笠と宝珠を持つ春日型の石灯籠。', aliases: ['灯籠', '石灯籠', 'stone lantern', '春日灯籠'], family: 'stoneLantern', category: 'lighting', tags: ['神社', '和風', '参道', '庭園', '寺', '夜'] },
  { build: komainu, pair: true, label: '狛犬', description: '石の台座に座る守護獣。盛り上がった胸、前脚、開いた口、たてがみと巻いた尾を持つ。正面は+Z。左右に1体ずつ向かい合わせて並べる。', aliases: ['狛犬', 'こまいぬ', 'komainu', '獅子', '守護獣'], family: 'komainu', category: 'architecture', tags: ['神社', '和風', '参道', '境内'] },
  { build: purificationPavilion, approach: true, label: '手水舎', description: '4本の柱と反り屋根の下に、実際にくぼんだ石の水盤、水面、竜口の金具、柄杓2本を置いた手水舎。正面は+Z。', aliases: ['手水舎', 'ちょうずや', '手水', 'temizuya'], family: 'temizuya', category: 'architecture', tags: ['神社', '和風', '参道', '水', '境内'] },
  { build: offeringBox, approach: true, label: '賽銭箱', description: '格子の蓋と箱形の木製本体、前面の金枠の札を持つ賽銭箱。拝殿の正面で使う。正面は+Z。', aliases: ['賽銭箱', 'さいせんばこ', 'offering box', 'お賽銭'], family: 'offeringBox', category: 'storage', tags: ['神社', '和風', '拝殿', '寺'] },
  { build: votiveRack, approach: true, label: '絵馬掛け', description: '2本の柱と短い屋根の下に、2段の横木から絵馬の板を吊るした絵馬掛け。正面は+Z。', aliases: ['絵馬掛け', '絵馬', 'ema rack', '絵馬所'], family: 'votiveRack', category: 'fixture', tags: ['神社', '和風', '境内', '願い'] },
  { build: amuletOffice, approach: true, label: '社務所', description: '白壁と木柱、瓦の切妻屋根、正面にお守りを並べた受付窓とカウンターを持つ授与所。正面は+Z。', aliases: ['社務所', '授与所', 'しゃむしょ', 'amulet office', 'お守り売り場'], family: 'shrineOffice', category: 'architecture', tags: ['神社', '和風', '境内', '受付'] },
];
