// The room and object yardstick (2026-11-15): the 20 requests of tools/diorama_room_object_prompts.mjs are built with
// the local reading and the AI reading, and what a person would look for (`want`: centre piece, scenery, room kinds and
// counts, the big room) is looked up in the built pieces' tags. The request-fidelity judgment (fidelity.js) is kept too.
//   node tools/diorama_room_object_eval.mjs
//     OUT=output/room-object-2026-11-15/<run>   NOAI=1 (local only)   TEMPERATURE=0 (measuring; not TEMP)
//     REUSE=<dir with blueprints.json> (no AI call)   IDS=r01,r07 to limit   SET=stage1 (the 15 stage-1 requests,
//     tools/diorama_stage1_prompts.mjs)
// Stage 1 (2026-11-16) adds 目立つ (prominence.js): the centre piece's share of the overview and nearness to its middle,
// the scenery's share of the island, whether each asked room kind reads apart, and the inside's colours (interior).
// The AI key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { ROOM_OBJECT_PROMPTS } from './diorama_room_object_prompts.mjs';
import { STAGE1_PROMPTS } from './diorama_stage1_prompts.mjs';
import { STAGE3_PROMPTS } from './diorama_stage3_prompts.mjs';
import { centrePieceProminence, sceneryProminence, roomDistinction } from '../src/diorama/prominence.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { stageTags } from '../src/diorama/tags.js';

const out = path.resolve(process.env.OUT || 'output/room-object-2026-11-15/run');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const list = (process.env.SET === 'stage1' ? STAGE1_PROMPTS : process.env.SET === 'stage3' ? STAGE3_PROMPTS : ROOM_OBJECT_PROMPTS).filter(p => !ids || ids.has(p.id));
const apiKey = process.env.GEMINI_API_KEY || (() => { try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; } })();
const reused = process.env.REUSE ? JSON.parse(fs.readFileSync(path.join(process.env.REUSE, 'blueprints.json'), 'utf8')) : null;
const useAI = !process.env.NOAI && (!!reused || !!apiKey);
const TEMPERATURE = process.env.TEMPERATURE ? Number(process.env.TEMPERATURE) : undefined;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hide = s => (apiKey ? String(s).split(apiKey).join('***') : String(s));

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

// pieces that carry a tag (rooms are counted as pieces: each room is one piece)
const piecesWith = (objects, tag) => objects.filter(o => o.role === 'diorama' && (o.diorama?.tags || []).includes(tag));
const ROOM_KINDS = new Set(['building', 'landmark', 'room']);
function judgeWant(want, objects, layout) {
  const tags = stageTags(objects, layout);
  const rows = [];
  if (want.centerpiece) rows.push({ what: `主役:${want.centerpiece}`, ok: tags.has(want.centerpiece) });
  for (const s of want.scenery || []) rows.push({ what: `景色:${s}`, ok: tags.has(s), n: piecesWith(objects, s).length });
  for (const r of want.rooms || []) {
    const n = piecesWith(objects, r.kind).filter(o => ROOM_KINDS.has(o.diorama?.kind)).length;
    const need = r.count === 'many' ? 4 : r.count || 1;
    rows.push({ what: `部屋:${r.kind}${r.count ? '×' + r.count : ''}`, ok: n >= need, n });
  }
  if (want.hall) rows.push({ what: `広間:${want.hall}`, ok: tags.has(want.hall) });
  return { met: rows.filter(r => r.ok).length, total: rows.length, rows };
}
// 目立つ (prominence.js): only for what is there (a missing thing is already a miss above)
function judgeProminent(want, objects, report) {
  const rows = [];
  if (want.centerpiece) { const c = centrePieceProminence(objects, report.camera, want.centerpiece); rows.push({ what: `目立つ:主役:${want.centerpiece}`, ok: !!c?.prominent, ...(c || { missing: true }) }); }
  for (const s of want.scenery || []) { const v = sceneryProminence(objects, s); rows.push({ what: `目立つ:景色:${s}`, ok: !!v?.prominent && v.cells > 0, ...(v || {}) }); }
  const kinds = (want.rooms || []).map(r => r.kind).filter(k => k !== 'room');
  if (kinds.length) { const d = roomDistinction(objects, kinds); for (const k of kinds) rows.push({ what: `見分け:部屋:${k}`, ok: !!d[k]?.distinct, ...d[k] }); }
  if (want.interior) rows.push({ what: `内装:${want.interior}`, ok: report.contents?.interior === want.interior, got: report.contents?.interior || null });
  return { met: rows.filter(r => r.ok).length, total: rows.length, rows };
}

const results = [];
const blueprints = {};
let aiCalls = 0;
for (const p of list) {
  const row = { id: p.id, intent: p.intent, text: p.text, want: p.want, cannot: p.cannot || [] };
  for (const reading of ['local', ...(useAI ? ['ai'] : [])]) {
    let blueprint = null;
    if (reading === 'ai') {
      try { blueprint = reused ? reused[p.id] : (aiCalls++, await blueprintFor(p.text)); }
      catch (e) { row.aiError = e.message; continue; }
      if (!blueprint) { row.aiError = 'no saved reading'; continue; }
      blueprints[p.id] = blueprint;
      if (!reused) await sleep(800);
    }
    const r = generateDiorama({ text: p.text, ...(blueprint ? { blueprint } : {}) });
    const f = r.report.fidelity;
    row[reading] = {
      mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId,
      clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, checks: `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`,
      want: judgeWant(p.want, r.objects, r.report.layout),
      prominent: judgeProminent(p.want, r.objects, r.report),
      ms: r.report.ms,
      fidelity: { total: f.total, met: f.met, partial: f.partial, missed: f.missed, unknown: f.unknown },
      requirements: f.items.map(i => ({ kind: i.kind, value: i.value, quote: i.quote, status: i.status })),
      placed: r.report.placed || null,
    };
  }
  results.push(row);
  const s = k => (row[k] ? `${k} ${row[k].mode}/${row[k].layout} want ${row[k].want.met}/${row[k].want.total} prom ${row[k].prominent.met}/${row[k].prominent.total}${row[k].clean ? '' : ' NOT CLEAN'}` : '');
  console.log(p.id, s('local'), '|', row.aiError ? 'ai ERR ' + row.aiError : s('ai'));
}
const total = k => {
  const rs = results.filter(r => r[k]);
  return { requests: rs.length, wantMet: rs.reduce((n, r) => n + r[k].want.met, 0), wantTotal: rs.reduce((n, r) => n + r[k].want.total, 0), allWant: rs.filter(r => r[k].want.met === r[k].want.total).length, clean: rs.filter(r => r[k].clean).length, promMet: rs.reduce((n, r) => n + r[k].prominent.met, 0), promTotal: rs.reduce((n, r) => n + r[k].prominent.total, 0), maxMs: Math.max(0, ...rs.map(r => r[k].ms)), fidelityMet: rs.reduce((n, r) => n + r[k].fidelity.met, 0), fidelityTotal: rs.reduce((n, r) => n + r[k].fidelity.total, 0) };
};
const summary = { at: new Date().toISOString(), usedAI: useAI, reusedReadings: !!reused, temperature: reused ? 'reused' : TEMPERATURE ?? 'editor', aiCalls, local: total('local'), ai: useAI ? total('ai') : null };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, results }, null, 2));
if (useAI && !reused) fs.writeFileSync(path.join(out, 'blueprints.json'), JSON.stringify(blueprints, null, 1));
console.log(JSON.stringify(summary, null, 1));
