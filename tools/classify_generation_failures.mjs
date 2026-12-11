// Sorts every recorded failed generation (output/requested-town/*/report.json) by where it stopped:
// reading the request, choosing models, placing, the walking check, or the provider.
// Reads files only. No request is sent and no stored stage is changed.
//   node tools/classify_generation_failures.mjs [--json] [--since=YYYY-MM-DD] [--examples=3]
import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import { classifyFailure, FAILURE_CLASSES } from '../src/core/failureClasses.js';

const base = 'output/requested-town';
const since = process.argv.find(a => a.startsWith('--since='))?.slice(8);
const examples = Number(process.argv.find(a => a.startsWith('--examples='))?.slice(11) || 2);
const sinceMs = since ? Date.parse(since) : 0;
const rows = [];
for (const name of await readdir(base)) {
  let report;
  try { report = JSON.parse(await readFile(`${base}/${name}/report.json`, 'utf8')); } catch { continue; }
  const when = (await stat(`${base}/${name}/report.json`)).mtimeMs;
  if (when < sinceMs) continue;
  rows.push({ run: name, passed: report.passed === true, when, calls: (report.calls || []).length, code: report.code, error: report.error || '' });
}
const failed = rows.filter(r => !r.passed);
const byClass = {};
for (const key of Object.keys(FAILURE_CLASSES)) byClass[key] = { label: FAILURE_CLASSES[key], count: 0, kinds: {}, runs: [] };
for (const row of failed) {
  const found = classifyFailure({ code: row.code, error: row.error });
  const entry = byClass[found.primary];
  entry.count++;
  entry.kinds[found.kind] = (entry.kinds[found.kind] || 0) + 1;
  entry.runs.push({ run: row.run, kind: found.kind, also: found.also, sample: found.sample });
}
const summary = {
  runs: rows.length, passed: rows.length - failed.length, failed: failed.length,
  classes: Object.fromEntries(Object.entries(byClass).map(([k, v]) => [k, { label: v.label, count: v.count, share: failed.length ? Math.round(v.count / failed.length * 1000) / 10 : 0, kinds: v.kinds }])),
};
if (process.argv.includes('--json')) {
  await mkdir('output/finish-2026-11-07', { recursive: true });
  await writeFile('output/finish-2026-11-07/failure-classes.json', JSON.stringify({ summary, byClass }, null, 2));
}
console.log(`記録済みの生成 ${summary.runs} 件 / 通過 ${summary.passed} / 失敗 ${summary.failed}`);
for (const [key, value] of Object.entries(summary.classes)) {
  console.log(`\n■ ${value.label} (${key}): ${value.count} 件 (${value.share}%)`);
  for (const [kind, count] of Object.entries(value.kinds).sort((a, b) => b[1] - a[1])) console.log(`   ${String(count).padStart(3)}  ${kind}`);
  for (const run of byClass[key].runs.slice(-examples)) console.log(`   例 ${run.run}: ${run.sample}`);
}
