// Named, checked maps: a map type (skeleton) + world + seed (+ obstacles asked for). Every entry is generated
// and checked in tests/diorama.test.mjs, and can be opened from the generator's "マップ一覧".
const E = (mode, layout, themeId, seed, name, text, extra = {}) => ({ id: `${mode}-${layout}-${themeId}-${seed}`, mode, layout, themeId, seed, name, text, ...extra });

export const CATALOG = [
  // ---- FPS: 3本道 ----
  E('fps', 'threelane', 'canyon_dam', 101, '峡谷の水門施設', '峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ'),
  E('fps', 'threelane', 'snow_fortress', 102, '雪原の要塞（夜）', '夜の雪原の要塞で撃ち合うチーム戦マップ', { mood: 'night' }),
  E('fps', 'threelane', 'jungle_ruins', 103, '密林の神殿前', '密林の古代遺跡で拠点を奪い合う3ルートの対戦'),
  E('fps', 'threelane', 'scifi_station', 104, '研究ステーションの格納庫', '宇宙ステーションの格納庫で3ルートの撃ち合い'),
  // ---- FPS: 爆破（2サイト） ----
  E('fps', 'bomb2', 'canyon_dam', 201, '採石場の爆破戦', '採石場でA・Bサイトを攻防する爆破マップ'),
  E('fps', 'bomb2', 'desert_bazaar', 202, '砂漠のバザール', '砂漠の市場でスパイクを設置する攻防マップ'),
  E('fps', 'bomb2', 'japanese_town', 203, '城下町の路地', '和風の城下町の路地で攻めと守りに分かれる爆破マップ'),
  E('fps', 'bomb2', 'medieval_castle', 204, '城塞の中庭', '中世の城塞でサイトを守る攻防戦'),
  E('fps', 'bomb2', 'scifi_station', 205, '夜の研究所', '夜の研究所でVALORANTのような攻防', { mood: 'night' }),
  E('fps', 'bomb2', 'volcano_forge', 206, '溶鉱炉の工房', '火山の鍛冶場で爆弾を設置する攻防マップ'),
  E('fps', 'bomb2', 'forest_village', 207, '森の集落', '森の隠れ里でA・Bサイトを守る'),
  E('fps', 'bomb2', 'canal_city', 208, '運河沿いの街区', '運河の街で攻め側と守り側に分かれる爆破マップ'),
  // ---- FPS: 爆破（3サイト） ----
  E('fps', 'bomb3', 'snow_fortress', 301, '氷河の観測基地', '雪原の基地でA・B・Cの3サイトを守る'),
  E('fps', 'bomb3', 'desert_bazaar', 302, '夕暮れの隊商宿', '夕暮れの砂漠で3サイトの攻防', { mood: 'sunset' }),
  E('fps', 'bomb3', 'scifi_station', 303, '軌道ドック', '宇宙ステーションで3サイトの爆破マップ'),
  E('fps', 'bomb3', 'medieval_castle', 304, '王都の三つの門', '城でA・B・Cサイトを攻防する'),
  // ---- FPS: 陣取り ----
  E('fps', 'control', 'jungle_ruins', 401, '遺跡の祭壇争奪', '密林の遺跡で中央の祭壇を陣取りする'),
  E('fps', 'control', 'japanese_town', 402, '夕暮れの鳥居の丘', '夕暮れの神社で中央の丘を占領し合う', { mood: 'sunset' }),
  E('fps', 'control', 'candy_land', 403, 'お菓子の国の丘', 'お菓子の国でキングオブザヒル'),
  E('fps', 'control', 'canyon_dam', 404, '採掘場の制御塔', '工業地帯で中央を奪い合うコントロールマップ'),
  // ---- アスレチック: 4区画の工場 ----
  E('athletic', 'factory', 'toy_factory', 501, '空に浮かぶおもちゃ工場', '空に浮かぶ巨大おもちゃ工場のアスレチック。歯車とバネと時計塔'),
  E('athletic', 'factory', 'candy_land', 502, 'お菓子工場', 'お菓子の国のジャンプアスレチック'),
  E('athletic', 'factory', 'volcano_forge', 503, '火山の工房', '溶岩の火山を越えていくアスレチック'),
  E('athletic', 'factory', 'snow_fortress', 504, '雪の時計塔', '雪の要塞の時計塔を目指すアスレチック'),
  // ---- アスレチック: コース（周回・蛇行・螺旋・斜行） ----
  E('athletic', 'loop', 'toy_factory', 601, 'おもちゃの周回コース', 'おもちゃの国を一周するアスレチック', { modules: ['steps', 'conveyor', 'gears', 'spring'] }),
  E('athletic', 'loop', 'candy_land', 602, '敵だらけのお菓子コース', '敵やハンマーをよけて一周するお菓子のコース', { modules: ['enemies', 'hammers', 'sweeper'] }),
  E('athletic', 'loop', 'japanese_town', 603, '城下町の屋根渡り', '和風の町を一周する平均台と動く足場のコース', { modules: ['beam', 'mover', 'blink'] }),
  E('athletic', 'loop', 'forest_village', 604, '森のアスレチック', '森を一周するリングとバネのアスレチック', { modules: ['rings', 'spring', 'steps'] }),
  E('athletic', 'loop', 'scifi_station', 605, 'ステーション外周', '宇宙ステーションの外周を回るピストンと強風のコース', { modules: ['pistons', 'wind', 'lift'] }),
  E('athletic', 'serpentine', 'toy_factory', 611, '工場の折り返しライン', 'ベルトコンベアと歯車が続く折り返しのアスレチック', { modules: ['conveyor', 'gears', 'pistons'] }),
  E('athletic', 'serpentine', 'volcano_forge', 612, '溶岩の蛇行路', '溶岩の上を蛇行する、振り子と回転バーのコース', { modules: ['hammers', 'sweeper', 'beam'] }),
  E('athletic', 'serpentine', 'desert_bazaar', 613, '砂漠の強風街道', '砂漠を折り返して進む強風と動く足場のコース', { modules: ['wind', 'mover', 'steps'] }),
  E('athletic', 'serpentine', 'canal_city', 614, '運河の飛び石', '運河の街を蛇行する飛び石とリフトのコース', { modules: ['steps', 'lift', 'rings'] }),
  E('athletic', 'serpentine', 'candy_land', 615, 'お菓子の敵の巣', '敵と開閉する足場をくぐり抜けるお菓子のコース', { modules: ['enemies', 'blink', 'spring'] }),
  E('athletic', 'spiral', 'toy_factory', 6211, 'おもちゃの螺旋塔', '螺旋を登って中心のスターを目指すアスレチック', { modules: ['climb', 'spring', 'lift'] }),
  E('athletic', 'spiral', 'jungle_ruins', 6212, '遺跡のうずまき', '遺跡をうずまき状に進む振り子と平均台のコース', { modules: ['hammers', 'beam', 'steps'] }),
  E('athletic', 'spiral', 'snow_fortress', 623, '氷の螺旋回廊', '雪の要塞を螺旋状に登る開閉する足場のコース', { modules: ['blink', 'mover', 'climb'] }),
  E('athletic', 'spiral', 'scifi_station', 624, 'リアクター螺旋', '宇宙基地を螺旋に進む回転バーとピストンのコース', { modules: ['sweeper', 'pistons', 'gears'] }),
  E('athletic', 'spiral', 'forest_village', 625, '大樹の渦', '森の渦巻きコースで敵とバネ', { modules: ['enemies', 'spring', 'rings'] }),
  E('athletic', 'zigzag', 'toy_factory', 631, '三段ジグザグ工場', '三段に折り返して登るおもちゃ工場のアスレチック', { modules: ['gears', 'conveyor', 'enemies'] }),
  E('athletic', 'zigzag', 'medieval_castle', 632, '城壁の三段登り', '城壁を往復しながら登る振り子と階段のコース', { modules: ['hammers', 'climb', 'beam'] }),
  E('athletic', 'zigzag', 'japanese_town', 633, '桜の参道ジグザグ', '桜の参道を往復する飛び石と動く足場', { modules: ['steps', 'mover', 'blink'] }),
  E('athletic', 'zigzag', 'volcano_forge', 634, '火山のピストン工場', '溶岩の工場を往復するピストンと強風のコース', { modules: ['pistons', 'wind', 'sweeper'] }),
  E('athletic', 'zigzag', 'candy_land', 635, 'キャンディの階段', 'お菓子の国を往復するバネとリングのコース', { modules: ['spring', 'rings', 'lift'] }),
  // ---- 自由: 段々の丘の町・湖を囲む町・旧市街 ----
  E('free', 'hill', 'medieval_castle', 721, '丘の上の城下町', '丘の上に城がある段々の町'),
  E('free', 'hill', 'japanese_town', 722, '坂の上の五重塔', '坂道を登ると五重塔がある和風の町'),
  E('free', 'hill', 'canal_city', 723, '段々の港町（夕暮れ）', '夕暮れの斜面に家が並ぶ段々の町', { mood: 'sunset' }),
  E('free', 'hill', 'forest_village', 724, '森の段々集落', '山あいの森に段々に広がる村'),
  E('free', 'lake', 'canal_city', 731, '湖の時計塔の町', '湖の島に時計塔が建つ湖畔の町'),
  E('free', 'lake', 'japanese_town', 732, '池のほとりの寺町', '池の島に五重塔がある和風の町'),
  E('free', 'lake', 'snow_fortress', 733, '凍った湖の城（夜）', '夜の湖畔の雪の町と湖の島の城', { mood: 'night' }),
  E('free', 'lake', 'jungle_ruins', 734, '密林の湖の神殿', '密林の湖に浮かぶ島の神殿'),
  E('free', 'oldtown', 'medieval_castle', 741, '中世の旧市街', '石畳の路地と広場がある中世の旧市街'),
  E('free', 'oldtown', 'desert_bazaar', 7421, 'バザールの旧市街', '路地が入り組む砂漠の旧市街と市場の広場'),
  E('free', 'oldtown', 'canal_city', 743, '時計塔の広場の街', '時計塔の広場を中心にした碁盤の目の街並み'),
  E('free', 'oldtown', 'scifi_station', 744, '夜のネオン旧市街', '夜のサイバーな街並みの広場めぐり', { mood: 'night' }),
  // ---- アスレチック: 塔の周りを登る／迫るマグマから逃げる ----
  E('athletic', 'tower', 'toy_factory', 641, 'おもちゃの時計塔登り', '塔の周りをぐるぐる登るおもちゃのアスレチック', { modules: ['gears', 'spring', 'blink'] }),
  E('athletic', 'tower', 'medieval_castle', 642, '城の塔登り', '城の塔の周りを登る振り子とリフトのコース', { modules: ['hammers', 'lift', 'beam'] }),
  E('athletic', 'tower', 'snow_fortress', 6431, '氷の塔の外周', '雪の塔の外周を巻きつくように登る', { modules: ['mover', 'steps', 'climb'] }),
  E('athletic', 'tower', 'candy_land', 644, 'ケーキの塔', 'お菓子の塔を敵をよけながら登る', { modules: ['enemies', 'spring', 'rings'] }),
  E('athletic', 'tower', 'volcano_forge', 651, 'マグマから逃げる火山の塔', '下からマグマが迫ってくる塔の周りを登るアスレチック', { escape: true, modules: ['barrels', 'steps', 'spring'] }),
  E('athletic', 'tower', 'canal_city', 652, '水没する時計塔', '水が上がってくる時計塔を登って脱出する', { escape: true, modules: ['lift', 'blink', 'beam'] }),
  E('athletic', 'serpentine', 'canyon_dam', 653, '溶鉱炉からの脱出', 'マグマがせり上がる工場を蛇行しながら逃げる', { escape: true, modules: ['conveyor', 'barrels', 'pistons'] }),
  E('athletic', 'loop', 'jungle_ruins', 654, '増水する遺跡', '水が満ちてくる遺跡を一周して逃げる', { escape: true, modules: ['barrels', 'hammers', 'mover'] }),
  // ---- 自由: 運河と橋で一周する街 ----
  E('free', 'canal', 'canal_city', 701, '空中運河の交易都市', '空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街'),
  E('free', 'canal', 'japanese_town', 702, '桜の城下町', '桜の城下町を散策できる、五重塔のある町並み'),
  E('free', 'canal', 'scifi_station', 703, '研究ステーションの居住区', '宇宙ステーションの研究区画を歩いて探索したい'),
  E('free', 'canal', 'desert_bazaar', 704, '夕暮れのオアシス市場', '夕暮れの砂漠のオアシス市場', { mood: 'sunset' }),
  E('free', 'canal', 'medieval_castle', 705, '城下の港町', '城と港のある中世の町'),
  E('free', 'canal', 'forest_village', 706, '森の隠れ里', '森の中の妖精の村を散歩する'),
  E('free', 'canal', 'snow_fortress', 707, '雪の港町（夜）', '夜の雪の港町', { mood: 'night' }),
  E('free', 'canal', 'jungle_ruins', 708, '密林の水上遺跡', '密林の遺跡を水路で巡る'),
  E('free', 'canal', 'candy_land', 709, 'お菓子の運河', 'お菓子の国の運河の町'),
  E('free', 'canal', 'volcano_forge', 710, '溶岩運河の鍛冶街', '溶岩の流れる鍛冶の街'),
  E('free', 'canal', 'toy_factory', 711, 'おもちゃの町', 'おもちゃの町を歩く'),
  E('free', 'canal', 'canyon_dam', 712, '峡谷の工業港', '峡谷のダムと工場の港町'),
  // ---- FPS: 縦の戦い・屋内中心・押し引きの一本道 ----
  E('fps', 'vertical', 'scifi_station', 801, '研究所の吹き抜け', '研究所の2階建ての吹き抜けで、上の階と下の階に分かれて撃ち合う'),
  E('fps', 'vertical', 'desert_bazaar', 802, '夕暮れの三層の館', '砂漠の館の回廊と屋上から中央を見下ろす縦の戦い', { mood: 'sunset' }),
  E('fps', 'indoor', 'canyon_dam', 811, '地下施設の制圧', '工業施設の屋内で、部屋と廊下を進む近距離の撃ち合い'),
  E('fps', 'indoor', 'japanese_town', 812, '夜の武家屋敷', '和風の屋敷の部屋と廊下で戦う屋内戦', { mood: 'night' }),
  E('fps', 'push', 'medieval_castle', 821, '城下町の貨車押し', '中世の町の長い一本道で、貨車を押し合う対戦'),
  E('fps', 'push', 'snow_fortress', 822, '雪原の護衛路', '雪原の要塞を結ぶ道で貨車を護衛するペイロード戦'),
  // ---- 自由: 港町・谷間の村・城壁の町・段々畑の山村 ----
  E('free', 'harbor', 'canal_city', 831, '灯台のある港町', '灯台と桟橋のある海辺の港町を歩く'),
  E('free', 'harbor', 'japanese_town', 840, '夕暮れの漁港', '夕暮れの和風の漁港を、防波堤の灯台まで散歩する', { mood: 'sunset' }),
  E('free', 'valley', 'forest_village', 841, '滝のある谷間の村', '両側が崖の谷間の村。滝と川と橋'),
  E('free', 'valley', 'jungle_ruins', 842, '密林の渓谷', '密林の渓谷を流れる川と、崖の上の神殿'),
  E('free', 'walled', 'medieval_castle', 851, '城壁の町', '城壁と堀に囲まれた中世の町を歩く'),
  E('free', 'walled', 'desert_bazaar', 852, '砂漠の城塞都市', '城壁に囲まれた砂漠の城塞都市と市場'),
  E('free', 'terraces', 'japanese_town', 861, '棚田の山村', '棚田が広がる山村と、頂上の五重塔'),
  E('free', 'terraces', 'forest_village', 862, '朝の段々畑', '段々畑と茶畑の山村を朝に散歩する', { mood: 'morning' }),
  // ---- アスレチック: 横に進む一本道・下っていくコース・分かれ道 ----
  E('athletic', 'side', 'toy_factory', 871, 'おもちゃの横スクロール', '横に進む一本道のおもちゃのアスレチック', { modules: ['steps', 'spring', 'enemies'] }),
  E('athletic', 'side', 'jungle_ruins', 872, '遺跡の一本道', '遺跡を横に進む、振り子とリフトの一本道', { modules: ['hammers', 'lift', 'beam'] }),
  E('athletic', 'descent', 'snow_fortress', 881, '雪山くだり', '雪山の頂上から段差を降りていくアスレチック', { modules: ['steps', 'blink', 'sweeper'] }),
  E('athletic', 'descent', 'volcano_forge', 882, '火山の下り道', '火山の頂上から飛び降りながら下っていくコース', { modules: ['barrels', 'mover', 'pistons'] }),
  E('athletic', 'fork', 'candy_land', 891, 'お菓子の分かれ道', '分かれ道を選んで、また合流するお菓子のコース', { modules: ['enemies', 'rings'] }),
  E('athletic', 'fork', 'scifi_station', 892, 'ステーションの二択ルート', '難しい道とやさしい道を選べる宇宙基地のコース', { modules: ['wind', 'sweeper', 'lift'] }),
  // ---- 2026-11-14: FPS 川を挟んだ撃ち合い・狙撃の谷・十字路の市街戦 ----
  E('fps', 'river', 'canyon_dam', 901, '峡谷の渡河戦', '峡谷の川を挟んで、2本の橋と浅瀬を渡って撃ち合う対戦マップ'),
  E('fps', 'river', 'japanese_town', 902, '夕暮れの川越しの城下町', '夕暮れの城下町で、川を挟んで撃ち合う', { mood: 'sunset' }),
  E('fps', 'sniper', 'snow_fortress', 911, '雪原の狙撃谷', '雪原の長い谷で、尾根の狙撃台から撃ち合うスナイパー戦'),
  E('fps', 'sniper', 'desert_bazaar', 912, '砂漠の峡谷の狙撃戦', '砂漠の谷と尾根で、長い見通しの狙撃戦'),
  E('fps', 'crossing', 'medieval_castle', 921, '城下の十字路', '中世の町の十字路を、4方向の通りから奪い合う市街戦'),
  E('fps', 'crossing', 'scifi_station', 922, '夜のネオン交差点', '夜のサイバーな街の交差点で撃ち合う市街戦', { mood: 'night' }),
  // ---- 自由: 島めぐり・森の中の遺跡・上下に重なる市場の路地 ----
  E('free', 'islands', 'canal_city', 931, '小島めぐりの港', '小島を橋と舟橋でつなぐ、島めぐりの町を歩く'),
  E('free', 'islands', 'jungle_ruins', 932, '密林の群島', '密林の小島を橋で渡り歩く群島を探索する'),
  E('free', 'forest', 'forest_village', 941, '森の奥の遺跡', '深い森の小道をたどって、遺跡と泉を巡る'),
  E('free', 'forest', 'jungle_ruins', 942, '朝の密林の小道', '密林の木々の間の小道で、朝の神殿を目指す', { mood: 'morning' }),
  E('free', 'stacked', 'desert_bazaar', 951, '重なるバザール', '屋根の上の通りと下の路地が上下に重なるバザールを歩く'),
  E('free', 'stacked', 'japanese_town', 952, '夜の二層の商店街', '上の通りと下の路地が重なる、夜の商店街', { mood: 'night' }),
  // ---- アスレチック: 2本の道で競争・空に浮かぶ小島・落ちても下の段から ----
  E('athletic', 'race', 'toy_factory', 961, 'おもちゃの競争コース', '同じ仕掛けが並ぶ2本の道で、友だちと競争するアスレチック', { modules: ['steps', 'spring', 'rings'] }),
  E('athletic', 'race', 'candy_land', 962, 'お菓子の2本道レース', '敵とハンマーをよけて、2本の道でどちらが速いか競争する', { modules: ['enemies', 'hammers'] }),
  E('athletic', 'sky', 'toy_factory', 971, '空の浮き島わたり', '空に浮かぶ小島を跳び移って、バネとリフトで雲の上のスターを目指す', { modules: ['spring', 'lift'] }),
  E('athletic', 'sky', 'forest_village', 972, '雲の上の小島', '雲の上に浮かぶ小島を、消える足場と動く足場で渡っていく', { modules: ['blink', 'mover'] }),
  E('athletic', 'tiers', 'canyon_dam', 981, '工場の3段甲板', '落ちても下の段からやり直せる、ベルトコンベアとピストンの多段コース', { modules: ['conveyor', 'pistons'] }),
  E('athletic', 'tiers', 'volcano_forge', 982, '火山の段々足場', '振り子と転がる樽をよけて、3段の足場を登る。落ちると下の段から', { modules: ['hammers', 'barrels'] }),
];

export function catalogRequest(entry) {
  // (2026-12-01, docs chapter 60) classic: the catalog's indoor maps keep the floor plan of 0.1.90 (plans/fpsMore.js)
  return { text: entry.text, mode: entry.mode, layout: entry.layout, themeId: entry.themeId, seed: entry.seed, ...(entry.layout === 'indoor' ? { classic: true } : {}), ...(entry.mood ? { mood: entry.mood } : {}), ...(entry.modules ? { modules: entry.modules } : {}), ...(entry.escape ? { escape: true } : {}) };
}

// What the top page offers to try first: one map per mode and a few other types, opened as diorama stages.
const STARTER_IDS = [
  ['fps-threelane-canyon_dam-101', '峡谷の水門施設で、3つのルートを持つ対戦マップ。高架・中央・低い整備通路の役割が分かれ、射線の分析つき。'],
  ['free-canal-canal_city-701', '運河と2本の橋で一周できる交易都市。市場・時計塔・船着き場を歩いて巡れます。'],
  ['athletic-factory-toy_factory-501', 'ベルトコンベア・回る歯車・バネ・リフトを乗り継ぎ、時計塔の屋上のスターを目指すアスレチック。'],
  ['fps-bomb2-desert_bazaar-202', '攻撃側と防衛側に分かれ、A・Bサイトを攻防する爆破マップ。路地と建物の間を回り込めます。'],
  ['free-lake-japanese_town-732', '湖の島に主役が建つ町。2本の橋のどちらからでも島へ渡れます。'],
  ['athletic-tower-volcano_forge-651', '火山の塔の周りを3周しながら登るコース。'],
];
const MODE_ART = { fps: 'combat', free: 'free', athletic: 'platforming' };
export const DIORAMA_STARTERS = STARTER_IDS.map(([id, description]) => {
  const e = CATALOG.find(c => c.id === id);
  return e && { id: e.id, title: e.name, mode: MODE_ART[e.mode], theme: { fps: 'FPS', free: '自由', athletic: 'アスレチック' }[e.mode] + 'モード', description, entry: e };
}).filter(Boolean);
