// (2026-12-07, docs chapter 62) A whole town or island from one sentence: the order form's `town` field.
// The AI (or the local reading below) writes only the list of areas (駅前の商店街・住宅地・学校・港・裏山・城下町…), what
// joins them, how big and how high each is, and the size of the whole place (村／町／大きな町). Never coordinates:
// plans/town.js lays the areas out on the ground, joins them with roads, bridges, slopes and stairs, and fills each area
// with its own buildings (the ones one walks into from buildingRules.js) and things.

// the kinds of area a town is made of (each one's filler is in plans/townAreas.js)
export const AREA_KINDS = {
  station: { name: '駅前', words: /駅前|駅のまわり|駅周辺|(?<!宇宙)駅(?!前広場)/ },
  shops: { name: '商店街', words: /商店街|商店|お店|店が並|パン屋|カフェ|喫茶|食堂|レストラン|八百屋|本屋|雑貨屋|ショッピング/ },
  market: { name: '市場', words: /市場|朝市|マーケット|バザール|屋台|露店/ },
  homes: { name: '住宅地', words: /住宅地|住宅街|住宅|家並み|民家|家々|町家|団地|家が並|家の並ぶ|古い家/ },
  school: { name: '学校', words: /学校|校舎|校庭|小学校|中学校|高校/ },
  harbor: { name: '港', words: /港|漁港|波止場|桟橋|埠頭|船着き場/ },
  hill: { name: '裏山', words: /裏山|山の上|丘の上|高台|丘|山道|見晴らし/ },
  castle: { name: '城', words: /城下町|お城|城跡|天守|(?<!宇宙)城/ },
  shrine: { name: '神社', words: /神社|鳥居|お宮|稲荷/ },
  temple: { name: 'お寺', words: /お寺|寺院|五重塔|山寺|(?<![a-z])寺(?!子)/ },
  church: { name: '教会', words: /教会|聖堂|チャペル/ },
  park: { name: '公園', words: /公園|遊具|噴水広場/ },
  plaza: { name: '広場', words: /広場|噴水|時計塔/ },
  fields: { name: '田畑', words: /田んぼ|畑|田畑|棚田|牧場|農場|果樹園/ },
  factory: { name: '工場', words: /工場|倉庫街|工業/ },
  beach: { name: '砂浜', words: /砂浜|浜辺|ビーチ|海水浴/ },
  forest: { name: '森', words: /森|林|竹林|雑木林/ },
  onsen: { name: '温泉街', words: /温泉|湯けむり|旅館|宿屋|宿場/ },
  hospital: { name: '病院', words: /病院|診療所|医院/ },
  offices: { name: 'オフィス街', words: /オフィス街|オフィス|ビル街|会社/ },
  cape: { name: '岬', words: /灯台|岬/ },
  base: { name: '施設', words: /宇宙ステーション|研究所|基地|発電所|施設/ },
};
export const AREA_IDS = Object.keys(AREA_KINDS);
export const SCALES = ['village', 'town', 'city'];
export const SCALE_NAMES = { village: '村', town: '町', city: '大きな町' };
// how many areas each size of place has at most, and how far across it may reach (metres)
export const SCALE_LIMITS = { village: { areas: 5, span: 220 }, town: { areas: 8, span: 360 }, city: { areas: 12, span: 500 } };
export const MAX_AREAS = 12;
const SIZES = ['small', 'medium', 'large'], HEIGHTS = ['low', 'level', 'high'], WAYS = ['road', 'bridge', 'slope', 'stairs', 'auto'];

export const TOWN_SCHEMA = {
  type: 'object',
  properties: {
    whole: { type: 'boolean' },
    scale: { type: 'string', enum: SCALES },
    island: { type: 'boolean' },
    areas: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string' }, size: { type: 'string', enum: SIZES }, height: { type: 'string', enum: HEIGHTS } }, required: ['name', 'kind', 'size', 'height'] } },
    links: { type: 'array', items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, by: { type: 'string', enum: WAYS } }, required: ['from', 'to', 'by'] } },
  },
  required: ['whole', 'scale', 'island', 'areas', 'links'],
};

export function townPrompt() {
  return 'town: 依頼が「町全体」「島全体」「村じゅう」「大きな町」のように、いくつものエリアがある町・村・島をまるごと歩いて回る依頼のときだけ whole を true にする（1つの建物・1つの通り・1つの広場の依頼、撃ち合いの対戦マップ、アスレチックのコースだけの依頼は false）。'
    + 'scale は村=village／町=town／大きな町・都市=city（「小さな島」「小さな町」は village、「大きな島」は city）。island は海に浮かぶ島なら true。'
    + 'areas は町を作るエリアを依頼に出てくる順に最大12（name は「駅前の商店街」「港」「裏山」などの短い日本語、kind は ' + AREA_IDS.map(id => `${id}=${AREA_KINDS[id].name}`).join(' / ') + '、size は small/medium/large、height は low（海辺・谷）/level/high（丘・山の上）。依頼にないエリアを2〜3足して町らしくしてよい）。'
    + 'links は {from, to, by}（エリアの name どうし）。つながり方 by は road=道・bridge=橋・slope=坂・stairs=石段や階段・auto=決めない。座標・距離・向きの数字は書かない（並べ方はプログラムが決める）。whole が false なら areas と links は空配列。';
}

const cleanName = v => (typeof v === 'string' ? v.trim().replace(/[^\p{L}\p{N}ー・]/gu, '').slice(0, 12) : '');
export function readTown(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = { whole: raw.whole === true, scale: SCALES.includes(raw.scale) ? raw.scale : 'town', island: raw.island === true, areas: [], links: [] };
  for (const a of Array.isArray(raw.areas) ? raw.areas : []) {
    if (!a || !AREA_KINDS[a.kind]) continue;
    let name = cleanName(a.name) || AREA_KINDS[a.kind].name;
    if (out.areas.some(x => x.name === name)) name = `${name}${out.areas.filter(x => x.name.startsWith(name)).length + 1}`;
    out.areas.push({ name, kind: a.kind, size: SIZES.includes(a.size) ? a.size : 'medium', height: HEIGHTS.includes(a.height) ? a.height : 'level' });
    if (out.areas.length >= MAX_AREAS) break;
  }
  const names = new Set(out.areas.map(a => a.name));
  for (const l of Array.isArray(raw.links) ? raw.links : []) {
    const from = cleanName(l?.from), to = cleanName(l?.to);
    if (names.has(from) && names.has(to) && from !== to && !out.links.some(x => (x.from === from && x.to === to) || (x.from === to && x.to === from))) out.links.push({ from, to, by: WAYS.includes(l.by) ? l.by : 'auto' });
  }
  return out;
}

// ---- the local reading (no AI) ----
// A request is a whole town only when it says so: the whole of a place (町全体・島全体・村じゅう・まるごと), a big town
// (大きな町・都市・街全体), or four or more kinds of area named together with a place word. Everything else keeps its
// type as before (one street, one harbour, one castle town of chapter 42...).
const PLACE = '(?:町|街|まち|村|島|都市|城下町|港町)';
const WHOLE = new RegExp(`${PLACE}(?:全体|じゅう|中を(?:歩き回|巡|めぐ|回)|ひとつ|を?まるごと|を?丸ごと)|(?:まるごと|丸ごと|全体)(?:の)?${PLACE}|(?:大きな|でっかい|広い|巨大な)(?:町|街|都市|島)|エリア(?:が|を)(?:[0-9０-９一二三四五六七八九十]+|いくつ)|いくつもの(?:エリア|地区)`);
const ISLAND = /島(?!根)|離島|孤島/;
const VILLAGE = /村|集落|里(?!山)/;
const CITY = /大きな(?:町|街)|都市|大?都会|でっかい(?:町|街)|巨大な(?:町|街)/;
// (2026-12-08, docs chapter 65) the size words of a town or island: 「小さな島」「こぢんまりした町」 is the smallest place (村の
//大きさ: up to 5 areas on 64 m blocks), 「大きな島」「広い島」「大きな町」 the largest (up to 12 areas on 80 m blocks).
// They win over the AI's scale too (plans/town.js), so the card's 「大きさ」 line can say the size was followed.
export function townScaleWord(text = '') {
  const t = String(text || '');
  if (/(?:小さ(?:な|い)|ちいさな|ちっちゃな|こぢんまり(?:と|した)?|こじんまり(?:と|した)?)(?:町|街|まち|村|島|港町|漁村|集落)|小島/.test(t)) return 'village';
  if (CITY.test(t) || /(?:大きな|でっかい|広い|巨大な|広大な)島/.test(t)) return 'city';
  return null;
}
// (2026-12-22, docs chapter 92) one island as the place (「無人島から脱出する」「南の島を冒険する」「灯台のある小さな島」):
// the island of chapter 66 (sea all round, rounded coast, sand, the cape), not the lake town ('島' is one of the lake
// type's words: these stages were the lake village's twins). Not an island in a lake or a river (湖の島: the lake
// town), not a peninsula, not many islands (島めぐり, 三つの島: the island-hopping type and the assembled islands), not
// a floating island (the sky course). The free walk only, and only when no other type's words fit (generate.js
// islandPlace: 「島の洞窟」 is the cave); townWanted(text, { island: false }) is the town without this rule.
const ISLAND_PLACE = /(?<!半|列)島(?!根|々)|離島|孤島/;
const NOT_ONE_ISLAND = /湖|池|沼|川|堀|島めぐり|島巡り|小島|群島|諸島|島から島|島を渡|島をつな|島と島|舟橋|渡し舟|(?:[二三四五六七八九十2-9２-９]|いくつ|たくさん|いくつも)の島|[2-9２-９二三四五六七八九十]つの島|浮き島|浮かぶ島|空の島|空中の島|浮遊島|雲の上|宙に浮/;
export function islandAlone(text = '') {
  const t = String(text || '');
  return ISLAND_PLACE.test(t) && !NOT_ONE_ISLAND.test(t);
}
export function townWanted(text = '', { island = true } = {}) {
  const t = String(text || '');
  if (/→|->|⇒|まず.*次に/.test(t)) return false; // the journeys of chapter 43 stay journeys
  if (/撃ち合|対戦|チーム戦|[0-9０-９]+対[0-9０-９]+|FPS|サバゲ/.test(t) && !WHOLE.test(t)) return false;
  if (WHOLE.test(t)) return true;
  // (a sentence that places its areas by the compass, 「中央に広場、北に市場」, is the assembled stage of chapter 44,
  // not a whole town, unless it says 「まるごと」「全体」)
  if (/(?:北|南|東|西|中央|真ん中|奥|手前)(?:側)?に/.test(t)) return false;
  if (island && islandAlone(t)) return true;
  const kinds = AREA_IDS.filter(id => AREA_KINDS[id].words.test(t));
  return kinds.length >= 4 && new RegExp(PLACE).test(t);
}
// the areas named, in the order they come in the words; the place's size; the ways between them
export function readTownLocal(text = '') {
  const t = String(text || '');
  if (!townWanted(t)) return { whole: false, scale: 'town', island: false, areas: [], links: [] };
  const island = ISLAND.test(t);
  const sized = townScaleWord(t);
  // (2026-12-22, docs chapter 92) an island said alone (「南の島を冒険する」: no 「まるごと」, no list of areas) is the
  // small island; a deserted one (無人島・孤島) has no houses, shops or harbour town (completeTown WILD_CORE)
  const alone = island && islandAlone(t) && !townWanted(t, { island: false });
  const wild = island && /無人島|孤島/.test(t);
  const scale = sized || (alone || (VILLAGE.test(t) && !/町|街/.test(t)) ? 'village' : 'town');
  // (a small town is the village's size but still called a town in the headline: 「…の町」, not 「…の村」)
  const placeName = !island && scale === 'village' && /町|街/.test(t) ? '町' : null;
  const hits = [];
  for (const id of AREA_IDS) {
    const re = new RegExp(AREA_KINDS[id].words.source, 'g');
    let m;
    while ((m = re.exec(t))) { hits.push({ id, i: m.index, word: m[0] }); break; }
  }
  hits.sort((a, b) => a.i - b.i);
  // 「駅前の商店街」: one area named by two words is the second's kind with the whole name
  const areas = [];
  for (const h of hits) {
    if (areas.some(a => a.kind === h.id)) continue;
    const prev = areas[areas.length - 1];
    const joined = prev && t.slice(prev.end, h.i).match(/^の$/);
    const name = joined ? `${prev.word}の${h.word}` : h.word;
    if (joined) { prev.kind = h.id; prev.name = name; prev.word = name; prev.end = h.i + h.word.length; continue; }
    // (「坂の上に教会」「丘の上の城」: that area stands high)
    areas.push({ name, word: h.word, kind: h.id, end: h.i + h.word.length, up: /(?:坂|丘|山|高台)の(?:上|てっぺん|頂上)(?:に|の|には)?(?:ある|建つ)?$/.test(t.slice(Math.max(0, h.i - 9), h.i)) });
  }
  const local = areas.slice(0, MAX_AREAS).map(a => ({ name: a.name, kind: a.kind, size: 'medium', height: a.up || a.kind === 'hill' || (a.kind === 'castle' && /丘|山|高台/.test(t)) ? 'high' : ['harbor', 'beach', 'cape'].includes(a.kind) ? 'low' : 'level' }));
  // ways said in words: 「坂の上の学校」「石段を上った神社」「橋を渡った島」
  const links = [];
  for (let i = 1; i < local.length; i++) {
    const a = local[i - 1], b = local[i];
    const between = t.slice(t.indexOf(a.name) + a.name.length, t.indexOf(b.name));
    const by = /橋/.test(between) ? 'bridge' : /石段|階段/.test(between) ? 'stairs' : /坂/.test(between) ? 'slope' : 'auto';
    links.push({ from: a.name, to: b.name, by });
  }
  return { whole: true, scale, island, areas: local, links, local: true, ...(placeName ? { placeName } : {}), ...(wild ? { wild: true } : {}) };
}
// the areas a town gets when it names few: what a place of its size always has, the rest drawn from the seed
// (completeTown in plans/town.js); here only what the words make sure of
export const TOWN_CORE = { village: ['homes', 'fields', 'shrine'], town: ['station', 'shops', 'homes', 'school'], city: ['station', 'shops', 'offices', 'homes', 'school', 'park'] };
export const ISLAND_CORE = ['harbor', 'beach', 'homes', 'hill'];
export const WILD_CORE = ['beach', 'forest', 'hill', 'cape'];

// (the headline of a town: the areas the words or the AI named, up to three, and the place: 「港と砂浜と灯台の島」)
export function townTitle(form) {
  const names = (form?.areas || []).map(a => a.name).filter((n, i, all) => all.indexOf(n) === i).slice(0, 3);
  const place = form?.island ? '島' : form?.placeName || SCALE_NAMES[form?.scale] || '町';
  return names.length ? `${names.join('と')}の${place}` : place;
}
