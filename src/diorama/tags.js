// Tags (札): what a piece *is* (a clock tower, a market, a bridge, a room, ...), so a request such as 「風車のある村」
// or 「体育館で撃ち合い」 can be checked against what was actually built. Tags never change a shape.
//
// Where a piece's tags come from (all merged in stageToObjects):
//   - the kit builders that drew it (landmark kind, lamp / tree style, market stall, bridge, conveyor, ...);
//   - its name (NAME_TAGS below: 「灯台」「魚市場」「西の会議室」 ...) and its kind (building, bridge, plaza);
//   - the stage as a whole: the map type (LAYOUT_TAGS: the indoor type is rooms and corridors) and the world's ground.
// The AI reading picks requirement tags only from TAGS, so this list is also what the generator can make today.
// A request for anything not listed (a church, a windmill, a gym) is reported as 「この部品はまだありません」.

import { INDOOR_ROOMS, INDOOR_BUILDINGS, INDOOR_STYLES } from './indoorCatalog.js';
import { FIXTURE_RECIPES } from './indoorFixtures.js';
import { OUTDOOR_WORLDS } from './outdoorCatalog.js';
import { UNDERWATER_WORLDS } from './underwaterCatalog.js';
const underwaterTag = tag => typeof tag === 'string' && tag.startsWith('underwater:') && Object.hasOwn(UNDERWATER_WORLDS, tag.slice(11));
export const TAGS = {
  ...Object.fromEntries(Object.values(OUTDOOR_WORLDS).map(w=>[`outdoor:${w.id}`,w.name])),
  ...Object.fromEntries(Object.values(OUTDOOR_WORLDS).flatMap(w=>w.motifs.map(m=>[`landscape:${m}`,m]))),
  ...Object.fromEntries(Object.entries(INDOOR_ROOMS).map(([id,r])=>[id,r.name])),
  ...Object.fromEntries(Object.values(INDOOR_BUILDINGS).map(b=>[b.id,b.name])),
  ...Object.fromEntries(Object.keys(FIXTURE_RECIPES).map(id=>[`equipment:${id}`,id])),
  ...Object.fromEntries(Object.keys(INDOOR_STYLES).map(id=>[`interior:${id}`,INDOOR_STYLES[id].name])),
  ...Object.fromEntries(Object.values(INDOOR_BUILDINGS).map(b=>[`building-profile:${b.exterior}`,b.name+'の外観'])),
  // landmarks (kit landmark kinds) and other centre pieces
  clocktower: '時計塔', turbine: '発電タービンの塔', pagoda: '五重塔', reactor: '反応炉の塔', keep: '城・要塞（天守・城の塔）',
  pyramid: 'ピラミッド', dome: 'ドーム屋根の建物', forge: '鍛冶場の炉', cake: '大きなケーキ', giant_tree: '大樹',
  lighthouse: '灯台', tower: '塔', watchtower: '見張り台・櫓', sniper_nest: '狙撃台',
  // centre pieces added 2026-11-15 (kitMore.js)
  windmill: '風車', church: '教会', ferris_wheel: '観覧車', school: '学校の校舎',
  // stage 2 (2026-11-16): the new worlds' landmarks and small things
  skyscraper: '高層ビル', manor: '洋館・幽霊屋敷', bathhouse: '湯屋・温泉旅館', kelp: '海藻', coral: 'サンゴ', balloon: '風船',
  bars: '鉄棒', bubbles: '泡', neon_sign: 'ネオンの看板', grave: '墓・墓地', pumpkin: 'かぼちゃ', steam: '湯けむり',
  // stage 3 (2026-11-16, kitParts.js)
  shrine: '神社', torii: '鳥居', stone_lantern: '石灯籠', station: '駅', train: '電車', slide: 'すべり台', swing: 'ブランコ',
  jungle_gym: 'ジャングルジム', seesaw: 'シーソー', playground: '遊具', carousel: 'メリーゴーランド', coaster: 'ジェットコースター',
  fish: '魚', treasure: '宝箱', car: '車・駐車場',
  // town
  house: '家・建物（住宅・店・倉庫）', japanese_house: '和風の家', shop: '店構え', market: '市場・露店・屋台', fountain: '噴水', plaza: '広場',
  garden: '庭・庭園', flower_field: '花畑', field: '畑・田んぼ・茶畑', waterwheel: '水車', street: '大通り・十字路',
  stairs: '階段・石段', lamp: '街灯', lantern: '提灯・灯籠', bench: 'ベンチ', flag: '旗', crate: '木箱', barrel: '樽',
  container: 'コンテナ', maple: '紅葉の木', rock: '岩', planter: '花壇',
  // water and land
  bridge: '橋', canal: '運河', river: '川', lake: '湖', pond: '池', sea: '海', waterfall: '滝', ford: '浅瀬',
  harbor: '港・岸壁', pier: '桟橋', boat: '舟', warehouse: '倉庫', crane: 'クレーン',
  island: '島', cliff: '崖', valley: '谷', ridge: '尾根', hill: '丘', rock_mountain: '岩山',
  forest: '森・木立', tree: '木', sakura: '桜の木', palm: 'ヤシの木', pine: '針葉樹', ruins: '遺跡・廃墟', spring: '泉', stone_circle: '石の輪',
  city_wall: '城壁', moat: '堀', gate: '門', cloud: '雲', snow: '雪の地面', sand: '砂の地面', lava: '溶岩・マグマ',
  // inside buildings
  indoor: '建物の中（屋内）', room: '小部屋（事務室・会議室など）', corridor: '廊下', hall: '建物の中央の広間', office: '事務室', meeting_room: '会議室',
  lab: '研究室', storeroom: '倉庫の部屋', machine_room: '機械室', archive: '資料室', lounge: '休憩室・控え室',
  locker_room: '更衣室', electric_room: '電気室', furniture: '家具', upper_floor: '2階', rooftop: '屋上', atrium: '吹き抜け',
  classroom: '教室', ward: '病室', library: '図書室・図書館', bedroom: '寝室', kitchen: '台所・食堂', study: '書斎',
  gym: '体育館', waiting_room: '待合室', bookshelf: '本棚', bed: 'ベッド',
  // FPS / course pieces
  base: '拠点・出撃地点', bomb_site: '爆弾の設置場所（サイト）', cart: '貨車・トロッコ', rail: '線路', cover: '遮蔽物',
  conveyor: 'ベルトコンベア', gear: '歯車', spring_pad: 'バネ', lift: 'リフト', ring: 'リング', star: 'スター', coin: 'コイン',
  moving_platform: '動く足場', hammer: '振り子ハンマー', rotating_bar: '回転バー', piston: 'ピストン', wind: '強風',
  balance_beam: '平均台', stepping_stones: '踏み石', rolling_barrel: '転がってくる樽', enemy: '敵', blink_platform: '開閉する足場',
  deck: '甲板', checkpoint: '休憩地点（チェックポイント）',
  // ways of playing and places (2026-11-16, docs chapter 41, mechanics.js)
  chandelier: '落ちてくるシャンデリア', ice: '滑る氷の床', snowball: '転がってくる雪玉', vehicle: '乗り物（車・バギー）の乗り場',
  vault: '宝の部屋（守る側と奪う側）', hedge_maze: '生け垣の迷路', hiding_spot: '隠れ場所・物陰',
  amusement_park: '遊園地', ruined_park: '廃墟になった遊園地', grassland: '草原・野原',
  // (2026-11-17) places the town types and the volcano world are, which the AI could not name before
  village: '村・町・集落（家の並ぶ所）', volcano: '火山',
  // (2026-11-17, docs chapter 42) the inside of a building of a world: a school, a haunted mansion, a spaceship, an inn;
  // and the sea floor as a place
  spaceship: '宇宙船・宇宙ステーション（の中）', undersea: '海底・海の底の町',
  // round 1 of widening (2026-11-17, kitExpand.js, athleticRooms.js, backdrops.js)
  temple: '寺（本堂）', bell_tower: '鐘つき堂', candy_house: 'お菓子の家', desk: '机（学校の机・事務机）', blackboard: '黒板',
  earth_view: '窓から見える地球（宇宙の景色）', snow_mountain: '雪山（雪をかぶった山並み）', moving_furniture: '動く家具',
  willow: '柳の木', tent: 'テント（キャンプ場）', campfire: 'たき火', oasis: 'オアシス（ヤシと泉）', alley: '細い路地',
  // round 2 of widening (2026-11-17)
  moon: '月（夜空の満月）', fireworks: '花火', rainbow: '虹',
  tank_room: '水槽の部屋', snowman: '雪だるま', dinosaur: '恐竜（化石）', drawbridge: '跳ね橋', construction: '工事現場', cave: '洞窟', liner: '客船（甲板と船室）', rocket: 'ロケット', spaceport: '宇宙基地（ロケットの発射台）', cow: '牛', farm: '牧場', wind_turbine: '風力発電の風車', hot_air_balloon: '気球', campsite: 'キャンプ場', ski_slope: 'スキー場の斜面（ゲレンデ）', throne_room: '玉座の間', onsen: '温泉街・温泉地', pirate_ship: '海賊船・帆船', ship: '船（大きな船）', dungeon: '地下牢（城の地下）', cell: '牢屋', glass_tunnel: 'ガラスのトンネル・ガラスの通路',   bamboo: '竹林', sunflower: 'ひまわり畑', animal: '動物（キリン・ゾウ・シマウマ）', zoo: '動物園（動物の囲い）', aquarium: '水族館の水槽',
};

// name pattern -> tags. Checked against the piece's name (the label shown in the editor).
const NAME_TAGS = [
  [/時計塔/, ['clocktower', 'tower']], [/灯台/, ['lighthouse', 'tower']], [/見張り塔/, ['tower']],
  // the tower course's centre has a clock face on its side
  [/中央の塔/, ['tower', 'clocktower']],
  [/見張り台|櫓/, ['watchtower']], [/狙撃台/, ['sniper_nest', 'watchtower']],
  [/市場|露店|屋台/, ['market']], [/店構え/, ['shop', 'market']], [/噴水/, ['fountain']], [/広場/, ['plaza']],
  [/庭/, ['garden']], [/花畑/, ['flower_field']], [/畑/, ['field']], [/水車/, ['waterwheel']], [/十字路|大通り/, ['street']], [/路地/, ['alley']],
  [/階段|石段/, ['stairs']], [/橋/, ['bridge']], [/運河/, ['canal']], [/川/, ['river']], [/湖/, ['lake']], [/池/, ['pond']],
  [/港|岸壁|防波堤/, ['harbor']], [/桟橋|突堤/, ['pier']], [/舟|船着き場/, ['boat']],
  [/滝/, ['waterfall']], [/浅瀬/, ['ford']], [/倉庫(?!の家具)/, ['warehouse']], [/クレーン/, ['crane']],
  [/島/, ['island']], [/崖/, ['cliff']], [/谷/, ['valley']], [/尾根/, ['ridge']], [/丘/, ['hill']], [/岩山/, ['rock_mountain']],
  [/森|木立/, ['forest']], [/遺跡|崩れた/, ['ruins']], [/泉/, ['spring']], [/石の輪/, ['stone_circle']],
  [/城壁/, ['city_wall']], [/堀/, ['moat']], [/門/, ['gate']], [/雲/, ['cloud']], [/マグマ|溶岩/, ['lava']],
  [/室|ホール/, ['room', 'indoor']], [/ホール/, ['hall']], [/事務室/, ['office']], [/会議室/, ['meeting_room']], [/研究室/, ['lab']],
  [/(西|東)の倉庫/, ['storeroom']], [/機械室/, ['machine_room']], [/資料室/, ['archive']], [/休憩室|控え室/, ['lounge']],
  [/更衣室/, ['locker_room']], [/電気室/, ['electric_room']], [/家具/, ['furniture', 'indoor']],
  [/教室/, ['classroom']], [/病室/, ['ward']], [/図書室|図書館/, ['library']], [/寝室/, ['bedroom']], [/台所|食堂/, ['kitchen']],
  [/書斎/, ['study']], [/体育館/, ['gym', 'hall', 'room', 'indoor']], [/待合室/, ['waiting_room', 'hall', 'room', 'indoor']], [/社長室/, ['office']],
  [/2階|二階/, ['upper_floor', 'indoor']], [/1階/, ['indoor']], [/屋上/, ['rooftop']], [/吹き抜け/, ['atrium', 'indoor']],
  [/出撃|拠点|搬入口/, ['base']], [/サイト/, ['bomb_site']], [/貨車/, ['cart']], [/線路/, ['rail']], [/遮蔽物|射線を切る壁/, ['cover']],
  [/ベルトコンベア/, ['conveyor']], [/歯車/, ['gear']], [/バネ/, ['spring_pad']], [/リフト/, ['lift']], [/リング/, ['ring']],
  [/動く足場/, ['moving_platform']], [/振り子ハンマー/, ['hammer']], [/回転バー/, ['rotating_bar']], [/ピストン/, ['piston']],
  [/強風/, ['wind']], [/平均台/, ['balance_beam']], [/踏み石|飛び石/, ['stepping_stones']], [/転がってくる樽/, ['rolling_barrel']],
  [/シャンデリア/, ['chandelier']], [/氷の床/, ['ice']], [/雪玉/, ['snowball']], [/乗り場|バギー/, ['vehicle']],
  [/宝の部屋|宝物庫/, ['vault', 'treasure']], [/迷路/, ['hedge_maze', 'garden']], [/隠れ場所|物陰/, ['hiding_spot']],
  [/本堂|お寺|寺院/, ['temple']], [/鐘つき堂|鐘楼/, ['bell_tower']], [/黒板/, ['blackboard']], [/動く家具|動くタンス|動く本棚/, ['moving_furniture', 'moving_platform']],
  [/ガラスのトンネル|ガラスの通路/, ['glass_tunnel']], [/地下牢|牢屋|牢獄/, ['dungeon', 'cell']], [/玉座|王座|謁見の間/, ['throne_room', 'hall', 'room', 'indoor']], [/岬/, ['cliff']], [/敵/, ['enemy']], [/開閉する足場/, ['blink_platform']], [/甲板/, ['deck']], [/休憩の島|中継地点/, ['checkpoint']],
  // the sea pieces are named 「海と島の地形」「港と町の地形」: the sea is the water around them
  [/海と|港と町/, ['sea']],
];

const KIND_TAGS = { building: ['house'], bridge: ['bridge'], plaza: ['plaza'], cover: ['cover'] };

// the map type as a whole (the indoor type's corridors are part of its floor plate, not pieces of their own)
// (the free town types are a village or a town as a whole: 2026-11-17)
const TOWN = ['village'];
export const LAYOUT_TAGS = {
  canal: TOWN, hill: TOWN, lake: TOWN, valley: TOWN, walled: TOWN, terraces: TOWN,
  // (2026-11-17) the old town's lanes and the stacked market's alleys are narrow alleys
  oldtown: ['village', 'alley'], stacked: ['village', 'alley'],
  indoor: ['indoor', 'room', 'corridor'],
  mansion: ['indoor', 'room', 'corridor'],
  vertical: ['indoor', 'upper_floor', 'rooftop', 'atrium'],
  push: ['cart', 'rail'],
  harbor: ['sea', 'harbor', 'village'],
  docks: ['sea', 'harbor', 'warehouse'],
  liner: ['liner', 'ship', 'deck', 'sea', 'corridor'],
  islands: ['sea', 'island', 'village'],
  crossing: ['street', 'alley'],
  sniper: ['valley', 'ridge', 'cliff'],
  tiers: ['deck'],
  // the sky course is jumping from island to island (the islands are its stepping stones); the tower course ends on
  // the top of the tower
  sky: ['island', 'stepping_stones'],
  tower: ['tower', 'rooftop'],
};
// the world's ground (snow fields, desert sand, lava)
const GROUND_TAGS = { snow: ['snow'], desert: ['sand'], volcanic: ['lava'] };
// (2026-11-16) worlds that are a place by themselves
const THEME_TAGS = { forest_village: ['forest'], onsen_town: ['onsen'], amusement_park: ['amusement_park'], ruined_park: ['amusement_park', 'ruined_park', 'ruins'], grassland: ['grassland'], volcano_forge: ['volcano'], undersea: ['undersea'] };
// (2026-11-17, docs chapter 42) a type that is the inside of one building is, in these worlds, the inside of that
// building: the indoor FPS in the school world is inside a school, the room course in the haunted world inside a haunted
// mansion, the indoor FPS in the space station world inside a spaceship
const INDOOR_LAYOUTS = new Set(['indoor', 'mansion', 'rooms', 'vertical']);
const INDOOR_THEME_TAGS = { medieval_castle: ['keep'], school: ['school'], haunted: ['manor'], scifi_station: ['spaceship'], onsen_town: ['bathhouse'] };

export function tagsForPiece(piece, theme) {
  const out = new Set(piece.tags || []);
  for (const [re, tags] of NAME_TAGS) if (re.test(piece.name)) for (const t of tags) out.add(t);
  for (const t of KIND_TAGS[piece.kind] || []) out.add(t);
  if (piece.kind === 'terrain' && theme) for (const t of GROUND_TAGS[theme.base] || []) out.add(t);
  if (piece.kind === 'terrain' && theme) for (const t of THEME_TAGS[theme.id] || []) out.add(t);
  return [...out].filter(t => TAGS[t] || underwaterTag(t)).sort();
}

// every tag a generated stage has: its pieces' tags, its markers (休憩地点) and its map type
export function stageTags(objects = [], layout = null, themeId = null) {
  const out = new Set(LAYOUT_TAGS[layout] || []);
  if (INDOOR_LAYOUTS.has(layout)) for (const t of INDOOR_THEME_TAGS[themeId] || []) out.add(t);
  // the room course is the rooms of one house (its story: 屋敷の部屋), unless the world is a school
  if (layout === 'rooms' && themeId !== 'school' && themeId !== 'medieval_castle') out.add('manor');
  // (round 3) the course down the snowy slopes is a ski slope
  if (layout === 'descent' && themeId === 'snow_fortress') out.add('ski_slope');
  for (const o of objects) {
    for (const t of o.diorama?.tags || []) {
      // A planned world or a retained label is not evidence after its scenery
      // was deleted. Only the actual motif parts made by that builder count.
      if (!underwaterTag(t) || o.diorama.parts?.some(p => p.underwaterWorld === t.slice(11))) out.add(t);
    }
    if (o.role === 'checkpoint') out.add('checkpoint');
  }
  return out;
}
