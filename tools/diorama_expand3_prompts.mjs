// 18 requests for round 3 of "widening what is generated" (2026-11-17, docs chapter 42): written before any round-3
// code. Do not edit after this commit: round 3 is measured on them as they are.
// They name what round 2 left (a liner's deck and cabins, a cape with cliffs, a small FPS map, a campsite, a zoo and an
// aquarium as the place itself, playground things that should show, a mountain temple that should show) and, on
// purpose, things on no list yet (a castle's throne room, a wind farm, a night market street, a ski slope, a farm with
// cows, a space rocket launch pad, a hot-air balloon, a train going over a bridge).
//   intent / want: as in tools/diorama_expand1_prompts.mjs.
//   Honest note: written by the same worker who built rounds 1 and 2; the wording avoids the earlier sets' sentences.
export const EXPAND3_PROMPTS = [
  // ---- FPS ----
  { id: 's01', intent: 'fps', text: '大きな客船の上で、甲板と船室を行き来しながら撃ち合う', want: { place: ['liner', 'deck'] } },
  { id: 's02', intent: 'fps', text: '断崖絶壁の岬で、灯台を奪い合うチーム戦', want: { place: ['cliff'], object: ['lighthouse'] } },
  { id: 's03', intent: 'fps', text: 'せまい部屋がいくつかあるだけの、2対2向けの小さなマップ', want: { place: ['room'], size: 'small' } },
  { id: 's04', intent: 'fps', text: 'ロケットの発射台がある宇宙基地で撃ち合い', want: { place: ['spaceport'], object: ['rocket'] } },
  { id: 's05', intent: 'fps', text: '風力発電の風車がたくさん並ぶ丘で戦う', want: { place: ['hill'], object: ['turbine'] } },
  { id: 's06', intent: 'fps', text: '夜市の屋台が並ぶ通りで撃ち合い', want: { place: ['street'], object: ['market'] } },
  // ---- free ----
  { id: 's07', intent: 'free', text: '森の中のキャンプ場で、テントのまわりを散歩', want: { place: ['campsite', 'forest'], object: ['tent'] } },
  { id: 's08', intent: 'free', text: 'ライオンやキリンのいる動物園をぐるっと回りたい', want: { place: ['zoo'], object: ['animal'] } },
  { id: 's09', intent: 'free', text: '大きな水槽がいくつもある水族館の中を歩く', want: { place: ['aquarium', 'indoor'] } },
  { id: 's10', intent: 'free', text: '山の上にあるお寺の境内を、紅葉を見ながら歩く', want: { place: ['temple'], object: ['maple'] } },
  { id: 's11', intent: 'free', text: '牛や羊がのんびりしている牧場', want: { place: ['farm'], object: ['cow'] } },
  { id: 's12', intent: 'free', text: '気球が浮かぶ空と、花畑の広がる丘', want: { place: ['hill'], object: ['hot_air_balloon', 'flower_field'] } },
  { id: 's13', intent: 'free', text: 'お城の玉座の間と、長い廊下を見て回る', want: { place: ['throne_room', 'corridor'] } },
  // ---- athletic ----
  { id: 's14', intent: 'athletic', text: 'スキー場の斜面を、旗をよけながら下っていくコース', want: { place: ['ski_slope', 'snow'], object: ['flag'] } },
  { id: 's15', intent: 'athletic', text: '鉄橋の上を走る電車を避けながら進むアスレチック', want: { object: ['train', 'bridge'] } },
  { id: 's16', intent: 'athletic', text: '公園のすべり台やジャングルジムを渡り歩くアスレチック', want: { object: ['slide', 'jungle_gym'] } },
  { id: 's17', intent: 'athletic', text: '豪華客船のマストや煙突を登っていく', want: { place: ['liner'], object: ['deck'] } },
  { id: 's18', intent: 'athletic', text: '気球から気球へ飛び移って空を渡る', want: { object: ['hot_air_balloon'] } },
];
