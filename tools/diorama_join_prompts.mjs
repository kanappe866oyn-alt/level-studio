// 14 requests for joining stages (2026-11-18, docs chapter 43): written before any joining code. Do not edit after this
// commit: the joining work is measured on them as they are.
// Each names two to four areas in order, in the ways people write a journey (「まず…次に…最後に」, 「AからBを抜けてC」,
// 「→」, 「〜と〜と〜をつなげて」, 「1面は…2面は…」), in free and athletic mode; two FPS requests check that a match map is
// not split into a chain (a match has no way out to the next area), and two single-area requests check that a request
// with no order in it is still one stage.
//   want.areas: the areas in order, each the tags a person would look for in that part (tools/diorama_join_eval.mjs)
//   want.single: true when the request should stay one stage
//   Honest note: written by the same worker who designed the joining; the areas use places the generator already makes.
export const JOIN_PROMPTS = [
  // ---- free: a walk through several places ----
  { id: 'j01', intent: 'free', text: 'まず港町を歩いて、次に森の中の遺跡へ、最後は丘の上のお城まで行きたい', want: { areas: [['harbor'], ['ruins'], ['keep']] } },
  { id: 'j02', intent: 'free', text: '温泉街から竹林を抜けて、山の上のお寺へ', want: { areas: [['onsen'], ['bamboo'], ['temple']] } },
  { id: 'j03', intent: 'free', text: '遊園地 → 動物園 → 水族館 の順に回る', want: { areas: [['amusement_park'], ['zoo'], ['aquarium']] } },
  { id: 'j04', intent: 'free', text: '雪の村と、砂漠のオアシスと、海底の都をつなげた世界', want: { areas: [['snow', 'village'], ['oasis'], ['undersea']] } },
  { id: 'j05', intent: 'free', text: '最初は花畑の広がる草原、その先に風車の村があって、最後に湖のほとりの町', want: { areas: [['flower_field'], ['windmill'], ['lake']] } },
  { id: 'j06', intent: 'free', text: '学校の校舎を出て、商店街を通り、駅まで歩く', want: { areas: [['school'], ['market'], ['station']] } },
  // ---- athletic: a course in stages ----
  { id: 'j07', intent: 'athletic', text: '1面は草原のジャンプコース、2面は氷の床、3面は溶岩の火山', want: { areas: [['grassland'], ['ice'], ['volcano']] } },
  { id: 'j08', intent: 'athletic', text: 'お菓子の国のアスレチックから、おもちゃ工場を抜けて、空の小島へ', want: { areas: [['cake'], ['conveyor'], ['island']] } },
  { id: 'j09', intent: 'athletic', text: 'まず塔を登って、次に空の小島を渡り、最後にジェットコースターのレールを走る', want: { areas: [['tower'], ['island'], ['coaster']] } },
  { id: 'j10', intent: 'athletic', text: '屋敷の部屋を家具で渡ったあと、迷路の庭へ出るアスレチック', want: { areas: [['furniture'], ['garden']] } },
  // ---- FPS: a match map stays one map ----
  { id: 'j11', intent: 'fps', text: '港の倉庫街から客船へ移って撃ち合う', want: { single: true } },
  { id: 'j12', intent: 'fps', text: 'まず雪山で戦って、次に砂漠で戦う', want: { single: true } },
  // ---- one area: stays one stage ----
  { id: 'j13', intent: 'free', text: '港町から灯台が見える海辺', want: { single: true } },
  { id: 'j14', intent: 'athletic', text: '岩から岩へ跳んで渡る火山のコース', want: { single: true } },
];
