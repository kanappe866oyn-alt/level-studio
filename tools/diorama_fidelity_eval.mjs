// Fidelity yardstick (2026-11-14): the 40 breadth requests (tools/diorama_breadth_prompts.mjs, never edited) are read
// with the local reading and with the AI reading, built, and their requirements judged (src/diorama/fidelity.js).
// The result is compared, item by item, with what people found ignored when they looked at the pictures
// (tools/diorama_breadth_judgments.mjs, the 4th mark and its "ignored" list), and the share of "反映できた" per kind
// of requirement is kept as the value to beat.
//   node tools/diorama_fidelity_eval.mjs
//     OUT=output/fidelity-2026-11-14/eval   NOAI=1 (local only)   REUSE=<dir with blueprints.json> (no AI call: the
//     saved AI readings are built again, so a later change to the generator is measured on the same readings)
//     IDS=f01,p02 to limit   TEMPERATURE=0 measuring temperature (the editor keeps 0.3)
// The AI key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { BREADTH_PROMPTS } from './diorama_breadth_prompts.mjs';
import { BREADTH_JUDGMENTS } from './diorama_breadth_judgments.mjs';
import { FIDELITY_REVIEW } from './diorama_fidelity_review.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { REQUIREMENT_KINDS } from '../src/diorama/requirements.js';
import { TAGS } from '../src/diorama/tags.js';

const out = path.resolve(process.env.OUT || 'output/fidelity-2026-11-14/eval');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const list = BREADTH_PROMPTS.filter(p => !ids || ids.has(p.id));
const apiKey = process.env.GEMINI_API_KEY || (() => { try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; } })();
const reused = process.env.REUSE ? JSON.parse(fs.readFileSync(path.join(process.env.REUSE, 'blueprints.json'), 'utf8')) : null;
const useAI = !process.env.NOAI && (!!reused || !!apiKey);
// TEMPERATURE=0: the measuring temperature (the editor keeps 0.3); left out, the editor's value. Not TEMP: on Windows
// TEMP is the temp folder.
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

// does a person's "ignored" item and a requirement talk about the same thing? One contains the other (2 letters or
// more), or they share a run of 2+ kanji / katakana (not kana endings such as 「の地」「ーム」); a place / object
// requirement is also compared through its tag's name.
const strip = s => String(s || '').replace(/[、。・「」（）\s]/g, '');
const WORD = /^[一-鿿゠-ヺー]{2,}$/;
function sameThing(item, req) {
  const a = strip(item);
  const texts = [strip(req.quote), ...(req.kind === 'place' || req.kind === 'object' ? [strip(TAGS[req.value] || '')] : [])].filter(t => t.length >= 2);
  for (const b of texts) {
    if (a.length < 2) continue;
    if (a.includes(b) || b.includes(a)) return true;
    for (let len = Math.min(a.length, b.length); len >= 2; len--) {
      for (let i = 0; i + len <= a.length; i++) {
        const sub = a.slice(i, i + len);
        if (WORD.test(sub) && !sub.startsWith('ー') && b.includes(sub)) return true;
      }
    }
  }
  return false;
}
// what the people judged in the breadth audit was a particular build (the AI reading varies between runs): a row whose
// mode, type or world differs from that build is set aside, not compared
const HUMAN_BUILDS = process.env.HUMAN_BUILDS || 'output/breadth-2026-11-14';
const humanBuild = reading => {
  try {
    const rows = JSON.parse(fs.readFileSync(path.join(HUMAN_BUILDS, reading, 'report.json'), 'utf8')).rows;
    return Object.fromEntries(rows.filter(r => r.built).map(r => [r.id, { mode: r.built.mode, layout: r.built.request?.layout, theme: r.built.theme }]));
  } catch { return {}; }
};
const JUDGED_BUILDS = { local: humanBuild('local'), ai: humanBuild('ai') };
const verdictOf = status => (status === 'met' ? 'kept' : status === 'unknown' ? 'unknown' : 'ignored');
// the card's request-level mark: nothing left out = o, everything that could be checked left out = x, else t
function systemMark(f) {
  const checked = f.items.filter(i => i.status !== 'unknown');
  if (!checked.length || checked.every(i => i.status === 'met')) return 'o';
  return checked.every(i => i.status === 'missed') ? 'x' : 't';
}

function compare(id, reading, fidelity, built) {
  const human = BREADTH_JUDGMENTS[id]?.[reading];
  const judged = JUDGED_BUILDS[reading][id];
  const otherBuild = !judged || ['mode', 'layout', 'theme'].some(k => judged[k] !== built[k]);
  const items = (human?.ignored || '').split('・').map(s => s.trim()).filter(Boolean);
  const rows = [];
  const usedItems = new Set();
  for (const req of fidelity.items) {
    const match = items.filter(it => sameThing(it, req));
    match.forEach(m => usedItems.add(m));
    const humanVerdict = match.length ? 'ignored' : 'kept';
    const sys = verdictOf(req.status);
    const key = `${reading}:${id}:${req.quote || req.value}`;
    rows.push({ key, kind: req.kind, quote: req.quote, value: req.value, status: req.status, reason: req.reason, human: humanVerdict, humanItems: match, agree: otherBuild || sys === 'unknown' ? null : sys === humanVerdict, review: FIDELITY_REVIEW[key] || null });
  }
  for (const it of items) if (!usedItems.has(it)) {
    const key = `${reading}:${id}:${it}`;
    rows.push({ key, kind: null, quote: it, status: 'not-extracted', human: 'ignored', humanItems: [it], agree: otherBuild ? null : false, review: FIDELITY_REVIEW[key] || null });
  }
  return { otherBuild, judgedBuild: judged || null, humanMark: otherBuild ? null : human?.marks?.[3] || null, systemMark: systemMark(fidelity), rows };
}

const results = [];
const blueprints = {};
let aiCalls = 0; // requests sent to the AI (a retry after an error is not counted separately)
for (const p of list) {
  const row = { id: p.id, text: p.text };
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
      mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, mood: r.report.mood || 'day',
      requirements: f.items.map(i => ({ kind: i.kind, value: i.value, quote: i.quote, status: i.status, reason: i.reason })),
      summary: { total: f.total, met: f.met, partial: f.partial, missed: f.missed, unknown: f.unknown }, playTime: f.playTime?.seconds ?? null,
      compare: compare(p.id, reading, f, { mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId }),
    };
  }
  results.push(row);
  const line = r => (r ? `${r.mode}/${r.layout}/${r.theme} ${r.summary.met}/${r.summary.total}` : '-');
  console.log(`${p.id} local ${line(row.local)} | ai ${row.aiError ? 'ERR ' + row.aiError : line(row.ai)}`);
}

// totals
const summarize = reading => {
  const rows = results.map(r => r[reading]).filter(Boolean);
  if (!rows.length) return null;
  const reqs = rows.flatMap(r => r.requirements);
  const byKind = Object.fromEntries(Object.keys(REQUIREMENT_KINDS).map(k => {
    const l = reqs.filter(q => q.kind === k);
    const c = s => l.filter(q => q.status === s).length;
    return [k, { total: l.length, met: c('met'), partial: c('partial'), missed: c('missed'), unknown: c('unknown'), metShare: l.length ? +(c('met') / l.length).toFixed(2) : null }];
  }).filter(([, v]) => v.total));
  const cmp = rows.filter(r => !r.compare.otherBuild).flatMap(r => r.compare.rows);
  const judged = cmp.filter(c => c.agree !== null);
  const classes = {};
  // without a review, a request the local reading cannot take (it reads only numbers and size words) is 取り出しの漏れ
  for (const c of cmp.filter(c => c.agree === false)) { const k = c.review?.class || (c.status === 'not-extracted' ? (reading === 'local' ? 'extraction' : 'unreviewed-not-extracted') : 'unreviewed'); classes[k] = (classes[k] || 0) + 1; }
  const marks = rows.map(r => r.compare).filter(c => c.humanMark);
  return {
    requests: rows.length, requirements: reqs.length, met: reqs.filter(q => q.status === 'met').length, metShare: reqs.length ? +(reqs.filter(q => q.status === 'met').length / reqs.length).toFixed(2) : null,
    byKind,
    // requests built differently from the build the people judged (the AI reading varies run to run): not compared
    otherBuild: rows.filter(r => r.compare.otherBuild).length,
    items: { compared: judged.length, agree: judged.filter(c => c.agree).length, disagree: judged.filter(c => !c.agree).length, unknown: cmp.filter(c => c.agree === null).length, disagreementClasses: classes },
    requestMarks: { same: marks.filter(c => c.humanMark === c.systemMark).length, bothSeeIgnored: marks.filter(c => c.humanMark !== 'o' && c.systemMark !== 'o').length, humanIgnored: marks.filter(c => c.humanMark !== 'o').length, systemIgnored: marks.filter(c => c.systemMark !== 'o').length, of: marks.length },
  };
};
const summary = { at: new Date().toISOString(), usedAI: useAI, reusedReadings: !!reused, temperature: reused ? 'reused' : TEMPERATURE ?? 'editor', aiCalls, local: summarize('local'), ai: useAI ? summarize('ai') : null };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, results }, null, 2));
if (useAI && !reused) fs.writeFileSync(path.join(out, 'blueprints.json'), JSON.stringify(blueprints, null, 1));
console.log(JSON.stringify({ local: summary.local && { ...summary.local, byKind: undefined }, ai: summary.ai && { ...summary.ai, byKind: undefined } }, null, 1));
for (const reading of ['local', 'ai']) if (summary[reading]) console.log(reading, Object.entries(summary[reading].byKind).map(([k, v]) => `${k} ${v.met}/${v.total}`).join(' · '));
