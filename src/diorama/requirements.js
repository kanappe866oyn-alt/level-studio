// Requirements (要求) read from the request: what the sentence asks for beyond the mode / world / type menu
// (「30分遊べる」「5対5」「体育館」「風車」「初心者向け」...). One requirement = { kind, value, quote, source }:
//   kind   one of REQUIREMENT_KINDS
//   value  normalised (see VALUE_RULES): minutes for time, 'small' | 'large' | 'short' | 'long' | '<n>m' | '<n>floors'
//          for size, '<n>v<n>' | '<n>p' for players, a tag id (tags.js) or 'none' for place / object, a module id,
//          'escape', 'race' or 'none' for play, 'easy' | 'hard' | 'restart' for difficulty, a mood id, 'snow',
//          'dark' or 'other' for mood
//   quote  the words of the request it came from
//   match  place / object only: 'same' (the tag is that thing), 'similar' (a stand-in: 「教会」 read as house) or 'none'
//   source 'ai' (the blueprint's requirements field) or 'local' (numbers and size words only, see below)
// The AI returns them in the same call as the blueprint (ai.js); without a key the local reading below takes only
// what a number or a size word says, and the result card says that finer requests cannot be read without the AI.
import { TAGS } from './tags.js';
import { outdoorWorld } from './outdoorCatalog.js';
import { outdoorShape, outdoorShapeRemainder } from './outdoorShapes.js';
import { MODULES } from './plans/course.js';
import { wantsDive } from './plans/courseWater.js';
import { resolveCourseModule } from './plans/courseFinal.js';
import { MECHANIC_IDS } from './mechanics.js';
import { compassPlaces, AT_WORDS } from './skeleton.js';
import { FLOW_IDS } from './flow.js';
import { VERTICAL_IDS } from './vertical.js';
import { INDOOR_ROOMS, INDOOR_BUILDINGS, indoorBuildingRequest, indoorBuildingWord, indoorRoomKind, indoorBuildingKind } from './indoorCatalog.js';

export const REQUIREMENT_KINDS = {
  time: '遊ぶ時間', size: '大きさ・長さ', players: '人数・チーム', place: '場所・部屋', object: '主役・物',
  play: '遊び方', flow: '遊びの流れ', vertical: '上下の場所', difficulty: '難しさ', mood: '雰囲気・時間帯', other: 'その他',
};
// (2026-11-16) and the ways of playing that are a type or pieces of their own (mechanics.js): vehicle, defend, hide, variety
export const PLAY_VALUES = [...Object.keys(MODULES), 'escape', 'race', ...MECHANIC_IDS, ...FLOW_IDS];
export const MOOD_VALUES = ['day', 'sunset', 'night', 'morning', 'snow', 'dark', 'other'];
export const DIFFICULTY_VALUES = ['easy', 'hard', 'restart'];

// ---- local reading (no AI): numbers with a unit, and size words that can only mean the whole stage ----
const DIGITS = { '０': 0, '１': 1, '２': 2, '３': 3, '４': 4, '５': 5, '６': 6, '７': 7, '８': 8, '９': 9 };
const KANJI = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
// 「三十」「十五」「二」 -> 30, 15, 2 (up to 99; larger kanji numbers are not read)
function kanjiNumber(s) {
  if (!/^[一二三四五六七八九十]+$/.test(s)) return null;
  const i = s.indexOf('十');
  if (i < 0) return s.length === 1 ? KANJI[s] : null;
  const tens = i === 0 ? 1 : KANJI[s.slice(0, i)], ones = s.slice(i + 1) ? KANJI[s.slice(i + 1)] : 0;
  return tens && ones !== undefined ? tens * 10 + ones : null;
}
const NUM = '([0-9０-９]+(?:[.．][0-9０-９]+)?|[一二三四五六七八九十]+)';
function toNumber(s) {
  const k = kanjiNumber(s);
  if (k !== null) return k;
  const n = Number(s.replace(/[０-９]/g, d => DIGITS[d]).replace('．', '.'));
  return Number.isFinite(n) ? n : null;
}

// a size word followed by a word for the whole stage (「小さなマップ」「短いアスレチック」「長い長いコース」); on its own
// 「小さな」 usually describes one thing (「小さな教会」), so it is not taken. 「広大」 only ever describes a whole place.
const STAGE_NOUNS = 'マップ|ステージ|フィールド|エリア|世界|町|街|村|島|コース|アスレチック|レース|道のり|市街地|都市|都会|集落|街並み';
// (stage 5, 2026-11-16) a place name may end in one of them (「港町」「城下町」「温泉街」): up to three letters may sit
// between the size word and the noun, or a place word with 「の」 (「運河の街」; not 「大きな教会の町」)
const PLACE_PREFIX = '(?:[一-龥ァ-ヶー]{1,3}|(?:運河|川沿い|湖畔|海辺|港|山|森|谷|雪|砂漠)の)?';
// a course-shape word may sit between them (「長い長い螺旋コース」「大きな周回コース」)
const SHAPE_WORD = '(?:螺旋|らせん|蛇行|ジグザグ|周回|一周|下り|上り|分かれ道)?の?';
const SIZE_WORDS = [
  ['small', new RegExp(`(小さ(?:な|い|め)|ミニ|コンパクト)(?:の|な)?${SHAPE_WORD}${PLACE_PREFIX}(${STAGE_NOUNS})`)],
  ['large', new RegExp(`(大き(?:な|い|め)|巨大な?|広々とした|広い)(?:の|な)?${SHAPE_WORD}${PLACE_PREFIX}(${STAGE_NOUNS})`)],
  ['large', /(広大)/],
  // (2026-11-17) 「こぢんまりした村」: only ever said of a whole place
  ['small', new RegExp(`(こぢんまり|こじんまり)(?:と)?(?:した|とした|の)?${PLACE_PREFIX}(${STAGE_NOUNS})`)],
  ['short', new RegExp(`(短(?:い|め)|みじかい)(?:の|な)?${SHAPE_WORD}(${STAGE_NOUNS})`)],
  ['long', new RegExp(`((?:長い)+|長め|長大な?)(?:の|な)?${SHAPE_WORD}(${STAGE_NOUNS})`)],
];

export const UNBUILT_PLAY = /旗を(?:取り合う?|取る|取って)|旗取り|フラッグ(?:戦|を取)|キャプチャー・?ザ・?フラッグ|雪合戦|ドッジボール|サッカー|野球|釣り大会/g;
export function extractRequirementsLocal(text = '') {
  const t = String(text || '');
  const roomText=outdoorShapeRemainder(t);
  const out = [];
  const add = (kind, value, quote) => { if (!out.some(r => r.kind === kind && r.value === value)) out.push({ kind, value, quote, source: 'local' }); };
  if (wantsDive(t)) {
    const easy=t.match(/初心者向け|やさしい|易しい/),hard=t.match(/上級者向け|難しい|難しめ/);
    if(easy||hard)add('difficulty',hard?'hard':'easy',(hard||easy)[0]);
  }
  const building=indoorBuildingRequest(t);
  if(building) add('place',building,INDOOR_BUILDINGS[building].words.find(w=>t.includes(w)));
  const outdoorBuilding=!building&&!!indoorBuildingWord(t);
  for(const [id,r] of Object.entries(INDOOR_ROOMS)) if(!outdoorBuilding&&roomText.includes(r.name)) add('place',id,r.name);
  // play time: 「30分」「1時間」「三十分くらい」
  for (const m of t.matchAll(new RegExp(`${NUM}\\s*(分|時間|minutes?|mins?|hours?)`, 'gi'))) {
    const n = toNumber(m[1]);
    if (n && n > 0) add('time', String(Math.round(/時間|hour/i.test(m[2]) ? n * 60 : n)), m[0]);
  }
  // teams: 「5対5」「3vs3」「5v5」, or a head count 「8人」
  for (const m of t.matchAll(new RegExp(`${NUM}\\s*(?:対|vs\\.?|v|VS|Ｖ)\\s*${NUM}`, 'g'))) {
    const a = toNumber(m[1]), b = toNumber(m[2]);
    if (a && b) add('players', `${a}v${b}`, m[0]);
  }
  for (const m of t.matchAll(new RegExp(`${NUM}\\s*人(?!形|気|工|間)`, 'g'))) {
    const n = toNumber(m[1]);
    if (n && !out.some(r => r.kind === 'players')) add('players', `${n}p`, m[0]);
  }
  // floors 「3階建て」「3階」, lengths 「200m」「1km」
  for (const m of t.matchAll(new RegExp(`${NUM}\\s*(階建て|階|フロア)`, 'g'))) {
    const n = toNumber(m[1]);
    if (n && n > 1) add('size', `${n}floors`, m[0]);
  }
  for (const m of t.matchAll(new RegExp(`${NUM}\\s*(km|キロ|m|メートル)(?![a-z])`, 'gi'))) {
    const n = toNumber(m[1]);
    if (n) add('size', `${Math.round(/km|キロ/i.test(m[2]) ? n * 1000 : n)}m`, m[0]);
  }
  // (2026-11-23, docs chapter 47) ways of playing there are no pieces for yet: read so the card and the status say so
  for (const m of t.matchAll(UNBUILT_PLAY)) add('play', 'none', m[0]);
  for (const [value, re] of SIZE_WORDS) {
    const m = t.match(re);
    if (m) add('size', value, m[0]);
  }
  // (2026-12-10, docs chapter 71) a treasure to find (「洞窟の奥の宝を探す」): the card says whether a chest is there
  const tm = t.match(TREASURE_WORDS);
  if (tm) add('object', 'treasure', tm[0]);
  return out;
}
// the words for a treasure to find (plans/cave.js puts the chest in the far chamber for them)
export const TREASURE_WORDS = /宝箱|財宝|(?<!国)宝(?=を|が|は|探|さが|の(?!部屋|石))/;

// ---- (2026-11-23, docs chapter 47) the local reading of the layout words: where places are (「北に市場」), up or down
// (「頂上を目指す」「下っていく」) and an order of places (「森を抜けて村へ」). Words that point at a layout but could not be
// read become an item that says so (value 'unread'), so the card does not say 「指定なし」 for them. Local only: the AI's
// requirements keep their own kinds (the AI schema is unchanged).
export const LAYOUT_KIND = 'layout';
export const LAYOUT_LABEL = '配置・順番';
const CLIMB = /(頂上|てっぺん|山頂)(?:を目指|まで|へ|に向か)|登って(?:いく|行く|ゆく)|登っていく|上へ上へ|高い所を目指|上を目指/;
const DESCEND = /(?:下って|降りて|くだって)(?:いく|行く|ゆく)|上から下へ|ふもとを目指|下へ下へ/;
const ORDER = /(?:を抜けて|を通って|を越えて|を渡って|に入り|に入って|から).{1,20}?(?:へ|に向か|を目指|まで)|まず.+(?:次に|それから|最後)|→/;
const DIRECTION_CUE = /(北|南|東|西)(?:側)?(?:に|には|の方|寄り|へ|は)|(?:右|左)(?:側)?(?:に|には)|奥に|手前に/;
export function extractLayoutLocal(text = '') {
  const t = String(text || '');
  const out = [];
  const places = compassPlaces(t);
  for (const c of places) out.push({ kind: LAYOUT_KIND, value: 'at', at: c.at, role: c.role, quote: c.quote.slice(0, c.quote.indexOf(c.role) + c.role.length), source: 'local' });
  if (CLIMB.test(t) && !DESCEND.test(t)) out.push({ kind: LAYOUT_KIND, value: 'rise', quote: t.match(CLIMB)[0], source: 'local' });
  else if (DESCEND.test(t) && !CLIMB.test(t)) out.push({ kind: LAYOUT_KIND, value: 'fall', quote: t.match(DESCEND)[0], source: 'local' });
  if (ORDER.test(t)) out.push({ kind: LAYOUT_KIND, value: 'order', quote: t.match(ORDER)[0].slice(0, 30), source: 'local' });
  // a compass or side word the reading above did not place
  const cue = t.match(DIRECTION_CUE);
  if (cue && !places.some(c => c.quote.includes(cue[1] || cue[0]))) out.push({ kind: LAYOUT_KIND, value: 'unread', quote: t.slice(Math.max(0, cue.index), cue.index + 12), source: 'local' });
  return out;
}
export const atWords = at => AT_WORDS[at] || at;

// ---- the AI's field: keep only well-formed items ----
export function readRequirements(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const r of raw.slice(0, 12)) {
    if (!r || typeof r !== 'object' || !REQUIREMENT_KINDS[r.kind]) continue;
    const quote = typeof r.quote === 'string' ? r.quote.trim().slice(0, 60) : '';
    let value = typeof r.value === 'string' ? r.value.trim().slice(0, 40) : String(r.value ?? '').slice(0, 40);
    value = normaliseValue(r.kind, value);
    if (value === null) continue;
    // a stand-in tag (match: similar) is kept as such; no tag at all is 'none'
    const match = value === 'none' ? 'none' : ['same', 'similar'].includes(r.match) ? r.match : 'same';
    if (!out.some(o => o.kind === r.kind && o.value === value && o.quote === quote)) out.push({ kind: r.kind, value, quote, ...((r.kind === 'place' || r.kind === 'object') ? { match } : {}), source: 'ai' });
  }
  return out;
}

function normaliseValue(kind, v) {
  const s = v.toLowerCase();
  if (kind === 'time') { const n = toNumber(s.replace(/[^0-9.０-９一二三四五六七八九十]/g, '')); return n && n > 0 ? String(Math.round(n)) : null; }
  if (kind === 'size') {
    if (['small', 'large', 'short', 'long'].includes(s)) return s;
    const m = s.match(/^([0-9.]+)\s*(m|floors)$/);
    return m ? `${Math.round(Number(m[1]))}${m[2]}` : null;
  }
  if (kind === 'players') {
    const m = s.match(/^(\d+)\s*v\s*(\d+)$/) || s.match(/^(\d+)\s*p$/);
    return m ? (m[2] ? `${m[1]}v${m[2]}` : `${m[1]}p`) : 'other';
  }
  if (kind === 'place' || kind === 'object') return outdoorWorld(v)||(outdoorShape(v)?`shape:${outdoorShape(v)}`:null)||indoorRoomKind(v)||indoorBuildingKind(v)||(TAGS[s] ? s : 'none');
  if (kind === 'play') return PLAY_VALUES.includes(v) ? v : resolveCourseModule(v,MODULES)||'none';
  if (kind === 'flow') return FLOW_IDS.includes(v) ? v : 'none';
  if (kind === 'vertical') return VERTICAL_IDS.includes(v) ? v : 'none';
  if (kind === 'difficulty') return DIFFICULTY_VALUES.includes(s) ? s : 'other';
  if (kind === 'mood') return MOOD_VALUES.includes(s) ? s : 'other';
  return s || 'other';
}

// the instructions and the schema part ai.js adds to the one blueprint call
export const REQUIREMENTS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: Object.keys(REQUIREMENT_KINDS) },
      quote: { type: 'string' },
      value: { type: 'string' },
      // place / object: is the tag the same thing as the words, or only a near one (a stand-in)?
      match: { type: 'string', enum: ['same', 'similar', 'none'] },
    },
    required: ['kind', 'quote', 'value', 'match'],
  },
};

export function requirementsPrompt() {
  return [
    'requirements: 依頼文に書かれた具体的な指定を、上の mode・theme・layout で表しきれないものも含めて1つずつ取り出す（なければ空配列）。座標は書かない。各項目は kind・quote（依頼文の該当部分をそのまま）・value。',
    `  kind=flow: 遊びの流れ。value=${FLOW_IDS.join(' / ')}。kind=vertical: 上下の場所。value=${VERTICAL_IDS.join(' / ')}。鍵をstar、地下階をnoneとして代用しない。`,
    '  kind=time: 遊ぶ時間。value は分の数字（例 "30"）。',
    '  kind=size: 大きさ・長さ。value は small / large / short / long、または数値 "200m" / 階数 "3floors"。「小さな島」「広大な草原」のように場所の言葉と一緒でも、ステージ全体の大きさの指定なら size として取り出す（場所は別の項目）。',
    '  kind=players: 人数・チーム。value は依頼に書かれた数だけ "5v5" や "8p"。数が書かれていなければ取り出さない。',
    '  kind=place: 場所・部屋・世界（教室・体育館・廊下・校庭、病院の中、空港の街など）。上の theme の一覧にない世界や場所も place として取り出す。「〜の中」と書かれていれば「中」まで quote に含め、value は建物の中の札（indoor など）を選ぶ。kind=object: 主役・物（風車・教会・電車・遊具・紅葉など）。',
    '  place / object の value は次の札の一覧から最も近い札を1つ選び、match にその札が依頼の言葉と同じ物なら same、近い物・上位の物での代用なら similar、近い札もなければ value を "none"・match を none。same は、札の物を見た人がそれを依頼の言葉の物だと思うときだけ。建物の種類（病院・神社・駅・屋敷 など）を house や room で表すときは similar。場所や物が依頼に複数あれば1つずつ:',
    '    建物・部屋の value は日本語の呼び名でもよい（例 ホテル、手術室、音楽室）。既知の札: ' + Object.entries(TAGS).filter(([id])=>!INDOOR_ROOMS[id]&&!INDOOR_BUILDINGS[id]&&!id.includes(':')).map(([id, name]) => `${id}=${name}`).join(' / '),
    '  kind=play: 遊び方。value は仕掛けなら modules の id（落ちてくるシャンデリアや上から落ちてくる物は chandelier、つるつる滑る氷の床は ice、転がってくる雪玉は snowball）、マグマや水が迫って逃げるなら escape、2本の道で競争なら race、車・バギーなどの乗り物で走り回るなら vehicle、宝や物を守る側と奪う側に分かれるなら defend、隠れる・かくれんぼ・物陰・待ち伏せなら hide、いろいろな種類の仕掛けが次々に出てくるなら variety、動く家具は mover、それ以外（かくれんぼ・車で走る・滑る床・よける物など、ここにもない物）は "none"。モードそのものの遊び方（撃ち合い・チーム戦・対戦・近距離戦・すぐ敵に会う・ジャンプ・跳んで渡る・飛び移る・ジャンプコース・散歩）は play として取り出さない。',
    '  kind=difficulty: 難しさ。value は easy（初心者向け・やさしい）/ hard（上級者向け・難しい）/ restart（落ちたら最初から）。',
    '  kind=mood: 時間帯・天気・明るさ・怖さだけ。value は day / sunset / night / morning / snow / dark（暗い）/ other（ホラー・にぎやか など）。季節の景色（紅葉・桜）や場所の名前は mood にしない。',
    '  kind=other: その他。value は短い日本語。place / object 以外の match は same。',
    '  mode の言葉（FPS・アスレチック・散策）と、theme の一覧にある世界観の名前そのもの（砂漠・雪原・お菓子の国）は取り出さなくてよい。1つの指定に1項目。',
  ].join('\n');
}
