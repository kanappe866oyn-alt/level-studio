// (2026-12-09, docs chapter 68) The picture of a stage's flow, from above: the graph of places the code built the flow
// on (each place a dot with its name, each passage between two places a line, the way from the start to the goal in
// bold), the stage's pieces as faint footprints, and the flow's pieces numbered in the order they are played
// (1 鍵 → 2 鍵の扉 → 宝箱; the far end's switch → the bridge back). No browser: an SVG per stage.
//   node tools/flow_diagram.mjs                    (the representative cases, into output/play-flow-2026-12-09/diagram)
//   FLOW_CASES='[["…","free",2101]]' OUT=… node tools/flow_diagram.mjs
import fs from 'node:fs';
import path from 'node:path';
import { generateDiorama } from '../src/diorama/generate.js';

export const FLOW_SHOW_CASES = [
  ['お屋敷の中を探検して、鍵を探して扉を開ける', 'free', 2101, 'free-indoor'],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと、鍵を探して扉を開ける', 'free', 2201, 'free-town'],
  ['らせんのコースで、奥まで行くとスタートへの近道が開く', 'athletic', 3, 'athletic-spiral'],
  ['溶岩の火山を登るアスレチックで、上から下へ降りて戻る', 'athletic', 8, 'athletic-descent'],
  ['学校の中で撃ち合い、スイッチで扉が開く', 'fps', 2107, 'fps-indoor'],
  ['港町で撃ち合い、鍵を取ると扉が開く', 'fps', 11, 'fps-harbor'],
];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function flowSvg(r, { size = 720, title = '' } = {}) {
  const flow = r.plan.flow;
  const pieces = r.objects.filter(o => o.role === 'diorama' && o.diorama?.kind !== 'terrain' && !o.diorama?.flow && o.size[0] < 60 && o.size[2] < 60);
  const ground = r.objects.filter(o => o.role === 'diorama' && o.diorama?.kind === 'terrain');
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of [...ground, ...pieces]) { x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2); z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2); }
  // a building with upper floors: one panel per floor, side by side (the places' heights in storeys)
  const indoor = !!r.plan.floorGraph && !r.plan.town;
  const hs = indoor && flow ? [...new Set(flow.graph.places.map(q => Math.round(q.p[1] * 2) / 2))].sort((a, b) => a - b) : [];
  const levels = [];
  for (const h of hs) if (!levels.length || h - levels[levels.length - 1] >= 2.2) levels.push(h);
  const levelOf = y => (levels.length > 1 ? levels.reduce((best, h, i) => (y >= h - 1.2 ? i : best), 0) : 0);
  if (levels.length > 1) {
    // (the panels frame the building itself, not the whole ground)
    x0 = Infinity; x1 = -Infinity; z0 = Infinity; z1 = -Infinity;
    for (const o of pieces) { x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2); z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2); }
  }
  const nL = Math.max(1, levels.length);
  const pad = 16, head = 64, gapL = 24;
  const k = (size * (nL > 1 ? 1.5 : 1) - 2 * pad - (nL - 1) * gapL) / Math.max((x1 - x0) * nL, z1 - z0, 1);
  const panelW = (x1 - x0) * k;
  const W0 = Math.round(panelW * nL + (nL - 1) * gapL + 2 * pad), W = Math.max(W0, 560), ox = (W - W0) / 2, H = Math.round((z1 - z0) * k + 2 * pad + head + (nL > 1 ? 16 : 0));
  let L = 0; const top0 = head + (nL > 1 ? 16 : 0);
  const X = x => +(ox + pad + L * (panelW + gapL) + (x - x0) * k).toFixed(1), Z = z => +(top0 + pad + (z - z0) * k).toFixed(1);
  const at = y => { L = levelOf(y); return true; };
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'Noto Sans JP','Yu Gothic',sans-serif">`);
  out.push(`<rect width="${W}" height="${H}" fill="#14171f"/>`);
  out.push(`<text x="${pad}" y="24" fill="#e9edf5" font-size="15" font-weight="700">${esc(title || r.report.title)}</text>`);
  out.push(`<text x="${pad}" y="46" fill="#f2c14e" font-size="12.5">遊びの流れ：${esc(r.report.flow?.line || '（なし）')}</text>`);
  if (nL > 1) for (let i = 0; i < nL; i++) { L = i; out.push(`<rect x="${X(x0) - 4}" y="${Z(z0) - 4}" width="${(panelW + 8).toFixed(1)}" height="${((z1 - z0) * k + 8).toFixed(1)}" fill="#1f2530"/>`); out.push(`<text x="${X(x0)}" y="${Z(z0) - 8}" fill="#9fb0cc" font-size="12" font-weight="700">${i + 1}階</text>`); }
  L = 0;
  if (nL === 1) for (const o of ground) out.push(`<rect x="${X(o.pos[0] - o.size[0] / 2)}" y="${Z(o.pos[2] - o.size[2] / 2)}" width="${(o.size[0] * k).toFixed(1)}" height="${(o.size[2] * k).toFixed(1)}" fill="#1f2530"/>`);
  for (const o of pieces) if (at(o.pos[1] - o.size[1] / 2 + 0.3)) out.push(`<rect x="${X(o.pos[0] - o.size[0] / 2)}" y="${Z(o.pos[2] - o.size[2] / 2)}" width="${Math.max(1, o.size[0] * k).toFixed(1)}" height="${Math.max(1, o.size[2] * k).toFixed(1)}" fill="#2c3442" stroke="#38414f" stroke-width="0.5"/>`);
  if (flow) {
    const P = flow.graph.places;
    const seg = (a, b, attrs) => { at(a[1]); const xa = X(a[0]), za = Z(a[2]); const la = L; at(b[1]); const xb = X(b[0]), zb = Z(b[2]); out.push(`<line x1="${xa}" y1="${za}" x2="${xb}" y2="${zb}" ${attrs}${la !== L ? ' stroke-dasharray="3 4"' : ''}/>`); };
    for (const [a, b] of flow.graph.links) seg(P[a].p, P[b].p, 'stroke="#5b6b85" stroke-width="1.4"');
    const route = flow.graph.route;
    for (let i = 1; i < route.length; i++) seg(P[route[i - 1]].p, P[route[i]].p, 'stroke="#8fb3ff" stroke-width="3" stroke-opacity="0.55"');
    for (const q of P) {
      at(q.p[1]);
      const c = q.name === 'スタート' ? '#3fd6ff' : /ゴール|相手の陣地/.test(q.name) ? '#ffd23f' : '#9aa6bb';
      out.push(`<circle cx="${X(q.p[0])}" cy="${Z(q.p[2])}" r="4" fill="${c}"/>`);
      out.push(`<text x="${X(q.p[0]) + 6}" y="${Z(q.p[2]) - 5}" fill="#c9d2e3" font-size="10">${esc(q.name)}</text>`);
    }
    // the flow's pieces, numbered in the order they are played
    let n = 1;
    const ordered = [...flow.steps.filter(s => s.kind === 'key' || s.kind === 'gate'), ...flow.steps.filter(s => s.kind !== 'key' && s.kind !== 'gate')];
    const badge = (p, label, color) => { at(p[1]); const x = X(p[0]), z = Z(p[2]); out.push(`<circle cx="${x}" cy="${z}" r="10" fill="${color}" stroke="#14171f" stroke-width="2"/>`); out.push(`<text x="${x}" y="${z + 4}" fill="#14171f" font-size="11" font-weight="700" text-anchor="middle">${n++}</text>`); out.push(`<text x="${x + 13}" y="${z + 4}" fill="${color}" font-size="12" font-weight="700" stroke="#14171f" stroke-width="3" paint-order="stroke">${esc(label)}</text>`); };
    for (const s of ordered) {
      const op = s.opener;
      if (s.bridge) seg(s.bridge.a, s.bridge.b, 'stroke="#5fd0ff" stroke-width="4" stroke-dasharray="6 4"');
      if (s.door) { const d = s.door, px = -d.d[1], pz = d.d[0]; at(d.h); out.push(`<line x1="${X(d.cx - px * d.width / 2)}" y1="${Z(d.cz - pz * d.width / 2)}" x2="${X(d.cx + px * d.width / 2)}" y2="${Z(d.cz + pz * d.width / 2)}" stroke="#ff6b4a" stroke-width="5"/>`); }
      if (s.fence) { const f = s.fence; at(f.c[1]); out.push(`<rect x="${X(f.c[0] - f.half)}" y="${Z(f.c[2] - f.half)}" width="${(2 * f.half * k).toFixed(1)}" height="${(2 * f.half * k).toFixed(1)}" fill="none" stroke="#b08a5a" stroke-width="2" transform="rotate(${(-f.ry * 180 / Math.PI).toFixed(1)} ${X(f.c[0])} ${Z(f.c[2])})"/>`); }
      badge(op.p, op.role === 'key' ? `鍵（${op.place}）` : `スイッチ（${op.place}）`, op.role === 'key' ? '#f2c14e' : '#6dff7a');
      if (s.opener2) badge(s.opener2.p, `スイッチ（${s.opener2.place}）`, '#6dff7a');
      if (s.door) badge([s.door.cx, s.door.h, s.door.cz], s.kind === 'key' ? '鍵の扉' : s.oneWay ? '近道の扉' : '扉', '#ff6b4a');
      if (s.bridge) badge(s.bridge.a.map((v, i) => (v + s.bridge.b[i]) / 2), s.kind === 'bridge' ? '出てくる橋' : '近道の橋', '#5fd0ff');
      if (s.target) badge(s.target.p, '宝箱', '#ffd23f');
    }
  }
  out.push(`<text x="${W - pad}" y="${H - 6}" fill="#6c7891" font-size="10" text-anchor="end">上から見た図（北が上）・線＝場所のつながり・太線＝スタートからの道・番号＝遊ぶ順</text>`);
  out.push('</svg>');
  return out.join('\n');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const cases = process.env.FLOW_CASES ? JSON.parse(process.env.FLOW_CASES) : FLOW_SHOW_CASES;
  const dir = path.resolve(process.env.OUT || 'output/play-flow-2026-12-09/diagram');
  fs.mkdirSync(dir, { recursive: true });
  const index = [];
  for (const [text, mode, seed, name, vary] of cases) {
    const r = generateDiorama({ text, mode, seed, vary: vary || 0 });
    const file = `${name || `${mode}-${seed}`}${vary ? `-v${vary}` : ''}.svg`;
    fs.writeFileSync(path.join(dir, file), flowSvg(r, { title: `${text}（${mode}・seed ${seed}${vary ? `・押し直し${vary}回目` : ''}）` }));
    index.push({ text, mode, seed, vary: vary || 0, file, layout: r.report.layout, line: r.report.flow?.line || '', missing: r.report.flow?.missing || [], checks: r.report.checks.filter(c => c.id.startsWith('flow')).map(c => ({ id: c.id, ok: c.ok, detail: c.detail })) });
    console.log(file, r.report.flow?.line || '(なし)');
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 1));
}
