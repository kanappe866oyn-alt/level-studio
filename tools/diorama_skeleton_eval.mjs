// Originality yardstick (2026-11-18, docs chapter 44) on the 75 fixed requests (tools/diorama_skeleton_prompts.mjs):
//   - same skeleton: pairs of DIFFERENT requests (same mode) whose built skeletons are alike (skeletonMeasure.js,
//     similarity >= SAME_SKELETON), per mode and in all
//   - layout kept: the requests that ask for a layout, judged on the built stage (judgeLayout)
//   - five builds: each request built 5 times the way the editor builds a first stage (FIVE=1), and how many of the
//     5 are told apart (no two the same skeleton)
//   - a sheet of every skeleton as a small top view (sheet.html), grouped by alike skeletons
// Each request is built with the mode its intent names (the mode buttons), with the local reading and / or the AI
// reading (one AI call per request, saved to blueprints.json; REUSE=<dir> builds the saved readings again, 0 calls).
//   node tools/diorama_skeleton_eval.mjs
//     OUT=output/skeleton-2026-11-18/before   NOAI=1   REUSE=<dir>   TEMPERATURE=0   IDS=sf01,sp02   FIVE=1   PRESSES=1
// The AI key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
// the same score as generate.js fidelityScore (kept here so the tool also measures code from before it)
const fidelityScore = report => (report?.fidelity ? (report.fidelity.met || 0) + 0.5 * (report.fidelity.partial || 0) : 0);
import { stageFloor, skeletonSignature, skeletonSimilarity, judgeLayout, SAME_SKELETON, SIG } from '../src/diorama/skeletonMeasure.js';

const out = path.resolve(process.env.OUT || 'output/skeleton-2026-11-18/eval');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const list = SKELETON_PROMPTS.filter(p => !ids || ids.has(p.id));
const apiKey = process.env.GEMINI_API_KEY || (() => { try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; } })();
const reused = process.env.REUSE ? JSON.parse(fs.readFileSync(path.join(process.env.REUSE, 'blueprints.json'), 'utf8')) : null;
const useAI = !process.env.NOAI && (!!reused || !!apiKey);
const TEMPERATURE = process.env.TEMPERATURE ? Number(process.env.TEMPERATURE) : undefined;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hide = s => (apiKey ? String(s).split(apiKey).join('***') : String(s));

// the seeds the editor gives a first build (FIVE=1): the editor's own choice when it has one (stage 1, editorSeed),
// else none (the seed then comes from the sentence, as before stage 1)
const seedsModule = await import('../src/diorama/seeds.js').catch(() => null);
const editorSeeds = n => Array.from({ length: n }, (_, i) => (seedsModule?.measuringSeed ? seedsModule.measuringSeed(i) : undefined));
// (2026-11-21) PRESSES=1: the 5 builds are the editor's first build and four presses of 「別の配置で作る」 (seed stepped as the
// editor steps it, seeds.js editorSeed, and vary = the press number), the way a person gets 5 stages from one sentence
const pressSeeds = () => { const out = [seedsModule.measuringSeed(0)]; for (let i = 1; i < 5; i++) out.push(seedsModule.editorSeed({ variation: true, previousSeed: out[i - 1] })); return out; };

async function blueprintFor(text, mode) {
  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const { requestBlueprint } = await import('../src/diorama/ai.js');
  const { DEFAULT_CLOUD_MODEL } = await import('../src/core/modelProfiles.js');
  let last;
  for (let i = 0; i < 2; i++) {
    try { return await requestBlueprint({ GoogleGenerativeAI, apiKey, model: process.env.MODEL || DEFAULT_CLOUD_MODEL, text, mode, timeoutMs: 40000, temperature: TEMPERATURE }); }
    catch (e) { last = hide(e.message || e).slice(0, 160); if (/429/.test(last)) break; await sleep(3000); }
  }
  throw new Error(last);
}

// (2026-11-24, docs chapter 48) `keepMet`: a press keeps at least the first build's fidelity, as the editor asks
function build(p, blueprint, seed, vary = 0, keepMet, firstLayout, firstStage) {
  const t = Date.now();
  const r = generateDiorama({ text: p.text, mode: p.intent, ...(blueprint ? { blueprint } : {}), ...(Number.isFinite(seed) ? { seed } : {}), ...(vary ? { vary } : {}), ...(vary && Number.isFinite(keepMet) && !process.env.NOKEEP ? { keepMet } : {}), ...(vary && firstLayout ? { firstLayout } : {}), ...(vary && firstStage ? { firstStage } : {}) });
  const ms = Date.now() - t;
  const floor = stageFloor(r);
  const sig = skeletonSignature(floor);
  const layout = p.want.layout ? judgeLayout(p.want.layout, floor, r.objects) : null;
  return {
    id: p.id, mode: r.report.mode, layout: r.report.layout, built: r.report.assembly ? 'assembled' : 'type', theme: r.report.themeId, seed: r.report.seed,
    checks: `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`, allChecks: r.report.checks.every(c => c.ok), repairs: r.report.repairs.length,
    ms, sig, layoutJudge: layout, assembly: r.report.assembly || null, stage: vary ? null : { objects: r.objects, plan: r.plan },
    fid: fidelityScore(r.report), fidTotal: r.report.fidelity?.total || 0, pressKept: r.report.pressKept || null,
  };
}

// group stages into alike skeletons and count the alike pairs of different requests (same mode)
function pairs(rows) {
  const out = [];
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    if (rows[i].mode !== rows[j].mode) continue;
    const s = skeletonSimilarity(rows[i].sig, rows[j].sig);
    if (s >= SAME_SKELETON) out.push({ a: rows[i].id, b: rows[j].id, s: Math.round(s * 100) / 100, la: rows[i].layout, lb: rows[j].layout });
  }
  return out;
}

// colours of a block: by height (low blue, level green, raised orange, high red), paler when only part is walked,
// a dark border when floors are stacked; grey a building, white nothing walked
const HUES = { 1: ['#a9bfd8', '#5b7fa6'], 2: ['#cfe3c3', '#86b872'], 3: ['#f0d6a4', '#d9a94e'], 4: ['#e8b0a8', '#c0584a'] };
const colourOf = c => (c === 0 ? '#f4f1ea' : c === 5 ? '#666' : HUES[Math.floor((c % 100) / 10)][(c % 10) - 1]);
const svgOf = sig => `<svg viewBox="0 0 ${SIG} ${SIG}" width="96" height="96">${sig.grid.map((c, i) => `<rect x="${i % SIG}" y="${Math.floor(i / SIG)}" width="1" height="1" fill="${colourOf(c)}"${c >= 100 ? ' stroke="#222" stroke-width="0.12"' : ''}/>`).join('')}</svg>`;

async function run(reading) {
  const rows = [];
  const blueprints = {};
  let aiCalls = 0;
  for (const p of list) {
    let blueprint = null;
    if (reading === 'ai') {
      try { blueprint = reused ? reused[p.id] : (aiCalls++, await blueprintFor(p.text, p.intent)); }
      catch (e) { console.log(p.id, 'AI failed:', e.message); }
      if (!reused) { blueprints[p.id] = blueprint; await sleep(600); }
      if (!blueprint) { rows.push({ id: p.id, failed: true }); continue; }
    }
    const row = build(p, blueprint);
    row.stage = null;
    if (process.env.FIVE) {
      let five;
      if (process.env.PRESSES) { const seeds = pressSeeds(); const f0 = build(p, blueprint, seeds[0], 0); five = [f0, ...seeds.slice(1).map((seed, i) => build(p, blueprint, seed, i + 1, f0.fid, f0.layout, f0.stage))]; }
      else five = editorSeeds(5).map(seed => build(p, blueprint, seed));
      let alike = 0;
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (skeletonSimilarity(five[i].sig, five[j].sig) >= SAME_SKELETON) alike++;
      row.five = { alikePairs: alike, apart: alike === 0, layouts: five.map(f => f.layout), seeds: five.map(f => f.seed), sigs: five.map(f => f.sig), ms: Math.max(...five.map(f => f.ms)), msList: five.map(f => f.ms), builts: five.map(f => f.built), checks: five.map(f => f.allChecks), repairs: five.map(f => f.repairs), fids: five.map(f => f.fid), fidTotal: five[0].fidTotal, kept: five.map(f => !!f.pressKept) };
      // (the first build's stage was kept only for the presses: freed, so a run of 150 requests does not run out of memory)
      for (const f of five) f.stage = null;
    }
    rows.push(row);
    console.log(`${reading} ${p.id} ${row.layout}${row.built === 'assembled' ? '(組)' : ''} ${row.theme} ${row.checks} ${row.ms}ms${row.layoutJudge ? ' layout:' + (row.layoutJudge.ok ? 'o' : 'x') : ''}${row.five ? ' five:' + (row.five.apart ? 'o' : 'x' + row.five.alikePairs) : ''}`);
  }
  if (reading === 'ai' && !reused) fs.writeFileSync(path.join(out, 'blueprints.json'), JSON.stringify(blueprints, null, 1));
  const ok = rows.filter(r => !r.failed);
  const same = pairs(ok);
  const byMode = m => same.filter(x => ok.find(r => r.id === x.a).mode === m).length;
  const asked = ok.filter(r => r.layoutJudge);
  const summary = {
    reading, aiCalls, temperature: TEMPERATURE ?? null, built: ok.length, failed: rows.length - ok.length,
    samePairs: same.length, samePairsByMode: { free: byMode('free'), fps: byMode('fps'), athletic: byMode('athletic') },
    layoutKept: `${asked.filter(r => r.layoutJudge.ok).length}/${asked.length}`,
    layoutItemsKept: `${asked.flatMap(r => Object.values(r.layoutJudge.items)).filter(i => i.ok).length}/${asked.flatMap(r => Object.values(r.layoutJudge.items)).length}`,
    allChecks: `${ok.filter(r => r.allChecks).length}/${ok.length}`, repaired: ok.filter(r => r.repairs).length,
    assembled: ok.filter(r => r.built === 'assembled').length,
    msMax: Math.max(...ok.map(r => r.ms)), msMean: Math.round(ok.reduce((s, r) => s + r.ms, 0) / ok.length),
    ...(process.env.FIVE ? { fiveApart: `${ok.filter(r => r.five.apart).length}/${ok.length}`, fiveMsMax: Math.max(...ok.map(r => r.five.ms)) } : {}),
    typesUsed: Object.fromEntries(['free', 'fps', 'athletic'].map(m => [m, [...new Set(ok.filter(r => r.mode === m).map(r => r.layout))].length])),
  };
  fs.writeFileSync(path.join(out, `${reading}.json`), JSON.stringify({ summary, same, rows: rows.map(r => ({ ...r, stage: undefined, sig: r.sig?.grid.join(',') })) }, null, 1));
  // the sheet: one small top view per request, alike skeletons side by side
  const groups = [];
  for (const r of ok) {
    const g = groups.find(g => g.mode === r.mode && g.rows.some(q => skeletonSimilarity(q.sig, r.sig) >= SAME_SKELETON));
    if (g) g.rows.push(r); else groups.push({ mode: r.mode, rows: [r] });
  }
  const card = r => `<figure>${svgOf(r.sig)}<figcaption>${r.id} ${r.layout}${r.built === 'assembled' ? '（組み立て）' : ''}<br>${r.theme}${r.layoutJudge ? ` 間取り${r.layoutJudge.ok ? '○' : '×'}` : ''}</figcaption></figure>`;
  const fiveRow = r => r.five ? `<div class="five"><b>${r.id} 5回</b>${r.five.sigs.map((s, i) => `<figure>${svgOf(s)}<figcaption>${r.five.layouts[i]}</figcaption></figure>`).join('')}</div>` : '';
  const html = `<!doctype html><meta charset="utf-8"><title>骨格のシート ${reading}</title><style>body{font:12px sans-serif;background:#fff;color:#222;margin:16px}figure{display:inline-block;margin:4px;text-align:center;vertical-align:top;width:110px}svg{border:1px solid #ccc;image-rendering:pixelated}.g{border-top:1px solid #ddd;padding:6px 0}.five{border-top:1px dashed #ddd}</style>
<h1>骨格のシート（${reading}）</h1><p>${JSON.stringify(summary)}</p><p>色：白=歩けない／空、青=低い床、緑=スタートと同じ高さ、橙=高い床、赤=とても高い床（薄い色=一部だけ歩ける）、灰=建物、黒い枠=床が上下に重なる</p>
${['free', 'fps', 'athletic'].map(m => `<h2>${m}</h2>` + groups.filter(g => g.mode === m).map(g => `<div class="g">${g.rows.length > 1 ? `<b>同じ骨格 ${g.rows.length}件</b><br>` : ''}${g.rows.map(card).join('')}</div>`).join('')).join('')}
${process.env.FIVE ? '<h2>同じ文で5回</h2>' + ok.map(fiveRow).join('') : ''}`;
  fs.writeFileSync(path.join(out, `sheet-${reading}.html`), html);
  console.log(reading, JSON.stringify(summary));
  return summary;
}

const readings = process.env.ONLY ? [process.env.ONLY] : ['local', ...(useAI ? ['ai'] : [])];
for (const r of readings) await run(r);
