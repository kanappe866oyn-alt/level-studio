// (2026-12-09, docs chapter 69) Places that go up and down, read from one sentence: a tower one climbs inside to its
// roof, a basement (B1 / B2) under a building, a cave whose mouth opens on the ground outside and whose passages go
// down, an underground passage (地下道), a path along a cliff top, a valley's floor and its top.
// The words (and the AI's `vertical` field: names only) say WHAT; the code says where (floors.js, spineLayout.js,
// plans/indoorGraph.js, plans/cave.js, plans/freeTowns.js). No coordinate is read from the words or the AI.
// A sentence with none of these words reads nothing here, and the stage is the same as before.

export const VERTICAL_KINDS = {
  basement: { name: '地下（地下1階）' },
  basement2: { name: '地下2階まで' },
  tower: { name: '塔の中を上る' },
  roof: { name: '屋上へ出られる' },
  cave: { name: '洞窟（入口と中の通り道）' },
  tunnel: { name: '地下道・トンネル' },
  cliff_path: { name: '崖の上の道' },
  valley: { name: '谷の下と上' },
};
export const VERTICAL_IDS = Object.keys(VERTICAL_KINDS);

// the words. 「地下施設」「地下牢」 are a kind of building or room (chapter 61/62), not a floor under one
const WORDS = {
  basement2: /地下\s*[2２二]\s*階|地下\s*[2２二]\s*層|B\s*2|地下深く/i,
  basement: /地下室|地下\s*[1１一]\s*階|地下の(部屋|階|倉庫|書庫|蔵)|の地下(?!道|通路|牢)|地下(へ|に)(降|下|お|も)|地下(が|も)ある|地下のある|地下つき|地下付き|地下まで|地下倉庫|ワイン蔵|地下蔵|B\s*1/i,
  tower: /(?<!時計|五重|鉄)塔の(中|なか|内部|内側)|(?<!時計|五重|鉄)塔(を|に)(上|登|のぼ)|(?<!時計|五重|鉄)塔の(てっぺん|屋上)|(?<!時計|五重|鉄)塔の上(まで|へ|に|から)|タワーの(中|なか)/,
  roof: /屋上/,
  cave: /洞窟|洞穴|鍾乳洞|洞くつ|ほら穴|岩屋/,
  tunnel: /地下道|地下通路|地下の通路|トンネル(?!滑り)/,
  cliff_path: /崖の上の(道|小道|通り)|崖(沿い|ぞい)の(道|小道)|崖っぷち|崖の(道|小道)|断崖の(道|小道)/,
  valley: /谷(の)?(下|底)と(崖の)?上|谷底から(崖の)?上|谷の上と下|谷を(降|下|お)りて(上|登|のぼ)/,
};

export function readVerticalWords(text = '') {
  const t = String(text || '');
  const out = new Set(VERTICAL_IDS.filter(id => WORDS[id].test(t)));
  if (out.has('basement2')) out.add('basement');
  // 「ガラスのトンネル」 is a course's glass tube (chapter 41), not a passage under ground
  if (out.has('tunnel') && /ガラスのトンネル|光のトンネル|花のトンネル|桜のトンネル|木のトンネル|緑のトンネル/.test(t)) out.delete('tunnel');
  return VERTICAL_IDS.filter(id => out.has(id));
}

export const VERTICAL_SCHEMA = { type: 'array', items: { type: 'string', enum: VERTICAL_IDS } };
export function verticalPrompt() {
  return 'vertical: 依頼が上下に広がる場所を言っているときだけ、次から選ぶ（なければ空配列）: '
    + VERTICAL_IDS.map(id => `${id}=${VERTICAL_KINDS[id].name}`).join(' / ')
    + '。「地下がある」「塔を上る」「洞窟の奥へ」「崖の上の道」などの言葉から選ぶ。何階か・どこに置くか、座標や高さは書かない（置き場所と高さはプログラムが決める）。';
}
export function readVertical(raw) {
  return Array.isArray(raw) ? [...new Set(raw.filter(id => VERTICAL_KINDS[id]))] : [];
}

// the kinds a request asks for: the plain words and the AI's field (names only)
export function verticalAsked(request = {}) {
  const out = new Set(readVerticalWords(request.text));
  for (const id of request.blueprint?.vertical || []) {
    if (!VERTICAL_KINDS[id]) continue;
    // A generic ascent is not a tower, and a tower is not an unasked roof.
    if (id === 'tower' && !out.has('tower')) continue;
    if (id === 'roof' && !out.has('roof')) continue;
    out.add(id);
  }
  if (out.has('basement2')) out.add('basement');
  return VERTICAL_IDS.filter(id => out.has(id));
}
export const basementOf = kinds => (kinds.includes('basement2') ? 2 : kinds.includes('basement') ? 1 : 0);

// the free mode's type for these places: a cave or a passage under ground (plans/cave.js), the inside of a tower (the
// house walk with the tower's rooms, mansion), a cliff path or a valley's two levels (the valley village). A building
// asked for in the same sentence (「学校の地下室」) keeps its own type: its basement is a floor under it.
export function verticalView(text = '', mode = 'free', layout = null) {
  if (mode !== 'free') return layout;
  const k = readVerticalWords(text);
  if (!k.length) return layout;
  const inBuilding = ['mansion', 'manor', 'campus', 'town'].includes(layout);
  if ((k.includes('cave') || k.includes('tunnel')) && !inBuilding) return 'cave';
  if (k.includes('tower') && layout !== 'campus') return 'mansion';
  if ((k.includes('cliff_path') || k.includes('valley')) && !inBuilding) return 'valley';
  return layout;
}
