// 20 requests for round 1 of "widening what is generated" (2026-11-17, docs chapter 42): written before any round-1
// code. Do not edit after this commit: round 1 is measured on them as they are.
// They mix the three modes, name places / things / ways of playing the 40 breadth set still lacked after its step-0
// count (a harbour warehouse district, a snowy mountain, narrow alleys with roofs, glass tunnels under the sea, a temple,
// the Earth seen from a window, a house made of sweets, desks and a blackboard, a roller-coaster track, rocks over lava,
// moving furniture, sunken ruins, a rooftop goal, a river town, a lighthouse on a cape, a small village) and, on purpose,
// some that are on no list yet (a liner's deck and cabins, willows, a bell tower, an oasis, tents and a campfire).
//   intent: the mode the writer had in mind (never passed to the generator)
//   want:   what a person would look for, as tag ids (src/diorama/tags.js TAGS); an id that is not a tag yet counts as
//           「まだありません」 (what the AI reading would answer none). play ids are checked as ways of playing
//           (report.mechanics or the course's sections). size: 'small' is judged by the request-fidelity size item.
//   Honest note: written by the same worker who did the step-0 count; the wording avoids the 40-set's own sentences.
export const EXPAND1_PROMPTS = [
  // ---- FPS ----
  { id: 'e01', intent: 'fps', text: 'コンテナが積み上がった港の倉庫街で、チームに分かれて撃ち合う', want: { place: ['harbor', 'warehouse'], object: ['container'] } },
  { id: 'e02', intent: 'fps', text: '雪の積もった山のふもとで撃ち合いたい', want: { place: ['snow', 'snow_mountain'] } },
  { id: 'e03', intent: 'fps', text: '細い路地が入り組んだ下町で、屋根の上も走り回れる撃ち合い', want: { place: ['alley', 'rooftop'] } },
  { id: 'e04', intent: 'fps', text: '海の底のドームの町で、透明なトンネルを通って移動しながら戦う', want: { place: ['undersea', 'dome'], object: ['glass_tunnel'] } },
  { id: 'e05', intent: 'fps', text: '大きな客船の甲板と船室で撃ち合う', want: { place: ['liner', 'deck'] } },
  { id: 'e06', intent: 'fps', text: '砂漠のオアシスのまわりで3対3の撃ち合い', want: { place: ['sand', 'oasis'] } },
  // ---- free ----
  { id: 'e07', intent: 'free', text: '川沿いに柳の木が並ぶ古い町並みを歩きたい', want: { place: ['river', 'village'], object: ['willow'] } },
  { id: 'e08', intent: 'free', text: '岬の先に白い灯台が立っている海辺', want: { place: ['sea', 'cliff'], object: ['lighthouse'] } },
  { id: 'e09', intent: 'free', text: '山奥のお寺。本堂と鐘つき堂があって、石段を上っていく', want: { place: ['temple'], object: ['bell_tower', 'stairs'] } },
  { id: 'e10', intent: 'free', text: '宇宙ステーションの展望室から青い地球を眺める', want: { place: ['spaceship'], object: ['earth_view'] } },
  { id: 'e11', intent: 'free', text: 'お菓子でできた家が並ぶ甘い国を散歩', want: { object: ['candy_house'] } },
  { id: 'e12', intent: 'free', text: '夜の神社の縁日。屋台と提灯がずらっと並んでいる', want: { place: ['shrine'], object: ['market', 'lantern'] } },
  { id: 'e13', intent: 'free', text: '小さな子どもでも迷わない、こぢんまりした村', want: { place: ['village'], size: 'small' } },
  { id: 'e14', intent: 'free', text: '湖のほとりのキャンプ場。テントとたき火', want: { place: ['lake'], object: ['tent', 'campfire'] } },
  // ---- athletic ----
  { id: 'e15', intent: 'athletic', text: '教室の机と椅子を足場にして、黒板の前を渡っていく', want: { place: ['classroom'], object: ['desk', 'blackboard'] } },
  { id: 'e16', intent: 'athletic', text: '遊園地のジェットコースターのレールを伝ってゴールまで行く', want: { place: ['amusement_park'], object: ['coaster'] } },
  { id: 'e17', intent: 'athletic', text: '溶岩の上に浮かぶ岩を跳び移っていく火山のコース', want: { place: ['volcano', 'lava'], object: ['rock'] } },
  { id: 'e18', intent: 'athletic', text: '動くタンスや本棚をよけながら古いお屋敷を進む', want: { place: ['manor'], play: ['moving_furniture'] } },
  { id: 'e19', intent: 'athletic', text: '海の底に沈んだ神殿を、上へ上へと登っていくアスレチック', want: { place: ['undersea', 'ruins'] } },
  { id: 'e20', intent: 'athletic', text: 'ビルの屋上を目指して、非常階段や工事の足場を登っていく', want: { place: ['rooftop'], object: ['skyscraper'] } },
];
