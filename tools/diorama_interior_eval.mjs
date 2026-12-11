// The variety yardstick of indoor and building + grounds stages (2026-12-01, docs chapter 60) on the fixed requests
// of tools/diorama_interior_prompts.mjs, measured as ch.44 measured skeletons (src/diorama/interiorMeasure.js):
//   five     each request built 5 times the way a person gets 5 stages from one sentence: the editor's first build
//            and four presses of 「別の配置で作る」 (seed stepped as the editor steps it, vary = the press number);
//            a request passes when no two of the 5 have the same plan (planSimilarity >= SAME_PLAN)
//   same     pairs of DIFFERENT requests of the same group whose first builds have the same plan
//   rough    the same two counts on the rough layout (layoutSimilarity: 4 m cells, a few metres moved is the same)
//   furniture  per stage: pieces against a wall / out in the room / groups (furnitureStats)
//   sheet    sheet-<reading>.html: every first build and its 4 presses as small top views
// Readings: 'local' (the local reading, every request) and 'saved' (the AI readings saved by earlier runs, for the
// requests that have one: 0 AI calls). This tool never calls the AI.
//   node tools/diorama_interior_eval.mjs   OUT=output/variety-2026-12-01/before   IDS=i01,g01   ONLY=local|saved
import fs from 'node:fs';
import path from 'node:path';
import { INTERIOR_PROMPTS } from './diorama_interior_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';
import { planSignature, planSimilarity, layoutSimilarity, planSymmetry, furnitureStats, SAME_PLAN } from '../src/diorama/interiorMeasure.js';

const out = path.resolve(process.env.OUT || 'output/variety-2026-12-01/eval');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const list = INTERIOR_PROMPTS.filter(p => !ids || ids.has(p.id));
const fidelityScore = report => (report?.fidelity ? (report.fidelity.met || 0) + 0.5 * (report.fidelity.partial || 0) : 0);
const savedCache = new Map();
const savedFor = p => {
  if (!p.saved) return null;
  const [dir, id] = p.saved;
  if (!savedCache.has(dir)) savedCache.set(dir, JSON.parse(fs.readFileSync(path.join(dir, 'blueprints.json'), 'utf8')));
  return savedCache.get(dir)[id] || null;
};
// each request its own first seed (as a person's first build gets a fresh one), from its place in the fixed list, so
// two different requests are not compared on the same seed
export const pressSeeds = p => { const s = [measuringSeed(INTERIOR_PROMPTS.indexOf(p))]; for (let i = 1; i < 5; i++) s.push(editorSeed({ variation: true, previousSeed: s[i - 1] })); return s; };

// as tools/diorama_skeleton_eval.mjs builds a first stage and a press (keepMet, firstLayout, firstStage as the editor)
function build(p, blueprint, seed, vary = 0, first = null) {
  const t = Date.now();
  const r = generateDiorama({ text: p.text, mode: p.intent, ...(blueprint ? { blueprint } : {}), seed, ...(vary ? { vary, keepMet: first.fid, firstLayout: first.layout, firstStage: first.stage } : {}) });
  const ms = Date.now() - t;
  const sig = planSignature(r);
  return {
    layout: r.report.layout, built: r.report.assembly ? 'assembled' : 'type', theme: r.report.themeId, seed: r.report.seed, ms,
    allChecks: r.report.checks.every(c => c.ok), failed: r.report.checks.filter(c => !c.ok).map(c => c.id || c.label),
    rooms: (r.plan.districts || []).length, symmetry: +planSymmetry(sig).toFixed(2), sig, furniture: furnitureStats(r),
    fid: fidelityScore(r.report), stage: vary ? null : { objects: r.objects, plan: r.plan }, objects: r.objects,
    variant: r.plan.variant && (r.plan.variant.shape || r.plan.variant.graph) ? { shape: r.plan.variant.shape, symmetric: r.plan.variant.symmetric, loops: r.plan.variant.loops, rules: r.plan.variant.rules, building: r.plan.variant.building } : null,
  };
}

// a small top view: walls black, other big things grey, furniture blue against a wall / orange out in the room
function svgOf(b, size = 150) {
  const keys = [...b.sig.wall, ...b.sig.big].map(k => k.split(',').map(Number));
  if (!keys.length) return '<svg width="150" height="150"></svg>';
  const xs = keys.map(k => k[0]), zs = keys.map(k => k[1]);
  const x0 = Math.min(...xs) - 1, z0 = Math.min(...zs) - 1, w = Math.max(...xs) - x0 + 2, d = Math.max(...zs) - z0 + 2;
  const rect = (k, fill) => { const [x, z] = k.split(',').map(Number); return `<rect x="${x - x0}" y="${z - z0}" width="1" height="1" fill="${fill}"/>`; };
  return `<svg viewBox="0 0 ${w} ${d}" width="${size}" height="${Math.round(size * d / w)}" style="background:#f6f3ec">${[...b.sig.big].map(k => rect(k, '#b9b2a4')).join('')}${[...b.sig.wall].map(k => rect(k, '#2b2b2b')).join('')}</svg>`;
}

function run(reading) {
  const rows = [];
  for (const p of list) {
    const blueprint = reading === 'saved' ? savedFor(p) : null;
    if (reading === 'saved' && !blueprint) continue;
    const seeds = pressSeeds(p);
    const first = build(p, blueprint, seeds[0]);
    const five = [first, ...seeds.slice(1).map((s, i) => build(p, blueprint, s, i + 1, first))];
    let alike = 0, alikeL = 0;
    const sims = [];
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const s = planSimilarity(five[i].sig, five[j].sig); sims.push(+s.toFixed(2)); if (s >= SAME_PLAN) alike++; if (layoutSimilarity(five[i].sig, five[j].sig) >= SAME_PLAN) alikeL++; }
    rows.push({ p, five, alike, alikeL, sims });
    const f = first.furniture;
    console.log(`${reading} ${p.id} ${first.layout}${first.built === 'assembled' ? '(組)' : ''} ${first.theme} rooms ${first.rooms} sym ${first.symmetry} five:${alike ? 'x' + alike : 'o'} rough:${alikeL ? 'x' + alikeL : 'o'} [${Math.min(...sims)}..${Math.max(...sims)}] furniture ${f.pieces} wall ${f.wall} middle ${f.middle} groups ${f.groups} ${first.ms}ms${first.allChecks ? '' : ' checks:' + first.failed.join(',')}`);
    for (const b of five) { b.stage = null; b.objects = null; }
  }
  // pairs of different requests (same group) with the same plan (first builds)
  const same = [], sameL = [];
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    if (rows[i].p.group !== rows[j].p.group) continue;
    const s = planSimilarity(rows[i].five[0].sig, rows[j].five[0].sig);
    if (s >= SAME_PLAN) same.push({ a: rows[i].p.id, b: rows[j].p.id, s: +s.toFixed(2) });
    const l = layoutSimilarity(rows[i].five[0].sig, rows[j].five[0].sig);
    if (l >= SAME_PLAN) sameL.push({ a: rows[i].p.id, b: rows[j].p.id, s: +l.toFixed(2) });
  }
  const groups = [...new Set(rows.map(r => r.p.group))];
  const pairCount = g => { const n = rows.filter(r => r.p.group === g).length; return n * (n - 1) / 2; };
  const furn = rs => {
    const all = rs.flatMap(r => r.five.map(b => b.furniture));
    const sum = k => all.reduce((s, f) => s + f[k], 0);
    return { stages: all.length, pieces: sum('pieces'), wall: sum('wall'), middle: sum('middle'), groups: sum('groups'), wallShare: sum('pieces') ? +(sum('wall') / sum('pieces')).toFixed(2) : 0, groupsPerStage: +(sum('groups') / all.length).toFixed(2) };
  };
  const byGroup = Object.fromEntries(groups.map(g => {
    const rs = rows.filter(r => r.p.group === g);
    return [g, {
      requests: rs.length,
      fiveApart: `${rs.filter(r => !r.alike).length}/${rs.length}`,
      fiveAlikePairs: `${rs.reduce((s, r) => s + r.alike, 0)}/${rs.length * 10}`,
      samePairs: `${same.filter(x => rs.some(r => r.p.id === x.a)).length}/${pairCount(g)}`,
      roughFiveApart: `${rs.filter(r => !r.alikeL).length}/${rs.length}`,
      roughFiveAlikePairs: `${rs.reduce((s, r) => s + r.alikeL, 0)}/${rs.length * 10}`,
      roughSamePairs: `${sameL.filter(x => rs.some(r => r.p.id === x.a)).length}/${pairCount(g)}`,
      symmetric: `${rs.flatMap(r => r.five).filter(b => b.symmetry >= 0.9).length}/${rs.length * 5}`,
      rooms: [Math.min(...rs.map(r => r.five[0].rooms)), Math.max(...rs.map(r => r.five[0].rooms))],
      layouts: Object.fromEntries([...new Set(rs.map(r => r.five[0].layout))].map(l => [l, rs.filter(r => r.five[0].layout === l).length])),
      furniture: furn(rs),
      checksAllOk: `${rs.flatMap(r => r.five).filter(b => b.allChecks).length}/${rs.length * 5}`,
      msMax: Math.max(...rs.flatMap(r => r.five.map(b => b.ms))),
    }];
  }));
  const summary = { reading, samePlan: SAME_PLAN, requests: rows.length, fiveApart: `${rows.filter(r => !r.alike).length}/${rows.length}`, samePairs: same.length, roughFiveApart: `${rows.filter(r => !r.alikeL).length}/${rows.length}`, roughSamePairs: sameL.length, byGroup };
  fs.writeFileSync(path.join(out, `${reading}.json`), JSON.stringify({
    summary, same, sameL,
    rows: rows.map(r => ({ id: r.p.id, group: r.p.group, text: r.p.text, alike: r.alike, alikeL: r.alikeL, sims: r.sims, five: r.five.map(b => ({ layout: b.layout, built: b.built, variant: b.variant, theme: b.theme, seed: b.seed, rooms: b.rooms, symmetry: b.symmetry, furniture: b.furniture, allChecks: b.allChecks, failed: b.failed, ms: b.ms, wall: [...b.sig.wall].join(' '), big: [...b.sig.big].join(' ') })) })),
  }, null, 1));
  const names = { 'indoor-free': '屋内・歩いて見る', 'indoor-fps': '屋内・撃ち合い', 'indoor-ath': '屋内・アスレチック', grounds: '建物＋敷地' };
  const html = `<!doctype html><meta charset="utf-8"><title>間取りのシート ${reading}</title><style>body{font:12px sans-serif;background:#fff;color:#222;margin:16px}figure{display:inline-block;margin:3px;text-align:center;vertical-align:top}figcaption{width:150px}.row{border-top:1px solid #ddd;padding:6px 0}.bad{color:#b03020}</style>
<h1>間取りのシート（${reading === 'saved' ? '保存した AI の読み取り' : '手元の読み取り'}）</h1><p>黒＝壁・建物、灰＝そのほかの大きな物（生け垣・噴水・遊具・遮蔽物）。左が最初の1回、右の4つが「別の配置で作る」。同じ間取り＝壁の${SAME_PLAN * 100}%以上が1m以内で重なる（左右反転も同じとみなす）。</p>
<pre>${JSON.stringify(summary.byGroup, null, 1)}</pre>
${groups.map(g => `<h2>${names[g] || g}</h2>` + rows.filter(r => r.p.group === g).map(r => `<div class="row"><b>${r.p.id}</b> ${r.p.text} <span class="${r.alike ? 'bad' : ''}">5回のうち同じ間取りの組：${r.alike}/10</span>　<span class="${r.alikeL ? 'bad' : ''}">大まかな配置が同じ組：${r.alikeL}/10</span><br>${r.five.map((b, i) => `<figure>${svgOf(b)}<figcaption>${i ? '別の配置' + i : '最初'}：${b.layout}<br>部屋${b.rooms} 対称${b.symmetry} 家具 壁${b.furniture.wall}/中${b.furniture.middle}/組${b.furniture.groups}</figcaption></figure>`).join('')}</div>`).join('')).join('')}
<h2>別の文どうしで同じ間取り（${same.length}組）</h2><p>${same.map(x => `${x.a}–${x.b}（${x.s}）`).join('、')}</p><h2>別の文どうしで大まかな配置が同じ（${sameL.length}組、4mの升目）</h2><p>${sameL.map(x => `${x.a}–${x.b}（${x.s}）`).join('、')}</p>`;
  fs.writeFileSync(path.join(out, `sheet-${reading}.html`), html);
  console.log(reading, JSON.stringify(summary));
}

for (const r of process.env.ONLY ? [process.env.ONLY] : ['local', 'saved']) run(r);
