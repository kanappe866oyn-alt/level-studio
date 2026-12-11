// 18 requests for round 2 of "widening what is generated" (2026-11-17, docs chapter 42): written before any round-2
// code. Do not edit after this commit: round 2 is measured on them as they are.
// They name what round 1 left (a liner's deck, glass passages between sea-floor domes, a cape with a lighthouse, a
// roller-coaster track to run on, rocks to jump across, moving bookshelves, a campsite, playground things that should
// show) and, on purpose, things on no list yet (a bamboo grove, a full moon, sunflowers, zoo animals, an aquarium tank,
// fireworks, a rainbow, a dungeon, a pirate ship's mast).
//   intent / want: as in tools/diorama_expand1_prompts.mjs (want ids are tag ids; one that is not a tag yet counts as
//   「まだありません」; play ids are checked as ways of playing or tags; size: 'small' by the size item).
//   Honest note: written by the same worker who built round 1; the wording avoids the earlier sets' sentences.
export const EXPAND2_PROMPTS = [
  // ---- FPS ----
  { id: 'r01', intent: 'fps', text: '豪華客船のデッキと船内の通路で撃ち合う', want: { place: ['liner', 'deck'] } },
  { id: 'r02', intent: 'fps', text: '海の底のドームを、ガラスの通路でつないだ基地で戦う', want: { place: ['undersea', 'dome'], object: ['glass_tunnel'] } },
  { id: 'r03', intent: 'fps', text: '岬の崖の上に立つ灯台のまわりで撃ち合い', want: { place: ['cliff'], object: ['lighthouse'] } },
  { id: 'r04', intent: 'fps', text: '竹林の中の細い道で、隠れながら撃ち合う', want: { place: ['bamboo'], play: ['hide'] } },
  { id: 'r05', intent: 'fps', text: '満月の夜の墓地で撃ち合い', want: { object: ['grave', 'moon'] } },
  { id: 'r06', intent: 'fps', text: '広場がひとつだけの、2対2用のせまいマップ', want: { place: ['plaza'], size: 'small' } },
  // ---- free ----
  { id: 'r07', intent: 'free', text: 'ひまわり畑の中をのんびり歩く夏の田舎', want: { place: ['village'], object: ['sunflower'] } },
  { id: 'r08', intent: 'free', text: '動物園を散歩。キリンやゾウがいる', want: { place: ['zoo'], object: ['animal'] } },
  { id: 'r09', intent: 'free', text: '湖のそばのキャンプ場でテントを張って、夜はたき火を囲む', want: { place: ['lake'], object: ['tent', 'campfire'] } },
  { id: 'r10', intent: 'free', text: '水族館の大きな水槽の前を歩きたい', want: { place: ['aquarium'], object: ['fish'] } },
  { id: 'r11', intent: 'free', text: '砂場とすべり台とブランコのある近所の公園', want: { object: ['playground', 'slide', 'swing'] } },
  { id: 'r12', intent: 'free', text: '夜空に花火が上がる夏祭りの川べり', want: { place: ['river'], object: ['fireworks', 'market'] } },
  { id: 'r13', intent: 'free', text: '雨上がりに虹がかかる、丘の上の風車', want: { place: ['hill'], object: ['rainbow', 'windmill'] } },
  // ---- athletic ----
  { id: 'r14', intent: 'athletic', text: 'ジェットコースターのレールの上を走って一周するアスレチック', want: { object: ['coaster'] } },
  { id: 'r15', intent: 'athletic', text: '宙に浮かぶ岩から岩へ跳び移って火山を越えていく', want: { place: ['volcano'], object: ['rock'] } },
  { id: 'r16', intent: 'athletic', text: 'お城の地下牢から抜け出すアスレチック', want: { place: ['dungeon'] } },
  { id: 'r17', intent: 'athletic', text: '本棚やタンスが動く図書館を進むアスレチック', want: { place: ['library'], play: ['moving_furniture'] } },
  { id: 'r18', intent: 'athletic', text: '宝箱を集めながら海賊船のマストを登っていく', want: { place: ['pirate_ship'], object: ['treasure'] } },
];
