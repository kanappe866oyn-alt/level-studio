// 20 requests for the room and object work (2026-11-15), written before any change to the generator, to see how it
// misses rooms (kinds and counts), the centre piece (主役) and scenery things (景色の物). Do not edit after this
// commit: the work is measured on them as they are (with the 40 breadth requests, tools/diorama_breadth_prompts.mjs).
//   Honest note: written by the same worker who read the tag list and the chapter 28-29 misses; not a first-time
//   user's wording. Some ask for things this work does not plan to make (graves, an iron bar, a shrine), so that a
//   miss there stays visible.
//   intent:  the mode the writer had in mind (never passed to the generator)
//   want:    what a person would look for in the picture, by tag id (tags.js, including the ids this work adds):
//            centerpiece (one), scenery (things around), rooms (room kinds, with `count` when the request says how
//            many or 'many'), hall (the one big room)
//   cannot:  things asked for that this work does not plan to make
export const ROOM_OBJECT_PROMPTS = [
  // ---- meant as FPS (6) ----
  { id: 'r01', intent: 'fps', text: '病院の中で5対5。病室がたくさんあって、真ん中に広い待合室がある', want: { rooms: [{ kind: 'ward', count: 'many' }], hall: 'waiting_room' } },
  { id: 'r02', intent: 'fps', text: '図書館の中で撃ち合い。本棚の列の間を抜けて戦う', want: { rooms: [{ kind: 'library' }], scenery: ['bookshelf'] } },
  { id: 'r03', intent: 'fps', text: 'オフィスビルの中で戦うマップ。会議室が3つと社長室がある', want: { rooms: [{ kind: 'meeting_room', count: 3 }, { kind: 'office' }] } },
  { id: 'r04', intent: 'fps', text: '風車が並ぶ丘でチーム戦', want: { centerpiece: 'windmill' } },
  { id: 'r05', intent: 'fps', text: 'コンテナが積み上がった港で撃ち合う', want: { scenery: ['container'] } },
  { id: 'r06', intent: 'fps', text: '教会のある村で撃ち合い。墓地もある', want: { centerpiece: 'church' }, cannot: ['墓地'] },
  // ---- meant as free walking (8) ----
  { id: 'r07', intent: 'free', text: '大きな風車がある花畑の丘を散歩したい', want: { centerpiece: 'windmill', scenery: ['flower_field'] } },
  { id: 'r08', intent: 'free', text: '古いお屋敷の中を探検したい。寝室と台所と書斎がある', want: { rooms: [{ kind: 'bedroom' }, { kind: 'kitchen' }, { kind: 'study' }] } },
  { id: 'r09', intent: 'free', text: '教会を中心にした小さな村。まわりにベンチと花壇がある', want: { centerpiece: 'church', scenery: ['bench', 'planter'] } },
  { id: 'r10', intent: 'free', text: '観覧車が見える港町を歩く', want: { centerpiece: 'ferris_wheel' } },
  { id: 'r11', intent: 'free', text: '桜並木と池のある公園', want: { scenery: ['sakura', 'pond'] } },
  { id: 'r12', intent: 'free', text: '紅葉の森の中に小さな神社がある', want: { scenery: ['maple'] }, cannot: ['神社'] },
  { id: 'r13', intent: 'free', text: '学校の校舎と校庭。校庭には鉄棒がある', want: { centerpiece: 'school' }, cannot: ['鉄棒'] },
  { id: 'r14', intent: 'free', text: '木箱と樽が積まれた市場の通りを歩く', want: { scenery: ['crate', 'barrel', 'market'] } },
  // ---- meant as athletic (6) ----
  { id: 'r15', intent: 'athletic', text: '観覧車のまわりを跳んで回るアスレチック', want: { centerpiece: 'ferris_wheel' } },
  { id: 'r16', intent: 'athletic', text: 'お屋敷の部屋を順番に抜けていくアスレチック。家具を足場にして進む', want: { rooms: [{ kind: 'room', count: 'many' }], scenery: ['furniture'] } },
  { id: 'r17', intent: 'athletic', text: '風車の塔を登っていくコース', want: { centerpiece: 'windmill' } },
  { id: 'r18', intent: 'athletic', text: 'ヤシの木が並ぶ浜辺のアスレチック', want: { scenery: ['palm'] } },
  { id: 'r19', intent: 'athletic', text: '岩がごろごろした山道を進むコース', want: { scenery: ['rock'] } },
  { id: 'r20', intent: 'athletic', text: '時計塔のある町の屋根の上を走るパルクール', want: { centerpiece: 'clocktower' } },
];
