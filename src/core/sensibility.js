// How people describe a scene is often a feeling, not a name: 「和風」「近未来感」「メタリック」「公園にあるような」「調理器具」.
// The catalogue names things (a 煉瓦のドームの石窯), and its tags are free words of whoever made each model, so a feeling word met a
// model only when both happened to use the same word. This layer bridges them. A concept says which words in a REQUEST invoke it
// (request) and which words in a MODEL's own text (tags, label, aliases, family, category, description) show that the model has that
// feeling or belongs to that place or kind (model). The match is graded 0-3 and derived from the catalogue text, so a model added
// later is covered without anyone filing it; nothing here creates an object or a requirement by itself.
//
// axis: style (era / taste), material (how it feels), setting (where it belongs), kind (what it is for), mood (atmosphere; implies others)
export const CONCEPTS = [
  // ---- style
  {id:'wafu',label:'和風',axis:'style',request:['和風','和の','和モダン','日本的','日本風','古民家','和室','京都','侘び寂び','わびさび','風情','純和風','和テイスト','日本家屋','縁側','旅館','宿場町','城下町','町屋','風流','趣のある','日本らしい','武家','武家屋敷','屋敷','侍','茶道','書院','禅','数寄屋'],model:['和風','神社','寺','鳥居','茶屋','茶室','畳','障子','提灯','灯籠','行灯','縁台','茅葺','町家','盆栽','門松','琴','三味線','風鈴','竹垣','四つ目垣','かまど','羽釜','民家','注連縄','土蔵','日本','京都','野点','板壁']},
  {id:'future',label:'近未来',axis:'style',request:['近未来','未来的','未来感','未来の','ハイテク','サイバー','SF','宇宙的','宇宙風','メカニカル','先進的','近代的','スペース'],model:['SF','近未来','未来','宇宙','ホログラム','ロボット','サイバー','ハイテク','宇宙船','転送','ポッド','充電','アンテナ','光る核']},
  {id:'retro',label:'レトロ',axis:'style',request:['レトロ','古め','昔ながら','懐かしい','ノスタルジ','アンティーク','ビンテージ','ヴィンテージ','古風','クラシック','昭和','大正ロマン','下町','年季','使い込まれた','味わい深い','時代を感じる','歴史のある','歴史を感じる'],model:['レトロ','昔','古い','アンティーク','蒸気','活版','ガス灯','ミシン','旋盤','ブリキ','明治','大正','昭和','糸車','かまど','歴史','古い村','古い街','手押し']},
  {id:'fantasy',label:'ファンタジー',axis:'style',request:['ファンタジー','魔法','魔女','メルヘン','おとぎ','異世界','RPG','ゲーム風','魔術'],model:['ファンタジー','魔法','魔女','水晶','竜','騎士','大釜','杖','妖精','錬金','甲冑','剣','キノコの家','魔術']},
  {id:'medieval',label:'中世',axis:'style',request:['中世','西洋の城','騎士','古城','城塞','城下'],model:['中世','城','砦','甲冑','騎士','石造り','砲台','櫓','隅櫓','石垣']},
  {id:'european',label:'ヨーロッパ風',axis:'style',request:['ヨーロッパ','洋風','西洋','欧風','洋館','欧州'],model:['ヨーロッパ','洋風','洋館','煉瓦','教会','時計塔','ガス灯','石畳','百貨店','噴水','オーブン']},
  {id:'industrial',label:'無骨・工業的',axis:'style',request:['無骨','工業的','工業','インダストリアル','機械的','メカ','工場風','ごついの','ゴツい','武骨','男らしい','ごつごつ'],model:['工場','工業','機械','配管','クレーン','旋盤','溶接','コンテナ','ドラム缶','ボンベ','プラント','発電','コンベヤー','物流','倉庫','ボール盤','万力','金床']},
  {id:'modern',label:'モダン・都会的',axis:'style',request:['モダン','現代的','都会的','おしゃれ','お洒落','スタイリッシュ','洗練','都会','オフィス街'],model:['現代','都会','モダン','オフィス','ビジネス','高層','百貨店','ガラス張り','商業']},
  {id:'rustic',label:'素朴・田舎',axis:'style',request:['田舎','素朴','のどか','のんびり','里山','牧歌的','農村','民芸','ほっとする','懐かしい風景','質素','簡素','つつましい','素朴な暮らし','手作り感','手作りの温もり'],model:['田舎','農村','素朴','牧場','畑','納屋','民家','水車','麦わら','かかし','干し草','里山','古い村','厩舎','犂','ミルク缶','稲']},
  {id:'tropical',label:'南国',axis:'style',request:['南国','トロピカル','リゾート','熱帯','ビーチ','常夏'],model:['南国','熱帯','ヤシ','バナナ','ビーチ','ヨット','ゴムの木','シダ','アガベ']},
  {id:'wild_west',label:'荒野・乾燥地',axis:'style',request:['荒野','砂漠','乾燥','西部劇','荒れ地','荒涼','岩山'],model:['荒野','砂漠','乾燥地','西部','サボテン','メサ','岩場','ウチワサボテン','砂岩']},
  {id:'ruins',label:'廃墟・荒廃',axis:'style',request:['廃墟','荒廃','荒れ果て','朽ち','不気味','ホラー','崩れた','古びた','荒れた'],model:['廃墟','焼け焦げ','瓦礫','崩れ','折れた','廃車','枯れ','遺跡','朽ち','錆','割られた']},
  {id:'military',label:'軍事・防御',axis:'style',request:['軍事','軍隊','戦場','戦闘','防衛','砦','戦争','要塞','兵士','前線'],model:['軍事','戦場','防御','遮蔽','土のう','戦車','砲台','塹壕','鉄条網','対戦車','見張り','検問','バリケード','野営']},
  {id:'cute',label:'かわいい・子供向け',axis:'style',request:['かわいい','可愛い','ポップ','子供向け','メルヘン','カラフル','キッズ'],model:['子供','遊具','おもちゃ','カラフル','滑り台','ブランコ','シーソー','木馬','積み木','ガチャ','汽車']},
  {id:'sacred',label:'神聖・荘厳',axis:'style',request:['神聖','荘厳','厳か','神秘的','神々しい','荘重'],model:['神社','寺','教会','鳥居','祭壇','遺跡','境内','参道','狛犬','注連縄']},
  // ---- material / feel
  {id:'metal',label:'メタリック・金属',axis:'material',request:['メタリック','金属的','金属','メタル','無機質','クローム','ステンレス','スチール','鋼鉄','鉄製','光沢のある','ピカピカ'],model:['金属','鉄','鋳鉄','鋼','ステンレス','真鍮','アルミ','銅','クローム','トタン','鉄骨','スチール','メタル','ブロンズ','配管','パイプ','ボルト','金床','鍋']},
  {id:'wood',label:'木のぬくもり',axis:'material',request:['木のぬくもり','木のぬくもり','木製','木の','ウッド','木目','ぬくもり','温かみ','ログ','丸太','木造','木質'],model:['木製','木の','木造','丸太','板壁','板','竹','木目','木天板','木枠','ウッド','ログハウス','木材','木組み']},
  {id:'stone',label:'石・重厚',axis:'material',request:['石造り','石の','重厚','石畳','煉瓦','レンガ','堅牢','どっしり','石積み','石材'],model:['石','煉瓦','石造り','石垣','石積み','石像','石臼','石窯','石灯籠','コンクリート','漆喰','岩']},
  {id:'glass',label:'ガラス・透明',axis:'material',request:['ガラス','透明','透き通','きらきら','キラキラ','クリスタル','水晶','ステンドグラス','透明感'],model:['ガラス','水晶','温室','風鈴','ステンドグラス','角灯','透明','クリスタル','ホログラム','ガラス戸']},
  {id:'fabric',label:'布・やわらか',axis:'material',request:['布','やわらか','柔らか','ふんわり','テント','フェルト','ソフト'],model:['布','テント','ゲル','フェルト','幕','のぼり','旗','バナー','傘','クッション','ソファ','暖簾','赤提灯']},
  {id:'glow',label:'光る・明るい',axis:'material',request:['光る','輝く','ネオン','発光','きらめく','ライトアップ'],model:['光る','発光','灯','ランタン','提灯','ネオン','炉心','ホログラム','ガス灯','燭台','行灯']},
  // ---- setting (where it belongs)
  {id:'park',label:'公園',axis:'setting',request:['公園','遊具','憩い','散歩','パーク'],model:['公園','遊具','ベンチ','シーソー','ブランコ','滑り台','水飲み','噴水','花壇','東屋','街灯','砂場','庭の小径']},
  {id:'kitchen',label:'調理・台所',axis:'setting',request:['調理','料理','キッチン','厨房','台所','クッキング','調理器具','食堂','かまど','炊事'],model:['調理','料理','台所','厨房','キッチン','コンロ','鍋','窯','かまど','食器','レストラン','おたま','作業台','中華']},
  {id:'school',label:'学校',axis:'setting',request:['学校','教室','校庭','学園','授業','校舎'],model:['学校','校舎','黒板','机と椅子','下駄箱','跳び箱','地球儀','校庭','ピアノ']},
  {id:'medical',label:'医療・病院',axis:'setting',request:['病院','診療所','医療','クリニック','医院','診察','看護','治療'],model:['医療','病院','診察','診療','ベッド','担架','車椅子','薬品','顕微鏡','点滴','スキャナー','骨格','歯科','診断']},
  {id:'music',label:'音楽・楽器',axis:'kind',request:['音楽','楽器','演奏','楽団','音を奏で','コンサート','バンド','弾く','奏でる'],model:['音楽','楽器','ヴァイオリン','木琴','三味線','ギター','琴','太鼓','ハープ','オルガン','ドラム','ピアノ','共鳴']},
  {id:'sport',label:'運動・体育',axis:'setting',request:['運動','スポーツ','体育','遊び場','体を動かす','トレーニング'],model:['運動','体育','スポーツ','跳び箱','ボール','ゴール','鉄棒','ブランコ','シーソー','滑り台','遊具']},
  {id:'harbor',label:'港・海辺',axis:'setting',request:['港','海辺','海','漁','船着','岸壁','海岸','浜辺','漁師'],model:['港','海','桟橋','漁船','灯台','ボラード','魚','帆船','貨物','海辺','海岸','潮','ヨット','潜水艇']},
  {id:'farm',label:'農場・畑',axis:'setting',request:['農場','牧場','畑','田んぼ','農作業','収穫','農家','田園','田畑'],model:['農','牧場','畑','田','稲','収穫','納屋','犂','ミルク缶','干し草','かかし','厩舎','ブドウ棚','ネギ','キャベツ','かぼちゃ','トラクター']},
  {id:'workshop',label:'工房・職人',axis:'setting',request:['工房','職人','工芸','ものづくり','作業場','アトリエ','手仕事','工作'],model:['工房','職人','工芸','作業台','旋盤','炉','ミシン','糸車','活版','ろくろ','窯','金床','万力','ボール盤','溶接']},
  {id:'shop',label:'商店・屋台',axis:'setting',request:['商店','屋台','市場','商店街','マーケット','お店','売店','露店','縁日'],model:['店','商店','屋台','市場','商店街','売店','看板','陳列','花屋','ガチャ','露店']},
  {id:'lab',label:'研究所・実験',axis:'setting',request:['研究所','実験','ラボ','科学','研究室','観測'],model:['研究所','実験','科学','顕微鏡','培養','スキャナー','サーバー','装置','観測','フラスコ']},
  {id:'transport',label:'駅・交通',axis:'setting',request:['駅','電車','バス停','交通','道路','信号','改札','停留所','鉄道'],model:['駅','交通','鉄道','電車','バス','信号','改札','切符','道路','タクシー','停留所','電話ボックス']},
  {id:'camp',label:'キャンプ・野外',axis:'setting',request:['キャンプ','野営','アウトドア','焚き火','野外'],model:['キャンプ','野営','テント','焚き火','アウトドア','ランタン','チェア']},
  {id:'shrine',label:'神社・寺',axis:'setting',request:['神社','寺','境内','参拝','お寺','参道','鳥居'],model:['神社','寺','境内','参道','鳥居','狛犬','賽銭','拝殿','本殿','灯籠','提灯']},
  {id:'festival',label:'祭り',axis:'setting',request:['祭り','お祭り','縁日','盆踊り','夏祭り','新年','お正月','花火'],model:['祭り','縁日','提灯','屋台','櫓','太鼓','神輿','盆踊り','門松','風鈴','ガチャ']},
  {id:'forest',label:'森・自然',axis:'setting',request:['森','自然','林','ナチュラル','緑豊か','木立','山あい'],model:['森','自然','木立','山','林','ブナ','杉','松','苔','シダ','キノコ']},
  {id:'garden',label:'庭・庭園',axis:'setting',request:['庭','庭園','ガーデン','花壇','ガーデニング'],model:['庭','庭園','花壇','植栽','盆栽','石灯籠','庭木','ヒヤシンス','バラ','アジサイ','ハーブ','小径','庭石','池','竹垣','四つ目垣','松']},
  {id:'lighting',label:'照明',axis:'kind',request:['照明','明かり','灯り','ライト','ランプ','ランタン','光源','街灯','灯火'],model:['照明','灯','ランタン','ランプ','提灯','行灯','燭台','シャンデリア','街灯','ライト','ガス灯','角灯']},
  {id:'seat',label:'座る・休む',axis:'kind',request:['座る','休憩','腰掛け','座れる','くつろ','ひと休み'],model:['ベンチ','椅子','ソファ','縁台','スツール','座','休憩','チェア','シート']},
  {id:'tools',label:'工具・道具',axis:'kind',request:['工具','道具','DIY','工作','ツール'],model:['工具','旋盤','ボール盤','溶接','万力','金床','ハンマー','工作','工具箱','犂']},
  {id:'autumn',label:'秋',axis:'setting',request:['秋','紅葉','秋らしい','実りの秋','収穫祭'],model:['秋','紅葉','黄葉','イチョウ','柿','かぼちゃ','ススキ','稲','収穫','枯れ','栗']},
  {id:'spring',label:'春',axis:'setting',request:['春','桜','花見','春らしい'],model:['春','桜','花','チューリップ','ハナミズキ','菜の花','ヒヤシンス','タンポポ']},
  {id:'winter',label:'冬・雪',axis:'setting',request:['冬','雪','氷','凍','雪景色','寒い'],model:['冬','雪','氷','凍','針葉樹','メタセコイア','かまくら']},
  // ---- everyday wording added after a third probe set showed the gaps
  {id:'steampunk',label:'スチームパンク',axis:'style',request:['スチームパンク','機械仕掛け','歯車','蒸気','ボイラー','蒸気機関','機械じかけ'],model:['蒸気','歯車','配管','パイプ','機関車','ボイラー','活版','旋盤','ミシン','真鍮','煙突','ガス灯','蒸留','鋳鉄']},
  {id:'luxury',label:'豪華・上品',axis:'style',request:['豪華','華やか','ゴージャス','高級感','豪勢','絢爛','優雅','エレガント','上品','気品','華麗'],model:['シャンデリア','百貨店','噴水','真鍮','金','オルガン','像','公会堂','ステージ','石造り','大理石','凱旋','洋館','ヨーロッパ','ガラス張り']},
  {id:'natural_home',label:'ナチュラル・北欧',axis:'style',request:['ナチュラル','北欧','ミニマル','シンプル','カントリー','ログハウス','やさしい雰囲気','やわらかい雰囲気','手作り'],model:['木製','木の','木天板','観葉','植物','ハーブ','ソファ','ランプ','ログハウス','家庭菜園','住宅','ベッド','テーブル']},
  {id:'weapons',label:'武器・防具',axis:'kind',request:['武器','防具','武具','甲冑','鎧','剣','槍','盾','武装','兵器'],model:['剣','甲冑','騎士','盾','槍','砲','戦車','鎧','砲台','対戦車','杖','櫓']},
  {id:'appliance',label:'家電・機器',axis:'kind',request:['家電','電化製品','電気製品','家電製品','電気機器','機器'],model:['appliance','冷蔵','洗濯','コンロ','電子','テレビ','ロボット','充電','炊飯','家事','電気','エアコン','掃除機','家電','サーバー','装置']},
  {id:'furniture',label:'家具・インテリア',axis:'kind',request:['家具','インテリア','調度','内装'],model:['furniture','seat','table','storage','bed','机','椅子','棚','ソファ','ベッド','テーブル','ベンチ','食器棚','本棚','デスク']},
  {id:'signage',label:'看板・標識',axis:'kind',request:['看板','標識','案内板','サイン','掲示','のぼり','ポスター'],model:['sign','看板','標識','案内','のぼり','掲示','信号','横断幕','ポスト','バス停','縦看板']},
  {id:'stationery',label:'書斎・文房具',axis:'kind',request:['書斎','文房具','文具','書き物','筆記','雑貨','書棚','読書'],model:['書籍','本棚','文具','万年筆','地球儀','インク','ノート','デスク','机','ランプ','ブックエンド','標本','=本','=ペン','=ノート']},
  {id:'decor',label:'飾り・装飾',axis:'kind',request:['装飾','飾り','オブジェ','飾る','インテリア小物','小物','雑貨'],model:['像','彫刻','花桶','盆栽','風鈴','提灯','門松','飾り','装飾','オブジェ','燭台','シャンデリア','石像']},
  {id:'living',label:'生活感・暮らし',axis:'setting',request:['生活感','暮らし','家庭的','住まい','日常','生活の跡','人が住んで'],model:['住宅','家','台所','室内','民家','食器','家具','洗い物','家庭','暮らし','洗濯','冷蔵','カフェ','ベッド']},
  {id:'plaza',label:'広場',axis:'setting',request:['広場','開放感','広々','ひろびろ','見晴らし','オープンスペース'],model:['広場','噴水','時計塔','石畳','像','東屋','ベンチ','街灯','公会堂','花壇']},
  {id:'night',label:'夜・灯り',axis:'setting',request:['夜','夜景','ナイト','夜の','夕暮れ','夜道','ネオン'],model:['夜','照明','街灯','提灯','ランタン','ネオン','行灯','ガス灯','燭台','灯']},
  {id:'water',label:'水辺',axis:'setting',request:['水辺','池','湖','川','せせらぎ','涼しげ','涼しい','夏の水','水際','湖畔'],model:['水','睡蓮','花菖蒲','池','湖畔','桟橋','潮','噴水','水飲み','水車','ヨット','ビーチ','風鈴','岸','川','潮だまり']},
  {id:'ruins_site',label:'遺跡・洞窟',axis:'setting',request:['遺跡','洞窟','地下','古代','石室','神殿','ダンジョン','ひんやり'],model:['遺跡','洞窟','古代','晶洞','ペトログリフ','立石','石像','祭壇','苔','石','岩']},
  {id:'mysterious',label:'神秘・幻想',axis:'style',request:['神秘的','幻想的','神秘','幻想','ミステリアス','不思議'],model:['キノコ','妖精','水晶','苔','魔法','竜','立石','ペトログリフ','晶洞','光る','ホログラム','錬金','魔女']},
  {id:'romantic',label:'ロマンチック・花',axis:'style',request:['ロマンチック','ロマンティック','ロマン','花のある','花いっぱい','花に囲まれ','可憐'],model:['バラ','花','アジサイ','ヒヤシンス','花壇','ハーブ','ハナミズキ','タンポポ','ポピー','東屋','噴水','桜','庭園']},
  {id:'adventure',label:'冒険・探検',axis:'setting',request:['冒険','探検','宝探し','トレジャー','秘境'],model:['宝箱','洞窟','遺跡','古代','探検','冒険','石像','祭壇','ペトログリフ','立石','松明','たいまつ'],implies:{ruins_site:1}},
  {id:'pirate',label:'海賊',axis:'style',request:['海賊','航海','船乗り'],model:['帆船','宝箱','樽','桟橋','ヨット','船','灯台','洞窟','潮','海蝕','潜水','探検','冒険']},
  {id:'snow_country',label:'雪国',axis:'setting',request:['雪国','雪景色','銀世界','豪雪','冬景色'],model:['雪','氷','針葉樹','メタセコイア','かまくら','茅葺','杉','凍']},
  {id:'downtown',label:'下町・路地',axis:'setting',request:['下町','路地','路地裏','裏通り','横丁','商店街','昭和の街'],model:['商店','屋台','看板','提灯','銭湯','ガス灯','自動販売機','ポスト','自転車','電話ボックス','のぼり','赤提灯','ガチャ','商店街','下町']},
  {id:'flower',label:'花',axis:'kind',request:['花を','花は','花が','花も','花の','花々','お花','花畑','花束','フラワー','花なし','花抜き'],model:['花','フラワー','バラ','チューリップ','ヒマワリ','コスモス','アジサイ','ヒヤシンス','菜の花','彼岸花']},
  {id:'cluttered',label:'ごちゃごちゃ・作業場',axis:'setting',soft:true,request:['ごちゃごちゃ','ごちゃっと','ごたごた','雑多','散らかった','乱雑','物があふれ'],model:['木箱','ドラム缶','コンテナ','樽','パレット','積み上げ','山積み','荷']},
  // ---- widened after the first unseen set (喫茶店, 秘密基地, 遊園地, 武家屋敷, バー)
  {id:'cafe',label:'喫茶店・カフェ',axis:'setting',request:['喫茶','喫茶店','カフェ','コーヒー','珈琲','ティールーム','ほっこり'],model:['カフェ','喫茶','コーヒー','カウンター','ランプ','テーブル','椅子','食器','ソファ','ガス灯','シャンデリア']},
  {id:'hideout',label:'秘密基地・隠れ家',axis:'setting',request:['秘密基地','隠れ家','アジト','こっそり','基地ごっこ'],model:['倉庫','木箱','ドラム缶','コンテナ','トタン','バリケード','テント','工具','旋盤','洞窟','野営','ゲル']},
  {id:'amusement',label:'遊園地・遊び',axis:'setting',request:['遊園地','テーマパーク','アトラクション','サーカス','ファミリー','家族連れ','わくわく'],model:['遊具','ブランコ','シーソー','滑り台','汽車','木馬','ガチャ','屋台','観覧','回転','跳び箱','キノコの家','櫓']},
  {id:'bar',label:'バー・酒場',axis:'setting',request:['バー','酒場','居酒屋','ラウンジ','パブ','お酒','大人の','渋い'],model:['カウンター','ランプ','オルガン','ガス灯','木製','燭台','シャンデリア','樽','ステンレス','煉瓦','角灯','酒','ワイン','赤提灯']},
  // ---- mood: no model words of their own; each implies concepts that give that mood
  {id:'calm',label:'静か・落ち着き',axis:'mood',request:['静か','落ち着','穏やか','ゆったり','癒し','癒や','しっとり','安らぎ','静寂','しんと'],implies:{garden:1,wafu:1,forest:1,rustic:1,wood:1}},
  {id:'lively',label:'にぎやか',axis:'mood',request:['にぎやか','賑やか','活気','陽気','ぎやか','にぎわ','賑わ'],implies:{festival:1,shop:1,park:1}},
  {id:'clean',label:'清潔・明るい',axis:'mood',request:['清潔','清潔感','清らか','明るい','ピカピカ','白い','新しい','真新しい','やさしい'],implies:{medical:1,modern:1,glass:1,lab:1}},
  {id:'warm',label:'温かい',axis:'mood',request:['温かい','暖かい','あたたかい','ぽかぽか','ほっこり'],implies:{wood:1,glow:1,rustic:1}},
];

const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase();
const termOf = term => normalize(term);
const BY_ID = new Map(CONCEPTS.map(concept => [concept.id, concept]));
export const conceptById = id => BY_ID.get(id);

// A word of the request that is negated in its own clause ("SF設備は不要", "和風は避けたい", "ごちゃごちゃは嫌") does not invoke its concept; it excludes it.
// People refuse in many ways, not only with ない: 嫌, やめて, 苦手, 困る, 禁止, NG, ではなく ("放置された感じではなく") count too.
const NEGATION = /^.{0,10}?(?:は|も|を|が)?(?:不要|いらない|要らない|いらず|なし|無し|使わない|使わず|使用しない|避け|置かない|置かず|入れない|なくて|ない|無い|お断り|(?<!機)嫌|イヤだ|イヤです|やめて|やめた|止めて|苦手|困る|禁止|NG|勘弁|ではなく|じゃなく)/;
// "ホラーには寄せすぎない", "あまり派手にしない", "和風は控えめ": a limit on the degree, not a ban. The word is neither asked for nor refused,
// so it neither invokes its concept nor excludes the models that have it.
const LIMITED = /^.{0,10}?(?:(?:すぎ|過ぎ)(?:ない|ず)|あまり|それほど|ほどほど|控えめ)/;
// The words up to the end of this noun's own clause. A 、 ends it once the noun has met its predicate ("和風にしたい、洋風は嫌":
// the 嫌 belongs to 洋風), but not inside a list ("木、岩は置かない").
const INTENT = /(?:たい|にして|にする|ほしい|欲しい|がいい|でいい|ください|お願い|置く|入れる|使う|作る)/;
function windowOf(after) {
  let end = 0;
  for (const part of after.split(/(?<=[、,，])/)) { end += part.length; if (INTENT.test(part)) break; }
  return after.slice(0, end);
}
// For the model selection's own word matching: is what follows a word only a limit on its degree (寄せすぎない)?
export const isDegreeLimited = after => LIMITED.test(windowOf(after));
function statusOf(text, terms) {
  let positive = false, negated = false;
  for (const clause of normalize(text).split(/[。！？!?;\n]/)) for (const raw of terms) {
    const term = termOf(raw);
    if (!term) continue;
    for (let at = clause.indexOf(term); at >= 0; at = clause.indexOf(term, at + term.length)) {
      const after = windowOf(clause.slice(at + term.length));
      if (LIMITED.test(after)) continue;
      // "ない" inside a longer word (つないで, 少ない) is not a ban: only a predicate that starts right after the noun phrase counts
      if (NEGATION.test(after) && !/^[あ-んー]{0,3}(?:ない|無い)[ぁ-んァ-ヶ一-龠]/.test(after)) negated = true;
      else positive = true;
    }
  }
  return {positive, negated};
}

// Concepts a text invokes. `weight` is 1 for the request itself; a mood invokes the concepts it implies at half strength.
export function conceptsInText(text) {
  const invoked = new Map(), excluded = new Set();
  if (typeof text !== 'string' || !text.trim()) return {invoked, excluded};
  for (const concept of CONCEPTS) {
    const state = statusOf(text, concept.request);
    if (state.negated && !state.positive) { excluded.add(concept.id); continue; }
    if (!state.positive) continue;
    invoked.set(concept.id, Math.max(invoked.get(concept.id) || 0, 1));
    for (const [implied, weight] of Object.entries(concept.implies || {})) invoked.set(implied, Math.max(invoked.get(implied) || 0, weight * 0.5));
  }
  for (const id of excluded) invoked.delete(id);
  return {invoked, excluded};
}

// How strongly a model has a concept, 0-3, from its own text. Tags and the name count double: they are what its maker chose to say;
// the description and family/category add the rest. Cached per model record.
const cache = new WeakMap();
export function conceptStrengths(info) {
  if (!info || typeof info !== 'object') return new Map();
  if (cache.has(info)) return cache.get(info);
  const names = [info.label, ...(Array.isArray(info.aliases) ? info.aliases : [])].map(normalize), exactNames = new Set(names), named = names.join(' ');
  const tagged = (Array.isArray(info.tags) ? info.tags : []).map(normalize).join(' ');
  const rest = [info.description, info.family, info.category].map(normalize).join(' ');
  const strengths = new Map();
  for (const concept of CONCEPTS) {
    if (!concept.model) continue;
    let sum = 0;
    for (const raw of concept.model) {
      if (typeof raw === 'string' && raw.startsWith('=')) { if (exactNames.has(termOf(raw.slice(1)))) sum += 2; continue; }
      const term = termOf(raw);
      if (named.includes(term)) sum += 2;
      if (tagged.includes(term)) sum += 2;
      if (rest.includes(term)) sum += 1;
    }
    // one description word is a weak sign (1); a tag or the name is a clear one; several together are strong (3)
    const grade = sum >= 5 ? 3 : sum >= 3 ? 2 : sum >= 1 ? 1 : 0;
    if (grade) strengths.set(concept.id, grade);
  }
  cache.set(info, strengths);
  return strengths;
}
