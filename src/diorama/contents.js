// Contents (中身, 2026-11-15): what the request puts *in* the stage, beyond the mode / world / type / numbers:
//   centerpiece  the one big piece the stage is about (風車・教会・観覧車・校舎・時計塔 ...): a landmark kind
//   scenery      things around it (花畑・桜並木・池・木箱・コンテナ・本棚 ...): an item and how many
//   rooms        room kinds and counts for the types made of rooms (教室×3・病室たくさん・寝室 ...), and the one big
//                room (hall: 体育館・待合室)
// The AI returns them in the same blueprint call (ai.js, `contents` field); without the AI the local reading below takes
// the plain words. Never coordinates: where things go is decided here and kept only if every check still passes.
import { TAGS } from './tags.js';
import { outdoorShapeRemainder } from './outdoorShapes.js';
import { INDOOR_ROOMS, INDOOR_STYLES, INDOOR_BUILDINGS, INDOOR_HALL_IDS, indoorBuildingRequest, indoorBuildingWord, indoorRoomKind, indoorBuildingKind, indoorRoomWords } from './indoorCatalog.js';
import { BUILDING_KIND_IDS, BUILDING_KIND_NAMES } from './buildingRules.js';
import { createStage, stageToObjects } from './stage.js';
import { createRng, hashString } from './rng.js';
import { analyzeStage } from './validate.js';
import { createSpatialWorld } from '../core/spatialGeometry.js';
import { stageTags } from './tags.js';
import { landmark, tree, lamp, bench, planter, crate, barrel, marketStall, rockLump, banner, building } from './kit.js';
import { flowerField, pond, containers, bookshelf, deskSet, bed } from './kitMore.js';
import { shade } from './kit.js';
import { pirateShipFoot, linerShipFoot, rocketPadFoot, cowPaddock, windTurbine, dinosaurFoot, graveyard, lanternWalk, toriiRow, fountainPlaza, treasureHoard, snowman, lanternLane, snowmanSquare, railYard, fishGarden, drawbridgeGate, constructionSite, caveMouth } from './kitExpand.js';
import { ruinColumns, templeFoot, lighthouseFoot, candyHouseFoot, tent, campfire, oasis, bambooClump, sunflowerPatch, animalPen, aquariumTank, playgroundYard } from './kitExpand.js';
import { torii, stoneLantern, train, slide, swing, jungleGym, seesaw, coaster, tieredFountain, statueFountain, fishSchool, treasureChest, parkedCar } from './kitParts.js';

// ---- the menus ----
// centre pieces: the kit's landmark kinds (kit.js landmark()); the first four are the room and object work's
export const CENTERPIECES = ['windmill', 'church', 'ferris_wheel', 'school', 'clocktower', 'pagoda', 'keep', 'pyramid', 'dome', 'giant_tree', 'cake', 'turbine', 'reactor', 'forge', 'skyscraper', 'manor', 'bathhouse', 'shrine', 'station', 'carousel', 'temple', 'lighthouse', 'candy_house', 'pirate_ship', 'liner', 'rocket', 'dinosaur'];
// short names for piece labels (「奥の風車」)
export const CENTERPIECE_NAMES = { windmill: '風車', church: '教会', ferris_wheel: '観覧車', school: '校舎', clocktower: '時計塔', pagoda: '五重塔', keep: '城', pyramid: 'ピラミッド', dome: 'ドームの建物', giant_tree: '大樹', cake: '大きなケーキ', turbine: 'タービンの塔', reactor: '反応炉の塔', forge: '鍛冶場の炉', skyscraper: '高層ビル', manor: '洋館', bathhouse: '湯屋', shrine: '神社', station: '駅', carousel: 'メリーゴーランド', temple: '寺', lighthouse: '灯台', candy_house: 'お菓子の家', pirate_ship: '海賊船', liner: '客船', rocket: 'ロケットの発射台', dinosaur: '恐竜の化石' };

const fountain = (k, theme) => {
  k.cyl([0, 0.35, 0], [3.6, 0.7, 3.6], theme.trim, { seg: 20 });
  k.cyl([0, 0.64, 0], [3.1, 0.1, 3.1], theme.water, { seg: 20, m: 'water' });
  k.cyl([0, 1.2, 0], [0.5, 1.6, 0.5], theme.trim, { seg: 10 });
  k.cyl([0, 2.0, 0], [1.4, 0.2, 1.4], theme.trim, { seg: 14 });
  k.part('sphere', [0, 2.4, 0], [0.7, 0.7, 0.7], theme.water, { m: 'water' });
  k.collider([0, 0.45, 0], [3.0, 0.9, 3.0], false);
  k.tags?.add('fountain');
};
// item -> { tag, label, foot [w, d] (the floor it needs, metres), n (how many when the request does not say), build }
export const SCENERY = {
  tree: { label: '木', foot: [2.4, 2.4], n: 6, build: (k, t, r) => tree(k, t, r) },
  sakura: { label: '桜の木', foot: [2.6, 2.6], n: 6, build: (k, t, r) => tree(k, t, r, 'sakura') },
  maple: { label: '紅葉の木', foot: [2.6, 2.6], n: 6, build: (k, t, r) => tree(k, t, r, 'maple') },
  pine: { label: '針葉樹', foot: [2.6, 2.6], n: 6, build: (k, t, r) => tree(k, t, r, 'pine') },
  palm: { label: 'ヤシの木', foot: [2.6, 2.6], n: 6, build: (k, t, r) => tree(k, t, r, 'palm') },
  flower_field: { label: '花畑', foot: [5.2, 3.8], n: 3, build: (k, t, r) => flowerField(k, t, r) },
  planter: { label: '花壇', foot: [2.4, 1.3], n: 4, build: (k, t, r) => { planter(k, t, r, 2.2, 1.1); k.tags?.add('planter'); k.tags?.add('garden'); } },
  // one pond large enough to read as the park's pond (a 6 m pond was a dot in the overview); the old size where it cannot fit
  pond: { label: '池', foot: [10.2, 10.2], n: 1, build: (k, t, r) => pond(k, t, r, 4.6), small: { foot: [6.2, 6.2], build: (k, t, r) => pond(k, t, r) } },
  fountain: { label: '噴水', foot: [4, 4], n: 1, build: (k, t) => fountain(k, t) },
  bench: { label: 'ベンチ', foot: [2, 1.2], n: 4, build: (k, t) => bench(k, t) },
  lamp: { label: '街灯', foot: [1, 1], n: 5, build: (k, t) => lamp(k, t, t.lamp === 'wall' ? 'post' : t.lamp === 'lantern' ? 'post' : t.lamp) },
  lantern: { label: '提灯・灯籠', foot: [1, 1], n: 5, build: (k, t) => lamp(k, t, 'lantern') },
  flag: { label: '旗', foot: [1, 1], n: 4, build: (k, t, r) => { banner(k, r.pick(t.accent)); k.tags?.add('flag'); } },
  // a stack (two by two and one on top) reads as 「積まれた木箱」 from the overview; three single crates did not
  crate: { label: '木箱', foot: [2.8, 2.8], n: 3, build: (k, t, r) => { for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) k.at(x, 0, z, r.range(-0.15, 0.15), kk => crate(kk, t, r, 1.2)); k.at(0, 1.2, 0, 0.4, kk => crate(kk, t, r, 1.1)); } },
  barrel: { label: '樽', foot: [2, 1.4], n: 3, build: (k, t, r) => { barrel(k, t, r); k.at(0.9, 0, 0.3, 0, kk => barrel(kk, t, r)); } },
  market: { label: '屋台', foot: [3.6, 3], n: 3, build: (k, t, r) => marketStall(k, t, r) },
  rock: { label: '岩', foot: [3, 2.8], n: 5, build: (k, t, r) => { rockLump(k, t, r, r.range(2, 2.8), r.range(1.2, 2.2), r.range(1.8, 2.6)); k.tags?.add('rock'); } },
  container: { label: 'コンテナ', foot: [6.4, 5.4], n: 3, build: (k, t, r) => containers(k, t, r) },
  bookshelf: { label: '本棚', foot: [2.2, 0.8], n: 6, build: (k, t) => bookshelf(k, t) },
  furniture: { label: '机と椅子', foot: [1.6, 2], n: 6, build: (k, t) => deskSet(k, t) },
  bed: { label: 'ベッド', foot: [1.4, 2.3], n: 4, build: (k, t) => bed(k, t) },
  // stage 2 (2026-11-16): the new worlds' small things (themes.js ambient) and what a request may name
  balloon: { label: '風船', foot: [1.4, 1.4], n: 5, build: (k, t, r) => { k.box([0, 0.15, 0], [0.5, 0.3, 0.5], t.metal); for (let i = 0; i < 3; i++) { const a = i * 2.1, c = r.pick(t.accent); k.cyl([Math.cos(a) * 0.25, 1.6, Math.sin(a) * 0.25], [0.02, 2.8, 0.02], '#f4f4f4'); k.part('sphere', [Math.cos(a) * 0.35, 3.2 + i * 0.25, Math.sin(a) * 0.35], [0.7, 0.85, 0.7], c); } k.collider([0, 0.5, 0], [0.5, 1, 0.5], false); k.tags?.add('balloon'); } },
  bars: { label: '鉄棒', foot: [4.4, 1.6], n: 1, build: (k, t) => { for (const [x, h] of [[-1.6, 1.1], [0, 1.4], [1.6, 1.7]]) { k.cyl([x - 0.7, h / 2, 0], [0.12, h, 0.12], t.metal); k.cyl([x + 0.7, h / 2, 0], [0.12, h, 0.12], t.metal); k.cyl([x, h - 0.05, 0], [0.07, 1.4, 0.07], t.accent[0], { rz: Math.PI / 2 }); } k.collider([0, 0.8, 0], [4.2, 1.6, 0.3], false); k.tags?.add('bars'); } },
  coral: { label: 'サンゴ', foot: [2.6, 2.6], n: 6, build: (k, t, r) => tree(k, t, r, 'coral') },
  kelp: { label: '海藻', foot: [2, 2], n: 6, build: (k, t, r) => tree(k, t, r, 'kelp') },
  bubbles: { label: '泡', foot: [1.2, 1.2], n: 5, build: (k, t, r) => { for (let i = 0; i < 6; i++) k.part('sphere', [r.range(-0.3, 0.3), 1 + i * 0.9 + r.range(0, 0.4), r.range(-0.3, 0.3)], [0.3 + i * 0.06, 0.3 + i * 0.06, 0.3 + i * 0.06], '#d8ffff', { m: 'glass', shadow: false }); k.cyl([0, 0.1, 0], [0.8, 0.2, 0.8], shade(t.ground, 0.85), { seg: 10 }); k.tags?.add('bubbles'); } },
  neon_sign: { label: 'ネオンの看板', foot: [2.2, 1], n: 4, build: (k, t, r) => { k.cyl([0, 1.6, 0], [0.16, 3.2, 0.16], t.metal); const c = r.pick(t.accent); k.box([0, 3.3, 0], [2.0, 1.1, 0.16], shade(c, 0.35)); k.box([0, 3.3, 0.1], [1.7, 0.18, 0.04], c, { m: 'glow' }); k.box([0, 3.6, 0.1], [1.2, 0.14, 0.04], r.pick(t.accent), { m: 'glow' }); k.box([0, 3.0, 0.1], [1.4, 0.14, 0.04], c, { m: 'glow' }); k.collider([0, 1.6, 0], [0.4, 3.2, 0.4], false); k.tags?.add('neon_sign'); } },
  grave: { label: '墓', foot: [1.6, 1.4], n: 6, build: (k, t, r) => { const c = r.pick(['#8a8a90', '#7a7a80', '#9a9890']); if (r.chance(0.5)) { k.solid([0, 0.55, 0], [0.8, 1.1, 0.22], c); k.part('cyl', [0, 1.1, 0], [0.8, 0.22, 0.8], c, { rx: Math.PI / 2, seg: 12 }); } else { k.solid([0, 0.7, 0], [0.18, 1.4, 0.18], c); k.box([0, 1.0, 0], [0.8, 0.16, 0.16], c); } k.box([0, 0.04, 0.5], [0.9, 0.08, 1.0], shade(t.grass, 0.8)); k.tags?.add('grave'); } },
  pumpkin: { label: 'かぼちゃ', foot: [1.2, 1.2], n: 5, build: (k, t, r) => { const s = r.range(0.7, 1.1); k.part('sphere', [0, 0.38 * s, 0], [0.95 * s, 0.7 * s, 0.95 * s], '#e87a1a'); for (let i = 0; i < 4; i++) k.part('sphere', [0, 0.38 * s, 0], [0.55 * s, 0.72 * s, 0.98 * s], shade('#e87a1a', 0.85), { ry: i * Math.PI / 4 }); k.cyl([0, 0.82 * s, 0], [0.1, 0.25, 0.1], '#4a6a2a'); if (t.mood === 'night') k.box([0, 0.42 * s, 0.46 * s], [0.4 * s, 0.14 * s, 0.04], '#ffd060', { m: 'glow' }); k.collider([0, 0.35, 0], [0.9 * s, 0.7, 0.9 * s], false); k.tags?.add('pumpkin'); } },
  // (2026-11-16, docs chapter 41) a hiding nook for a shooter asked to hide in: a booth of head-high boards on three
  // sides, open on one (a player inside is out of sight of nearly all the ground round it)
  hideout: { label: '物陰（隠れ場所）', foot: [3.2, 3.2], n: 8, build: (k, t, r) => { const c = r.pick([shade(t.wood, 0.8), t.wallDark, shade(t.wall[0], 0.8)]); for (const [p, s2] of [[[-1.1, 1.2, 0], [0.25, 2.4, 2.45]], [[0.05, 1.2, -1.1], [2.05, 2.4, 0.25]], [[0.05, 1.2, 1.1], [2.05, 2.4, 0.25]]]) { k.solid(p, s2, c); k.box([p[0], 2.45, p[2]], [s2[0] + 0.1, 0.1, s2[2] + 0.1], t.trim); } k.tags?.add('hiding_spot'); k.tags?.add('cover'); } },
  // stage 5 (2026-11-16): what fills the new ground of a map spread larger (generate.js fillSpread)
  house: { label: '家', foot: [6.6, 6.2], n: 4, build: (k, t, r) => building(k, t, r, { w: r.pick([4.4, 5, 5.4]), d: r.pick([4.4, 5]), floors: r.pick([1, 2, 2, 3]), awning: r.chance(0.3) }) },
  // stage 3 (2026-11-16, kitParts.js)
  torii: { label: '鳥居', foot: [5.4, 1.6], n: 2, build: (k, t) => torii(k, t, 3.4) },
  stone_lantern: { label: '石灯籠', foot: [1.4, 1.4], n: 6, build: (k, t) => stoneLantern(k, t) },
  train: { label: '電車', foot: [16.4, 3.4], n: 1, build: (k, t, r) => train(k, t, r), small: { foot: [9.2, 3.4], build: (k, t, r) => train(k, t, r, 1) } },
  slide: { label: 'すべり台', foot: [5, 1.8], n: 1, build: (k, t, r) => slide(k, t, r) },
  swing: { label: 'ブランコ', foot: [4.6, 2.4], n: 1, build: (k, t, r) => swing(k, t, r) },
  jungle_gym: { label: 'ジャングルジム', foot: [4.6, 3.8], n: 1, build: (k, t, r) => jungleGym(k, t, r) },
  seesaw: { label: 'シーソー', foot: [4, 1.2], n: 1, build: (k, t, r) => seesaw(k, t, r) },
  coaster: { label: 'ジェットコースター', foot: [12.4, 6.2], n: 1, build: (k, t, r) => coaster(k, t, r), small: { foot: [9.6, 5], build: (k, t, r) => coaster(k, t, r, 0.78) } },
  tiered_fountain: { label: '三段の噴水', foot: [5.6, 5.6], n: 1, build: (k, t) => tieredFountain(k, t) },
  statue_fountain: { label: '像のある噴水', foot: [4.8, 4.8], n: 1, build: (k, t) => statueFountain(k, t) },
  fish: { label: '魚の群れ', foot: [3.6, 2.8], n: 5, build: (k, t, r) => fishSchool(k, t, r) },
  treasure: { label: '宝箱', foot: [1.6, 1.4], n: 2, build: (k, t) => treasureChest(k, t) },
  car: { label: '車', foot: [4.4, 2.2], n: 4, build: (k, t, r) => parkedCar(k, t, r) },
  // round 1 of widening (2026-11-17, kitExpand.js): the broken columns of a ruin (the sea floor's sunken temple, a desert)
  ruins: { label: '遺跡の柱', foot: [4.6, 3.6], n: 4, build: (k, t, r) => ruinColumns(k, t, r) },
  willow: { label: '柳の木', foot: [3.2, 3.2], n: 6, build: (k, t, r) => tree(k, t, r, 'willow') },
  tent: { label: 'テント', foot: [3.6, 3.4], n: 6, build: (k, t, r) => tent(k, t, r) },
  campfire: { label: 'たき火', foot: [3.4, 3.4], n: 1, build: (k, t, r) => campfire(k, t, r) },
  // round 2 (2026-11-17): a bamboo grove, sunflowers, zoo enclosures, an aquarium tank, a whole playground in one sand yard
  bamboo: { label: '竹林', foot: [3.2, 3.2], n: 6, build: (k, t, r) => bambooClump(k, t, r) },
  sunflower: { label: 'ひまわり畑', foot: [5.4, 4.0], n: 3, build: (k, t, r) => sunflowerPatch(k, t, r) },
  animal: { label: '動物の囲い', foot: [7.8, 6.8], n: 5, build: (k, t, r) => animalPen(k, t, r), small: { foot: [5.8, 5.2], build: (k, t, r) => animalPen(k, t, r, 0.72) } },
  aquarium: { label: '水族館の水槽', foot: [8.4, 6.2], n: 2, build: (k, t, r) => aquariumTank(k, t, r), small: { foot: [4.6, 4.8], build: (k, t, r) => aquariumTank(k, t, r, 0.45) } },
  playground: { label: '公園の遊び場', foot: [13.2, 10.4], n: 1, build: (k, t, r) => playgroundYard(k, t, r, PLAY_SET.map(id => SCENERY[id].build)) },
  // round 3 (2026-11-17)
  cow: { label: '牛の牧場', foot: [9, 7], n: 3, build: k => cowPaddock(k) },
  wind_turbine: { label: '風力発電の風車', foot: [3, 3], n: 5, build: (k, t, r) => windTurbine(k, t, r) },
  // round 4 (2026-11-17)
  snowman: { label: '雪だるま', foot: [1.8, 1.8], n: 5, build: (k, t, r) => snowman(k, t, r) },
  drawbridge: { label: '跳ね橋の城門', foot: [8.2, 6.8], n: 1, build: (k, t) => drawbridgeGate(k, t) },
  construction: { label: '工事現場', foot: [10.2, 8.2], n: 1, build: k => constructionSite(k) },
  cave: { label: '洞窟の入口', foot: [10.6, 5.2], n: 1, build: (k, t, r) => caveMouth(k, t, r), small:{foot:[7,3.6],build:(k,t,r)=>caveMouth(k,t,r,.65)} },
  oasis: { label: 'オアシス', foot: [12.4, 12.4], n: 1, build: (k, t, r) => oasis(k, t, r), small: { foot: [6.8, 6.8], build: (k, t, r) => oasis(k, t, r, 0.55) } },
  steam: { label: '湯けむり', foot: [2.6, 2.6], n: 4, build: (k, t, r) => { k.cyl([0, 0.2, 0], [2.4, 0.4, 2.4], shade(t.rock[0], 0.9), { seg: 14 }); k.cyl([0, 0.38, 0], [2.0, 0.06, 2.0], t.water, { seg: 14, m: 'water' }); for (let i = 0; i < 5; i++) k.part('sphere', [r.range(-0.4, 0.4), 1.0 + i * 0.75, r.range(-0.4, 0.4)], [0.9 + i * 0.3, 0.6 + i * 0.15, 0.9 + i * 0.3], '#f6f4f0', { shadow: false }); k.collider([0, 0.3, 0], [2.0, 0.6, 2.0], false); k.tags?.add('steam'); } },
};
export const SCENERY_IDS = Object.keys(SCENERY);
// (round 4, 2026-11-17) small things asked without a number are built as one place on a ground patch (a graveyard, an
// approach of lanterns, a row of torii, a fountain plaza, a treasure hoard), so they read from the overview; where
// the patch does not fit they are placed one by one as before
const PLACE_SETS = {
  grave: { label: '墓地', foot: [10.6, 8.6], build: (k, t, r) => graveyard(k, t, r, SCENERY.grave.build), small: { foot: [7.6, 6.6], build: (k, t, r) => graveyard(k, t, r, SCENERY.grave.build, true) } },
  train: { label: '線路と電車', foot: [18.2, 5.8], build: (k, t, r) => railYard(k, t, r, SCENERY.train.build) },
  fish: { label: '魚の群れとサンゴ', foot: [9, 7], build: (k, t, r) => fishGarden(k, t, r, SCENERY.fish.build) },
  stone_lantern: { label: '石灯籠の参道', foot: [14.6, 5.2], build: (k, t, r) => lanternWalk(k, t, r, SCENERY.stone_lantern.build), small: { foot: [9.6, 5.2], build: (k, t, r) => lanternWalk(k, t, r, SCENERY.stone_lantern.build, 4) } },
  torii: { label: '鳥居の並ぶ参道', foot: [6.0, 16.2], build: (k, t, r) => toriiRow(k, t, r, (kk, tt) => SCENERY.torii.build(kk, tt)), small: { foot: [6.0, 8.6], build: (k, t, r) => toriiRow(k, t, r, (kk, tt) => SCENERY.torii.build(kk, tt), 4) } },
  lantern: { label: '提灯の並ぶ小道', foot: [12.6, 5.0], build: (k, t, r) => lanternLane(k, t, r, SCENERY.lantern.build) },
  snowman: { label: '雪だるまの広場', foot: [8.6, 7.0], build: (k, t, r) => snowmanSquare(k, t, r, SCENERY.snowman.build) },
  fountain: { label: '噴水の広場', foot: [11, 11], build: (k, t, r) => fountainPlaza(k, t, r, SCENERY.fountain.build), small: { foot: [7.6, 7.6], build: (k, t, r) => fountainPlaza(k, t, r, SCENERY.fountain.build, 0.7) } },
  tiered_fountain: { label: '噴水の広場', foot: [11, 11], build: (k, t, r) => fountainPlaza(k, t, r, SCENERY.tiered_fountain.build) },
  statue_fountain: { label: '噴水の広場', foot: [11, 11], build: (k, t, r) => fountainPlaza(k, t, r, SCENERY.statue_fountain.build) },
  treasure: { label: '宝の山', foot: [9.0, 7.0], build: (k, t, r) => treasureHoard(k, t, r, SCENERY.treasure.build), small: { foot: [6.6, 5.6], build: (k, t, r) => treasureHoard(k, t, r, SCENERY.treasure.build, 0.72) } },
};
// (round 2, 2026-11-17) playground things: two or more asked (or 「砂場」「遊具」) are built together in one sand yard,
// the asked ones first, so the playground reads as a place in the overview (one slide alone was 0.2 % of the island)
const PLAY_SET = ['slide', 'swing', 'jungle_gym', 'seesaw'];
const PLAY_THINGS = new Set([...PLAY_SET, 'bars']);
const MAX_PER_ITEM = 10, MAX_ITEMS = 5;
// (2026-12-22, docs chapter 94) things that may stand inside a building's rooms (a box, a shelf, a bed); everything else
// (trees, lamps, flower beds, benches, houses, play things ...) stays outside the walls of an indoor stage's building
const INDOOR_OK = new Set(['crate', 'barrel', 'bookshelf', 'furniture', 'bed', 'balloon', 'treasure', 'aquarium', 'neon_sign', 'hideout', 'fish']);
// things that make a surface (a grove, a field, a yard of containers): when the request gives no number they are placed
// until they cover AREA_SHARE of the island (prominence.js measures the same share), up to MAX_AREA_N copies
const AREA_ITEMS = new Set(['tree', 'sakura', 'maple', 'pine', 'palm', 'willow', 'bamboo', 'sunflower', 'flower_field', 'planter', 'rock', 'container', 'market', 'crate', 'barrel', 'coral', 'kelp', 'grave', 'car', 'stone_lantern']);
const AREA_SHARE = 0.05, MAX_AREA_N = 14;

// room kinds for the types made of rooms (plans/fpsMore.js planIndoor); `furniture` is what stands along its walls,
// `mark` the one piece only that kind has (placed first in a room the request named, so the kinds read apart)
export const ROOM_KINDS = {
  ...INDOOR_ROOMS,
  room: { name: '部屋', furniture: ['desk', 'shelf', 'crate', 'desk', 'locker'] },
  office: { name: '事務室', furniture: ['desk', 'desk', 'shelf', 'locker'], mark: 'cabinet' },
  meeting_room: { name: '会議室', furniture: ['table', 'table', 'shelf'], mark: 'meeting' },
  classroom: { name: '教室', furniture: ['desk', 'desk', 'desk', 'board'], mark: 'board' },
  ward: { name: '病室', furniture: ['bed', 'bed', 'locker'], mark: 'medbed' },
  bedroom: { name: '寝室', furniture: ['bed', 'shelf', 'locker'], mark: 'wardrobe' },
  kitchen: { name: '台所', furniture: ['counter', 'counter', 'shelf'], mark: 'stove' },
  study: { name: '書斎', furniture: ['bookshelf', 'bookshelf', 'desk'], mark: 'armchair' },
  library: { name: '図書室', furniture: ['bookshelf', 'bookshelf', 'bookshelf', 'desk'], mark: 'readtable' },
  lab: { name: '研究室', furniture: ['desk', 'counter', 'shelf', 'locker'], mark: 'labbench' },
  storeroom: { name: '倉庫', furniture: ['crate', 'crate', 'shelf'], mark: 'pallet' },
  machine_room: { name: '機械室', furniture: ['locker', 'crate', 'counter'], mark: 'pipes' },
  archive: { name: '資料室', furniture: ['shelf', 'shelf', 'bookshelf'], mark: 'drawers' },
  lounge: { name: '休憩室', furniture: ['sofa', 'table', 'shelf'], mark: 'sofa' },
  locker_room: { name: '更衣室', furniture: ['locker', 'locker', 'locker'], mark: 'bench' },
  electric_room: { name: '電気室', furniture: ['locker', 'locker', 'crate'], mark: 'panel' },
  // (round 2 of widening, 2026-11-17) a castle's dungeon cell
  cell: { name: '牢屋', furniture: ['crate', 'shelf', 'crate'], mark: 'pallet' },
  tank_room: { name: '水槽の部屋', furniture: ['tank', 'tank', 'tank'], mark: 'tank' },
  // (2026-12-01, docs chapter 60) the building sets of floorGraph.js (a house's dining room, a bath, a gallery, a castle's throne room)
  dining: { name: '食堂', furniture: ['table', 'table', 'shelf'], mark: 'meeting' },
  bath: { name: '浴室', furniture: ['bench', 'shelf'], mark: 'bench' },
  gallery: { name: '展示室', furniture: ['shelf', 'table'], mark: 'readtable' },
  throne_room: { name: '玉座の間', furniture: ['bench', 'shelf'], mark: 'armchair' },
  // (2026-12-07, docs chapter 62) the rooms of the shops, churches, shrines and works one walks into in a town
  shop_floor: { name: '売り場', furniture: ['shelf', 'shelf', 'counter'], mark: 'showcase' },
  chapel: { name: '礼拝堂', furniture: ['bench', 'bench'], mark: 'altar' },
  sanctum: { name: '本殿', furniture: ['shelf'], mark: 'altar' },
  workshop: { name: '作業場', furniture: ['counter', 'crate', 'locker'], mark: 'machine' },
};
// each room kind's own floor (a rug or flooring laid over the building's floor, looks only), so rooms read apart
// from above (prominence.js roomDistinction)
export const ROOM_FLOORS = {
  ...Object.fromEntries(Object.keys(INDOOR_ROOMS).map(id=>[id,'#a6aba8'])),
  room: '#b9a58a', office: '#7d8794', meeting_room: '#6f7f99', classroom: '#c79a62', ward: '#cfe3dc', bedroom: '#a8728a',
  kitchen: '#d9d2c2', study: '#7a5236', library: '#8a3f3a', lab: '#e2e7ea', storeroom: '#8f8a7c', machine_room: '#6d7468',
  archive: '#9c8a6a', lounge: '#6f8f6a', locker_room: '#9fb2c0', electric_room: '#7c7f86', cell: '#5e5a52', tank_room: '#2f5a86',
  dining: '#8a5a3a', bath: '#a9c4c8', gallery: '#c9c2b0', throne_room: '#7a2a32',
  shop_floor: '#c9b48e', chapel: '#7d5f45', sanctum: '#b89a62', workshop: '#77786f',
};
// the colours of a building's inside (屋内の内装): walls, the whole floor, the woodwork and the soft colours of the furniture.
// Chosen from the asked rooms and the request's words (interiorFor); a request with neither keeps the world's colours.
export const INTERIORS = {
  ...INDOOR_STYLES,
  hospital: { name: '病院', wall: '#eef2ef', floor: '#d6e4de', trim: '#7fb3a6', wood: '#c9c2b4', metal: '#b8c4cc', accent: ['#7fb3a6', '#a9cfe0'] },
  school: { name: '学校', wall: '#efe6d2', floor: '#c49a66', trim: '#6e8f5e', wood: '#b88a58', metal: '#8c9aa6', accent: ['#4f7a5a', '#d8b25a'] },
  office: { name: 'オフィス', wall: '#e4e6e8', floor: '#8b939c', trim: '#4f6a86', wood: '#9a8268', metal: '#7f8a94', accent: ['#4f6a86', '#c8a050'] },
  mansion: { name: '屋敷', wall: '#d9c7a8', floor: '#6e4a32', trim: '#7a2f2f', wood: '#6b4228', metal: '#a08a5a', accent: ['#8a2f3a', '#c9a24a'] },
  library: { name: '図書館', wall: '#e8dcc4', floor: '#7c5638', trim: '#5a3a28', wood: '#6e4a30', metal: '#8a7a5a', accent: ['#5d7a4a', '#9a3a32'] },
  dungeon: { name: '地下牢', wall: '#7a766c', floor: '#5a564e', trim: '#3a3632', wood: '#5a4030', metal: '#4a4a50', accent: ['#8a6a3a', '#6a2a2a'] },
};
const INTERIOR_WORDS = [['dungeon', /地下牢|牢屋|牢獄|ダンジョン/], ['hospital', /病院|診療所|医院/], ['school', /学校|校舎|教室|体育館/], ['office', /オフィス|会社|社長室|会議室/], ['library', /図書館|図書室/], ['mansion', /屋敷|洋館|館の中|邸宅/]];
const INTERIOR_FROM_ROOMS = { cell: 'dungeon', ward: 'hospital', waiting_room: 'hospital', classroom: 'school', gym: 'school', office: 'office', meeting_room: 'office', bedroom: 'mansion', kitchen: 'mansion', study: 'mansion', library: 'library' };
// the inside's colours apply only to a request that names rooms (or the big room): the words then pick the kind of
// building, else the first asked room that tells it
export function interiorFor(contents, text = '') {
  if(Object.hasOwn(INTERIORS,contents?.interior)) return contents.interior;
  const building = indoorBuildingRequest(text) || indoorBuildingKind(contents?.building);
  if (building) return INDOOR_BUILDINGS[building].style;
  const style = Object.entries(INDOOR_STYLES).find(([,s])=>String(text).includes(s.name));
  if(style) return style[0];
  const asked = [...(contents?.rooms || []).map(r => r.kind), ...(contents?.hall ? [contents.hall] : [])];
  if (!asked.length) return null;
  const w = INTERIOR_WORDS.find(([, re]) => re.test(String(text || '')));
  if (w) return w[0];
  const r = asked.find(k => INTERIOR_FROM_ROOMS[k]);
  return r ? INTERIOR_FROM_ROOMS[r] : null;
}
// the one big room (the indoor types' central hall) can be any room kind, or one of these
export const HALL_KINDS = { ...Object.fromEntries(INDOOR_HALL_IDS.map(id=>[id,INDOOR_ROOMS[id].name])), hall: '中央ホール', gym: '体育館', waiting_room: '待合室', library: '図書室', lounge: '休憩室', meeting_room: '大会議室', classroom: '大教室', kitchen: '食堂', throne_room: '玉座の間' };

// ---- the AI's field ----
// the kinds a room of contents.floorplan may be: the room kinds, the big room and a corridor
const FLOOR_KINDS = [...new Set([...Object.keys(ROOM_KINDS), ...Object.keys(HALL_KINDS), 'corridor'])];
export const CONTENTS_SCHEMA = {
  type: 'object',
  properties: {
    centerpiece: { type: 'string' },
    scenery: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, count: { type: 'integer' } }, required: ['item', 'count'] } },
    rooms: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string' }, count: { type: 'integer' }, name: { type: 'string' } }, required: ['kind', 'count', 'name'] } },
    hall: { type: 'string' },
    // (2026-12-01, docs chapter 60) the rooms of a building's inside and which connect: names and relations only
    floorplan: {
      type: 'object',
      properties: {
        rooms: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string' }, size: { type: 'string', enum: ['small', 'medium', 'large'] }, dead: { type: 'boolean' } }, required: ['name', 'kind', 'size', 'dead'] } },
        links: { type: 'array', items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } }, required: ['from', 'to'] } },
        symmetric: { type: 'boolean' },
      },
      required: ['rooms', 'links', 'symmetric'],
    },
    // (2026-12-07, docs chapter 62) the kind of the building the request is about, and its storeys (0 = not said)
    building: { type: 'string' },
    interior: { type: 'string' },
    floors: { type: 'integer' },
  },
  required: ['centerpiece', 'scenery', 'rooms', 'hall'],
};

export function contentsPrompt() {
  return [
    'contents: 依頼に出てくる「主役」「景色の物」「部屋」を、次の一覧の id で返す（座標は書かない。置く場所はプログラムが決める）。依頼にないものは足さない。',
    '  centerpiece: ステージの主役になる大きな建物・物が依頼にあれば1つ: ' + CENTERPIECES.map(id => `${id}=${TAGS[id]}`).join(' / ') + '。なければ "none"。',
    '  scenery: 依頼に出てくる、まわりに置く物（1つの物に1項目、最大5つ）: ' + SCENERY_IDS.map(id => `${id}=${SCENERY[id].label}`).join(' / ') + '。count は依頼に数があればその数、「並木」「たくさん」「並ぶ」なら 8、なければ 0（プログラムが決める）。',
    '  rooms: 依頼に出た部屋だけ。kind は日本語の部屋名か既知の英語ID（例 手術室、server_room）。count は指定数（たくさんなら6、指定なし0）、name は依頼の部屋名。座標は書かない。屋内でなければ空配列。',
    '  （建物の中を歩いて見て回る依頼なら layout は free の mansion（部屋と廊下の建物の中を巡る型）、建物の中で撃ち合うなら fps の indoor。部屋の依頼は rooms に入れる）',
    '  hall: 依頼に中心の広い部屋があれば日本語の部屋名か既知の英語ID、なければ none。',
    // (2026-12-01, docs chapter 60) last, so everything above reads exactly as before
    '  floorplan: 建物の中の依頼（layout が mansion か indoor）のときだけ、部屋の一覧と、扉でつながる部屋の組を書く（座標・広さの数字・向きは書かない。間取りはプログラムが毎回組み立てる）。そのときは必ず rooms を書く（空にしない）。' +
      'rooms の最初は入口（fps なら片方のチームの出撃室）。name は部屋の名前（依頼の言葉、なければその建物らしい名前）、kind は日本語の部屋名か既知の英語ID（hall=大広間・corridor=廊下）、size は small / medium / large、dead は奥の行き止まりの部屋なら true。' +
      'links は {from, to}（部屋の name どうし）。依頼の部屋は全部入れ、足りなければその建物らしい部屋を足して全部で 6〜14 室にする。symmetric は左右対称が頼まれたとき（お城・宮殿、対戦で公平に、左右対称など）だけ true。建物の中でなければ rooms と links は空配列。',
    // (2026-12-07, docs chapter 62) last again
    '  building: 1つの建物の依頼なら日本語の建物名か既知の英語ID（例 ホテル、airport）。なければ none。floors は指定された地上階数だけ（3階建てなら3、平屋なら1、指定なし0）。種類の一覧は不要。',
    '  interior: 内装の指定があれば日本語の呼び名か既知のID（例 船内式内装）、なければ none。',
  ].join('\n');
}

const clampCount = n => (Number.isFinite(n) && n > 0 ? Math.min(MAX_PER_ITEM, Math.round(n)) : 0);
// rooms may be asked for in larger numbers (「教室が12個」); the plans make as many as fit
const MAX_ROOMS = 16;
const clampRooms = n => (Number.isFinite(n) && n > 0 ? Math.min(MAX_ROOMS, Math.round(n)) : 0);
const roomKind = v => Object.hasOwn(ROOM_KINDS,v) ? v : indoorRoomKind(v) || Object.entries(ROOM_KINDS).find(([,r])=>r.name===v)?.[0];
const hallKind = v => Object.hasOwn(HALL_KINDS,v) ? v : Object.entries(HALL_KINDS).find(([,n])=>n===v)?.[0];
const buildingKind = v => BUILDING_KIND_IDS.includes(v) ? v : indoorBuildingKind(v) || Object.entries(BUILDING_KIND_NAMES).find(([,n])=>n.split('・').includes(v))?.[0];
export function readContents(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (CENTERPIECES.includes(raw.centerpiece)) out.centerpiece = raw.centerpiece;
  if (Array.isArray(raw.scenery)) {
    const list = [];
    for (const s of raw.scenery) if (s && SCENERY[s.item] && !list.some(x => x.item === s.item)) list.push({ item: s.item, count: clampCount(s.count) });
    if (list.length) out.scenery = list.slice(0, MAX_ITEMS);
  }
  if (Array.isArray(raw.rooms)) {
    const list = [];
    for (const source of raw.rooms) {
      if (!source || typeof source !== 'object') continue;
      const r = {...source,kind:roomKind(source.kind) || roomKind(source.name)};
      if (!r.kind) continue;
      const name = typeof r.name === 'string' ? r.name.trim().replace(/[^\p{L}\p{N}ー]/gu, '').slice(0, 8) : '';
      if (!list.some(x => x.kind === r.kind && x.name === name)) list.push({ kind: r.kind, count: clampRooms(r.count), name });
    }
    if (list.length) out.rooms = list.slice(0, 6);
  }
  if (hallKind(raw.hall)) out.hall = hallKind(raw.hall);
  const fp = readFloorplan(raw.floorplan);
  if (fp) out.floorplan = fp;
  if (buildingKind(raw.building)) out.building = buildingKind(raw.building);
  const interior=Object.hasOwn(INTERIORS,raw.interior)?raw.interior:Object.entries(INTERIORS).find(([,s])=>s.name===raw.interior)?.[0];
  if(interior) out.interior=interior;
  if (Number.isInteger(raw.floors) && raw.floors > 0) out.floors = Math.min(4, raw.floors);
  return Object.keys(out).length ? out : null;
}

// the AI's floorplan: up to 24 rooms with known kinds (names cleaned, unique), links between named rooms, symmetric
const cleanName = v => (typeof v === 'string' ? v.trim().replace(/[^\p{L}\p{N}ー]/gu, '').slice(0, 10) : '');
export function readFloorplan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.rooms)) return null;
  const rooms = [];
  for (const source of raw.rooms) {
    if (!source || typeof source !== 'object') continue;
    const r={...source,kind:source.kind==='廊下'?'corridor':roomKind(source.kind)||hallKind(source.kind)||(['hall','corridor'].includes(source.kind)?source.kind:null)};
    if (!r.kind || !FLOOR_KINDS.includes(r.kind)) continue;
    const name = cleanName(r.name) || ROOM_KINDS[r.kind]?.name || HALL_KINDS[r.kind] || (r.kind === 'corridor' ? '廊下' : '部屋');
    if (rooms.some(x => x.name === name)) continue;
    rooms.push({ name, kind: r.kind, size: ['small', 'medium', 'large'].includes(r.size) ? r.size : 'medium', dead: r.dead === true });
    if (rooms.length >= 24) break;
  }
  if (rooms.length < 2) return null;
  const names = new Set(rooms.map(r => r.name));
  const links = (Array.isArray(raw.links) ? raw.links : []).map(l => ({ from: cleanName(l?.from), to: cleanName(l?.to) })).filter(l => names.has(l.from) && names.has(l.to) && l.from !== l.to).slice(0, 48);
  return { rooms, links, symmetric: raw.symmetric === true };
}

// ---- the local reading (no AI): the plain words only ----
const CENTER_WORDS = [
  ['windmill', /風車/], ['church', /教会|聖堂|チャペル/], ['ferris_wheel', /観覧車/], ['school', /校舎|学校/],
  ['clocktower', /時計塔|時計台/], ['pagoda', /五重塔/], ['keep', /古城|お城|天守/], ['pyramid', /ピラミッド/],
  ['giant_tree', /大樹|大木|世界樹|巨木/], ['cake', /ケーキ/],
  // (round 3) the temple before the shrine: 「お寺の境内」 is a temple's grounds
  ['temple', /お寺|山寺|寺院|本堂|鐘つき堂|鐘楼|(?<![a-z])寺(?!子)/], ['shrine', /神社|お宮|稲荷|境内/], ['station', /駅(?!前広場)|ホームと線路/], ['carousel', /メリーゴーランド|回転木馬/],
  ['manor', /幽霊屋敷|お化け屋敷|洋館/], ['skyscraper', /高層ビル|摩天楼|超高層|ビルの屋上|高いビル/], ['bathhouse', /湯屋|温泉旅館|大浴場/],
  // round 1 of widening (2026-11-17)
  ['lighthouse', /灯台/], ['candy_house', /お菓子の家|お菓子でできた家|ヘンゼル/], ['pirate_ship', /海賊船|帆船/], ['liner', /豪華客船|客船|クルーズ船/], ['rocket', /ロケット|発射台/], ['dinosaur', /恐竜/],
];
const SCENERY_WORDS = [
  ['flower_field', /花畑/], ['planter', /花壇/], ['sakura', /桜/], ['maple', /紅葉|もみじ/], ['palm', /ヤシ|椰子/],
  ['pine', /針葉樹|松林|もみの木/], ['pond', /池(?!袋)/], ['tiered_fountain', /(?:三段|大きな|段の)[^。、]{0,4}噴水/], ['statue_fountain', /像[^。、]{0,4}噴水|噴水[^。、]{0,3}像/], ['fountain', /(?<!三段の|大きな|段の)噴水(?![^。、]{0,3}像)/], ['bench', /ベンチ/], ['lamp', /街灯/],
  ['lantern', /提灯|灯籠|灯篭/], ['flag', /旗/], ['crate', /木箱/], ['barrel', /(?<!転がる|転がってくる|転がって来る)樽/], ['market', /屋台|露店/],
  ['rock', /(?<!溶)岩(?:が|の|を|だらけ|場|から岩)/], ['container', /コンテナ/], ['bookshelf', /本棚/], ['furniture', /家具|机/], ['bed', /ベッド/],
  ['balloon', /風船/], ['bars', /鉄棒/], ['coral', /サンゴ|珊瑚/], ['kelp', /海藻|昆布/], ['grave', /墓/], ['pumpkin', /かぼちゃ|カボチャ|南瓜/], ['steam', /湯けむり|湯煙|湯気/], ['neon_sign', /ネオンの?看板/],
  ['torii', /鳥居/], ['stone_lantern', /石灯籠|石灯篭|灯籠が並/], ['train', /電車|列車|汽車|機関車/], ['slide', /すべり台|滑り台/], ['swing', /ブランコ/],
  ['jungle_gym', /ジャングルジム/], ['seesaw', /シーソー/], ['coaster', /ジェットコースター|コースターのレール/], ['fish', /魚/], ['ruins', /沈んだ神殿|海底の遺跡|遺跡の柱|崩れた柱|神殿の跡/], ['willow', /柳/], ['tent', /テント/], ['campfire', /たき火|焚き火|焚火|キャンプファイヤー/], ['oasis', /オアシス/], ['cow', /牛|牧場|乳牛/], ['snowman', /雪だるま/], ['drawbridge', /跳ね橋/], ['construction', /工事現場|建設現場|鉄骨/], ['cave', /洞窟|洞穴|鍾乳洞/], ['wind_turbine', /風力発電|風力の|発電用の風車/], ['bamboo', /竹林|竹やぶ|竹藪|竹の林/], ['sunflower', /ひまわり|向日葵/], ['animal', /動物園|キリン|ゾウ|シマウマ|ライオン/], ['aquarium', /水族館|水槽/], ['playground', /砂場|遊び場|公園の遊具/], ['treasure', /宝箱|財宝/], ['car', /自動車|駐車場|(?<![電列汽歯貨])車が(?:たくさん|並|止ま|走)|クルマ|スポーツカー|パトカー|トラック/],
];
const ROOM_WORDS = [
  ...indoorRoomWords,
  ['classroom', /教室/], ['ward', /病室/], ['library', /図書室|図書館/], ['bedroom', /寝室|客室|子ども部屋|子供部屋/], ['kitchen', /台所|キッチン/],
  ['study', /書斎/], ['meeting_room', /会議室/], ['office', /社長室|事務室/], ['lab', /研究室|実験室/],
  ['cell', /地下牢|牢屋|牢獄/], ['tank_room', /水槽/], ['storeroom', /物置|倉庫の部屋|納戸/], ['lounge', /休憩室|控え室|展望室|ラウンジ|居間|応接間|客間/], ['locker_room', /更衣室/],
];
// (2026-11-26, docs chapter 51) a house's dining room (食堂) is its big room, named 食堂 (HALL_KINDS.kitchen)
const HALL_WORDS = [...INDOOR_HALL_IDS.map(id=>[id,new RegExp(INDOOR_ROOMS[id].name)]), ['gym', /体育館/], ['waiting_room', /待合室|待合/], ['throne_room', /玉座|王座|謁見の間/], ['kitchen', /食堂/]];
const MANY = /たくさん|いっぱい|沢山|並木|並ぶ|並んだ|ずらり|ごろごろ|積まれ|積み上が/;
const NUMS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, '１': 1, '２': 2, '３': 3, '４': 4, '５': 5, '６': 6, '７': 7, '８': 8, '９': 9 };
// 「12」「１２」「十二」 as well as one digit
const KANJI = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const toN = s => {
  const t = String(s).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  if (/^[0-9]+$/.test(t)) return Number(t);
  if (/^[一二三四五六七八九十]+$/.test(t)) { const i = t.indexOf('十'); return i < 0 ? (KANJI[t] || 0) : (i ? KANJI[t[0]] : 1) * 10 + (KANJI[t.slice(i + 1)] || 0); }
  return NUMS[s] ?? Number(s);
};
const NUM = '([0-9０-９]{1,2}|[一二三四五六七八九十]{1,3})';
// 「会議室が3つ」「3つの会議室」: a count right after or right before the word
function countNear(text, re) {
  const m = text.match(new RegExp(`(?:${re.source})(?:が|を|は)?${NUM}(?:つ|部屋|室|個|本|棟|台)`)) ||
    text.match(new RegExp(`${NUM}(?:つ|部屋|個|本|棟|台)の(?:${re.source})`));
  return m ? toN(m[1]) || 0 : 0;
}
export function extractContentsLocal(text = '') {
  const t = String(text || '');
  const out = {};
  const building=indoorBuildingRequest(t);
  if(building) out.building=building;
  const outdoorBuilding=!building&&!!indoorBuildingWord(t);
  const c = CENTER_WORDS.find(([, re]) => re.test(t));
  if (c) out.centerpiece = c[0];
  // 「たくさん」「並ぶ」 count for the thing they follow (「ヤシの木が並ぶ」「木箱と樽が積まれた」) or precede with の
  // (「たくさんの風車」), not for every thing in the request (「桜並木と池」 is one pond)
  const manyNear = re => new RegExp(`(?:${re.source})[^。、]{0,8}?(?:${MANY.source})|(?:${MANY.source})の(?:${re.source})`).test(t);
  const scenery = SCENERY_WORDS.filter(([, re]) => re.test(t)).map(([item, re]) => ({ item, count: clampCount(countNear(t, re)) || (manyNear(re) ? 8 : 0) }));
  if (scenery.length) out.scenery = scenery.slice(0, MAX_ITEMS);
  const manyOf = re => new RegExp(`(?:${re.source})(?:が|は|も)?(?:たくさん|いっぱい|沢山|多|ずらり|いくつも|並)|(?:たくさん|いっぱい|沢山|いくつも)の(?:${re.source})`).test(t);
  const roomText=outdoorShapeRemainder(t);
  const rooms = ROOM_WORDS.filter(([kind, re]) => re.test(roomText)&&(!outdoorBuilding||!INDOOR_ROOMS[kind])).map(([kind, re]) => ({ kind, count: clampRooms(countNear(t, re)) || (manyOf(re) ? 10 : 0), name: (roomText.match(re) || [''])[0].replace(/^倉庫の部屋$/, '倉庫') }));
  if (/部屋が(?:たくさん|いっぱい|沢山|多)|たくさんの部屋|部屋だらけ/.test(t)) rooms.push({ kind: 'room', count: 6, name: '' });
  if (rooms.length) out.rooms = rooms.slice(0, 6);
  const h = HALL_WORDS.find(([kind, re]) => re.test(roomText)&&(!outdoorBuilding||!INDOOR_ROOMS[kind]));
  if (h) out.hall = h[0];
  return Object.keys(out).length ? out : null;
}

// ---- rooms: the names of a type's rooms from the request (used by plans/fpsMore.js planIndoor) ----
// `slots` rooms are named in turn (each slot is one room of the west half; the type mirrors it to the east). Asked
// kinds come first, as many slots as their count needs (a mirrored pair is two rooms), then the type's own names.
export function roomNames(contents, slots, fallback) {
  const asked = contents?.rooms || [];
  const out = [];
  for (const r of asked) {
    const want = r.count ? Math.ceil(r.count / 2) : 1;
    for (let i = 0; i < want && out.length < slots; i++) out.push({ kind: r.kind, name: r.name || ROOM_KINDS[r.kind].name, asked: true });
  }
  // 「部屋がたくさん」 (kind room) asks for many rooms, not their names: the type's own names fill those slots
  const generic = out.filter(r => r.kind === 'room').length;
  const named = out.filter(r => r.kind !== 'room');
  const rest = fallback.filter(f => !named.some(n => n.name === f.name));
  const list = [...named];
  for (let i = 0; list.length < slots; i++) list.push(rest[i % rest.length] ? { ...rest[i % rest.length], ...(i >= rest.length ? { name: rest[i % rest.length].name + (Math.floor(i / rest.length) + 1) } : {}) } : { kind: 'room', name: `部屋${i + 1}` });
  return { list, generic };
}

// ---- placing the centre piece (types without a spot for one) and the scenery ----
// The stage's own pieces stay as they are. Spots are clear floor (the walker's colliders, the footprint level and free),
// away from the start, the goal, the areas and the walked paths between them, and spread over the stage. A batch is kept
// only if every check that passed before still passes (a tree on a jump, a container across a route are dropped).
const KEEP_AWAY = 3.5, PATH_AWAY = 2.2;
// (2026-11-24, docs chapter 49) the walk search from the start, once per walk graph: busyPoints and walkedFloors asked
// for the same search (0.6 s each on a factory course)
const SEARCHES = new WeakMap();
function searchFrom(nav, start) {
  let m = SEARCHES.get(nav);
  if (!m) SEARCHES.set(nav, (m = new Map()));
  if (!m.has(start)) m.set(start, nav.search(start));
  return m.get(start);
}
function busyPoints(plan, analysis, pathAway = PATH_AWAY) {
  const pts = [];
  const a = plan.anchors || {};
  for (const p of Object.values(a)) if (Array.isArray(p) && p.length === 3) pts.push({ x: p[0], z: p[2], r: KEEP_AWAY });
  for (const d of plan.districts || []) pts.push({ x: d.p[0], z: d.p[2], r: KEEP_AWAY });
  const nav = analysis?.nav;
  if (nav && a.spawn) {
    const start = nav.nearest(a.spawn[0], a.spawn[2], a.spawn[1]);
    if (start >= 0) {
      const s = searchFrom(nav, start);
      const targets = [...(plan.districts || []).map(d => d.p), ...(a.goal ? [a.goal] : []), ...(a.defender ? [a.defender] : [])];
      for (const p of targets) {
        const n = nav.nearest(p[0], p[2], p[1]);
        if (n < 0 || !s.reached(n)) continue;
        const path = nav.pathTo(s.prev, n);
        for (let i = 0; i < path.length; i += 2) pts.push({ x: path[i].x, z: path[i].z, r: pathAway });
      }
    }
  }
  return pts;
}
function stageBounds(objects) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) {
    if (o.role !== 'diorama' || o.diorama?.kind !== 'terrain') continue;
    x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2);
    z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2);
  }
  return Number.isFinite(x0) ? { x0, x1, z0, z1 } : { x0: -40, x1: 40, z0: -40, z1: 40 };
}
// the floors people can walk to from the start (1 m cells -> heights): roofs and walls tops are not spots
function walkedFloors(plan, analysis) {
  const nav = analysis?.nav, a = plan.anchors || {};
  if (!nav || !a.spawn) return null;
  const start = nav.nearest(a.spawn[0], a.spawn[2], a.spawn[1]);
  if (start < 0) return null;
  const s = searchFrom(nav, start), cells = new Map();
  nav.nodes.forEach((n, i) => {
    if (!s.reached(i)) return;
    const key = `${Math.round(n.x)},${Math.round(n.z)}`;
    (cells.get(key) || cells.set(key, []).get(key)).push(n.h);
  });
  return (x, z, y) => {
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if ((cells.get(`${Math.round(x) + dx},${Math.round(z) + dz}`) || []).some(h => Math.abs(h - y) < 0.35)) return true;
    return false;
  };
}
// every clear spot for a w x d footprint on a 2 m grid (turned 90° when that fits better), with its floor height
function clearSpots(world, bounds, w, d, busy, walked = null, groundOnly = false) {
  const out = [];
  const fits = (x, z, y, fw, fd) => {
    for (let dx = -fw / 2; dx <= fw / 2 + 1e-6; dx += Math.min(1, fw)) for (let dz = -fd / 2; dz <= fd / 2 + 1e-6; dz += Math.min(1, fd)) {
      const f = world.floor(x + dx, z + dz, y + 0.1, 0.2);
      if (Math.abs(f - y) > 0.05 || world.blocked(x + dx, z + dz, y) || world.dangerous(x + dx, z + dz, y)) return false;
    }
    return true;
  };
  const reach = Math.hypot(w, d) / 2;
  // (2026-11-24, docs chapter 49) the busy points (the walked paths, often thousands) in 4 m cells: the same test as
  // looking through all of them, only the cells within reach are looked at (a tower course took 2-3 s here)
  const CELL = 4, cells = new Map();
  let maxR = 0;
  for (const b of busy) { maxR = Math.max(maxR, b.r); const key = `${Math.floor(b.x / CELL)},${Math.floor(b.z / CELL)}`; (cells.get(key) || cells.set(key, []).get(key)).push(b); }
  const span = Math.ceil((maxR + reach) / CELL);
  const isBusy = (x, z) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = cx - span; i <= cx + span; i++) for (let j = cz - span; j <= cz + span; j++) for (const b of cells.get(`${i},${j}`) || []) if (Math.hypot(b.x - x, b.z - z) < b.r + reach) return true;
    return false;
  };
  for (let x = Math.ceil(bounds.x0 / 2) * 2 + 2; x <= bounds.x1 - 2; x += 2) for (let z = Math.ceil(bounds.z0 / 2) * 2 + 2; z <= bounds.z1 - 2; z += 2) {
    if (isBusy(x, z)) continue;
    // (2026-12-04, docs chapter 61) a building with upper floors: things go on the ground floor, not up on a slab
    const y = world.floor(x, z, groundOnly ? 1.5 : 80);
    if (!Number.isFinite(y) || (walked && !walked(x, z, y))) continue;
    if (fits(x, z, y, w, d)) out.push({ x, y, z, ry: 0 });
    else if (w !== d && fits(x, z, y, d, w)) out.push({ x, y, z, ry: Math.PI / 2 });
  }
  return out;
}
// n spots spread out: the first near the middle of the candidates, then each the farthest from those already taken
function spread(spots, n, rng, taken) {
  const out = [];
  const pool = [...spots];
  if (!pool.length) return out;
  const mx = pool.reduce((s, p) => s + p.x, 0) / pool.length, mz = pool.reduce((s, p) => s + p.z, 0) / pool.length;
  while (out.length < n && pool.length) {
    let best = -1, bestScore = -Infinity;
    pool.forEach((p, i) => {
      const others = [...taken, ...out];
      const near = others.length ? Math.min(...others.map(q => Math.hypot(q.x - p.x, q.z - p.z) - (q.reach || 0))) : -Math.hypot(p.x - mx, p.z - mz);
      const score = near + rng.range(0, 1.5);
      if (score > bestScore) { bestScore = score; best = i; }
    });
    if (best < 0 || (out.length + taken.length && bestScore < 1)) break;
    out.push(pool[best]);
    pool.splice(best, 1);
  }
  return out;
}
// n spots in one or two patches: the first is the clear spot nearest the island's middle (the overview looks there),
// each next one the closest to its patch that keeps `gap` from every spot taken; a patch that cannot grow starts a
// second one far from the first
function cluster(spots, n, rng, taken, gap, mid) {
  const out = [];
  const pool = spots.filter(p => taken.every(q => Math.hypot(q.x - p.x, q.z - p.z) >= (q.reach || 0) + gap / 2));
  if (!pool.length) return out;
  const nearMid = list => list.reduce((b, p) => (!b || Math.hypot(p.x - mid.x, p.z - mid.z) + rng.range(0, 3) < Math.hypot(b.x - mid.x, b.z - mid.z) ? p : b), null);
  let patch = [nearMid(pool)];
  out.push(patch[0]);
  let patches = 1;
  while (out.length < n) {
    const free = pool.filter(p => !out.includes(p) && out.every(q => Math.hypot(q.x - p.x, q.z - p.z) >= gap));
    if (!free.length) break;
    const cx = patch.reduce((a, p) => a + p.x, 0) / patch.length, cz = patch.reduce((a, p) => a + p.z, 0) / patch.length;
    const best = free.reduce((b, p) => (!b || Math.hypot(p.x - cx, p.z - cz) < Math.hypot(b.x - cx, b.z - cz) ? p : b), null);
    if (Math.hypot(best.x - cx, best.z - cz) > gap * (1.6 + Math.sqrt(patch.length))) {
      if (patches >= 2) break;
      // the second patch: the free spot farthest from the first
      const far = free.reduce((b, p) => (!b || Math.hypot(p.x - cx, p.z - cz) > Math.hypot(b.x - cx, b.z - cz) ? p : b), null);
      patch = [far]; patches++; out.push(far); continue;
    }
    patch.push(best); out.push(best);
  }
  return out;
}
function buildBatch(theme, stageId, name, kind, spots, build, serial) {
  const seed = hashString(`${stageId}|${name}|${serial}`);
  const stage = createStage(theme, createRng(seed), { seed });
  stage.piece(name, kind, k => { for (const s of spots) k.at(s.x, s.y, s.z, s.ry, kk => build(kk, theme, stage.rng)); }, { label: name });
  return stageToObjects(stage, { stageId: `${stageId}_c${serial}` }).filter(o => o.role === 'diorama').map(o => ({ ...o, id: `dio_${stageId}_contents${serial}`, name, diorama: { ...o.diorama, contents: true } }));
}

// the floor a centre piece of `size` needs (x by z, metres, at its base), from the kit's own dimensions (kit.js, kitMore.js);
// the ferris wheel's ring is counted across x, the windmill's sails turn high above the roofs and are not
export function centrePieceFoot(kind, size) {
  if (kind === 'ferris_wheel') { const R = Math.max(4, Math.min(size * 1.2, 8)); return [2 * R * 0.9, 5]; }
  if (kind === 'church') { const w = Math.min(size, 7); return [w + 1.2, w * 1.5 + 1.2]; }
  if (kind === 'school') return [Math.min(size * 1.6, 12) + 1, Math.min(size * 0.75, 5.4) + 1];
  if (kind === 'windmill') { const r = Math.min(size, 6) / 2; return [r * 2 + 1.6, r * 2 + 1.6]; }
  if (kind === 'pyramid') return [size * 1.3 + 1, size * 1.3 + 1.5];
  if (kind === 'turbine') return [size + 2.4, size * 0.9];
  if (kind === 'keep' || kind === 'clocktower' || kind === 'pagoda') return [Math.min(size, 7) + 2.2, Math.min(size, 7) + 2.2];
  if (kind === 'giant_tree') return [9, 9];
  if (kind === 'station') { const L = Math.min(size * 2, 14); return [L + 6.4, 3.2 + 2.2 + 2.6 + 0.6]; }
  if (kind === 'shrine') { const w = Math.min(size * 1.35, 9.5); return [w + 3.4, w * 0.8 + 2.4 + 5.8]; }
  if (kind === 'carousel') { const R = Math.min(size * 0.75, 5.5) + 0.6; return [R * 2 + 1.2, R * 2 + 1.2]; }
  if (kind === 'temple') return templeFoot(size);
  if (kind === 'lighthouse') return lighthouseFoot(size);
  if (kind === 'candy_house') return candyHouseFoot(size);
  if (kind === 'pirate_ship') return pirateShipFoot(size);
  if (kind === 'liner') return linerShipFoot(size);
  if (kind === 'rocket') return rocketPadFoot(size);
  if (kind === 'dinosaur') return dinosaurFoot(size);
  return [size * 1.25 + 1, size * 1.25 + 1];
}

// objects -> objects with the asked contents added, and a list of what was placed for the report
// `oneCheck` (a world's own small things, generate.js): every batch is placed first and the checks run once at the end;
// when that fails, the batches are placed again one by one, each checked (as for asked things)
// `fill` (generate.js fillSpread): the counts are exact and the copies spread over the floor, not in patches
// `mirror` (a point-symmetric FPS map): every spot also gets its point mirror (-x, -z), so neither team is favoured
// (2026-11-17, docs chapter 42) the AI's reading lists a thing among the requirements (「メリーゴーランドと観覧車とお化け
// 屋敷」「灯台」) but leaves it out of `contents`, so nothing is built for it (3 of the 40 breadth requests). What the
// requirements name and the kit can build is added: a centre piece (the first one when there is none, else up to two
// more, built smaller elsewhere: `more`), a scenery item with no number (as if asked without one: a thing the stage
// already has is not added again). A stand-in (match similar) is added too: it is the near thing the reading chose.
const MAX_MORE_CENTRES = 2;
export function completeContents(contents, requirements) {
  if (!Array.isArray(requirements) || !requirements.length) return contents;
  const out = contents ? { ...contents, scenery: [...(contents.scenery || [])], ...(contents.more ? { more: [...contents.more] } : {}) } : { scenery: [] };
  let added = false;
  for (const r of requirements) {
    if ((r.kind !== 'place' && r.kind !== 'object') || !r.value || r.value === 'none') continue;
    const v = r.value;
    if (out.centerpiece === v || (out.more || []).includes(v) || out.scenery.some(x => x.item === v)) continue;
    if (CENTERPIECES.includes(v)) {
      if (!out.centerpiece) out.centerpiece = v;
      else if ((out.more || []).length < MAX_MORE_CENTRES) (out.more ||= []).push(v);
      else continue;
      added = true;
    } else if (SCENERY[v] && v !== 'house' && v !== 'hideout' && out.scenery.length < MAX_ITEMS + 1) {
      out.scenery.push({ item: v, count: 0 });
      added = true;
    }
  }
  if (!added) return contents;
  return out;
}

export function placeContents({ objects, plan, analysis, contents, theme, stageId, centerpieceBuilt, layoutId = null, oneCheck = false, fill = false, mirror = false }) {
  if (oneCheck) {
    const passed = new Set(analysis.checks.filter(c => c.ok).map(c => c.id));
    const fast = placeContents({ objects, plan, analysis, contents, theme, stageId, centerpieceBuilt, layoutId, fill, mirror, noCheck: true });
    const a = analyzeStage(fast.objects, plan);
    if (globalThis.process?.env?.DIO_DEBUG) console.log('oneCheck', a.checks.filter(c => !c.ok && passed.has(c.id)).map(c => c.id + ':' + String(c.detail).slice(0, 80)));
    if (a.checks.every(c => c.ok || !passed.has(c.id))) return { ...fast, analysis: a };
    return placeContents({ objects, plan, analysis, contents, theme, stageId, centerpieceBuilt, layoutId, fill, mirror });
  }
  return placeChecked({ objects, plan, analysis, contents, theme, stageId, centerpieceBuilt, layoutId, fill, mirror, noCheck: arguments[0].noCheck });
}
function placeChecked({ objects, plan, analysis, contents, theme, stageId, centerpieceBuilt, layoutId = null, noCheck = false, fill = false, mirror = false }) {
  const placed = [];
  if (!contents) return { objects, analysis, placed };
  const rng = createRng(hashString(`${stageId}|contents`));
  const passedBefore = new Set(analysis.checks.filter(c => c.ok).map(c => c.id));
  const stillOk = a => a.checks.every(c => c.ok || !passedBefore.has(c.id));
  // the fill of a spread map lines the streets: small things may stand 1 m from the walked line
  const busy = busyPoints(plan, analysis, fill ? 1.0 : PATH_AWAY);
  // A sampled navigation path can jump around a new lamp while a real jump
  // between small stones cannot. Keep scenery off the whole obstacle and its
  // landings, including when the caller allows decoration over ordinary paths.
  const courseBusy = plan.mode === 'athletic' ? (plan.sectionLines || []).flatMap(l => {
    const dx=l.p1[0]-l.p0[0],dz=l.p1[1]-l.p0[1],len=Math.hypot(dx,dz);
    if(!len)return [];
    return Array.from({length:Math.ceil(len)+5},(_,i)=>({x:l.p0[0]+dx/len*(i-2),z:l.p0[1]+dz/len*(i-2),r:4.5}));
  }) : [];
  const bounds = stageBounds(objects);
  const taken = [];
  const walked = walkedFloors(plan, analysis);
  // (chapter 94) the rooms of the building one walks inside (every floor), grown by 0.4 m: outdoor things keep off them
  const roomRects = (plan?.floorGraph?.rooms || []).filter(m => m.role !== 'garden').flatMap(m => m.rects || []);
  const inRoom = (s, foot) => { const h = Math.hypot(foot[0], foot[1]) / 2 + 0.4; return roomRects.some(([x0, z0, x1, z1]) => s.x > x0 - h && s.x < x1 + h && s.z > z0 - h && s.z < z1 + h); };
  let current = objects, currentAnalysis = analysis, serial = 0;
  const mid = { x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2 };
  const tryBatch = (name, kind, foot, want, build, grouped = false, overPath = false, indoorOk = false) => {
    const world = createSpatialWorld(current);
    const entryArch = overPath && plan.mode === 'athletic' && plan.sectionLines?.length;
    const first = entryArch && plan.sectionLines[0];
    const yaw = first ? Math.atan2(first.p1[0]-first.p0[0],first.p1[1]-first.p0[1]) : 0;
    const turn = entryArch && Math.abs(Math.sin(yaw)) > .5;
    const size = turn ? [foot[1],foot[0]] : foot;
    let spots = clearSpots(world, bounds, size[0], size[1], [...(overPath?[]:busy), ...(entryArch?[]:courseBusy), ...taken.map(t => ({ x: t.x, z: t.z, r: t.reach }))], walked, (plan?.floorGraph?.floors || 1) > 1);
    if(entryArch){
      const p=plan.anchors.spawn;
      // Grid rounding and a narrow start pad must not discard an arch with
      // an empty middle. Give its side rocks their own level entrance slab.
      spots=[0,1,-1].map(d=>({x:p[0]+Math.sin(yaw)*d,y:p[1],z:p[2]+Math.cos(yaw)*d,ry:yaw})).filter(s=>Math.abs(world.floor(s.x,s.z,s.y+.1,.2)-s.y)<.05&&!world.blocked(s.x,s.z,s.y)&&!world.dangerous(s.x,s.z,s.y));
    }
    if (!indoorOk && roomRects.length) spots = spots.filter(sp => !inRoom(sp, size));
    let chosen = grouped ? cluster(spots, want, rng, taken, Math.max(foot[0], foot[1]) + 0.6, mid) : spread(mirror ? spots.filter(p => p.x < 0) : spots, mirror ? Math.ceil(want / 2) : want, rng, taken);
    // a point-symmetric map: each spot with its mirror, when the mirror is clear floor too
    if (mirror) chosen = chosen.filter(p => spots.some(q => Math.abs(q.x + p.x) < 0.01 && Math.abs(q.z + p.z) < 0.01)).flatMap(p => [p, { ...p, x: -p.x, z: -p.z, ry: p.ry + Math.PI }]);
    const reach = Math.hypot(foot[0], foot[1]) / 2 + 0.6;
    // fewer each time the checks object (the last spots are the most squeezed)
    while (chosen.length) {
      const entranceBuild = entryArch ? (k,t,r)=>{k.floor([0,-.2,0],[foot[0],.4,foot[1]],t.path);build(k,t,r);} : build;
      const pieces = buildBatch(theme, stageId, name, kind, chosen, entranceBuild, serial);
      const next = [...current, ...pieces];
      if (noCheck) { serial++; current = next; taken.push(...chosen.map(s => ({ ...s, reach }))); return chosen.length; }
      const a = analyzeStage(next, plan);
      if (globalThis.process?.env?.DIO_DEBUG) console.log('contents', name, foot, chosen.length, a.checks.filter(c => !c.ok).map(c => c.id + ':' + String(c.detail).slice(0, 60)));
      if (stillOk(a)) { serial++; current = next; currentAnalysis = a; taken.push(...chosen.map(s => ({ ...s, reach }))); return chosen.length; }
      chosen = mirror ? chosen.slice(0, Math.max(0, Math.floor(chosen.length / 4) * 2)) : chosen.length > 2 ? chosen.slice(0, Math.floor(chosen.length / 2)) : chosen.slice(0, chosen.length - 1);
    }
    serial++;
    return 0;
  };
  const placeCentre = (kind, name, small = false) => {
    // two sizes, each with the floor it needs (centrePieceFoot)
    // the larger sizes first (theme.landmarkScale, generate.js; generate.js tries them in turn), then the old sizes
    const big = theme.landmarkScale && theme.landmarkScaleKind === kind ? theme.landmarkScale : null;
    const tall = big && big.v > 1 ? { h: 1, v: big.v } : null;
    const sizes = small ? [[4.5, null], [3.6, null]] : [...(big && big.h > 1 ? [[6, big]] : []), ...(tall ? [[6, tall], [4.5, tall]] : []), [6, null], [4.5, null]];
    const variants = sizes.map(([size, sc]) => ({ size, build: (k, t, r) => landmark(k, { ...t, landmarkScale: sc }, r, kind, size), foot: centrePieceFoot(kind, size).map(v => v * (sc?.h || 1)) }));
    let got = 0, how = 'noRoom';
    for (const v of variants) { got = tryBatch(name, 'landmark', v.foot, 1, v.build); if (got) { how = 'added'; break; } }
    // no clear floor that big: it takes the place of one ordinary house (the biggest first), kept when every check holds
    if (!got) {
      const houses = current.filter(o => o.role === 'diorama' && o.diorama?.kind === 'building' && !/室|間|ホール/.test(o.name) && o.size[0] >= 4 && o.size[2] >= 4 && !busy.some(b => b.r === KEEP_AWAY && Math.hypot(b.x - o.pos[0], b.z - o.pos[2]) < b.r + 3))
        .sort((a, b) => b.size[0] * b.size[2] - a.size[0] * a.size[2]).slice(0, 8);
      // at most 6 rechecks (a recheck of a big FPS map takes a second or more)
      let tries = 0;
      search: for (const h of houses) {
        const rest = current.filter(o => o !== h);
        const world = createSpatialWorld(rest);
        const y = world.floor(h.pos[0], h.pos[2], h.pos[1] + h.size[1] / 2);
        if (!Number.isFinite(y)) continue;
        for (const v of variants) for (const ry of [0, Math.PI / 2]) {
          // three quarters of its footprint must be clear once the house is gone (it must not cut into the neighbours)
          const fw = (ry ? v.foot[1] : v.foot[0]) * 0.75, fd = (ry ? v.foot[0] : v.foot[1]) * 0.75;
          let clear = true;
          for (let dx = -fw / 2; dx <= fw / 2 && clear; dx += 1) for (let dz = -fd / 2; dz <= fd / 2; dz += 1) if (world.blocked(h.pos[0] + dx, h.pos[2] + dz, y + 0.3)) { clear = false; break; }
          if (!clear) continue;
          if (++tries > 6) break search;
          const pieces = buildBatch(theme, stageId, name, 'landmark', [{ x: h.pos[0], y, z: h.pos[2], ry }], v.build, serial++);
          const next = [...rest, ...pieces];
          const a = analyzeStage(next, plan);
          if (globalThis.process?.env?.DIO_DEBUG) console.log('house', h.name, v.size, JSON.stringify(v.foot), ry, a.checks.filter(c => !c.ok).map(c => c.id + ':' + String(c.detail).slice(0, 60)));
          if (stillOk(a)) { current = next; currentAnalysis = a; got = 1; how = 'replacedHouse'; taken.push({ x: h.pos[0], y, z: h.pos[2], reach: Math.hypot(...v.foot) / 2 }); break search; }
        }
      }
    }
    return { got, how };
  };
  if (contents.centerpiece && !centerpieceBuilt) {
    const kind = contents.centerpiece;
    const { got, how } = placeCentre(kind, `${CENTERPIECE_NAMES[kind]}（依頼の主役）`);
    placed.push({ what: 'centerpiece', item: kind, asked: 1, placed: got, how });
  } else if (contents.centerpiece) placed.push({ what: 'centerpiece', item: contents.centerpiece, asked: 1, placed: 1, how: 'type' });
  // (2026-11-17) more centre pieces the requirements named (completeContents): the smaller size, elsewhere; one the
  // stage already has (the world's own landmark) is not built twice
  for (const kind of contents.more || []) {
    if (current.some(o => (o.diorama?.tags || []).includes(kind))) { placed.push({ what: 'centerpiece', item: kind, asked: 1, placed: 1, how: 'type' }); continue; }
    const { got, how } = placeCentre(kind, `${CENTERPIECE_NAMES[kind]}（依頼）`, true);
    placed.push({ what: 'centerpiece', item: kind, asked: 1, placed: got, how });
  }
  // a thing the stage already has (cherry trees in the Japanese town, the lake as 「池」) is added only when the request
  // says how many
  const have = stageTags(objects, layoutId, theme?.id);
  const SAME_AS = { pond: ['lake'], tree: ['forest'], market: ['shop'] };
  let sceneryList = contents.scenery || [];
  const playAsked = sceneryList.filter(s => PLAY_THINGS.has(s.item));
  if (!fill && (playAsked.length >= 2 || sceneryList.some(s => s.item === 'playground'))) {
    const ids = [...playAsked.map(s => s.item), ...PLAY_SET.filter(id => !playAsked.some(s => s.item === id))].slice(0, 4);
    const def = SCENERY.playground;
    let got = tryBatch(`${def.label}（依頼）`, 'scenery', def.foot, 1, (k, t, r) => playgroundYard(k, t, r, ids.map(id => SCENERY[id].build)), true), inYard = got ? 4 : 0;
    if (!got) { got = tryBatch(`${def.label}（依頼）`, 'scenery', [10.6, 8.8], 1, (k, t, r) => playgroundYard(k, t, r, ids.map(id => SCENERY[id].build), true), true); inYard = got ? 3 : 0; }
    // (round 4) the smallest yard: the first two asked, side by side
    if (!got) { got = tryBatch(`${def.label}（依頼）`, 'scenery', [10.6, 5.6], 1, (k, t, r) => playgroundYard(k, t, r, ids.slice(0, 2).map(id => SCENERY[id].build), 'tiny'), true); inYard = got ? 2 : 0; }
    placed.push({ what: 'scenery', item: 'playground', asked: 1, placed: got, parts: ids });
    // placed: the yard holds them all; else each is placed on its own as before
    sceneryList = sceneryList.filter(s => s.item !== 'playground' && !(got && PLAY_THINGS.has(s.item) && ids.slice(0, inYard).includes(s.item)));
  }
  for (const s of sceneryList) {
    const def = SCENERY[s.item];
    if (!fill && !s.count && !PLACE_SETS[s.item] && [s.item, ...(SAME_AS[s.item] || [])].some(t => have.has(t))) { placed.push({ what: 'scenery', item: s.item, asked: 0, placed: 0, how: 'already' }); continue; }
    // no number asked: a surface thing covers a share of the island, in patches (prominence.js)
    const areaN = AREA_ITEMS.has(s.item) ? Math.ceil((AREA_SHARE * (bounds.x1 - bounds.x0) * (bounds.z1 - bounds.z0)) / (def.foot[0] * def.foot[1])) : 0;
    // 「たくさん」 (the AI's 8 by the instruction, the local reading's 8) asks for a surface too
    const want = fill ? s.count : s.count && !(s.count >= 8 && areaN) ? s.count : Math.min(MAX_AREA_N, Math.max(def.n, areaN, s.count));
    if (!want) { placed.push({ what: 'scenery', item: s.item, asked: 0, placed: 0 }); continue; }
    // (round 4) asked without a number: the place set first (one patch), else the things one by one
    // (「たくさん」「並ぶ」 count 8 asks for many: the set has them)
    const set = !fill && (!s.count || s.count >= 8) && PLACE_SETS[s.item];
    if (set) {
      let n = tryBatch(`${set.label}（依頼）`, 'scenery', set.foot, 1, set.build, true);
      if (!n && set.small) n = tryBatch(`${set.label}（依頼）`, 'scenery', set.small.foot, 1, set.small.build, true);
      if (n) { placed.push({ what: 'scenery', item: s.item, asked: 1, placed: 1, how: 'set' }); continue; }
    }
    const indoorOk = INDOOR_OK.has(s.item);
    let got = tryBatch(fill ? `${def.label}（広げた分）` : `${def.label}（依頼）`, s.item === 'house' ? 'building' : fill ? 'dressing' : 'scenery', def.foot, want, def.build, !fill, false, indoorOk);
    if (!got && def.small) got = tryBatch(`${def.label}（依頼）`, 'scenery', def.small.foot, want, def.small.build, true, false, indoorOk);
    // A cave mouth is an arch with a clear centre. On a narrow course its
    // small version can straddle a path; the same full stage checks decide.
    if(!got&&s.item==='cave')got=tryBatch(`${def.label}（依頼）`,'scenery',def.small.foot,want,def.small.build,true,true);
    placed.push({ what: 'scenery', item: s.item, asked: want, placed: got });
  }
  return { objects: current, analysis: currentAnalysis, placed };
}
