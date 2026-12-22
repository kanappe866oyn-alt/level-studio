// (2026-12-04, docs chapter 61 stage 1) What each kind of building always has, and what may change from build to build.
// The order form (the AI's contents.floorplan, or the local reading) may say which rooms, how many, which floor count,
// whether there is a gym: words only. Where rooms go is decided here and in spineLayout.js / floorGraph.js, never by
// the AI.
//   layout  'spine'  a corridor with rooms along it (school, hospital, inn, office): spineLayout.js
//           'graph'  rooms grown round a hall (house, castle and the rest): floorGraph.js layoutGraph
//   must    the rooms every build has (name, kind, width in 4 m cells along the corridor, next: the room it opens into
//           besides the corridor)
//   rooms   the building's other rooms: [name, kind, width, chance, [min, max] count]
//   knobs   what each build draws from the seed and the press: the corridor's shape and whether rooms stand on one side
//           or both, where the entrance is, how wide the rooms are, which of the other rooms come
//   floors  [min, max] storeys drawn from the seed (「3階建て」 asked wins: floors.js); upper floors keep the ground floor's
//           corridor, stairs and room walls, their rooms named from `upper` (must ones first, a few extras, the rest fill)
//   windows every outer wall of a room gets windows (plans/indoorGraph.js), corridors too where they meet the outside
import { INDOOR_BUILDINGS, INDOOR_ROOMS } from './indoorCatalog.js';
const m = (name, kind, w, o = {}) => ({ name, kind, w, ...o });
const indoorRoom = (id, w = 2) => m(INDOOR_ROOMS[id]?.name || ({office:'事務室',classroom:'教室',ward:'病室',storeroom:'倉庫',machine_room:'機械室',locker_room:'更衣室',lab:'研究室',gallery:'展示室',shop_floor:'売り場',chapel:'礼拝堂',dining:'食堂',kitchen:'台所',meeting_room:'会議室',archive:'資料室',lounge:'休憩室'})[id], id, w);
export const BUILDING_RULES = {
  ...Object.fromEntries(Object.values(INDOOR_BUILDINGS).map(b => [b.id, {
    layout:b.layout, name:b.name, entrance:m('玄関','room',2), hall:indoorRoom(b.hall,3),
    must:b.rooms.map(id=>indoorRoom(id)), rooms:[],
    knobs:{shapes:['line2','L','T','U','line1'],entrance:['middle','end'],width:[2,3]},
    floors:b.floors, upper:{fill:indoorRoom(b.rooms[0]),must:[indoorRoom(b.rooms[1])],extras:b.rooms.slice(2).map(id=>indoorRoom(id))},
  }])),
  school: {
    layout: 'spine', name: '学校',
    entrance: m('昇降口', 'locker_room', 2),
    // (2026-12-22, docs chapter 94) where the rooms of a Japanese school usually are (NotebookLM research, sources in docs
    // ch.94): 職員室 on the ground floor by the entrance (it sees who comes in), 校長室 beside it, the special rooms
    // (図書室・音楽室・理科室 …, `special`) at the ends of the corridor or in the block behind, the classrooms between
    hall: m('図書室', 'library', 3, { special: true }),
    must: [m('職員室', 'office', 2, { next: '昇降口' }), m('教室', 'classroom', 2, { n: [4, 8] })],
    rooms: [m('校長室', 'office', 1, { p: 0.6, next: '職員室', dead: true }), m('保健室', 'ward', 1, { p: 0.85 }), m('理科室', 'lab', 2, { p: 0.6, special: true }), m('音楽室', 'classroom', 2, { p: 0.55, special: true }),
      m('美術室', 'classroom', 2, { p: 0.4, special: true }), m('家庭科室', 'kitchen', 2, { p: 0.35, special: true }), m('視聴覚室', 'meeting_room', 2, { p: 0.25, special: true }), m('倉庫', 'storeroom', 1, { p: 0.5, dead: true }), m('準備室', 'storeroom', 1, { p: 0.4, dead: true })],
    knobs: { shapes: ['line2', 'line1', 'L', 'U', 'L', 'line2'], entrance: ['middle', 'end'], width: [2, 3] },
    floors: [2, 3],
    upper: { fill: m('教室', 'classroom', 2), endsFirst: true, extras: [m('音楽室', 'classroom', 2), m('理科室', 'lab', 2), m('美術室', 'classroom', 2), m('多目的室', 'meeting_room', 2), m('家庭科室', 'kitchen', 2), m('コンピューター室', 'office', 2), m('図書室', 'library', 2), m('倉庫', 'storeroom', 1)] },
  },
  hospital: {
    layout: 'spine', name: '病院',
    entrance: m('玄関', 'room', 2),
    hall: m('待合室', 'waiting_room', 3, { next: '玄関' }),
    must: [m('受付', 'office', 1, { next: '玄関' }), m('診察室', 'office', 1, { n: [1, 3] }), m('ナースステーション', 'office', 1), m('病室', 'ward', 2, { n: [4, 7] })],
    rooms: [m('薬局', 'archive', 1, { p: 0.7, dead: true }), m('手術室', 'lab', 2, { p: 0.5, dead: true }), m('検査室', 'lab', 1, { p: 0.5 }), m('休憩室', 'lounge', 1, { p: 0.5 }), m('倉庫', 'storeroom', 1, { p: 0.5, dead: true })],
    knobs: { shapes: ['line2', 'L', 'T', 'line2', 'U'], entrance: ['middle', 'end'], width: [2, 2, 3] },
    floors: [2, 3],
    upper: { fill: m('病室', 'ward', 2), must: [m('ナースステーション', 'office', 1)], extras: [m('デイルーム', 'lounge', 2), m('検査室', 'lab', 1), m('倉庫', 'storeroom', 1), m('処置室', 'lab', 1)] },
  },
  inn: {
    layout: 'spine', name: '旅館',
    entrance: m('玄関', 'room', 2),
    hall: m('ロビー', 'lounge', 2, { next: '玄関' }),
    must: [m('帳場', 'office', 1, { next: '玄関', dead: true }), m('客室', 'bedroom', 2, { n: [4, 8] }), m('大浴場', 'bath', 3, { dead: true })],
    rooms: [m('宴会場', 'dining', 3, { p: 0.8 }), m('台所', 'kitchen', 2, { p: 0.6, next: '宴会場' }), m('売店', 'storeroom', 1, { p: 0.5, dead: true }), m('布団部屋', 'storeroom', 1, { p: 0.4, dead: true })],
    knobs: { shapes: ['line1', 'line2', 'L', 'U', 'line1'], entrance: ['middle', 'end'], width: [2, 3] },
    floors: [2, 3],
    upper: { fill: m('客室', 'bedroom', 2), extras: [m('布団部屋', 'storeroom', 1), m('休憩所', 'lounge', 2), m('特別室', 'bedroom', 3)] },
  },
  office: {
    layout: 'spine', name: 'オフィス',
    entrance: m('受付', 'room', 2),
    hall: m('ロビー', 'hall', 2, { next: '受付' }),
    must: [m('事務室', 'office', 3, { n: [2, 4] }), m('会議室', 'meeting_room', 2, { n: [1, 3] })],
    rooms: [m('社長室', 'office', 2, { p: 0.7, dead: true }), m('給湯室', 'kitchen', 1, { p: 0.7, dead: true }), m('資料室', 'archive', 1, { p: 0.6 }), m('休憩室', 'lounge', 1, { p: 0.6 }),
      m('倉庫', 'storeroom', 1, { p: 0.5, dead: true }), m('機械室', 'machine_room', 1, { p: 0.4, dead: true })],
    knobs: { shapes: ['line2', 'L', 'U', 'line1', 'T'], entrance: ['middle', 'end'], width: [2, 3] },
    floors: [2, 4],
    upper: { fill: m('事務室', 'office', 2), must: [m('会議室', 'meeting_room', 2)], extras: [m('給湯室', 'kitchen', 1), m('資料室', 'archive', 1), m('社長室', 'office', 2), m('休憩室', 'lounge', 1), m('倉庫', 'storeroom', 1)] },
  },
  // graph buildings: the links that must hold (floorGraph.js marks them hard; the layout tries again without them)
  house: { layout: 'graph', name: '屋敷', mustLinks: [['台所', '食堂']], mustRooms: ['食堂', '台所', '寝室'], floors: [1, 2],
    upper: { fill: m('寝室', 'bedroom', 2), extras: [m('子ども部屋', 'bedroom', 2), m('書斎', 'study', 1), m('浴室', 'bath', 1), m('納戸', 'storeroom', 1), m('衣装部屋', 'room', 1), m('客間', 'room', 2)] } },
  // (2026-12-07, docs chapter 62) a town's family home: two floors, bedrooms above
  home: { layout: 'graph', name: '家', mustLinks: [['台所', '食堂']], mustRooms: ['食堂', '台所', '寝室'], floors: [2, 2],
    upper: { fill: m('寝室', 'bedroom', 2), must: [m('寝室', 'bedroom', 2)], extras: [m('子ども部屋', 'bedroom', 2), m('浴室', 'bath', 1), m('納戸', 'storeroom', 1)] } },
  castle: { layout: 'graph', name: '城', mustLinks: [['玉座の間', '大広間'], ['城門の間', '大広間']], mustRooms: ['玉座の間'],
    // (2026-12-07, docs chapter 62) the castle seen from outside in a town has floors above (its keep); the castle walked
    // inside on its own stays the mirrored one-floor plan (wantsSymmetry)
    floors: [2, 3], upper: { fill: m('客間', 'room', 2), extras: [m('王の寝室', 'bedroom', 2), m('見張り部屋', 'room', 1), m('図書室', 'library', 2), m('武器庫', 'storeroom', 1), m('宝物庫', 'gallery', 1)] } },
  // ---- (2026-12-07, docs chapter 62) the other buildings of a town one walks into ----
  // spine: the station (its concourse is the corridor's hall, the ticket gate opens into it)
  station: {
    layout: 'spine', name: '駅',
    entrance: m('駅前口', 'room', 2),
    hall: m('コンコース', 'hall', 3, { next: '駅前口' }),
    must: [m('改札', 'office', 1, { next: 'コンコース' }), m('切符売り場', 'office', 1), m('待合室', 'lounge', 2)],
    rooms: [m('駅務室', 'office', 1, { p: 0.8, next: '改札', dead: true }), m('売店', 'shop_floor', 1, { p: 0.7 }), m('化粧室', 'bath', 1, { p: 0.6, dead: true }), m('コインロッカー', 'locker_room', 1, { p: 0.5 }), m('倉庫', 'storeroom', 1, { p: 0.4, dead: true })],
    knobs: { shapes: ['line1', 'line2', 'L', 'line1'], entrance: ['middle', 'end'], width: [2, 3] },
    floors: [1, 2],
    upper: { fill: m('事務室', 'office', 2), extras: [m('会議室', 'meeting_room', 2), m('休憩室', 'lounge', 1), m('倉庫', 'storeroom', 1)] },
  },
  // graph: rooms round the hall (the shop floor, the chapel, the hall of worship, the workshop ...)
  shop: { layout: 'graph', name: '商店', mustRooms: ['売り場', '倉庫'], floors: [1, 2], upper: { fill: m('住まいの部屋', 'bedroom', 2), extras: [m('居間', 'lounge', 2), m('台所', 'kitchen', 1), m('物置', 'storeroom', 1)] } },
  bakery: { layout: 'graph', name: 'パン屋', mustLinks: [['工房', '売り場']], mustRooms: ['売り場', '工房'], floors: [1, 2], upper: { fill: m('住まいの部屋', 'bedroom', 2), extras: [m('居間', 'lounge', 2), m('台所', 'kitchen', 1), m('物置', 'storeroom', 1)] } },
  cafe: { layout: 'graph', name: 'カフェ', mustLinks: [['厨房', '客席']], mustRooms: ['客席', '厨房'], floors: [1, 2], upper: { fill: m('2階席', 'dining', 2), extras: [m('個室', 'room', 1), m('倉庫', 'storeroom', 1)] } },
  diner: { layout: 'graph', name: '食堂', mustLinks: [['厨房', '客席']], mustRooms: ['客席', '厨房'], floors: [1, 2], upper: { fill: m('座敷', 'room', 2), extras: [m('宴会場', 'dining', 2), m('倉庫', 'storeroom', 1)] } },
  church: { layout: 'graph', name: '教会', mustLinks: [['聖具室', '礼拝堂']], mustRooms: ['礼拝堂', '聖具室'], floors: [1, 2], upper: { fill: m('聖歌隊席', 'room', 2), extras: [m('鐘楼の部屋', 'room', 1), m('資料室', 'archive', 1)] } },
  shrine: { layout: 'graph', name: '神社', mustLinks: [['本殿', '拝殿']], mustRooms: ['拝殿', '本殿', '社務所'], floors: [1, 1] },
  temple: { layout: 'graph', name: 'お寺', mustRooms: ['本堂', '庫裏'], floors: [1, 1] },
  factory: { layout: 'graph', name: '工場', mustRooms: ['作業場', '事務所', '倉庫'], floors: [1, 2], upper: { fill: m('作業場', 'workshop', 2), must: [m('事務所', 'office', 1)], extras: [m('倉庫', 'storeroom', 1), m('休憩室', 'lounge', 1), m('検査室', 'lab', 1)] } },
  warehouse: { layout: 'graph', name: '倉庫', mustRooms: ['荷さばき場', '倉庫', '事務所'], floors: [1, 2], upper: { fill: m('倉庫', 'storeroom', 2), extras: [m('事務所', 'office', 1)] } },
  lighthouse: { layout: 'graph', name: '灯台', mustRooms: ['灯台守の部屋'], floors: [3, 4], upper: { fill: m('部屋', 'room', 2), must: [m('見張り部屋', 'room', 1)], extras: [m('物置', 'storeroom', 1)] } },
  tower: { layout: 'graph', name: '塔', mustRooms: ['見張り部屋'], floors: [3, 4], upper: { fill: m('部屋', 'room', 2), must: [m('見張り部屋', 'room', 1)], extras: [m('倉庫', 'storeroom', 1), m('書庫', 'archive', 1)] } },
  spacebase: { layout: 'graph', name: '宇宙ステーション', mustRooms: ['司令室', '居住区', '機械室'], floors: [1, 2], upper: { fill: m('居住区', 'bedroom', 2), extras: [m('研究室', 'lab', 2), m('展望室', 'lounge', 2), m('倉庫', 'storeroom', 1)] } },
  // (the kinds of chapter 60 seen from outside in a town: their floors above)
  facility: { layout: 'graph', name: '施設', floors: [1, 2], upper: { fill: m('事務室', 'office', 2), extras: [m('研究室', 'lab', 2), m('倉庫', 'storeroom', 1)] } },
  library: { layout: 'graph', name: '図書館', mustRooms: ['閲覧室'], floors: [1, 2], upper: { fill: m('閲覧室', 'library', 2), extras: [m('書庫', 'archive', 1), m('読書室', 'library', 2)] } },
  museum: { layout: 'graph', name: '美術館', floors: [1, 2], upper: { fill: m('展示室', 'gallery', 2), extras: [m('休憩室', 'lounge', 1)] } },
  aquarium: { layout: 'graph', name: '水族館', floors: [1, 1] },
};
// (2026-12-08, docs chapter 65) how each kind of building looks from outside when one walks its inside (an indoor stage on
// its own floor plate): the colour of its walls and trim, the ground of its grounds and what is set out there. Recheck 9
// found a hospital and a mansion with the same yellow stone walls on the same pale green ground (both took the world's
// colours). Colours only, no geometry: `yard` is the surface of the grounds (terrain.js), `margin` the metres of grounds
// round the building (5 when not said), `grounds` the grounds' own things (plans/indoorGraph.js):
//   parking  a car park in front (white lines, parked cars)   schoolyard  a dirt yard with two goals
//   lawn     a mown lawn                                     gravel      raked gravel
export const BUILDING_LOOKS = {
  ...Object.fromEntries(Object.values(INDOOR_BUILDINGS).map(b => [b.id, {
    wall:'#d4d4cc',trim:'#526877',yard:'plaza',plaza:'#a4a7a6',margin:6,
    profile:b.exterior,
  }])),
  school: { wall: '#efe6d2', trim: '#6f93c4', yard: 'ground', ground: '#c7ad84', margin: 10, grounds: 'schoolyard' },
  hospital: { wall: '#f1f3f4', trim: '#4fa3c7', yard: 'path', path: '#7b7f84', margin: 10, grounds: 'parking' },
  office: { wall: '#9fb0c0', trim: '#3d5f80', yard: 'plaza', plaza: '#b6babe', margin: 7, grounds: 'parking' },
  inn: { wall: '#7b5b3f', trim: '#2f241c', yard: 'plaza', plaza: '#b3a993', grass: '#5d7f45', grounds: 'gravel' },
  house: { wall: '#b86e52', trim: '#efe2c6', yard: 'grass', grass: '#5f9b48', grounds: 'lawn' },
  castle: { wall: '#a9a59b', trim: '#6c665c', yard: 'plaza', plaza: '#9a9286', grounds: 'gravel' },
};
export const spineKind = building => BUILDING_RULES[building]?.layout === 'spine';

// (2026-12-07, docs chapter 62) every kind of building a stage may have that one walks into: the order form's
// contents.building (the AI) names one of these; the local reading uses buildingOf (floorGraph.js) and kindOfBuilding
export const BUILDING_KIND_NAMES = {
  ...Object.fromEntries(Object.values(INDOOR_BUILDINGS).map(b => [b.id,b.name])),
  school: '学校', hospital: '病院', inn: '旅館・宿屋', office: 'オフィス', house: '家・屋敷', castle: '城', shop: '商店', bakery: 'パン屋', cafe: 'カフェ', diner: '食堂',
  station: '駅', church: '教会', shrine: '神社', temple: 'お寺', factory: '工場', warehouse: '倉庫', lighthouse: '灯台', tower: '塔', spacebase: '宇宙ステーション',
  facility: '施設', aquarium: '水族館', museum: '美術館・博物館', library: '図書館',
};
export const BUILDING_KIND_IDS = Object.keys(BUILDING_KIND_NAMES);
