import REGISTERED_LIBRARY from '../data/model_library.json' with { type: 'json' };
import {LEGACY_MODEL_INFO} from './modelLibrary.js';
import { getModelDefault } from './modelCatalog.js';
import { conceptsInText, conceptStrengths, conceptById, isDegreeLimited } from './sensibility.js';
import { SUBJECT_WORDS } from './roleWords.js';
const LIBRARY={...LEGACY_MODEL_INFO,...REGISTERED_LIBRARY};

const normalize = value => String(value || '').normalize('NFKC').toLowerCase();
const negative = /^(?:不要|(?:は|が|も|を|の)?(?:無し|なし)|(?:では|じゃ|で)(?:なく|ない|無い)|(?:は|が|も|を|の)?(?:ない|無い)|使わない|使用しない|用いない|置かない|配置しない|使わず|使用せず|置かず|避ける|避けたい|避けて|除く|除いて|禁止|(?<!機)嫌|イヤだ|イヤです|やめて|止めて|苦手|困る)/;
const predicate = /不要|(?:は|が|も|を|の)?(?:無し|なし)|(?:では|じゃ|で)(?:なく|ない|無い)|(?:は|が|も|を|の)?(?:ない|無い)|使わない|使用しない|用いない|置かない|配置しない|使わず|使用せず|置かず|避ける|避けたい|避けて|除く|除いて|禁止|(?<!機)嫌|イヤだ|イヤです|やめて|止めて|苦手|困る|置く|配置する|使う|使用する|用いる|設ける|載せる|作る/g;
const nounTerms = Object.values(LIBRARY).flatMap(info => [info.label, ...(info.aliases || [])]).filter(name => /なし|無し|ない|無い/.test(name)).map(normalize);
const allNouns = [...new Set(Object.values(LIBRARY).flatMap(info => [info.label, ...(info.aliases || [])]).filter(name => typeof name === 'string' && name.length > 1).map(normalize))].sort((a, b) => b.length - a.length);

function findPredicate(after, protectedNames = nounTerms, names = allNouns) {
  const segments = segmenter ? [...segmenter.segment(after)] : [];
  predicate.lastIndex = 0;
  for (const match of after.matchAll(predicate)) {
    // The ない in つないで / 少ない is part of another word, not a ban.
    if (segments.some(part => part.isWordLike && part.index < match.index && part.index + part.segment.length > match.index)) continue;
    // Compound model names such as 背なしベンチ do not negate an earlier noun.
    if (protectedNames.some(name => {
      for (let at = after.indexOf(name); at >= 0; at = after.indexOf(name, at + name.length)) if (at <= match.index && at + name.length >= match.index + match[0].length) return true;
      return false;
    })) continue;
    // An indirect statement such as シェルターの下への通行は必要ない
    // concerns that action, not removal of the named model. Direct bans and
    // joined lists still use the explicit predicates above.
    if (/^(?:は|が|も|を|の)?(?:ない|無い)$/.test(match[0]) && match.index > 0) {
      let preceding = after.slice(0, match.index);
      for (const name of names) preceding = preceding.replaceAll(name, '');
      // Only the directly attached predicate or a list of known nouns can
      // negate them. ICU can split つないで as つ / ない / で, so token
      // boundaries alone are insufficient for Japanese verb inflections.
      if (!/^[\s、,・とや]/.test(after) || preceding.replace(/[\s、,・とや及びおよび]/g, '')) continue;
    }
    return match[0];
  }
  return undefined;
}

// A single kanji is a name only when it stands alone as a word, and not as the material of the next noun.
// 木箱 and 道中 contain 木 and 道 without naming a tree or a road; 木の箱 and 石の壁 say what a box and a wall are made of.
// 木の下, 木の枝, 木の実 still name the tree. Longer terms are matched as before.
const PART_OR_PLACE = /^の(?:下|上|陰|影|横|脇|隣|側|前|後|奥|間|中|周|近|そば|傍|枝|葉|幹|実|根|高|低|本|様子|向こう|あたり|辺り)/;
// 木々 and 木立 are the trees themselves, and so is 木の下 whichever way the word is cut.
const THING_ITSELF = /^(?:々|立|陰|漏れ日)/;
function namesThingNotMaterial(clause, start, term) {
  if (term.length !== 1 || !/\p{Script=Han}/u.test(term)) return true;
  const after = clause.slice(start + term.length);
  if (THING_ITSELF.test(after) || PART_OR_PLACE.test(after)) return true;
  if (segmenter) {
    let alone = false;
    for (const part of segmenter.segment(clause)) { if (part.index > start) break; if (part.index === start && part.segment === term) { alone = true; break; } }
    if (!alone) return false;
  }
  return !/^の[\p{Script=Han}\p{Script=Katakana}]/u.test(after);
}

function literalStatus(text, term) {
  let positive = false, negated = false, standaloneNegative = false;
  for (const clause of normalize(text).split(/[。！？!?;\n]/)) for (let start = clause.indexOf(term); start >= 0; start = clause.indexOf(term, start + Math.max(1, term.length))) {
    const after = clause.slice(start + term.length);
    if (/^[a-z0-9 _/-]+$/.test(term) && (/[a-z0-9_]/.test(clause[start - 1] || '') || /^[a-z0-9_]/.test(after))) continue;
    if (!namesThingNotMaterial(clause, start, term)) continue;
    if (isDegreeLimited(after)) continue;
    const ending = findPredicate(after);
    if (ending && negative.test(ending)) { negated = true; standaloneNegative ||= negative.test(after.replace(/^(?:は|が|も|を|の)\s*/, '')); }
    else positive = true;
  }
  return { positive, negated, standaloneNegative };
}

function availableModels({ roles, library = LIBRARY, resolveModel = getModelDefault } = {}) {
  return Object.entries(library).flatMap(([key, info]) => {
    const parsed = /^([a-z_]+)\/([1-9]\d*)$/.exec(key);
    if (!parsed || !info || typeof info.label !== 'string' || roles && !roles.includes(parsed[1])) return [];
    const role = parsed[1], variant = Number(parsed[2]), model = resolveModel(role, variant);
    if (!model || !Array.isArray(model.size) || model.size.length !== 3 || !model.size.every(v => Number.isFinite(v) && v > 0)) return [];
    return [{ key, info, role, variant, size: [...model.size], family: info.family || key }];
  });
}

function mentionsIn(request, available, includeKeys = false) {
  const matches = [], excluded = new Set(), descriptive = new Set();
  const protectedNames = available.flatMap(entry => [entry.info.label, ...(entry.info.aliases || [])]).filter(name => /なし|無し|ない|無い/.test(name)).map(normalize);
  const names = [...new Set(available.flatMap(entry => [entry.info.label, ...(entry.info.aliases || [])]).filter(name => typeof name === 'string' && name.length > 1).map(normalize))].sort((a, b) => b.length - a.length);
  let base = 0;
  for (const clause of normalize(request).split(/[。！？!?;\n]/)) {
    const mentions = [];
    for (const entry of available) for (const term of new Set([entry.info.label, ...(Array.isArray(entry.info.aliases) ? entry.info.aliases : []), ...(includeKeys ? [entry.key] : [])].filter(value => typeof value === 'string' && value).map(normalize))) {
      for (let start = clause.indexOf(term); start >= 0; start = clause.indexOf(term, start + Math.max(1, term.length))) {
        const end = start + term.length, after = clause.slice(end);
        if (/^[a-z0-9 _/-]+$/.test(term) && (/[a-z0-9_]/.test(clause[start - 1] || '') || /^[a-z0-9_]/.test(after))) continue;
        if (term.length === 1 && after && !/^[をはがにのとや、,\s]/.test(after)) continue;
        if (!namesThingNotMaterial(clause, start, term)) continue;
        const ending = findPredicate(after, protectedNames, names);
        mentions.push({ entry, term, start, end, exactLabel: term === normalize(entry.info.label), exactKey: term === entry.key, negated: !!ending && negative.test(ending), descriptiveOnly: /^(?:用|向け|風|型)/.test(after) });
      }
    }
    // Resolve contained nouns before negation: excluding 事務椅子 must not
    // exclude every other model with the shorter alias 椅子.
    for (const mention of mentions) {
      if (mentions.some(other => other.start <= mention.start && other.end >= mention.end && other.term.length > mention.term.length)) continue;
      if (mention.negated) excluded.add(mention.entry.key);
      else if (mention.descriptiveOnly) descriptive.add(mention.entry.key);
      else matches.push({ ...mention, position: base + mention.start });
    }
    base += clause.length + 1;
  }
  return { matches, excluded, descriptive };
}

// Prioritize literal request mentions without replacing the full catalogue or
// declaring new requirements. Theme labels alone never imply a fixed furniture set.
function asksForTextureDetail(request){
  return String(request||'').split(/[。！？!?\n]/).some(c=>/テクスチャ|樹皮|葉脈/.test(c)&&!/テクスチャ[^、,]{0,8}(?:不要|なし|使わない|必要ない)|樹皮[^、,]{0,8}(?:不要|なし)/.test(c));
}
const textured=(entry,wanted)=>wanted&&entry.info.imagesEmbedded>0?1:0;

export function selectModelCandidates(request, { roles, library = LIBRARY, resolveModel = getModelDefault, maxFamilies = 8, maxModelsPerFamily = 4 } = {}) {
  if (typeof request !== 'string' || !request.trim() || !Number.isInteger(maxFamilies) || maxFamilies < 1 || !Number.isInteger(maxModelsPerFamily) || maxModelsPerFamily < 1) return [];
  const wantTexture=asksForTextureDetail(request);
  const available = availableModels({ roles, library, resolveModel }), { matches, excluded } = mentionsIn(request, available);
  const groups = new Map();
  for (const m of matches) {
    if (!groups.has(m.entry.family)) groups.set(m.entry.family, { family: m.entry.family, position: m.position, terms: new Set(), preferred: new Map() });
    const group = groups.get(m.entry.family);
    group.position = Math.min(group.position, m.position); group.terms.add(m.term);
    group.preferred.set(m.entry.key, Math.max(group.preferred.get(m.entry.key) || 0, (m.exactLabel ? 100 : 0) + m.term.length));
  }
  return [...groups.values()].sort((a, b) => a.position - b.position).slice(0, maxFamilies).map(group => ({
    family: group.family, matchedTerms: [...group.terms],
    candidates: available.filter(entry => entry.family === group.family && (!excluded.has(entry.key) || group.preferred.has(entry.key))).sort((a, b) => (group.preferred.get(b.key) || 0) - (group.preferred.get(a.key) || 0) || textured(b,wantTexture)-textured(a,wantTexture) || a.key.localeCompare(b.key, 'en', { numeric: true })).slice(0, maxModelsPerFamily).map(entry => ({
      role: entry.role, variant: entry.variant, label: entry.info.label, description: entry.info.description || '', category: entry.info.category || '', size: entry.size.map(v => +v.toFixed(3)),
      directlyMentioned: group.preferred.has(entry.key), hasSupportSurface: !!entry.info.supportTriangles?.length,
    })),
  }));
}

const stopWords = new Set(['ある', 'いる', 'する', 'できる', 'なる', 'ない', 'なし', 'しない', 'では', 'なく', 'から', 'まで', 'ため', 'よう', 'もの', 'こと', '今回', 'この', 'その', '指定', '配置', 'モデル', '使用', '生成', '空間', '実際', '候補', '素材', 'サイズ', '部分', '細部', '形状', '用途', '設定', '範囲', '保持', '対応', '不要', '作る', '置く', '置き', '載せる', '載せた']);
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
// A spoken request is cut into pieces such as にし (にして), した, って, られる, 見える, 長い, 2m. They are endings, particles and quantities,
// and they occur in many descriptions (見える, 長い), so each one pulled in a few unrelated models and, being "evidence", kept the
// diverse sample out. Only a word that holds a kanji or katakana and does not end in an okurigana, or a latin word, names a thing.
const meaningful = word => /^[a-z][a-z0-9_-]+$/.test(word) || /[\p{Script=Han}\p{Script=Katakana}]/u.test(word) && !/\p{Script=Hiragana}$/u.test(word);
function words(text, positiveOnly = false) {
  const normalized = normalize(text);
  const tokens = segmenter ? [...segmenter.segment(normalized)].filter(part => part.isWordLike).map(part => part.segment) : normalized.match(/[\p{L}\p{N}_-]{2,}/gu) || [];
  return new Set(tokens.filter(word => word.length >= 2 && meaningful(word) && !stopWords.has(word) && (!positiveOnly || literalStatus(text, word).positive)));
}

// Roles the request names in plain words (塔, 橋, 池). A model rarely carries the bare word, so without this 「遠くに見える塔」 met no tower.
// Only a whole word counts (木箱 is not 木) and only when it is not refused. It is a weak lead, below any tag or word the model shares.
function rolesNamed(request) {
  const normalized = normalize(request);
  const tokens = segmenter ? [...segmenter.segment(normalized)].filter(part => part.isWordLike).map(part => part.segment) : normalized.match(/[\p{L}\p{N}_-]+/gu) || [];
  const named = new Map();
  for (const [role, source] of Object.entries(SUBJECT_WORDS)) {
    const exact = new RegExp('^(?:' + source + ')$', 'i');
    const hit = tokens.find(token => exact.test(token) && literalStatus(request, token).positive);
    if (hit) named.set(role, hit);
  }
  return named;
}
function hash(text) {
  let result = 2166136261;
  for (const char of text) { result ^= char.codePointAt(0); result = Math.imul(result, 16777619); }
  return result >>> 0;
}
const modelRecord = (entry, reason, matchedTerms) => ({ key: entry.key, role: entry.role, variant: entry.variant, label: entry.info.label, description: entry.info.description || '', family: entry.family, category: entry.info.category || '', pack: entry.info.pack || entry.role, size: entry.size.map(v => +v.toFixed(3)), hasSupportSurface: !!entry.info.supportTriangles?.length, reason, matchedTerms });

// Bounded request-aware catalogue for prompts. Explicit model names are kept
// even above the budget. Unknown requests get a diverse, deterministic sample;
// none of these candidates create objects or requirements by themselves.
// Concepts named by the caller (the reading step of the AI, which knows words no table lists) invoke at full strength, unless the request bans them.
function withNamedConcepts(found, ids) {
  for (const id of Array.isArray(ids) ? ids : []) if (conceptById(id) && !found.excluded.has(id)) found.invoked.set(id, Math.max(found.invoked.get(id) || 0, 1));
  return found;
}

export function selectModelContext(request, { theme = '', roles, maxModels = 24, library = LIBRARY, resolveModel = getModelDefault, feeling = true, feelings = [] } = {}) {
  const available = availableModels({ roles, library, resolveModel });
  const wantTexture=asksForTextureDetail(request);
  const { matches, excluded, descriptive } = mentionsIn(typeof request === 'string' ? request : '', available, true);
  const positive = new Set(matches.map(match => match.entry.key));
  const tagsOf = entry => (Array.isArray(entry.info.tags) ? entry.info.tags : []).filter(tag => typeof tag === 'string' && tag.trim()).map(normalize);
  const tags = new Set(available.flatMap(tagsOf)), requestTags = new Set(), themeTags = new Set(), excludedTags = new Set();
  for (const tag of tags) {
    const requestState = literalStatus(request, tag);
    if (requestState.positive) requestTags.add(tag);
    else if (requestState.standaloneNegative) excludedTags.add(tag);
    if (!requestState.standaloneNegative && literalStatus(theme, tag).positive) themeTags.add(tag);
  }
  const excludedByTag = new Set(available.filter(entry => tagsOf(entry).some(tag => excludedTags.has(tag))).map(entry => entry.key));
  // A feeling the request names (和風, メタリック, 公園にあるような, 調理器具) reaches the models that have it even when no tag uses that word; one it bans
  // (SF設備は不要) drops the models that clearly belong to it, unless one of them is named outright.
  const requestConcepts = feeling ? withNamedConcepts(conceptsInText(request), feelings) : {invoked: new Map(), excluded: new Set()}, themeConcepts = feeling ? conceptsInText(typeof theme === 'string' ? theme : '') : {invoked: new Map(), excluded: new Set()};
  const excludedByConcept = new Set(requestConcepts.excluded.size ? available.filter(entry => { const grades = conceptStrengths(entry.info); return [...requestConcepts.excluded].some(id => conceptById(id)?.axis !== 'material' && !conceptById(id)?.soft && (grades.get(id) || 0) >= 2); }).map(entry => entry.key) : []);
  const conflictingKeys = available.filter(entry => positive.has(entry.key) && (excluded.has(entry.key) || excludedByTag.has(entry.key))).map(entry => entry.key);
  const eligibleAll = available.filter(entry => positive.has(entry.key) || !excluded.has(entry.key) && !descriptive.has(entry.key) && !excludedByTag.has(entry.key) && !excludedByConcept.has(entry.key));
  // A legacy model (the old bookcase, drawn dark) is offered only when no current model of its kind fits the request.
  const eligible = eligibleAll.filter(entry => entry.info.pack !== 'legacy' || !eligibleAll.some(other => other.info.pack !== 'legacy' && other.info.category === entry.info.category && (positive.has(other.key) || !positive.has(entry.key))));
  const selected = new Map(), direct = new Map(), families = new Map();
  for (const match of matches) {
    if (!direct.has(match.entry.key)) direct.set(match.entry.key, []);
    direct.get(match.entry.key).push(match);
    if (!families.has(match.entry.family)) families.set(match.entry.family, []);
    families.get(match.entry.family).push(match);
  }
  const add = (entry, reason, terms = []) => { if (!selected.has(entry.key)) selected.set(entry.key, modelRecord(entry, reason, [...new Set(terms)])); };
  // Exact labels/IDs and unambiguous aliases cannot disappear due to a small cap.
  for (const match of matches) {
    const owners = new Set(matches.filter(other => other.position === match.position && other.term === match.term).map(other => other.entry.key));
    if (match.exactLabel || match.exactKey || owners.size === 1) add(match.entry, 'explicit', [match.term]);
  }
  // A generic family noun (椅子) still retains at least one corresponding model.
  for (const familyMatches of families.values()) if (!familyMatches.some(match => selected.has(match.entry.key))) {
    const best = [...familyMatches].sort((a, b) => b.term.length - a.term.length || textured(b.entry,wantTexture)-textured(a.entry,wantTexture) || a.entry.key.localeCompare(b.entry.key, 'en', { numeric: true }))[0];
    add(best.entry, 'requested-family', familyMatches.map(match => match.term));
  }
  const explicitKeys = [...selected.keys()];
  const budget = Number.isInteger(maxModels) && maxModels > 0 ? maxModels : 24;
  const requestWords = words(request, true), themeWords = words(theme, true), namedRoles = rolesNamed(typeof request === 'string' ? request : ''), seed = normalize(`${request} ${theme}`);
  const scored = eligible.map(entry => {
    const metadata = words([entry.info.label, ...(Array.isArray(entry.info.aliases) ? entry.info.aliases : []), entry.info.description, entry.family, entry.info.category, entry.info.pack, ...tagsOf(entry)].filter(Boolean).join(' '));
    const relevantWords = [...metadata].filter(word => requestWords.has(word));
    const themeMatches = [...metadata].filter(word => themeWords.has(word));
    const matchedTags = tagsOf(entry).filter(tag => requestTags.has(tag) || themeTags.has(tag));
    const familyTerms = (families.get(entry.family) || []).map(match => match.term);
    const grades = conceptStrengths(entry.info), feelTerms = [];
    let feelScore = 0, impliedScore = 0;
    for (const [id, weight] of requestConcepts.invoked) { const grade = grades.get(id) || 0; if (grade) { if (weight < 1) impliedScore += grade * 25 * weight; else feelScore += grade * 25 * weight; feelTerms.push(conceptById(id).label); } }
    for (const [id, weight] of themeConcepts.invoked) { const grade = grades.get(id) || 0; if (grade) { feelScore += grade * 8 * weight; feelTerms.push(conceptById(id).label); } }
    const roleWord = namedRoles.get(entry.role), roleScore = roleWord ? 12 + (hash(`${seed}|${entry.key}`) % 1000) / 1000 : 0;
    const score = (direct.has(entry.key) ? 10000 : 0) + (familyTerms.length ? 1000+textured(entry,wantTexture)*200 : 0) + matchedTags.length * 30 + relevantWords.length * 20 + themeMatches.length * 5 + feelScore + roleScore;
    return { entry, score, impliedScore, terms: [...new Set([...matchedTags, ...relevantWords, ...themeMatches, ...familyTerms, ...feelTerms, ...(roleWord ? [roleWord] : [])])] };
  });
  // A mood (静か, にぎやか) only names what usually goes with it: it breaks ties among models the request already brings in, and leads
  // the choice only when nothing else in the request does (a theme or a named thing keeps the world it set).
  const anchored = scored.some(item => item.score > 0);
  for (const item of scored) if (item.impliedScore && (anchored ? item.score > 0 : true)) item.score += item.impliedScore;
  const relevant = scored.filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.entry.key.localeCompare(b.entry.key, 'en', { numeric: true }));
  for (const item of relevant) if (selected.size < budget) add(item.entry, direct.has(item.entry.key) ? 'direct-alternative' : 'related', item.terms);
  const fallback = relevant.length === 0;
  if (fallback) {
    const pool = [...eligible], seed = normalize(`${request} ${theme}`);
    const count = (field, value) => [...selected.values()].filter(model => model[field] === value).length;
    while (selected.size < budget && pool.length) {
      pool.sort((a, b) => count('pack', a.info.pack || a.role) - count('pack', b.info.pack || b.role) || count('category', a.info.category || '') - count('category', b.info.category || '') || count('family', a.family) - count('family', b.family) || hash(`${seed}|${a.key}`) - hash(`${seed}|${b.key}`) || a.key.localeCompare(b.key, 'en', { numeric: true }));
      add(pool.shift(), 'diverse-fallback');
    }
  }
  const omittedKeys = eligible.filter(entry => !selected.has(entry.key)).map(entry => entry.key);
  const excludedKeys = available.filter(entry => !positive.has(entry.key) && (excluded.has(entry.key) || descriptive.has(entry.key) || excludedByTag.has(entry.key) || excludedByConcept.has(entry.key))).map(entry => entry.key);
  return { models: [...selected.values()], totalAvailable: available.length, eligibleCount: eligible.length, selectedCount: selected.size, omittedCount: omittedKeys.length, omittedKeys, excludedCount: excludedKeys.length, excludedKeys, explicitKeys, conflictingKeys, selectionMode: fallback ? 'diverse-fallback' : 'request-related', maxModels: budget, overBudget: selected.size > budget };
}

export function buildSelectedModelContext(request, options = {}) {
  const selection = selectModelContext(request, options);
  if (!selection.models.length) return '';
  return `【今回の要求に応じた実モデル候補】
${JSON.stringify({ totalAvailable: selection.totalAvailable, eligibleCount: selection.eligibleCount, selectedCount: selection.selectedCount, omittedCount: selection.omittedCount, excludedCount: selection.excludedCount, selectionMode: selection.selectionMode, overBudget: selection.overBudget, conflictingKeys: selection.conflictingKeys, models: selection.models })}
候補は完成配置や必須個数ではない。explicitは本文で直接名指しされた候補、requested-familyは一般名に対応する候補、relatedは用途等が近い候補、diverse-fallbackは要求との直接一致が見つからないため偏りを抑えて表示した候補。候補を全て置く必要はなく、元の指示・禁止・数量・縮尺を優先する。省略されたモデルが不可能になったという意味ではない。複雑な否定や指示の矛盾は元の文章で確認する。登録モデルはmaterial=0、surfaceなしで形と元の材質を利用し、名前だけ変えて別の物の代用にしない。天板へ置く物はhasSupportSurfaceの支持モデルと実寸の幅・奥行を照合する。街灯・灯籠・ランプなどの照明器具の見た目が要るときは、モデルを持たない淡い箱になるlight役ではなく、候補にあるpropの街灯・石灯籠・ランプを選ぶ（light役は光源の位置を示す用途）。`;
}

export function buildModelSelectionContext(request, options = {}) {
  const groups = selectModelCandidates(request, options);
  if (!groups.length) return '';
  const records = groups.map(group => ({ matchedTerms: group.matchedTerms, candidates: group.candidates }));
  return `【本文で言及された実モデルの優先候補】
${JSON.stringify(records)}
これは全カタログに追加する選択用データで、個数・配置・必須家具を発明する規則ではない。直接一致した名前を先に検討し、同familyの別モデルは形と用途と実寸の違いから選ぶ。名前を付け替えて別の形の代用にしない。sizeは実寸mで、希望の大きさへモデルを勝手に伸縮させない。
卓上用モデルを使う場合は、指示にある机・テーブル等のhasSupportSurface=trueの実モデルと、その天板へ収まる幅・奥行を確認する。支持家具を要求されていない場合に、この候補一覧だけを理由に追加しない。机上の物を床へ落として達成と説明しない。モデルが細部を備えていれば、同じ脚・天板・操作面を別の箱で重複させない。`;
}
