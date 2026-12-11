// Code-built modules, using the existing kit and finishes. Every module runs
// along +x, starts at height zero, and has a full entry/exit landing.
const floor = (k, t, x, y, z, w, d, color = t.path) => k.floor([x, y - .2, z], [w, .4, d], color);
const ends = (k, t, len, rise = 0) => { floor(k, t, 1.25, 0, 0, 2.5, 4, t.plaza); floor(k, t, len - 1.25, rise, 0, 2.5, 4, t.plaza); };
export const EXTRA_MODULES = {
  stagger: { name: '左右交互の足場', words: ['左右交互', '交互の足場', '千鳥の足場'], len: 13, rise: .6, level: 2, build(k, { theme: t }) {
    ends(k, t, 13, .6);
    for (let i = 0; i < 3; i++) floor(k, t, 4 + i * 2.5, .2 * (i + 1), i % 2 ? .7 : -.7, 2, 2.6, t.accent[i % t.accent.length]);
  } },
  drums: { name: '丸太の踏み台', words: ['丸太の踏み台', '切り株', '丸太を跳'], len: 13, rise: .6, level: 1, build(k, { theme: t }) {
    ends(k, t, 13, .6);
    for (let i = 0; i < 3; i++) { const x = 4 + i * 2.5, h = .2 * (i + 1); k.cyl([x, h - .45, 0], [2.1, .9, 2.1], t.wood, { seg: 12 }); k.collider([x, h - .2, 0], [1.9, .4, 1.9], true); }
  } },
  hurdles: { name: '低いハードル', words: ['ハードル', '低い障害'], len: 14, rise: 0, level: 2, build(k, { theme: t }) {
    floor(k, t, 7, 0, 0, 14, 4);
    for (const x of [4, 8, 11.5]) { floor(k, t, x, .8, 0, .8, 3.6, t.accent[0]); for (const z of [-1.5, 1.5]) k.box([x, .3, z], [.25, .6, .25], t.metal); }
  } },
  slalom: { name: '柱をぬう道', words: ['柱をぬう', 'スラローム', '柱の間を'], len: 14, rise: 0, level: 2, build(k, { theme: t }) {
    floor(k, t, 7, 0, 0, 14, 6);
    for (let i = 0; i < 3; i++) k.solid([4 + i * 3.2, 1.4, i % 2 ? .85 : -.85], [1, 2.8, 2.2], t.wall[i % t.wall.length]);
  } },
  twinbeam: { name: '二本の並行平均台', words: ['二本の平均台', '並行平均台', '2本の平均台'], len: 14, rise: 0, level: 2, build(k, { theme: t }) {
    ends(k, t, 14);
    for (const z of [-1, 1]) floor(k, t, 7, 0, z, 10, 1.6, t.wood);
    for (const x of [4, 10]) floor(k, t, x, 0, 0, 1, 3, t.wood);
  } },
  broadjump: { name: '大きな島を跳ぶ', words: ['大きな飛び石', '幅広い足場', '大きな足場'], len: 14, rise: .6, level: 1, build(k, { theme: t }) {
    ends(k, t, 14, .6);
    floor(k, t, 5, .3, 0, 2.6, 4, t.grass); floor(k, t, 9, .6, 0, 2.6, 4, t.grass);
  } },
  crateclimb: { name: '木箱の階段', words: ['木箱の階段', '箱を足場', '木箱を登'], len: 13, rise: 1.2, level: 2, build(k, { theme: t }) {
    ends(k, t, 13, 1.2);
    for (let i = 0; i < 3; i++) { const x = 4 + i * 2.5, h = .4 * (i + 1); floor(k, t, x, h, 0, 2.2, 3, t.wood); for (const z of [-1.45, 1.45]) k.box([x, h - .12, z], [2.2, .12, .08], t.trim); }
  } },
  archway: { name: 'アーチをくぐる道', words: ['アーチをくぐ', '門をくぐ', '連続する門'], len: 14, rise: 0, level: 1, build(k, { theme: t }) {
    floor(k, t, 7, 0, 0, 14, 3.2);
    for (const x of [4, 8, 12]) { for (const z of [-1.8, 1.8]) k.solid([x, 1.7, z], [.5, 3.4, .5], t.wall[0]); k.box([x, 3.45, 0], [.7, .4, 4.1], t.trim); }
  } },
  splitdeck: { name: '二手に分かれる足場', words: ['二手の足場', '二股の足場', '分かれる足場'], len: 14, rise: 0, level: 2, build(k, { theme: t }) {
    ends(k, t, 14);
    for (const z of [-1.5, 1.5]) floor(k, t, 7, 0, z, 10, 1.8, t.accent[z < 0 ? 0 : 1] || t.path);
  } },
  terraces: { name: '幅の変わる石段', words: ['幅の変わる石段', '低い石段', '段々の足場'], len: 13, rise: 1.2, level: 1, build(k, { theme: t }) {
    ends(k, t, 13, 1.2);
    for (let i = 0; i < 5; i++) floor(k, t, 3.2 + i * 1.7, .24 * (i + 1), 0, 1.8, i % 2 ? 2.4 : 4, t.path);
  } },
  zigbeam: { name: '折れ曲がる平均台', words: ['折れ曲がる平均台', '折れた平均台'], len: 14, rise: 0, level: 2, build(k, { theme: t }) {
    ends(k, t, 14);
    floor(k, t, 4, 0, 0, 4, 1.8, t.wood); floor(k, t, 6, 0, .8, 1.8, 2.8, t.wood);
    floor(k, t, 8, 0, 1.6, 4.8, 1.8, t.wood); floor(k, t, 10, 0, .8, 1.8, 2.8, t.wood); floor(k, t, 11.5, 0, 0, 3, 1.8, t.wood);
  } },
  rest: { name: '休憩の広場', words: ['休憩の広場', '休める広場', '休憩所'], len: 10, rise: 0, level: 0, build(k, { theme: t }) {
    floor(k, t, 5, 0, 0, 10, 6, t.plaza);
    for (const z of [-2.3, 2.3]) { k.box([5, .5, z], [3, .18, .6], t.wood); k.box([5, .95, z * 1.08], [3, .9, .12], t.wood); for (const x of [4, 6]) k.box([x, .2, z], [.2, .4, .5], t.metal); }
  } },
};
