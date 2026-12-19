// The AI's job is the high-level design only (mode, world, mood, naming, colour accents) — never coordinates.
// Geometry, routes and playability stay with the deterministic builder and the checker.
import { THEMES } from './themes.js';
import { wantsUnderwater, underwaterWorld, underwaterShape } from './underwaterCatalog.js';
import { outdoorWorld, outdoorType } from './outdoorCatalog.js';
import { LAYOUTS } from './layouts.js';
import { MODULES } from './plans/course.js';
import { resolveCourseModule } from './plans/courseFinal.js';
import { resolveCourseShape } from './plans/courseFinalShapes.js';
import { COURSE_SHAPES } from './plans/course.js';
import { REQUIREMENTS_SCHEMA, requirementsPrompt, readRequirements } from './requirements.js';
import { TUNING_SCHEMA, tuningPrompt, readTuning } from './tuning.js';
import { CONTENTS_SCHEMA, contentsPrompt, readContents } from './contents.js';
import { SKELETON_SCHEMA, skeletonPrompt, readSkeleton } from './skeleton.js';
import { TOWN_SCHEMA, townPrompt, readTown } from './town.js';
import { FLOW_SCHEMA, flowPrompt, readFlow } from './flow.js';
import { VERTICAL_SCHEMA, verticalPrompt, readVertical } from './vertical.js';
import { EDIT_SCHEMA, editPrompt, readEditAI } from './editWords.js';
import { PROXY_STOP_KINDS, ownKeyOutcome } from '../core/aiRoute.js';

// (2026-11-18) the assembled skeleton is not a type the AI picks: it answers the skeleton field instead
const LAYOUT_IDS = [...new Set(Object.values(LAYOUTS).flatMap(l => Object.keys(l).filter(id => !l[id].assembled)))];

export const BLUEPRINT_SCHEMA = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: ['fps', 'free', 'athletic'] },
    theme: { type: 'string' },
    mood: { type: 'string', enum: ['day', 'sunset', 'night', 'morning'] },
    water: { type: 'boolean' },
    // (2026-12-14, ch.79) no enum here: with ~98 layout ids Google refused the whole schema (400 "too much branching").
    // The prompt lists the ids, and readBlueprint keeps only a known id (else auto).
    layout: { type: 'string' },
    modules: { type: 'array', items: { type: 'string' } },
    escape: { type: 'boolean' },
    on_topic: { type: 'boolean' },
    title: { type: 'string' },
    concept: { type: 'string' },
    palette: {
      type: 'object',
      properties: Object.fromEntries(['trim', 'ground', 'path', 'plaza', 'grass', 'water', 'glow', 'teamA', 'teamB'].map(k => [k, { type: 'string' }])),
    },
    // what the request asks for beyond the menu above (requirements.js); read in the same call, checked after the build
    requirements: REQUIREMENTS_SCHEMA,
    // the type's numbers (tuning.js): size, length, difficulty, minutes, players; never coordinates
    tuning: TUNING_SCHEMA,
    // what goes in the stage (contents.js): the centre piece, scenery things and rooms; never coordinates
    contents: CONTENTS_SCHEMA,
    // (2026-11-18, docs chapter 44) the layout the request asks for: a shape, a count and the areas, never coordinates
    skeleton: SKELETON_SCHEMA,
    // (2026-12-07, docs chapter 62) a whole town or island: its areas, how they join, its size; never coordinates
    town: TOWN_SCHEMA,
    // (2026-12-09, docs chapter 68) the flow of play asked for: kinds only (鍵と扉・近道・上から下へ…), never places
    flow: FLOW_SCHEMA,
    // (2026-12-09, docs chapter 69) places that go up and down: names only (地下・塔・洞窟・崖の上の道…), never heights
    vertical: VERTICAL_SCHEMA,
  },
  required: ['mode', 'theme', 'mood', 'water', 'layout', 'modules', 'escape', 'on_topic', 'title', 'concept', 'requirements', 'tuning', 'contents', 'skeleton'],
};

export function blueprintPrompt(text, { mode } = {}) {
  const themes = Object.entries(THEMES).filter(([,t])=>!t.outdoor).map(([id, t]) => `- ${id}: ${t.name}`).join('\n');
  return [
    'あなたはゲームのレベルデザイナーです。次の依頼文を読み、ステージの設計図をJSONで返してください。座標や個数は書きません（形と配置はプログラムが作ります）。',
    `依頼文: 「${text}」`,
    mode && mode !== 'auto' ? `モードは利用者が「${mode}」に指定済みです。` : 'mode: 対戦・撃ち合い・拠点なら fps、ジャンプ・障害物・コースなら athletic、街や景色を歩いて楽しむなら free。',
    '世界観 theme は次から最も近いものを1つ選ぶ:',
    themes,
    'layout: マップの型（骨格）。依頼に合うものを選び、決め手がなければ auto。モードごとの候補:',
    ...Object.entries(LAYOUTS).map(([m, l]) => `  ${m}: ` + Object.entries(l).filter(([, d]) => !d.assembled&&!d.outdoor&&!d.final).map(([id, d]) => `${id}=${d.name}`).join(' / ')),
    '一覧にないコースの全体形も、短い日本語の呼び名で返してよい（例：馬蹄形のコース）。既知の形へ手元で照合する。',
    '全部が水中、海の底を進む、沈没船や海底洞窟の探検は athletic の layout に「水中ステージ」、theme に場所の短い呼び名を書く。形が指定されたら layout に「水中ステージ・分岐合流」のように書く。途中だけ潜る時は既存の水中区間。世界と形の一覧や座標は不要。自由は入れる水、FPSは落ちる水のまま。',
    'アスレチックで水の上を渡る依頼は、足場の下に落ちる水を置く陸のコース。水中ステージにはしない。ほかの世界の指定を優先し、なければ水辺の世界。途中で潜る依頼もあれば水中区間を併用する。',
    '追加の屋外世界・型・骨格は一覧にないものも、theme/layout/skeleton.shape に依頼の場所や大きな形を短い日本語で書いてよい。湿地の木道、北欧の漁港、三日月の湾など。既知の名前を手元で照合する。合わなければ auto。座標は書かない。',
    '  （fps の bomb2/bomb3 は攻撃側と防衛側に分かれてサイトに爆弾を設置する型、control は中央を奪い合う型、threelane は拠点どうしを3ルートで結ぶ型。athletic の factory はベルトコンベア→回る歯車→バネと吊り足場→時計塔のリフトと開閉足場、の4区画に隠しスターの寄り道がある型、tower は塔の周りを登る型、loop/serpentine/spiral/zigzag は通り道の形。free の canal は運河と2本の橋で一周、hill は段々の丘、lake は湖と島、oldtown は路地と広場）',
    '  （追加の型：fps の vertical は2階建てと屋上のある建物の吹き抜けを上下から取り合う縦の戦い、indoor は部屋と廊下が扉でつながる屋内中心の近距離戦、push は1本の長い道で中央の貨車を相手の陣地へ押し合う型。free の harbor は海に面した港町（岸壁・桟橋・防波堤の灯台が主題のとき。港町でも坂道・石段・斜面が主題なら hill）、valley は両側が崖の谷間の村（川と滝と橋）、walled は城壁と堀に囲まれ門から入る町、terraces は段々畑・棚田の山村。athletic の side は横に進む一本道（横スクロール風）、descent は高い岩山の頂上から段差を降りて下っていくコース（マグマや水が迫ってきて逃げる依頼には使わない）、fork は途中で難しい道とやさしい道に分かれて合流するコース。上と下の両方に当てはまるなら依頼の主題に近い方を選ぶ）',
    '  （さらに追加の型：fps の river は川を挟んで撃ち合い、橋2本と浅瀬でしか渡れない型、sniper は長い谷と両側の尾根の狙撃台で遠くまで見通す狙撃の谷、crossing は大通りが十字に交わる十字路を4方向から取り合う市街戦。free の islands は海に浮かぶ小島を橋と舟橋でつなぐ島めぐり（湖を囲む町で真ん中の島が1つなら lake）、forest は深い森の中を曲がりくねる小道で遺跡や泉を巡る型、stacked は店の屋根が上の通りになり、下の路地と上下に重なる市場の路地。athletic の race は同じ仕掛けが並ぶ2本の道で競争するコース、sky は通路がなく空に浮かぶ小島を跳び移っていくコース、tiers は3段の甲板が重なり、落ちても下の段からやり直せる多段コース。sky と tiers はマグマや水が迫る依頼には使わない）',
    '  （迷いやすい例：「狙撃」があっても谷・尾根・見通しが主題でなく撃ち合いの場所だけなら他の型でもよい。「島」でも小島がいくつも並び島から島へ渡るなら free は islands、athletic で跳び移るなら sky。「段」でも落ちても下の段・重なった段なら tiers、往復しながら三段に登るなら zigzag。「市場の路地」でも上と下の通りが重なるなら stacked、平らな路地と広場なら oldtown。「遺跡」でも森の小道を巡るなら forest、湖に浮かぶ神殿なら lake）',
    '  （迷いやすい例：「港町」でも坂道・石段・斜面に家が張りつく町なら hill、灯台・桟橋・岸壁・漁船が出てくれば harbor。「段々」でも田んぼ・棚田・茶畑なら terraces、家並みの段なら hill。「城」があっても城壁や堀に囲まれた町なら walled。「谷」「崖に挟まれた」なら valley）',
    '  （遊び方の型：fps の rally は車・バギーで走り回る広い場所の撃ち合い、heist は宝の部屋の宝を守る側と奪う側に分かれる型。free の maze は生け垣の迷路でかくれんぼ・鬼ごっこ、meadow は広い草原を歩く型。athletic の部屋の中で落ちてくるシャンデリアをよけるなら rooms と modules の chandelier）',
    'modules: 依頼に出てくる仕掛けを普通の日本語の短い名前で返す（例：動く足場、ベルトコンベア、落ちる床、つり橋）。アスレチックで途中に潜る・泳ぐ区間、水路をくぐる、沈んだ場所を抜ける依頼は「水中区間」。頼まれない水は落下用のまま。なければ空配列。種類は手元で照合する。',
    'escape: athletic で、マグマや水が下から迫ってきて逃げるような依頼なら true。それ以外は false。',
    'on_topic: 依頼がゲームのステージや場所の話なら true。料理・事務・雑談・意味のない文字列など、ステージと関係がなければ false（その場合も設計図は文章の雰囲気から作る）。',
    'mood: 時間帯（指定がなければ day）。water: 水辺を作るか（「水なし」等がなければ true）。',
    'title: 20字以内の日本語のステージ名（例: 峡谷の水門施設）。concept: 依頼から読み取った狙いを40〜80字の日本語で。',
    'palette: 依頼に色の指定があるときだけ #rrggbb で上書きする色を入れる（例: 青を基調 → trim, plaza）。なければ空オブジェクト。',
    // added last so the instructions above (mode / theme / layout) read exactly as before
    requirementsPrompt(),
    tuningPrompt(),
    contentsPrompt(),
    // (2026-11-18, docs chapter 44) last, so everything above reads exactly as before
    skeletonPrompt(),
    // (2026-12-07, docs chapter 62) last, so everything above reads exactly as before
    townPrompt(),
    // (2026-12-09, docs chapter 68) last, so everything above reads exactly as before
    flowPrompt(),
    // (2026-12-09, docs chapter 69) last, so everything above reads exactly as before
    verticalPrompt(),
  ].join('\n');
}

export function readBlueprint(raw) {
  const bp = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  if (wantsUnderwater(String(bp.layout||'')) || bp.layout === 'underwater') {
    out.layout='underwater';
    out.underwater={world:underwaterWorld(String(bp.theme||'')),shape:underwaterShape(String(bp.layout||''))};
  }
  if (['fps', 'free', 'athletic'].includes(bp.mode)) out.mode = bp.mode;
  if (THEMES[bp.theme]) out.theme = bp.theme;
  else if(outdoorWorld(bp.theme))out.theme=outdoorWorld(bp.theme);
  if (['day', 'sunset', 'night', 'morning'].includes(bp.mood)) out.mood = bp.mood;
  if (typeof bp.water === 'boolean') out.water = bp.water;
  if (typeof bp.layout === 'string' && LAYOUT_IDS.includes(bp.layout)) out.layout = bp.layout;
  else if(outdoorType(bp.layout,out.mode))out.layout=outdoorType(bp.layout,out.mode);
  else if(typeof bp.layout==='string'&&Object.entries(LAYOUTS[out.mode]||{}).some(([,d])=>d.name===bp.layout))out.layout=Object.entries(LAYOUTS[out.mode]).find(([,d])=>d.name===bp.layout)[0];
  else if(resolveCourseShape(bp.layout,COURSE_SHAPES)&&out.mode==='athletic')out.layout=resolveCourseShape(bp.layout,COURSE_SHAPES);
  if (Array.isArray(bp.modules)) out.modules = [...new Set(bp.modules.map(m=>resolveCourseModule(m,MODULES)).filter(Boolean))].slice(0, 6);
  if (typeof bp.escape === 'boolean') out.escape = bp.escape;
  if (typeof bp.on_topic === 'boolean') out.onTopic = bp.on_topic;
  if (typeof bp.title === 'string' && bp.title.trim()) out.title = bp.title.trim().slice(0, 30);
  if (typeof bp.concept === 'string') out.concept = bp.concept.trim().slice(0, 160);
  if (bp.palette && typeof bp.palette === 'object') {
    out.palette = Object.fromEntries(Object.entries(bp.palette).filter(([, v]) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)));
  }
  const requirements = readRequirements(bp.requirements);
  if (requirements) out.requirements = requirements;
  const tuning = readTuning(bp.tuning);
  if (tuning) out.tuning = tuning;
  // kept even when empty: an AI reading that has the field is not read again from the plain words (generate.js)
  if ('contents' in bp) out.contents = readContents(bp.contents);
  const skeleton = readSkeleton(bp.skeleton);
  if (skeleton) out.skeleton = skeleton;
  const town = readTown(bp.town);
  if (town) out.town = town;
  const flow = readFlow(bp.flow);
  if (flow.length) out.flow = flow;
  const vertical = readVertical(bp.vertical);
  if (vertical.length) out.vertical = vertical;
  return out;
}

// 「別の配置で作る」: the same sentence and the same mode as the last build keep that build's AI reading (only the
// placement changes, no AI call). Another sentence or mode, or no reading kept (the AI failed or was off), reads again.
export function reusableBlueprint(session, { text, mode, variation }) {
  const r = session?.request;
  if (!variation || !r?.blueprint) return null;
  return r.text === text && (r.mode || 'auto') === (mode || 'auto') ? r.blueprint : null;
}

// (2026-11-24, docs chapter 48) a press of 「別の配置で作る」 after the AI failed on the same sentence stays with the
// local reading: no AI call, so the reading, title and type do not switch half-way. 「AIでもう一度読む」 (retryAI) asks
// the AI again on purpose.
export function pressKeepsLocal(session, { text, mode, variation, retryAI = false }) {
  const r = session?.request;
  if (!variation || retryAI || !r || r.blueprint) return false;
  // (2026-12-14, ch.79) a proxy that was used up / not ready / signed out says nothing about the sentence: a press asks again
  if (PROXY_STOP_KINDS.includes(r.aiFailed)) return false;
  // (too big is about the length sent, not about what the sentence says: a press asks again too)
  if (r.aiFailed === 'too_big') return false;
  return !!r.aiFailed && r.text === text && (r.mode || 'auto') === (mode || 'auto');
}

// (2026-11-24, docs chapter 48) the AI is often busy (503, measured in output/recheck-2026-11-24/ai-wait): one try on
// the chosen model, then at once one try on another free model (gemini-3.1-flash-lite, checked on the pricing page on
// 2026-11-24), all within one time limit. A success took 2.0-2.9 s, a 503 came back in 1.5-5.0 s.
// (2026-11-26, docs chapter 50) shorter: every success measured so far (13 calls, 11-23 and 11-25) came back in 2.0-2.9 s,
// so the first model gets 4 s (it was 6 s) before the other model is asked, and the whole reading ends within 8 s (it was
// 10 s; the other model still gets at least 4 s). Replaying the 22 recorded calls, no success turns into a failure
// (tools/fix50_ai_wait.mjs).
// (2026-11-26, docs chapter 51) looked at again with every timed call (37: 11-24 to 11-26, tools/fix51_ai_wait.mjs): the
// first model's successes came back in 2.0-3.3 s, the other model's in 2.2-5.4 s, a 503 in 1.5-5.0 s. The limits stay
// (4 s, 8 s), but 4 s is when the other model is asked too, no longer when the first is given up (see requestBlueprint).
export const BLUEPRINT_TIMEOUT_MS = 8000;
export const BLUEPRINT_FIRST_TRY_MS = 4000;
export const BLUEPRINT_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const RETRYABLE = /fetch|network|503|500|overloaded|unavailable|timed? ?out/i;
// what the notice says when the AI did not answer: busy (503, 500), no answer in time (2026-11-26, docs chapter 50:
// said apart from busy, 「AIが答えなかったので」) or something else (key, quota...)
export function blueprintFailure(error) {
  // (2026-12-14, ch.79) a reading through the proxy that did not come back (requestReadingViaProxy)
  if (error?.code === 'AI_PROXY') return PROXY_FAILURES[error.proxyCode] || 'other';
  const text = String(error?.message || error || '');
  if (error?.code === 'AI_TIMEOUT') return 'timeout';
  if (/503|500|overloaded|unavailable/i.test(text) || [500, 503].includes(Number(error?.status))) return 'busy';
  return 'other';
}

// Ask Gemini for the blueprint. Throws on failure; the caller falls back to the local reading.
// `temperature`: the editor keeps 0.3; the measuring tools pass 0 (TEMP=0 / levelStudioDev.temperature) so two runs
// of the same request agree and one before / after pair is enough.
export const EDITOR_TEMPERATURE = 0.3;
// `onCall`: called once for every request sent to the AI (a retry is a call too), for the editor's AI call count
// The whole reading (both tries) ends within `timeoutMs`; the answer says which model read it (`readBy`).
// (2026-12-07, docs chapter 63) `prompt` / `schema` / `read`: the same two-model reading for another question (the
// one-sentence rebuild of a chosen place, requestEditReading below); left out, the blueprint as before
export const cloudReadingEnabled = ({ aiMode, apiKey, useAI = true, localReading = false }) => aiMode === 'gemini' && !!apiKey?.trim() && !!useAI && !localReading;

export async function requestBlueprint({ GoogleGenerativeAI, apiKey, aiMode = 'gemini', model, text, mode, signal, timeoutMs = BLUEPRINT_TIMEOUT_MS, firstTryMs = BLUEPRINT_FIRST_TRY_MS, fallbackModel = BLUEPRINT_FALLBACK_MODEL, temperature = EDITOR_TEMPERATURE, onCall = null, prompt = null, schema = BLUEPRINT_SCHEMA, read = readBlueprint }) {
  if (!cloudReadingEnabled({ aiMode, apiKey })) throw new Error('このAI設定では手元の読み取りを使います');
  const genAI = new GoogleGenerativeAI(apiKey);
  const config = { temperature, maxOutputTokens: 2048, responseMimeType: 'application/json', responseSchema: schema };
  const models = [model, fallbackModel && fallbackModel !== model ? fallbackModel : model];
  if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
  // (2026-11-26, docs chapter 51) the first model is no longer cut off at `firstTryMs`: from then on the other model is
  // asked too, and the first answer of either (until `timeoutMs`) is taken. A busy answer (503) still asks the other
  // model at once. So a first model that answers late (3.3 s on 11-26, the slowest recorded) is never thrown away, and a
  // busy day waits no longer than before (`timeoutMs`, 8 s). (The same model twice, with no other model: 0.5 s apart.)
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tries = [];
    let done = false, lastError = null, hedge = null;
    const timeoutError = () => Object.assign(new Error(`AIの応答が${Math.round(timeoutMs / 1000)}秒以内に返りませんでした`), { code: 'AI_TIMEOUT' });
    const finish = (error, value) => {
      if (done) return;
      done = true;
      clearTimeout(deadline); clearTimeout(hedge);
      signal?.removeEventListener('abort', onAbort);
      for (const t of tries) t.controller.abort();
      if (error) reject(error); else resolve(value);
    };
    const onAbort = () => finish(lastError || new DOMException('aborted', 'AbortError'));
    signal?.addEventListener('abort', onAbort, { once: true });
    // (every try that ended has ended the reading already, unless one is still asked: then it is no answer in time)
    const deadline = setTimeout(() => finish(timeoutError()), timeoutMs);
    const retryable = error => RETRYABLE.test(String(error?.message || error)) || [500, 503].includes(Number(error?.status));
    const ask = attempt => {
      if (done || tries[attempt] || Date.now() - started > timeoutMs - 1000) return false;
      const t = { controller: new AbortController(), over: false };
      tries[attempt] = t;
      onCall?.();
      const m = genAI.getGenerativeModel({ model: models[attempt], generationConfig: config });
      Promise.resolve().then(() => m.generateContent([prompt ?? blueprintPrompt(text, { mode })], { signal: t.controller.signal })).then(result => {
        if (done) return;
        let bp;
        try { bp = { ...read(JSON.parse(result.response.text())), readBy: models[attempt] }; } catch (error) { t.over = true; lastError = error; return settle(attempt, error); }
        finish(null, bp);
      }, error => { if (done) return; t.over = true; lastError = error; settle(attempt, error); });
      return true;
    };
    // a try ended without an answer: the other model now (if it was not asked yet), else wait for the one still asked
    const settle = (attempt, error) => {
      if (!retryable(error)) return finish(error);
      if (attempt === 0 && !tries[1]) {
        clearTimeout(hedge);
        const go = () => { if (!ask(1) && tries.every(x => x.over)) finish(lastError); };
        if (models[1] === models[0]) hedge = setTimeout(go, 500); else go();
        return;
      }
      if (tries.every(x => x.over)) finish(lastError);
    };
    ask(0);
    hedge = setTimeout(() => ask(1), Math.min(firstTryMs, timeoutMs));
  });
}

// (2026-12-07, docs chapter 63) the AI reads a one-sentence change of the chosen place into words (no coordinates);
// a shorter wait than a whole stage's blueprint (a small answer)
export function requestEditReading({ text, selected = '', unitHint = '', ...rest }) {
  return requestBlueprint({ timeoutMs: 6000, firstTryMs: 3000, ...rest, text, prompt: editPrompt(text, { selected, unitHint }), schema: EDIT_SCHEMA, read: raw => readEditAI(raw, text) });
}

// (2026-12-14, ch.79) the same reading through the AI proxy (signed in, no own key): the server builds the prompt from
// the sentence and asks the models in turn; the answer text is read here as the own-key answer is. One call per
// reading (no hedge: the server asks the other model). Any failure throws an AI_PROXY error (the caller reads locally);
// `onUsage` gets the server's usage whenever it comes back, with an answer or with a failure. `onCall` counts a request
// unless the server says it never asked Google (signed out, not ready, a limit, too big, a bad request).
// (2026-12-15, ch.80) `onOwnKey(ownKey, usage)` hears when the registered key was skipped and the owner's key answered,
// before the answer is read (that call is counted even when its text cannot be read); a failure after the registered
// key was tried keeps `ownKey` on the thrown error. `ownKeyExpected`: the page's kept usage shows a registered key, so
// an owner-key path without a reason is 'missing'. `onUsage(usage, via)` also hears which key's path was taken.
// (2026-12-14, ch.79) exported for scoring through the proxy, which counts its call the same way
export const PROXY_NOT_ASKED = ['signed_out', 'not_ready', 'user_limit', 'site_limit', 'too_big', 'bad_request', 'bad_origin'];
const PROXY_FAILURES = { user_limit: 'limit', site_limit: 'site_limit', not_ready: 'not_ready', signed_out: 'signed_out', ai_timeout: 'timeout', timeout: 'timeout', ai_busy: 'busy', too_big: 'too_big' };
// (2026-12-14, ch.79) the server's caps for the edit's extra pieces (functions/_lib/aiProxy.js CAPS): a longer piece name
// or unit hint is cut here (by code points) so it never makes the whole edit fail as too big
const PROXY_EDIT_CAPS = { selected: 60, unitHint: 40 };
const cutCodePoints = (s, max) => [...String(s ?? '')].slice(0, max).join('');
export async function requestReadingViaProxy({ proxy, kind, text, mode, selected = '', unitHint = '', signal, onCall = null, onUsage = null, onOwnKey = null, ownKeyExpected = false }) {
  const request = kind === 'edit'
    ? { kind, text, selected: cutCodePoints(selected, PROXY_EDIT_CAPS.selected), unitHint: cutCodePoints(unitHint, PROXY_EDIT_CAPS.unitHint) }
    : { kind: 'blueprint', text, mode };
  const result = await proxy.ask(request, { signal });
  if (!PROXY_NOT_ASKED.includes(result?.code)) onCall?.();
  if (result?.usage) onUsage?.(result.usage, result.via);
  const ownKey = ownKeyOutcome(result, ownKeyExpected);
  if (!result?.ok) {
    const code = result?.code || 'bad_response';
    throw Object.assign(new Error(code), { code: 'AI_PROXY', proxyCode: code, usage: result?.usage, ...(ownKey ? { ownKey } : {}) });
  }
  if (ownKey) onOwnKey?.(ownKey, result.usage);
  const raw = JSON.parse(result.text);
  return { ...(kind === 'edit' ? readEditAI(raw, text) : readBlueprint(raw)), readBy: result.model };
}

// (2026-11-24, docs chapter 48) for checking the editor without AI calls (window.levelStudioDev.aiFail = 'busy' |
// 'hang'): a stand-in for the AI library that answers 503 at once, or never answers. Nothing is sent.
export function failingAI(kind = 'busy') {
  return class {
    getGenerativeModel({ model }) {
      return { generateContent: (_, { signal } = {}) => new Promise((_, reject) => {
        const fail = () => reject(Object.assign(new Error(`[GoogleGenerativeAI Error]: [503 Service Unavailable] ${model} (stand-in)`), { status: 503 }));
        if (kind === 'hang') signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
        else setTimeout(fail, 300);
      }) };
    }
  };
}
