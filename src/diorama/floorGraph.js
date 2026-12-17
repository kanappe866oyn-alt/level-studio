// (2026-12-01, docs chapter 60, stage 1) Floor plans from a graph of rooms.
// The order form (the AI's contents.floorplan, or the local reading below) says which rooms a building has and which
// connect: names, kinds, how big (small / medium / large), dead ends, symmetric or not. Never coordinates. This file:
//   roomGraph     the graph for one build: the AI's rooms and links, or a building's own set (school, hospital, castle,
//                 house, inn, office ...) with the asked rooms in it; which optional rooms come and how many, from the seed
//   rewriteGraph  rules that change the graph a little on each build (a loop, a room split in two, a second corridor,
//                 a store room off a room), so the same order gives other plans
//   layoutGraph   the graph onto a grid of 4 m cells: an outline (rectangle, L, U, T, a court round a garden) from the
//                 rooms' total size; rooms seeded next to the room they link to and grown as rectangles; the rest of the
//                 outline given to rooms; a door on a shared wall for every link. Symmetric (one half mirrored) only
//                 when asked. Several tries from the seed; the first one that keeps every link wins.
// Pure data, no stage pieces (plans/indoorGraph.js builds the walls and rooms).
import { createRng, hashString } from './rng.js';
import { ROOM_KINDS, HALL_KINDS } from './contents.js';

export const GRID_COLS = 16, GRID_ROWS = 11;
// an FPS plan that is not mirrored needs its two teams this near to even on the door graph (the walk check asks 0.85)
export const FAIR = 0.93;
// (2026-12-04, docs chapter 61 stage 4) hallSmall: a walk's hall drawn small (4-6 cells) four times in ten
const SIZES = { small: [2, 2], medium: [3, 4], large: [5, 7], hall: [8, 12], hallSmall: [4, 6], corridor: [4, 7], entrance: [2, 4] };

// ---- the building kinds and their rooms (the local reading) ----
// r(name, kind, size, attach, { n: [min, max] count, p: chance it comes, dead: a dead end })
// (2026-12-04, docs chapter 61 stage 1) must: the room always comes and its link to `attach` must hold (buildingRules.js)
import { INDOOR_BUILDINGS, indoorBuildingWord } from './indoorCatalog.js';
const r = (name, kind, size, attach = 'hub', o = {}) => ({ name, kind, size, attach, n: o.n || [1, 1], p: o.p ?? 1, dead: !!o.dead, must: !!o.must });
export const BUILDINGS = {
  ...Object.fromEntries(Object.values(INDOOR_BUILDINGS).map(b => [b.id, {
    name:b.name, entrance:['玄関','room'], hubs:b.layout==='spine'?[['廊下','corridor'],['ホールと廊下','both']]:[[ROOM_KINDS[b.hall].name,'hall']],
    hall:[ROOM_KINDS[b.hall].name,b.hall], rooms:b.rooms.map(id=>r(ROOM_KINDS[id].name,id,'medium','hub',{must:true})),
  }])),
  house: {
    name: '屋敷', entrance: ['玄関ホール', 'room'], hubs: [['廊下', 'corridor'], ['大広間', 'hall'], ['広間と廊下', 'both']], hall: ['大広間', 'hall'],
    rooms: [r('食堂', 'dining', 'large', 'hub', { must: true }), r('台所', 'kitchen', 'medium', '食堂', { must: true }), r('居間', 'lounge', 'medium', 'hub', { p: 0.85 }),
      r('書斎', 'study', 'small', '居間', { p: 0.8, dead: true }), r('寝室', 'bedroom', 'medium', 'hub', { n: [1, 3], must: true }), r('客間', 'room', 'medium', 'hub', { p: 0.6 }),
      r('図書室', 'library', 'medium', 'hub', { p: 0.4 }), r('納戸', 'storeroom', 'small', 'hub', { p: 0.6, dead: true }), r('浴室', 'bath', 'small', 'hub', { p: 0.5, dead: true }),
      r('子ども部屋', 'bedroom', 'small', 'hub', { p: 0.35 }), r('衣装部屋', 'room', 'small', '寝室', { p: 0.35, dead: true })],
  },
  school: {
    name: '学校', entrance: ['昇降口', 'locker_room'], hubs: [['廊下', 'corridor'], ['廊下', 'corridor2']], hall: ['ホール', 'hall'],
    rooms: [r('教室', 'classroom', 'medium', 'hub', { n: [3, 6] }), r('職員室', 'office', 'medium'), r('保健室', 'ward', 'small', 'hub', { dead: true }),
      r('図書室', 'library', 'medium', 'hub', { p: 0.7 }), r('理科室', 'lab', 'medium', 'hub', { p: 0.6 }), r('音楽室', 'classroom', 'medium', 'hub', { p: 0.5 }),
      r('体育館', 'gym', 'large', 'hub', { p: 0.35 }), r('倉庫', 'storeroom', 'small', 'hub', { p: 0.5, dead: true }), r('校長室', 'office', 'small', '職員室', { p: 0.6, dead: true })],
  },
  hospital: {
    name: '病院', entrance: ['玄関', 'room'], hubs: [['待合室と廊下', 'both'], ['廊下', 'corridor']], hall: ['待合室', 'waiting_room'],
    rooms: [r('病室', 'ward', 'medium', 'hub', { n: [3, 6] }), r('診察室', 'office', 'small', 'hub', { n: [1, 3] }), r('ナースステーション', 'office', 'small'),
      r('薬局', 'archive', 'small', 'hub', { p: 0.7, dead: true }), r('手術室', 'lab', 'medium', 'hub', { p: 0.5, dead: true }), r('検査室', 'lab', 'small', 'hub', { p: 0.5 }),
      r('休憩室', 'lounge', 'small', 'hub', { p: 0.5 }), r('倉庫', 'storeroom', 'small', 'hub', { p: 0.5, dead: true })],
  },
  castle: {
    name: '城', symmetric: true, entrance: ['城門の間', 'room'], hubs: [['大広間', 'hall'], ['広間と回廊', 'both']], hall: ['大広間', 'hall'],
    rooms: [r('玉座の間', 'throne_room', 'large', '大広間', { dead: true, must: true }), r('兵の詰所', 'locker_room', 'medium'), r('武器庫', 'storeroom', 'small', '兵の詰所', { dead: true }),
      r('食堂', 'dining', 'large', 'hub', { p: 0.8 }), r('台所', 'kitchen', 'medium', '食堂', { p: 0.7 }), r('王の寝室', 'bedroom', 'medium', 'hub', { p: 0.8, dead: true }),
      r('礼拝堂', 'room', 'medium', 'hub', { p: 0.4 }), r('図書室', 'library', 'medium', 'hub', { p: 0.4 }), r('地下牢', 'cell', 'small', 'hub', { p: 0.35, dead: true })],
  },
  inn: {
    name: '旅館', entrance: ['玄関', 'room'], hubs: [['廊下', 'corridor'], ['廊下', 'corridor2']], hall: ['ロビー', 'lounge'],
    rooms: [r('帳場', 'office', 'small', 'entrance', { dead: true }), r('客室', 'bedroom', 'medium', 'hub', { n: [3, 6] }), r('大浴場', 'bath', 'large', 'hub', { dead: true }),
      r('宴会場', 'dining', 'large', 'hub', { p: 0.8 }), r('台所', 'kitchen', 'medium', '宴会場', { p: 0.6 }), r('売店', 'storeroom', 'small', 'hub', { p: 0.5 })],
  },
  office: {
    name: 'オフィス', entrance: ['受付', 'room'], hubs: [['廊下', 'corridor'], ['ロビーと廊下', 'both']], hall: ['ロビー', 'hall'],
    rooms: [r('事務室', 'office', 'medium', 'hub', { n: [2, 4] }), r('会議室', 'meeting_room', 'medium', 'hub', { n: [1, 3] }), r('社長室', 'office', 'medium', 'hub', { dead: true }),
      r('給湯室', 'kitchen', 'small', 'hub', { p: 0.7, dead: true }), r('資料室', 'archive', 'small', 'hub', { p: 0.6 }), r('休憩室', 'lounge', 'small', 'hub', { p: 0.6 }),
      r('倉庫', 'storeroom', 'small', 'hub', { p: 0.5, dead: true }), r('機械室', 'machine_room', 'small', 'hub', { p: 0.4, dead: true })],
  },
  facility: {
    name: '施設', entrance: ['入口', 'room'], hubs: [['廊下', 'corridor'], ['ホールと廊下', 'both']], hall: ['中央ホール', 'hall'],
    rooms: [r('倉庫', 'storeroom', 'medium', 'hub', { n: [1, 2] }), r('事務室', 'office', 'medium'), r('機械室', 'machine_room', 'medium'), r('研究室', 'lab', 'medium', 'hub', { p: 0.7 }),
      r('電気室', 'electric_room', 'small', 'hub', { p: 0.6, dead: true }), r('資料室', 'archive', 'small', 'hub', { p: 0.6 }), r('更衣室', 'locker_room', 'small', 'hub', { p: 0.6 }),
      r('休憩室', 'lounge', 'small', 'hub', { p: 0.6 }), r('会議室', 'meeting_room', 'medium', 'hub', { p: 0.5 })],
  },
  aquarium: {
    name: '水族館', entrance: ['入口', 'room'], hubs: [['順路', 'corridor'], ['大水槽の広間', 'hall']], hall: ['大水槽の広間', 'tank_room'],
    rooms: [r('水槽の部屋', 'tank_room', 'medium', 'hub', { n: [3, 5] }), r('休憩室', 'lounge', 'small', 'hub', { p: 0.7 }), r('売店', 'storeroom', 'small', 'hub', { p: 0.6, dead: true })],
  },
  museum: {
    name: '美術館', entrance: ['入口', 'room'], hubs: [['回廊', 'corridor'], ['ホール', 'hall']], hall: ['ホール', 'hall'],
    rooms: [r('展示室', 'gallery', 'medium', 'hub', { n: [3, 6] }), r('休憩室', 'lounge', 'small', 'hub', { p: 0.7 }), r('倉庫', 'storeroom', 'small', 'hub', { p: 0.6, dead: true })],
  },
  library: {
    name: '図書館', entrance: ['入口', 'room'], hubs: [['閲覧室', 'hall'], ['廊下', 'corridor']], hall: ['閲覧室', 'library'],
    rooms: [r('書庫', 'archive', 'medium', 'hub', { n: [2, 4] }), r('事務室', 'office', 'small'), r('読書室', 'library', 'medium', 'hub', { p: 0.7 }), r('休憩室', 'lounge', 'small', 'hub', { p: 0.5 })],
  },
  // (2026-12-07, docs chapter 62) the buildings of a town one walks into (their rules: buildingRules.js)
  // (2026-12-07, docs chapter 62) a family home of a town: in by the genkan to the living room; the dining room with its
  // kitchen; bedrooms (upstairs too: addUpperFloors with BUILDING_RULES.home)
  home: { name: '家', entrance: ['玄関', 'room'], hubs: [['居間', 'hall']], hall: ['居間', 'lounge'],
    rooms: [r('食堂', 'dining', 'medium', 'hub', { must: true }), r('台所', 'kitchen', 'small', '食堂', { must: true }), r('寝室', 'bedroom', 'medium', 'hub', { must: true }), r('浴室', 'bath', 'small', 'hub', { p: 0.7, dead: true }), r('納戸', 'storeroom', 'small', 'hub', { p: 0.3, dead: true })] },
  shop: { name: '商店', entrance: ['店先', 'room'], hubs: [['売り場', 'hall']], hall: ['売り場', 'shop_floor'],
    rooms: [r('倉庫', 'storeroom', 'small', 'hub', { dead: true, must: true }), r('レジ', 'office', 'small', 'hub', { p: 0.5 }), r('事務所', 'office', 'small', 'hub', { p: 0.5, dead: true }), r('休憩室', 'lounge', 'small', 'hub', { p: 0.4, dead: true })] },
  bakery: { name: 'パン屋', entrance: ['店先', 'room'], hubs: [['売り場', 'hall']], hall: ['売り場', 'shop_floor'],
    rooms: [r('工房', 'kitchen', 'medium', 'hub', { must: true }), r('粉の倉庫', 'storeroom', 'small', '工房', { p: 0.8, dead: true }), r('休憩室', 'lounge', 'small', 'hub', { p: 0.4, dead: true }), r('イートイン', 'dining', 'small', 'hub', { p: 0.4 })] },
  cafe: { name: 'カフェ', entrance: ['入口', 'room'], hubs: [['客席', 'hall']], hall: ['客席', 'dining'],
    rooms: [r('厨房', 'kitchen', 'medium', 'hub', { must: true }), r('カウンター席', 'lounge', 'small', 'hub', { p: 0.6 }), r('化粧室', 'bath', 'small', 'hub', { p: 0.8, dead: true }), r('倉庫', 'storeroom', 'small', '厨房', { p: 0.5, dead: true })] },
  diner: { name: '食堂', entrance: ['入口', 'room'], hubs: [['客席', 'hall']], hall: ['客席', 'dining'],
    rooms: [r('厨房', 'kitchen', 'medium', 'hub', { must: true }), r('座敷', 'room', 'medium', 'hub', { p: 0.6 }), r('倉庫', 'storeroom', 'small', '厨房', { p: 0.6, dead: true }), r('化粧室', 'bath', 'small', 'hub', { p: 0.6, dead: true })] },
  station: { name: '駅', entrance: ['駅前口', 'room'], hubs: [['コンコース', 'hall'], ['コンコースと通路', 'both']], hall: ['コンコース', 'hall'],
    rooms: [r('改札', 'office', 'small', 'hub', { must: true }), r('切符売り場', 'office', 'small', 'hub', { must: true }), r('待合室', 'lounge', 'medium', 'hub', { must: true }), r('駅務室', 'office', 'small', '改札', { p: 0.8, dead: true }),
      r('売店', 'shop_floor', 'small', 'hub', { p: 0.7 }), r('化粧室', 'bath', 'small', 'hub', { p: 0.6, dead: true }), r('倉庫', 'storeroom', 'small', 'hub', { p: 0.4, dead: true })] },
  church: { name: '教会', entrance: ['玄関', 'room'], hubs: [['礼拝堂', 'hall']], hall: ['礼拝堂', 'chapel'],
    rooms: [r('聖具室', 'storeroom', 'small', 'hub', { dead: true, must: true }), r('司祭の部屋', 'study', 'small', 'hub', { p: 0.8, dead: true }), r('告解室', 'room', 'small', 'hub', { p: 0.5, dead: true }), r('集会室', 'meeting_room', 'medium', 'hub', { p: 0.5 })] },
  shrine: { name: '神社', entrance: ['向拝', 'room'], hubs: [['拝殿', 'hall']], hall: ['拝殿', 'hall'],
    rooms: [r('本殿', 'sanctum', 'medium', 'hub', { dead: true, must: true }), r('社務所', 'office', 'small', 'hub', { must: true }), r('授与所', 'shop_floor', 'small', 'hub', { p: 0.7, dead: true }), r('神楽の間', 'room', 'medium', 'hub', { p: 0.4 })] },
  temple: { name: 'お寺', entrance: ['玄関', 'room'], hubs: [['本堂', 'hall'], ['本堂と廊下', 'both']], hall: ['本堂', 'sanctum'],
    rooms: [r('庫裏', 'kitchen', 'medium', 'hub', { must: true }), r('客殿', 'room', 'medium', 'hub', { p: 0.7 }), r('書院', 'study', 'small', 'hub', { p: 0.6, dead: true }), r('宝物殿', 'gallery', 'medium', 'hub', { p: 0.5, dead: true }), r('納戸', 'storeroom', 'small', 'hub', { p: 0.4, dead: true })] },
  factory: { name: '工場', entrance: ['入口', 'room'], hubs: [['作業場', 'hall'], ['作業場と通路', 'both']], hall: ['作業場', 'workshop'],
    rooms: [r('事務所', 'office', 'small', 'hub', { must: true }), r('倉庫', 'storeroom', 'medium', 'hub', { must: true }), r('更衣室', 'locker_room', 'small', 'hub', { p: 0.7, dead: true }), r('機械室', 'machine_room', 'small', 'hub', { p: 0.6, dead: true }),
      r('休憩室', 'lounge', 'small', 'hub', { p: 0.5 }), r('検査室', 'lab', 'small', 'hub', { p: 0.4, dead: true })] },
  warehouse: { name: '倉庫', entrance: ['搬入口', 'room'], hubs: [['荷さばき場', 'hall']], hall: ['荷さばき場', 'storeroom'],
    rooms: [r('倉庫', 'storeroom', 'medium', 'hub', { n: [2, 3], must: true }), r('事務所', 'office', 'small', 'hub', { must: true }), r('休憩室', 'lounge', 'small', 'hub', { p: 0.5, dead: true }), r('冷蔵室', 'storeroom', 'small', 'hub', { p: 0.3, dead: true })] },
  lighthouse: { name: '灯台', entrance: ['入口', 'room'], hubs: [['階段の間', 'hall']], hall: ['階段の間', 'hall'],
    rooms: [r('灯台守の部屋', 'bedroom', 'small', 'hub', { must: true }), r('物置', 'storeroom', 'small', 'hub', { p: 0.7, dead: true })] },
  tower: { name: '塔', entrance: ['入口', 'room'], hubs: [['塔の広間', 'hall']], hall: ['塔の広間', 'hall'],
    rooms: [r('見張り部屋', 'room', 'small', 'hub', { must: true }), r('倉庫', 'storeroom', 'small', 'hub', { p: 0.7, dead: true })] },
  spacebase: { name: '宇宙ステーション', entrance: ['エアロック', 'locker_room'], hubs: [['通路', 'corridor'], ['司令室と通路', 'both']], hall: ['司令室', 'hall'],
    rooms: [r('居住区', 'bedroom', 'medium', 'hub', { n: [2, 3], must: true }), r('機械室', 'machine_room', 'medium', 'hub', { must: true }), r('研究室', 'lab', 'medium', 'hub', { p: 0.8 }), r('食堂', 'dining', 'medium', 'hub', { p: 0.7 }),
      r('医務室', 'ward', 'small', 'hub', { p: 0.5, dead: true }), r('発電室', 'electric_room', 'small', 'hub', { p: 0.5, dead: true }), r('倉庫', 'storeroom', 'small', 'hub', { p: 0.6, dead: true })] },
};
// (2026-12-07, docs chapter 62) the new kinds' words come before the old catch-alls (施設・倉庫・家)
const BUILDING_WORDS = [['spacebase', /宇宙ステーション|宇宙基地|スペースステーション/], ['castle', /城|宮殿|王様|王宮/], ['hospital', /病院|診療所|医院/], ['school', /学校|校舎|教室/], ['inn', /旅館|宿屋|ホテル/],
  ['aquarium', /水族館/], ['museum', /美術館|博物館/], ['library', /図書館/], ['office', /オフィス|会社|社長室|会議室/],
  ['station', /駅(?!前広場)/], ['church', /教会|聖堂|チャペル/], ['shrine', /神社|お宮/], ['temple', /お寺|寺院|本堂/], ['lighthouse', /灯台/], ['factory', /工場/], ['warehouse', /倉庫(?!の部屋)/],
  ['bakery', /パン屋/], ['cafe', /カフェ|喫茶/], ['diner', /レストラン|定食屋|大衆食堂|食堂の中/], ['shop', /商店|お店|雑貨屋|本屋/], ['tower', /(?<!時計|五重|鉄)塔(?!の(?:周り|まわり))|タワー/],
  ['facility', /施設|研究所|工場|基地|地下|倉庫/], ['house', /屋敷|洋館|館|家|邸宅|お化け|幽霊/]];
const BASEMENT_WORDS = /地下(\s*[1-2１２一二]\s*階|室|の(部屋|階|倉庫|書庫|蔵)|倉庫|蔵|(へ|に)(降|下|お|も)|(が|も)ある|のある|つき|付き|まで)/g;
const FROM_INTERIOR = { hospital: 'hospital', school: 'school', office: 'office', mansion: 'house', library: 'library', dungeon: 'castle' };
export function buildingOf(text = '', contents = null, free = true) {
  // (2026-12-07, docs chapter 62) the AI's order form names the kind (contents.building)
  // (2026-12-09, docs chapter 69) a basement named (「地下室のあるお屋敷」「学校の地下1階」) is a floor under the building,
  // not the facility kind of 「地下施設」: those words are left out when the kind is read
  const t = String(text || '').replace(BASEMENT_WORDS, '');
  const indoor = indoorBuildingWord(t);
  if (indoor) return indoor;
  const w = BUILDING_WORDS.find(([, re]) => re.test(t));
  if (w) return w[0];
  if (contents?.building && BUILDINGS[contents.building]) return contents.building;
  if (contents?.interior && FROM_INTERIOR[contents.interior]) return FROM_INTERIOR[contents.interior];
  return free ? 'house' : 'facility';
}
// symmetric only when the request asks: a castle or palace (free), a match words for the FPS (対戦・チーム戦・5対5・
// 公平), or the words 左右対称 / シンメトリー
export function wantsSymmetry(text = '', building, fps) {
  const t = String(text || '');
  if (/左右対称|シンメトリ|対称/.test(t)) return true;
  if (fps) return /対戦|チーム戦|[0-9０-９一二三四五六七八九十]+対[0-9０-９一二三四五六七八九十]+|公平|大会|競技/.test(t);
  return !!BUILDINGS[building]?.symmetric;
}

const kindOk = k => !!ROOM_KINDS[k] || !!HALL_KINDS[k] || k === 'corridor';
const sizeOf = (rng, size) => { const [a, b] = SIZES[size] || SIZES.medium; return rng.int(a, b); };

// The graph for one build. Nodes: { name, kind, role: entrance | hall | corridor | room | spawn | garden, size (cells),
// dead, asked }; links: [a, b] node indices (a tree from the entrance plus a few loops).
// `fps`: two spawn rooms take the entrance's place, the hall is the place both fight for.
export function roomGraph({ contents = null, text = '', free = true, rng, half = false, stairs = false, building: kind = null, slim: slimAsked = false }) {
  const fps = !free;
  // (2026-12-07, docs chapter 62) `building`: a town's building says its own kind
  const building = kind && BUILDINGS[kind] ? kind : buildingOf(text, contents, free);
  const B = BUILDINGS[building];
  const nodes = [], links = [];
  const add = (n, parent) => { nodes.push(n); if (parent !== undefined && parent >= 0) links.push([parent, nodes.length - 1]); return nodes.length - 1; };
  const fp = contents?.floorplan;
  if (fp?.rooms?.length >= 2) {
    // the AI's own rooms and links (names, kinds and sizes; the first room is the way in)
    const byName = new Map();
    fp.rooms.forEach((rm, i) => {
      const role = i === 0 ? (fps ? 'spawn' : 'entrance') : rm.kind === 'corridor' ? 'corridor' : rm.kind === 'hall' || HALL_KINDS[rm.kind] && rm.size === 'large' && !nodes.some(n => n.role === 'hall') ? 'hall' : 'room';
      byName.set(rm.name, add({ name: rm.name, kind: rm.kind === 'hall' || rm.kind === 'corridor' ? rm.kind : rm.kind, role, size: sizeOf(rng, role === 'corridor' ? 'corridor' : role === 'hall' ? 'hall' : role === 'entrance' ? 'entrance' : rm.size), dead: !!rm.dead, asked: true }));
    });
    for (const l of fp.links || []) { const a = byName.get(l.from), b = byName.get(l.to); if (a !== undefined && b !== undefined && a !== b && !links.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) links.push([a, b]); }
    // rooms no link reaches hang off the nearest room before them
    for (let i = 1; i < nodes.length; i++) if (!links.some(([a, b]) => a === i || b === i)) links.push([nodes[i - 1].role === 'corridor' || nodes[i - 1].role === 'hall' ? i - 1 : 0, i]);
    if (!nodes.some(n => n.role === 'hall')) { const h = nodes.findIndex((n, i) => i > 0 && !n.dead && n.role === 'room'); if (h > 0) { nodes[h].role = 'hall'; nodes[h].size = sizeOf(rng, 'hall'); } }
    if (fps) addSecondSpawn(nodes, links, add, rng);
    if (free && nodes.length < 6 && /鍵|カギ|錠前/.test(text)) {
      add({ name: '鍵を探す物置', kind: 'storeroom', role: 'room', size: 2, dead: true, asked: false, must: true }, 0);
    }
    if (stairs && !nodes.some(n => n.role === 'stairs')) {
      const hub = nodes.findIndex(n => n.role === 'hall' || n.role === 'corridor');
      add({ name: '階段', kind: 'stairs', role: 'stairs', size: 2, dead: true, must: true }, Math.max(0, hub));
    }
    return { nodes, links, building, from: 'ai' };
  }
  // the local reading: the building's own set
  const hallKind = contents?.hall && HALL_KINDS[contents.hall] ? contents.hall : B.hall[1];
  const hallName = contents?.hall && HALL_KINDS[contents.hall] ? HALL_KINDS[contents.hall] : B.hall[0];
  const root = add(fps ? { name: '西の出撃室', kind: 'room', role: 'spawn', size: 3, dead: false } : { name: B.entrance[0], kind: B.entrance[1], role: 'entrance', size: slimAsked && building === 'tower' && !fps ? 2 : sizeOf(rng, 'entrance'), dead: false });
  // the hub: a corridor, the big room, or both (the big room first, a corridor beyond it); an FPS always has the hall
  const drawnHub = fps ? rng.pick(['hall', 'both', 'both']) : rng.pick(B.hubs)[1];
  // A named central room must exist even when this seed drew a corridor hub.
  const hubKind = contents?.hall && HALL_KINDS[contents.hall] && !['hall','both'].includes(drawnHub) ? 'both' : drawnHub;
  const hubs = [];
  let hall = -1;
  // (2026-12-10, docs chapter 71) a slim tower (TOWER_SIDE, the user chose both shapes: slim or wide by the seed) has
  // a small hall
  const slim = slimAsked && building === 'tower' && !fps;
  if (hubKind === 'hall' || hubKind === 'both' || fps) hall = add({ name: hallName, kind: hallKind, role: 'hall', size: sizeOf(rng, slim || (!fps && rng.chance(0.4)) ? 'hallSmall' : 'hall'), dead: false, asked: !!contents?.hall }, root), hubs.push(hall);
  if (hubKind !== 'hall') {
    const c = add({ name: '廊下', kind: 'corridor', role: 'corridor', size: sizeOf(rng, 'corridor'), dead: false }, hall >= 0 ? hall : root);
    hubs.push(c);
    if (hubKind === 'corridor2') hubs.push(add({ name: '奥の廊下', kind: 'corridor', role: 'corridor', size: sizeOf(rng, 'corridor'), dead: false }, c));
  }
  // the rooms: every asked room as many times as asked, then the building's own rooms by chance
  const asked = (contents?.rooms || []).filter(x => x.kind !== 'room' || x.count);
  const list = [];
  // (a mirrored plan builds one half: half of every count)
  for (const a of asked) {
    // (an asked room the building knows keeps the building's link: 台所 asked still opens into 食堂)
    const own = B.rooms.find(t => t.name === (a.name || ROOM_KINDS[a.kind]?.name));
    for (let i = 0; i < Math.max(1, Math.ceil(Math.min(16, a.count || 1) / (half ? 2 : 1))); i++) list.push({ name: a.name || ROOM_KINDS[a.kind]?.name || '部屋', kind: a.kind, size: 'medium', attach: own?.must ? own.attach : 'hub', must: !!own?.must, dead: false, asked: true });
  }
  for (const t of B.rooms) {
    if (asked.some(a => a.kind === t.kind && (a.name === t.name || !a.name))) continue;
    if (!rng.chance(t.p)) continue;
    const n = rng.int(t.n[0], t.n[1]);
    for (let i = 0; i < (half ? Math.ceil(n / 2) : n); i++) list.push({ ...t });
  }
  if (half) { const opt = list.filter(x => !x.asked && x.p < 1); for (const x of opt.slice(0, Math.floor(opt.length / 2))) list.splice(list.indexOf(x), 1); }
  // keep it buildable: at most 22 rooms besides the hubs (a 16 x 11 grid of 4 m cells)
  const keep = list.filter(x => x.asked || x.must).concat(rng.shuffle(list.filter(x => !x.asked && !x.must))).slice(0, half ? 11 : 22);
  const order = list.filter(x => keep.includes(x));
  // (a room that opens into another comes after it, so its link can be made: 台所 after 食堂)
  for (let i = 0, guard = 0; i < order.length && guard < 200; i++, guard++) {
    const t = order[i];
    const j = t.attach !== 'hub' && t.attach !== 'entrance' ? order.findIndex(o => o.name === t.attach) : -1;
    if (j > i) { order.splice(i, 1); order.splice(j, 0, t); i--; }
  }
  const named = new Map();
  for (const t of order) {
    const sameName = order.filter(o => o.name === t.name).length > 1;
    const k = (named.get(t.name) || 0) + 1;
    named.set(t.name, k);
    const parent = t.attach === 'entrance' ? root : t.attach === 'hub' ? rng.pick(hubs) : nodes.findIndex(nd => nd.name === t.attach || nd.name === `${t.attach}1`);
    add({ name: sameName ? `${t.name}${k}` : t.name, kind: t.kind, role: 'room', size: sizeOf(rng, t.size), dead: t.dead, asked: !!t.asked, must: !!t.must && t.attach !== 'hub' }, parent >= 0 ? parent : rng.pick(hubs));
  }
  if (fps) addSecondSpawn(nodes, links, add, rng);
  // (2026-12-04, docs chapter 61) a house with floors above: the stairs, two cells in a row off the hall (or the hub)
  if (stairs) add({ name: '階段', kind: 'stairs', role: 'stairs', size: 2, dead: true, must: true }, hall >= 0 ? hall : hubs[0]);
  return { nodes, links, building, from: 'local', slim };
}
// the FPS's other spawn: linked to the hall's side away from the first spawn through a room or the hall itself
function addSecondSpawn(nodes, links, add, rng) {
  const hall = nodes.findIndex(n => n.role === 'hall');
  const roomsOnHall = links.filter(([a, b]) => a === hall || b === hall).map(([a, b]) => (a === hall ? b : a)).filter(i => nodes[i].role === 'room' && !nodes[i].dead);
  const via = roomsOnHall.length && rng.chance(0.6) ? rng.pick(roomsOnHall) : hall;
  add({ name: '東の出撃室', kind: 'room', role: 'spawn', size: 3, dead: false }, via);
}

// rules that rewrite the graph a little (each build draws which and where): a loop between two rooms apart, a big room
// split in two, a second corridor that takes some of a hub's rooms, a small store room off a room
export function rewriteGraph(g, rng, { max = 3 } = {}) {
  const nodes = g.nodes.map(n => ({ ...n })), links = g.links.map(l => [...l]);
  const applied = [];
  const nb = i => links.filter(([a, b]) => a === i || b === i).map(([a, b]) => (a === i ? b : a));
  const rules = {
    loop: () => {
      const open = nodes.map((n, i) => i).filter(i => !nodes[i].dead && nodes[i].role !== 'spawn' && nodes[i].role !== 'entrance');
      const pairs = [];
      for (const a of open) for (const b of open) if (a < b && !nb(a).includes(b) && distance(links, nodes.length, a, b) >= 3) pairs.push([a, b]);
      if (!pairs.length) return false;
      links.push([...rng.pick(pairs), 'loop']);
      return true;
    },
    split: () => {
      const big = nodes.map((n, i) => i).filter(i => nodes[i].role === 'room' && nodes[i].size >= 4 && !nodes[i].asked);
      if (!big.length) return false;
      const i = rng.pick(big);
      const half = Math.max(2, Math.floor(nodes[i].size / 2));
      nodes[i].size -= half;
      nodes.push({ name: `${nodes[i].name}の奥`, kind: nodes[i].kind, role: 'room', size: half, dead: true });
      links.push([i, nodes.length - 1]);
      return true;
    },
    corridor: () => {
      const hubs = nodes.map((n, i) => i).filter(i => (nodes[i].role === 'corridor' || nodes[i].role === 'hall') && nb(i).filter(j => nodes[j].role === 'room').length >= 4);
      if (!hubs.length || nodes.filter(n => n.role === 'corridor').length >= 3) return false;
      const h = rng.pick(hubs);
      const kids = rng.shuffle(nb(h).filter(j => nodes[j].role === 'room'));
      const take = kids.slice(0, Math.floor(kids.length / 2));
      nodes.push({ name: nodes.some(n => n.name === '奥の廊下') ? '横の廊下' : '奥の廊下', kind: 'corridor', role: 'corridor', size: 4 + Math.min(3, take.length), dead: false });
      const c = nodes.length - 1;
      links.push([h, c]);
      for (const j of take) { const li = links.findIndex(([a, b]) => (a === h && b === j) || (a === j && b === h)); links[li] = [c, j]; }
      return true;
    },
    closet: () => {
      const rooms = nodes.map((n, i) => i).filter(i => nodes[i].role === 'room' && !nodes[i].dead && nodes[i].size >= 3);
      if (!rooms.length || nodes.length >= 26) return false;
      const i = rng.pick(rooms);
      nodes.push({ name: `${nodes[i].name}の物置`, kind: 'storeroom', role: 'room', size: 1, dead: true });
      links.push([i, nodes.length - 1]);
      return true;
    },
  };
  const n = rng.int(1, max);
  for (let k = 0; k < n; k++) { const name = rng.pick(['loop', 'loop', 'split', 'corridor', 'closet']); if (rules[name]()) applied.push(name); }
  return { ...g, nodes, links, rules: applied };
}
function distance(links, n, a, b) {
  const d = new Array(n).fill(Infinity); d[a] = 0;
  const q = [a];
  while (q.length) { const i = q.shift(); for (const [x, y] of links) { const j = x === i ? y : y === i ? x : -1; if (j >= 0 && d[j] === Infinity) { d[j] = d[i] + 1; q.push(j); } } }
  return d[b];
}

// ---- the outline ----
// cells of the building inside the 16 x 11 grid: a rectangle, an L (one corner cut), a U (a notch in the back), a T (two
// back corners cut) or a court (a garden in the middle). Big enough for the rooms (+10 %), centred.
// (2026-12-10, docs chapter 71) a slim tower is a square of TOWER_SIDE cells at most (4 m cells: 12-16 m a side), its
// rooms on four or five floors: 「塔の中を上って屋上へ」 was a 36 m L of three floors. The user kept both shapes (for
// width): plans/indoorGraph.js picks slim or wide (the old outline, three or four floors) from the seed
export const TOWER_SIDE = 4;
function outline(rng, total, shape, symmetric, slim = false) {
  const area = Math.ceil(total * 1.1);
  const box = { rect: 1, L: 0.78, U: 0.8, T: 0.78, court: 0.85 }[shape];
  const aspect = rng.range(1.15, 1.7);
  let cols = Math.round(Math.sqrt(area / box * aspect)), rows = Math.ceil(area / box / cols);
  cols = Math.max(4, Math.min(GRID_COLS, cols)); rows = Math.max(3, Math.min(GRID_ROWS, rows));
  if (slim) cols = rows = Math.max(3, Math.min(TOWER_SIDE, Math.ceil(Math.sqrt(area))));
  if (symmetric && cols % 2) cols = cols < GRID_COLS ? cols + 1 : cols - 1;
  const c0 = Math.floor((GRID_COLS - cols) / 2), r0 = Math.floor((GRID_ROWS - rows) / 2);
  const mask = new Set(), garden = new Set();
  for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) mask.add(`${c0 + c},${r0 + rr}`);
  const cut = (x0, y0, w, h, into = null) => { for (let c = x0; c < x0 + w; c++) for (let rr = y0; rr < y0 + h; rr++) { mask.delete(`${c0 + c},${r0 + rr}`); if (into) into.add(`${c0 + c},${r0 + rr}`); } };
  if (shape === 'L') { const w = Math.max(2, Math.round(cols * rng.range(0.35, 0.5))), h = Math.max(2, Math.round(rows * rng.range(0.35, 0.5))); cut(rng.chance(0.5) ? 0 : cols - w, 0, w, h); }
  if (shape === 'U') { const w = Math.max(2, Math.round(cols * rng.range(0.25, 0.4))), h = Math.max(1, Math.round(rows * rng.range(0.3, 0.45))); cut(Math.floor((cols - w) / 2), 0, w, h); }
  if (shape === 'T') { const w = Math.max(1, Math.round(cols * rng.range(0.2, 0.3))), h = Math.max(1, Math.round(rows * rng.range(0.3, 0.45))); cut(0, 0, w, h); cut(cols - w, 0, w, h); }
  if (shape === 'court') { let w = Math.max(2, Math.round(cols * 0.3)); if ((cols - w) % 2) w++; const h = Math.max(2, Math.round(rows * 0.3)); cut(Math.floor((cols - w) / 2), Math.floor((rows - h) / 2), w, h, garden); }
  return { mask, garden, c0, r0, cols, rows };
}

const key = (c, rr) => `${c},${rr}`;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// (2026-12-08, docs chapter 65) rooms a building has one of (the throne room, the gym, the chapel …): in a mirrored plan
// they stand on the middle line and join their mirror (as the hall does), not 「西の玉座の間」 and 「東の玉座の間」
// (2026-12-10, docs chapter 71) a school's staff room, nurse's room and head's room are one too (the FPS school had two
// of each), and a room split off one (玉座の間の奥, 礼拝堂の物置) is mirrored as the building's ordinary small room
// (2026-12-10, docs chapter 72) and a castle's king's or queen's bedchamber and its treasury (recheck 11: 西の王の寝室 + 東の王の寝室)
const ONE_OF = /玉座|王座|謁見|体育館|礼拝堂|本殿|拝殿|本堂|大浴場|司令室|職員室|保健室|校長室|王の寝室|王妃の寝室|女王の寝室|宝物庫/;
const partOfOne = name => /の(?:物置|奥)$/.test(name || '') && ONE_OF.test(String(name).replace(/の(?:物置|奥)$/, ''));
export const oneOf = n => !/の(?:物置|奥)$/.test(n.name || '') && (n.kind === 'throne_room' || n.kind === 'gym' || ONE_OF.test(n.name || ''));
const onMiddle = (n, fps) => n.role === 'hall' || (n.role === 'entrance' && !fps) || (n.role === 'room' && oneOf(n));

// one try: the rooms grown on the outline. Returns null when a room had no free cell next to the room it links to.
function tryLayout(g, rng, { shape, symmetric, fps, given = null }) {
  const total = g.nodes.reduce((s, n) => s + n.size, 0);
  // (a mirrored plan lays out one half: the building is twice the half's rooms; the rooms on the middle line grow half
  // their size in the half, the mirror gives the other half)
  // (2026-12-04, docs chapter 61 stage 3) `given`: the building's outline from its grounds ({ mask, c0, r0, cols, rows,
  // door: [c, r] the cell behind the front door }) instead of one drawn here
  const o = given ? { mask: new Set(given.mask), garden: new Set(), c0: given.c0, r0: given.r0, cols: given.cols, rows: given.rows } : outline(rng, symmetric ? 2 * total : total, shape, symmetric, !!g.slim && !fps && !symmetric);
  const axis = o.c0 + o.cols / 2; // symmetric: the half is the columns left of the axis
  const allowed = c => !symmetric || c < axis;
  const owner = new Map();
  const cellsOf = g.nodes.map(() => []);
  const free = (c, rr) => o.mask.has(key(c, rr)) && !owner.has(key(c, rr)) && allowed(c);
  const take = (i, c, rr) => { owner.set(key(c, rr), i); cellsOf[i].push([c, rr]); };
  const front = o.r0 + o.rows - 1;
  // where a node is seeded: next to its parent (or at its place: the entrance at the front, the spawns at the west and
  // east ends, the hall near the middle), the cell with most free room round it, a little random
  const roomAround = (c, rr) => { let n = 0; for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) if (free(c + dc, rr + dr)) n++; return n; };
  const midC = symmetric ? axis - 1 : o.c0 + (o.cols - 1) / 2, midR = o.r0 + (o.rows - 1) / 2;
  const seedOf = (i, cands) => {
    const n = g.nodes[i];
    let best = null, bs = -Infinity;
    for (const [c, rr] of cands) {
      if (!free(c, rr)) continue;
      let s = roomAround(c, rr) + rng.range(0, 2.5);
      if (n.role === 'hall') s -= 0.8 * (Math.abs(c - midC) + Math.abs(rr - midR));
      if (n.role === 'entrance') s += rr === front ? 6 : 0;
      if (symmetric && onMiddle(n, fps)) s += c === axis - 1 ? 20 : -20;
      if (s > bs) { bs = s; best = [c, rr]; }
    }
    return best;
  };
  const grow = i => {
    const n = g.nodes[i];
    const [sc, sr] = cellsOf[i][0];
    let b = { c0: sc, r0: sr, c1: sc, r1: sr };
    let along = null;
    const sideFree = (side) => {
      const cells = [];
      if (side === 'e') for (let rr = b.r0; rr <= b.r1; rr++) cells.push([b.c1 + 1, rr]);
      if (side === 'w') for (let rr = b.r0; rr <= b.r1; rr++) cells.push([b.c0 - 1, rr]);
      if (side === 's') for (let c = b.c0; c <= b.c1; c++) cells.push([c, b.r1 + 1]);
      if (side === 'n') for (let c = b.c0; c <= b.c1; c++) cells.push([c, b.r0 - 1]);
      return cells.every(([c, rr]) => free(c, rr)) ? cells : null;
    };
    let size = 1;
    const target = symmetric && onMiddle(n, fps) ? Math.ceil(n.size / 2) : n.size;
    while (size < target) {
      let sides = ['e', 'w', 's', 'n'].filter(s => sideFree(s));
      const w = b.c1 - b.c0 + 1, h = b.r1 - b.r0 + 1;
      if (n.role === 'corridor') {
        if (!along) { const runs = s => { let k = 0; const save = { ...b }; while (sideFree(s) && k < 8) { if (s === 'e') b.c1++; else if (s === 'w') b.c0--; else if (s === 's') b.r1++; else b.r0--; k++; } b = save; return k; }; const best = ['e', 'w', 's', 'n'].map(s => [s, runs(s) + runs({ e: 'w', w: 'e', s: 'n', n: 's' }[s]) + rng.range(0, 1.5)]).sort((p, q) => q[1] - p[1])[0][0]; along = best === 'e' || best === 'w' ? 'x' : 'z'; }
        sides = sides.filter(s => (along === 'x' ? s === 'e' || s === 'w' : s === 'n' || s === 's'));
      } else {
        // keep rooms within 1 : 2.5
        sides = sides.filter(s => ((s === 'e' || s === 'w') ? (w + 1) / h : (h + 1) / w) <= 2.5);
      }
      if (symmetric && onMiddle(n, fps)) sides = sides.filter(s => s !== 'e' || b.c1 + 1 < axis);
      if (!sides.length) break;
      const s = rng.pick(sides);
      const cells = sideFree(s);
      if (size + cells.length > target + (n.role === 'corridor' ? 0 : 1) && size >= Math.ceil(target * 0.7)) break;
      for (const [c, rr] of cells) take(i, c, rr);
      size += cells.length;
      if (s === 'e') b.c1++; else if (s === 'w') b.c0--; else if (s === 's') b.r1++; else b.r0--;
    }
  };
  // the pre-placed: entrance or spawns, then the hall; then breadth first from them along the links
  const placed = new Set();
  const neighboursOf = i => g.links.filter(l => l[2] !== 'loop' && (l[0] === i || l[1] === i)).map(l => (l[0] === i ? l[1] : l[0]));
  const all = [];
  for (const k of o.mask) { const [c, rr] = k.split(',').map(Number); if (allowed(c)) all.push([c, rr]); }
  const place = (i, cands) => {
    // (stage 2/3) the stairs: two cells in a row going away from the room they open into (cands carry that direction)
    if (g.nodes[i].role === 'stairs') { for (const [c, rr, dc, dr] of rng.shuffle(cands)) if (dc !== undefined && free(c, rr) && free(c + dc, rr + dr)) { take(i, c, rr); take(i, c + dc, rr + dr); placed.add(i); return true; } return false; }
    const s = seedOf(i, cands); if (!s) return false; take(i, s[0], s[1]); grow(i); placed.add(i); return true;
  };
  const spawns = g.nodes.map((n, i) => i).filter(i => g.nodes[i].role === 'spawn');
  if (fps && !symmetric && spawns.length === 2) {
    const west = all.filter(([c]) => c === Math.min(...all.map(a => a[0]))), east = all.filter(([c]) => c === Math.max(...all.map(a => a[0])));
    if (!place(spawns[0], west) || !place(spawns[1], east)) return null;
  } else if (fps && spawns.length) {
    if (!place(spawns[0], all.filter(([c]) => c === o.c0))) return null;
  } else {
    const ent = g.nodes.findIndex(n => n.role === 'entrance');
    if (!place(ent, given ? [given.door] : all.filter(([, rr]) => rr === front))) return null;
  }
  const hall = g.nodes.findIndex(n => n.role === 'hall');
  // the hall is placed next to the room it links to, unless that is far (the FPS hall goes near the middle)
  const queue = [...placed];
  if (hall >= 0 && fps && !placed.has(hall)) { if (!place(hall, all)) return null; queue.push(hall); }
  const failed = [];
  const bfs = () => { while (queue.length) {
    const i = queue.shift();
    // (ch.65) a room that stands on the middle line takes its cells there before the others round it
    for (const j of rng.shuffle(neighboursOf(i)).sort((a, b) => (symmetric ? Number(onMiddle(g.nodes[b], fps)) - Number(onMiddle(g.nodes[a], fps)) : 0))) {
      if (placed.has(j)) continue;
      if (symmetric && g.nodes[j].role === 'spawn' && fps) { placed.add(j); continue; } // the mirror makes the other spawn
      const cands = [];
      for (const [c, rr] of cellsOf[i]) for (const [dc, dr] of N4) cands.push([c + dc, rr + dr, dc, dr]);
      if (!place(j, cands)) { failed.push(j); placed.add(j); continue; }
      queue.push(j);
    }
  } };
  bfs();
  // rooms nothing reached (failed links) are tried anywhere next to a placed room, and the rooms beyond them after
  for (const j of failed) {
    const cands = [];
    for (const [k] of owner) { const [c, rr] = k.split(',').map(Number); for (const [dc, dr] of N4) cands.push([c + dc, rr + dr]); }
    if (place(j, cands)) { queue.push(j); bfs(); }
  }
  // the rest of the outline: a free patch of 2+ cells becomes a small extra room off the room it shares most wall
  // with, a single cell joins the neighbour that is smallest for its size (never a spawn or the entrance of an FPS)
  const extra = [];
  for (const [c, rr] of all) {
    if (!free(c, rr)) continue;
    const comp = [], q = [[c, rr]];
    const seen = new Set([key(c, rr)]);
    while (q.length) { const [x, y] = q.shift(); comp.push([x, y]); for (const [dc, dr] of N4) { const k2 = key(x + dc, y + dr); if (!seen.has(k2) && free(x + dc, y + dr)) { seen.add(k2); q.push([x + dc, y + dr]); } } }
    const touching = new Map();
    for (const [x, y] of comp) for (const [dc, dr] of N4) { const i = owner.get(key(x + dc, y + dr)); if (i !== undefined && i >= 0 && g.nodes[i]?.role !== 'spawn' && g.nodes[i]?.role !== 'corridor') touching.set(i, (touching.get(i) || 0) + 1); }
    // (a scrap next to a corridor only widens the corridor there)
    if (!touching.size) for (const [x, y] of comp) for (const [dc, dr] of N4) { const i = owner.get(key(x + dc, y + dr)); if (i !== undefined && i >= 0 && g.nodes[i]?.role === 'corridor') touching.set(i, 1); }
    if (comp.length >= 3 || !touching.size) {
      const to = touching.size ? [...touching.entries()].sort((a, b) => b[1] - a[1])[0][0] : -1;
      extra.push({ cells: comp, to });
      for (const [x, y] of comp) owner.set(key(x, y), -2 - extra.length + 1);
    } else {
      const i = [...touching.keys()].sort((a, b) => cellsOf[a].length / g.nodes[a].size - cellsOf[b].length / g.nodes[b].size)[0];
      for (const [x, y] of comp) take(i, x, y);
    }
  }
  return { o, owner, cellsOf, extra, failed, axis };
}

// the whole floor: graph -> rooms with cells -> doors. `opts.symmetric` mirrors one half (the hall and, in the free
// mode, the entrance straddle the middle). Tries up to 14 times from the seed and keeps the first plan whose links all
// became doors (else the one with fewest missing).
export function layoutGraph(graph, rng, { symmetric = false, fps = false, shapes = null, prefer = null, given = null } = {}) {
  const shapeList = graph.slim && !fps && !symmetric ? ['rect'] : shapes || (symmetric ? ['rect', 'U', 'T', 'court', 'rect'] : ['rect', 'L', 'U', 'T', 'court', 'L']);
  let best = null;
  for (let attempt = 0; attempt < (fps && !symmetric ? 48 : given ? 30 : 14); attempt++) {
    const tr = createRng(hashString(`floor|${rng.int(0, 1e9)}|${attempt}`));
    const total = graph.nodes.reduce((s, n) => s + n.size, 0);
    // (2026-12-04, docs chapter 61) `prefer`: a press asks for the next outline after the first build's; tried first
    const okShapes = shapeList.filter(s => s !== 'court' || total >= 40);
    const shape = prefer && okShapes.includes(prefer) && attempt < 8 ? prefer : tr.pick(okShapes);
    const res = tryLayout(graph, tr, { shape: given ? 'given' : shape, symmetric, fps, given });
    if (!res) continue;
    const plan = finish(graph, res, tr, { symmetric, fps, shape });
    const hard = plan.missing.filter(m => m[2] === 'hard').length;
    const score = hard * 10 + plan.missing.length * 2 + plan.failed + (fps && !symmetric && plan.balance < FAIR ? 5 : 0) + (plan.hallSafe ? 0 : 3) + (plan.hallSafe || !hard ? 0 : 30) + (graph.nodes.some(n => n.role === 'stairs') && !plan.rooms.some(m => m.role === 'stairs' && m.cells.length === 2) ? 40 : 0); // (2026-12-04: a must link never costs the hall its second way in; asked stairs must come)
    if (!best || score < best.score) best = { ...plan, score, attempt };
    if (!hard && plan.missing.length <= 1 && !plan.failed && plan.hallSafe && (!fps || symmetric || plan.balance >= FAIR) && (!graph.nodes.some(n => n.role === 'stairs') || plan.rooms.some(m => m.role === 'stairs'))) break;
  }
  return best;
}

function finish(graph, res, rng, { symmetric, fps, shape }) {
  const { o, cellsOf, extra, axis } = res;
  // rooms: the graph's nodes that got cells, the extra rooms, the courtyard garden; then the mirror half
  let rooms = [];
  const idOf = new Map();
  graph.nodes.forEach((n, i) => { if (cellsOf[i].length) { idOf.set(i, rooms.length); rooms.push({ name: n.name, kind: n.kind, role: n.role, dead: n.dead, asked: !!n.asked, must: !!n.must, cells: [...cellsOf[i]], node: i, ...(n.role === 'room' && oneOf(n) ? { oneOf: true } : {}) }); } });
  const EXTRA = { house: ['控えの間', 'room'], school: ['準備室', 'storeroom'], hospital: ['物品庫', 'storeroom'], castle: ['控えの間', 'room'], inn: ['布団部屋', 'storeroom'], office: ['倉庫', 'storeroom'], facility: ['倉庫', 'storeroom'], aquarium: ['倉庫', 'storeroom'], museum: ['収蔵庫', 'storeroom'], library: ['書庫', 'archive'] };
  const ex = EXTRA[graph.building] || ['小部屋', 'room'];
  const links = [];
  extra.forEach((e, k) => {
    const id = rooms.length;
    rooms.push({ name: `${ex[0]}${extra.length > 1 ? k + 1 : ''}`, kind: ex[1], role: 'room', dead: true, cells: e.cells, extra: true });
    if (e.to >= 0 && idOf.has(e.to)) links.push([idOf.get(e.to), id]);
  });
  for (const l of graph.links) if (idOf.has(l[0]) && idOf.has(l[1])) links.push([idOf.get(l[0]), idOf.get(l[1]), l[2]]);
  if (o.garden.size) {
    const id = rooms.length;
    rooms.push({ name: '中庭', kind: 'garden', role: 'garden', dead: false, cells: [...o.garden].map(k => k.split(',').map(Number)) });
    // the garden opens to the hall or a corridor round it (doors chosen below like any link)
    const near = rooms.findIndex(rm => (rm.role === 'hall' || rm.role === 'corridor') && touches(rm, rooms[id]));
    const any = rooms.findIndex((rm, i) => i !== id && rm.role !== 'spawn' && touches(rm, rooms[id]));
    if (near >= 0 || any >= 0) links.push([near >= 0 ? near : any, id]);
  }
  if (symmetric) {
    // mirror: column c -> 2 * axis - 1 - c; the rooms straddling the middle (hall, the house's entrance) join their mirror
    const mc = c => 2 * axis - 1 - c;
    const n0 = rooms.length;
    const mirrorOf = new Map();
    for (let i = 0; i < n0; i++) {
      const rm = rooms[i];
      if (rm.role === 'garden') { continue; }
      const joins = rm.role === 'hall' || (rm.role === 'entrance' && !fps) || (rm.oneOf && rm.cells.some(([c]) => c === axis - 1));
      if (joins) { rm.cells.push(...rm.cells.map(([c, rr]) => [mc(c), rr])); mirrorOf.set(i, i); continue; }
      const twin = { ...rm, cells: rm.cells.map(([c, rr]) => [mc(c), rr]), name: rm.role === 'spawn' ? '東の出撃室' : `東の${rm.name}` };
      // (2026-12-08, docs chapter 65) a room the building has one of that found no cell on the middle line: it stays one
      // (on the west), its mirror is the building's ordinary small room (控えの間, 準備室 …)
      if (rm.oneOf || partOfOne(rm.name)) { Object.assign(twin, { name: `東の${ex[0]}`, kind: ex[1], oneOf: false }); mirrorOf.set(i, rooms.length); rooms.push(twin); continue; }
      if (rm.role === 'spawn') rm.name = '西の出撃室'; else rm.name = `西の${rm.name}`;
      mirrorOf.set(i, rooms.length);
      rooms.push(twin);
    }
    // the garden of a court lies on the middle: its cells were outside the half, so it is whole already
    const nl = links.length;
    for (let k = 0; k < nl; k++) { const [a, b, t] = links[k]; const ma = mirrorOf.get(a) ?? a, mb = mirrorOf.get(b) ?? b; if (ma !== a || mb !== b) links.push([ma, mb, t, 'mirror', k]); }
  }
  // the owner of every cell (rooms by index)
  const at = new Map();
  rooms.forEach((rm, i) => rm.cells.forEach(([c, rr]) => at.set(key(c, rr), i)));
  // doors: one unit edge per link on the wall the two rooms share (the middle third of it if long), the same edge
  // mirrored for a mirrored link
  const doors = [], missing = [];
  const doorKeys = new Set();
  const shared = (a, b) => {
    const out = [];
    for (const [c, rr] of rooms[a].cells) for (const [dc, dr] of N4) if (at.get(key(c + dc, rr + dr)) === b) out.push(dc === 1 ? { c, r: rr, dir: 'e' } : dc === -1 ? { c: c - 1, r: rr, dir: 'e' } : dr === 1 ? { c, r: rr, dir: 's' } : { c, r: rr - 1, dir: 's' });
    return out;
  };
  const addDoor = (e) => { const k = `${e.c},${e.r},${e.dir}`; if (!doorKeys.has(k)) { doorKeys.add(k); doors.push(e); } };
  const stairEdge = (st, other) => {
    const [[c, rr], [fc, fr]] = st.cells, dc = c - fc, dr = rr - fr;
    if (at.get(key(c + dc, rr + dr)) !== other) return [];
    return [dc === 1 ? { c, r: rr, dir: 'e' } : dc === -1 ? { c: c - 1, r: rr, dir: 'e' } : dr === 1 ? { c, r: rr, dir: 's' } : { c, r: rr - 1, dir: 's' }];
  };
  const chosen = [];
  links.forEach(([a, b, t, m, k], li) => {
    if (m === 'mirror') { const src = chosen[k]; if (src) { const e = src.dir === 'e' ? { c: 2 * axis - 2 - src.c, r: src.r, dir: 'e' } : { c: 2 * axis - 1 - src.c, r: src.r, dir: 's' }; addDoor(e); } return; }
    // (the stairs open from their near cell, on the side away from the far one)
    const st = rooms[a].role === 'stairs' ? a : rooms[b].role === 'stairs' ? b : -1;
    const edges = st >= 0 ? stairEdge(rooms[st], a === st ? b : a) : shared(a, b);
    // (a link between two rooms the order asked for must hold; one of the building's own rooms may sit elsewhere)
    if (!edges.length) { if (t !== 'loop') missing.push([rooms[a].name, rooms[b].name, (rooms[a].asked && rooms[b].asked) || rooms[a].must || rooms[b].must ? 'hard' : 'soft']); return; }
    // (sorted along the wall so the middle edges come first)
    const sorted = edges.sort((p, q) => (p.dir === q.dir ? (p.dir === 'e' ? p.r - q.r : p.c - q.c) : p.dir < q.dir ? -1 : 1));
    const mid = sorted.slice(Math.floor(sorted.length / 3), Math.max(Math.floor(sorted.length / 3) + 1, Math.ceil(sorted.length * 2 / 3)));
    const e = rng.pick(mid.length ? mid : sorted);
    // a door on the middle line of a symmetric plan joins a room with its own mirror: fine (one door)
    chosen[li] = e;
    addDoor(e);
  });
  // every room reachable: a room cut off (its link had no shared wall) gets a door to a neighbour that is reached
  const reach = () => { const d = doorSteps(doors, at, rooms.length, 0); return new Set(d.map((v, i) => (v < Infinity ? i : -1)).filter(i => i >= 0)); };
  let seen = reach();
  for (let guard = 0; guard < rooms.length && seen.size < rooms.length; guard++) {
    let added = false;
    for (let j = 0; j < rooms.length && !added; j++) {
      if (seen.has(j)) continue;
      for (const i of seen) { const e = rooms[j].role === 'stairs' ? stairEdge(rooms[j], i) : rooms[i].role === 'stairs' ? [] : shared(i, j); if (e.length) { addDoor(e[Math.floor(e.length / 2)]); added = true; break; } }
    }
    if (!added) break;
    seen = reach();
  }
  // loops (近道の輪): the graph's loop links that found a shared wall are doors already; for each one that did not, a door
  // between two other rooms side by side that are farthest apart (2 doors or more) (never a dead end, a spawn or the garden)
  const hops = (i, j) => doorSteps(doors, at, rooms.length, i)[j];
  let loops = links.filter(l => l[2] === 'loop' && !l[3] && shared(l[0], l[1]).length).length;
  const wanted = links.filter(l => l[2] === 'loop' && !l[3]).length;
  const open = i => !rooms[i].dead && rooms[i].role !== 'spawn' && rooms[i].role !== 'garden' && rooms[i].role !== 'entrance';
  for (let k = loops; k < wanted; k++) {
    const pairs = [];
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) { if (!open(i) || !open(j) || !shared(i, j).length) continue; const h = hops(i, j); if (h >= 2 && Number.isFinite(h)) pairs.push([i, j, h]); }
    if (!pairs.length) break;
    const far = Math.max(...pairs.map(q => q[2]));
    const [i, j] = rng.pick(pairs.filter(q => q[2] === far));
    const e = shared(i, j);
    addDoor(e[Math.floor(e.length / 2)]);
    if (symmetric) { const d = e[Math.floor(e.length / 2)]; addDoor(d.dir === 'e' ? { c: 2 * axis - 2 - d.c, r: d.r, dir: 'e' } : { c: 2 * axis - 1 - d.c, r: d.r, dir: 's' }); }
    loops++;
  }
  // a mirrored plan keeps every door mirrored (the repairs above add one side only)
  const mirrorDoors = () => { if (symmetric) for (const d of [...doors]) addDoor(d.dir === 'e' ? { c: 2 * axis - 2 - d.c, r: d.r, dir: 'e' } : { c: 2 * axis - 1 - d.c, r: d.r, dir: 's' }); };
  mirrorDoors();
  // the main room (hall) on a loop: closing any one of its doors still leaves a way in from the start (a door to one
  // more room beside it, mirrored in a symmetric plan). A plan with corridors only takes its biggest room as the hall.
  let hallI = rooms.findIndex(m => m.role === 'hall');
  if (hallI < 0) { hallI = rooms.reduce((bi, m, i) => (m.role === 'room' && (bi < 0 || m.cells.length > rooms[bi].cells.length) ? i : bi), -1); if (hallI >= 0) rooms[hallI].role = 'hall'; }
  const dk = d => `${d.c},${d.r},${d.dir}`;
  const reachWithout = skip => { const d = doorSteps(doors, at, rooms.length, 0, skip); return new Set(d.map((v, i) => (v < Infinity ? i : -1)).filter(i => i >= 0)); };
  const hallDoorsOf = () => doors.filter(d => { const [a, b] = sidesOf(d, at); return (a === hallI || b === hallI) && a !== b; });
  const hallSafeNow = () => hallI >= 0 && hallI !== 0 && hallDoorsOf().length >= 2 && hallDoorsOf().every(d => reachWithout(dk(d)).has(hallI));
  let hallSafe = hallSafeNow();
  if (hallI > 0 && !hallSafe) {
    // a door between two rooms side by side that are not joined yet (the hall's own walls first), the first that puts
    // the hall on a loop; never into a garden or a dead end
    const ok = j => rooms[j].role !== 'garden' && !rooms[j].dead;
    const pairs = [], lastPairs = [];
    const joined = new Set(doors.map(d => sidesOf(d, at).sort((a, b) => a - b).join('|')));
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) if (!joined.has(`${i}|${j}`) && shared(i, j).length && rooms[i].role !== 'garden' && rooms[j].role !== 'garden' && rooms[i].role !== 'stairs' && rooms[j].role !== 'stairs') (ok(i) && ok(j) ? pairs : lastPairs).push([i, j]);
    // (2026-12-04) last of all, a door into a dead end (the way in may have only dead ends beside it: a castle's gate)
    const cands = [...rng.shuffle(pairs.filter(p => p.includes(hallI))), ...rng.shuffle(pairs.filter(p => !p.includes(hallI))), ...rng.shuffle(lastPairs)];
    for (const [i, j] of cands) {
      const e = shared(i, j);
      const d = e[Math.floor(e.length / 2)];
      const twin = symmetric ? (d.dir === 'e' ? { c: 2 * axis - 2 - d.c, r: d.r, dir: 'e' } : { c: 2 * axis - 1 - d.c, r: d.r, dir: 's' }) : null;
      const before = doors.length;
      addDoor(d); if (twin) addDoor(twin);
      if (hallSafeNow()) { hallSafe = true; loops++; break; }
      while (doors.length > before) doorKeys.delete(dk(doors.pop()));
    }
  }
  // the FPS balance on the door graph: the walk from each spawn to the hall (through door middles)
  let balance = 1;
  if (fps) {
    const sp = rooms.map((rm, i) => i).filter(i => rooms[i].role === 'spawn'), hl = rooms.findIndex(rm => rm.role === 'hall');
    const bal = () => { const a = doorWalk(rooms, doors, at, sp[0], hl), b = doorWalk(rooms, doors, at, sp[1], hl); return a && b ? Math.min(a, b) / Math.max(a, b) : 0; };
    if (sp.length === 2 && hl >= 0) {
      balance = bal();
      // (not mirrored) a shortcut door that evens the two walks out the most, up to three, while one team is nearer
      for (let k = 0; k < 3 && !symmetric && balance < FAIR; k++) {
        let bestDoor = null, bestBal = balance;
        const joinedNow = new Set(doors.map(d => sidesOf(d, at).sort((a, b) => a - b).join('|')));
        for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
          if (rooms[i].role === 'garden' || rooms[j].role === 'garden' || rooms[i].dead || rooms[j].dead) continue;
          const e = shared(i, j);
          if (!e.length || joinedNow.has(`${i}|${j}`)) continue;
          const d = e[Math.floor(e.length / 2)];
          doors.push(d);
          const b2 = bal();
          doors.pop();
          if (b2 > bestBal + 0.01) { bestBal = b2; bestDoor = d; }
        }
        if (!bestDoor) break;
        addDoor(bestDoor); loops++; balance = bestBal;
      }
    }
  }
  mirrorDoors();
  return { rooms, doors, at, outline: o, shape, symmetric, hallSafe, missing, failed: seen.size < rooms.length ? rooms.length - seen.size : 0, loops, balance, rules: graph.rules || [], from: graph.from, building: graph.building };
}
function touches(a, b) { const s = new Set(b.cells.map(([c, rr]) => key(c, rr))); return a.cells.some(([c, rr]) => N4.some(([dc, dr]) => s.has(key(c + dc, rr + dr)))); }
// the two rooms a door joins (indices in `at`)
function sidesOf(d, at) { return [at.get(key(d.c, d.r)), d.dir === 'e' ? at.get(key(d.c + 1, d.r)) : at.get(key(d.c, d.r + 1))]; }
// steps (doors) from room `from` to every room, skipping the door keyed `skip` (adjacency built once per call)
function doorSteps(doors, at, n, from, skip = null) {
  const adj = Array.from({ length: n }, () => []);
  for (const d of doors) { if (skip && `${d.c},${d.r},${d.dir}` === skip) continue; const [a, b] = sidesOf(d, at); if (a !== undefined && b !== undefined && a !== b) { adj[a].push(b); adj[b].push(a); } }
  const dist = new Array(n).fill(Infinity);
  dist[from] = 0;
  const q = [from];
  for (let h = 0; h < q.length; h++) { const x = q[h]; for (const y of adj[x]) if (dist[y] === Infinity) { dist[y] = dist[x] + 1; q.push(y); } }
  return dist;
}
// metres walked from room a's middle to room b's middle through door middles (shortest, on the door graph)
function doorWalk(rooms, doors, at, a, b) {
  // (the middle of the room's cell nearest its centre: where the spawn pad and the objective stand)
  const centre = i => { const cs = rooms[i].cells; const cx = cs.reduce((s, x) => s + x[0], 0) / cs.length, cz = cs.reduce((s, x) => s + x[1], 0) / cs.length; const m = [...cs].sort((p, q) => Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz))[0]; return [m[0] * 4 + 2, m[1] * 4 + 2]; };
  const pts = doors.map(d => (d.dir === 'e' ? [(d.c + 1) * 4, d.r * 4 + 2] : [d.c * 4 + 2, (d.r + 1) * 4]));
  const sides = doors.map(d => [at.get(key(d.c, d.r)), d.dir === 'e' ? at.get(key(d.c + 1, d.r)) : at.get(key(d.c, d.r + 1))]);
  const dist = new Map(), q = [];
  const ca = centre(a);
  doors.forEach((d, k) => { if (sides[k].includes(a)) { dist.set(k, Math.hypot(pts[k][0] - ca[0], pts[k][1] - ca[1])); q.push(k); } });
  let best = Infinity;
  const cb = centre(b);
  while (q.length) {
    q.sort((x, y) => dist.get(x) - dist.get(y));
    const k = q.shift();
    if (sides[k].includes(b)) best = Math.min(best, dist.get(k) + Math.hypot(pts[k][0] - cb[0], pts[k][1] - cb[1]));
    for (let m = 0; m < doors.length; m++) {
      if (m === k || !sides[m].some(s => sides[k].includes(s))) continue;
      const nd = dist.get(k) + Math.hypot(pts[m][0] - pts[k][0], pts[m][1] - pts[k][1]);
      if (nd < (dist.get(m) ?? Infinity)) { dist.set(m, nd); if (!q.includes(m)) q.push(m); }
    }
  }
  return Number.isFinite(best) ? best : 0;
}
export { kindOk };
