// Example sentences under the generator's input (DioramaPanel.jsx), shown while the input is empty: the chosen
// mode's own four, or the first of each mode when no mode is chosen. Each was built without the AI (the local
// reading) in its mode and became the type and world it names with every check passing (tests/dioramaExamples.test.mjs).
export const DIORAMA_EXAMPLES = {
  fps: [
    '峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ',
    '港町の夜、倉庫街のコンテナの間を回り込んで撃ち合う',
    '密林の遺跡を流れる川を挟んで、橋と浅瀬で撃ち合う',
    '宝の部屋を守る側と奪う側に分かれて戦う遺跡のマップ',
  ],
  free: [
    '空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街',
    '広い草原の丘を、風車と花畑を眺めながらゆっくり歩く',
    'まず港町を歩いて、次に森の遺跡へ、最後は丘の上のお城',
    '生け垣の迷路の庭で、かくれんぼができる洋館',
  ],
  athletic: [
    '空に浮かぶ巨大おもちゃ工場のアスレチック。歯車とバネと時計塔',
    '幽霊屋敷の部屋を、家具を足場にして渡っていく',
    '氷の床を滑りながら進む、雪山のコース',
    '迫ってくる溶岩から逃げながら、火山を登るコース',
  ],
};

export const examplesFor = mode => DIORAMA_EXAMPLES[mode] || Object.values(DIORAMA_EXAMPLES).map(list => list[0]);
