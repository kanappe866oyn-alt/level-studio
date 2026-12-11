// 12 requests for stage 6 of the finishing work (2026-11-16: every build different), written before any stage-6 code.
// Each is built five times as 「別の配置で作る」 does (the same reading, five seeds); the five must be told apart by their
// shape (the geometry hash and the walkable plan) and in the pictures: the floor plan, the road shape, the heights, where
// the centre piece stands and where the scenery goes should change with the seed, not only the small props.
// Do not edit after this commit: stage 6 is measured on them as they are.
//   Honest note: written by the same worker; one request per kind of type the generator has (towns, nature, rooms,
//   the outside of a building, FPS fields, courses), with and without a centre piece and scenery.
//   intent: the mode the writer had in mind (never passed to the generator)
export const STAGE6_PROMPTS = [
  { id: 'v01', intent: 'free', text: '時計塔のある運河の街を散歩する' },
  { id: 'v02', intent: 'free', text: '坂道の多い丘の上の町' },
  { id: 'v03', intent: 'free', text: '湖のほとりの小さな村。桜並木がある' },
  { id: 'v04', intent: 'free', text: '森の中の遺跡を巡る' },
  { id: 'v05', intent: 'free', text: '古いお屋敷の中を探検したい。寝室と台所と書斎がある' },
  { id: 'v06', intent: 'free', text: '丘の上に建つ大きな洋館のまわりを歩いて、玄関から中に入りたい' },
  { id: 'v07', intent: 'fps', text: '3本の道で拠点を取り合う撃ち合い' },
  { id: 'v08', intent: 'fps', text: '川を挟んで撃ち合う' },
  { id: 'v09', intent: 'fps', text: '十字路の市街戦' },
  { id: 'v10', intent: 'athletic', text: 'ぐるぐる回る螺旋のアスレチック' },
  { id: 'v11', intent: 'athletic', text: '空に浮かぶ小島を跳んでいくコース' },
  { id: 'v12', intent: 'athletic', text: 'お屋敷の部屋を順番に抜けていくアスレチック。家具を足場にして進む' },
];
