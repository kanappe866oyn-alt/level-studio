// Stage-4 yardstick (2026-11-16): the 15 requests of tools/diorama_stage4_prompts.mjs, built with the local reading (and
// the AI reading with REUSE / AI=1), judged on what they ask for:
//   layout     the built type id                         furniture  the course's 「家具を足場に」 check passed
//   entrance   the building's 「中に入れる」 check passed   rooms      at least `min` rooms of the kind (tagged pieces)
//   node tools/diorama_stage4_eval.mjs   OUT=output/stage4-2026-11-16/eval   REUSE=<dir with blueprints.json>   AI=1
// The AI key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { STAGE4_PROMPTS } from './diorama_stage4_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';

const out = path.resolve(process.env.OUT || 'output/stage4-2026-11-16/eval');
fs.mkdirSync(out, { recursive: true });
const apiKey = process.env.GEMINI_API_KEY || (() => { try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; } })();
const reused = process.env.REUSE ? JSON.parse(fs.readFileSync(path.join(process.env.REUSE, 'blueprints.json'), 'utf8')) : null;
const useAI = !!reused || (!!process.env.AI && !!apiKey);
const TEMPERATURE = process.env.TEMPERATURE ? Number(process.env.TEMPERATURE) : 0;
const hide = s => (apiKey ? String(s).split(apiKey).join('***') : String(s));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function blueprintFor(text) {
  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const { requestBlueprint } = await import('../src/diorama/ai.js');
  const { DEFAULT_CLOUD_MODEL } = await import('../src/core/modelProfiles.js');
  return requestBlueprint({ GoogleGenerativeAI, apiKey, model: process.env.MODEL || DEFAULT_CLOUD_MODEL, text, mode: 'auto', timeoutMs: 40000, temperature: TEMPERATURE });
}
function judge(want, r) {
  const rows = [];
  const check = id => r.report.checks.find(c => c.id === id);
  if (want.layout) rows.push({ what: `型:${want.layout}`, ok: r.report.layout === want.layout, got: r.report.layout });
  if (want.furniture) rows.push({ what: '家具を足場に', ok: !!check('furniture_way')?.ok, got: check('furniture_way')?.detail || null });
  if (want.entrance) rows.push({ what: '中に入れる', ok: !!check('enter')?.ok, got: check('enter')?.detail || null });
  for (const rm of want.rooms || []) {
    const n = r.objects.filter(o => o.role === 'diorama' && o.diorama?.kind === 'building' && (o.diorama.tags || []).includes(rm.kind)).length;
    rows.push({ what: `部屋:${rm.kind}≥${rm.min}`, ok: n >= rm.min, got: n });
  }
  return { met: rows.filter(x => x.ok).length, total: rows.length, rows };
}
const results = [], blueprints = {};
let aiCalls = 0;
for (const p of STAGE4_PROMPTS) {
  const row = { id: p.id, text: p.text, want: p.want };
  for (const reading of ['local', ...(useAI ? ['ai'] : [])]) {
    let blueprint = null;
    if (reading === 'ai') {
      try { blueprint = reused ? reused[p.id] : (aiCalls++, await blueprintFor(p.text)); } catch (e) { row.aiError = hide(e.message || e).slice(0, 160); continue; }
      if (!blueprint) { row.aiError = 'no saved reading'; continue; }
      blueprints[p.id] = blueprint;
      if (!reused) await sleep(800);
    }
    const r = generateDiorama({ text: p.text, ...(blueprint ? { blueprint } : {}) });
    row[reading] = { mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, ms: r.report.ms, want: judge(p.want, r) };
  }
  results.push(row);
  const s = k => (row[k] ? `${k} ${row[k].mode}/${row[k].layout} ${row[k].want.met}/${row[k].want.total}${row[k].clean ? '' : ' NOT CLEAN'}` : '');
  console.log(p.id, s('local'), '|', row.aiError ? 'ai ERR ' + row.aiError : s('ai'));
}
const total = k => { const rs = results.filter(r => r[k]); return { requests: rs.length, met: rs.reduce((n, r) => n + r[k].want.met, 0), total: rs.reduce((n, r) => n + r[k].want.total, 0), clean: rs.filter(r => r[k].clean).length, maxMs: Math.max(0, ...rs.map(r => r[k].ms)) }; };
const summary = { at: new Date().toISOString(), aiCalls, temperature: reused ? 'reused' : useAI ? TEMPERATURE : null, local: total('local'), ai: useAI ? total('ai') : null };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, results }, null, 2));
if (useAI && !reused) fs.writeFileSync(path.join(out, 'blueprints.json'), JSON.stringify(blueprints, null, 1));
console.log(JSON.stringify(summary));
