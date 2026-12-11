// 16 requests for stage 2 of the finishing work (2026-11-16: more worlds, 12 -> about 20), written before any stage-2
// code, to see how the generator misses a place it has no world for: the colours, the buildings, the landmark, the
// trees, the props and the sky of an amusement park, a school, the sea floor, a near-future city, a haunted house, a
// hot-spring town, and the inside of a hospital, a school, an office and a mansion.
// Do not edit after this commit: stage 2 is measured on them as they are (with the 40 breadth requests of ch.28).
//   Honest note: written by the same worker who knows the chapter 28 misses (遊園地・学校・海底・近未来の都会 were
//   named there) and the user's list for this stage. Wording is a person's, not the keyword lists'.
//   intent: the mode the writer had in mind (never passed to the generator)
//   want.world: the world a person would expect (the id stage 2 gives it; judged as the built theme id)
//   want.look:  words for the eye check of the picture (not judged by code)
export const STAGE2_PROMPTS = [
  { id: 'w01', intent: 'free', text: 'ジェットコースターと観覧車がある遊園地を歩きたい', want: { world: 'amusement_park', look: 'カラフルな遊具、観覧車' } },
  { id: 'w02', intent: 'athletic', text: '遊園地のアトラクションを跳び移っていくアスレチック', want: { world: 'amusement_park', look: '遊園地の色と飾り' } },
  { id: 'w03', intent: 'free', text: '放課後の学校。校庭と校舎のまわりを散歩する', want: { world: 'school', look: '校舎・校庭・桜' } },
  { id: 'w04', intent: 'fps', text: '学校の校舎を舞台にしたチーム戦', want: { world: 'school', look: '校舎の白壁と校庭' } },
  { id: 'w05', intent: 'free', text: '海の底に沈んだ街を探検したい', want: { world: 'undersea', look: '青い水中、サンゴ、海藻' } },
  { id: 'w06', intent: 'athletic', text: 'サンゴ礁と海藻の間を泳ぐように進むアスレチック', want: { world: 'undersea', look: 'サンゴ・海藻・泡' } },
  { id: 'w07', intent: 'fps', text: 'ネオンが光る近未来の都市で撃ち合い', want: { world: 'neo_city', look: '高層ビル・ネオン・夜' } },
  { id: 'w08', intent: 'free', text: '空飛ぶ車が行き交いそうな未来の街並みを見て回る', want: { world: 'neo_city', look: 'ガラスのビル・光る線' } },
  { id: 'w09', intent: 'free', text: '幽霊が出そうな屋敷と墓地のある不気味な村', want: { world: 'haunted', look: '暗い色・枯れ木・霧' } },
  { id: 'w10', intent: 'athletic', text: 'お化け屋敷を抜けていくホラーなコース', want: { world: 'haunted', look: '紫と緑の暗い色・かぼちゃ' } },
  { id: 'w11', intent: 'free', text: '湯けむりの立つ温泉街をのんびり歩く', want: { world: 'onsen_town', look: '和風の宿・湯けむり・提灯' } },
  { id: 'w12', intent: 'fps', text: '和風の温泉旅館が並ぶ通りで撃ち合い', want: { world: 'onsen_town', look: '木造の旅館・暖簾' } },
  { id: 'w13', intent: 'free', text: '病院の中を見て回る。病室と待合室', want: { world: 'hospital', look: '白と薄緑の内装' } },
  { id: 'w14', intent: 'fps', text: 'オフィスのフロアで撃ち合い。会議室と事務室', want: { world: 'office', look: '灰色の床・白い壁' } },
  { id: 'w15', intent: 'free', text: '夜の学校の教室と廊下を探検する', want: { world: 'school', look: '木の床・黒板' } },
  { id: 'w16', intent: 'free', text: '豪華な洋館の中を見て回りたい。大広間と書斎', want: { world: 'mansion', look: '赤と金・濃い木の床' } },
];
