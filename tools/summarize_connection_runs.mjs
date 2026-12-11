// Reads the stages captured after each normal-screen "新規生成" (output/connection-*/NAME.drafts.json) and tabulates what each one holds about
// stairs: whether the AI's connection was built (and in which shape), which hand-drawn stairs remain, and whether the stage can still be walked
// to every floor. A capture whose request text is not the one its name stands for (the autosave had not caught up) is marked stale and not counted.
//   node tools/summarize_connection_runs.mjs <dir> [outFile]
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { validateProjectImport } from '../src/core/projectImport.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const dir = process.argv[2] || 'output/connection-2026-11-11', outFile = process.argv[3] || path.join(dir, 'summary.json');
const requests = { cabin: '山の斜面に建つ小さな山小屋。麓の入口から坂道と階段で山小屋まで登れて、途中に休める平らな場所がある。', cabinx: '山の斜面に建つ小さな山小屋。麓の道の終点から、踊り場のある折り返し階段で、山小屋の玄関前のポーチまで登れる。',
  cabinp: '山の斜面に建つ小さな山小屋。山小屋は石の基壇の上に建ち、麓の道の終点から、踊り場のある折り返し階段で、基壇の上の玄関ポーチまで登る。', lookout: '海辺の小さな高台に建つ展望台。浜辺の道の終点から階段で高台の展望台へ登れる。',
  loft: 'ロフトのある小さな展示室。入口から入って、奥の折り返し階段で、踊り場を通ってロフトのギャラリーへ上がれる。', cliff: '海辺の高い崖の上に建つ小さな見張り小屋。崖の下の浜から、崖に沿って折り返す階段で崖の上の小屋の前まで登れる。' };
const rows = [];
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.drafts.json')).sort()) {
  const label = file.replace('.drafts.json', ''), [scene, mode] = label.split('-');
  let raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  if (raw.encoding === 'gzip-base64') raw = JSON.parse(gunzipSync(Buffer.from(raw.data, 'base64')).toString());
  const draft = raw.drafts[0], rationale = draft.project.metadata.design_rationale || {}, { objects } = validateProjectImport(draft.project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const expected = requests[scene], stale = expected && rationale.generation_request !== expected || (mode === 'before' && Array.isArray(rationale.generation_connections));
  const climbs = objects.filter(o => o.role === 'climb' && o.variant !== 2);
  const nav = inspectGeneratedNavigation(objects);
  rows.push({ label, scene, mode, stale: !!stale, savedAt: draft.savedAt, objects: objects.length,
    connections: (rationale.generation_connections || []).map(c => ({ status: c.status, requested: c.requested?.shape, built: c.summary?.shape, steps: c.summary?.steps, rise: c.summary?.rise, landing: !!c.summary?.landing, failed: (c.checks || []).filter(x => !x.passed && !x.advisory).map(x => x.id), note: (c.issues || [])[0] })),
    stairs: climbs.map(o => ({ id: o.id, rise: +o.size[1].toFixed(2), width: +o.size[0].toFixed(2), fromConnection: !!o.connection })),
    landings: objects.filter(o => o.connection?.part === 'landing').length, navigationIssues: nav.issues.length, unreachable: (nav.unreachable || []).length });
}
fs.writeFileSync(outFile, JSON.stringify(rows, null, 2));
for (const r of rows) console.log([r.label.padEnd(18), r.stale ? 'STALE' : 'ok   ', `objs=${r.objects}`, `conn=${r.connections.map(c => `${c.status}${c.built ? `/${c.built}${c.steps ? `x${c.steps}` : ''}` : ''}`).join(',') || '-'}`, `stairs=${r.stairs.map(s => s.rise + 'm' + (s.fromConnection ? '*' : '')).join(',') || '-'}`, `landing=${r.landings}`, `nav=${r.navigationIssues}`].join('  '));
