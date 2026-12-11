// Mechanics yardstick (2026-11-16, docs chapter 41): the 18 probe requests of tools/diorama_mechanics_prompts.mjs and
// the 9 breadth requests that still answered 「まだありません」 (SET=breadth9), built with the local reading (and the AI
// reading with REUSE / AI=1), judged on what they ask for:
//   a way of playing (vehicle / defend / hide / chandelier / ice / variety): the stage carries it and its walker check
//                    passes (report.mechanics[want].ok)
//   a place (ruined_park / grassland): the stage's tags have it (the world's ground is tagged, tags.js THEME_TAGS)
//   node tools/diorama_mechanics_eval.mjs   OUT=output/mechanics-2026-11-16/eval   REUSE=<dir with blueprints.json>   AI=1
// The AI key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { MECHANICS_PROMPTS } from './diorama_mechanics_prompts.mjs';
import { BREADTH_PROMPTS } from './diorama_breadth_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { stageTags } from '../src/diorama/tags.js';

// the 9 breadth requests of chapter 40 and the thing each one asked for that was missing
const BREADTH9 = { f02: ['ruined_park'], f06: ['vehicle'], f09: ['defend'], f11: ['hide'], p03: ['grassland'], p09: ['hide'], a05: ['chandelier'], a09: ['variety'], a13: ['ice'] };
const SET = process.env.SET === 'breadth9'
  ? BREADTH_PROMPTS.filter(p => BREADTH9[p.id]).map(p => ({ ...p, wants: BREADTH9[p.id] }))
  : MECHANICS_PROMPTS.map(p => ({ ...p, wants: [p.want] }));
const out = path.resolve(process.env.OUT || `output/mechanics-2026-11-16/${process.env.SET === 'breadth9' ? 'breadth9' : 'eval'}`);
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
const PLACES = new Set(['ruined_park', 'grassland']);
function judge(wants, r) {
  const tags = stageTags(r.objects, r.report.layout);
  return wants.map(w => {
    if (PLACES.has(w)) return { what: w, ok: tags.has(w), got: r.report.themeId };
    const m = r.report.mechanics?.[w];
    return { what: w, ok: !!m?.ok, got: m ? m.detail : `なし（${r.report.mode}/${r.report.layout}）` };
  });
}
const results = [], blueprints = {};
let aiCalls = 0;
for (const p of SET) {
  const row = { id: p.id, text: p.text, wants: p.wants };
  for (const reading of ['local', ...(useAI ? ['ai'] : [])]) {
    let blueprint = null;
    if (reading === 'ai') {
      try { blueprint = reused ? reused[p.id] : (aiCalls++, await blueprintFor(p.text)); } catch (e) { row.aiError = hide(e.message || e).slice(0, 160); continue; }
      if (!blueprint) { row.aiError = 'no saved reading'; continue; }
      blueprints[p.id] = blueprint;
      if (!reused) await sleep(800);
    }
    const r = generateDiorama({ text: p.text, ...(blueprint ? { blueprint } : {}) });
    const none = (r.report.fidelity?.items || []).filter(it => it.value === 'none' && (it.kind === 'play' || it.kind === 'place' || it.kind === 'object')).map(it => it.quote);
    row[reading] = { mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, failed: r.report.checks.filter(c => !c.ok).map(c => c.id), ms: r.report.ms, want: judge(p.wants, r), none };
  }
  results.push(row);
  const s = k => (row[k] ? `${k} ${row[k].mode}/${row[k].layout}/${row[k].theme} ${row[k].want.filter(x => x.ok).length}/${row[k].want.length}${row[k].clean ? '' : ' NOT CLEAN ' + row[k].failed.join(',')}${row[k].none.length ? ' none:' + row[k].none.join('・') : ''}` : '');
  console.log(p.id, s('local'), '|', row.aiError ? 'ai ERR ' + row.aiError : s('ai'));
}
const total = k => { const rs = results.filter(r => r[k]); return { requests: rs.length, met: rs.reduce((n, r) => n + r[k].want.filter(x => x.ok).length, 0), total: rs.reduce((n, r) => n + r[k].want.length, 0), clean: rs.filter(r => r[k].clean).length, withNone: rs.filter(r => r[k].none.length).length, maxMs: Math.max(0, ...rs.map(r => r[k].ms)) }; };
const summary = { at: new Date().toISOString(), set: process.env.SET || 'probes', aiCalls, temperature: reused ? 'reused' : useAI ? TEMPERATURE : null, local: total('local'), ai: useAI ? total('ai') : null };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, results }, null, 2));
if (useAI && !reused) fs.writeFileSync(path.join(out, 'blueprints.json'), JSON.stringify(blueprints, null, 1));
console.log(JSON.stringify(summary));
