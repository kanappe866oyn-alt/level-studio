// Replays recorded AI answers (output/requested-town/<run>) through the current code, with no request sent.
// Each run is copied to a scratch folder, so the record is never touched. Same recorded answers, so a difference between
// two replays is the code's. `--off` switches the local repairs off (the "before"). Results: one JSON line per run.
//   node tools/replay_recorded_runs.mjs --label=after [--off] [--only=regex] [--failed-only] [--jobs=4]
import { readdir, readFile, writeFile, mkdir, cp, rm, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const arg = (name, fallback) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const label = arg('label', 'after'), only = arg('only') ? new RegExp(arg('only')) : null, jobs = Number(arg('jobs', 4));
const off = process.argv.includes('--off'), failedOnly = process.argv.includes('--failed-only');
const base = 'output/requested-town', outDir = 'output/finish-2026-11-07';
await mkdir(outDir, { recursive: true });
const scratch = `${base}/replay-scratch-${process.pid}`;
await mkdir(scratch, { recursive: true });

const runs = [];
for (const name of await readdir(base)) {
  if (name.startsWith('rep-') || name.startsWith('replay-')) continue;
  if (only && !only.test(name)) continue;
  let request, report;
  try { request = JSON.parse(await readFile(`${base}/${name}/request.json`, 'utf8')); report = JSON.parse(await readFile(`${base}/${name}/report.json`, 'utf8')); } catch { continue; }
  if (!request.request || request.source !== 'live' && !request.basePrompt) continue;
  if (!(await stat(`${base}/${name}/1-design.json`).catch(() => null))) continue;
  if (failedOnly && report.passed === true) continue;
  runs.push({ name, request, recorded: { passed: report.passed === true, code: report.code, error: String(report.error || '').slice(0, 400) } });
}

const results = [];
async function replay({ name, request, recorded }) {
  const copy = `rep-${label}-${name}`.slice(0, 60).replace(/[^a-z0-9_-]/gi, '-').toLowerCase(), dir = `${base}/${copy}`;
  await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  await cp(`${base}/${name}`, dir, { recursive: true, filter: src => !/\.(png|jpg|jpeg|glb)$/i.test(src) });
  await rm(`${dir}/report.json`, { force: true });
  const casePath = `${scratch}/${copy}.json`;
  await writeFile(casePath, JSON.stringify({ request: request.request, theme: request.theme || '指定なし' }));
  const started = Date.now();
  const out = await new Promise(resolve => {
    const child = spawn(process.execPath, ['tools/check_requested_town.mjs', `--run=${copy}`, `--case=${casePath}`, ...(request.model ? [`--model=${request.model}`] : [])], { env: { ...process.env, ...(off ? { LEVEL_STUDIO_NO_LOCAL_REPAIR: '1' } : {}) } });
    let text = '';
    child.stdout.on('data', d => { text += d; }); child.stderr.on('data', d => { text += d; });
    const timer = setTimeout(() => { child.kill(); resolve(text + '\n{"timeout":true}'); }, 240000);
    child.on('close', () => { clearTimeout(timer); resolve(text); });
  });
  const last = out.trim().split('\n').reverse().find(l => l.startsWith('{')) || '{}';
  let summary = {};
  try { summary = JSON.parse(last); } catch { /* keep empty */ }
  let changes = [];
  try { changes = JSON.parse(await readFile(`${dir}/project.json`, 'utf8')).metadata.design_rationale.generation_assembly.changes.map(c => c.kind || c.id).filter(Boolean); } catch { /* not finished */ }
  const outcome = summary.passed ? 'passed' : summary.code === 'REPLAY_REVIEW' ? 'reached-review' : summary.code === 'GENERATION_VALIDATION' ? 'validation' : summary.timeout ? 'timeout' : summary.code === 'ENOENT' ? 'needs-new-ai-call' : `other:${summary.code}`;
  const row = { run: name, recorded, outcome, error: summary.error ? String(summary.error).slice(0, 400) : undefined, seconds: Math.round((Date.now() - started) / 100) / 10, changes };
  await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); await rm(casePath, { force: true }).catch(() => {});
  return row;
}
let next = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (next < runs.length) {
    const run = runs[next++];
    try { results.push(await replay(run)); }
    catch (error) { results.push({ run: run.name, recorded: run.recorded, outcome: 'tool-error', error: String(error.message).slice(0, 200), changes: [] }); }
    if (results.length % 20 === 0) console.log(`${results.length}/${runs.length}`);
  }
}));
results.sort((a, b) => a.run.localeCompare(b.run));
await writeFile(`${outDir}/replay-${label}.json`, JSON.stringify({ label, off, runs: results.length, results }, null, 2));
const tally = {};
for (const r of results) tally[r.outcome] = (tally[r.outcome] || 0) + 1;
console.log(JSON.stringify({ label, off, runs: results.length, tally }));
await rm(scratch, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
