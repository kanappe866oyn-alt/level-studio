// 18 requests for round 4 of "widening what is generated" (2026-11-17, docs chapter 42): written before any round-4
// code. Do not edit after this commit: round 4 is measured on them as they are.
// Round 4's topic is "目立つ": small things asked for one by one (playground things, a treasure chest, graves, stone
// lanterns, a train, a fountain) and the places round 3 left weak (a cape, a night market, a campsite, a zoo, a farm, a
// throne room). On purpose, things on no list yet: a row of a thousand torii, snowmen, dinosaurs, a construction site,
// lanterns floating on a river, a drawbridge.
//   intent / want: as in tools/diorama_expand1_prompts.mjs.
//   Honest note: written by the same worker who built rounds 1-3; the wording avoids the earlier sets' sentences.
export const EXPAND4_PROMPTS = [
  // ---- FPS ----
  { id: 'u01', intent: 'fps', text: '海に突き出た岬の先端の灯台を、両チームで取り合う', want: { place: ['cliff', 'sea'], object: ['lighthouse'] } },
  { id: 'u02', intent: 'fps', text: '提灯がともる夜市の屋台のあいだで撃ち合う', want: { place: ['street'], object: ['market', 'lantern'] } },
  { id: 'u03', intent: 'fps', text: '墓石がずらりと並ぶ墓地での撃ち合い', want: { object: ['grave'] } },
  { id: 'u04', intent: 'fps', text: '工事現場のクレーンと鉄骨の間で戦う', want: { place: ['construction'], object: ['crane'] } },
  { id: 'u05', intent: 'fps', text: '跳ね橋のあるお城を攻める側と守る側', want: { object: ['keep', 'drawbridge'] } },
  { id: 'u06', intent: 'fps', text: '止まった電車が並ぶ車両基地で撃ち合い', want: { object: ['train', 'rail'] } },
  // ---- free ----
  { id: 'u07', intent: 'free', text: '千本鳥居がずっと続く山道を歩く', want: { object: ['torii'], place: ['stairs'] } },
  { id: 'u08', intent: 'free', text: '石灯籠が両側に並ぶお寺の参道', want: { object: ['stone_lantern'], place: ['temple'] } },
  { id: 'u09', intent: 'free', text: 'テントがたくさん並ぶ、川沿いのにぎやかなキャンプ場', want: { place: ['campsite', 'river'], object: ['tent'] } },
  { id: 'u10', intent: 'free', text: 'ペンギンやゾウがいる大きな動物園', want: { place: ['zoo'], object: ['animal'] } },
  { id: 'u11', intent: 'free', text: '赤いサイロと牛のいる、広々とした牧場', want: { place: ['farm'], object: ['cow'] } },
  { id: 'u12', intent: 'free', text: '雪だるまがあちこちにある冬の公園', want: { object: ['snowman'], place: ['snow'] } },
  { id: 'u13', intent: 'free', text: '恐竜の骨の化石が展示されている広場', want: { object: ['dinosaur'] } },
  { id: 'u14', intent: 'free', text: '川に灯籠が流れる、夏の夜の川辺', want: { place: ['river'], object: ['lantern'] } },
  // ---- athletic ----
  { id: 'u15', intent: 'athletic', text: 'すべり台とブランコとシーソーを順番に渡っていく公園のアスレチック', want: { object: ['slide', 'swing', 'seesaw'] } },
  { id: 'u16', intent: 'athletic', text: '宝箱を開けながら進む、洞窟のアスレチック', want: { object: ['treasure'], place: ['cave'] } },
  { id: 'u17', intent: 'athletic', text: 'お城の玉座の間をめざして、城の中を跳んで進む', want: { place: ['throne_room', 'keep'] } },
  { id: 'u18', intent: 'athletic', text: '大きな噴水のまわりをぐるぐる回りながら登る', want: { object: ['fountain'] } },
];
