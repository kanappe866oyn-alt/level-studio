// The map types each mode can build. A type is a different skeleton (how routes, rooms and sections are
// arranged), not just a different look; most types also vary their own layout from the seed.
import { planCave } from './plans/cave.js';
import { planFps } from './plans/fps.js';
import { planFree } from './plans/free.js';
import { planHillTown, planLakeTown, planOldTown } from './plans/freeMore.js';
import { planAthletic } from './plans/athletic.js';
import { planTactical, TACTICAL_TYPES } from './plans/tactical.js';
import { planCourse, COURSE_SHAPES } from './plans/course.js';
import { planSkyIslands, planTiers, SKY_MODULES, TIER_MODULES } from './plans/athleticMore.js';
import { planVertical, planIndoor, planPush } from './plans/fpsMore.js';
import { planIndoorGraph } from './plans/indoorGraph.js';
// (2026-12-01, docs chapter 60) the indoor types from a graph of rooms; the catalog's maps keep the plan before (classic)
const indoorPlan = (stage, o) => (o.classic ? planIndoor(stage, o) : planIndoorGraph(stage, o));
import { planRiver, planSniper, planCrossing } from './plans/fpsField.js';
import { planLiner } from './plans/fpsShip.js';
import { planHarbor, planValley, planWalled, planTerraces } from './plans/freeTowns.js';
import { planIslands, planForest, planStacked } from './plans/freeIsles.js';
import { planRooms } from './plans/athleticRooms.js';
import { planManor, planCampus } from './plans/freeBuilding.js';
import { planRally, planMaze, planMeadow } from './plans/playTypes.js';
import { planAssembled } from './plans/assembled.js';
import { planTown } from './plans/town.js';
import { addVarietyLayouts } from './layoutVariety.js';
import { star } from './kit.js';

export const LAYOUTS = {
  fps: {
    threelane: { name: '3本道（拠点対拠点）', words: ['ガラスの通路', 'ガラスのトンネル', '透明なトンネル', 'ドームをつな', 'ドーム同士', '3ルート', '三ルート', '3本', '三本', 'レーン', '高架', '水門', 'チーム戦', '撃ち合い', 'three lanes', '3 lanes', 'lane'], plan: planFps },
    ...Object.fromEntries(Object.entries(TACTICAL_TYPES).map(([id, t]) => [id, { name: t.name, words: t.words, plan: (stage, o) => planTactical(stage, { ...o, tactical: { type: id } }) }])),
    vertical: { name: '縦の戦い（上下階と吹き抜け）', words: ['縦の戦い', '縦の', '上下', '上の階', '下の階', '2階', '3階', '二階', '三階', '階層', '吹き抜け', '多層', 'ビルの中', '屋上', '見下ろ', 'vertical', 'atrium', 'multi-floor', 'floors', 'rooftop'], plan: planVertical },
    indoor: { name: '屋内中心（部屋と廊下）', words: ['屋内', '室内', '建物の中', '部屋', '廊下', 'オフィス', '施設内', '館内', '近距離', 'CQB', 'indoor', 'indoors', 'interior', 'rooms', 'corridor', 'office', 'close quarters'], plan: indoorPlan },
    push: { name: '押し引きの一本道（貨車を運ぶ）', words: ['押し引き', '押す', '押して', '押し合', '運ぶ', '運んで', 'ペイロード', '護衛', '貨車', 'トロッコ', '一本道', '長い道', 'payload', 'escort', 'push', 'cart'], plan: planPush },
    river: { name: '川を挟んだ撃ち合い（橋と浅瀬）', words: ['川を挟', '川をはさ', '川越し', '川の両岸', '両岸', '対岸', '浅瀬', '渡河', '川を渡', '橋と浅瀬', '中州', 'river crossing', 'across the river', 'ford', 'riverbank'], plan: planRiver },
    sniper: { name: '狙撃の谷（長い見通し）', words: ['断崖', '絶壁', '岬で', '狙撃', 'スナイパー', '長い見通し', '見通しの良い', '遠距離', '長距離', '谷', '尾根', '撃ち下ろ', 'sniper', 'long range', 'long sightline', 'valley', 'ridge'], plan: planSniper },
    crossing: { name: '十字路の市街戦', words: ['屋台が並ぶ通り', '通りで撃ち合', '商店街', '夜市', '路地が入り組', '細い路地', '路地だらけ', '狭い路地', '十字路', '交差点', '四つ角', '四つ辻', '大通り', '市街戦', '市街地', '街中', '街角', '4方向', '四方向', 'crossroads', 'intersection', 'street fight', 'urban'], plan: planCrossing },
    // (2026-11-16, docs chapter 41) ways of playing (mechanics.js); askOnly and last, so random picks do not shift
    rally: { name: '乗り物で走り回る撃ち合い（バギーと3本の道）', words: ['車で走', '車に乗', '乗り物', 'バギー', 'ジープ', 'ドライブ', '運転', '乗って走', '乗って移動', 'vehicle', 'vehicles', 'buggy', 'driving'], plan: planRally, askOnly: true },
    heist: { name: '宝を守る側と奪う側（宝の部屋）', words: ['攻める側と守る側', '奪う側', '盗む側', '宝を守', '宝を奪', '宝を盗', '秘宝', '財宝', '金庫', '宝物', '持ち帰', 'heist', 'treasure', 'vault'], plan: (stage, o) => planTactical(stage, { ...o, tactical: { type: 'heist' } }), askOnly: true },
    // (round 1 of widening, 2026-11-17) the river skeleton as a harbour's warehouse district (fpsField.js planRiver docks)
    // (round 3 of widening, 2026-11-17) a liner at sea: decks, the cabin corridor and the sun deck (plans/fpsShip.js)
    liner: { name: '客船の甲板と船室', words: ['客船', '豪華客船', 'クルーズ船', 'フェリー', '船の上', '船上', '甲板', '船室', 'デッキと', 'cruise ship', 'ocean liner', 'ship deck'], plan: planLiner, askOnly: true },
    docks: { name: '港の倉庫街（岸壁・倉庫・積まれたコンテナ）', words: ['倉庫街', '港の倉庫', '岸壁', 'コンテナヤード', 'コンテナ置き場', 'コンテナが積', '埠頭', 'ふ頭', '波止場', 'docks', 'shipyard', 'container yard'], plan: (stage, o) => planRiver(stage, { ...o, docks: true }), askOnly: true },
    // (2026-11-18, docs chapter 44) a skeleton put together for the request (plans/assembled.js); chosen by generate.js
    // when a layout is asked for or no type fits, never by words or at random (askOnly, last)
    assembled: { name: '組み立てた骨格（左右対称の3ルート）', words: [], plan: (stage, o) => planAssembled(stage, { ...o, mode: 'fps' }), askOnly: true, assembled: true },
  },
  free: {
    canal: { name: '運河と橋で一周する街', words: ['運河', '橋', '一周', '船着き場', 'canal', 'bridge'], plan: planFree },
    hill: { name: '段々の丘の町', words: ['お寺の参道', '寺の参道', '山寺', '千本鳥居', '丘', '坂', '段々', '斜面', '高台', '山の上', '山あい', '登る町', '石段', 'hillside', 'terrace'], plan: planHillTown },
    lake: { name: '湖を囲む町', words: ['湖', '池', '湖畔', '島', '湖の', 'ほとり', 'lake', 'lakeside', 'pond'], plan: planLakeTown },
    oldtown: { name: '旧市街の広場めぐり', words: ['旧市街', '路地', '石畳', '広場', '碁盤', '街並み', '城下町', '古い町', 'old town', 'alley'], plan: planOldTown },
    harbor: { name: '海に面した港町（灯台と桟橋）', words: ['港', '港町', '漁港', '波止場', '桟橋', '灯台', '防波堤', '海辺', '海沿い', '岸壁', '漁村', 'harbor', 'harbour', 'port', 'pier', 'lighthouse', 'seaside'], plan: planHarbor },
    valley: { name: '崖に挟まれた谷間の村', words: ['谷', '谷間', '渓谷', '崖', '両側が崖', '崖に挟', '滝', '谷底', '川べり', '川辺', '川沿い', '河原', '川が流れ', 'valley', 'gorge', 'ravine', 'cliffs'], plan: planValley },
    walled: { name: '城壁で囲まれた町', words: ['城壁', '城郭', '囲まれた', '囲む壁', '城門', '堀', '城塞都市', '壁の上', '市壁', 'walled', 'city wall', 'ramparts', 'moat', 'fortified town'], plan: planWalled },
    terraces: { name: '段々畑の山村', words: ['段々畑', '棚田', '田んぼ', '茶畑', '山村', '畑', '農村', '田園', 'rice terraces', 'terraced fields', 'paddies', 'farm village'], plan: planTerraces },
    islands: { name: '島めぐり（小島を橋と舟橋でつなぐ）', words: ['島めぐり', '島巡り', '島々', '小島', '群島', '諸島', '島から島', '島を渡', '島をつな', '舟橋', '渡し舟', 'islands', 'archipelago', 'island hopping'], plan: planIslands },
    forest: { name: '森の中の遺跡（曲がりくねる小道）', words: ['森の中の遺跡', '森の遺跡', '遺跡', '廃墟', '木立', '森の奥', '深い森', 'けもの道', '木々の間', '苔むし', 'ruins', 'overgrown', 'deep forest', 'woods'], plan: planForest },
    stacked: { name: '上下に重なる市場の路地', words: ['上下に重なる', '重なる', '立体的', '立体の', '二層', '2層', '上の通り', '屋根の上を歩', '屋根の通り', '路地の上', '空中回廊', '高架の通り', 'stacked', 'layered', 'multi-level', 'two-level'], plan: planStacked },
    // the indoor floor plan as a walk through one house (2026-11-15: rooms named from the request). Last in the list and
    // never drawn at random (askOnly): only its words, the AI or rooms in the request choose it
    mansion: { name: '建物の中を巡る（屋敷・学校・病院の部屋）', words: ['玉座の間', 'お城の中', '城の中を', '水族館の中', '屋敷', 'お屋敷', '洋館', '館の中', '館内', '校舎内', '家の中', '建物の中', '校舎の中', '病院の中', '屋内', '室内', '部屋', '寝室', '台所', '書斎', 'mansion', 'inside the house', 'rooms'], plan: (stage, o) => indoorPlan(stage, { ...o, free: true }), askOnly: true },
    // stage 4 (2026-11-16): the outside of one building, entered by its front door (askOnly, after mansion)
    manor: { name: '洋館の外観と庭（玄関から入れる）', words: ['外観', '洋館のまわり', '屋敷のまわり', '屋敷と墓地', '屋敷のある村', '屋敷の庭', 'お屋敷の庭', '館のまわり', '玄関から', '建物の外', '外から見', 'mansion grounds', 'manor house'], plan: planManor, askOnly: true },
    campus: { name: '校舎の外観と校庭（昇降口から入れる）', words: ['校舎のまわり', '校庭と校舎', '校舎と校庭', '昇降口', '校門', '廃校', '外から眺め', 'schoolyard', 'campus'], plan: planCampus, askOnly: true },
    // (2026-12-09, docs chapter 69) a cave or a passage under ground (plans/cave.js): askOnly and last (vertical.js chooses it)
    cave: { name: '洞窟・地下道（入口から奥へ下る通り道）', words: ['洞窟', '洞穴', '鍾乳洞', '地下道', 'トンネルを', 'cave', 'cavern', 'tunnel'], plan: planCave, askOnly: true },
    // (2026-11-16, docs chapter 41) hide-and-seek in a hedge maze (askOnly, last)
    maze: { name: '迷路の庭（かくれんぼ・生け垣の迷路）', words: ['迷路の庭', '迷路のような庭', '生け垣の迷路', '庭の迷路', '迷路庭園', 'かくれんぼ', '隠れんぼ', 'かくれ鬼', '鬼ごっこ', '生け垣', 'hedge maze', 'maze garden', 'labyrinth', 'hide and seek', 'hide-and-seek'], plan: planMaze, askOnly: true },
    // (2026-11-16) the grassland world's own type: rolling grass, a path past a lone tree, flowers and a pond to a far castle
    meadow: { name: '広い草原を歩く（なだらかな丘と遠くの城）', words: ['動物園', '草原', '大草原', '野原', '原っぱ', '牧草地', 'grassland', 'prairie', 'meadow'], plan: planMeadow, askOnly: true },
    assembled: { name: '組み立てた骨格（依頼ごとの間取り）', words: [], plan: (stage, o) => planAssembled(stage, { ...o, mode: 'free' }), askOnly: true, assembled: true },
  },
  athletic: {
    factory: { name: '4区画の工場（寄り道つき）', words: ['工場', '区画', '寄り道', '隠し', 'factory'], plan: planAthletic },
    ...Object.fromEntries(Object.entries(COURSE_SHAPES).filter(([, s]) => !s.askOnly || s.final).map(([id, s]) => [id, { name: s.name, words: s.words, ...(s.final?{askOnly:true,final:true}:{}), plan: (stage, o) => planCourse(stage, { ...o, course: { ...(o.course || {}), shape: id } }) }])),
    // no rising lava on these two (noEscape), and only the obstacles they can carry (modules)
    sky: { name: '空に浮かぶ小島を跳んでいく', words: ['気球から気球', '気球を渡', '浮かぶ小島', '浮き島', '浮かぶ岩', '宙に浮かぶ', '岩から岩', '小島を跳', '島から島', '島を跳', '空の島', '空中の島', '浮遊島', '雲の上', '島々を', 'floating islands', 'sky islands', 'island hopping'], plan: planSkyIslands, noEscape: true, modules: SKY_MODULES },
    tiers: { name: '落ちると下の段からやり直す多段コース', words: ['落ちても', '落ちると', '下の段', '多段', '段から', 'やり直', '何段', '三段重ね', '3段重ね', '重なった段', '甲板', 'tiers', 'tiered', 'fall to the level below', 'multi-level course'], plan: planTiers, noEscape: true, modules: TIER_MODULES },
    // stage 4 (2026-11-16): rooms crossed on furniture; only asked for (askOnly, last: random picks do not shift)
    rooms: { name: '部屋を家具で渡っていく（床に降りない）', words: ['城の中を跳', '玉座の間をめざ', '玉座の間を目指', '家具を足場', '家具の上', '家具だけ', '家具を跳', '床に降りず', '床に降りない', '床は溶岩', '部屋を順番に', '部屋を抜け', '部屋を渡', '跳び移って進む部屋', 'ベッドや', 'テーブルや棚', '机の上を', '机と椅子を足場', '動く家具', '動くタンス', '動く本棚', 'タンスが動く', '本棚が動く', '家具が動く', '地下牢から抜け出', '牢屋を抜け', 'ダンジョンを抜け', 'お屋敷を進', '屋敷の中を進', 'furniture', 'floor is lava'], plan: planRooms, askOnly: true, noEscape: true, modules: [] },
    indoor_stairs: {name:'階を巡る屋内コース',words:['階を巡る屋内コース'],askOnly:true,final:true,noEscape:true,modules:['climb'],plan:(stage,o)=>{
      const p=indoorPlan(stage,{...o,free:true}),goal=p.districts.find(d=>d.id==='roofdeck')?.p||p.anchors.goal;
      stage.piece('屋内コースのゴール','marker',k=>{k.at(goal[0],goal[1]+1.4,goal[2],0,kk=>star(kk,stage.theme.glow,1));k.marker('goal',goal,'ゴール');});
      return {...p,anchors:{...p.anchors,goal},course:{shape:'indoor_stairs',shapeName:'階を巡る屋内コース',modules:['climb'],escape:null},story:`階段を登り降りして各階の部屋を巡り、最後はスターのある場所へ進むコース。${p.story}`};
    }},
    // (round 2 of widening, 2026-11-17) a course shape asked for only: last, so the random choice is unchanged
    coaster: { name: COURSE_SHAPES.coaster.name, words: COURSE_SHAPES.coaster.words, askOnly: true, plan: (stage, o) => planCourse(stage, { ...o, course: { ...(o.course || {}), shape: 'coaster' } }) },
    assembled: { name: '組み立てた骨格（台地を跳び石で渡る）', words: [], plan: (stage, o) => planAssembled(stage, { ...o, mode: 'athletic' }), askOnly: true, noEscape: true, modules: [], assembled: true },
  },
};

// (2026-12-07, docs chapter 62, A) a whole town or island from one sentence (plans/town.js): never drawn at random and
// chosen by no single word list (generate.js townWanted / the AI's `town` field), so it is added last to every mode
for (const mode of ['fps', 'free', 'athletic']) LAYOUTS[mode].town = { name: '町・島をまるごと（エリアを道・坂・橋でつなぐ）', words: [], plan: (stage, o) => planTown(stage, { ...o, mode }), askOnly: true, town: true };

addVarietyLayouts(LAYOUTS);
export function layoutIds(mode) { return Object.keys(LAYOUTS[mode] || {}); }
