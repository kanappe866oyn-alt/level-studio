// The fixed requests of the variety work on indoor stages and building + grounds stages (2026-12-01, docs chapter 60).
// Written before any code of that chapter changed. Do not edit after this commit: the chapter is measured on them as
// they are (tools/diorama_interior_eval.mjs).
//   group  indoor-free   a walk inside one building (free mode: mansion type today)
//          indoor-fps    a fight inside one building (fps mode: indoor type today)
//          indoor-ath    a course inside one building (athletic mode: rooms type today)
//          grounds       one building and its grounds (free mode: campus / manor types today)
//   saved  [dir, id]     an AI reading saved by an earlier run (blueprints.json of that dir, the request with that id
//                        had exactly this sentence and mode): built again with 0 AI calls. Requests without one are
//                        measured with the local reading only (no real AI is called in this chapter).
// The wording varies on purpose (「〜の中」「〜の中を見て回る」「部屋の名前つき」「短い一言」), as people write them.
export const INTERIOR_PROMPTS = [
  // ---- indoor, free walk ----
  { id: 'i01', group: 'indoor-free', intent: 'free', text: 'お屋敷の中を探検したい' },
  { id: 'i02', group: 'indoor-free', intent: 'free', text: '古いお屋敷の中を探検したい。寝室と台所と書斎がある', saved: ['output/ai-2026-11-16/room', 'r08'] },
  { id: 'i03', group: 'indoor-free', intent: 'free', text: '洋館の中を見て回りたい。書斎と寝室と大きな食堂がある', saved: ['output/ai-2026-11-16/stage1', 's15'] },
  { id: 'i04', group: 'indoor-free', intent: 'free', text: '学校の校舎の中を探検' },
  { id: 'i05', group: 'indoor-free', intent: 'free', text: '病院の中を見て回る。病室と待合室', saved: ['output/ai-2026-11-16/world', 'w13'] },
  { id: 'i06', group: 'indoor-free', intent: 'free', text: 'お城の中を散策する' },
  { id: 'i07', group: 'indoor-free', intent: 'free', text: '豪華な洋館の中を見て回りたい。大広間と書斎', saved: ['output/ai-2026-11-16/world', 'w16'] },
  { id: 'i08', group: 'indoor-free', intent: 'free', text: '旅館の中を歩きたい' },
  { id: 'i09', group: 'indoor-free', intent: 'free', text: '寝室が2つだけの小さな家の中を歩く', saved: ['output/ai-2026-11-16/stage4', 'm14'] },
  { id: 'i10', group: 'indoor-free', intent: 'free', text: '王様のお城の中を見学' },
  { id: 'i11', group: 'indoor-free', intent: 'free', text: '大きな水槽がいくつもある水族館の中を歩く' },
  { id: 'i12', group: 'indoor-free', intent: 'free', text: '学校の中を歩き回りたい' },
  // ---- indoor, fps ----
  { id: 'f01', group: 'indoor-fps', intent: 'fps', text: 'お屋敷の中で撃ち合い' },
  { id: 'f02', group: 'indoor-fps', intent: 'fps', text: '病院の中で5対5。病室がたくさんあって、真ん中に広い待合室がある', saved: ['output/ai-2026-11-16/room', 'r01'] },
  { id: 'f03', group: 'indoor-fps', intent: 'fps', text: 'オフィスビルの中で戦うマップ。会議室が3つと社長室がある', saved: ['output/ai-2026-11-16/room', 'r03'] },
  { id: 'f04', group: 'indoor-fps', intent: 'fps', text: '教室が12個ある学校の中でチーム戦', saved: ['output/ai-2026-11-16/stage4', 'm12'] },
  { id: 'f05', group: 'indoor-fps', intent: 'fps', text: '学校の中で撃ち合い。教室がいくつもあって、真ん中に体育館', saved: ['output/ai-2026-11-16/stage1', 's13'] },
  { id: 'f06', group: 'indoor-fps', intent: 'fps', text: '洋館の中で撃ち合い' },
  { id: 'f07', group: 'indoor-fps', intent: 'fps', text: 'お城の中で撃ち合うFPS' },
  { id: 'f08', group: 'indoor-fps', intent: 'fps', text: '狭い部屋と廊下が続く建物の中だけで戦う近距離の対戦' },
  // ---- indoor, athletic ----
  { id: 'a01', group: 'indoor-ath', intent: 'athletic', text: 'お屋敷の部屋を順番に抜けていくアスレチック。家具を足場にして進む', saved: ['output/ai-2026-11-16/room', 'r16'] },
  { id: 'a02', group: 'indoor-ath', intent: 'athletic', text: 'お屋敷の中のアスレチック' },
  { id: 'a03', group: 'indoor-ath', intent: 'athletic', text: '学校の中を駆け抜けるアスレチック' },
  // ---- one building and its grounds ----
  { id: 'g01', group: 'grounds', intent: 'free', text: '学校と校庭' },
  { id: 'g02', group: 'grounds', intent: 'free', text: '学校の校舎と校庭を歩き回りたい。校庭にはすべり台もある', saved: ['output/ai-2026-11-16/stage1', 's06'] },
  { id: 'g03', group: 'grounds', intent: 'free', text: '学校の校舎のまわりと校庭を歩いて、昇降口から入れる', saved: ['output/ai-2026-11-16/stage4', 'm09'] },
  { id: 'g04', group: 'grounds', intent: 'free', text: '廃校になった校舎を外から眺めて、中にも入ってみる', saved: ['output/ai-2026-11-16/stage4', 'm10'] },
  { id: 'g05', group: 'grounds', intent: 'free', text: '放課後の学校。校庭と校舎のまわりを散歩する' },
  { id: 'g06', group: 'grounds', intent: 'free', text: '丘の上のお屋敷' },
  { id: 'g07', group: 'grounds', intent: 'free', text: '丘の上に建つ大きな洋館のまわりを歩いて、玄関から中に入りたい', saved: ['output/ai-2026-11-16/stage4', 'm06'] },
  { id: 'g08', group: 'grounds', intent: 'free', text: '古いお屋敷の庭園と、その建物の外観を見て回る', saved: ['output/ai-2026-11-16/stage4', 'm08'] },
  { id: 'g09', group: 'grounds', intent: 'free', text: '森の中の古い洋館' },
  { id: 'g10', group: 'grounds', intent: 'free', text: '白い洋館と噴水の庭' },
  { id: 'g11', group: 'grounds', intent: 'free', text: '学校の校舎と校庭。校庭には鉄棒がある', saved: ['output/ai-2026-11-16/room', 'r13'] },
  { id: 'g12', group: 'grounds', intent: 'free', text: '桜の咲く校庭のある小学校' },
];
