// 15 requests for stage 4 of the finishing work (2026-11-16: the remaining types), written before any stage-4 code:
//   - an athletic type made of rooms (furniture as footholds, room to room),
//   - the outside of a mansion / a school (the building seen from outside, with a way in),
//   - the number of rooms following the request (「病室がたくさん」 makes more rooms in the plan).
// Do not edit after this commit: stage 4 is measured on them as they are.
//   Honest note: written by the same worker; r16 of chapter 32 (お屋敷の部屋を順番に抜けていくアスレチック) is the model
//   of the first group.
//   intent: the mode the writer had in mind (never passed to the generator)
//   want:   layout   the type a person would expect (judged as the built type id; the ids are the ones stage 4 adds:
//                    rooms = the athletic rooms course, manor / campus = the free walks round a building's outside)
//           rooms    { kind, min } at least that many rooms of that kind in the plan (each room one piece)
//           entrance true when the building must have a door one can walk in through from outside
//           furniture true when furniture must be stood on (a foothold on the course's main route)
export const STAGE4_PROMPTS = [
  // ---- athletic through rooms (5) ----
  { id: 'm01', intent: 'athletic', text: 'お屋敷の部屋を順番に抜けていくアスレチック。家具を足場にして進む', want: { layout: 'rooms', furniture: true } },
  { id: 'm02', intent: 'athletic', text: '散らかった子ども部屋をベッドや本棚を跳び移って進むコース', want: { layout: 'rooms', furniture: true } },
  { id: 'm03', intent: 'athletic', text: '台所のテーブルや棚の上を渡っていくアスレチック', want: { layout: 'rooms', furniture: true } },
  { id: 'm04', intent: 'athletic', text: '学校の教室を机の上を跳んで次々に抜けていく', want: { layout: 'rooms', furniture: true } },
  { id: 'm05', intent: 'athletic', text: '床に降りずに家具だけで部屋を渡るゲーム', want: { layout: 'rooms', furniture: true } },
  // ---- outside of a building (5) ----
  { id: 'm06', intent: 'free', text: '丘の上に建つ大きな洋館のまわりを歩いて、玄関から中に入りたい', want: { layout: 'manor', entrance: true } },
  { id: 'm07', intent: 'free', text: '幽霊が出そうな屋敷と墓地のある村', want: { layout: 'manor', entrance: true } },
  { id: 'm08', intent: 'free', text: '古いお屋敷の庭園と、その建物の外観を見て回る', want: { layout: 'manor', entrance: true } },
  { id: 'm09', intent: 'free', text: '学校の校舎のまわりと校庭を歩いて、昇降口から入れる', want: { layout: 'campus', entrance: true } },
  { id: 'm10', intent: 'free', text: '廃校になった校舎を外から眺めて、中にも入ってみる', want: { layout: 'campus', entrance: true } },
  // ---- number of rooms (5) ----
  { id: 'm11', intent: 'fps', text: '病院の中で撃ち合い。病室がたくさんある', want: { rooms: [{ kind: 'ward', min: 10 }] } },
  { id: 'm12', intent: 'fps', text: '教室が12個ある学校の中でチーム戦', want: { rooms: [{ kind: 'classroom', min: 12 }] } },
  { id: 'm13', intent: 'free', text: 'ホテルの客室がずらりと並ぶ廊下を探検する', want: { rooms: [{ kind: 'bedroom', min: 10 }] } },
  { id: 'm14', intent: 'free', text: '寝室が2つだけの小さな家の中を歩く', want: { rooms: [{ kind: 'bedroom', min: 2 }] } },
  { id: 'm15', intent: 'fps', text: '会議室が8つあるオフィスで撃ち合う', want: { rooms: [{ kind: 'meeting_room', min: 8 }] } },
];
