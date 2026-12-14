// (2026-12-14, ch.79) Rebuilds the scoring input on the server so only short pieces of free text survive.
// Scoring answers are free text; without this a signed-in user could hide a question in the scene or
// rationale and use the owner's key as a general AI. Runs in a Worker (~10 ms CPU): one walk, no imports.

export const REVIEW_MODES = ['free', 'combat', 'platforming'];

// (2026-12-14, ch.79) Literal copy of the keys serializeSceneForAI can emit; tests/reviewClean.test.mjs guards it.
export const SCENE_KEYS = [
  'id', 'name', 'type', 'role', 'pos', 'size', 'rot', 'points', 'color', 'color2', 'color3', 'variant', 'material', 'profile',
  'surface', 'attachment', 'facingTargetId', 'placements', 'terrainProfile', 'riverProfile', 'modelDimensions', 'modelGrounding', 'buildingPlacement',
];

const SCENE_KEY_SET = new Set(SCENE_KEYS);
const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
const MAX_OBJECTS = 2000;
const MAX_DEPTH = 4;
const MAX_ARRAY = 4096;
const NAME_CHARS = 20;
const SCENE_STRING_CHARS = 32;
const RATIONALE_STRING_CHARS = 120;
const RATIONALE_TOTAL_CHARS = 4000;
const ID_CHARS = 36; // copied objects get crypto.randomUUID ids
const ID_KEYS = new Set(['id', 'facingTargetId']);
const MAX_NESTED_KEYS = 32;
// (2026-12-14, ch.79) A top-level id/facingTargetId whose direct value is an exact UUID (copied objects) carries no
// usable text: kept whole, not counted in the budget. Applies to that direct string only, never to a subtree.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// (2026-12-14, ch.79, final fix) A top-level id/facingTargetId whose direct value has the exact shape the generator gives
// (src/diorama stage.js, contents.js, backdrops.js, generate.js cover/fix, editing.js add, userModels.js model, join.js
// j<n>_ prefix, sightlines.js dio_cover_<stamp>_<n>): only its stem (the id without its trailing number, e.g.
// 'dio_k3x9a_') is counted, once per distinct stem, so the hundreds of ids of a whole town cost a few characters while
// words hidden in the short segments still cost budget. Measured on 181 generated stages (20 sentences x fps/free/athletic
// x seeds 1-3, plus 4 joined stages): every id has one of these shapes. Short lowercase/digit segments only.
const GENERATED_ID_PATTERNS = [
  /^(j\d_)?dio_[a-z0-9]{1,10}_((cover|contents|backdrop)\d{1,4}|((fix|add|model)\d{1,4}_)?\d{1,5})$/,
  /^dio_cover_[a-z0-9]{1,10}_\d{1,4}$/,
];
const generatedIdStem = (id) => (GENERATED_ID_PATTERNS.some((p) => p.test(id)) ? id.replace(/\d+$/, '') : null);
// (2026-12-14, ch.79) Budget of DISTINCT string characters (string values + nested object keys, counted once per
// distinct value; top-level SCENE_KEYS names are free) across one cleaned scene. Stops a question being smuggled
// in as thousands of short pieces. First measured at 3500 (1.5 x 2253, 巨大な城下町 athletic, 105 objects); the final
// review found whole-town / whole-island stages blanked (their ids alone were 5-8k chars). Measured again (final fix)
// with serializeSceneForAI on generateDiorama, generated ids counted by stem as above, 181 stages: largest 6593
// (大きな町まるごと fps 2, 659 objects), then 6586 (同 fps 3), 5075 (同 athletic 1), 5007 (大きな島をまるごと探検
// athletic 1), 4946 (同 free 1); 町をまるごと歩ける up to 3834; every other sentence <= 896 (巨大な城下町 athletic 1).
// Budget = about 1.5 x 6593, rounded.
export const SCENE_TEXT_BUDGET = 10000;

// Cuts by code points so a surrogate pair is never split.
function cutChars(s, max) {
  if (s.length <= max) return s; // UTF-16 length <= max means code points <= max
  return [...s].slice(0, max).join('');
}

const DROP = Symbol('drop');

// depth: 1 for a value directly under a top-level key; a container deeper than MAX_DEPTH is dropped.
// ctx = { maxString, seen: Set|null, left: remaining distinct chars } (seen null = no distinct budget).
function cleanValue(value, depth, ctx) {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const cut = cutChars(value, ctx.maxString);
    return spend(cut, ctx) ? cut : '';
  }
  if (typeof value !== 'object' || depth > MAX_DEPTH) return DROP;
  if (Array.isArray(value)) {
    const out = [];
    const n = Math.min(value.length, MAX_ARRAY);
    for (let i = 0; i < n; i++) {
      const v = cleanValue(value[i], depth + 1, ctx);
      if (v !== DROP) out.push(v);
    }
    return out;
  }
  const out = {};
  let kept = 0;
  for (const key of Object.keys(value)) {
    if (kept >= MAX_NESTED_KEYS) break;
    if (key === '__proto__' || !KEY_PATTERN.test(key)) continue;
    if (!spend(key, ctx)) continue;
    const v = cleanValue(value[key], depth + 1, ctx);
    if (v === DROP) continue;
    out[key] = v;
    kept++;
  }
  return out;
}

// True if the string may stay: already seen, or new and still within the distinct budget.
function spend(s, ctx) {
  if (!ctx.seen || s === '' || ctx.seen.has(s)) return true;
  const n = [...s].length;
  if (n > ctx.left) return false;
  ctx.left -= n;
  ctx.seen.add(s);
  return true;
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function cleanScene(text) {
  if (typeof text !== 'string') return { error: 'bad_request' };
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { error: 'bad_request' }; }
  if (!Array.isArray(parsed)) return { error: 'bad_request' };
  if (parsed.length > MAX_OBJECTS) return { error: 'too_big' };
  const out = [];
  const ctx = { maxString: SCENE_STRING_CHARS, seen: new Set(), left: SCENE_TEXT_BUDGET };
  for (const item of parsed) {
    if (!isPlainObject(item)) return { error: 'bad_request' };
    const clean = {};
    for (const key of Object.keys(item)) {
      if (!SCENE_KEY_SET.has(key)) continue;
      if (ID_KEYS.has(key) && typeof item[key] === 'string') {
        const cut = cutChars(item[key], ID_CHARS);
        const stem = generatedIdStem(cut);
        clean[key] = UUID_PATTERN.test(cut) || (stem !== null ? spend(stem, ctx) : spend(cut, ctx)) ? cut : '';
        continue;
      }
      ctx.maxString = key === 'name' ? NAME_CHARS : SCENE_STRING_CHARS;
      const v = cleanValue(item[key], 1, ctx);
      if (v !== DROP) clean[key] = v;
    }
    out.push(clean);
  }
  return { json: JSON.stringify(out) };
}

export function cleanRationale(value) {
  if (!isPlainObject(value)) return { error: 'bad_request' };
  const out = {};
  let total = 2; // "{}"
  let count = 0;
  for (const key of Object.keys(value)) {
    if (key === '__proto__' || !KEY_PATTERN.test(key)) continue;
    const v = cleanValue(value[key], 1, { maxString: RATIONALE_STRING_CHARS, seen: null, left: 0 });
    if (v === DROP) continue;
    // key + ':' + value, plus a ',' between entries
    const added = JSON.stringify(key).length + 1 + JSON.stringify(v).length + (count ? 1 : 0);
    if (total + added > RATIONALE_TOTAL_CHARS) continue; // (2026-12-14, ch.79) one big key does not drop the small ones after it
    total += added;
    count++;
    out[key] = v;
  }
  return { json: JSON.stringify(out) };
}
