// 12 requests for stage 7 of the finishing work (2026-11-16: getting ready to join stages), written before any stage-7
// code. Every type must record its way in and its way out (start and goal: position, facing, height, width) in the same
// shape in the report, so a later step can join one stage's exit to another's entrance. Joining itself is not made.
// One request per kind of type (towns, nature, rooms, the outside of a building, FPS fields and rooms, courses), with
// FPS stages, whose two spawns are both ways in. Do not edit after this commit.
//   Honest note: written by the same worker, to cover the types; the yardstick is the record itself, not the wording.
export const STAGE7_PROMPTS = [
  { id: 'g01', intent: 'free', text: '運河の街を散歩する' },
  { id: 'g02', intent: 'free', text: '段々畑の山村を歩く' },
  { id: 'g03', intent: 'free', text: '海に浮かぶ小島を橋でつなぐ島めぐり' },
  { id: 'g04', intent: 'free', text: '古いお屋敷の中を探検したい' },
  { id: 'g05', intent: 'free', text: '学校の校舎のまわりと校庭を歩いて、昇降口から入れる' },
  { id: 'g06', intent: 'fps', text: '爆弾を設置するチーム戦' },
  { id: 'g07', intent: 'fps', text: '屋内の部屋と廊下で撃ち合う' },
  { id: 'g08', intent: 'fps', text: '川を挟んで撃ち合う' },
  { id: 'g09', intent: 'athletic', text: 'おもちゃ工場のアスレチック' },
  { id: 'g10', intent: 'athletic', text: '塔のまわりを登っていくコース' },
  { id: 'g11', intent: 'athletic', text: '空に浮かぶ小島を跳んでいくコース' },
  { id: 'g12', intent: 'athletic', text: 'お屋敷の部屋を順番に抜けていくアスレチック。家具を足場にして進む' },
];
