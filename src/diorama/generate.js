// One sentence -> a finished diorama stage.
//   request -> reading (AI blueprint or local reading) -> mode plan on a tile map -> kit geometry
//   -> playability check -> automatic repair (stairs where something is cut off) -> report with numbers.
import { BUILDING_KIND_NAMES } from './buildingRules.js';
import { createRng, hashString } from './rng.js';
import { resolveTheme, THEMES } from './themes.js';
import { interpretRequest, MODE_LABELS, houseView, houseWords, houseInside, houseTitle, buildingTitle, buildingInsideFps } from './interpret.js';
import { createStage, stageToObjects } from './stage.js';
import { analyzeStage } from './validate.js';
import { Kit, stairs, shade } from './kit.js';
import { LAYOUTS, layoutIds } from './layouts.js';
import { analyzeSightlines, proposeCover } from './sightlines.js';
import { requirementsFor, judgeFidelity } from './fidelity.js';
import { finishPieceNames } from './pieceNames.js';
import { extractLayoutLocal } from './requirements.js';
import { placesIn, PLACE_LANDMARKS } from './placeWords.js';
import { resolveTuning, tuningAsked, canTune } from './tuning.js';
import { extractContentsLocal, placeContents, interiorFor, completeContents } from './contents.js';
import { stageGates } from './gates.js';
import { playAsked, playLayout, mechanicsReport } from './mechanics.js';
import { MODULES, COURSE_SHAPES } from './plans/course.js';
import { SECTION_KINDS } from './plans/assembledCourse.js';
import { backdropsAsked, buildBackdrops } from './backdrops.js';
import { skeletonFor, layoutAsked, shapeName, typeSkeleton, TYPE_SKELETONS } from './skeleton.js';
import { clearStartLook } from './startView.js';
import { townWanted, townTitle, readTownLocal, islandAlone } from './town.js';
import { stageFloor, skeletonSignature, skeletonSimilarity, SAME_SKELETON } from './skeletonMeasure.js';
import { effectivePlan, registerPlanBuilder } from './planPatch.js';
import { flowAsked, buildFlow } from './flow.js';
import { verticalView, verticalAsked } from './vertical.js';
import { dressOutdoor } from './outdoorScenery.js';
import { addPlayAreas } from './playAreas.js';
import {outdoorOrder} from './outdoorOrder.js';
import { wantsUnderwater } from './underwaterCatalog.js';
import { generateUnderwater } from './plans/underwater.js';
import { wantsCourseWater, waterNamedCourse, courseWaterAllowed, courseWaterTheme } from './courseWaterIntent.js';

for(const [mode,layouts] of Object.entries(LAYOUTS))for(const [id,d] of Object.entries(layouts))if(d.variety)TYPE_SKELETONS[mode][id]={shapes:[d.shape],areas:d.roles.map(role=>({role,size:'medium',height:'level',at:'any'}))};

// the types made of rooms, per mode: rooms asked for with no type chosen pick this one
const ROOM_TYPES = { fps: 'indoor', free: 'mansion', athletic: 'rooms' };
const ROOM_LAYOUTS = new Set([...Object.values(ROOM_TYPES),'indoor_stairs']);
// (2026-11-24, docs chapter 49) the outside of one building (its roof, its garden, in by the front door): presses keep
// the type (another width, storeys and door: planGrounds vary), never a town round it
const OUTSIDE_LAYOUTS = new Set(['manor', 'campus', 'town']);
const HOUSE_LAYOUTS = new Set(['manor', 'mansion', 'indoor', 'rooms', 'indoor_stairs', 'tower']);
// what the request puts in the stage (contents.js): given directly, the AI's field, else the plain words. A saved AI
// reading from before the field existed (no `contents` key) is read with the plain words too.
export function contentsFor(request) {
  if (request.contents !== undefined) return request.contents;
  if (request.blueprint && 'contents' in request.blueprint) return completeContents(request.blueprint.contents || null, request.blueprint.requirements);
  return extractContentsLocal(request.text);
}

// (stage 6) the mirror on each press of 「別の配置で作る」: not plain alternation, so the 5th press is not the 1st again
const MIRROR_STEPS = [false, true, true, false, true];
// sizes tried for the asked centre piece (times the world's own landmark: across h, up v), largest first
export const CENTRE_SCALES = [{ h: 1.3, v: 1.6 }, { h: 1, v: 1.5 }, { h: 1, v: 1.25 }, { h: 1, v: 1 }];
const FACTORY_MODULES = ['conveyor', 'gears', 'spring', 'lift', 'blink', 'steps', 'climb', 'rings'];

// (2026-11-24, docs chapter 48) how much of the request a build kept: met items count 1, partly kept ones 0.5
export const fidelityScore = report => (report?.fidelity ? (report.fidelity.met || 0) + 0.5 * (report.fidelity.partial || 0) : 0);

// (2026-11-24, docs chapter 48) does the world's name fit the request as a headline (see generateOnce)

const CANAL_OWN = /運河|交易|ヴェネツィア|ベネチア|地中海|水路|空中|canal|venice/i;

export function worldFits({ text = '', themeId, themeWords = [], layoutId, forced = false, ai = false }) {

  if (forced) return true;

  const own = (THEMES[themeId]?.keywords || []).some(w => w.length >= 2 && text.includes(w)) || (!!THEMES[themeId]?.name && text.includes(THEMES[themeId].name));

  if ((ROOM_LAYOUTS.has(layoutId) || OUTSIDE_LAYOUTS.has(layoutId)) && !own && !(themeWords.length && !ai)) return false;

  if (themeId === 'canal_city' && !CANAL_OWN.test(text)) return false;

  return true;

}

// (2026-12-10, docs chapter 71) does a Japanese sentence say a word of the world's name (森の隠れ里: 森 or 隠れ里, any two
// letters of a longer part: 水門施設 -> 水門・施設). A sentence with no Japanese letters keeps the world's name.
export function worldNameSaid(text = '', name = '') {
  const t = String(text || '');
  if (!/[぀-ヿ一-鿿]/.test(t) || !name) return true;
  return name.split(/[のと]/).filter(Boolean).some(p => p.length === 1 ? t.includes(p) : [...Array(p.length - 1).keys()].map(i => p.slice(i, i + 2)).filter(w => !/^[぀-ゟ]+$/.test(w)).some(w => t.includes(w)));
}

// a short title from the sentence: up to the first particle that ends the place (「古いお屋敷の中を…」 -> 古いお屋敷)

export function sentenceTitle(text = '') {

  const t = String(text || '').trim();
  // (2026-12-10, docs chapter 72) a sentence that ends with the place itself after a comma (「氷の床を滑りながら進む、
  // 雪山のコース」): that place heads it, not the thing at the start (「氷の床」)
  // (and the order words a sentence starts with: 「まず港町を歩いて、…」 is headed 港町, not 「まず港町」)
  const tail = t.replace(/[。.!！]+$/, '').split('、').pop().trim();
  if (tail !== t && tail.length >= 3 && tail.length <= 16 && !/[をでにへはがやも]|から|まで|ながら/.test(tail) && /[一-鿿ァ-ヿ]$/.test(tail)) return tail;

  const body = t.replace(/^(まず|最初に|はじめに|初めに)、?/, '');
  if (body !== t && body.length >= 2) return sentenceTitle(body);
  let end = t.length;

  for (const p of ['の中', 'で、', 'で', 'を', '、', '。', 'から', 'へ', 'に']) { const i = t.indexOf(p, 2); if (i >= 2 && i < end) end = i; }

  let s = t.slice(0, end).trim();
  // (2026-12-10, docs chapter 72) a cut in the middle of a verb (「川を挟んで…」 -> 川を挟ん) keeps the sentence, its last
  // verb made a noun (川を挟んで撃ち合い); a direction at the start (「右側に高い塔がある町」) is not the place
  if (/[んっ]$/.test(s)) s = t.replace(/[。.!！]+$/, '').replace(/う$/, 'い');
  if (/^(右|左|手前|奥|北|南|東|西|真ん中|中央)(側|の方)?$/.test(s)) s = t.replace(/[。.!！]+$/, '');

  return (s.length >= 2 ? s : t).slice(0, 16);

}



// (2026-11-24, docs chapter 48) the courses whose subject is the climb (goal 6-31 m above the start, measured)

const CLIMB_TYPES = ['tower', 'spiral', 'zigzag', 'sky'];
// (2026-11-24, docs chapter 49) the least rise of each side of a climbing course when a climb is asked for (spiral 7
// sides, zigzag 8: the goal at least 7-8 m up; the tower keeps its own 2.2 m)
const CLIMB_MIN_SIDE = 1.0;
const climbAskedIn = (mode, text) => mode === 'athletic' && extractLayoutLocal(text || '').some(q => q.value === 'rise');




// (2026-11-24, docs chapter 48) a press of 「別の配置で作る」 keeps at least what the first build kept of the request
// (`keepMet`: the first build's fidelityScore, given by the editor and the tools with the first build's type
// `firstLayout`). A press that keeps less is built again: the next type in turn after the first build's type (a type
// carries its own places and things; never the first build's own type, which would look like the first build again),
// then the same press with the next seeds. A try is made only when the press can still end within PRESS_LIMIT_MS
// (judged by the time the press took so far and its first build's time), so a press is not slower than the slowest
// type. The best is kept (report.pressKept).
const PRESS_LIMIT_MS = 4500;
const PRESS_SKIP = new Set(['assembled', 'race', 'tiers', 'mansion', 'indoor', 'rooms', 'manor', 'campus']);
export function generateDiorama(request = {}) {
  const started = Date.now();
  const first = generateOnce(request);
  const pressed = (request.vary || 0) % 5;
  const target = Number(request.keepMet);
  if (!pressed || !Number.isFinite(target) || fidelityScore(first.report) >= target) return first;
  const mode = first.report.mode;
  let types = Object.keys(LAYOUTS[mode] || {}).filter(id => !LAYOUTS[mode][id].askOnly && !PRESS_SKIP.has(id));
  // (2026-11-24, docs chapter 49) a climb asked for (by the local reading or the AI's) is built again among the climbing
  // types only: never the side course or the descent
  if (climbAskedIn(mode, request.text)) types = CLIMB_TYPES.filter(id => types.includes(id));
  const from = types.indexOf(request.firstLayout);
  // (2026-11-24, docs chapter 49) the inside or the outside of one building keeps its type: only the next seeds
  const oneBuilding = ROOM_LAYOUTS.has(first.report.layout) || OUTSIDE_LAYOUTS.has(first.report.layout);
  const nextType = from >= 0 && !oneBuilding ? types[(from + pressed) % types.length] : null;
  const seedAt = k => (Number.isFinite(request.seed) ? { seed: (request.seed + k * 7919) % 2147483647 } : {});
  const tries = [...(nextType && nextType !== request.firstLayout && nextType !== first.report.layout ? [{ layout: nextType }] : []), { ...seedAt(1) }, { ...seedAt(2) }];
  const once = Date.now() - started;
  let firstSig = null;
  const looksLikeFirst = r => { if (!request.firstStage) return false; firstSig ||= skeletonSignature(stageFloor(request.firstStage)); return skeletonSimilarity(skeletonSignature(stageFloor(r)), firstSig) >= SAME_SKELETON; };
  let best = first, n = 0;
  for (const t of tries) {
    // (`pressLimitMs`: the tests check the choice itself without the clock)
    if (Date.now() - started + once > (request.pressLimitMs ?? PRESS_LIMIT_MS)) break;
    n++;
    const r = generateOnce({ ...request, ...t });
    // (only a build that passes every check and does not look like the first build: `firstStage`, its objects and plan,
    // measured only when a retry is made)
    if (r.report.checks.every(c => c.ok) && fidelityScore(r.report) > fidelityScore(best.report) && !looksLikeFirst(r)) best = r;
    if (fidelityScore(best.report) >= target) break;
  }
  best.report.pressKept = { target, tries: n, from: first.report.layout, score: fidelityScore(best.report) };
  return best;
}

function generateOnce(request = {}) {
  const started = Date.now();
  const reading = request.blueprint ? mergeBlueprint(interpretRequest(request.text, request), request.blueprint) : interpretRequest(request.text, request);
  if (reading.mode === 'athletic' && (wantsUnderwater(request.text) || String(request.layout||'').startsWith('underwater') || request.blueprint?.layout === 'underwater' && !wantsCourseWater(request.text))) {
    const r = generateUnderwater(request, reading);
    const {list,source}=requirementsFor(request,reading.mode);
    if(!list.some(q=>q.kind==='play'&&q.value==='dive'))list.push({kind:'play',value:'dive',quote:'全体を泳ぐ水中ステージ',source:'local'});
    list.push({kind:'place',value:`underwater_world:${r.report.underwater.world}`,quote:r.report.themeName,source:'local'}, {kind:'place',value:`underwater_shape:${r.report.underwater.shape}`,quote:r.report.layoutName,source:'local'});
    r.report.fidelity=judgeFidelity({requirements:list,source,objects:r.objects,report:r.report,analysis:{checks:r.report.checks},plan:r.plan});
    return r;
  }
  const seed = Number.isFinite(request.seed) ? request.seed : reading.seed;
  const surfaceWaterAsked = reading.mode === 'athletic' && wantsCourseWater(request.text);
  if (surfaceWaterAsked && !reading.reading?.themeForced) reading.themeId = courseWaterTheme(request.text, THEMES, reading.themeId);
  const namedWater = reading.mode === 'athletic' && courseWaterAllowed(request.text) && waterNamedCourse(LAYOUTS.athletic[request.layout || reading.layout]);
  if (namedWater && !surfaceWaterAsked && !reading.reading?.themeForced && !reading.reading?.themeWords?.length && !request.blueprint?.theme) {
    reading.themeId = courseWaterTheme(LAYOUTS.athletic[request.layout || reading.layout].name, THEMES, null);
  }
  const theme = resolveTheme(reading.themeId, reading.mood, request.blueprint?.palette);
  // (2026-11-26, docs chapter 51) a house in a course is the course's subject: the house (the manor piece) stands at its
  // centre on the first build and on every press, 「お屋敷」 as well as 「洋館」 (「お屋敷の屋根に登る」 lost the house and
  // its headline on a press: the toy factory's assembled course)
  const asked = contentsFor(request);
  const contents = reading.mode === 'athletic' && houseWords(request.text || '') && !asked?.centerpiece ? { ...(asked || {}), centerpiece: 'manor' } : asked;
  // the asked centre piece takes the world's own landmark's place in every type that has one
  // (`keepLandmark`: the asked piece in the type's own spot broke a check, so it is built again with the world's own
  // landmark and the asked piece goes elsewhere, see below)
  const overrode = !!contents?.centerpiece && !request.keepLandmark && theme.landmark !== contents.centerpiece;
  if (overrode) theme.landmark = contents.centerpiece;
  // the asked centre piece is built larger than the world's own landmark (kit.js landmark), so it reads as the scene's
  // subject in the overview (prominence.js); a size that breaks a check is tried smaller, down to the old size
  const centreScale = contents?.centerpiece ? (request.centreScale ?? CENTRE_SCALES[0]) : null;
  const centreBig = !!centreScale && (centreScale.h > 1 || centreScale.v > 1);
  if (centreBig) { theme.landmarkScale = centreScale; theme.landmarkScaleKind = contents.centerpiece; }
  const ids = layoutIds(reading.mode);
  const pickRng = createRng((seed ^ 0x51ed270b) >>> 0);
  // a course that goes down has no rising lava: an escape request without a type picks among the others
  const wantsEscape = reading.mode === 'athletic' && (request.escape ?? reading.escape);
  // the factory's four sections are fixed; obstacles it does not have need a course to fit into
  const askedModules = request.modules || reading.modules || [];
  // types that cannot carry rising lava or the obstacles asked for are left out of the choice
  // (2026-11-23, docs chapter 47) 「頂上を目指す」: a course that goes down is not drawn for a climb (requirements.js)
  const climbAsked = climbAskedIn(reading.mode, request.text);
  const fits = id => !LAYOUTS[reading.mode][id].askOnly && !(climbAsked && id === 'descent') && !(wantsEscape && LAYOUTS[reading.mode][id].noEscape) && (!LAYOUTS[reading.mode][id].modules || askedModules.every(m => LAYOUTS[reading.mode][id].modules.includes(m)));
  const pickable = (wantsEscape ? ids.filter(id => id !== 'descent') : ids).filter(fits);
  // a stage-2 world names the types that suit it (themes.js prefer): the random pick chooses among those
  // (a world's own askOnly type, the grassland's meadow, counts as pickable for that world)
  let preferred = (THEMES[reading.themeId]?.prefer?.[reading.mode] || []).filter(id => pickable.includes(id) || (THEMES[reading.themeId]?.askOnly && LAYOUTS[reading.mode][id]?.askOnly));
  if (!preferred.length) preferred.push(...pickable);
  // (stage 5) a size, length or play time asked for: among the types that can follow it (tuning.js canTune)
  const askedTuning = tuningAsked(request);
  const tunable = preferred.filter(id => canTune(reading.mode, id, askedTuning));
  if (tunable.length && tunable.length < preferred.length) preferred = tunable;
  // (2026-11-24, docs chapter 48) 「頂上を目指す」: the course is drawn among the types whose subject is the climb (the
  // tower, the spiral, the zigzag, the sky islands), not a level one whose goal is a step higher (the side course)
  const climbList = climbAsked ? CLIMB_TYPES.filter(id => pickable.includes(id)) : [];
  if (climbList.length) { const c = preferred.filter(id => climbList.includes(id)); preferred = c.length ? c : climbList; }
  // rooms asked for: the mode's room type, unless the user or the AI picked a type (a type from loose words such as
  // 「撃ち合い」 gives way)
  const roomType = contents?.rooms?.length && ROOM_TYPES[reading.mode];
  const aiPicked = !!(request.blueprint?.layout && LAYOUTS[reading.mode][request.blueprint.layout]);
  let layoutId = LAYOUTS[reading.mode][request.layout] ? request.layout : roomType && !aiPicked ? roomType : LAYOUTS[reading.mode][reading.layout] ? reading.layout : pickRng.pick(preferred);
  // A bamboo grove names an outdoor battlefield. A random indoor pick has no
  // room for its tall clumps; retain explicitly requested rooms and AI types.
  if(reading.mode==='fps'&&layoutId==='indoor'&&!request.layout&&!aiPicked&&!roomType&&!reading.layout&&contents?.scenery?.some(s=>s.item==='bamboo'))layoutId='woodland_branches';
  // rising lava needs a course that climbs: the descent is replaced unless the user picked it themselves
  if (wantsEscape && layoutId === 'descent' && request.layout !== 'descent') layoutId = pickRng.pick(pickable);
  if (reading.mode === 'athletic' && layoutId === 'factory' && !LAYOUTS.athletic[request.layout] && askedModules.some(m => !FACTORY_MODULES.includes(m)))
    layoutId = pickRng.pick(pickable.filter(id => id !== 'factory' && id !== 'tower'));
  // (2026-11-16, mechanics.js) a way of playing asked for (vehicles, a treasure to attack and defend, hiding) is carried
  // by its own type unless the user picked the type; a type that already carries it stays
  const play = playAsked(request);
  const playType = playLayout(reading.mode, play, layoutId, { forced: !!LAYOUTS[reading.mode][request.layout], text: request.text });
  if (playType && LAYOUTS[reading.mode][playType]) layoutId = playType;
  // (2026-12-09, docs chapter 69) places that go up and down (vertical.js): the words and the AI's `vertical` names only.
  // A cave or a passage asked by the AI alone (no words) is the cave type, unless the user picked a type or the sentence
  // is about a building (its basement is a floor under it)
  const verticalKinds = reading.mode === 'free' ? verticalAsked(request) : [];
  if (!LAYOUTS.free[request.layout] && reading.mode === 'free' && !['mansion', 'manor', 'campus', 'town'].includes(layoutId)) {
    if (verticalKinds.includes('cave') || verticalKinds.includes('tunnel')) layoutId = 'cave';
    else if (verticalKinds.includes('tower')) layoutId = 'mansion';
  }
  // (2026-11-18, docs chapter 44) a skeleton put together for the request (plans/assembled.js) when the request asks for
  // a layout (L字・中庭を囲む・三つの島…) or no type fits it (neither the AI nor the request's own words named one: the
  // type would only have been drawn at random); otherwise the type as before. The choice is kept in the report.
  let skeleton = skeletonFor(request, reading.mode);
  let build = chooseBuild({ request, reading, layoutId, skeleton, aiPicked, roomType, playType, play, contents, askedModules, wantsEscape, askedTuning });
  // A school requested with an automatic door needs its real corridors. The
  // bare word 学校 can otherwise choose an open field with no doorway to use.
  if(reading.mode==='fps'&&!request.layout&&!aiPicked&&/学校|校舎/.test(request.text||'')&&flowAsked(request,'fps').some(k=>['sequence','timed','pressure'].includes(k))){layoutId='indoor';build={kind:'type',why:'inside'};}
  if(reading.mode==='fps'&&!request.layout&&!aiPicked&&!roomType&&(!reading.layout||['assembled','threelane'].includes(reading.layout))&&flowAsked(request,'fps').includes('bridge')){layoutId='river';build={kind:'type',why:'bridge'};}
  // (2026-11-21, choice B) a request a type fits: the first build is the type; presses 1-4 of 「別の配置で作る」 build an
  // assembled skeleton carrying the type's character, press 5 the type again (requests carried by a type's own features
  // stay types, see chooseBuild). (2026-11-21, docs chapter 45) courses too, now that assembled courses carry the types'
  // obstacles and dressing
  const pressed = (request.vary || 0) % 5;
  // (2026-11-23, docs chapter 47) a request read as the inside of a building (a room type) stays inside on every press:
  // the type's own rooms are split afresh (planIndoor vary). Obstacles asked for (often by the AI alone: 「お菓子の国」 read
  // as the factory with belts and gears) no longer keep every press the same type: an assembled course carries them as
  // its preferred sections; rising lava, or obstacles an assembled course does not have, take the next fitting type.
  const typeNow = build.layout || layoutId;
  const carriable = new Set(Object.values(SECTION_KINDS).flat());
  if(pressed&&LAYOUTS[reading.mode][typeNow]?.final)build={kind:'type',why:'namedCourse',layout:typeNow};
  else if (pressed && build.kind === 'type' && (ROOM_LAYOUTS.has(typeNow) || OUTSIDE_LAYOUTS.has(typeNow))) build = { ...build, why: build.why, stayInside: true };
  // (2026-11-24, docs chapter 48) a climb asked for climbs on every press: the next climbing types in turn, then an
  // assembled course that rises
  else if (pressed && climbList.length && !LAYOUTS[reading.mode][request.layout] && (build.kind === 'type' || skeleton?.shape !== 'rise')) {
    // (from the first build's type, `firstLayout`, given by the editor and the tools; else this press's own draw)
    const base = climbList.includes(request.firstLayout) ? request.firstLayout : typeNow;
    const at = climbList.indexOf(base);
    const rest = at >= 0 ? [...climbList.slice(at + 1), ...climbList.slice(0, at)] : climbList;
    // (a request that asks for places or things, 「沈んだ神殿」, keeps the assembled course that carries them: only its
    // shape is the rising one)
    // (2026-11-24, docs chapter 49) the things the sentence itself asks for: an AI reading adds a centre piece and
    // scenery of its own (「溶岩の火山」 -> a forge and rocks), which every climbing type carries too
    const said = request.blueprint ? extractContentsLocal(request.text || '') : contents;
    const asksThings = !!(said?.centerpiece || said?.scenery?.length);
    // (2026-11-24, docs chapter 49) rising lava, or obstacles an assembled course does not carry, keep the climbing types
    // on every press (in turn again, this press's own layout of it), so the press keeps what the first build kept
    const typesOnly = wantsEscape || askedModules.some(m => m !== 'steps' && !carriable.has(m));
    if (!asksThings && rest.length && (typesOnly || (pressed <= rest.length && (at >= 0 || pressed < rest.length)))) build = { kind: 'type', why: 'pressClimb', layout: rest[(pressed - 1) % rest.length], from: typeNow };
    else if (LAYOUTS[reading.mode].assembled) { const t = typeSkeleton(reading.mode, typeNow, pressed); skeleton = { ...t, shape: 'rise', areas: [...t.areas, ...(skeleton?.areas || [])].slice(0, 6) }; build = { kind: 'assembled', why: 'pressClimb', from: typeNow }; }
  }
  else if (pressed && build.kind === 'type' && (build.why === 'words' || build.why === 'ai' || (build.why === 'modules' && !wantsEscape && askedModules.every(m => m === 'steps' || carriable.has(m)))) && LAYOUTS[reading.mode].assembled) {
    const from = build.layout || (aiPicked ? request.blueprint.layout : layoutId);
    if (!layoutAsked(skeleton)) { const t = typeSkeleton(reading.mode, from, pressed); skeleton = { ...t, areas: [...t.areas, ...(skeleton?.areas || [])].slice(0, 6) }; }
    build = { kind: 'assembled', why: 'press', from, ...(build.why === 'modules' ? { carries: askedModules.filter(m => m !== 'steps') } : {}) };
  } else if (pressed && build.kind === 'type' && build.why === 'modules') {
    // (not the race or the tiered course: they carry a way of playing of their own, and are the slowest to build)
    const list = pickable.filter(id => !ROOM_LAYOUTS.has(id) && id !== 'race' && id !== 'tiers');
    // (from the type the request or the AI named, not the one drawn for this press's seed: the steps stay in order)
    const base = (aiPicked && request.blueprint.layout) || reading.layout || typeNow;
    const at = Math.max(0, list.indexOf(base));
    if (list.length > 1) build = { kind: 'type', why: 'pressType', layout: list[(at + pressed) % list.length], from: typeNow };
  }
  // (2026-11-23, docs chapter 47) a layout only the AI read (skeleton.js soft): presses take the next shape of the type
  // the AI picked (or of any), keeping the AI's areas; the first build keeps the AI's shape
  if (pressed && build.kind === 'assembled' && (skeleton?.soft || skeleton?.softShape)) {
    const t = typeSkeleton(reading.mode, (aiPicked && request.blueprint.layout) || 'none', pressed);
    const shapes = (TYPE_SKELETONS[reading.mode]?.[(aiPicked && request.blueprint.layout) || 'none']?.shapes || ['auto', 'L', 'U', 'line']).filter(x => x !== skeleton.shape);
    const shape = t.shape !== skeleton.shape ? t.shape : shapes[(pressed - 1) % shapes.length];
    // (heights the AI gave for a climb or a descent belong to that shape: level on another one)
    const climb = s => s === 'rise' || s === 'fall';
    const areas = (skeleton.areas || []).map(a => (climb(skeleton.shape) && !climb(shape) ? { ...a, height: 'level' } : a));
    skeleton = { ...skeleton, shape, ...(skeleton.soft ? { count: undefined } : {}), areas: [...t.areas, ...areas].slice(0, 6), pressedFrom: skeleton.shape };
    build = { ...build, why: build.why === 'asked' ? 'press' : build.why, softShape: true };
  }
  if (pressed && build.kind === 'assembled' && skeleton?.source === 'ai' && skeleton.wordsAt) {
    const at = a => skeleton.wordsAt[a.role] || Object.entries(skeleton.wordsAt).find(([r]) => a.role.includes(r) || r.includes(a.role))?.[1] || 'any';
    skeleton = { ...skeleton, count: skeleton.wordsCount || undefined, areas: (skeleton.areas || []).map(a => ({ ...a, at: at(a) })) };
  }
  if (build.kind === 'assembled') layoutId = 'assembled';
  else if (build.layout) layoutId = build.layout;
  // (2026-12-07, docs chapter 62, A) a whole town or island (「町をまるごと」, the AI's `town` with whole): the town type on
  // every press (OUTSIDE_LAYOUTS keeps it), unless the user picked a type
  // (2026-12-22, docs chapter 92) one island as the place, in the free walk, read as the lake town only for its word 島 or
  // as the harbour for its lighthouse (「島の洞窟」 is still the cave): the island of chapter 66 (sea all round). Not when
  // the flow asks for a way back or a switch's bridge (近道・上から下へ・橋): a small island has no loop of ways and only
  // the sea to bridge, so those keep the lake town of chapter 73.
  const islandPlace = reading.mode === 'free' && islandAlone(request.text || '')
    && [null, undefined, 'lake', 'harbor'].includes(interpretRequest(request.text, { ...request, layout: undefined }).layout)
    && !flowAsked(request, 'free').some(k => ['shortcut', 'topdown', 'bridge'].includes(k));
  const townAsked = !LAYOUTS[reading.mode][request.layout] && !!(request.blueprint?.town?.whole || townWanted(request.text || '', { island: false }) || islandPlace);
  if (townAsked) { layoutId = 'town'; build = { kind: 'type', why: 'town', layout: 'town', ...(pressed ? { stayInside: true } : {}) }; }
  // A simple lakeside village needs the broad lake, even if an AI chose a generic field.
  if(reading.mode==='free'&&!request.layout&&!townAsked&&/湖|湖畔/.test(request.text||'')&&/村|町|街|集落/.test(request.text||'')){
    layoutId='lake';build={kind:'type',why:'lakeside',layout:'lake'};
  }
  if(reading.mode!=='athletic'&&!request.layout&&!request.blueprint?.layout&&outdoorOrder(request.text)){
    const explicit=Object.entries(LAYOUTS[reading.mode]).filter(([,d])=>d.outdoor&&d.words.some(w=>request.text.includes(w))).sort((a,b)=>Math.max(...b[1].words.filter(w=>request.text.includes(w)).map(w=>w.length))-Math.max(...a[1].words.filter(w=>request.text.includes(w)).map(w=>w.length)))[0]||Object.entries(LAYOUTS[reading.mode]).find(([id,d])=>d.outdoor&&THEMES[reading.themeId]?.prefer?.[reading.mode]?.includes(id));
    if(explicit){layoutId=explicit[0];build={kind:'type',why:'orderedPlaces',layout:layoutId};}
  }
  // the request-only course sections (falling chandeliers, ice, snowballs) asked for in the AI's requirements
  const playModules = (request.blueprint?.requirements || []).filter(r => r.kind === 'play' && MODULES[r.value]?.askOnly).map(r => r.value);
  const courseModules = playModules.length ? [...new Set([...(request.modules || reading.modules || []), ...playModules])] : request.modules || reading.modules;
  if (reading.mode === 'athletic' && courseModules?.includes('dive')) {
    // A stacked tower has other laps above its water, and non-course types do
    // not host sections. Retain compatible course outlines; otherwise use the
    // existing zigzag builder, with real land links and room for the tank.
    const shape = COURSE_SHAPES[layoutId];
    if (!shape || shape.tower || shape.race || shape.fork || shape.points.every((p, i) => !i || Math.hypot(p[0]-shape.points[i-1][0],p[1]-shape.points[i-1][1]) < 29)) layoutId = 'zigzag';
    build = { kind: 'type', why: 'modules', layout: layoutId };
  }
  const courseWater = reading.mode === 'athletic' && courseWaterAllowed(request.text) && (surfaceWaterAsked || waterNamedCourse(LAYOUTS.athletic[layoutId]));
  if (courseWater && !COURSE_SHAPES[layoutId] && layoutId !== 'assembled' && !LAYOUTS.athletic[layoutId]?.outdoor) {
    layoutId = 'zigzag';
    build = { kind: 'type', why: 'water', layout: layoutId };
  }
  const layout = LAYOUTS[reading.mode][layoutId];
  const stageId = (hashString(`${seed}|${reading.mode}|${layoutId}|${reading.themeId}|${request.text || ''}`) % 1e8).toString(36);
  // (2026-11-24, docs chapter 48) the world's name is the headline only when it fits the request: the inside of a
  // building whose world came from no word of the request, or the canal city read from 「港・町・街」 alone (a harbour,
  // a warehouse quarter), would say 「空中運河の交易都市」. Then the title is made from the sentence and the card leaves
  // the world's name out (its colours are still used).
  const themeFits = worldFits({ text: request.text || '', themeId: reading.themeId, themeWords: reading.reading?.themeWords || [], layoutId, forced: !!reading.reading?.themeForced, ai: !!request.blueprint?.theme });
  // (2026-11-26, docs chapter 50) a house sentence built as a house (its outside, its rooms, the shooter's rooms, the
  // course's rooms or its climb) is headed by the house (「森の中の古い洋館」「洋館の中」), not by the world's name
  const houseHead = !request.blueprint?.title && !reading.reading?.themeForced && (HOUSE_LAYOUTS.has(layoutId) || (reading.mode === 'athletic' && contents?.centerpiece === 'manor')) && houseWords(request.text || '') ? houseTitle(request.text || '', layoutId !== 'manor' && houseInside(request.text || '')) : null;
  // (2026-12-04, docs chapter 61 stage 5) any building walked or fought inside, or seen with its grounds (病院・お城・学校・
  // 旅館・駅 …), is headed by the building, and its card leaves the world's name out
  const buildingHead = !request.blueprint?.title && !reading.reading?.themeForced && (HOUSE_LAYOUTS.has(layoutId) || OUTSIDE_LAYOUTS.has(layoutId)) && layoutId !== 'tower' ? buildingTitle(request.text || '', !OUTSIDE_LAYOUTS.has(layoutId)) : null;
  // (2026-12-07, docs chapter 62) a town is headed by its named areas and the place (town.js townTitle)
  const townForm = layoutId === 'town' && !request.blueprint?.title ? (request.blueprint?.town?.areas?.length ? request.blueprint.town : readTownLocal(request.text || '')) : null;
  // (docs chapter 92: an island said alone and naming no areas keeps the sentence's own headline, 「南の島」, not 「島」)
  const townHead = townForm && !(islandPlace && !townForm.areas?.length) ? townTitle(townForm) : null;
  // (2026-12-09, docs chapter 69) a cave or a passage under ground is headed by the sentence (「鍾乳洞の奥」), not the world
  const caveHead = layoutId === 'cave' && !request.blueprint?.title ? sentenceTitle(request.text || '') : null;
  // (2026-12-10, docs chapter 71) the world's name heads the card only when the sentence says a word of that name:
  // 「湖のほとりの小さな村」 chose the forest village by 「村」 and was headed 「森の隠れ里」, 「廃工場で撃ち合う」 the canyon
  // dam by 「工場」 and was headed 「峡谷の水門施設」. Then the sentence's own words head it (the world's colours stay).
  const nameSaid = !themeFits || reading.reading?.themeForced || !!request.blueprint?.theme || worldNameSaid(request.text || '', theme.name);
  const title = request.blueprint?.title || townHead || buildingHead || houseHead || caveHead || (themeFits && nameSaid && layoutId !== 'town' ? theme.name : sentenceTitle(request.text || '') || theme.name);
  // the type's numbers (tuning.js): island size, course length, difficulty and play time from the request; knobs given
  // directly (request.tuning) win. Nothing asked for leaves every knob at its old value.
  const tuning = resolveTuning({ mode: reading.mode, layoutId, asked: tuningAsked(request), fixed: request.tuning || null });

  // the building's inside colours (contents.js interiorFor): only for a request that names rooms
  const interior = interiorFor(contents, request.text);
  const planContents = interior ? { ...contents, interior } : contents;
  // build; if a check still fails after the repair stairs, design the layout again (self-correction, up to 4 tries)
  // (2026-11-24, docs chapter 49) where a build's time goes (report.timings, ms): reading, building and checking, the
  // asked things, the world's own things and filling, the cover, the start view, the fidelity
  const timings = { read: Date.now() - started }; let lap = Date.now(); const tick = k => { const now = Date.now(); timings[k] = (timings[k] || 0) + now - lap; lap = now; };
  let best = null;
  // a larger centre piece gets one try per size (a redesign is for the old size only)
  // (an assembled skeleton gets two more layouts to try: each try is a new layout of the same skeleton)
  for (let attempt = 0; attempt < (centreBig ? 1 : request.maxAttempts || (layoutId === 'assembled' ? 6 : layoutId === 'town' ? 2 : 4)); attempt++) {
    const hazardousWater = /毒の沼|毒沼|毒液|毒性|汚染水|汚染された(?:池|川|湖|水)|酸の(?:池|川|湖)|強酸|toxic|poison|acid/i.test(request.text || '');
    const stage = createStage(theme, createRng(seed), { seed, variations: request.pieceVariation || {}, mode: reading.mode, hazardousWater });
    stage.courseWater = courseWater;
    const layoutRng = createRng((seed ^ 0x9e3779b9 ^ Math.imul(attempt, 0x2545f491)) >>> 0);
    // (stage 6) `request.vary`: the press of 「別の配置で作る」 (App.jsx); the mirror alternates with it and the plans step
    // their layout choices by it (rng.js pickVary). 0 or missing: exactly the old choices.
    const vary = request.vary || 0;
    // (2026-11-23) an assembled skeleton with an area asked on one side (「東に神社」) is not mirrored (east would become west)
    // (only sides the request asked, not a type's own default sides; the draw is made either way so the layout's random
    // stream is the same as before)
    const sided = layoutId === 'assembled' && skeleton?.source !== 'type' && (skeleton?.areas || []).some(a => a.at === 'left' || a.at === 'right');
    const variant = { mirror: request.variant?.mirror ?? (reading.mode !== 'fps' && layoutRng.chance(0.5) !== MIRROR_STEPS[vary % MIRROR_STEPS.length] && !sided), ...(request.variant || {}) };
    let plan = layout.plan(stage, { features: reading.features, variant, vary, attempt, rng: layoutRng, contents: planContents, play, text: request.text || '', ...(request.firstStage?.plan?.variant ? { first: request.firstStage.plan.variant } : {}), ...(request.classic ? { classic: true } : {}), ...(layoutId === 'assembled' ? { skeleton } : {}), ...(layoutId === 'town' ? { town: request.blueprint?.town || null } : {}), ...(verticalKinds.length ? { vertical: verticalKinds } : {}), course: { modules: courseModules, escape: request.escape ?? reading.escape, ...tuning.course, ...(climbAsked ? { minRise: CLIMB_MIN_SIDE } : {}), ...(play.includes('variety') ? { variety: true } : {}) } });
    dressOutdoor(stage,plan);
    if (variant.mirror) plan = mirrorStage(stage, plan);
    if (vary && TURN_STEPS[layoutId]?.[vary % 5] && !request.variant?.noTurn) { plan = turnStage(stage, plan); variant.turn = true; }
    if (tuning.spread !== 1) plan = spreadStage(stage, plan, tuning.spread, { lift: reading.mode === 'free' });
    plan.mode = reading.mode;
    if (courseWater) plan.courseWater = true;
    let objects = stageToObjects(stage, { stageId: stageId + (attempt ? 'r' + attempt : ''), title });
    // the ways of playing to check (mechanics.js): asked for, or carried by the pieces (falling things, ice)
    const dyn = objects.flatMap(o => o.diorama?.colliders || []);
    const mech = { vehicle: !!plan.vehiclePads?.length, vault: !!plan.vault, hide: play.includes('hide') || !!plan.hideSpots, dodge: dyn.some(c => c.tag === 'falling'), slide: dyn.some(c => c.slip), variety: reading.mode === 'athletic' && play.includes('variety') };
    if (Object.values(mech).some(Boolean)) plan.mechanics = mech;
    let analysis = analyzeStage(objects, plan);
    const repairs = [];
    // (2026-11-23, docs chapter 47) an assembled skeleton with redesigns left goes straight to the next layout: its repair
    // stairs took up to 6 s and no measured assembled build kept one (a redesign takes a fraction of a second)
    const maxTries = centreBig ? 1 : request.maxAttempts || (layoutId === 'assembled' ? 6 : 4);
    // (2026-12-07, docs chapter 62) a town is never patched with repair stairs: its search over every pair of nodes on
    // a 500 m town took minutes; a town that fails is laid out again
    const skipRepair = (layoutId === 'assembled' && attempt < maxTries - 1) || layoutId === 'town';
    for (let round = 0; round < 3 && analysis.unreachable.length && !skipRepair; round++) {
      const fix = repairReachability(objects, plan, analysis, theme, stageId, round);
      if (!fix) break;
      objects = [...objects, ...fix.objects];
      repairs.push(...fix.notes);
      analysis = analyzeStage(objects, plan);
    }
    const passed = analysis.checks.filter(c => c.ok).length;
    if (!best || passed > best.passed) best = { plan, objects, analysis, repairs, variant, attempt, passed };
    if (globalThis.process?.env?.DIO_DEBUG) console.log("attempt", attempt, plan.variant, analysis.checks.filter(c => !c.ok).map(c => c.id + ":" + c.detail));
    if (analysis.ok) break;
  }
  if (centreBig && !best.analysis.ok) return generateDiorama({ ...request, centreScale: CENTRE_SCALES[CENTRE_SCALES.findIndex(c => c.h === centreScale.h && c.v === centreScale.v) + 1] || CENTRE_SCALES[CENTRE_SCALES.length - 1] });
  if (overrode && !best.analysis.ok) return generateDiorama({ ...request, keepLandmark: true });
  tick('build');
  const { repairs, variant, attempt } = best;
  let {plan}=best;
  let { objects, analysis } = best;
  // the asked centre piece (when the type had no spot for one) and scenery, on clear floor, kept only when every check
  // that passed still passes
  // (the hiding check is slow: while things are placed below it is left out of the re-checks, and run once at the end;
  // it chose among the redesigns above)
  const hideWanted = !!plan.mechanics?.hide;
  if (hideWanted) plan.mechanics.hide = false;
  let contentsReport = null;
  // (2026-12-07, docs chapter 62) a town: what the sentence names is its areas and their buildings (plans/town.js), not
  // things placed on clear floor afterwards (each placement re-walked a 300-500 m town: 2.5-4.6 s)
  if (layoutId === 'town' && contents) contentsReport = { asked: contents, placed: [], town: true };
  else if (contents && (contents.centerpiece || contents.more?.length || contents.scenery?.length || contents.rooms?.length)) {
    const centerpieceBuilt = !!contents.centerpiece && objects.some(o => (o.diorama?.tags || []).includes(contents.centerpiece));
    // (2026-11-23, docs chapter 47) an assembled skeleton places the asked things at once and checks once (each trial on a
    // large course re-ran every walk check: up to 6 s); when that breaks a check, one by one as before. Types unchanged.
    // (2026-11-24, docs chapter 49) every build: the things an AI reading adds (a forge, rocks, cakes) took 1.8-5.7 s in the
    // editor checked one by one. All at once then one check gives the same stage when every batch fits (the same spots
    // and seed), and falls back to one by one when it does not.
    const out = placeContents({ objects, plan, analysis, contents, theme, stageId, centerpieceBuilt, layoutId, oneCheck: true });
    objects = out.objects; analysis = out.analysis;
    // rooms of each asked kind that were built (each room is one piece tagged with its kind, tags.js)
    // (a room asked by its own name, such as 社長室, is counted by that name: the type's 事務室 shares its tag)
    const roomsOf = r => objects.filter(o => o.role === 'diorama' && o.diorama?.kind === 'building' && (r.name ? o.name.replace(/^(西|東)の/, '').startsWith(r.name) : (o.diorama.tags || []).includes(r.kind))).length;
    const roomsAsked = (contents.rooms || []).map(r => ({ kind: r.kind, name: r.name || null, count: r.count, built: r.kind === 'room' ? null : roomsOf(r) }));
    contentsReport = { asked: contents, placed: out.placed, ...(interior ? { interior } : {}), ...(centreBig ? { centreScale } : {}), ...(roomsAsked.length ? { rooms: { type: !!ROOM_TYPES[reading.mode] && layoutId === ROOM_TYPES[reading.mode], kinds: roomsAsked } } : {}) };
  }
  // a stage-2 world's own small things (themes.js ambient: balloons, graves, coral ...), placed like asked scenery after
  // it, kept only when every check that passed still passes; a thing the request asked for is not placed twice
  tick('contents');
  let ambientReport = null;
  // (2026-12-07, docs chapter 62) a town dresses its own areas: no world scatter, no spread fill (each placed and
  // checked over the whole town again)
  if (theme.ambient?.length && layoutId !== 'town') {
    const asked = new Set((contents?.scenery || []).map(x => x.item));
    const list = theme.ambient.filter(a => !asked.has(a.item));
    if (list.length) {
      const out = placeContents({ objects, plan, analysis, contents: { scenery: list }, theme, stageId: stageId + 'w', centerpieceBuilt: true, layoutId, oneCheck: true });
      objects = out.objects; analysis = out.analysis;
      ambientReport = out.placed;
    }
  }
  // (stage 5) a free or FPS map spread larger (tuning.js spread > 1), or a course on a larger island, keeps its density: the new ground gets houses,
  // trees and stalls (free) or crates and barrels (FPS), in proportion to the area added, spread over the floor and kept
  // only when every check that passed still passes (chapter 30's spread-out towns looked sparse)
  tick('ambient');
  let fillReport = null;
  const courseScale = reading.mode === 'athletic' ? tuning.course?.scale || 1 : 1;
  if (((tuning.spread > 1 && reading.mode !== 'athletic') || courseScale > 1) && layoutId !== 'town') {
    const grow = reading.mode === 'athletic' ? courseScale * courseScale - 1 : tuning.spread * tuning.spread - 1;
    const houses = objects.filter(o => o.role === 'diorama' && o.diorama?.kind === 'building').length;
    const list = reading.mode === 'athletic'
      ? [{ item: 'tree', count: Math.round(10 * grow) }, { item: 'planter', count: Math.round(6 * grow) }, { item: 'flag', count: Math.round(4 * grow) }, { item: 'lamp', count: Math.round(4 * grow) }]
      : reading.mode === 'free'
      ? [{ item: 'house', count: Math.round(Math.max(4, houses) * grow * 0.8) }, { item: 'tree', count: Math.round(24 * grow) }, { item: 'planter', count: Math.round(8 * grow) }, { item: 'market', count: Math.round(4 * grow) }, { item: 'lamp', count: Math.round(6 * grow) }, { item: 'bench', count: Math.round(4 * grow) }]
      : [{ item: 'house', count: Math.round(Math.max(2, houses * 0.5) * grow) }, ...(layoutId === 'river' ? [{ item: 'tree', count: Math.round(12 * (1 + grow)) }] : []), { item: 'crate', count: Math.round(14 * grow) }, { item: 'barrel', count: Math.round(8 * grow) }, { item: 'rock', count: Math.round(4 * grow) }];
    const out = placeContents({ objects, plan, analysis, contents: { scenery: list.filter(x => x.count > 0) }, theme, stageId: stageId + 'f', centerpieceBuilt: true, layoutId, oneCheck: true, fill: true, mirror: layoutId === 'river' });
    objects = out.objects; analysis = out.analysis;
    fillReport = out.placed;
  }
  // (stage 5) the river map's empty ground beside each spawn (chapter 30): groves and crate yards in mirrored pairs
  if (layoutId === 'river' && !(tuning.spread > 1)) {
    const out = placeContents({ objects, plan, analysis, contents: { scenery: [{ item: 'tree', count: 12 }, { item: 'crate', count: 6 }, { item: 'barrel', count: 4 }] }, theme, stageId: stageId + 'r', centerpieceBuilt: true, layoutId, oneCheck: true, fill: true, mirror: true });
    objects = out.objects; analysis = out.analysis;
    fillReport = out.placed;
  }
  // (2026-11-16, docs chapter 41) hiding asked for in an outdoor shooter: nooks of head-high fences on clear floor, kept
  // only while every check that passed (the balance between the teams too) still passes; the hiding check tests them
  let hideReport = null;
  if (reading.mode === 'fps' && play.includes('hide') && !plan.hidePoints) {
    const out = placeContents({ objects, plan, analysis, contents: { scenery: [{ item: 'hideout', count: 16 }] }, theme, stageId: stageId + 'h', centerpieceBuilt: true, layoutId, oneCheck: true, fill: true, mirror: false });
    objects = out.objects;
    analysis = out.analysis;
    hideReport = out.placed;
  }
  // FPS: cover where the floor is watched from far away with nothing to hide behind (the sightline analysis
  // picks the spots, and a wall is kept only if every check that passed still passes).
  tick('fill');
  let autoCover = null;
  // (the vehicle field is open on purpose and too wide for the analysis to stay quick: it brings its own roadside cover)
  if (reading.mode === 'fps' && request.autoCover !== false && !plan.noAutoCover) {
    const sightPlan = { ...plan, mode: reading.mode };
    const before = analyzeSightlines(objects, sightPlan);
    if (before.gaps.length) {
      const recheck = (objs, pl) => analyzeStage(objs, pl);
      // (2026-11-26, docs chapter 51) no wall on a team's start either (the snow station's seed 66 put one 0.2 m from the
      // blue start: the first view was that wall and no turn was clear)
      const coverAvoid = [...(plan.coverAvoid || []), ...objects.filter(o => o.role === 'spawn' && o.pos).map(o => [o.pos[0], o.pos[2]])];
      let proposal = proposeCover(objects, sightPlan, before, theme, { recheck, Kit, style: plan.coverStyle, avoid: coverAvoid, baseline: analysis });
      // second round: the first walls move the watched spots, so look again and add to the same piece
      if (proposal.pieces.length) {
        const mid = analyzeSightlines([...objects, ...proposal.pieces], sightPlan);
        const fresh = mid.gaps.filter(g => !proposal.placed.some(q => Math.hypot(q.x - g.x, q.z - g.z) < 3));
        if (fresh.length) {
          const second = proposeCover(objects, sightPlan, { gaps: [...proposal.placed, ...fresh] }, theme, { recheck, Kit, style: plan.coverStyle, avoid: coverAvoid, baseline: analysis });
          if (second.pieces.length && second.placed.length > proposal.placed.length) proposal = second;
        }
      }
      if (proposal.pieces.length) {
        // one piece per wall, named in order
        const pieces = proposal.pieces.map((p, i) => ({ ...p, id: `dio_${stageId}_cover${i}`, name: `射線を切る壁${i + 1}`, diorama: { ...p.diorama, stage: stageId, title: `射線を切る壁${i + 1}（自動）` } }));
        objects = [...objects, ...pieces];
        // Renaming the accepted cover pieces changes no collider, anchor or
        // plan. Reuse the complete check the proposal has just performed.
        analysis = proposal.analysis || analyzeStage(objects, plan);
        const after = analyzeSightlines(objects, sightPlan);
        autoCover = { placed: proposal.placed.length, exposedBefore: before.summary.exposedShare, exposedAfter: after.summary.exposedShare, gapsBefore: before.summary.gaps, gapsAfter: after.summary.gaps };
      }
    }
  }
  if (hideWanted) { plan.mechanics.hide = true; analysis = analyzeStage(objects, plan); }
  // (2026-12-09, docs chapter 68) the flow of play asked for (flow.js): the reading names the kinds only; the code puts
  // keys, doors, switches and bridges on the graph of the stage's places and checks every state of play. A sentence
  // with no flow words skips this (the stage is the same as before).
  tick('cover');
  let playAreas=null;
  if(reading.mode!=='athletic'&&courseModules?.length){
    // Old athletic AI readings of a tower used steps/climb to describe its
    // own stairs. Once read as an indoor walk, those are already in the plan.
    // A separately requested obstacle (words or an explicit play item) stays.
    const annexModules=request.blueprint&&plan.floorGraph?courseModules.filter(id=>!['steps','climb'].includes(id)||MODULES[id].words.some(w=>String(request.text||'').includes(w))||request.blueprint.requirements?.some(r=>r.kind==='play'&&r.value===id)):courseModules;
    const added=addPlayAreas({objects,plan,analysis,ids:annexModules,theme,seed,stageId});
    objects=added.objects;plan=added.plan;analysis=added.analysis;playAreas={placed:added.placed,missing:added.missing};
    if(added.placed.length)plan.story+=` ${added.placed.map(id=>MODULES[id].name).join('・')}の遊び場へは階段で上がれます。横の通路から出口へ回ることもできます。`;
  }
  // (a tool may ask for the stage without it, request.noFlow, for before / after pictures)
  const flowKinds = request.noFlow ? [] : flowAsked(request, reading.mode);
  let flowReport = null;
  if (flowKinds.length) {
    const out = buildFlow({ objects, plan, analysis, kinds: flowKinds, theme, stageId, seed, vary: request.vary || 0 });
    if (out.flow) {
      let withFlow = [...objects, ...out.objects];
      // (2026-12-10, docs chapter 71) the cave's treasure chest (plans/cave.js, tagged treasure) and the flow's chest in
      // the same chamber: one chest, the flow's (it opens); the gold light and coins move under it, the tag goes with it
      const flowChest = out.objects.find(o => o.diorama?.flow?.role === 'chest');
      // (2026-12-10, docs chapter 72) wherever the flow put its chest: a press of 「別の配置」 moves the flow's places, and
      // its chest stood in another chamber than the cave's, two chests (recheck 11, seed 7)
      const own = flowChest && objects.find(o => o.name === '宝箱' && o.diorama?.tags?.includes('treasure'));
      if (own) {
        const ring = own.diorama.parts.find(p => p.g === 'cyl' && p.c === '#ffd36a');
        const at = ring ? own.pos.map((v, i) => v + ring.p[i]) : own.pos;
        // (the flow chest's floor point is its meta p; the ring sits 0.02 m above the floor)
        const floor = flowChest.diorama.flow.p || flowChest.pos;
        const light = { ...own, id: `${own.id}-light`, name: '宝の光', pos: own.pos.map((v, i) => v + floor[i] - at[i] + (i === 1 ? 0.02 : 0)), diorama: { ...own.diorama, parts: own.diorama.parts.filter(p => p.g === 'cyl' && ['#ffd36a', '#f2c440'].includes(p.c)), colliders: [], tags: [] } };
        withFlow = [...objects.filter(o => o !== own), ...(light.diorama.parts.length ? [light] : []), ...out.objects.map(o => (o === flowChest ? { ...o, diorama: { ...o.diorama, tags: [...(o.diorama.tags || []), 'treasure'] } } : o))];
      }
      plan.flow = out.flow;
      const checked = analyzeStage(withFlow, plan);
      // the stage's own checks must still hold with the pieces in (a door's frame, a key's stand); else no flow
      const kept = analysis.checks.filter(c => c.ok).every(c => checked.checks.find(x => x.id === c.id)?.ok);
      if (!kept && globalThis.process?.env?.DIO_DEBUG) console.log('flow rejected', checked.checks.filter(c => !c.ok));
      if (kept) { objects = withFlow; analysis = checked; }
      else { delete plan.flow; out.missing.push(...out.flow.kinds.filter(k => !out.missing.some(m => m.kind === k)).map(kind => ({ kind, why: '置くとステージの検査が通らなくなるので置きませんでした' }))); out.flow = null; }
    }
    flowReport = { kinds: flowKinds, line: out.flow?.line || '', steps: out.flow?.steps?.map(s => ({ id: s.id, kind: s.kind, opener: s.opener.place, door: s.door?.place || null, bridge: s.bridge ? [s.bridge.from, s.bridge.to] : null })) || [], missing: out.missing };
  }
  tick('flow');
  // (round 1 of widening, 2026-11-17) things seen beyond the island, when asked (backdrops.js): no colliders, so the
  // checks above still hold
  tick('cover');
  // (2026-12-10, docs chapter 71) the walk net of the last check, kept for the stage's fingerprint (novelty.js) when
  // nothing with a floor is added after it: a whole island's net took 1.6 s to build again
  const checkedObjects = objects;
  const backdrops = backdropsAsked(request, theme);
  if (backdrops.length) objects = [...objects, ...buildBackdrops(backdrops, objects, theme, stageId)];
  finishPieceNames(objects);
  const report = {
    title,
    mode: reading.mode,
    modeLabel: MODE_LABELS[reading.mode],
    layout: layoutId,
    // (2026-12-10, docs chapter 72) a building walked inside is named by its kind on the type line (塔・城・旅館 …), not by
    // the list 「屋敷・学校・病院」 whatever the building was
    layoutName: layoutId === 'mansion' && BUILDING_KIND_NAMES[plan.floorGraph?.building] ? `建物の中を巡る（${BUILDING_KIND_NAMES[plan.floorGraph.building]}の部屋）` : layout.name,
    redesigns: attempt,
    skeleton: plan.variant || null,
    autoCover,
    contents: contentsReport,
    ...(ambientReport ? { ambient: ambientReport } : {}),
    ...(fillReport ? { fill: fillReport } : {}),
    ...(hideReport ? { hideouts: hideReport } : {}),
    ...(backdrops.length ? { backdrops } : {}),
    tuning: { asked: tuning.asked, applied: tuning.applied, limits: tuning.limits, ...(tuning.targetSeconds ? { targetSeconds: tuning.targetSeconds } : {}) },
    course: plan.course || null,
    playAreas,
    tactical: plan.tactical || null,
    themeId: reading.themeId,
    themeName: theme.name,
    // (2026-12-10, docs chapter 72) and when the sentence says no word of the world's name: the type line follows the headline
    ...(themeFits && !buildingHead && nameSaid ? {} : { themeShown: false }),
    mood: reading.mood,
    seed,
    story: plan.story,
    reading: reading.reading,
    // (2026-11-24, docs chapter 48) the AI did not answer and the local reading built it ('busy' | 'other')
    ...(request.aiFailed && !request.blueprint ? { aiFailed: request.aiFailed } : {}),
    offTopic: request.blueprint ? request.blueprint.onTopic === false : !!reading.reading.noCue,
    aiReading: request.blueprint ? { concept: request.blueprint.concept || '', title: request.blueprint.title || '', layout: request.blueprint.layout && LAYOUTS[reading.mode][request.blueprint.layout] ? LAYOUTS[reading.mode][request.blueprint.layout].name : null, modules: request.blueprint.modules || [], escape: reading.mode === 'athletic' ? !!request.blueprint.escape : false } : null,
    districts: (plan.districts || []).map(d => d.name),
    checks: analysis.checks,
    metrics: analysis.metrics,
    repairs,
    map: variant.turn ? turnedMap(plan.grid || plan.map.ascii()) : plan.grid ? (variant.mirror ? plan.grid.split(String.fromCharCode(10)).map(r => [...r].reverse().join('')).join(String.fromCharCode(10)) : plan.grid) : variant.mirror ? plan.map.ascii().split(String.fromCharCode(10)).map(r => [...r].reverse().join('')).join(String.fromCharCode(10)) : plan.map.ascii(),
    mirrored: !!variant.mirror,
    pieceCount: objects.filter(o => o.role === 'diorama').length,
    partCount: objects.reduce((n, o) => n + (o.diorama?.parts?.length || 0), 0),
    ms: Date.now() - started,
    camera: overviewCamera(reading.mode, objects, contents?.centerpiece || null, { frame: plan.cameraFrame }),
    playStart: plan.anchors.spawn,
    // face the landmark at eye level (looking up at its top tilts the whole first view)
    // (2026-11-24, docs chapter 49) a plan may name where the start faces (the house walk: an open door)
    playLookAt: plan.anchors.startLook ? [plan.anchors.startLook[0], plan.anchors.spawn[1] + 1.6, plan.anchors.startLook[2]] : [(plan.anchors.landmarkTop || plan.anchors.goal)[0], plan.anchors.spawn[1] + 3.5, (plan.anchors.landmarkTop || plan.anchors.goal)[2]],
  };
  // (2026-11-24, docs chapter 49) the start faces open floor: the nearest turn from the plan's facing whose first 5 m are
  // clear (startView.js; nothing is moved)
  tick('report');
  // (2026-11-28, docs chapter 55) an athletic course's start turns toward its first checkpoint when facing the landmark
  // would walk straight into lava or off the start floor
  const firstLeg = reading.mode === 'athletic' ? (plan.districts || []).find(d => d.id !== 'start' && d.p)?.p || null : null;
  { const v = clearStartLook(objects, report.playStart, report.playLookAt, { toward: firstLeg }); report.playLookAt = v.lookAt; report.startView = { clear: v.clear, sight: v.sight, turned: v.turned }; }
  tick('startView');
  // (2026-11-24, docs chapter 49) a house read as its inside or its outside says how to ask for the other one
  if (reading.mode === 'free' && houseWords(request.text || '')) {
    if (layoutId === 'mansion') report.hint = '屋根のある外観と庭を見るには、「お屋敷の外観と庭を見て、玄関から入る」のように、中・部屋・探索などの言葉を入れずに書いてください。';
    else if (layoutId === 'manor') report.hint = '中の部屋を上から見て巡るには、「お屋敷の中を、部屋をめぐって探索する」のように書いてください。';
  }
  // (2026-11-18, docs chapter 44) a type or an assembled skeleton, and why
  report.build = { kind: build.kind, why: build.why, ...(build.words ? { words: build.words } : {}), ...(build.from ? { from: build.from } : {}), ...(build.carries?.length ? { carries: build.carries } : {}), ...(build.stayInside ? { stayInside: true } : {}) };
  if (layoutId === 'assembled') {
    const shape = plan.assembly?.shape || 'auto';
    report.assembly = { ...plan.assembly, why: build.why, source: skeleton?.source || 'seed', words: skeleton?.words || [], asked: skeleton || null };
    report.layoutName = shapeName(reading.mode, shape);
  }
  // (stage 7) the ways in and out, the same shape for every type (gates.js), for joining stages later
  if (courseWater) report.layoutName += '（水上）';
  report.gates = stageGates(objects, plan, reading.mode);
  if (flowReport) report.flow = flowReport;
  // (2026-11-16) the ways of playing asked for and what the stage carries (each with its walker check)
  if (play.length || plan.mechanics) { report.play = play; report.mechanics = mechanicsReport(analysis, plan); }
  // what the request asked for beyond the menu (requirements.js) and whether the stage kept it (fidelity.js):
  // reported only, the stage is not changed by it
  try {
    const { list, source } = requirementsFor(request, reading.mode);
    if (courseWater && !list.some(q => q.value === 'course_water')) list.push({kind:'play', value:'course_water', quote:'水上のコース', source:'local'});
    report.fidelity = judgeFidelity({ requirements: list, source, objects, report, analysis, plan });
  } catch (error) {
    report.fidelity = { source: 'error', error: String(error?.message || error), items: [], total: 0, met: 0, partial: 0, missed: 0, unknown: 0 };
  }
  tick('fidelity'); report.timings = timings;
  const result = { objects, report, plan: { mode: reading.mode, ...(plan.indoorBuilding ? {indoorBuilding:plan.indoorBuilding} : {}), variant: plan.variant || null, anchors: plan.anchors, districts: plan.districts, bridges: plan.bridges, routes: plan.routes, neutral: plan.neutral, customChecks: plan.customChecks, minLevels: plan.minLevels, alternatives: plan.alternatives, altTargets: plan.altTargets, altLabel: plan.altLabel, ...(plan.floorGraph ? { floorGraph: plan.floorGraph } : {}), ...(plan.flow ? { flow: plan.flow } : {}), ...(plan.sectionLines ? { sectionLines: plan.sectionLines } : {}), ...(plan.town ? { town: plan.town, floorGraphs: plan.floorGraphs, ...(plan.jumpZone ? { jumpZone: plan.jumpZone } : {}) } : {}) } };
  if (objects === checkedObjects && analysis?.nav && !plan.jumpZone) Object.defineProperty(result, 'nav', { value: analysis.nav, enumerable: false });
  return result;
}

// (2026-11-18, docs chapter 44) a fixed type or a skeleton assembled for the request
// words that name a mode more than a type (「撃ち合い」 is any shooter, 「街並み」 any town): they alone do not make a type fit
const LOOSE_WORDS = new Set(['撃ち合い', 'チーム戦', '街並み']);
// the types that show a place with a centre piece of its own (a harbour's quay, a station's rails, a school's buildings)
const PLACE_TYPES = { harbor: ['docks', 'harbor', 'islands', 'liner', 'canal'], station: ['push'], school: ['campus', 'indoor', 'mansion'] };
// the layouts a type already is: a request naming the type and asking for that layout keeps the type
// (checked with the yardstick's judges: the canal town has no pond in the middle, the lake town walks on its middle island, the sniper valley's ridges are 4.8 m, the
// spiral course's goal is not in the middle, so those are not listed)
const TYPE_SHAPES = { loop: ['ring'], control: ['center'], tower: ['rise'], push: ['line'], side: ['line'], river: ['split'], valley: ['rise'], hill: ['rise'], terraces: ['rise'], tiers: ['rise'], vertical: ['rise'], descent: ['fall'], sky: ['islands'], islands: ['islands'], crossing: ['cross'], walled: ['enclose'] };
const wordIn = (text, w) => (/^[a-z0-9 ]+$/i.test(w) ? new RegExp(`(^|[^a-z])${w}s?($|[^a-z])`, 'i').test(text) : text.includes(w));
function chooseBuild({ request, reading, layoutId, skeleton, aiPicked, roomType, playType, play, contents, askedModules, wantsEscape, askedTuning }) {
  const L = LAYOUTS[reading.mode];
  if (request.layout === 'assembled') return { kind: 'assembled', why: 'saved' };
  if (L[request.layout]) return { kind: 'type', why: 'picked' };
  if (!L.assembled || request.assemble === false) return { kind: 'type', why: 'off' };
  // a way of playing or rooms are carried by their own types; so are obstacles and rising lava (the course types have
  // them, an assembled course has only jump stones), even when a layout is asked
  // (2026-12-04, docs chapter 61 stage 5) a fight inside a building (「病院の中で撃ち合う」) keeps the rooms and corridors
  if ((reading.mode === 'fps' && layoutId === 'indoor' && buildingInsideFps(request.text || '', 'fps', null) === 'indoor') || (reading.mode === 'free' && layoutId === 'mansion' && buildingInsideFps(request.text || '', 'free', null) === 'mansion')) return { kind: 'type', why: 'inside' };
  if(reading.mode==='athletic' && layoutId==='rooms' && buildingInsideFps(request.text||'','athletic',null)==='rooms') return {kind:'type',why:'inside'};
  if(reading.mode==='athletic'&&layoutId==='indoor_stairs')return {kind:'type',why:'inside'};
  // (2026-12-09, docs chapter 69) a cave, a tower climbed inside, a cliff path or a valley's two levels named by the
  // words (vertical.js) is its type
  if (reading.mode === 'free' && ['cave', 'mansion', 'valley'].includes(layoutId) && verticalView(request.text || '', 'free', null) === layoutId) return { kind: 'type', why: 'vertical' };
  if (reading.mode === 'athletic' && layoutId === 'tower' && skeleton?.shape === 'fall' && flowAsked(request,'athletic').includes('topdown') && /登|上っ|のぼ/.test(request.text || '')) return {kind:'type',why:'vertical'};
  if (playType && layoutId === playType) return { kind: 'type', why: 'play' };
  if (play?.length) return { kind: 'type', why: 'play' };
  // A complete named course takes precedence over incidental U字 / 中庭
  // fragments inside that name, on the local and saved-AI paths alike.
  if(reading.mode==='athletic'&&L[layoutId]?.final&&(reading.layout===layoutId||aiPicked))return {kind:'type',why:aiPicked?'ai':'words'};
  // (jump steps are what an assembled course is made of: they do not need a type)
  if (reading.mode==='athletic'&&askedModules.some(m => m !== 'steps') || wantsEscape) return { kind: 'type', why: 'modules' };
  if (roomType && layoutId === roomType) return { kind: 'type', why: 'rooms' };
  // the type the request's own words name (a loose word alone does not; a type named by a place word is looked for)
  let named = null;
  // a word that asked for the layout (「一周」) does not also name a type (「一周」 is a canal word): the type must be named
  // by another word to stand for the asked layout
  const shapeWords = layoutAsked(skeleton) ? skeleton.words || [] : [];
  // (a type that already is the asked layout may be named by the same words: 「島から島」 names the sky islands)
  const loose = (w, id) => LOOSE_WORDS.has(w) || (!([L[id]?.shape,...(TYPE_SHAPES[id] || [])]).includes(skeleton?.shape) && shapeWords.some(x => x.includes(w) || w.includes(x)));
  const words = (reading.reading.layoutWords || []).filter(w => !loose(w, reading.layout));
  if (reading.layout && words.length) named = { layout: reading.layout, words };
  else {
    let best = null;
    for (const [id, def] of Object.entries(L)) {
      if (def.askOnly || def.assembled) continue;
      const hits = (def.words || []).filter(w => !loose(w, id) && wordIn(request.text || '', w));
      const score = hits.reduce((n, w) => n + w.length + 3, 0);
      if (hits.length && (!best || score > best.score)) best = { id, hits, score };
    }
    if (best) named = { layout: best.id, words: best.hits, fallback: true };
  }
  const fitting = aiPicked ? request.blueprint.layout : named?.layout;
  if(fitting&&L[fitting]?.variety&&[L[fitting].shape,...(L[fitting].compatible||[])].includes(skeleton?.shape)&&!skeleton?.count)return {kind:'type',why:aiPicked?'ai':'words',...(named?.fallback?{layout:named.layout}:{})};
  if (aiPicked && skeleton?.soft) return { kind: 'type', why: 'ai' };
  if (aiPicked && ['bomb2', 'bomb3', 'control', 'sniper', 'campus'].includes(layoutId)) return { kind: 'type', why: 'ai' };
  if (layoutAsked(skeleton)) {
    // the named type already is the asked layout (and no number of islands, levels or areas is asked)
    if (fitting && !skeleton.count && (TYPE_SHAPES[fitting] || []).includes(skeleton.shape)) return { kind: 'type', why: aiPicked ? 'ai' : 'words', ...(named ? { words: named.words } : {}), ...(named?.fallback && !aiPicked ? { layout: named.layout } : {}) };
    return { kind: 'assembled', why: 'asked' };
  }
  if (aiPicked) return { kind: 'type', why: 'ai' };
  // (2026-11-23, docs chapter 47) a place with a centre piece of its own (学校・駅・港, placeWords.js) that the type named
  // by the words cannot show (「学校の校舎と校庭で…旗を取り合う」 made the hill-control type with no school in it): the
  // assembled skeleton, which builds the place (its centre piece and dressing)
  // (only a school or a station: a harbour named with a hill town's words is still that hill town, a harbour type exists)
  const placeCentres = placesIn(request.text || '').map(q => q.id).filter(id => PLACE_LANDMARKS[id] && id !== 'harbor');
  if (named && placeCentres.length && request.assemble !== 'asked' && !placeCentres.some(id => (PLACE_TYPES[id] || []).includes(named.layout))) return { kind: 'assembled', why: 'place', words: named.words };
  if (named) return { kind: 'type', why: 'words', words: named.words, ...(named.fallback ? { layout: named.layout } : {}) };
  // a size asked for is carried by the types (tuning.js); so are the things asked to be put in (the centre piece's place
  // and size and the scenery's patches were tuned on the types, docs chapters 33 and 42)
  if (Object.values(askedTuning || {}).some(v => v)) return { kind: 'type', why: 'tuning' };
  if (contents?.centerpiece || contents?.scenery?.length) return { kind: 'type', why: 'contents' };
  // joined worlds (join.js) assemble only an area that asks for a layout: a short area name (「おもちゃ工場を抜けて」) is
  // read by its world's own types
  if (request.assemble === 'asked') return { kind: 'type', why: 'joinArea' };
  // (docs chapter 44 kept a course with no asked layout as a type here, `courseLooks`, while assembled courses were bare
  // blocks and stones; chapter 45 gave them the types' obstacles, props and a centre piece, and lifted it)
  return { kind: 'assembled', why: 'noType' };
}

// Mirror the whole layout left-right (x -> -x): the same design read from the other side, a real variation
// for the camera and the walk. Rotations about y and z flip sign; animations turn the other way.
function transformFloorGraph(graph, point) {
  if(!graph)return graph;
  return {...graph,worldSpace:true,rooms:graph.rooms?.map(room=>({...room,rects:room.rects?.map(([x0,z0,x1,z1])=>{
    const corners=[[x0,0,z0],[x0,0,z1],[x1,0,z0],[x1,0,z1]].map(point);
    return [Math.min(...corners.map(p=>p[0])),Math.min(...corners.map(p=>p[2])),Math.max(...corners.map(p=>p[0])),Math.max(...corners.map(p=>p[2]))];
  })})),doors:graph.doors?.map(([x,z])=>{const p=point([x,0,z]);return [p[0],p[2]];})};
}
export function mirrorStage(stage, plan) {
  const mx = p => [-p[0], p[1], p[2]];
  for (const piece of stage.pieces) {
    for (const part of piece.parts) { part.p = mx(part.p); part.r = [part.r[0], -part.r[1], -part.r[2]]; }
    for (const c of piece.colliders) { c.p = mx(c.p); c.ry = -c.ry; if (c.push) c.push = [-c.push[0], c.push[1]]; if(c.swimPush)c.swimPush=mx(c.swimPush); }
    for (const h of piece.hazards) { h.p = mx(h.p); h.ry = -(h.ry || 0); }
    for (const m of piece.markers) m.p = mx(m.p);
    for (const m of piece.models || []) { m.p = mx(m.p); m.ry = -m.ry; }
    for (const a of piece.anims) {
      if (a.center) a.center = mx(a.center);
      if (a.dir) a.dir = [-a.dir[0], a.dir[1], a.dir[2]];
      a.ry = -(a.ry || 0);
      if (a.type === 'spin' && a.axis !== 'x') a.speed = -a.speed;
    }
  }
  const out = { ...plan };
  out.anchors = Object.fromEntries(Object.entries(plan.anchors).map(([k, v]) => [k, mx(v)]));
  if(plan.floorGraph)out.floorGraph=transformFloorGraph(plan.floorGraph,mx);
  out.districts = (plan.districts || []).map(d => ({ ...d, p: mx(d.p) }));
  if (plan.bridgeHints) out.bridgeHints = plan.bridgeHints.map(h => ({ a: mx(h.a), b: mx(h.b) }));
  if (plan.returnPaths) out.returnPaths = plan.returnPaths.map(p => p.map(mx));
  if (plan.shortcutHints) out.shortcutHints = plan.shortcutHints.map(h => ({ ...h, p: mx(h.p), far: mx(h.far), d: [-h.d[0], h.d[1]] }));
  if (plan.sectionLines) out.sectionLines = plan.sectionLines.map(l => ({ ...l, p0: [-l.p0[0], l.p0[1]], p1: [-l.p1[0], l.p1[1]] }));
  if (plan.bridges) out.bridges = plan.bridges.map(b => ({ ...b, p: mx(b.p) }));
  if (plan.routes) out.routes = plan.routes.map(r => ({ ...r, test: (x, y, z) => r.test(-x, y, z) }));
  if (plan.neutral) out.neutral = x => plan.neutral(-x);
  if (plan.alternatives) out.alternatives = plan.alternatives.map(a => ({ ...a, box: [-a.box[2], a.box[1], -a.box[0], a.box[3]] }));
  if (plan.altTargets) out.altTargets = plan.altTargets.map(d => ({ ...d, p: mx(d.p) }));
  // a type's own checks were written for the unmirrored layout: hand them mirrored lookups (places, sight
  // lines, search filters) so their coordinates still point at the right spots
  if (plan.customChecks) out.customChecks = ctx => plan.customChecks({
    ...ctx,
    at: p => ctx.at(mx(p)),
    see: (a, b) => ctx.see(mx(a), mx(b)),
    search: (from, opts = {}) => ctx.search(from, { ...opts, ...(opts.allow ? { allow: (x, y, z) => opts.allow(-x, y, z) } : {}), ...(opts.blockedNodes ? { blockedNodes: n => opts.blockedNodes({ ...n, x: -n.x }) } : {}) }),
    nav: { ...ctx.nav, nodeAt: (x, z, ...rest) => ctx.nav.nodeAt(-x, z, ...rest), nearest: (x, z, ...rest) => ctx.nav.nearest(-x, z, ...rest) },
  });
  return out;
}

// (stage 6, 2026-11-16) Turn the whole layout half round about the vertical axis (x, z -> -x, -z): for the
// point-symmetric FPS fields a press of 「別の配置で作る」 may show the field from the other team's side. Rotations about y
// gain a half turn (YXZ Euler: the y turn is outermost), pushes and directions flip both ways, spins keep their sense.
export function turnStage(stage, plan) {
  const t = p => [-p[0], p[1], -p[2]];
  for (const piece of stage.pieces) {
    for (const part of piece.parts) { part.p = t(part.p); part.r = [part.r[0], part.r[1] + Math.PI, part.r[2]]; }
    for (const c of piece.colliders) { c.p = t(c.p); c.ry = (c.ry || 0) + Math.PI; if (c.push) c.push = [-c.push[0], -c.push[1]]; if(c.swimPush)c.swimPush=t(c.swimPush); }
    for (const h of piece.hazards) { h.p = t(h.p); h.ry = (h.ry || 0) + Math.PI; }
    for (const m of piece.markers) m.p = t(m.p);
    for (const m of piece.models || []) { m.p = t(m.p); m.ry = (m.ry || 0) + Math.PI; }
    for (const a of piece.anims) {
      if (a.center) a.center = t(a.center);
      if (a.dir) a.dir = [-a.dir[0], a.dir[1], -a.dir[2]];
      a.ry = (a.ry || 0) + Math.PI;
    }
    if (piece.meta.keepBounds) piece.meta.keepBounds = piece.meta.keepBounds.map(k => ({ ...k, p: t(k.p) }));
  }
  const out = { ...plan, turned: true };
  out.anchors = Object.fromEntries(Object.entries(plan.anchors).map(([k, v]) => [k, t(v)]));
  if(plan.floorGraph)out.floorGraph=transformFloorGraph(plan.floorGraph,t);
  out.districts = (plan.districts || []).map(d => ({ ...d, p: t(d.p) }));
  if (plan.bridgeHints) out.bridgeHints = plan.bridgeHints.map(h => ({ a: t(h.a), b: t(h.b) }));
  if (plan.returnPaths) out.returnPaths = plan.returnPaths.map(p => p.map(t));
  if (plan.shortcutHints) out.shortcutHints = plan.shortcutHints.map(h => ({ ...h, p: t(h.p), far: t(h.far), d: h.d.map(v => -v) }));
  if (plan.sectionLines) out.sectionLines = plan.sectionLines.map(l => ({ ...l, p0: l.p0.map(v => -v), p1: l.p1.map(v => -v) }));
  if (plan.bridges) out.bridges = plan.bridges.map(b => ({ ...b, p: t(b.p) }));
  if (plan.routes) out.routes = plan.routes.map(r => ({ ...r, test: (x, y, z) => r.test(-x, y, -z) }));
  if (plan.neutral) out.neutral = x => plan.neutral(-x);
  if (plan.alternatives) out.alternatives = plan.alternatives.map(a => ({ ...a, box: [-a.box[2], -a.box[3], -a.box[0], -a.box[1]] }));
  if (plan.altTargets) out.altTargets = plan.altTargets.map(d => ({ ...d, p: t(d.p) }));
  if (plan.customChecks) out.customChecks = ctx => plan.customChecks({
    ...ctx,
    at: p => ctx.at(t(p)),
    see: (a, b) => ctx.see(t(a), t(b)),
    search: (from, opts = {}) => ctx.search(from, { ...opts, ...(opts.allow ? { allow: (x, y, z) => opts.allow(-x, y, -z) } : {}), ...(opts.blockedNodes ? { blockedNodes: n => opts.blockedNodes({ ...n, x: -n.x, z: -n.z }) } : {}) }),
    nav: { ...ctx.nav, nodeAt: (x, z, ...rest) => ctx.nav.nodeAt(-x, -z, ...rest), nearest: (x, z, ...rest) => ctx.nav.nearest(-x, -z, ...rest) },
  });
  return out;
}
const turnedMap = text => text.split(String.fromCharCode(10)).reverse().map(r => [...r].reverse().join('')).join(String.fromCharCode(10));
// the presses of 「別の配置で作る」 on which a point-symmetric FPS field is turned half round
// (only where the field is not the same after a half turn: the three-lane map's dam and backdrop river are at the back;
// the river and crossing fields are point-symmetric, a half turn only swaps the team colours)
const TURN_STEPS = { threelane: [false, true, false, false, true] };

// Spread the whole layout out (s > 1) or draw it in (s < 1) on the ground plane: every horizontal position and
// horizontal size is multiplied by s, heights stay. Coverage (how much of the ground the buildings take) and every step
// and stair rise stay as they were, so the checks of the type still apply; distances, the island and the walk grow.
// Used for free and FPS types (tuning.js), whose layouts are drawn by hand on a fixed map. Values are multiples of
// 1/8 so the buildings' quarter-metre reference points stay binary-exact.
// lift (free towns): the landmark grows in height by the same factor, from its own base, so a larger town keeps a
// landmark that shows over the roofs (the houses keep their height)
export function spreadStage(stage, plan, s, { lift = false } = {}) {
  const sp = p => [p[0] * s, p[1], p[2] * s];
  const ss = v => [v[0] * s, v[1], v[2] * s];
  for (const piece of stage.pieces) {
    for (const part of piece.parts) { part.p = sp(part.p); part.s = ss(part.s); }
    for (const c of piece.colliders) { c.p = sp(c.p); c.s = ss(c.s); if (c.push) c.push = [c.push[0] * s, c.push[1] * s]; }
    for (const h of piece.hazards) { h.p = sp(h.p); h.s = ss(h.s); }
    for (const m of piece.markers) m.p = sp(m.p);
    for (const m of piece.models || []) m.p = sp(m.p);
    for (const a of piece.anims) {
      if (a.center) a.center = sp(a.center);
      if (a.type === 'slide' && a.amp) a.amp *= s;
    }
    if (piece.meta.keepBounds) piece.meta.keepBounds = piece.meta.keepBounds.map(k => ({ p: sp(k.p), s: ss(k.s) }));
  }
  const lifted = [];
  if (lift && s > 1) for (const piece of stage.pieces) {
    if (piece.kind !== 'landmark' || !piece.parts.length) continue;
    const base = Math.min(...piece.parts.map(q => q.p[1] - q.s[1] / 2));
    const up = y => base + (y - base) * s;
    for (const part of piece.parts) { part.p = [part.p[0], up(part.p[1]), part.p[2]]; part.s = [part.s[0], part.s[1] * s, part.s[2]]; }
    for (const c of piece.colliders) { c.p = [c.p[0], up(c.p[1]), c.p[2]]; c.s = [c.s[0], c.s[1] * s, c.s[2]]; }
    for (const m of piece.models || []) { m.p = [m.p[0], up(m.p[1]), m.p[2]]; if (m.h) m.h *= s; }
    const xs = piece.parts.map(q => q.p[0]), zs = piece.parts.map(q => q.p[2]);
    lifted.push({ base, x0: Math.min(...xs) - 2, x1: Math.max(...xs) + 2, z0: Math.min(...zs) - 2, z1: Math.max(...zs) + 2 });
  }
  const inv = 1 / s;
  const out = { ...plan, spread: s };
  out.anchors = Object.fromEntries(Object.entries(plan.anchors).map(([k, v]) => [k, sp(v)]));
  if(plan.floorGraph)out.floorGraph=transformFloorGraph(plan.floorGraph,sp);
  if (out.anchors.landmarkTop) {
    const [x, y, z] = out.anchors.landmarkTop;
    const l = lifted.find(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
    if (l) out.anchors.landmarkTop = [x, l.base + (y - l.base) * s, z];
  }
  out.districts = (plan.districts || []).map(d => ({ ...d, p: sp(d.p) }));
  if (plan.bridgeHints) out.bridgeHints = plan.bridgeHints.map(h => ({ a: sp(h.a), b: sp(h.b) }));
  if (plan.returnPaths) out.returnPaths = plan.returnPaths.map(p => p.map(sp));
  if (plan.shortcutHints) out.shortcutHints = plan.shortcutHints.map(h => ({ ...h, p: sp(h.p), far: sp(h.far) }));
  if (plan.sectionLines) out.sectionLines = plan.sectionLines.map(l => ({ ...l, p0: l.p0.map(v => v * s), p1: l.p1.map(v => v * s) }));
  if (plan.bridges) out.bridges = plan.bridges.map(b => ({ ...b, p: sp(b.p) }));
  if (plan.routes) out.routes = plan.routes.map(r => ({ ...r, test: (x, y, z) => r.test(x * inv, y, z * inv) }));
  if (plan.neutral) out.neutral = x => plan.neutral(x * inv);
  if (plan.alternatives) out.alternatives = plan.alternatives.map(a => ({ ...a, box: a.box.map(v => v * s) }));
  if (plan.altTargets) out.altTargets = plan.altTargets.map(d => ({ ...d, p: sp(d.p) }));
  // a type's own checks look up places by the unspread coordinates: hand them scaled lookups
  if (plan.customChecks) out.customChecks = ctx => plan.customChecks({
    ...ctx,
    at: p => ctx.at(sp(p)),
    see: (a, b) => ctx.see(sp(a), sp(b)),
    search: (from, opts = {}) => ctx.search(from, { ...opts, ...(opts.allow ? { allow: (x, y, z) => opts.allow(x * inv, y, z * inv) } : {}), ...(opts.blockedNodes ? { blockedNodes: n => opts.blockedNodes({ ...n, x: n.x * inv, z: n.z * inv }) } : {}) }),
    nav: { ...ctx.nav, nodeAt: (x, z, ...rest) => ctx.nav.nodeAt(x * s, z * s, ...rest), nearest: (x, z, ...rest) => ctx.nav.nearest(x * s, z * s, ...rest) },
  });
  return out;
}

// Rebuild one piece as another variation and put it in place of the old one; everything else (including the
// user's own edits to other pieces) stays as it is. Returns the new objects and the new check results.
export function rerollPiece(objects, session, pieceName) {
  const old = objects.find(o => o.role === 'diorama' && o.name === pieceName);
  if(!old)return null;
  const sourceName=old.diorama?.sourceName||pieceName;
  const variations = { ...(session.request.pieceVariation || {}) };
  variations[sourceName] = (variations[sourceName] || 0) + 1;
  const request = { ...session.request, seed: session.report.seed, layout: session.report.layout, pieceVariation: variations };
  const fresh = generateDiorama(request);
  const replacement = fresh.objects.find(o => o.role === 'diorama' && (o.diorama?.sourceName||o.name) === sourceName);
  if (!replacement) return null;
  const next = objects.map(o => (o === old ? { ...replacement, id: `${replacement.id}_v${variations[sourceName]}` } : o));
  return { objects: next, request, analysis: analyzeStage(next, effectivePlan(session.plan, next)) };
}

// Re-run the checks after the user edited the stage (moved, deleted or added pieces).
export function recheckDiorama(objects, plan) {
  if (!plan) return null;
  // (2026-12-07, docs chapter 63) with the plan changes a one-sentence rebuild stored on the stage
  return analyzeStage(objects, effectivePlan(plan, objects));
}

// `focus`: the asked centre piece's tag; its whole height is framed (it may rise above the 30 m the rest is clipped to)
// `frame: 'pieces'` (an assembled course, docs chapter 46): the terrain's footprint is narrowed to the pieces on it (its
// sections, plateau dressing, centre piece, the scenery islet next to it, start and goal) and 4 m round them, so a course on a wide lattice fills the
// view; a type passes none and is framed as before
export function overviewCamera(mode, objects = [], focus = null, { frame = null } = {}) {
  // a three-quarter view from the front-left, like an isometric diorama shot. The direction is fixed per mode;
  // the rig fits the distance and the aim to the island's bounds for the actual canvas (see DioramaCameraRig)
  const view = mode === 'athletic' ? { position: [-50, 46, 58], target: [0, 2, 0] }
    : mode === 'fps' ? { position: [-50, 45, 57], target: [1, -2, 1] }
    : { position: [-47, 42, 53], target: [1, -1, 0] };
  // frame the island: the corners of every piece box, clipped to the terrain's footprint (clouds and far
  // scenery spill outside it) and to 30 m in height. The rig fits the camera to these points.
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const dio = objects.filter(o => o.role === 'diorama' && o.pos && o.size);
  for (const o of dio.filter(o => o.diorama?.kind === 'terrain')) {
    for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], o.pos[a] - o.size[a] / 2); max[a] = Math.max(max[a], o.pos[a] + o.size[a] / 2); }
  }
  if (!min.every(Number.isFinite)) return view;
  if (frame === 'pieces') {
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const o of dio) {
      if (['terrain', 'backdrop'].includes(o.diorama?.kind)) continue;
      for (const [a, b] of [[0, 0], [2, 1]]) { lo[b] = Math.min(lo[b], o.pos[a] - o.size[a] / 2); hi[b] = Math.max(hi[b], o.pos[a] + o.size[a] / 2); }
    }
    if (Number.isFinite(lo[0]) && Number.isFinite(lo[1])) for (const [a, b] of [[0, 0], [2, 1]]) { min[a] = Math.max(min[a], lo[b] - 4); max[a] = Math.min(max[a], hi[b] + 4); }
  }
  const r1 = v => Math.round(v * 10) / 10;
  const points = new Set();
  for (const o of dio) {
    if (o.diorama?.kind === 'scenery') continue;
    const lo = [0, 1, 2].map(a => o.pos[a] - o.size[a] / 2), hi = [0, 1, 2].map(a => o.pos[a] + o.size[a] / 2);
    const x0 = Math.max(lo[0], min[0]), x1 = Math.min(hi[0], max[0]), z0 = Math.max(lo[2], min[2]), z1 = Math.min(hi[2], max[2]);
    if (x0 > x1 || z0 > z1) continue;
    const y0 = Math.max(lo[1], min[1]), y1 = Math.min(hi[1], focus && (o.diorama?.tags || []).includes(focus) ? 60 : 30);
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) points.add(`${r1(x)},${r1(y)},${r1(z)}`);
  }
  view.bounds = { min: min.map(r1), max: [r1(max[0]), 30, r1(max[2])] };
  view.points = [...points].map(t => t.split(',').map(Number));
  return view;
}

function mergeBlueprint(reading, bp) {
  const out = { ...reading };
  if (bp.mode && MODE_LABELS[bp.mode] && !reading.reading.modeForced) out.mode = bp.mode;
  if (!reading.reading.modeForced && reading.mode === 'free' && /塔の(中|なか|内部)|タワーの(中|なか)/.test(reading.text) && !/アスレチック|コース|パルクール|ジャンプ|撃|銃|対戦/.test(reading.text)) out.mode = 'free';
  if (bp.theme && THEMES[bp.theme] && !reading.reading.themeForced && !(THEMES[reading.themeId]?.outdoor && reading.reading.themeWords.length && !THEMES[bp.theme].outdoor)) out.themeId = bp.theme;
  if (bp.mood && ['sunset', 'night', 'morning', 'day'].includes(bp.mood)) out.mood = bp.mood === 'day' ? null : bp.mood;
  // the AI's 'day' is its default: a stage-2 world keeps its own time of day unless the words name one
  if (!out.mood && THEMES[out.themeId]?.defaultMood && !reading.reading.moodWords?.length) out.mood = THEMES[out.themeId].defaultMood;
  if (typeof bp.water === 'boolean') out.features = { ...out.features, water: bp.water };
  // map type: the AI's pick when it fits the final mode (it reads paraphrases the word list misses)
  // (2026-11-24, docs chapter 49) the AI's inside of a house is the outside when the sentence does not say the inside
  if (bp.layout && LAYOUTS[out.mode]?.[bp.layout] && !(LAYOUTS[out.mode]?.[reading.layout]?.outdoor && reading.reading.layoutWords.length && !LAYOUTS[out.mode][bp.layout].outdoor)) out.layout = houseView(reading.text, out.mode, bp.layout);
  else if (out.mode !== reading.mode) out.layout = null;
  out.layout = verticalView(reading.text, out.mode, buildingInsideFps(reading.text, out.mode, out.layout));
  if (out.mode === 'athletic') {
    if (Array.isArray(bp.modules) && bp.modules.length) out.modules = [...new Set([...(reading.mode === 'athletic' ? reading.modules : []), ...bp.modules])];
    if (typeof bp.escape === 'boolean') {
      const localEscape = reading.mode === 'athletic' && reading.escape;
      const returning = flowAsked({text:reading.text},'athletic').includes('topdown');
      // Returning down a tower is not an escape from rising lava. Old saved
      // AI answers used escape as a substitute for that return flow.
      out.escape = localEscape || (bp.escape && !returning);
    }
  } else { out.modules = [...new Set([...(reading.modules||[]),...(bp.modules||[])])].filter(id=>MODULES[id]); out.escape = false; }
  out.reading = { ...out.reading, ai: { layout: bp.layout || null, modules: bp.modules || [], escape: bp.escape ?? null } };
  return out;
}

// For each cut-off place, build a stair (or a short plank) from the nearest reached spot.
function repairReachability(objects, plan, analysis, theme, stageId, round) {
  const { nav, unreachable } = analysis;
  const spawnNode = nav.nodeAt(plan.anchors.spawn[0], plan.anchors.spawn[2], plan.anchors.spawn[1], 0.3);
  const reached = nav.search(spawnNode);
  const out = [], notes = [];
  for (const target of unreachable) {
    const tNode = target.node >= 0 ? target.node : nav.nodeAt(target.p[0], target.p[2], target.p[1], 0.6);
    if (tNode < 0) continue;
    const comp = nav.search(tNode);
    let best = null;
    // Bound the candidate product: dense multi-storey plans previously spent
    // minutes trying every pair of standing spots in a failed repair.
    const stride = Math.max(2, Math.ceil(nav.nodes.length / 500));
    for (let i = 0; i < nav.nodes.length; i += stride) {
      if (!reached.reached(i)) continue;
      const a = nav.nodes[i];
      for (let j = 0; j < nav.nodes.length; j += stride) {
        if (!comp.reached(j)) continue;
        const b = nav.nodes[j];
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        const dh = Math.abs(a.h - b.h);
        if (d < 1 || d > 14) continue;
        const need = dh / 0.3 * 0.4; // horizontal run a stair of this rise needs
        const score = Math.abs(d - need) + d * 0.2;
        if (!best || score < best.score) best = { a, b, score };
      }
    }
    if (!best) continue;
    const low = best.a.h <= best.b.h ? best.a : best.b, high = low === best.a ? best.b : best.a;
    const k = new Kit(theme, null);
    const ry = Math.atan2(-(high.x - low.x), -(high.z - low.z));
    const run = Math.hypot(high.x - low.x, high.z - low.z);
    k.at(low.x, low.h, low.z, ry, kk => {
      if (high.h - low.h > 0.3) stairs(kk, { width: 2.2, rise: high.h - low.h, run, color: shade(theme.path, 0.95) });
      else kk.floor([0, -0.1, -run / 2], [2.2, 0.2, run + 0.6], theme.wood);
    });
    const center = [low.x, low.h + (high.h - low.h) / 2, low.z];
    out.push({
      id: `dio_${stageId}_fix${round}_${out.length}`, name: `自動補修: ${target.name}への階段`, role: 'diorama', type: 'diorama',
      pos: center, rot: [0, 0, 0], size: [2.4, Math.max(0.4, high.h - low.h), run + 0.6], color: null,
      diorama: { stage: stageId, kind: 'repair', title: `${target.name}への補修階段`, parts: k.parts.map(p => ({ ...p, p: p.p.map((v, i) => v - center[i]) })), colliders: k.colliders.map(c => ({ ...c, p: c.p.map((v, i) => v - center[i]) })), anims: [], hazards: [] },
    });
    notes.push(`${target.name}へ行けなかったため、${Math.round(run * 10) / 10}m・高さ${Math.round((high.h - low.h) * 10) / 10}mの階段を追加`);
  }
  return out.length ? { objects: out, notes } : null;
}
// (2026-12-07, docs chapter 63) a rebuilt building's own checks come from its build (planPatch.js)
registerPlanBuilder(request => generateDiorama(request));
