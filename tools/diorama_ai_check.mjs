// Real Gemini call for the diorama blueprint: sends each request, prints what the AI chose next to the local
// word reading, builds the stage from the AI blueprint and runs the checks. The key is read from .env
// (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed.
//   node tools/diorama_ai_check.mjs            (MODEL=gemini-... OUT=output/diorama-ai/report.json)
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { requestBlueprint } from '../src/diorama/ai.js';
import { interpretRequest } from '../src/diorama/interpret.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { DEFAULT_CLOUD_MODEL } from '../src/core/modelProfiles.js';

const envKey = () => {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; }
};
const apiKey = envKey();
if (!apiKey) { console.error('no key'); process.exit(1); }
const model = process.env.MODEL || DEFAULT_CLOUD_MODEL;

// [request, expected mode, expected layout or null, expected obstacles (subset) or null, expected escape or null]
// Mostly paraphrases that the local word list does not catch.
export const AI_CASES = [
  ['峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ', 'fps', 'threelane', null, null],
  ['攻める側が爆弾を仕掛けに行き、守る側が2か所の目標を守る市街戦', 'fps', 'bomb2', null, null],
  ['守るべき目標地点が三つある、攻撃と防衛に分かれる雪山の基地', 'fps', 'bomb3', null, null],
  ['真ん中の高台を取り合って、長く居座ったチームが勝つ和風の撃ち合い', 'fps', 'control', null, null],
  ['揺れる大きな鉄の玉をかわしながら進む、お菓子の国のジャンプコース', 'athletic', null, ['hammers'], null],
  ['足元から溶岩がどんどん上がってくる火山を、急いで頂上まで駆け上がるステージ', 'athletic', null, null, true],
  ['ぐるぐる回る棒を跳び越えたり、押し出してくる壁を避けたりする障害物レース', 'athletic', null, ['sweeper', 'pistons'], null],
  ['大きな塔に巻きつくように登っていくアスレチック', 'athletic', 'tower', null, null],
  ['湖のほとりの静かな町を散歩したい。真ん中の島にお城がある', 'free', 'lake', null, null],
  ['坂道と石段が続く、山の斜面に張りついた港町をのんびり歩く', 'free', 'hill', null, null],
  ['空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街', 'free', 'canal', null, null],
  ['夜の宇宙ステーションで、通路を行き来できる探索マップ', 'free', null, null, null],
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = [];
for (const [text, mode, layout, modules, escape] of AI_CASES) {
  const local = interpretRequest(text);
  const started = Date.now();
  let bp = null, error = null;
  for (let attempt = 0; attempt < 2 && !bp; attempt++) {
    try { bp = await requestBlueprint({ GoogleGenerativeAI, apiKey, model, text, mode: 'auto', timeoutMs: 40000 }); }
    catch (e) { error = String(e.message || e).replace(apiKey, '***').slice(0, 200); await sleep(4000); }
  }
  const ms = Date.now() - started;
  const row = { text, expected: { mode, layout, modules, escape }, local: { mode: local.mode, layout: local.layout, modules: local.modules, escape: local.escape, theme: local.themeId }, ms };
  if (!bp) { row.error = error; out.push(row); console.log('ERR', text.slice(0, 24), error); continue; }
  const r = generateDiorama({ text, blueprint: bp });
  row.ai = { mode: bp.mode, theme: bp.theme, mood: bp.mood, layout: bp.layout, modules: bp.modules, escape: bp.escape, title: bp.title, concept: bp.concept };
  row.built = { mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, modules: r.report.course?.modules?.map(m => m.id || m) || null, checks: `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`, repairs: r.report.repairs.length, redesigns: r.report.redesigns };
  const okMode = r.report.mode === mode;
  const okLayout = !layout || r.report.layout === layout;
  const builtModules = JSON.stringify(r.report.course || {});
  const okModules = !modules || modules.every(m => builtModules.includes(`"${m}"`));
  const okEscape = escape === null || !!(r.report.course?.escape) === escape;
  row.pass = { mode: okMode, layout: okLayout, modules: okModules, escape: okEscape, checks: r.report.checks.every(c => c.ok) };
  const localOk = local.mode === mode && (!layout || local.layout === layout) && (!modules || modules.every(m => local.modules.includes(m))) && (escape === null || local.escape === escape);
  row.localPass = localOk;
  out.push(row);
  console.log(Object.values(row.pass).every(Boolean) ? 'OK ' : 'NG ', localOk ? '(local ok)' : '(local NG)', `${ms}ms`, text.slice(0, 26), '->', bp.mode, bp.layout, (bp.modules || []).join(','), bp.escape ? 'escape' : '', '|', r.report.layout, row.built.checks);
  await sleep(1500);
}
const file = path.resolve(process.env.OUT || 'output/diorama-ai/report.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ model, at: new Date().toISOString(), rows: out }, null, 2));
const done = out.filter(r => r.pass);
console.log(`model ${model}: AI pass ${done.filter(r => Object.values(r.pass).every(Boolean)).length}/${out.length} (answered ${done.length}), local-only pass ${out.filter(r => r.localPass).length}/${out.length}`);
