// World pack 10: three props a bookshop request lacked. The generic open shelf drew empty white rails, so a "second-hand bookshop" did not read as one:
// a tall bookcase full of coloured spines, a low table of stacked and face-up books, and a counter with a till, a lamp and a book pile.
// Own shapes from primitives; no external assets. Front faces +Z (the side people browse or pay from).
import { Model, mat } from './lib.mjs';

const SPINES = ['red', 'blue', 'green', 'ochre', 'cream', 'plum', 'teal', 'brown'];
const SPINE_MATS = { red: mat('#a8352c', .8), blue: mat('#2f5a8f', .8), green: mat('#3c7a4d', .8), ochre: mat('#c9972f', .8), cream: mat('#e6dcc0', .85), plum: mat('#6d3a62', .8), teal: mat('#2f7f86', .8), brown: mat('#6b4528', .85) };

// A row of upright books standing on a shelf board at height y, from x0 to x1 (deterministic thickness, height and colour).
function bookRow(m, x0, x1, y, depth, seed) {
  let x = x0 + .02, k = seed;
  while (x < x1 - .05) {
    k = (k * 7 + 3) % 23;
    const t = .028 + (k % 4) * .011, h = .2 + (k % 5) * .03, d = depth - .06 - (k % 3) * .015;
    if (k % 11 === 0) { x += .07; continue; }   // a gap
    m_box(m, SPINES[k % SPINES.length], [t, h, d], [x + t / 2, y + h / 2, .015]);
    // a pale label band on the spine
    if (k % 3 === 0) m_box(m, 'label', [t + .002, .03, .01], [x + t / 2, y + h * .72, .015 + d / 2 + .003]);
    x += t + .004;
  }
}
let m;
const m_box = (model, material, size, pos, rot) => model.box(material, size, pos, rot);

function bookcase() {
  m = new Model('bookshop_bookcase', { wood: mat('#7a5230', .85), wood2: mat('#5a3b22', .9), label: mat('#f2ecd8', .9), ...SPINE_MATS });
  const W = 1.2, H = 2.1, D = .34;
  for (const s of [-1, 1]) m.box('wood2', [.05, H, D], [s * (W / 2 - .025), H / 2, 0]);
  m.box('wood', [W, H - .1, .02], [0, H / 2 + .02, -D / 2 + .01]);
  m.box('wood2', [W, .08, D], [0, .04, 0]); m.box('wood2', [W + .04, .05, D + .03], [0, H + .025, 0]);
  const shelves = [.1, .52, .94, 1.36, 1.78];
  shelves.forEach((y, i) => {
    m.box('wood', [W - .1, .03, D - .02], [0, y + .015, 0]);
    bookRow(m, -W / 2 + .05, W / 2 - .05, y + .03, D, i * 5 + 2);
  });
  // a pair of books lying flat on the top and one leaning
  m.box('red', [.26, .04, .19], [-.3, H + .07, 0]); m.box('cream', [.24, .035, .18], [-.3, H + .108, 0], [0, .12, 0]);
  m.box('blue', [.03, .24, .17], [.4, H + .17, .02], [0, 0, -.22]);
  return m;
}

function bookTable() {
  m = new Model('bookshop_display_table', { wood: mat('#9a6f43', .85), wood2: mat('#6a4a2c', .9), label: mat('#f2ecd8', .9), ink: mat('#2a2a2e', .8), ...SPINE_MATS });
  const W = 1.5, D = .8, Hh = .78;
  m.box('wood', [W, .05, D], [0, Hh, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood2', [.06, Hh, .06], [sx * (W / 2 - .05), Hh / 2, sz * (D / 2 - .05)]);
  m.box('wood2', [W - .1, .04, .04], [0, .35, D / 2 - .05]); m.box('wood2', [W - .1, .04, .04], [0, .35, -D / 2 + .05]);
  // three stacks of books lying flat, and a row of covers standing face-out on a small rail
  const stack = (x, z, n, base) => { for (let i = 0; i < n; i++) m.box(SPINES[(base + i * 3) % SPINES.length], [.26 - (i % 2) * .03, .045, .19], [x + (i % 3 - 1) * .008, Hh + .025 + .045 * (i + .5), z], [0, (i % 3 - 1) * .07, 0]); };
  stack(-.5, -.12, 6, 0); stack(-.12, -.1, 4, 2); stack(.32, -.14, 7, 5);
  m.box('wood2', [1.3, .03, .05], [0, Hh + .06, D / 2 - .08]);
  for (let k = 0; k < 7; k++) m.box(SPINES[(k * 3 + 1) % SPINES.length], [.14, .2, .02], [-.45 + k * .15, Hh + .17, D / 2 - .1], [-.22, 0, 0]);
  m.box('label', [.3, .12, .015], [.55, Hh + .09, .24], [-.45, 0, 0]); m.box('ink', [.2, .012, .016], [.55, Hh + .105, .245], [-.45, 0, 0]);
  return m;
}

function bookshopCounter() {
  m = new Model('bookshop_counter', { wood: mat('#8a6038', .85), wood2: mat('#5e4126', .9), top: mat('#b58757', .8), steel: mat('#b9c0c6', .35, .8), dark: mat('#26282c', .7), label: mat('#f2ecd8', .9), brass: mat('#c8a24a', .35, .7), shade: mat('#2f6b4f', .6), ...SPINE_MATS });
  const W = 1.6, D = .7, H = .98;
  m.box('wood', [W, H - .05, D - .06], [0, (H - .05) / 2, 0]); m.box('top', [W + .08, .05, D + .1], [0, H - .025, .02]);
  m.box('wood2', [W - .12, .5, .02], [0, .5, D / 2 - .02]);
  // book pile, a till, a green-shaded lamp and a bell
  for (let i = 0; i < 5; i++) m.box(SPINES[(i * 2 + 1) % SPINES.length], [.27 - (i % 2) * .03, .05, .2], [-.52, H + .025 + .05 * i + .025, -.04], [0, (i - 2) * .09, 0]);
  m.box('steel', [.34, .12, .3], [.28, H + .06, -.04]); m.box('dark', [.26, .06, .02], [.28, H + .14, .1], [-.5, 0, 0]); m.box('label', [.1, .05, .02], [.28, H + .1, .12]);
  m.cyl('brass', .03, .05, .02, [-.1, H + .01, -.14], 12); m.cyl('brass', .012, .012, .34, [-.1, H + .19, -.14], 8);
  m.cyl('shade', .04, .13, .12, [-.1, H + .4, -.14], 14);
  m.cyl('brass', .05, .05, .025, [.62, H + .0125, .1], 14); m.sphere('brass', .03, [.62, H + .045, .1]);
  return m;
}

export const WORLD10_MODELS = [
  { build: bookcase, role: 'prop', label: '背表紙を並べた本棚', description: '木の背の高い本棚の五段に、赤・青・緑・黄土・紺・茶などの背表紙の本をぎっしり並べ、天板に数冊を載せた、本屋・図書室・書斎の本棚。本の背が見える正面は+Z。', aliases: ['本の詰まった本棚', '書店の本棚', '古本屋の本棚', 'ブックケース', '図書室の本棚', 'bookcase', 'bookshelf full of books'], family: 'bookshop-bookcase', category: 'storage', tags: ['本', '本屋', '古本屋', '書店', '図書館', '図書室', '書斎', '読書', '店', '室内'], sampleRequests: ['小さな古本屋の入口から本棚が並ぶ通路を進む', '図書室の壁際に本がぎっしり詰まった本棚'] },
  { build: bookTable, role: 'prop', label: '古書を積んだ平台', description: '木の低い平台に、平積みの本の山を三つと、表紙を見せて立てた本の列、値札を置いた、本屋の店先や通路の台。本の見える正面は+Z。', aliases: ['平台', '古書の平台', '本の平積み台', '本の陳列台', '書店の台', '書籍ワゴン', 'book display table', 'book table'], family: 'bookshop-display-table', category: 'furniture', tags: ['本', '本屋', '古本屋', '書店', '陳列', '店', '室内', '読書'], sampleRequests: ['古本屋の通路の途中に平積みの台がある', '店先に本を積んだ台を置く'] },
  { build: bookshopCounter, role: 'prop', label: '帳場の本屋カウンター', description: '木の会計台に、本の山・金属のレジ・緑の笠のランプ・呼び鈴を載せた、本屋の帳場。お客が向かう正面は+Z。', aliases: ['帳場', '本屋のカウンター', '古本屋の帳場', '書店のレジカウンター', 'bookshop counter', 'book store counter'], family: 'bookshop-counter', category: 'furniture', tags: ['本', '本屋', '古本屋', '書店', '帳場', '会計', 'レジ', '店', '室内'], sampleRequests: ['古本屋の奥に帳場がある', '本屋の入口から奥の会計カウンターまで歩く'] },
];
