// 75 requests for the originality work (2026-11-18, docs chapter 44): written before any skeleton code. Do not edit
// after this commit: the skeleton work is measured on them as they are.
// 25 per mode. In each mode 12 ask for a layout the fixed types do not draw exactly (「L字」「中庭を囲む」「三つの島を行き来」
// 「谷底から崖の上へ」「細長い一本道」「川で二つに分かれた」「池をぐるっと一周」...), and 13 are the plain requests people write
// most (a world and a mood, no layout), where a person who builds many stages notices the same skeleton coming back.
//   want.layout: what the layout words ask for, judged on the built stage (src/diorama/skeletonMeasure.js judgeLayout):
//     shape 'L' | 'U'      the walkable ground is an L (one corner of its box empty) / a U (the middle and one side empty)
//     enclose              an open court in the middle with buildings round it on most sides
//     islands n            n (or n+1) pieces of land apart from each other, crossed only on bridges
//     rise / fall          the ground climbs 6 m or more from the start / the goal is 6 m or more below the start
//     long                 the walkable ground is long and thin (its long side twice its short side or more)
//     cross                a middle with ways out in four directions and the corners between them closed
//     split                two halves apart, joined only by bridges
//     ring                 a way round something in the middle that is not walked on (a pond, a court, a pit)
//     center               the landmark (or the course's goal) near the middle
//     levels n             n or more floor heights, each a real area (40 m² or more)
//     areas n              n or n+1 named areas
//     sides [a, b]         two kinds of place (tags) on opposite sides
//   Honest note: written by the same worker who will build the skeleton assembler; the layouts were chosen from what
//   people write, but every judge is a rule that worker can see.
export const SKELETON_PROMPTS = [
  // ---- free: layout asked for ----
  { id: 'sf01', intent: 'free', text: 'L字に曲がった商店街をのんびり歩きたい', want: { layout: { shape: 'L' } } },
  { id: 'sf02', intent: 'free', text: '中庭をぐるりと囲む修道院を散策する', want: { layout: { enclose: true } } },
  { id: 'sf03', intent: 'free', text: '三つの島を橋で行き来できる漁村', want: { layout: { islands: 3 } } },
  { id: 'sf04', intent: 'free', text: '谷底の村から崖の上の見張り台まで歩いて登れる場所', want: { layout: { rise: true } } },
  { id: 'sf05', intent: 'free', text: '細長い一本道の宿場町。端から端まで歩ける', want: { layout: { long: true } } },
  { id: 'sf06', intent: 'free', text: '広場を中心に四方へ道がのびる町', want: { layout: { cross: true } } },
  { id: 'sf07', intent: 'free', text: '川で二つに分かれた町を橋で行き来する', want: { layout: { split: true } } },
  { id: 'sf08', intent: 'free', text: '丘の上と下に分かれた村。坂道でつながっている', want: { layout: { rise: true, levels: 2 } } },
  { id: 'sf09', intent: 'free', text: '大きな池をぐるっと一周できる公園', want: { layout: { ring: true } } },
  { id: 'sf10', intent: 'free', text: '片側が港、反対側が森になっている小さな町', want: { layout: { sides: ['harbor', 'forest'] } } },
  { id: 'sf11', intent: 'free', text: '花畑と市場と森と港の四つのエリアがある町', want: { layout: { areas: 4 } } },
  { id: 'sf12', intent: 'free', text: '段々に高くなる三つの台地を階段でつないだ町', want: { layout: { levels: 3, rise: true } } },
  // ---- free: no layout ----
  { id: 'sf13', intent: 'free', text: '桜の咲く城下町を散歩したい', want: {} },
  { id: 'sf14', intent: 'free', text: '夕暮れの港町をぶらぶらしたい', want: {} },
  { id: 'sf15', intent: 'free', text: '雪の降る小さな村', want: {} },
  { id: 'sf16', intent: 'free', text: '運河のある街並みを歩きたい', want: {} },
  { id: 'sf17', intent: 'free', text: '南国の島でのんびり過ごしたい', want: {} },
  { id: 'sf18', intent: 'free', text: 'お祭りの夜の屋台通り', want: {} },
  { id: 'sf19', intent: 'free', text: '静かな森の中の遺跡を探索したい', want: {} },
  { id: 'sf20', intent: 'free', text: '湖のほとりの町', want: {} },
  { id: 'sf21', intent: 'free', text: '古い石畳の街を観光する', want: {} },
  { id: 'sf22', intent: 'free', text: '山あいの温泉街を歩く', want: {} },
  { id: 'sf23', intent: 'free', text: '未来都市を見て回りたい', want: {} },
  { id: 'sf24', intent: 'free', text: '紅葉がきれいな秋の山寺', want: {} },
  { id: 'sf25', intent: 'free', text: '砂漠のオアシスの町', want: {} },
  // ---- FPS: layout asked for ----
  { id: 'sp01', intent: 'fps', text: 'L字の通路が続く倉庫で撃ち合う', want: { layout: { shape: 'L' } } },
  { id: 'sp02', intent: 'fps', text: '中庭を囲む校舎で5対5の撃ち合い', want: { layout: { enclose: true } } },
  { id: 'sp03', intent: 'fps', text: '三つの島を橋で行き来しながら戦う対戦マップ', want: { layout: { islands: 3 } } },
  { id: 'sp04', intent: 'fps', text: '谷底と崖の上の高台に分かれて撃ち合う', want: { layout: { rise: true } } },
  { id: 'sp05', intent: 'fps', text: '長い一本の橋の上で撃ち合うマップ', want: { layout: { long: true } } },
  { id: 'sp06', intent: 'fps', text: '池をぐるっと囲む円い闘技場でチーム戦', want: { layout: { ring: true } } },
  { id: 'sp07', intent: 'fps', text: '川で二つに分かれた町で撃ち合い', want: { layout: { split: true } } },
  { id: 'sp08', intent: 'fps', text: '真ん中の塔を取り合う対戦', want: { layout: { center: true } } },
  { id: 'sp09', intent: 'fps', text: '十字の廊下で四つの部屋がつながった建物で戦う', want: { layout: { cross: true } } },
  { id: 'sp10', intent: 'fps', text: '高さの違う三つの屋上を渡り歩いて撃ち合う', want: { layout: { levels: 3 } } },
  { id: 'sp11', intent: 'fps', text: 'U字型の谷で撃ち合うチーム戦', want: { layout: { shape: 'U' } } },
  { id: 'sp12', intent: 'fps', text: '東の基地と西の基地の間に森と町がある対戦マップ', want: { layout: { areas: 4 } } },
  // ---- FPS: no layout ----
  { id: 'sp13', intent: 'fps', text: '廃工場でチーム戦', want: {} },
  { id: 'sp14', intent: 'fps', text: '雪山の基地で撃ち合い', want: {} },
  { id: 'sp15', intent: 'fps', text: 'ジャングルの遺跡で対戦', want: {} },
  { id: 'sp16', intent: 'fps', text: '夜の市街地でFPS', want: {} },
  { id: 'sp17', intent: 'fps', text: '宇宙ステーションで撃ち合う', want: {} },
  { id: 'sp18', intent: 'fps', text: '砂漠の町で5対5', want: {} },
  { id: 'sp19', intent: 'fps', text: '港の倉庫街で銃撃戦', want: {} },
  { id: 'sp20', intent: 'fps', text: '和風の城下町で撃ち合い', want: {} },
  { id: 'sp21', intent: 'fps', text: '学校の中で戦うFPS', want: {} },
  { id: 'sp22', intent: 'fps', text: '森の中で狙撃戦', want: {} },
  { id: 'sp23', intent: 'fps', text: 'ネオン街で対戦', want: {} },
  { id: 'sp24', intent: 'fps', text: '古いお城で攻防戦', want: {} },
  { id: 'sp25', intent: 'fps', text: '島の村で撃ち合い', want: {} },
  // ---- athletic: layout asked for ----
  { id: 'sa01', intent: 'athletic', text: 'L字に曲がるジャンプコース', want: { layout: { shape: 'L' } } },
  { id: 'sa02', intent: 'athletic', text: '中庭を囲む屋根の上をぐるっと一周するアスレチック', want: { layout: { ring: true } } },
  { id: 'sa03', intent: 'athletic', text: '三つの島を跳んで渡ってゴールするコース', want: { layout: { islands: 3 } } },
  { id: 'sa04', intent: 'athletic', text: '谷底から崖の上まで登るアスレチック', want: { layout: { rise: true } } },
  { id: 'sa05', intent: 'athletic', text: 'まっすぐ長い一本道の障害物コース', want: { layout: { long: true } } },
  { id: 'sa06', intent: 'athletic', text: 'うずまきのように回りながら真ん中のゴールへ向かうコース', want: { layout: { center: true } } },
  { id: 'sa07', intent: 'athletic', text: '高い所から下へ降りていくジャンプのコース', want: { layout: { fall: true } } },
  { id: 'sa08', intent: 'athletic', text: 'Uの字に折り返して戻ってくるアスレチック', want: { layout: { shape: 'U' } } },
  { id: 'sa09', intent: 'athletic', text: '四つのエリアを順番に抜けていくアスレチック', want: { layout: { areas: 4 } } },
  { id: 'sa10', intent: 'athletic', text: '山の上から川に沿って下っていくコース', want: { layout: { fall: true } } },
  { id: 'sa11', intent: 'athletic', text: '島の外周をぐるっと回るアスレチック', want: { layout: { ring: true } } },
  { id: 'sa12', intent: 'athletic', text: '段々に高くなる三つの台地を跳んで登るコース', want: { layout: { levels: 3, rise: true } } },
  // ---- athletic: no layout ----
  { id: 'sa13', intent: 'athletic', text: 'お菓子の国のアスレチック', want: {} },
  { id: 'sa14', intent: 'athletic', text: '溶岩の火山を越えるコース', want: {} },
  { id: 'sa15', intent: 'athletic', text: 'おもちゃ工場の障害物コース', want: {} },
  { id: 'sa16', intent: 'athletic', text: '雲の上の空中アスレチック', want: {} },
  { id: 'sa17', intent: 'athletic', text: '氷の洞窟を進むコース', want: {} },
  { id: 'sa18', intent: 'athletic', text: 'ジャングルのターザンコース', want: {} },
  { id: 'sa19', intent: 'athletic', text: '忍者屋敷のアスレチック', want: {} },
  { id: 'sa20', intent: 'athletic', text: '海賊船のアスレチック', want: {} },
  { id: 'sa21', intent: 'athletic', text: '夜の遊園地のジャンプコース', want: {} },
  { id: 'sa22', intent: 'athletic', text: '古代遺跡の罠をくぐり抜けるアスレチック', want: {} },
  { id: 'sa23', intent: 'athletic', text: '雪山のアスレチック', want: {} },
  { id: 'sa24', intent: 'athletic', text: '宇宙基地のジャンプコース', want: {} },
  { id: 'sa25', intent: 'athletic', text: '竹林のパルクール', want: {} },
];
