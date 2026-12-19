// Reading a one-sentence request without AI: which mode, which look, what mood, and which features to drop.
// The AI path (see ai.js) returns the same fields; this is the fallback and also fills what the AI leaves out.
import { verticalView } from './vertical.js';
import { THEMES, MODE_DEFAULT_THEME, MOODS, PICKABLE_THEME_IDS } from './themes.js';
import { extractContentsLocal } from './contents.js';
import { INDOOR_BUILDINGS, indoorBuildingWord, indoorBuildingRequest } from './indoorCatalog.js';
import { hashString } from './rng.js';
import { LAYOUTS } from './layouts.js';
import { MODULES } from './plans/course.js';
import { wantsDive } from './plans/courseWater.js';
import { wantsUnderwater } from './underwaterCatalog.js';
import { outdoorShapeRemainder } from './outdoorShapes.js';
import { askedFloors } from './floors.js';
import { readVerticalWords } from './vertical.js';

export const MODE_WORDS = {
  fps: ['攻める側', '守る側', 'FPS', 'fps', 'TPS', '対戦', '2対2', '3対3', '4対4', '5対5', '6対6', '5v5', '3v3', 'シューター', 'シューティング', '撃ち合い', '撃ち合う', '撃ち合って', '撃ち合える', '銃', '拠点', '陣地', 'チーム戦', '3ルート', '三ルート', '射線', 'バトル', 'PvP', 'pvp', '制圧', 'arena', 'アリーナ', 'shooter', 'deathmatch', 'capture', 'competitive', '爆破', 'サイト', '攻防', '攻め', '守り', '陣取り', '占領', 'VALORANT', 'ヴァロ', 'CS', 'ドミネーション', '爆弾', '狙撃', 'スナイパー', '戦える', '戦う', '戦い', '市街戦', 'team', 'teams', 'lanes', 'bomb', 'defusal', 'sniper', 'king of the hill', 'fight', 'shootout', 'gunfight', 'firefight'],
  athletic: ['アスレチック', '跳んで', '跳び移', '家具を足場', '家具だけで', '床に降りず', '床に降りない', 'オビー', 'obby', 'Obby', 'ジャンプ', '障害物', 'パルクール', '足場', 'プラットフォーマー', 'コース', 'platformer', 'parkour', 'obstacle', 'タイムアタック', 'マリオ', 'ギミック', '仕掛け', '振り子', 'ハンマー', '回転バー', '動く足場', 'ピストン', '平均台', '強風', 'トランポリン', '跳び', '跳ね', 'lava', 'rising', 'jump', 'platforms', 'よけながら進', 'よけて進', 'かわしながら', '滑りながら進', 'つるつるの床', 'つるつる滑る', '動く家具', '動くタンス', '動く本棚', 'タンスが動く', '本棚が動く', '家具が動く', 'をよけながら', '足場を登', '足場にして', 'マストを登', '飛び移', 'マストや煙突', '煙突を登', '跳んで進', '開けながら進', 'ぐるぐる回りながら登', '塔を登', '小島を渡', 'ゴールまで行く', 'ゴールまで進', 'レールを伝'],
  // (2026-11-16) hide-and-seek words: a game to walk round in, not a shooter
  free: ['動物園', '水族館', 'かくれんぼ', '隠れんぼ', 'かくれ鬼', '自由', '散策', '探索', '歩いて', '歩く', '散歩', 'ぶらぶら', 'のんびり', '街並み', '観光', '見て回', '見回り', 'explore', 'walk', 'stroll', 'peaceful', 'village', 'sandbox'],
};
// A complete request may be one short verb, or a quiet place with no explicit
// mode name. Keep those local readings useful without an AI call.
MODE_WORDS.athletic.push('跳ぶ', '飛びたい');
MODE_WORDS.free.push('静か', '穏やか', 'ひと休み');

// extra words that point at a theme without being its name
const THEME_HINTS = {
  canal_city: ['湖', '川', '水辺', '島', 'リゾート', 'ビーチ', '海', '海賊', '橋', '石畳', 'ヨーロッパ', 'イタリア', 'lake', 'river', 'island', 'bridge', 'europe'],
  forest_village: ['山', '高原', '花畑', '庭園', '公園', 'ファンタジーの村', '妖精', 'mountain', 'garden', 'park', 'meadow'],
  canyon_dam: ['基地', '軍事', '倉庫', '鉱山', '採掘', 'コンクリート', 'military', 'warehouse', 'mine', 'quarry'],
  volcano_forge: ['洞窟', '地下', 'ダンジョン', '炎', 'cave', 'dungeon', 'underground'],
  toy_factory: ['スチームパンク', '歯車', 'からくり', 'ゲームセンター', 'steampunk', 'gears', 'clockwork'],
  scifi_station: ['ロボット', '宇宙船', 'ハイテク', 'デジタル', 'robot', 'spaceship', 'hightech', 'digital'],
  snow_fortress: ['北国', 'スキー', 'ペンギン', 'ski', 'arctic'],
  jungle_ruins: ['熱帯', '南国', 'トロピカル', '探検', 'tropical', 'expedition'],
  japanese_town: ['祭り', '屋台', '提灯', '侍', '忍者', 'festival', 'samurai', 'ninja'],
};

// A word counts unless every place it appears is negated right after it (「銃は使わず」「撃ち合いではなく」
// 「敵はいない」「ジャンプのない」), so "no shooting, just walk" does not read as a shooter.
const NEGATION = /^(は|を|が|も)?(使わず|使わない|なし|無し|抜き|ではなく|じゃなく|ではない|じゃない|のない|いない|ない|なく)|^\s*(free|less)b/;
function present(text, word) {
  const t = text.toLowerCase(), w = word.toLowerCase();
  // English words match whole words only (plural s allowed): "ring" is not in "spring", "team" not in "steampunk"
  const latin = /^[a-z0-9 ]+$/.test(w);
  for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) {
    if (latin) {
      const before = t[i - 1] || ' ', after = t.slice(i + w.length, i + w.length + 2);
      if (/[a-z]/.test(before) || (/^[a-z]/.test(after) && !/^s($|[^a-z])/.test(after))) continue;
    }
    // 「コース」 inside 「ジェットコースター」 is a ride, not an athletic course
    if (w === 'コース' && t.slice(Math.max(0, i - 4), i) === 'ジェット') continue;
    // 「お化け屋敷」 in an amusement park is a ride, not a house to walk through
    if (w === '屋敷' && t.slice(Math.max(0, i - 3), i) === 'お化け' && /遊園地|テーマパーク/.test(t)) continue;
    if (!NEGATION.test(t.slice(i + w.length, i + w.length + 6))) return true;
  }
  return false;
}
const count = (text, words) => words.filter(w => present(text, w)).length;
const found = (text, words) => words.filter(w => present(text, w));

export function interpretRequest(text = '', { mode: forcedMode, themeId: forcedTheme, mood: forcedMood, seed, noCue = false } = {}) {
  const t = String(text || '');
  const scores = Object.fromEntries(Object.entries(MODE_WORDS).map(([m, words]) => [m, count(t, words)]));
  if (/攻撃と防衛|攻撃側|防衛側/.test(t)) scores.fps += 3;
  const insideTower = /塔の(中|なか|内部)|タワーの(中|なか)/.test(t) && !/アスレチック|コース|パルクール|ジャンプ|撃|銃|対戦/.test(t);
  const escaping = /(溶岩|マグマ|水|洪水).{0,16}(上がって|迫|せり上が)/.test(t);
  const mode = forcedMode && forcedMode !== 'auto' ? forcedMode
    : wantsUnderwater(t) && !scores.fps ? 'athletic' : insideTower ? 'free' : escaping ? 'athletic'
    : scores.fps > Math.max(scores.athletic, 0) ? 'fps'
      : scores.athletic > 0 ? 'athletic' : 'free';
  let themeId = forcedTheme && THEMES[forcedTheme] ? forcedTheme : null;
  const themeMatches = {};
  if (!themeId) {
    let best = 0;
    for (const [id, th] of Object.entries(THEMES)) {
      const words = [...found(t, th.keywords), ...found(t, THEME_HINTS[id] || [])];
      // longer, more specific words count more ("おもちゃ工場" is a toy factory, not an industrial plant)
      // the world's own full name in the request (「桜の城下町」) settles it
      const score = (present(t, th.name) || (th.names || []).some(n => present(t, n)) ? 50 : 0) + (th.family&&found(t,th.keywords).length?10:0) + found(t, th.keywords).reduce((s, w) => s + 2 + w.length * 0.5, 0) + found(t, THEME_HINTS[id] || []).reduce((s, w) => s + 1 + w.length * 0.25, 0) + (words.length && id === MODE_DEFAULT_THEME[mode] ? 0.5 : 0);
      if (words.length) themeMatches[id] = words;
      if (score > best) { best = score; themeId = id; }
    }
  }
  // no cue at all (vague or unrelated text): the text itself picks mode and world, so different vague
  // requests do not all land on the same stage; a mode asked for without a world keeps its reference world
  // a request that names rooms (「病室と待合室」) is about the inside of a building: no random world or mode for it
  if (!noCue && !themeId && !insideTower && !escaping && !Object.values(scores).some(Boolean) && !(forcedMode && forcedMode !== 'auto') && !extractContentsLocal(t)?.rooms?.length && !indoorBuildingWord(t) && !houseWords(t)) {
    const h = hashString(`cue|${t}`);
    const pickedMode = ['free', 'fps', 'athletic'][h % 3];
    // (2026-11-24, docs chapter 49) with no cue the world is a bright one (「楽しいステージ」 drew the volcano forge: a dark
    // lava town); the dark worlds come only from their own words
    const ids = PICKABLE_THEME_IDS.filter(id => !DARK_WORLDS.has(id));
    themeId = ids[Math.floor(h / 3) % ids.length];
    return interpretRequest(text, { mode: pickedMode, themeId, mood: forcedMood, seed, noCue: true });
  }
  if (!themeId) themeId = MODE_DEFAULT_THEME[mode];
  let mood = forcedMood || null;
  if (!mood) for (const [id, m] of Object.entries(MOODS)) if (count(t, m.words)) { mood = id; break; }
  // a stage-2 world has its own time of day when the request names none (the haunted village at night)
  if (!mood && THEMES[themeId]?.defaultMood) mood = THEMES[themeId].defaultMood;
  // which map type (skeleton) the words point to, and for courses which obstacles were asked for
  let layout = null, bestLayout = 0;
  for (const [id, def] of Object.entries(LAYOUTS[mode] || {})) {
    const hits = found(t, def.words);
    const score = hits.reduce((s, w) => s + w.length, 0) + hits.length * 3 + (def.outdoor&&hits.length?80:0);
    if (score > bestLayout) { bestLayout = score; layout = id; }
  }
  // Climbing around a tower and then returning is an ascent course with a
  // return path; the final descent word must not replace the whole course.
  if (mode === 'athletic' && /塔|タワー/.test(t) && /登|上っ|のぼ/.test(t) && /頂上|てっぺん|屋上/.test(t) && /下り|降り|戻/.test(t)) layout = 'tower';
  // (2026-12-09, docs chapter 69) a cave, a tower climbed inside, a cliff path (vertical.js)
  layout = verticalView(t, mode, buildingInsideFps(t, mode, schoolView(t, mode, houseView(t, mode, layout))));
  const escape = mode === 'athletic' && /(迫る|迫って|せり上が|上昇して|逃げ|追われ|追いかけ|脱出|マグマが上|水が上|上がってくる|上がって来る|洪水|満ちて|rising|escape|flood)/i.test(t);
  // A named land plan's 輪 or 風車 is its outline, not a request for rings
  // or a wind obstacle. Read any explicit obstacle words outside that name.
  const moduleText=outdoorShapeRemainder(t).replace(/ボウリング|カーリング|サイクリング/g,'');
  const sceneryAliases=new Set(['見張り','兵士','警備','雪だるま','凍った湖','凍った床','シャンデリア','タイミング','コイン','リング']);
  const modules = Object.entries(MODULES).filter(([id, m]) => id === 'dive' ? mode === 'athletic' && wantsDive(moduleText) : found(moduleText, mode==='athletic'?m.words:m.words.filter(w=>(w.length>=3||m.final)&&!sceneryAliases.has(w))).length).map(([id]) => id);
  const features = {
    water: !/(水なし|水のない|no water|without water)/i.test(t),
  };
  return {
    text: t,
    mode,
    themeId,
    mood,
    features,
    layout,
    modules,
    escape,
    seed: Number.isFinite(seed) ? seed : hashString(`${mode}|${themeId}|${t}`),
    reading: {
      modeWords: found(t, MODE_WORDS[mode] || []),
      themeWords: themeMatches[themeId] || [],
      moodWords: mood ? found(t, MOODS[mood].words) : [],
      modeForced: !!(forcedMode && forcedMode !== 'auto') && !noCue,
      noCue,
      // (2026-11-24, docs chapter 49) the outside of a house read from 「お屋敷」「洋館」 (houseView) is named by them
      // (2026-11-26, docs chapter 50) so is any type houseView chose for a house (the shooter's rooms, the course's climb)
      layoutWords: layout ? (found(t, LAYOUTS[mode][layout].words).length || !houseWords(t) ? found(t, LAYOUTS[mode][layout].words) : HOUSE_WORDS.filter(w => t.includes(w)).slice(0, 1)) : [],
      moduleWords: modules,
      themeForced: !!(forcedTheme && THEMES[forcedTheme]) && !noCue,
    },
  };
}

export const MODE_LABELS = { fps: 'FPSモード', free: '自由モード', athletic: 'アスレチックモード' };

const DARK_WORLDS = new Set(['volcano_forge', 'scifi_station', 'canyon_dam']);

// (2026-11-24, docs chapter 49) a house sentence in the free mode: the inside (the mansion type, rooms seen from above
// with no roof) only when the sentence says the inside (中・部屋・探索・室内・屋内・巡る／めぐる); any other sentence
// about a mansion or a western house (「丘の上の古いお屋敷」「お屋敷の外観と庭を見て、玄関から入る」) is the outside with
// its roof and garden, entered by the front door (the manor type). A school, a castle or a hospital keeps its own type.
const HOUSE_WORDS = ['お屋敷', '屋敷', '洋館'];
// (a street of samurai houses, 武家屋敷, is a town, and a fairground's haunted house, お化け屋敷, an attraction: not one
// western house; (2026-11-26, docs chapter 51) nor a ninja house, 忍者屋敷・からくり屋敷: a course read from it stood a
// western house in the middle)
export const houseWords = t => HOUSE_WORDS.some(w => String(t || '').replace(/武家屋敷|忍者屋敷|からくり屋敷|お化け屋敷|おばけ屋敷|屋敷町/g, '').includes(w));
// (2026-11-26, docs chapter 50) 「中」 says the inside only right after a building word (「屋敷の中」「洋館の中」「館の中」
// 「建物の中」): 「森の中の古い洋館」「霧の中に建つ洋館」 put the house in a place, and 「中くらい」「中庭」「中心」 are no inside.
// The other inside words count anywhere (部屋・探索・探検・室内・屋内・館内・内部・巡る／めぐる, 「入って中を」).
// (2026-11-26, docs chapter 51) and 「〜内」 after a house word (屋敷内・洋館内・邸内), and a room or floor named right after
// the house word (「洋館の大広間」「夜の洋館の廊下」「洋館の2階の寝室」「お屋敷の階段」): the reviewer's 「お屋敷内を歩き回る」
// 「洋館の大広間でパーティー」「夜の洋館の廊下を歩く」 drew the outside under an inside headline. A place outside the house
// (「洋館の前の広場」「お屋敷の門」「洋館の屋根と塔」「庭のあるお屋敷」) is not a room.
export const HOUSE_ROOM_WORDS = ['大広間', '広間', '廊下', '寝室', '書斎', '食堂', '台所', '厨房', '階段', '地下室', '地下', '屋根裏', '客間', '居間', '応接間', '舞踏室', '図書室', '浴室', '子供部屋', 'ホール', '大ホール'];
const FLOOR_RE = '[0-9０-９一二三四五]階';
const INSIDE_RE = new RegExp([
  '(お屋敷|屋敷|洋館|館|建物|家|屋内)の?(中(?!くらい|ぐらい|庭|央|心|腹)|なか|内部|内側)',
  '(屋敷|洋館|邸)内',
  `(屋敷|洋館|館|邸)の(${FLOOR_RE}の)?(${FLOOR_RE}|${HOUSE_ROOM_WORDS.join('|')})`,
  '館内', '屋内', '室内', '部屋', '探索', '探検', '巡る', '巡っ', '巡り', 'めぐる', 'めぐっ', 'めぐり',
  '入(って|り)、?中', 'inside', 'rooms?\\b', 'explore',
].join('|'), 'i');
export const houseInside = t => INSIDE_RE.test(String(t || ''));
export function houseView(text = '', mode = 'free', layout = null) {
  const t = String(text || '');
  if (!houseWords(t)) return layout;
  // (2026-11-26, docs chapter 50) a house in the shooter: rooms and corridors (「洋館で撃ち合う」 drew the canyon dam's
  // three lanes from 「チーム戦」); a house in the course: the climb (屋根に登る) or the rooms crossed on furniture
  // (中を跳んで進む). A type named by its own words (爆破・陣取り…) is kept.
  if (mode === 'fps') return !layout || layout === 'threelane' ? 'indoor' : layout;
  if (mode === 'athletic') {
    if (layout && layout !== 'assembled') return layout;
    if (/(屋根|屋上|塔|てっぺん|頂上).{0,4}(登|のぼ|目指)|登る|登って|のぼる/.test(t) && !houseInside(t)) return 'tower';
    return houseInside(t) ? 'rooms' : layout;
  }
  if (mode !== 'free') return layout;
  // (a sentence that says the inside is the inside of the house: 「湖のほとりのお屋敷の中を探索」 is not the lake town)
  if (houseInside(t)) return 'mansion';
  if (layout === 'manor') return layout;
  // (「丘の上の古いお屋敷」 read the hill from 「丘の上」: the house is the subject)
  return 'manor';
}

// (2026-12-02, docs chapter 60 stage 3) a school sentence in the free mode that names no type: the school itself, its
// inside (「学校の中を歩き回りたい」) or its building and yard (「学校と校庭」「桜の咲く校庭のある小学校」), not a type drawn
// from the school world's list (they drew the terraced village). A type named by its own words is kept.
const SCHOOL_RE = /学校|校舎|校庭|学園|高校/;
const SCHOOL_INSIDE_RE = /(学校|校舎|学園)の?(中(?!庭)|なか|内部|内側)|校舎内|校内/;
export function schoolView(text = '', mode = 'free', layout = null) {
  const t = String(text || '');
  if (mode !== 'free' || layout || !SCHOOL_RE.test(t)) return layout;
  return SCHOOL_INSIDE_RE.test(t) ? 'mansion' : 'campus';
}

// (2026-12-04, docs chapter 61 stage 5) a fight inside a building: 「学校の中で撃ち合う」「病院の中で」「お城の中で」「駅の中で」
// 「館内で」「校舎内で」 are the rooms and corridors (indoor), not the outside three lanes the match words drew. A type
// named by its own words (爆破・陣取り …) is kept, as for a house.
export const BUILDING_WORD_RE = new RegExp('('+Object.values(INDOOR_BUILDINGS).flatMap(b=>b.words).sort((a,b)=>b.length-a.length).join('|')+'|お屋敷|屋敷|洋館|小学校|中学校|高校|学校|校舎|学園|病院|診療所|医院|お城|城|宮殿|王宮|旅館|宿屋|ホテル|オフィスビル|オフィス|会社|水族館|美術館|博物館|図書館|宇宙ステーション|駅|研究所|工場|基地|施設|ビル|大聖堂|聖堂|教会|礼拝堂|神社|お寺|寺院|本堂|商店|パン屋|カフェ|喫茶店|レストラン|倉庫|灯台|見張りの塔|見張り塔|タワー|建物)');
const NEW_INSIDE_RE = /(大聖堂|聖堂|教会|礼拝堂|神社|お寺|寺院|本堂|商店|パン屋|カフェ|喫茶店|レストラン|倉庫|灯台|見張りの塔|見張り塔|タワー|宇宙ステーション)の?(中(?!庭)|なか|内部|内側)/;
const INSIDE_OF_RE = new RegExp(BUILDING_WORD_RE.source + 'の?(中(?!庭)|なか|内部|内側|地下)|館内|校舎内|校内|院内|城内|構内|社内|屋内|室内');
// (the free walk too: 「オフィスビルの中を見て回る」 is the inside of the building, not an assembled town)
export function buildingInsideFps(text = '', mode = 'free', layout = null) {
  const indoor=indoorBuildingRequest(text);
  // A ride in a park, or cabins mentioned as part of a deck course, does not
  // replace the surrounding stage with a walk through one building.
  if(!indoor&&indoorBuildingWord(text)&&['mansion','indoor','rooms'].includes(layout))return null;
  if(indoor && (/の?(中(?!庭)|なか|内部)|船内|館内/.test(text) || mode==='fps' || mode==='athletic'&&indoor==='production_plant' || !layout || layout==='assembled')) {
    if(mode==='athletic') return askedFloors(text)>1||readVerticalWords(text).some(k=>['basement','basement2','roof'].includes(k))?'indoor_stairs':'rooms';
    if(mode==='fps') return 'indoor';
    if(mode==='free') return 'mansion';
  }
  if (!INSIDE_OF_RE.test(String(text || ''))) return layout;
  // (2026-12-07, docs chapter 62) the inside of one of the buildings added in chapter 62 (「灯台の中」「教会の中」) is the
  // building even when its word also names an outdoor type (灯台 -> the harbour)
  if (mode === 'free' && NEW_INSIDE_RE.test(String(text || '')) && !['mansion', 'manor', 'campus', 'town'].includes(layout)) return 'mansion';
  if (mode === 'free') return !layout || layout === 'assembled' ? 'mansion' : layout;
  if (mode === 'athletic') return askedFloors(text)>1||readVerticalWords(text).some(k=>['basement','basement2','roof'].includes(k))?'indoor_stairs':'rooms';
  if (mode !== 'fps') return layout;
  return !layout || layout === 'threelane' || layout === 'crossing' || layout === 'assembled' || layout === 'sniper' ? 'indoor' : layout;
}
// (2026-12-04, docs chapter 61 stage 5) the headline of a building one walks or fights inside, or sees with its grounds:
// the words that end with the building word, up to the next particle (「病院の中」「お城の中」「学校と校庭」), never the
// world's name (密林の古代遺跡・城塞と城下の丘). `inside` adds 「の中」 when the words end with the building.
export function buildingTitle(text = '', inside = false) {
  const t = String(text || '').trim().replace(/^(まず|最初に|はじめに|初めに)[、\s]*/, '');
  const indoor=indoorBuildingWord(t);
  if(indoor) return INDOOR_BUILDINGS[indoor].name+(inside?'の中':'');
  const m = BUILDING_WORD_RE.exec(t.replace(/武家屋敷|忍者屋敷|からくり屋敷|お化け屋敷|おばけ屋敷|屋敷町|城下町|城下/g, s => '＿'.repeat(s.length)));
  if (!m) return null;
  const endWord = m.index + m[0].length;
  const start = Math.max(t.lastIndexOf('、', m.index), t.lastIndexOf('。', m.index)) + 1;
  let end = t.length;
  for (const p of ['の中', '内', 'で、', 'で', 'を', '、', '。', 'から', 'へ', 'に', 'が', 'は']) { const i = t.indexOf(p, endWord); if (i >= endWord && i < end) end = i; }
  let s = t.slice(start, end).trim().replace(/[とや]$/, '');
  // (「学校の校舎」: the phrase ends with a building word, maybe not the first one)
  if (inside && new RegExp('(' + BUILDING_WORD_RE.source + ')$').test(s)) s += 'の中';
  return s.length > 20 ? s.slice(s.length - 20) : s;
}
// (2026-11-26, docs chapter 50) the headline of a house sentence: the words that end with the house word, up to the next
// particle (「森の中の古い洋館」「古いお屋敷の中」「お屋敷の外観と庭」), not the world's name (森の隠れ里・幽霊の出る村)
export function houseTitle(text = '', inside = false) {
  const t = String(text || '').trim().replace(/^(まず|最初に|はじめに|初めに)[、\s]*/, '');
  const m = /(お屋敷|屋敷|洋館)/.exec(t.replace(/武家屋敷|忍者屋敷|からくり屋敷|お化け屋敷|おばけ屋敷|屋敷町/g, s => '＿'.repeat(s.length)));
  if (!m) return null;
  const endWord = m.index + m[0].length;
  const start = Math.max(t.lastIndexOf('、', m.index), t.lastIndexOf('。', m.index)) + 1;
  let end = t.length;
  for (const p of ['の中', 'で、', 'で', 'を', '、', '。', 'から', 'へ', 'に', 'が', 'は']) { const i = t.indexOf(p, endWord); if (i >= endWord && i < end) end = i; }
  let s = t.slice(start, end).trim();
  if (inside && s.endsWith(m[0])) s += 'の中';
  return s.length > 16 ? s.slice(s.length - 16) : s;
}
