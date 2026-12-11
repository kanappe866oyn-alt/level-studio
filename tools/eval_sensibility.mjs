// How well do requests written by feeling ("和風", "メタリック", "公園にあるような", "調理器具") reach the models a person would call fitting?
// Hand-made probes: a request in the user's own kind of words, and a pattern on the model LABELS and aliases (what a person sees),
// never on tags or the derived data. A probe passes when at least `min` models whose label matches are among the candidates the
// AI is shown (the 24 of selectModelContext). Run: node tools/eval_sensibility.mjs [--json]
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import LIBRARY from '../src/data/model_library.json' with {type:'json'};

export const PROBES = [
  {request:'和風な雰囲気にしたい。',fit:/鳥居|灯籠|提灯|行灯|縁台|茶屋|町家|門松|琴|三味線|障子|瓦|竹垣|茅葺|神社|寺|風鈴|畳|ししおどし|石灯籠/,min:5},
  {request:'近未来感のある空間にしたい。',fit:/ホログラム|ロボット|転送|炉心|ポッド|SF|宇宙|コンピューター|サーバー|ドーム型|充電|アンテナ|操縦席/,min:5},
  {request:'メタリックな雰囲気の作業場。',fit:/ステンレス|鉄|金属|旋盤|溶接|ボール盤|配管|パイプ|炉心|ロボット|クレーン|ボンベ|コンベヤー|ホッパー|タンク/,min:4},
  {request:'公園にあるようなものを置く。',fit:/ベンチ|シーソー|ブランコ|滑り台|水飲み|噴水|街灯|花壇|砂場|東屋|遊具|バス停/,min:4},
  {request:'調理器具がそろった場所。',fit:/コンロ|鍋|窯|かまど|おたま|中華鍋|調理|キッチン|フライパン|厨房/,min:4},
  {request:'子供が遊べるものがほしい。',fit:/滑り台|ブランコ|シーソー|跳び箱|木馬|積み木|おもちゃ|ガチャ|汽車|三輪車|砂場/,min:3},
  {request:'音を奏でる道具がある部屋。',fit:/ヴァイオリン|木琴|三味線|ギター|琴|太鼓|ハープ|オルガン|ドラム|ピアノ|楽器/,min:4},
  {request:'古めかしいレトロな感じにしたい。',fit:/レトロ|古い|昔|蒸気|煉瓦|活版|糸車|ガス灯|ミシン|旋盤|ブリキ|行灯|かまど|看板/,min:4},
  {request:'ファンタジーっぽい雰囲気。',fit:/魔法|魔女|水晶|竜|騎士|剣|大釜|杖|妖精|キノコ|ゲル|錬金/,min:4},
  {request:'無骨で工業的な場所。',fit:/工場|旋盤|クレーン|配管|ボンベ|コンテナ|発電|プラント|溶接|コンベヤー|ドラム缶|機械|ホッパー/,min:4},
  {request:'木のぬくもりを感じる空間。',fit:/木製|木の|丸太|板壁|竹|木天板|木目|木造/,min:4},
  {request:'清潔感のある病院のような部屋。',fit:/診察|診療|病院|医療|ベッド|担架|車椅子|薬品|顕微鏡|点滴|スキャナー|骨格/,min:4},
  {request:'不気味で荒れ果てた廃墟の雰囲気。',fit:/廃墟|焼け焦げ|瓦礫|崩れ|折れた|廃車|朽ち|枯れ|割れ|錆/,min:3},
  {request:'南国のリゾートのような雰囲気。',fit:/ヤシ|バナナ|サボテン|熱帯|南国|アガベ|ヨット|ゴムの木|シダ/,min:3},
  {request:'秋らしい景色にしたい。',fit:/紅葉|黄葉|イチョウ|柿|かぼちゃ|稲|ススキ|収穫|枯れ|落ち葉|栗/,min:4},
  {request:'ヨーロッパの街並みのような雰囲気。',fit:/煉瓦|教会|時計塔|石畳|ガス灯|百貨店|店舗|噴水|洋館|石造り|広場/,min:4},
  {request:'港町らしい雰囲気にする。',fit:/桟橋|漁船|灯台|ボラード|魚|帆船|倉庫|クレーン|貨物|ヨット|船/,min:4},
  {request:'学校っぽい場所にしたい。',fit:/校舎|黒板|学校|ブランコ|滑り台|跳び箱|下駄箱|地球儀|机と椅子|校庭/,min:3},
  {request:'照明器具がほしい。',fit:/灯|ランタン|ランプ|シャンデリア|燭台|行灯|提灯|街灯|ライト/,min:5},
  {request:'祭りのにぎやかな雰囲気。',fit:/提灯|屋台|櫓|太鼓|神輿|盆踊り|幕|門松|風鈴|ガチャ/,min:4},
  {request:'軍事基地のような場所。',fit:/土のう|戦車|鉄条網|砲台|見張り|対戦車|塹壕|バリケード|検問|ドラム缶|コンテナ/,min:4},
  {request:'ガラスがきらきらした感じ。',fit:/ガラス|温室|水晶|風鈴|ステンドグラス|角灯|ランタン|ホログラム/,min:3},
  {request:'石造りの重厚な雰囲気。',fit:/石|煉瓦|城|砲台|石垣|砦|石積み|石造り|石像|石窯|石臼/,min:5},
  {request:'ほっとするような田舎ののんびりした風景。',fit:/民家|納屋|畑|田|稲|牧場|茅葺|水車|麦わら|かかし|干し草|厩舎|犂/,min:5},
  {request:'魚や海の仕事に関わる道具。',fit:/漁船|桟橋|魚|ボラード|灯台|帆船|網|潮|海|船/,min:3},
  {request:'スポーツや運動ができる場所。',fit:/跳び箱|ボール|ゴール|ブランコ|シーソー|鉄棒|ネット|トラック/,min:2},
  {request:'本格的な厨房で働く場面。',fit:/厨房|コンロ|石窯|作業台|ステンレス|フード|鍋|調理|冷蔵/,min:4},
  {request:'ハイテクな研究所。',fit:/実験|顕微鏡|培養|ホログラム|サーバー|スキャナー|ロボット|ポッド|装置|SF|コンピューター/,min:5},
  {request:'静かで落ち着いた和室のような空間。',fit:/畳|行灯|障子|琴|三味線|茶|縁台|竹|石灯籠|風鈴|盆栽/,min:4},
];

// Written after the concept table, with other words, as a check that the table is not just fitted to the first set.
export const HELD_OUT = [
  {request:'ちょっとヨーロッパ風のおしゃれなカフェテラス。',fit:/煉瓦|石畳|ガス灯|洋館|ベンチ|噴水|カフェ|パラソル|店舗|煙突/,min:4},
  {request:'鉄っぽい無機質な倉庫の中。',fit:/鉄|ステンレス|金属|コンテナ|ドラム缶|倉庫|配管|旋盤|ボンベ|クレーン|タンク|パイプ/,min:4},
  {request:'懐かしい昭和の雰囲気。',fit:/ミシン|ブリキ|ガス灯|行灯|活版|旋盤|かまど|糸車|看板|蒸気|電話ボックス|ガチャ|銭湯|下駄箱/,min:4},
  {request:'歴史を感じる古い街並み。',fit:/煉瓦|石畳|時計塔|教会|ガス灯|町家|石造り|石垣|古い|土蔵|櫓|公会堂/,min:4},
  {request:'海を感じる場所にしたい。',fit:/桟橋|漁船|灯台|ボラード|魚|帆船|ヨット|潮|海|貨物|船/,min:4},
  {request:'静けさのある神聖な場所。',fit:/神社|寺|鳥居|灯籠|狛犬|注連縄|教会|祭壇|遺跡|石灯籠|立石/,min:4},
  {request:'戦いの跡のような荒れた場所。',fit:/焼け焦げ|瓦礫|崩れ|折れた|廃車|塹壕|土のう|鉄条網|戦車|バリケード|廃墟|対戦車/,min:4},
  {request:'にぎやかな夏祭り。',fit:/提灯|屋台|櫓|太鼓|神輿|盆踊り|風鈴|ガチャ|幕|赤提灯/,min:4},
  {request:'木造のあたたかい雰囲気の家。',fit:/木造|木製|丸太|板壁|ログ|茅葺|町家|民家|木の|竹|板/,min:4},
  {request:'宇宙基地っぽい場所。',fit:/SF|宇宙|ドーム型|アンテナ|ローバー|ホログラム|ポッド|炉心|操縦席|転送|ロボット|充電/,min:5},
  {request:'農作業ができそうな畑のある風景。',fit:/畑|田|稲|犂|ミルク缶|納屋|干し草|かかし|トラクター|ブドウ棚|ネギ|キャベツ|かぼちゃ|厩舎/,min:5},
  {request:'楽器がいっぱいの音楽スタジオ。',fit:/ヴァイオリン|木琴|三味線|ギター|琴|太鼓|ハープ|オルガン|ドラム|ピアノ|ステージ|スタンド/,min:4},
  {request:'レストランの厨房みたいな場所。',fit:/厨房|コンロ|石窯|作業台|ステンレス|フード|鍋|調理|冷蔵|中華/,min:4},
  {request:'何か実験が行われていそうな場所。',fit:/実験|顕微鏡|培養|フラスコ|装置|薬品|スキャナー|サーバー|ポッド|炉心|ホログラム|蒸留/,min:4},
  {request:'冬のしんとした景色。',fit:/針葉樹|メタセコイア|杉|氷|雪|枯れ|凍|松/,min:3},
  {request:'手作りの職人の工房の雰囲気。',fit:/工房|職人|作業台|旋盤|炉|ミシン|糸車|活版|ろくろ|窯|金床|万力|ボール盤|靴/,min:5},
  {request:'キャンプに行ったときのような場所。',fit:/キャンプ|テント|焚き火|ランタン|チェア|野営|ゲル|寝袋/,min:3},
  {request:'ガラス張りの明るい温室のような空間。',fit:/温室|ガラス|ハーブ|花壇|植|バラ|アジサイ|ヒヤシンス|水晶|風鈴/,min:4},
  {request:'石でできた古い城のような場所。',fit:/石|城|砦|櫓|砲台|石垣|石積み|煉瓦|塔|甲冑/,min:5},
  {request:'子供がわくわくするかわいい場所。',fit:/滑り台|ブランコ|シーソー|木馬|積み木|おもちゃ|ガチャ|汽車|跳び箱|砂場|ゴリラ|キノコの家/,min:3},
];

// A third set in everyday wording (places, moods, kinds, styles beyond the first two), written BEFORE the table was widened for it.
export const EVERYDAY = [
  {request:'縁側のある古い日本家屋のような場所。',fit:/民家|縁台|茅葺|町家|行灯|障子|畳|かまど|風鈴|盆栽|土蔵|納屋/,min:4},
  {request:'北欧っぽいナチュラルな部屋。',fit:/木製|木天板|木の|ソファ|ランプ|観葉|植物|棚|机|椅子/,min:4},
  {request:'スチームパンクっぽい機械仕掛けの世界。',fit:/蒸気|歯車|配管|パイプ|機関車|ボイラー|活版|旋盤|ミシン|真鍮|煙突|ガス灯|蒸留/,min:4},
  {request:'豪華で華やかな場所。',fit:/シャンデリア|百貨店|噴水|金|真鍮|オルガン|像|甲冑|ガラス|公会堂|ステージ/,min:3},
  {request:'質素で簡素な暮らし。',fit:/民家|かまど|羽釜|藁|木製|納屋|畑|手押し|ミルク缶|犂|麦わら|水車|干し草/,min:4},
  {request:'開放感のある広々とした広場。',fit:/広場|噴水|ベンチ|街灯|時計塔|像|石畳|花壇|東屋|公会堂/,min:3},
  {request:'生活感のある台所。',fit:/台所|鍋|食器|流し|冷蔵|かまど|コンロ|調理|洗濯|テーブル|椅子|水切り|食器棚/,min:5},
  {request:'手作りの温もりがある雑貨屋。',fit:/木製|木の|工芸|ろくろ|糸車|看板|棚|布|陳列|花桶|台/,min:4},
  {request:'涼しげな夏の水辺。',fit:/睡蓮|花菖蒲|ヨット|桟橋|潮|ビーチ|風鈴|噴水|水飲み|池|水車|岸|水/,min:4},
  {request:'神秘的で幻想的な森。',fit:/キノコ|妖精|水晶|苔|ブナ|杉|大木|魔法|竜|立石|巨大|ミステリ|シダ/,min:4},
  {request:'ロマンチックな花のある庭。',fit:/バラ|花|アジサイ|ヒヤシンス|花壇|ハーブ|ベンチ|噴水|ハナミズキ|タンポポ|ポピー/,min:5},
  {request:'看板や標識がある通り。',fit:/看板|標識|信号|掲示|案内|のぼり|バス停|横断幕|ポスト|縦看板/,min:4},
  {request:'雑貨や文房具がある書斎。',fit:/本|書|万年筆|ペン|机|インク|地球儀|ランプ|文具|ノート|棚|標本/,min:4},
  {request:'農具がいろいろある納屋。',fit:/犂|鍬|ミルク缶|干し草|一輪車|納屋|桶|ポンプ|トラクター|荷馬車|俵|かかし/,min:4},
  {request:'おもちゃ箱みたいにカラフルな場所。',fit:/おもちゃ|積み木|ガチャ|木馬|汽車|キノコの家|遊具|跳び箱|シーソー|ブランコ/,min:3},
  {request:'武器や防具が飾られた広間。',fit:/剣|甲冑|騎士|盾|槍|砲|戦車|杖|鎧|砲台|対戦車/,min:3},
  {request:'治療や手術に使う道具。',fit:/診察|医療|担架|薬品|顕微鏡|点滴|スキャナー|骨格|歯科|ベッド|車椅子/,min:4},
  {request:'下町の商店街の路地裏。',fit:/商店|屋台|看板|提灯|銭湯|ガス灯|自動販売機|ポスト|自転車|電話ボックス|のぼり|赤提灯|ガチャ/,min:5},
  {request:'ひんやりした地下の遺跡。',fit:/遺跡|石|洞窟|岩|立石|苔|像|ペトログリフ|柱|祭壇|晶洞/,min:4},
  {request:'荒涼とした砂漠の廃れた町。',fit:/砂漠|サボテン|廃|瓦礫|メサ|砂岩|荒|枯|西部|廃車|焼け焦げ/,min:4},
  {request:'ごちゃごちゃした作業場。',fit:/工具|作業台|旋盤|溶接|ボール盤|万力|金床|木箱|ドラム缶|コンテナ|機械|ボンベ/,min:5},
  {request:'ピカピカの新しいオフィス。',fit:/オフィス|ガラス張り|高層|百貨店|サーバー|デスク|コンピューター|ホログラム|充電|机|椅子/,min:3},
  {request:'花火大会のにぎわい。',fit:/屋台|提灯|櫓|盆踊り|太鼓|神輿|ガチャ|風鈴|幕|ラーメン/,min:4},
  {request:'雪国の静かな村。',fit:/民家|針葉樹|杉|氷|雪|茅葺|納屋|火の見|櫓|かまくら|メタセコイア|松/,min:4},
  {request:'ヨーロッパの田舎の農場。',fit:/納屋|牧場|厩舎|風車|煉瓦|畑|干し草|荷馬車|ブドウ|水車|ミルク缶|馬/,min:5},
  {request:'海賊のような冒険の雰囲気。',fit:/帆船|宝箱|樽|桟橋|ヨット|船|灯台|洞窟|潮|海蝕|潜水/,min:3},
  {request:'ラボのような清潔で白い空間。',fit:/実験|顕微鏡|培養|フラスコ|スキャナー|ポッド|薬品|ホログラム|サーバー|ロボット|装置/,min:4},
  {request:'家電のそろった暮らし。',fit:/冷蔵|洗濯|ロボット|コンロ|充電|電子|テレビ|サーバー|家事|炊飯|電気/,min:3},
  {request:'重厚で歴史のある建物。',fit:/石造り|煉瓦|教会|時計塔|城|公会堂|砦|櫓|神社|寺|洋館|博物館|美術館/,min:5},
  {request:'子供部屋みたいに明るくてやさしい雰囲気。',fit:/おもちゃ|積み木|木馬|ベッド|ガチャ|汽車|机|ブランコ|ぬいぐるみ|キノコの家|ゲル|やさしい/,min:3},
];

// A fourth set, written after the table was widened and NEVER used to tune it: the honest check of how far the table reaches.
export const UNSEEN = [
  {request:'ほっこりする喫茶店。',fit:/カフェ|カウンター|ランプ|木製|テーブル|椅子|食器|コーヒー|ソファ|シャンデリア|ガス灯/,min:4},
  {request:'武骨な男の秘密基地。',fit:/工具|ドラム缶|木箱|旋盤|コンテナ|倉庫|ボール盤|金床|トタン|バリケード|万力/,min:4},
  {request:'ファミリー向けの賑やかな遊園地。',fit:/ブランコ|シーソー|滑り台|汽車|木馬|ガチャ|屋台|跳び箱|観覧|回転|踊り/,min:3},
  {request:'古い映画に出てきそうな町。',fit:/映画館|看板|ガス灯|百貨店|電話ボックス|自動販売機|ポスト|時計塔|煉瓦|店舗|公会堂/,min:4},
  {request:'武家屋敷の庭。',fit:/石灯籠|盆栽|竹垣|門|畳|松|縁台|灯籠|池|茶|四つ目垣/,min:4},
  {request:'戦場の最前線。',fit:/土のう|塹壕|鉄条網|戦車|バリケード|対戦車|砲台|見張り|検問|ドラム缶|ヘリ/,min:5},
  {request:'天文台のある丘。',fit:/天文台|ドーム|観測|アンテナ|望遠|ベンチ|草|岩|風車/,min:3},
  {request:'おばあちゃんの家の庭先。',fit:/民家|縁台|盆栽|畑|ミルク缶|かかし|手押し|ポンプ|花壇|納屋|風鈴|行灯/,min:4},
  {request:'ハロウィンのような不気味でかわいい雰囲気。',fit:/かぼちゃ|魔女|大釜|キノコ|妖精|灯|枯れ|ランタン|玩具|竜|魔法|蜘蛛/,min:3},
  {request:'ジャングルの探検。',fit:/ヤシ|シダ|バナナ|ゴムの木|熱帯|大木|蔓|ヨット|潜水|洞窟|探検|バオバブ|ユーカリ/,min:3},
  {request:'ガーデニングが趣味の人の庭。',fit:/花壇|ハーブ|バラ|アジサイ|ヒヤシンス|庭木|花桶|ブドウ棚|ネギ|ポピー|盆栽|温室/,min:5},
  {request:'工場の夜景。',fit:/工場|プラント|発電|煙突|タンク|クレーン|照明|灯|蒸留|冷却塔/,min:4},
  {request:'お祭り帰りの神社。',fit:/神社|鳥居|提灯|屋台|参道|狛犬|石灯籠|櫓|太鼓|神輿|灯籠/,min:5},
  {request:'ひんやりした金属の質感の研究室。',fit:/ステンレス|金属|鉄|実験|顕微鏡|培養|装置|スキャナー|サーバー|フラスコ|ポッド/,min:5},
  {request:'ふわふわした可愛い部屋。',fit:/ベッド|ソファ|クッション|ぬいぐるみ|ゲル|フェルト|積み木|木馬|おもちゃ|テント|キノコの家/,min:3},
  {request:'渋い大人の隠れ家バー。',fit:/カウンター|ランプ|オルガン|ガス灯|木製|燭台|シャンデリア|樽|ステンレス|煉瓦|角灯/,min:3},
  {request:'高原の牧場でのんびり。',fit:/牧場|厩舎|干し草|ミルク缶|水車|牧|馬|柵|杉|放牧|風車|犂/,min:4},
  {request:'海辺の古い灯台のある村。',fit:/灯台|桟橋|漁船|ボラード|魚|民家|岩|潮|海|帆船|倉庫|ヨット/,min:5},
  {request:'近代的で無機質な駅。',fit:/駅|改札|ガラス張り|百貨店|電話ボックス|充電|信号|バス|高層|サーバー|タクシー/,min:4},
  {request:'手のこんだ装飾の教会。',fit:/教会|ステンドグラス|オルガン|燭台|像|石造り|シャンデリア|祭壇|時計塔|ガラス|パイプ/,min:3},
];

// A fifth set, written BEFORE the table was widened for the fourth: it is the unseen set of the next round.
export const UNSEEN_2 = [
  {request:'甘い香りのするパン屋さん。',fit:/パン|石窯|煉瓦|オーブン|小麦|ラック|看板|暖簾|窯/,min:3},
  {request:'雨の日の静かな商店街。',fit:/商店|屋台|提灯|看板|ガス灯|銭湯|自動販売機|傘|ポスト|のぼり|電話ボックス/,min:4},
  {request:'忍者屋敷みたいな日本家屋。',fit:/民家|町家|障子|畳|行灯|縁台|土蔵|瓦|櫓|隅櫓|板壁|茅葺/,min:4},
  {request:'サーカスのテントのある広場。',fit:/テント|ゲル|幕|旗|のぼり|屋台|ガチャ|キノコの家|櫓|木馬|噴水/,min:3},
  {request:'秋の運動会。',fit:/跳び箱|ブランコ|校舎|テント|幕|旗|ベンチ|イチョウ|紅葉|柿|ゴール|黄葉/,min:3},
  {request:'キャンプファイヤーを囲む夜。',fit:/キャンプ|焚き火|テント|ランタン|チェア|ゲル|薪|丸太|ベンチ/,min:4},
  {request:'発明家の工房。',fit:/旋盤|作業台|万力|金床|ボール盤|溶接|活版|ミシン|糸車|歯車|装置|蒸留|工具/,min:5},
  {request:'畳のある茶室。',fit:/畳|茶|縁台|行灯|障子|盆栽|竹|石灯籠|風鈴|琴|三味線/,min:4},
  {request:'雪山の山小屋。',fit:/ログハウス|山小屋|杉|針葉樹|氷|雪|岩|火の見|かまど|丸太|テント|メタセコイア/,min:4},
  {request:'宇宙船の中。',fit:/操縦席|ポッド|ホログラム|ロボット|転送|宇宙服|コンピューター|SF|炉心|充電|サーバー/,min:5},
  {request:'未来都市の街角。',fit:/ガラス張り|高層|充電|ホログラム|ロボット|電気自動車|ポッド|百貨店|SF|信号|自動改札/,min:4},
  {request:'古代文明の神殿。',fit:/遺跡|立石|石像|ペトログリフ|祭壇|石柱|石|晶洞|洞窟|ピラミッド|神殿/,min:4},
  {request:'港の朝市。',fit:/魚|屋台|桟橋|漁船|ボラード|木箱|テント|花桶|看板|市場|ミルク缶/,min:4},
  {request:'果樹園。',fit:/柿|ブドウ|果樹|リンゴ|実|棚|庭木|バナナ|かぼちゃ|畑/,min:3},
  {request:'おしゃれなブティック街。',fit:/百貨店|ガス灯|煉瓦|看板|ベンチ|店舗|花桶|ポスト|噴水|石畳|シャンデリア/,min:4},
  {request:'ほこりをかぶった古い倉庫。',fit:/倉庫|木箱|樽|ドラム缶|コンテナ|古い|廃|錆|クレーン|煉瓦|トタン|瓦礫/,min:4},
  {request:'消防や救助の現場。',fit:/消防|救急|ヘリ|担架|車椅子|消火|梯子|ポンプ|パトカー|救助/,min:3},
  {request:'結婚式の会場。',fit:/教会|花|バラ|シャンデリア|オルガン|アーチ|噴水|公会堂|ベンチ|ガラス|ヒヤシンス/,min:4},
  {request:'釣りをする川辺。',fit:/桟橋|漁船|魚|川|水|柳|ボート|小舟|ベンチ|岸|ヨット|岩/,min:4},
  {request:'たくさんの本に囲まれた図書館。',fit:/本棚|本|机|椅子|ランプ|地球儀|書|ソファ|はしご|棚|ブックエンド/,min:4},
];

export function evaluate({probes = PROBES, maxModels = 24, select = selectModelContext} = {}) {
  return probes.map(probe => {
    const selection = select(probe.request, {maxModels});
    const shown = selection.models.map(m => m.key);
    const pool = Object.entries(LIBRARY).filter(([, info]) => probe.fit.test([info.label, ...(info.aliases || [])].join(' '))).map(([key]) => key);
    const reachable = pool.length >= probe.min;
    const hits = shown.filter(key => probe.fit.test([LIBRARY[key]?.label, ...(LIBRARY[key]?.aliases || [])].join(' ')));
    return {request: probe.request, min: probe.min, reachable, hits: hits.length, passed: hits.length >= probe.min, pool: pool.length, shown: shown.length, hitLabels: hits.map(key => LIBRARY[key].label)};
  });
}

if (process.argv[1]?.endsWith('eval_sensibility.mjs')) {
  const show = (title, probes, options = {}) => {
    const results = evaluate({probes, select: (request, o) => selectModelContext(request, {...o, ...options})});
    console.log('== ' + title);
    for (const r of results) console.log(`${r.passed ? 'ok  ' : r.reachable ? 'MISS' : 'none'} ${String(r.hits).padStart(2)}/${r.min} (pool ${String(r.pool).padStart(3)}) ${r.request}`);
    const passed = results.filter(r => r.passed).length, hitRate = results.reduce((n, r) => n + Math.min(r.hits, r.min) / r.min, 0) / results.length;
    console.log(`passed ${passed}/${results.length}; mean share of the wanted count reached ${(hitRate * 100).toFixed(0)}%`);
    return {passed, total: results.length, hitRate};
  };
  if (process.argv.includes('--compare')) {
    const row = (name, probes) => ({name, before: show(name + ' (feeling layer off)', probes, {feeling: false}), after: show(name + ' (feeling layer on)', probes)});
    const rows = [row('first set', PROBES), row('held-out set', HELD_OUT), row('everyday wording', EVERYDAY), row('unseen (round 1)', UNSEEN), row('unseen 2 (round 2)', UNSEEN_2)];
    console.log('\nSUMMARY ' + JSON.stringify(rows.map(r => ({set: r.name, before: `${r.before.passed}/${r.before.total}`, after: `${r.after.passed}/${r.after.total}`, beforeShare: +(r.before.hitRate * 100).toFixed(0), afterShare: +(r.after.hitRate * 100).toFixed(0)}))));
  } else { show('first set', PROBES); show('held-out set', HELD_OUT); show('everyday wording', EVERYDAY); show('unseen', UNSEEN); show('unseen 2', UNSEEN_2); }
}
