// Audit of a finished stage against what was asked: not only that a feature exists, but where it is, how big it is
// and what it connects to. Reads a saved project (eval/projects/<model>/<id>.json); no API calls.
//   node tools/audit_features.mjs eval/projects/gemini-3.5-flash-lite/terrace_text_y.json
// It prints facts (compass position on the ground, extent, levels, spans, connections); whether they match the
// request is judged against the request's words (north = -Z, east = +X).
import fs from 'node:fs';
import { surfaceTop, createSpatialWorld, worldXZ } from '../src/core/spatialGeometry.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const project = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const objects = project.objects, rationale = project.metadata?.design_rationale || {}, compilation = rationale.terrain_compilation, source = compilation?.source || {};
const ground = objects.find(o => o.role === 'ground'), terrain = objects.find(o => o.id === '__generated_terrain');
const [gw, gd] = [ground.size[0], ground.size[2]];
const compass = (x, z) => {
  const ns = Math.abs(z) < gd * 0.12 ? '' : z < 0 ? '北(奥)' : '南(手前)', ew = Math.abs(x) < gw * 0.12 ? '' : x > 0 ? '東(右)' : '西(左)';
  return `${ns}${ew}` || '中央';
};
const out = { ground: `${gw}×${gd}m` };

out.terraces = (source.terraces || []).map(t => {
  const pads = (source.pads || []).filter(p => p.from === 'terrace' && p.terrace === (source.terraces || []).indexOf(t));
  return { 位置: compass(t.x, t.z), 向き: t.direction, 段数: pads.length, 段差: t.rise, 最下段標高: pads[0]?.height, 最上段標高: pads.at(-1)?.height,
    広さ: `${t.width}×${t.depth}m`, 段の高さ: pads.map(p => p.height), 実際の標高: pads.map(p => +(surfaceTop(terrain, p.x, p.z) ?? NaN).toFixed(2)) };
});
const waters = objects.filter(o => o.role === 'water');
out.rivers = (source.rivers || []).map(r => ({ 位置: compass(r.points.reduce((s, p) => s + p.x, 0) / r.points.length, r.points.reduce((s, p) => s + p.z, 0) / r.points.length), 幅: r.width, 点: r.points.length, 向き: Math.abs(r.points.at(-1).x - r.points[0].x) > Math.abs(r.points.at(-1).z - r.points[0].z) ? '東西' : '南北' }));
out.水の部品 = waters.map(w => ({ id: w.id, 水面: +(w.pos[1] + w.size[1] / 2).toFixed(2), 深さ: +w.size[1].toFixed(2), 中心: compass(w.pos[0], w.pos[2]) }));
const inWater = (x, z) => waters.some(w => { const dx = x - w.pos[0], dz = z - w.pos[2], yaw = w.rot?.[1] || 0; return Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz) <= w.size[0] / 2 && Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dz) <= w.size[2] / 2; });
out.bridges = objects.filter(o => o.role === 'bridge').map(b => {
  const yaw = b.rot?.[1] || 0, alongX = b.size[0] >= b.size[2], half = Math.max(b.size[0], b.size[2]) / 2 - 0.3;
  const ends = [-1, 1].map(s => { const lx = alongX ? s * half : 0, lz = alongX ? 0 : s * half; const [x, z] = worldXZ(b, lx, lz); return { x, z, 地面: +(surfaceTop(terrain, x, z) ?? NaN).toFixed(2), 水の上: inWater(x, z) }; });
  const deck = +(b.pos[1] + b.size[1] / 2).toFixed(2), mid = worldXZ(b, 0, 0);
  return { id: b.id, 位置: compass(b.pos[0], b.pos[2]), 長さ: Math.max(b.size[0], b.size[2]), 幅: Math.min(b.size[0], b.size[2]), 床の高さ: deck, 中央は水の上: inWater(mid[0], mid[1]), 両端は岸: ends.every(e => !e.水の上), 端の地面: ends.map(e => e.地面), 床と岸の差: ends.map(e => +(deck - e.地面).toFixed(2)) };
});
out.formations = (source.formations || []).map(f => ({ 位置: compass(f.x, f.z), 個数: f.count, 高さ: f.height }));
out.岩壁の実物 = objects.filter(o => o.role === 'cliff').map(o => ({ 位置: compass(o.pos[0], o.pos[2]), 高さ: +o.size[1].toFixed(1) }));
out.階段 = objects.filter(o => o.role === 'climb').map(o => ({ id: o.id, 位置: compass(o.pos[0], o.pos[2]), 高さ: +o.size[1].toFixed(1) }));
out.道 = (source.paths || []).map((p, i) => ({ 番号: i + 1, 由来: p.from || 'モデル', 幅: p.width, 点: p.points.length, 始点: compass(p.points[0].x, p.points[0].z), 終点: compass(p.points.at(-1).x, p.points.at(-1).z), 高さの範囲: [Math.min(...p.points.map(q => q.height)), Math.max(...p.points.map(q => q.height))].map(v => +v.toFixed(2)) }));
const nav = inspectGeneratedNavigation(objects);
out.歩行検査 = { 状態: nav.status, 問題: nav.issues };
out.組み立ての記録 = (rationale.generation_assembly?.changes || []).filter(c => c.kind).map(c => `${c.kind}: ${c.reason}`).slice(0, 40);
console.log(JSON.stringify(out, null, 1));
