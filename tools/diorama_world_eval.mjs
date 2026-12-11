// World yardstick (stage 2, 2026-11-16): does a request about a place land in that place's world?
//   the 16 stage-2 requests (tools/diorama_stage2_prompts.mjs, want.world) and the chapter-28 breadth requests whose
//   place had no world (BREADTH_WORLDS below: the expected world written from the request's words when this tool was
//   written, after the new worlds existed; the requests themselves were written on 2026-11-14 and never edited).
//   An inside (hospital / office / mansion / school rooms) counts by its colours (report.contents.interior) or the world.
//   node tools/diorama_world_eval.mjs   OUT=output/stage2-2026-11-16/world   REUSE=<dir with blueprints.json> (AI readings
//   saved by this tool or the breadth / fidelity tools: no AI call)   AI=1 (a new AI reading per request, TEMPERATURE=0)
// The AI key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { STAGE2_PROMPTS } from './diorama_stage2_prompts.mjs';
import { BREADTH_PROMPTS } from './diorama_breadth_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';

export const BREADTH_WORLDS = {
  f02: 'amusement_park', f03: 'school', f04: 'undersea', f07: 'neo_city', f11: 'haunted',
  p01: 'onsen_town', p04: 'neo_city', p05: 'amusement_park', p07: 'undersea', p08: 'school',
};
const INSIDE = new Set(['hospital', 'office', 'mansion', 'school', 'library']);

const out = path.resolve(process.env.OUT || 'output/stage2-2026-11-16/world');
fs.mkdirSync(out, { recursive: true });
const list = [
  ...STAGE2_PROMPTS.map(p => ({ id: p.id, text: p.text, world: p.want.world })),
  ...BREADTH_PROMPTS.filter(p => BREADTH_WORLDS[p.id]).map(p => ({ id: p.id, text: p.text, world: BREADTH_WORLDS[p.id] })),
];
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

const rows = [], blueprints = {};
let aiCalls = 0;
for (const p of list) {
  const row = { id: p.id, text: p.text, want: p.world };
  for (const reading of ['local', ...(useAI ? ['ai'] : [])]) {
    let blueprint = null;
    if (reading === 'ai') {
      try { blueprint = reused ? reused[p.id] : (aiCalls++, await blueprintFor(p.text)); } catch (e) { row.aiError = hide(e.message || e).slice(0, 160); continue; }
      if (!blueprint) { row.aiError = 'no saved reading'; continue; }
      blueprints[p.id] = blueprint;
      if (!reused) await sleep(800);
    }
    const r = generateDiorama({ text: p.text, ...(blueprint ? { blueprint } : {}) });
    const interior = r.report.contents?.interior || null;
    const ok = r.report.themeId === p.world || (INSIDE.has(p.world) && interior === p.world);
    row[reading] = { mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, mood: r.report.mood, interior, ok, clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, ms: r.report.ms };
  }
  rows.push(row);
  const s = k => (row[k] ? `${k} ${row[k].mode}/${row[k].layout}/${row[k].theme}${row[k].interior ? '+' + row[k].interior : ''} ${row[k].ok ? 'OK' : 'miss'}${row[k].clean ? '' : ' NOT CLEAN'}` : '');
  console.log(p.id, p.world, '|', s('local'), '|', row.aiError ? 'ai ERR ' + row.aiError : s('ai'));
}
const total = k => { const rs = rows.filter(r => r[k]); return { requests: rs.length, ok: rs.filter(r => r[k].ok).length, clean: rs.filter(r => r[k].clean).length, maxMs: Math.max(0, ...rs.map(r => r[k].ms)) }; };
const summary = { at: new Date().toISOString(), aiCalls, temperature: reused ? 'reused' : useAI ? TEMPERATURE : null, local: total('local'), ai: useAI ? total('ai') : null };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, rows }, null, 2));
if (useAI && !reused) fs.writeFileSync(path.join(out, 'blueprints.json'), JSON.stringify(blueprints, null, 1));
console.log(JSON.stringify(summary));
