// Generation evaluation harness.
//   node tools/eval_generation.mjs                  replay saved responses (no API calls)
//   node tools/eval_generation.mjs --live           call Gemini once for cases with no saved response
//   node tools/eval_generation.mjs --live --repair-live   also allow one repair call when validation rejects a draft
//   node tools/eval_generation.mjs --refresh ID     re-generate one case live (overwrites its saved response)
//   node tools/eval_generation.mjs --refresh-all [--max-calls N]  re-generate every case live; N design calls per case (default 2: one design plus the automatic re-read of the request)
//   node tools/eval_generation.mjs --repair-only ID  keep the saved design, make ONE live repair call (max 1 call per case)
//   node tools/eval_generation.mjs --only ID,ID     limit to some cases
//   --review              also run the app's review step (replays saved reviews; none saved = needs a review call)
//   --review-live         with --review: call Gemini for the review only when none is saved (max 2 per case); the design stays as saved
//   --model ID            model to evaluate (default gemini-2.5-flash; other models keep their own responses/ and report files)
//   --runs N              generate each case N times (ids get __r1..__rN)
//   --cases PATH          case file (default eval/cases.json; a case may name an "image" path)
// Live calls stop for the whole run as soon as Google confirms a per-day quota is exhausted (a bare 429 is not assumed to be daily).
// Saved responses live in eval/responses. A previous report.json is kept as report.prev.json and compared.
import fs from 'node:fs';
import { loadEnv } from 'vite';
import { validateObjects, checkCollisions, calculateRank } from '../src/core/rules.js';
import { getModeSchemas } from '../src/core/generationSchemas.js';
import { buildGenerationPrompt } from '../src/core/generationPrompt.js';
import { inspectDirectGenerationDraft } from '../src/core/directGenerationValidation.js';
import { GENERATION_BRIEF_SCHEMA, GENERATION_REVIEW_SCHEMA, generateFaithfulStage, inspectRequirements } from '../src/core/generationFidelity.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { surfaceTop } from '../src/core/spatialGeometry.js';

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const value = name => args.includes(name) ? args[args.indexOf(name) + 1] : null;
const withReview = flag('--review') || flag('--review-live'), reviewLive = flag('--review-live'), refreshAll = flag('--refresh-all'), maxCalls = Number(value('--max-calls')) || 0;
const live = flag('--live') || !!value('--refresh') || refreshAll, repairLive = flag('--repair-live');
const only = value('--only')?.split(','), refresh = value('--refresh'), repairOnly = value('--repair-only')?.split(',') || [];
const DEFAULT_MODEL = 'gemini-2.5-flash', MODEL = value('--model') || DEFAULT_MODEL, DELAY_MS = 8000;
const RUNS = Number(value('--runs')) || 1, CASES_FILE = value('--cases') || 'eval/cases.json';
const DIR = MODEL === DEFAULT_MODEL ? 'eval/responses' : `eval/responses/${MODEL}`, SUFFIX = MODEL === DEFAULT_MODEL ? '' : `.${MODEL}`;
fs.mkdirSync(DIR, { recursive: true });
let dailyExhausted = false;
const key = loadEnv('development', process.cwd(), 'VITE_').VITE_GEMINI_API_KEY;

const stageSchema = getModeSchemas('free').fullObjectsSchema;

const baseCases = JSON.parse(fs.readFileSync(CASES_FILE, 'utf8')).filter(c => !only || only.includes(c.id));
const cases = RUNS > 1 ? baseCases.flatMap(c => Array.from({ length: RUNS }, (_, i) => ({ ...c, id: `${c.id}__r${i + 1}` }))) : baseCases;
const file = (id, kind = 'response') => `${DIR}/${id}${kind === 'repair' ? '.repair' : kind === 'review' ? '.review' : ''}.json`;
const read = path => fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, 'utf8')) : null;

const imagePart = path => ({ inlineData: { mimeType: /\.png$/i.test(path) ? 'image/png' : 'image/jpeg', data: fs.readFileSync(path).toString('base64') } });
async function callGemini(prompt, schema, image, seen) {
  if (dailyExhausted) throw new Error('DAILY_QUOTA_SKIPPED');
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(120000),
    // Models without a thinking budget setting reject it; 2.5-family models accept it.
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, ...(image ? [imagePart(image)] : [])] }], generationConfig: { maxOutputTokens: 8192, ...(/2\.5/.test(MODEL) ? { thinkingConfig: { thinkingBudget: 1024 } } : {}), temperature: 0.2, responseMimeType: 'application/json', responseSchema: schema } }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    if (response.status === 429 && /PerDay/i.test(text)) { dailyExhausted = true; throw new Error('PROVIDER_429_DAILY'); }
    throw new Error('PROVIDER_' + response.status);
  }
  const body = await response.json();
  if (body.modelVersion) seen?.add(body.modelVersion);
  return JSON.parse(body.candidates[0].content.parts.filter(p => !p.thought && p.text).map(p => p.text).join(''));
}

function classify(message) {
  if (/DAILY_QUOTA|PROVIDER_429_DAILY/.test(message)) return 'daily_quota';
  if (/PROVIDER_(429|503)/.test(message)) return 'api_limit_unconfirmed';
  if (/PROVIDER_/.test(message)) return 'api_error';
  if (/CALL_BUDGET/.test(message)) return 'call_budget';
  if (/NEEDS_REVIEW_CALL/.test(message)) return 'needs_review_call';
  if (/設計目標の確認|確認根拠/.test(message)) return 'review_rejected';
  if (/NEEDS_REPAIR/.test(message)) return 'needs_repair_call';
  if (/範囲外/.test(message)) return 'out_of_bounds';
  if (/尾根の端部|平場がありません|開けた地形/.test(message)) return 'direction';
  if (/勾配|坂/.test(message)) return 'slope';
  if (/groundが/.test(message)) return 'ground_missing';
  if (/要求不一致|取りこぼし|個数/.test(message)) return 'requirement';
  if (/経路|到達|歩行/.test(message)) return 'route';
  if (/標高が(矛盾|一致)/.test(message)) return 'height_conflict';
  return 'other';
}

function terrainMetrics(objects) {
  const terrain = objects.find(o => o.id === '__generated_terrain');
  if (!terrain) return null;
  const [w, , d] = terrain.size, step = 2, slopes = [];
  for (let x = -w / 2 + step; x < w / 2 - step; x += step) for (let z = -d / 2 + step; z < d / 2 - step; z += step) {
    const y = surfaceTop(terrain, terrain.pos[0] + x, terrain.pos[2] + z), yx = surfaceTop(terrain, terrain.pos[0] + x + step, terrain.pos[2] + z), yz = surfaceTop(terrain, terrain.pos[0] + x, terrain.pos[2] + z + step);
    if ([y, yx, yz].every(Number.isFinite)) slopes.push(Math.hypot(yx - y, yz - y) / step);
  }
  slopes.sort((a, b) => a - b);
  const heights = terrain.terrainProfile.surfaceGrid.heights;
  return { relief: +(terrain.size[1] * (Math.max(...heights) - Math.min(...heights))).toFixed(1), meanSlope: +(slopes.reduce((s, v) => s + v, 0) / (slopes.length || 1)).toFixed(2), p95Slope: +(slopes[Math.floor(slopes.length * 0.95)] || 0).toFixed(2), color: terrain.color };
}

const results = [];
for (const [index, item] of cases.entries()) {
  let saved = read(file(item.id)), savedRepair = read(file(item.id, 'repair'));
  const needLive = (live && !saved) || refresh === item.id || refreshAll;
  // A freshly generated design must not meet the review or repair saved for an earlier design of this case.
  if (needLive) for (const kind of ['review', 'repair']) { const stale = file(item.id, kind); if (fs.existsSync(stale)) fs.rmSync(stale); }
  if (needLive) savedRepair = null;
  // The projects folder must show the latest run only: a case that no longer passes leaves no file behind.
  fs.rmSync(`eval/projects${SUFFIX.replace('.', '/')}/${item.id}.json`, { force: true });
  const repairing = repairOnly.includes(item.id);
  const seenModels = new Set();
  const row = { id: item.id, source: needLive ? 'live' : repairing ? 'replay+repair' : 'replay', calls: 0 };
  const started = Date.now();
  if (!saved && !needLive) { results.push({ ...row, status: 'no_response' }); continue; }
  const basePrompt = buildGenerationPrompt({ request: item.request, theme: item.theme, mode: 'free', hasImage: !!item.image });
  const paired = createPairedStageDesigner({ basePrompt,
    requestDesign: async prompt => {
      if (!needLive) return saved;
      if (!key) throw new Error('NO_KEY');
      if (dailyExhausted) throw new Error('DAILY_QUOTA_SKIPPED'); // nothing is sent, so nothing is counted
      if (row.calls >= (maxCalls || 2)) throw new Error('CALL_BUDGET');
      row.calls++;
      const result = await callGemini(prompt, { type: 'object', properties: { brief: GENERATION_BRIEF_SCHEMA, stage: stageSchema }, required: ['brief', 'stage'] }, item.image, seenModels);
      fs.writeFileSync(file(item.id), JSON.stringify(result, null, 2));
      await new Promise(r => setTimeout(r, DELAY_MS));
      return result;
    },
    requestRepair: async prompt => {
      if (!needLive && !repairing && savedRepair) return savedRepair;
      fs.writeFileSync(file(item.id, 'repair').replace('.json', '.prompt.txt'), prompt.slice(prompt.lastIndexOf('問題:')));
      if (!((needLive && repairLive) || repairing) || (repairing && row.calls >= 1)) throw new Error('NEEDS_REPAIR');
      if (row.calls >= 2) throw new Error('CALL_BUDGET');
      row.calls++;
      const stage = await callGemini(prompt, stageSchema, item.image, seenModels);
      fs.writeFileSync(file(item.id, 'repair'), JSON.stringify(stage, null, 2));
      await new Promise(r => setTimeout(r, DELAY_MS));
      return stage;
    } });
  const savedReviews = read(file(item.id, 'review')) || [];
  let reviewCursor = 0, reviewCalls = 0;
  const requestReview = withReview ? async prompt => {
    if (reviewCursor < savedReviews.length) return savedReviews[reviewCursor++];
    if (!reviewLive) { row.reviewMissing = true; throw new Error('NEEDS_REVIEW_CALL'); }
    if (dailyExhausted) throw new Error('DAILY_QUOTA_SKIPPED');
    if (reviewCalls >= 2) throw new Error('CALL_BUDGET');
    reviewCalls++; row.calls++;
    const response = await callGemini(prompt, GENERATION_REVIEW_SCHEMA, item.image, seenModels);
    savedReviews.push(response); reviewCursor++;
    fs.writeFileSync(file(item.id, 'review'), JSON.stringify(savedReviews, null, 2));
    await new Promise(r => setTimeout(r, DELAY_MS));
    return response;
  } : undefined;
  try {
    const result = await generateFaithfulStage({ request: item.request, theme: item.theme, mode: 'free', hasImage: !!item.image, signal: AbortSignal.timeout(180000), basePrompt, normalize: validateObjects,
      validateStage: (objects, raw) => inspectDirectGenerationDraft(objects, 'free', raw), requestBrief: paired.requestBrief, requestDraft: paired.requestDraft, requestReview });
    // Keep the finished stage so it can be opened in the editor (開く) and judged by eye.
    fs.mkdirSync(`eval/projects${SUFFIX.replace('.', '/')}`, { recursive: true });
    fs.writeFileSync(`eval/projects${SUFFIX.replace('.', '/')}/${item.id}.json`, JSON.stringify({ metadata: { game_mode: 'free', design_rationale: result.design_rationale }, objects: result.objects }));
    const roles = {};
    for (const o of result.objects) roles[o.role] = (roles[o.role] || 0) + 1;
    const collisions = checkCollisions(result.objects), rationale = result.design_rationale;
    const nav = rationale.generation_navigation;
    Object.assign(row, { status: 'ok', repairedByCall: !!(needLive ? repairLive && row.calls > 1 : repairing ? row.calls > 0 : savedRepair), localFixes: (rationale.generation_assembly?.changes || []).filter(c => c.kind === 'terrainFeatureFitted').length,
      material: rationale.terrain_compilation?.source?.material || '平坦', objects: result.objects.length, roles, collisions, rank: calculateRank(result.objects, collisions).rank, navigation: nav ? { status: nav.status, reachable: nav.reachable?.length ?? null, unreachable: nav.unreachable?.length ?? null } : null,
      dressing: rationale.terrain_dressing ? { trees: rationale.terrain_dressing.trees, plants: rationale.terrain_dressing.plants, rocks: rationale.terrain_dressing.rocks } : null,
      terrain: terrainMetrics(result.objects), colorAdjusted: !!rationale.terrain_compilation?.colorAdjustment });
    // Fidelity is judged apart from structure: a stage that walks fine can still lack what was asked or shown.
    const brief = rationale.generation_contract, review = rationale.generation_review;
    const unmet = brief ? inspectRequirements(result.objects, brief, rationale.terrain_compilation).filter(r => !r.passed).map(r => `${r.kind}/${r.role}`) : [];
    const failedGoals = review ? review.checks.filter(c => !c.passed).map(c => brief.designGoals[c.index]?.description || `目標${c.index}`) : [];
    const imageGoals = brief ? brief.designGoals.map((g, index) => ({ g, index })).filter(({ g }) => g.source === 'image') : [];
    row.fidelity = { status: unmet.length || failedGoals.length || review?.omissions?.length ? 'missing' : review ? 'ok' : 'unverified', unmetRequirements: unmet, failedGoals, omissions: review?.omissions || [],
      imageFeatures: imageGoals.length ? `${imageGoals.filter(({ index }) => review?.checks.find(c => c.index === index)?.passed).length}/${imageGoals.length}` : null };
  } catch (error) {
    Object.assign(row, { status: 'failed', category: row.reviewMissing && classify(error.message) === 'needs_repair_call' ? 'needs_review_call' : classify(error.message), reason: error.message.split('\n')[0].slice(0, 160), detail: error.message.slice(0, 900) });
  }
  row.modelVersions = [...seenModels];
  if (row.terrain && !item.flat) row.monotone = row.terrain.relief < 1.5 && row.terrain.p95Slope < 0.15;
  // Three separate judgements; the stage counts as complete only when none of them is lacking (S and SS included).
  // The automatic look metrics are only a hint. Complete needs a recorded visual check (eval/visual-checks.json: { "<id>": { "ok": true, "note": "..." } }):
  // a stage nobody has looked at is never recorded as complete, whatever its rank.
  if (row.status === 'ok') {
    const checks = read('eval/visual-checks.json') || {}, checked = checks[item.id];
    row.visual = checked ? { status: checked.ok ? 'ok' : 'problem', note: checked.note || '' } : { status: 'unchecked', note: '' };
    row.structureOk = passed(row); row.visualProxyOk = !row.monotone;
    row.complete = row.structureOk && row.fidelity?.status === 'ok' && row.visualProxyOk && row.visual.status === 'ok';
  }
  row.seconds = +((Date.now() - started) / 1000).toFixed(1);
  results.push(row);
  console.log(`${row.status === 'ok' ? 'OK ' : 'NG '} ${item.id} ${row.status === 'ok' ? `rank ${row.rank}, ${row.objects} objects` : row.category + ': ' + row.reason}`);
}

// ---- report ----
const measured = results.filter(r => r.status !== 'no_response');
function passed(r) { return r.status === 'ok' && (r.collisions === 0 || ['SS', 'S', 'A'].includes(r.rank)) && (!r.navigation || r.navigation.unreachable === 0 || r.navigation.unreachable === null); }
const summary = { total: measured.length, generated: measured.filter(r => r.status === 'ok').length, passed: measured.filter(passed).length,
  firstTry: measured.filter(r => r.status === 'ok' && !r.repairedByCall).length, complete: measured.filter(r => r.complete).length,
  fidelity: ['ok', 'unverified', 'missing'].map(k => [k, measured.filter(r => r.fidelity?.status === k).length]), apiCalls: measured.reduce((s, r) => s + r.calls, 0),
  failures: Object.entries(measured.filter(r => r.status === 'failed').reduce((m, r) => (m[r.category] = (m[r.category] || 0) + 1, m), {})) };
const previous = read(`eval/report${SUFFIX}.json`);
if (previous) fs.writeFileSync(`eval/report${SUFFIX}.prev.json`, JSON.stringify(previous, null, 2));
fs.writeFileSync(`eval/report${SUFFIX}.json`, JSON.stringify({ date: new Date().toISOString(), model: MODEL, summary, results }, null, 2));

const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
const lines = ['# 生成評価レポート', '', `実行: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} / モデル: ${MODEL}`, '',
  `| 指標 | 値 |`, `| --- | --- |`, `| 評価した指示 | ${summary.total} |`, `| 生成できた(検証を通過) | ${summary.generated} (${pct(summary.generated, summary.total)}) |`,
  `| 1回の呼び出しで通過(修復の再呼び出しなし) | ${summary.firstTry} (${pct(summary.firstTry, summary.total)}) |`, `| 合格(通過+重なりランクA以上+到達可能) | ${summary.passed} (${pct(summary.passed, summary.total)}) |`,
  `| 構造・歩行を通過 | ${measured.filter(r => r.structureOk).length} |`, `| 忠実度(文章・画像) 確認済み/未確認/欠け | ${summary.fidelity.map(([, v]) => v).join(' / ')} |`, `| 見た目: 目視確認済み/未確認/問題(自動指標の単調な地形疑いは補助) | ${['ok', 'unchecked', 'problem'].map(k => measured.filter(r => r.visual?.status === k).length).join(' / ')} (疑い${measured.filter(r => r.monotone).length}) |`, `| 完成(構造・忠実度・目視の3つとも確認済み。S・SSでも欠けは不可) | ${summary.complete} (${pct(summary.complete, summary.total)}) |`,
  `| 今回のAPI呼び出し数 | ${summary.apiCalls} |`, `| 実際のモデル | ${[...new Set(measured.flatMap(r => r.modelVersions || []))].join(', ') || '(再生のため記録なし)'} |`,
  `| 材質の内訳(この回の通過${measured.filter(r => r.status === 'ok').length}件) | ${Object.entries(measured.filter(r => r.status === 'ok').reduce((m, r) => (m[r.material] = (m[r.material] || 0) + 1, m), {})).map(([k, v]) => `${k}:${v}`).join(', ') || '-'} |`,
  `| 単調な地形の疑い | ${measured.filter(r => r.monotone).length} |`, `| 平均処理時間 | ${(measured.reduce((s, r) => s + (r.seconds || 0), 0) / (measured.length || 1)).toFixed(1)}秒 |`, `| 失敗の内訳 | ${summary.failures.map(([k, v]) => `${k}:${v}`).join(', ') || 'なし'} |`];
if (previous) lines.push(`| 前回の合格 | ${previous.summary.passed}/${previous.summary.total} |`);
lines.push('', '| 指示 | 結果 | ランク | 物体 | 木/下草/岩 | 高低差m | 平均勾配 | 局所補正 | 呼出 | 秒 | 忠実度 | 完成 | 備考 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of results) {
  if (r.status === 'no_response') { lines.push(`| ${r.id} | 未取得 | | | | | | | | | | | 応答なし(--live で取得) |`); continue; }
  if (r.status === 'failed') { lines.push(`| ${r.id} | 失敗 | | | | | | | ${r.calls} | ${r.seconds ?? ''} | | | ${r.category}: ${r.reason} |`); continue; }
  lines.push(`| ${r.id} | 通過 | ${r.rank} | ${r.objects} | ${r.dressing ? `${r.dressing.trees}/${r.dressing.plants}/${r.dressing.rocks}` : '-'} | ${r.terrain?.relief ?? '-'} | ${r.terrain?.meanSlope ?? '-'} | ${r.localFixes} | ${r.calls} | ${r.seconds} | ${{ ok: '確認済み', unverified: '未確認(レビューなし)', missing: '欠け' }[r.fidelity?.status] || '-'}${r.fidelity?.imageFeatures ? ` 画像${r.fidelity.imageFeatures}` : ''} | ${r.complete ? '○' : r.visual?.status === 'unchecked' ? '目視未確認' : '×'} | ${[r.repairedByCall ? '修復の再呼び出しあり' : '', r.monotone ? '単調な地形の疑い' : ''].filter(Boolean).join(' / ')} |`);
}
fs.writeFileSync(`eval/report${SUFFIX}.md`, lines.join('\n') + '\n');
console.log('\n' + lines.slice(4, 12).join('\n'));
