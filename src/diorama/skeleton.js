// (2026-11-18, docs chapter 44, stage 2) The skeleton a request asks for, read from its words or from the AI's
// `skeleton` field: a shape (L字・コの字・中庭を囲む・島・川で二つ・谷底から崖の上・一本道・十字・ぐるっと一周…), a count
// (islands, floor heights, areas) and the areas in it (role, size, height, where). Never coordinates: the plan
// (plans/assembled.js) lays the areas out and checks the walk.
// Also the rule that decides between a fixed type and an assembled skeleton (assembleWanted).

import { VARIETY_SHAPES } from './varietyShapes.js';
export const SHAPES = ['auto', 'line', 'L', 'U', 'ring', 'enclose', 'cross', 'islands', 'split', 'rise', 'fall', 'center', ...Object.keys(VARIETY_SHAPES)];
export const SHAPE_NAMES = { auto: 'ばらばらの配置', line: '細長い一本道', L: 'L字', U: 'U字', ring: 'ぐるっと一周', enclose: '中庭を囲む', cross: '十字', islands: '島を渡る', split: '川で二つに分かれる', rise: '下から上へ登る', fall: '上から下へ降りる', center: '真ん中を目指す' };
Object.assign(SHAPE_NAMES,Object.fromEntries(Object.entries(VARIETY_SHAPES).map(([id,d])=>[id,d.name])));
// (2026-11-23, docs chapter 47) an assembled FPS field always has three lanes between the two bases: its shape names say
// what the shape does to the field (「細長い一本道」 read as one road next to 「3本の道」 in the description)
const FPS_SHAPE_NAMES = { line: '東西に細長い場', ring: '外周を回れる場', cross: '十字に交わる場', center: '真ん中を取り合う場', split: '川で分かれた場', islands: '島に分かれた場', rise: '高低差のある場', fall: '高低差のある場', enclose: '中庭を囲む場', L: 'L字の場', U: 'U字の場' };
export const shapeName = (mode, shape) => (mode === 'fps' ? FPS_SHAPE_NAMES[shape] : null) || SHAPE_NAMES[shape] || shape;
// a count in words: 「3つ」 up to 9, 「10」 from ten on (「10つ」 is not said)
export const tsu = n => (n < 10 ? `${n}つ` : `${n}`);
// area names without the numbers that tell repeated roles apart (「広場10」), each once, for a description
export const plainNames = areas => [...new Set(areas.map(a => a.role || String(a.name).replace(/[0-9０-９]+$/, '')))];
const SIZES = ['small', 'medium', 'large'], HEIGHTS = ['low', 'level', 'high'], PLACES = ['any', 'left', 'right', 'front', 'back', 'center', 'top', 'bottom'];

export const SKELETON_SCHEMA = {
  type: 'object',
  properties: {
    shape: { type: 'string' },
    count: { type: 'integer' },
    areas: { type: 'array', items: { type: 'object', properties: { role: { type: 'string' }, size: { type: 'string', enum: SIZES }, height: { type: 'string', enum: HEIGHTS }, at: { type: 'string', enum: PLACES } }, required: ['role'] } },
  },
  required: ['shape', 'areas'],
};

export function skeletonPrompt() {
  return Object.entries(VARIETY_SHAPES).filter(([,d])=>!d.outdoor).map(([id,d])=>id+'='+d.name).join(' / ')+'. '+ 'skeleton: 依頼が間取り・位置関係を言うときだけ shape を選ぶ（L字=L、U字・コの字・折り返して戻る=U、中庭を囲む=enclose、池や広場のまわりをぐるっと一周・外周を回る=ring、十字・四方へ道=cross、いくつかの島を行き来=islands、川などで二つに分かれた=split、谷底から崖の上へ・段々に高く・丘の上と下=rise、高い所から下へ降りる・下っていく=fall、細長い・長い一本道=line、真ん中の〜を目指す・取り合う=center）。言わなければ auto。'
    + 'count は依頼が言う数（島の数・高さの段の数・エリアの数、なければ 0）。areas は依頼に出てくる場所を順に最大6つ（role は「市場」「森」「港」「広場」「高台」「基地」などの短い日本語、size は small/medium/large、height は low/level/high、at は位置 left/right/front/back/center/top/bottom、決まらなければ any）。場所を言わなければ空配列。座標は書かない。';
}

export function readSkeleton(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const named=typeof raw.shape==='string'?Object.entries(VARIETY_SHAPES).find(([,d])=>d.words.some(w=>raw.shape.includes(w))):null;
  const out = { shape: SHAPES.includes(raw.shape) ? raw.shape : named?.[0]||'auto' };
  if (Number.isInteger(raw.count) && raw.count > 0 && raw.count <= 8) out.count = raw.count;
  out.areas = (Array.isArray(raw.areas) ? raw.areas : []).filter(a => a && typeof a.role === 'string' && a.role.trim()).slice(0, 6).map(a => ({
    role: a.role.trim().slice(0, 12), size: SIZES.includes(a.size) ? a.size : 'medium', height: HEIGHTS.includes(a.height) ? a.height : 'level', at: PLACES.includes(a.at) ? a.at : 'any',
  }));
  return out;
}

// ---- the local reading (no AI): layout words ----
const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '２': 2, '３': 3, '４': 4, '５': 5 };
const n = s => NUM[s] || 0;
// place words a request names, read as the areas' roles (in the order they appear)
const ROLE_WORDS = ['市場', '商店街', '屋台', '広場', '中庭', '森', '林', '竹林', '花畑', '畑', '港', '桟橋', '漁村', '村', '町', '城', '寺', '神社', '公園', '池', '湖', '庭', '基地', '倉庫', '工場', '屋上', '台地', '高台', '見張り台', '谷底', '崖', '丘', '遺跡', '温泉', '学校', '校舎', '修道院', '闘技場', '塔', '橋', '島'];
export function readSkeletonLocal(text = '') {
  const t = String(text || '');
  const hit = [];
  let shape = 'auto', count = 0;
  const m = re => { const x = t.match(re); if (x) hit.push(x[0]); return x; };
  let x;
  const extra=Object.entries(VARIETY_SHAPES).find(([,d])=>d.words.some(w=>t.includes(w)));
  if(extra){shape=extra[0];hit.push(...extra[1].words.filter(w=>t.includes(w)));}
  else if (m(/[LＬ][字型]|直角に曲が/)) shape = 'L';
  else if (m(/[UＵ][字型]|[UＵ]の字|コの字|折り返して戻/)) shape = 'U';
  // round something named (a pond, a court, an island...), or the outer edge; 「一周できる街」 alone is a walk that loops;
  // 「池を囲む」 goes round a pond, 「中庭をぐるりと囲む」 is a court enclosed (below)
  else if (m(/(池|湖)[^、。]{0,6}(ぐるっと|ぐるり|一周|囲)|(中庭|広場|島|屋根|闘技場|公園|森|山)[^、。]{0,6}(ぐるっと|ぐるり|一周)(?!と?囲)|外周|周回/)) shape = 'ring';
  else if (m(/中庭|を囲む(?!壁)|回廊/)) shape = 'enclose';
  else if (m(/十字|四方[へに]|四つ角/)) shape = 'cross';
  else if ((x = m(/([二三四五2-5２-５])つの島/))) { shape = 'islands'; count = n(x[1]); }
  else if (m(/島[をへ](行き来|渡|跳)|島から島/)) shape = 'islands';
  else if (m(/[二2２]つに分かれ|川で分かれ|川を挟|川をはさ|両岸/)) shape = 'split';
  else if (m(/谷底から|崖の上|段々に高く|丘の上と下|上と下に分かれ|下から上へ|頂上まで登/)) shape = 'rise';
  else if (m(/降りていく|降りて行く|下っていく|下って行く|くだっていく|上から下|下へ降り/)) shape = 'fall';
  else if (m(/一本道|細長い|長い一本|まっすぐ長い|端から端/)) shape = 'line';
  else if (m(/うずまき|渦巻|真ん中の|中心の|中央の/)) shape = 'center';
  // counts: islands (above), floor heights, areas
  if ((x = m(/([二三四五2-5２-５])つの(台地|段|屋上|階|高さ)/))) count = Math.max(count, n(x[1]));
  if ((x = m(/([二三四五六2-6２-６])つの(エリア|区画|地区|場所|ゾーン)/))) count = Math.max(count, n(x[1]));
  // where things are: one side and the other
  const sides = t.match(/(?:片側|左|東)(?:側)?[がにはの](.{1,6}?)[、,].*?(?:反対側|右|西)(?:側)?[がにはの](.{1,6}?)(?:に|が|の|で|と|$)/);
  if (sides && shape === 'auto') { shape = 'split'; hit.push(sides[0]); }
  const roles = [];
  for (const w of ROLE_WORDS) { const i = t.indexOf(w); if (i >= 0 && !roles.some(r => r.word.includes(w) || w.includes(r.word))) roles.push({ word: w, i }); }
  roles.sort((a, b) => a.i - b.i);
  const areas = roles.slice(0, 6).map(r => ({ role: r.word, size: 'medium', height: /崖の上|高台|見張り台|丘の上|屋上/.test(r.word) ? 'high' : /谷底/.test(r.word) ? 'low' : 'level', at: 'any' }));
  if (sides) { const [a, b] = [sides[1], sides[2]]; for (const [w, at] of [[a, 'left'], [b, 'right']]) { const ar = areas.find(q => w.includes(q.role)); if (ar) ar.at = at; } }
  // (2026-11-23, docs chapter 47) compass places: 「北に市場、東に神社」「中央に噴水の広場」 (north is the far side of the
  // overview, east its right); two or more ask for a layout of its own (placed; one alone, 「真ん中に広場」, is kept by a type)
  const compass = compassPlaces(t);
  let placed = false;
  for (const c of compass) {
    let ar = areas.find(q => c.words.includes(q.role));
    if (!ar && areas.length < 6) { ar = { role: c.role, size: 'medium', height: 'level', at: 'any' }; areas.push(ar); }
    if (ar) { ar.at = c.at; placed = compass.length >= 2; hit.push(c.quote); }
  }
  // places on two or more sides of a middle: the cross (a middle and four arms) is the layout that has every side
  if (placed && shape === 'auto' && compass.length >= 2) shape = 'cross';
  if (shape === 'auto' && !count && !placed) return null;
  return { shape, ...(count ? { count } : {}), areas, words: hit, ...(placed ? { placed: true } : {}) };
}

// 「北に市場」「東側には神社」「中央に噴水の広場」「市場は北」: the place word nearest after (or before) a compass word in the
// same clause. Never coordinates: an area's side (assembled.js `at`).
export const COMPASS = { 北: 'back', 南: 'front', 東: 'right', 西: 'left', 中央: 'center', 真ん中: 'center', 中心: 'center' };
export const AT_WORDS = { back: '北（奥）', front: '南（手前）', right: '東（右）', left: '西（左）', center: '中央' };
export function compassPlaces(text = '') {
  const out = [];
  for (const clause of String(text || '').split(/[、。,]/)) {
    // 「広場を中心に」: the place before を is the middle one
    const around = clause.match(/([^、]{1,8}?)を(中心|中央|真ん中)に/);
    const m = around ? [around[0], around[2], around[1]] : clause.match(/(?<!を)(北|南|東|西|中央|真ん中|中心)(?:側)?(?:に|には|の方に|寄りに|へ)(?:は)?([^北南東西]{1,10})/) || clause.match(/([^北南東西、]{1,8}?)(?:は|が)(北|南|東|西|中央|真ん中)(?:側)?(?:に|$)/);
    if (!m) continue;
    const [dir, words] = COMPASS[m[1]] ? [m[1], m[2]] : [m[2], m[1]];
    const role = ROLE_WORDS.filter(w => words.includes(w)).sort((a, b) => b.length - a.length)[0];
    if (!role) continue;
    out.push({ at: COMPASS[dir], role, words, quote: m[0] });
  }
  return out;
}

// the skeleton for a request: the AI's when it names a shape or a count, else the words'; the words also fill a
// count or a shape the AI left out
export function skeletonFor(request, mode) {
  const local = readSkeletonLocal(request.text, mode);
  const ai = request.blueprint?.skeleton ? readSkeleton(request.blueprint.skeleton) : null;
  if (ai && (ai.shape !== 'auto' || ai.count)) {
    const out = { ...ai, source: 'ai' };
    if (out.shape === 'auto' && local?.shape && local.shape !== 'auto') out.shape = local.shape;
    if (!out.count && local?.count) out.count = local.count;
    if (local?.words?.length) out.words = local.words;
    // (2026-11-23, docs chapter 47) a shape or a count the AI read where the sentence's own words ask none (「お祭りの夜の
    // 屋台通り」 read as a ring): the first build keeps it, the presses of 「別の配置で作る」 move on to other shapes the way a
    // request with no layout does (generate.js), so the AI reading does not fix every press to one skeleton
    // (and on those presses an area's place or a count only the AI read is let go too: 「左・中・右の島」 pinned by the AI
    // alone made every press the same row)
    out.wordsCount = local?.count || 0;
    out.wordsAt = Object.fromEntries((local?.areas || []).filter(a => a.at && a.at !== 'any').map(a => [a.role, a.at]));
    if (!local || (local.shape === 'auto' && !local.count)) out.soft = true;
    else if (local.shape === 'auto' && out.shape !== 'auto') out.softShape = true;
    return out;
  }
  if (local) return { ...local, areas: ai?.areas?.length ? ai.areas : local.areas, source: 'words' };
  return ai ? { ...ai, source: 'ai' } : null;
}

// a layout asked for in words (a shape or a count), as opposed to "no type fits"
export const layoutAsked = sk => !!sk && (sk.shape !== 'auto' || !!sk.count || !!sk.placed);

// (2026-11-21, docs chapter 44, choice B) the skeletons that carry a type's character, for the presses of 「別の配置で作る」
// that build an assembled skeleton in place of the type the request fits. Each press takes the next shape of the type's
// list (so presses 1-4 are four different shapes), with the type's roles (a harbour town keeps a harbour area ...).
// Roles only, never coordinates.
const R = (role, extra = {}) => ({ role, size: 'medium', height: 'level', at: 'any', ...extra });
export const TYPE_SKELETONS = {
  free: {
    harbor: { shapes: ['split', 'islands', 'auto', 'ring'], areas: [R('港', { at: 'left' }), R('家並み', { at: 'right' })] },
    canal: { shapes: ['split', 'ring', 'auto', 'L'], areas: [R('市場'), R('家並み')] },
    lake: { shapes: ['ring', 'islands', 'U', 'auto'], areas: [R('湖畔の広場'), R('家並み')] },
    islands: { shapes: ['islands', 'split', 'ring', 'auto'], areas: [R('港'), R('市場')] },
    valley: { shapes: ['rise', 'split', 'auto', 'L'], areas: [R('谷底', { height: 'low' }), R('崖の上', { height: 'high' })] },
    hill: { shapes: ['rise', 'auto', 'L', 'cross'], areas: [R('坂の町'), R('丘の上', { height: 'high' })] },
    terraces: { shapes: ['rise', 'auto', 'L', 'U'], areas: [R('畑'), R('棚田'), R('村')] },
    oldtown: { shapes: ['auto', 'cross', 'enclose', 'L'], areas: [R('広場'), R('路地'), R('市場')] },
    walled: { shapes: ['enclose', 'cross', 'auto', 'ring'], areas: [] },
    forest: { shapes: ['auto', 'ring', 'L', 'U'], areas: [R('森'), R('遺跡'), R('林')] },
    stacked: { shapes: ['auto', 'cross', 'L', 'enclose'], areas: [R('市場'), R('路地'), R('屋台')] },
  },
  fps: {
    river: { shapes: ['split', 'auto', 'islands', 'ring'], areas: [] },
    docks: { shapes: ['split', 'auto', 'line', 'islands'], areas: [R('港'), R('倉庫')] },
    crossing: { shapes: ['cross', 'auto', 'enclose', 'center'], areas: [] },
    control: { shapes: ['center', 'auto', 'ring', 'cross'], areas: [] },
    sniper: { shapes: ['rise', 'auto', 'line', 'split'], areas: [] },
    vertical: { shapes: ['rise', 'auto', 'enclose', 'center'], areas: [] },
    push: { shapes: ['line', 'auto', 'split', 'rise'], areas: [R('線路')] },
  },
  // (2026-11-21, docs chapter 45) courses: the plateaus take the course type's way of going round, up or down
  athletic: {
    loop: { shapes: ['ring', 'auto', 'U', 'L'], areas: [] },
    serpentine: { shapes: ['U', 'auto', 'L', 'line'], areas: [] },
    spiral: { shapes: ['center', 'auto', 'ring', 'U'], areas: [] },
    zigzag: { shapes: ['auto', 'L', 'U', 'line'], areas: [] },
    side: { shapes: ['line', 'auto', 'L', 'U'], areas: [] },
    descent: { shapes: ['fall', 'auto', 'L', 'line'], areas: [] },
    tiers: { shapes: ['rise', 'auto', 'L', 'U'], areas: [] },
    tower: { shapes: ['rise', 'center', 'auto', 'ring'], areas: [] },
    fork: { shapes: ['auto', 'L', 'U', 'ring'], areas: [] },
    factory: { shapes: ['auto', 'U', 'L', 'line'], areas: [] },
    sky: { shapes: ['islands', 'auto', 'line', 'L'], areas: [] },
  },
};
const ANY = ['auto', 'auto', 'auto', 'auto'];
export function typeSkeleton(mode, layout, press = 1) {
  const t = TYPE_SKELETONS[mode]?.[layout];
  const shapes = t?.shapes || ANY;
  return { shape: shapes[(press - 1) % shapes.length], areas: (t?.areas || []).map(a => ({ ...a })), source: 'type', from: layout };
}
