// Review of the disagreements between the request check (tools/diorama_fidelity_eval.mjs) and the people's breadth
// judgments, made by reading each one. key = '<local|ai>:<request id>:<quote>' as the eval prints it.
//   class: extraction   取り出しの漏れ (the request said it, no requirement was taken, or the wrong kind was taken)
//          judge        判定の誤り (taken, but judged wrongly: a wrong tag / value from the AI, or the code cannot see it)
//          human-lenient 人の判定が甘かった (the check is right: it was not kept, the person let it pass)
//          human-strict  人の判定が厳しかった (the check is right: it was kept, the person marked it ignored)
//          out-of-scope  要求の対象外 (a mode word: judged by the mode mark, not here)
//          match        照合のずれ (the eval's text matching paired two different things; neither side is wrong)
// Reviewed on 2026-11-14 against output/fidelity-2026-11-14/eval-reuse (AI readings of the first prompt with the
// requirements field, judged with the final code). The local reading's 81 "not extracted" rows are extraction by
// design (it reads only numbers and size words) and are not listed.
const R = (cls, note) => ({ class: cls, note });

export const FIDELITY_REVIEW = {
  'ai:f01:要塞': R('judge', '世界観そのものが「雪原の要塞」。AI が城の札を similar にした（札の名前を「城・要塞」に直した）'),
  'ai:f01:山（山岳の地形）': R('extraction', '「雪山」を雪（mood）だけにして、山の地形を取らなかった'),
  'ai:f03:夜の学校': R('match', '要求は「夜」で反映。人の「学校の見た目」と文字で組になっただけ'),
  'ai:f03:教室': R('human-lenient', '教室はなく、事務室・会議室などの小部屋で代用。人は部屋があることで通した'),
  'ai:f06:広大': R('extraction', '場所の言葉と一緒の大きさの指定を取らなかった（指示文に足した。未確認）'),
  'ai:f06:車で走り回る': R('extraction', '遊び方として取らなかった（取れていれば「確かめられない」）'),
  'ai:f07:ビルの屋上': R('judge', '屋上は1棟分あるが、ビルからビルへ屋上を伝う形ではない'),
  'ai:f07:近未来の都会': R('extraction', '一覧にない世界を取らなかった（指示文で取らせないと書いていた。直した。未確認）'),
  'ai:f08:スナイパーが活躍できる': R('judge', '狙撃台がある狙撃の谷。AI が similar にした'),
  'ai:f09:ピラミッド': R('extraction', 'ピラミッドはあるが「中」を取らなかった（指示文に足した。未確認）'),
  'ai:f11:幽霊屋敷': R('judge', 'AI が「家・建物」を same にした。屋敷らしさはない'),
  'ai:p01:川': R('human-lenient', '川ではなく運河。人は川沿いとして通した'),
  'ai:p02:雪の白さ': R('judge', '雪の世界観なので反映と判定したが、夕暮れで雪が茶色に見える。色はコードで見ていない'),
  'ai:p08:学校': R('extraction', '一覧にない世界を取らなかった（直した。未確認）'),
  'ai:p14:町': R('judge', '和風の家に「家・建物」の札がなかった（直した）。そもそも「町」を物として取るのは不要'),
  'local:a01:短いアスレチック': R('judge', '分かれ道の型は主経路を近い方の道だけで数えるので短く出る。人は全体の長さを見てふつうとした'),
  'ai:a04:お菓子の家': R('human-lenient', 'お菓子の家はなく、お菓子色の塔。人は通した'),
  'ai:a10:跳んで渡る': R('judge', 'AI が「跳んで渡る」を escape（迫るマグマ）にした'),
  'ai:a12:時計塔': R('extraction', '時計塔はあるが「中」を取らなかった（指示文に足した。未確認）'),
  'ai:a12:歯車とベルトコンベアの時計塔の中を登っていく': R('match', '要求は歯車の区間で反映。人の「時計塔の中」と文字で組になっただけ'),
};
