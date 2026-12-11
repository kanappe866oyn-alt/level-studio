// 18 probe requests for the ways of playing and the two places the 40-request breadth set still answered with
// 「この部品はまだありません」 (docs chapter 40, 2026-11-16): driving vehicles, attacking and defending a treasure, hiding
// while shooting, hide-and-seek, falling things to dodge, many different obstacles one after another, a sliding floor,
// a ruined amusement park and a wide grassland. Written before any code for them. Do not edit after this commit.
//   want:   the mechanic (play value) or place the request is about, for judging only (never passed to the generator)
//   intent: the mode the writer had in mind (for judging only)
//   Honest note: written by the same worker who read the 9 misses; the wording avoids the 40-set's own sentences and
//   mixes plain and roundabout ways of saying each thing (「乗り物」「バギー」「ドライブ」, 「つるつる」「スケート」).
export const MECHANICS_PROMPTS = [
  // ---- vehicles (FPS) ----
  { id: 'm01', intent: 'fps', want: 'vehicle', text: 'バギーに乗って砂丘を走りながら撃ち合うチーム戦' },
  { id: 'm02', intent: 'fps', want: 'vehicle', text: '乗り物で移動できる広いフィールドの対戦マップ' },
  // ---- attack and defend a treasure (FPS) ----
  { id: 'm03', intent: 'fps', want: 'defend', text: '金庫の宝物を盗む側と守る側に分かれて戦う' },
  { id: 'm04', intent: 'fps', want: 'defend', text: '神殿の奥にある秘宝を、攻める側が奪って自分の陣地まで持ち帰る対戦' },
  // ---- hiding while shooting (FPS) ----
  { id: 'm05', intent: 'fps', want: 'hide', text: '暗い屋敷で、物陰に隠れながら不意打ちし合う撃ち合い' },
  { id: 'm06', intent: 'fps', want: 'hide', text: '隠れる場所がたくさんある倉庫で、待ち伏せしながら戦う' },
  // ---- hide-and-seek (free) ----
  { id: 'm07', intent: 'free', want: 'hide', text: '生け垣の迷路でかくれんぼして遊びたい' },
  { id: 'm08', intent: 'free', want: 'hide', text: '鬼ごっこやかくれんぼができる、隠れ場所の多い庭' },
  // ---- falling things to dodge (athletic) ----
  { id: 'm09', intent: 'athletic', want: 'chandelier', text: '天井から物が落ちてくるのをよけて進むアスレチック' },
  { id: 'm10', intent: 'athletic', want: 'chandelier', text: 'お城の大広間で、落下するシャンデリアをかわしながらゴールを目指す' },
  // ---- many different obstacles one after another (athletic) ----
  { id: 'm11', intent: 'athletic', want: 'variety', text: '毎回ちがう仕掛けが出てくる、飽きないアスレチック' },
  { id: 'm12', intent: 'athletic', want: 'variety', text: 'いろいろな種類のギミックを全部詰め込んだ障害物コース' },
  // ---- a sliding floor (athletic) ----
  { id: 'm13', intent: 'athletic', want: 'ice', text: 'つるつる滑る氷の床を渡っていくコース' },
  { id: 'm14', intent: 'athletic', want: 'ice', text: 'スケートリンクみたいに滑る足場で、止まれないまま進むアスレチック' },
  // ---- a ruined amusement park ----
  { id: 'm15', intent: 'free', want: 'ruined_park', text: '誰もいなくなった、さびれた遊園地を歩いてみたい' },
  { id: 'm16', intent: 'fps', want: 'ruined_park', text: '朽ちた観覧車のある廃園で撃ち合い' },
  // ---- a wide grassland ----
  { id: 'm17', intent: 'free', want: 'grassland', text: 'どこまでも続く草原をのんびり歩く' },
  { id: 'm18', intent: 'free', want: 'grassland', text: '風が吹く広い野原と、ぽつんと立つ一本の木' },
];
