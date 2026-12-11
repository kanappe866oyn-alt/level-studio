// 40 requests for the breadth audit (2026-11-14), written before looking at the type words, the world words or
// the reading code, as a first-time user might write them. Do not edit after this commit: the audit measures how
// the generator copes with them as they are.
//   intent: the mode the writer had in mind (for judging only, never passed to the generator)
//   tags:   out = a world the 12 worlds do not have / scale = a size or length asked for / play = a way of playing
//           asked for / nomode = no word naming the kind of game (shooter, course, walk, ...) / short / long
export const BREADTH_PROMPTS = [
  // ---- meant as FPS (12) ----
  { id: 'f01', intent: 'fps', tags: ['short'], text: '雪山で撃ち合い' },
  { id: 'f02', intent: 'fps', tags: ['out'], text: '廃墟になった遊園地で、観覧車やジェットコースターの陰に隠れながら銃で戦うマップ' },
  { id: 'f03', intent: 'fps', tags: ['out'], text: '夜の学校。教室と廊下と体育館を使って、5対5で撃ち合いたい' },
  { id: 'f04', intent: 'fps', tags: ['out'], text: '海底都市のドームの中でチーム戦。ガラスのトンネルでドーム同士がつながっている' },
  { id: 'f05', intent: 'fps', tags: ['play'], text: '宇宙船の中の狭い通路で戦う近距離のマップ。初心者でも迷わないように単純な形で' },
  { id: 'f06', intent: 'fps', tags: ['scale', 'play'], text: '広大な砂漠で、車で走り回りながら撃ち合えるマップ' },
  { id: 'f07', intent: 'fps', tags: ['out'], text: '狭い路地だらけの近未来の都会で戦いたい。ビルの屋上を伝って移動できるとうれしい' },
  { id: 'f08', intent: 'fps', tags: [], text: 'スナイパーが活躍できる、見晴らしのいい丘陵地帯' },
  { id: 'f09', intent: 'fps', tags: ['out'], text: 'ピラミッドの遺跡の中で、宝を守る側と奪う側に分かれて戦う' },
  { id: 'f10', intent: 'fps', tags: ['scale', 'play'], text: '小さなマップで、すぐ敵に出会える3対3用' },
  { id: 'f11', intent: 'fps', tags: ['out', 'play', 'long'], text: '幽霊屋敷で、鬼ごっこのように隠れながら撃ち合う。暗くて怖い雰囲気にしてほしい。部屋がたくさんあって、どこから敵が来るかわからない感じ。' },
  { id: 'f12', intent: 'fps', tags: ['long'], text: '港の倉庫街。コンテナが積まれていて、上に登ったり間を抜けたりできる。チーム同士で拠点を取り合う' },
  // ---- meant as free walking (14) ----
  { id: 'p01', intent: 'free', tags: ['out', 'long'], text: '和風の温泉街を浴衣でぶらぶらしたい。湯けむりと提灯と、川沿いの旅館。' },
  { id: 'p02', intent: 'free', tags: ['nomode', 'short'], text: '静かな雪の村。小さな教会と、凍った池がある。' },
  { id: 'p03', intent: 'free', tags: ['scale', 'nomode', 'short'], text: '広大な草原と、遠くに見える古城' },
  { id: 'p04', intent: 'free', tags: ['out'], text: '近未来の都会を歩いて回りたい。ネオンの看板と高架の電車。' },
  { id: 'p05', intent: 'free', tags: ['out'], text: '遊園地を散歩。メリーゴーランドと観覧車とお化け屋敷がある。' },
  { id: 'p06', intent: 'free', tags: ['scale', 'nomode', 'short'], text: '小さな島に灯台が一つだけ。' },
  { id: 'p07', intent: 'free', tags: ['out', 'nomode'], text: '海底都市。サンゴと魚に囲まれたドームの街。' },
  { id: 'p08', intent: 'free', tags: ['out'], text: '古い学校の校舎と校庭を探検したい' },
  { id: 'p09', intent: 'free', tags: ['play'], text: 'かくれんぼができる、入り組んだ迷路のような庭園' },
  { id: 'p10', intent: 'free', tags: ['out', 'nomode'], text: '砂漠のピラミッドと、そのふもとの市場' },
  { id: 'p11', intent: 'free', tags: ['nomode'], text: '秋の紅葉がきれいな山寺。長い石段を登っていく。' },
  { id: 'p12', intent: 'free', tags: [], text: 'ゆっくり歩ける、花畑と風車の村' },
  { id: 'p13', intent: 'free', tags: ['out', 'nomode'], text: '宇宙船の中の居住区。窓から地球が見える。' },
  { id: 'p14', intent: 'free', tags: ['scale', 'play', 'long'], text: '子どもが迷わないくらいの小さな町。真ん中に広場があって、どこからでも見える時計台がある。' },
  // ---- meant as athletic (14) ----
  { id: 'a01', intent: 'athletic', tags: ['scale', 'play', 'short'], text: '初心者向けの短いアスレチック' },
  { id: 'a02', intent: 'athletic', tags: ['play'], text: '上級者向けの、落ちたら最初からのきびしいジャンプコース' },
  { id: 'a03', intent: 'athletic', tags: ['nomode', 'short'], text: '雲の上を跳んで渡っていくステージ' },
  { id: 'a04', intent: 'athletic', tags: ['nomode', 'short'], text: 'お菓子の家を登っていく' },
  { id: 'a05', intent: 'athletic', tags: ['out'], text: '幽霊屋敷の中を、動く家具や落ちてくるシャンデリアをよけながら進む' },
  { id: 'a06', intent: 'athletic', tags: ['out'], text: '遊園地のジェットコースターのレールの上を走るアスレチック' },
  { id: 'a07', intent: 'athletic', tags: ['out'], text: '海底の遺跡を、泡に乗って上へ上へと登っていく' },
  { id: 'a08', intent: 'athletic', tags: ['out'], text: '学校の校舎を、机や黒板を足場にして屋上まで登る' },
  { id: 'a09', intent: 'athletic', tags: ['scale', 'long'], text: '長い長いコース。いろんな仕掛けが次々に出てくる、30分くらい遊べるもの。' },
  { id: 'a10', intent: 'athletic', tags: [], text: '溶岩が流れる火山を、岩から岩へ跳んで渡る' },
  { id: 'a11', intent: 'athletic', tags: ['play'], text: '友だちと競争できる障害物レース' },
  { id: 'a12', intent: 'athletic', tags: ['nomode'], text: '歯車とベルトコンベアの時計塔の中を登っていく' },
  { id: 'a13', intent: 'athletic', tags: ['nomode', 'long'], text: '氷の上で滑りながら進むステージ。つるつるの床と、転がってくる雪玉。' },
  { id: 'a14', intent: 'athletic', tags: ['out'], text: '近未来の都会のビルからビルへ飛び移るパルクール' },
];
