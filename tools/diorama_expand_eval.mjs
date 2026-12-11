// Round yardstick for "widening what is generated" (2026-11-17, docs chapter 42): the requests of a round
// (ROUND=1: tools/diorama_expand1_prompts.mjs) are built with the local reading (and the AI reading with REUSE / AI=1),
// and what a person would look for (`want`) is judged:
//   ある       the tag is on the built stage (stageTags with the world), the way of playing is built and its check
//              passes, the size item is met
//   まだありません  the want is not a tag / way of playing at all yet (what the AI reading would answer none)
//   目立つ     for what is there: a centre piece's share of the overview (prominence.js centrePieceProminence), a
//              scenery thing's share of the island, or (a place: the world / map type) counted as prominent
//   node tools/diorama_expand_eval.mjs   ROUND=1   OUT=output/expand-2026-11-17/round1   REUSE=<dir>   AI=1   IDS=e01,e02
// The AI key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { generateDiorama } from '../src/diorama/generate.js';
import { TAGS, stageTags } from '../src/diorama/tags.js';
import { PLAY_MECHANICS } from '../src/diorama/mechanics.js';
import { MODULES } from '../src/diorama/plans/course.js';
import { CENTERPIECES, SCENERY } from '../src/diorama/contents.js';
import { centrePieceProminence, sceneryProminence } from '../src/diorama/prominence.js';

const ROUND = process.env.ROUND || '1';
const { [`EXPAND${ROUND}_PROMPTS`]: PROMPTS } = await import(`./diorama_expand${ROUND}_prompts.mjs`);
const out = path.resolve(process.env.OUT || `output/expand-2026-11-17/round${ROUND}`);
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const list = PROMPTS.filter(p => !ids || ids.has(p.id));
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
  let last;
  for (let i = 0; i < 2; i++) {
    try { return await requestBlueprint({ GoogleGenerativeAI, apiKey, model: process.env.MODEL || DEFAULT_CLOUD_MODEL, text, mode: 'auto', timeoutMs: 40000, temperature: TEMPERATURE }); }
    catch (e) { last = hide(e.message || e).slice(0, 160); await sleep(3000); }
  }
  throw new Error(last);
}

const isPlay = id => !!(PLAY_MECHANICS[id] || MODULES[id]);
function judge(want, r) {
  const tags = stageTags(r.objects, r.report.layout, r.report.themeId);
  const rows = [];
  for (const kind of ['place', 'object']) for (const id of want[kind] || []) {
    if (!TAGS[id]) { rows.push({ kind, id, status: 'none' }); continue; }
    const have = tags.has(id);
    let prominent = null;
    if (have) {
      // a centre piece, a landmark, or (2026-11-17, round 2) a thing seen beyond the island (backdrops.js: the moon,
      // fireworks, a rainbow): judged by its share of the overview, not by the island's floor it covers
      if (CENTERPIECES.includes(id) || r.objects.some(o => (o.diorama?.kind === 'landmark' || o.diorama?.backdrop) && (o.diorama.tags || []).includes(id))) {
        const c = centrePieceProminence(r.objects, r.report.camera, id);
        prominent = c ? !!c.prominent : null;
      }
      if (prominent === null && SCENERY[id]) { const s = sceneryProminence(r.objects, id); prominent = s ? !!s.prominent : null; }
      // a place made by the world or the map type as a whole (the snowy ground, the harbour type, the indoor school)
      // is the stage itself; a tagged piece that is neither a centre piece nor scenery is judged by its share
      if (prominent === null) { const s = sceneryProminence(r.objects, id); prominent = s && s.cells ? !!s.prominent || s.share >= 0.02 : true; }
    }
    rows.push({ kind, id, status: have ? 'there' : 'missing', prominent });
  }
  for (const id of want.play || []) {
    // a way of playing that is a mechanic or a course section, or (「動く家具」) a tagged kind of piece
    if (!isPlay(id) && !TAGS[id]) { rows.push({ kind: 'play', id, status: 'none' }); continue; }
    const m = r.report.mechanics?.[id];
    const have = !isPlay(id) ? tags.has(id) : m ? m.ok : (r.report.course?.modules || []).includes(id);
    rows.push({ kind: 'play', id, status: have ? 'there' : 'missing', prominent: have ? true : null });
  }
  if (want.size) {
    const item = (r.report.fidelity?.items || []).find(i => i.kind === 'size');
    rows.push({ kind: 'size', id: want.size, status: item?.status === 'met' ? 'there' : 'missing', prominent: item?.status === 'met' ? true : null, reason: item?.reason || 'no size item' });
  }
  return rows;
}

const results = [], blueprints = {};
let aiCalls = 0;
for (const p of list) {
  const row = { id: p.id, intent: p.intent, text: p.text, want: p.want };
  for (const reading of ['local', ...(useAI ? ['ai'] : [])]) {
    let blueprint = null;
    if (reading === 'ai') {
      try { blueprint = reused ? reused[p.id] : (aiCalls++, await blueprintFor(p.text)); } catch (e) { row.aiError = hide(e.message || e).slice(0, 160); continue; }
      if (!blueprint) { row.aiError = 'no saved reading'; continue; }
      blueprints[p.id] = blueprint;
      if (!reused) await sleep(800);
    }
    const r = generateDiorama({ text: p.text, ...(blueprint ? { blueprint } : {}) });
    const rows = judge(p.want, r);
    const f = r.report.fidelity;
    row[reading] = {
      mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId,
      clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, failed: r.report.checks.filter(c => !c.ok).map(c => c.id),
      ms: r.report.ms, rows,
      none: (f?.items || []).filter(i => i.value === 'none' && ['place', 'object', 'play'].includes(i.kind)).map(i => i.quote),
      fidelity: f ? { total: f.total, met: f.met } : null,
    };
  }
  results.push(row);
  const s = k => {
    const x = row[k]; if (!x) return '';
    const there = x.rows.filter(q => q.status === 'there');
    return `${k} ${x.mode}/${x.layout}/${x.theme} ある ${there.length}/${x.rows.length} 目立つ ${there.filter(q => q.prominent).length}/${there.length}${x.rows.some(q => q.status === 'none') ? ' まだ:' + x.rows.filter(q => q.status === 'none').map(q => q.id).join('・') : ''}${x.clean ? '' : ' NOT CLEAN ' + x.failed.join(',')} ${x.ms}ms`;
  };
  console.log(p.id, s('local'), '|', row.aiError ? 'ai ERR ' + row.aiError : s('ai'));
}
const total = k => {
  const rs = results.filter(r => r[k]);
  const rows = rs.flatMap(r => r[k].rows), there = rows.filter(q => q.status === 'there');
  return {
    requests: rs.length, wants: rows.length, there: there.length, thereShare: +(there.length / Math.max(1, rows.length)).toFixed(3),
    prominent: there.filter(q => q.prominent).length, prominentShare: +(there.filter(q => q.prominent).length / Math.max(1, there.length)).toFixed(3),
    none: rows.filter(q => q.status === 'none').length, requestsWithNone: rs.filter(r => r[k].rows.some(q => q.status === 'none')).length,
    aiNoneRequests: rs.filter(r => r[k].none.length).length,
    clean: rs.filter(r => r[k].clean).length, maxMs: Math.max(0, ...rs.map(r => r[k].ms)),
  };
};
const summary = { at: new Date().toISOString(), round: ROUND, aiCalls, temperature: reused ? 'reused' : useAI ? TEMPERATURE : null, local: total('local'), ai: useAI ? total('ai') : null };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, results }, null, 2));
if (useAI && !reused) fs.writeFileSync(path.join(out, 'blueprints.json'), JSON.stringify(blueprints, null, 1));
console.log(JSON.stringify(summary));
