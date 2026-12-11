// Wide evaluation of the diorama generator over tools/diorama_prompts.mjs: each request is built twice,
// with the local reading only (as when the AI cannot be reached) and with the Gemini blueprint. Records how
// many expectations were met, whether every check passed without repairs, and how often the same map
// skeleton comes back. The key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed.
//   node tools/diorama_prompt_eval.mjs            (NOAI=1 local only, OUT=output/diorama-eval/report.json)
//     TEMPERATURE=0 measuring temperature   IDS=0,5,12 limits to those request numbers
//     REUSE=<an earlier report.json, or its folder> builds the AI readings saved there again (no AI call)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PROMPTS } from './diorama_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';

const apiKey = process.env.GEMINI_API_KEY || (() => { try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; } })();
const reusePath = process.env.REUSE && (fs.statSync(process.env.REUSE).isDirectory() ? path.join(process.env.REUSE, 'report.json') : process.env.REUSE);
const reused = reusePath ? Object.fromEntries(JSON.parse(fs.readFileSync(reusePath, 'utf8')).rows.filter(r => r.blueprint).map(r => [r.i, r.blueprint])) : null;
const ids = process.env.IDS ? new Set(process.env.IDS.split(',').map(Number)) : null;
const useAI = !process.env.NOAI && (!!reused || !!apiKey);
let aiCalls = 0; // requests sent to the AI (a retry after an error is not counted separately)
// TEMPERATURE=0: the measuring temperature (the editor keeps 0.3); left out, the editor's value. Not TEMP: on Windows
// TEMP is the temp folder.
const TEMPERATURE = process.env.TEMPERATURE ? Number(process.env.TEMPERATURE) : undefined;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function blueprintFor(text) {
  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const { requestBlueprint } = await import('../src/diorama/ai.js');
  const { DEFAULT_CLOUD_MODEL } = await import('../src/core/modelProfiles.js');
  let last;
  for (let i = 0; i < 2; i++) {
    try { return await requestBlueprint({ GoogleGenerativeAI, apiKey, model: process.env.MODEL || DEFAULT_CLOUD_MODEL, text, mode: 'auto', timeoutMs: 40000, temperature: TEMPERATURE }); }
    catch (e) { last = String(e.message || e).split(apiKey).join('***').slice(0, 160); await sleep(3000); }
  }
  throw new Error(last);
}

function summarize(r) {
  const rep = r.report;
  return {
    mode: rep.mode, layout: rep.layout, theme: rep.themeId, mood: rep.mood || 'day',
    // the factory type has its sections built in
    modules: rep.course?.modules || (rep.layout === 'factory' ? ['conveyor', 'gears', 'spring', 'lift', 'blink'] : []), escape: !!rep.course?.escape,
    offTopic: !!rep.offTopic,
    title: rep.title,
    checks: `${rep.checks.filter(c => c.ok).length}/${rep.checks.length}`,
    clean: rep.checks.every(c => c.ok) && !rep.repairs.length,
    redesigns: rep.redesigns,
    // same layout = same walkable colliders (rounded to 1 m), independent of the world's colours
    map: createHash('sha1').update(r.objects.filter(o => o.diorama?.colliders).flatMap(o => o.diorama.colliders.filter(c => c.walk).map(c => [o.pos[0] + c.p[0], o.pos[1] + c.p[1], o.pos[2] + c.p[2], ...c.s].map(v => Math.round(v)).join(','))).sort().join('|')).digest('hex').slice(0, 10),
    ms: rep.ms,
  };
}
function score(expect, got) {
  const misses = [];
  for (const [k, v] of Object.entries(expect)) {
    if (k === 'modules') { if (!v.every(m => got.modules.includes(m))) misses.push(`modules:${v.join('+')}`); continue; }
    if (k === 'mood') { if (got.mood !== v) misses.push(`mood:${v}`); continue; }
    if (got[k] !== v) misses.push(`${k}:${v}`);
  }
  return misses;
}

const rows = [];
for (const [i, p] of PROMPTS.entries()) {
  if (ids && !ids.has(i)) continue;
  const local = summarize(generateDiorama({ text: p.text }));
  const row = { i, cat: p.cat, text: p.text, expect: p.expect, local, localMiss: score(p.expect, local) };
  if (useAI) {
    const t0 = Date.now();
    try {
      const bp = reused ? reused[i] : (aiCalls++, await blueprintFor(p.text));
      if (!bp) throw new Error('no saved reading');
      row.blueprint = bp;
      row.ai = summarize(generateDiorama({ text: p.text, blueprint: bp }));
      row.ai.callMs = Date.now() - t0;
      row.aiMiss = score(p.expect, row.ai);
    } catch (e) { row.aiError = e.message; }
    if (!reused) await sleep(800);
  }
  rows.push(row);
  console.log(`${String(i).padStart(2)} ${p.cat.padEnd(10)} local ${row.localMiss.length ? 'NG ' + row.localMiss.join(',') : 'ok'}${useAI ? ` | ai ${row.aiError ? 'ERR' : row.aiMiss.length ? 'NG ' + row.aiMiss.join(',') : 'ok'}` : ''}`);
}

// totals per category, and repeated skeletons
const total = (key, filter = () => true) => {
  const list = rows.filter(filter).filter(r => r[key]);
  const fields = list.reduce((n, r) => n + Object.keys(r.expect).length, 0);
  const missed = list.reduce((n, r) => n + r[key === 'local' ? 'localMiss' : 'aiMiss'].length, 0);
  return { requests: list.length, fullyMet: list.filter(r => !r[key === 'local' ? 'localMiss' : 'aiMiss'].length).length, fields, fieldsMet: fields - missed, clean: list.filter(r => r[key].clean).length };
};
const cats = [...new Set(rows.map(r => r.cat))];
const byCat = Object.fromEntries(cats.map(c => [c, { local: total('local', r => r.cat === c), ai: useAI ? total('ai', r => r.cat === c) : null }]));
const repeats = key => {
  const seen = {};
  for (const r of rows) if (r[key]) (seen[r[key].map] ||= []).push(r.i);
  return Object.values(seen).filter(l => l.length > 1);
};
const summary = { at: new Date().toISOString(), ai: useAI, temperature: reused ? 'reused' : TEMPERATURE ?? 'editor', reusedFrom: reusePath || null, aiCalls, local: total('local'), aiTotal: useAI ? total('ai') : null, byCat, repeatedMapsLocal: repeats('local'), repeatedMapsAI: useAI ? repeats('ai') : null, distinctMapsLocal: new Set(rows.map(r => r.local.map)).size, distinctMapsAI: useAI ? new Set(rows.filter(r => r.ai).map(r => r.ai.map)).size : null };
const file = path.resolve(process.env.OUT || 'output/diorama-eval/report.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ summary, rows }, null, 2));
console.log(JSON.stringify({ aiCalls, local: summary.local, ai: summary.aiTotal, distinctLocal: summary.distinctMapsLocal, distinctAI: summary.distinctMapsAI, repeatsLocal: summary.repeatedMapsLocal.length, repeatsAI: summary.repeatedMapsAI?.length }, null, 1));
