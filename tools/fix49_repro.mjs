// (2026-11-24, docs chapter 49) stage 0: reproduce the findings of the second recheck (AI 0 calls: saved readings)
import fs from 'node:fs';
import { generateDiorama, fidelityScore } from '../src/diorama/generate.js';
const bps = JSON.parse(fs.readFileSync('output/recheck-2026-11-24/ai-wait/blueprints.json', 'utf8'));
const which = process.argv[2] || 'a3';
const goalH = r => { const a = r.plan?.anchors || {}; return a.goal && a.spawn ? +(a.goal[1] - a.spawn[1]).toFixed(1) : '?'; };
function presses({ text, mode, blueprint, seed }) {
  const out = [];
  const t0 = Date.now();
  const first = generateDiorama({ text, mode, ...(blueprint ? { blueprint } : {}), seed });
  out.push({ vary: 0, ok: first.report.checks.filter(c=>c.ok).length+"/"+first.report.checks.length, layout: first.report.layout, shape: first.report.skeleton?.shape || first.report.build?.skeleton?.shape, fid: fidelityScore(first.report), goal: goalH(first), ms: Date.now() - t0 });
  for (let v = 1; v <= 4; v++) {
    const t = Date.now();
    const r = generateDiorama({ text, mode, ...(blueprint ? { blueprint } : {}), seed, vary: v, keepMet: fidelityScore(first.report), firstLayout: first.report.layout, firstStage: { objects: first.objects, plan: first.plan } });
    out.push({ vary: v, ok: r.report.checks.filter(c=>c.ok).length+"/"+r.report.checks.length, layout: r.report.layout, shape: r.report.skeleton?.shape || r.report.build?.skeleton?.shape, fid: fidelityScore(r.report), goal: goalH(r), ms: Date.now() - t, kept: r.report.pressKept?.tries });
  }
  return out;
}
const SEEDS = process.env.SEEDS ? process.env.SEEDS.split(',').map(Number) : [133276842, 1168084347, 1184861966];
const cases = {
  l3: () => [{ k: 'l3', text: '溶岩の火山で頂上を目指す', mode: 'athletic' }],
  a3: () => [['a3@gemini-3.5-flash-lite'], ['a3@gemini-3.1-flash-lite']].map(([k]) => ({ k, text: '溶岩の火山で頂上を目指す', mode: 'athletic', blueprint: bps[k] })),
};
for (const c of cases[which]()) for (const seed of SEEDS) {
  console.log(c.k, seed);
  for (const r of presses({ ...c, seed })) console.log('  ', JSON.stringify(r));
}
