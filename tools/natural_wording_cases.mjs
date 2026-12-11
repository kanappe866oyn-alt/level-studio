// Check requests written the way people talk, made by ChatGPT (NOT real user data). They are used to see how the existing offline
// readers route natural wording: the feeling table, the model-candidate selection, the literal-condition reader and the spatial reader.
// `set` keeps the honesty about tuning: 1-16 were read first and drive the fixes, 17-24 were held out; once a fix was made after
// looking at a held-out result, that result is no longer an untuned one (see `adjusted`, filled in by hand in the record).
// `axes` and `want` are the author's reading of the request, written BEFORE the offline readers were run on it:
//   axes  — what the request is about: look (見た目) density (密度) difficulty (難易度) tempo (テンポ) purpose (目的) negation (否定) priority (優先順位)
//           feature (遊びの機能) dimension (寸法)
//   want  — observable expectations the harness can check without any AI request:
//     concepts   — feeling ids that should be read as wanted
//     notConcepts— feeling ids that must NOT be read as wanted (misreads)
//     excluded   — feeling ids that should be read as banned
//     fit        — a pattern on model labels: some selected model should match (min of them)
//     avoid      — a pattern on model labels: no selected model should match
//     requirements — literal conditions the offline reader should extract: [kind, role, value]
//     noRequirement — [kind, role] that must not be extracted (a negation turned into a hard rule)
//     unsupported — play features the app cannot do: the request must be recorded as unsupported, not laid out as if it worked
//     conflict   — the numbers cannot all hold together: it must be reported, never silently shrunk or dropped
//   revised — an expectation corrected AFTER the offline readers had been run on the request (it was wrong or too strict); the original is kept in the text.
export const CASES = [
  { n: 1, set: 'improve', request: '路地がごちゃっと入り組んでて、生活感がある下町にして。歩くところまで物で埋めないでね。',
    axes: ['look', 'density', 'negation'],
    want: { concepts: ['downtown', 'living'], fit: { pattern: /町家|看板|自転車|洗濯|植木|提灯|木箱|ベンチ|樽|屋台|生活|瓶|ポスト/, min: 3 }, noRequirement: [['count', 'prop']] } },
  { n: 2, set: 'improve', request: '市場の店と荷物をカツカツに詰めて、にぎわってる感じがほしい。でも人がすれ違える道は残して。',
    axes: ['look', 'density', 'priority', 'negation'],
    want: { concepts: ['shop', 'lively'], fit: { pattern: /屋台|店|木箱|樽|籠|荷|露店|麻袋|テント|カゴ/, min: 4 }, noRequirement: [['width', 'path']] } },
  { n: 3, set: 'improve', request: '敵に見つかったらヤバそうな基地にして。隠れながら少しずつ奥へ進む感じ。',
    axes: ['look', 'difficulty', 'tempo', 'feature'],
    want: { fit: { pattern: /遮蔽|バリケード|コンテナ|土のう|壁|木箱|ドラム缶|カバー/, min: 3 }, unsupported: ['敵'] } },
  { n: 4, set: 'improve', request: '景色がヤバいくらいきれいな、水辺の休憩場所がほしい。怖い感じにはしないで。',
    axes: ['look', 'purpose', 'negation'],
    want: { concepts: ['water', 'seat'], notConcepts: ['ruins', 'military'], fit: { pattern: /ベンチ|東屋|桟橋|椅子|ボート|休憩|テーブル|木|池/, min: 3 }, avoid: { pattern: /廃|焼け焦げ|骸|墓|血|ドクロ|髑髏/ } } },
  { n: 5, set: 'improve', request: '最後にドカンと景色が開けるようにして。途中はちょっと窮屈でもいい。',
    axes: ['look', 'tempo', 'priority'],
    want: { avoid: { pattern: /爆|火薬|TNT|ダイナマイト|砲台/ } },
    revised: '初期の期待は concepts: plaza だったが、「景色が開ける」は終盤に視界が開ける空間の順序の依頼で、広場のモデルを呼ぶ種類ではない。辞書へ入れない（辞書へ何でも入れない）ので外した' },
  { n: 6, set: 'improve', request: '道中がダルくならないように、歩いていると次の見どころが見えてくる場所にして。',
    axes: ['tempo', 'purpose'],
    want: { fit: { pattern: /塔|灯台|鳥居|像|ランドマーク|タワー|櫓|記念碑|噴水/, min: 2 } } },
  { n: 7, set: 'improve', request: '二段ジャンプを使わせたい。届きそうで普通のジャンプでは届かない足場にして。高さはそっちで考えて。',
    axes: ['feature', 'difficulty', 'dimension'],
    want: { unsupported: ['二段ジャンプ', 'ジャンプ'] } },
  { n: 8, set: 'improve', request: '遠くに見える塔に行きたくなるようにして。最初から塔まで一直線に行ける感じにはしないで。',
    axes: ['purpose', 'negation', 'look'],
    want: { fit: { pattern: /塔|タワー|灯台|櫓/, min: 2 } } },
  { n: 9, set: 'improve', request: '隠れるか、一気に走り抜けるかを選べるようにして。どっちかだけが明らかに有利にはしたくない。',
    axes: ['feature', 'priority', 'difficulty'],
    want: { fit: { pattern: /遮蔽|バリケード|コンテナ|壁|木箱|茂み|低木/, min: 2 } },
    revised: '初期の期待は unsupported: 敵・発見 だったが、依頼文は隠れる相手を名指ししていない。名指しされていない敵を前提にはできないので外した（有利不利を測る前提が無い、という扱い）' },
  { n: 10, set: 'improve', request: '嵐の前の静けさみたいな港町にして。今は穏やかだけど、何か起こりそうな感じ。',
    axes: ['look', 'priority'],
    want: { concepts: ['harbor', 'calm'], fit: { pattern: /桟橋|漁船|灯台|ボラード|船|倉庫|貨物|樽|網/, min: 4 } } },
  { n: 11, set: 'improve', request: 'インディ・ジョーンズみたいな、古い遺跡を探検している感じがほしい。狭い通路を抜けたら大きな場所があるといい。',
    axes: ['look', 'tempo', 'dimension'],
    want: { concepts: ['ruins_site'], notConcepts: ['pirate'], avoid: { pattern: /海賊|帆船|船|潜水|灯台/ } },
    revised: '初期の avoid に「宝箱」を入れていたが、遺跡探検に宝箱は合うので外した（船・灯台・潜水艇は残した）' },
  { n: 12, set: 'improve', request: '放課後の学校みたいな、少し寂しいけど落ち着く場所にして。ホラーには寄せすぎないで。',
    axes: ['look', 'negation', 'priority'],
    want: { concepts: ['school', 'calm'], notConcepts: ['ruins'], fit: { pattern: /黒板|机|椅子|校舎|学校|下駄箱|ロッカー|時計/, min: 3 } } },
  { n: 13, set: 'improve', request: 'アクションが苦手な人でもギリギリクリアできるくらいにして。失敗しても長い距離をやり直すのは嫌だ。',
    axes: ['difficulty', 'feature', 'negation'],
    want: {},
    revised: '初期の期待は unsupported: ジャンプ・アクション だったが、「アクション」は機能名ではなく、ジャンプを求める文言でもない。機能の有無を断定できる語が無いので外した' },
  { n: 14, set: 'improve', request: 'ちょっと手応えのある中ボス戦の場所にして。狭さで無理やり難しくする感じにはしないで。',
    axes: ['difficulty', 'feature', 'negation'],
    want: { unsupported: ['中ボス'], noRequirement: [['count', 'wall']] } },
  { n: 15, set: 'improve', request: 'ただの四角い部屋にはしないで。どこに立っても全部見渡せる感じも避けたい。',
    axes: ['negation', 'look'],
    want: { noRequirement: [['count', 'room'], ['count', 'wall']] } },
  { n: 16, set: 'improve', request: '単調な一本道は嫌だけど、どっちへ行けばいいか分からなくなるほど広くはしないで。',
    axes: ['negation', 'priority', 'dimension'],
    want: { noRequirement: [['count', 'path']] } },
  { n: 17, set: 'heldout', request: 'サクッと駆け抜けられる、勢いのある場所にして。途中で何度も立ち止まらされるのは嫌だ。',
    axes: ['tempo', 'negation'],
    want: {} },
  { n: 18, set: 'heldout', request: 'じっくり腰を据えて謎解きできる部屋がほしい。仕掛けを調べている間は落ち着いていられる感じ。',
    axes: ['tempo', 'feature', 'purpose'],
    want: { concepts: ['calm'], unsupported: ['謎解き'] } },
  { n: 19, set: 'heldout', request: '迷路みたいに入り組んでるけど、迷ってイライラはしたくない。周りを見れば進む方向に気づけるといい。',
    axes: ['density', 'difficulty', 'priority'],
    want: { fit: { pattern: /看板|標識|案内|塔|灯|旗|目印|像/, min: 2 } } },
  { n: 20, set: 'heldout', request: 'スリル満点で落ちそうに見えるけど、初心者でも安心して進めるようにして。',
    axes: ['look', 'difficulty', 'priority'],
    want: { noRequirement: [['count', 'pit'], ['count', 'hazard']] } },
  { n: 21, set: 'heldout', request: 'スカスカにはしたくないけど、ごちゃごちゃして見づらいのも嫌。作業している感じの工房がほしい。',
    axes: ['density', 'negation', 'look'],
    want: { concepts: ['workshop'], notConcepts: ['cluttered'], fit: { pattern: /作業台|旋盤|工具|万力|金床|ボール盤|木箱|道具|炉/, min: 4 } } },
  { n: 22, set: 'heldout', request: '秘密基地っぽくして。でもSF機械や軍隊っぽい物は使わず、子どもがこっそり作った感じがいい。',
    axes: ['look', 'negation'],
    want: { concepts: ['hideout'], excluded: ['future', 'military'], avoid: { pattern: /ホログラム|ロボット|戦車|土のう|鉄条網|SF|砲台/ } } },
  { n: 23, set: 'heldout', request: '床は8m四方。その中に幅6mの建物を2棟、横に並べて、間には幅2mの道も入れて。建物は縮めないで。',
    axes: ['dimension', 'negation'],
    want: { requirements: [['groundWidth', 'ground', 8], ['groundDepth', 'ground', 8], ['count', 'building', 2], ['width', 'path', 2]], conflict: '6×2+2=14m > 8m' } },
  { n: 24, set: 'heldout', request: '花はなしで、草木がわさっとしている庭にして。放置された感じではなく、手入れされている感じがいい。',
    axes: ['look', 'density', 'negation'],
    want: { concepts: ['garden'], notConcepts: ['romantic', 'ruins'], avoid: { pattern: /花|フラワー|バラ|チューリップ|ヒマワリ|コスモス/ }, fit: { pattern: /草|木|低木|シダ|生垣|植|葉|ハーブ/, min: 4 } } },
];
