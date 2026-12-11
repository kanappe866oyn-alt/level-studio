// Which finished stages came out thin, and what the request asked for that they do not show.
// Reads recorded runs only (output/requested-town/<run>/project.json + request.json). No request is sent.
//   node tools/analyze_sparse_results.mjs [--max-content=8] [--json]
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { initialStageDensity } from '../src/core/compositionDevelopment.js';
import { stageUseCoverage } from '../src/core/useCoverage.js';

const base = 'output/requested-town';
const maxContent = Number(process.argv.find(a => a.startsWith('--max-content='))?.slice(14) || 8);
const rows = [];
for (const run of await readdir(base)) {
  let project, request;
  try { project = JSON.parse(await readFile(`${base}/${run}/project.json`, 'utf8')); request = JSON.parse(await readFile(`${base}/${run}/request.json`, 'utf8')); } catch { continue; }
  if (!request.request || !Array.isArray(project.objects)) continue;
  const density = initialStageDensity(project);
  const brief = project.metadata?.design_rationale?.generation_contract;
  const coverage = stageUseCoverage({ stage: project, request: request.request, brief });
  rows.push({ run, request: request.request, objects: project.objects.length, ...density, goals: brief?.designGoals?.length ?? null, uses: coverage.uses.length, unmet: coverage.unmet.map(u => u.label), thin: coverage.thin });
}
const thin = rows.filter(r => r.content != null && r.content <= maxContent);
const summary = { runs: rows.length, thinRuns: thin.length, thinWithUnmetUse: thin.filter(r => r.unmet.length).length, thinFlagged: rows.filter(r => r.thin).length };
if (process.argv.includes('--json')) { await mkdir('output/finish-2026-11-07', { recursive: true }); await writeFile('output/finish-2026-11-07/sparse-analysis.json', JSON.stringify({ summary, thin }, null, 2)); }
console.log(JSON.stringify(summary));
for (const r of thin.slice(-40)) console.log(`${r.run.padEnd(34)} 物体${String(r.content).padStart(3)} / ${Math.round(r.area)}m² (${r.per100.toFixed(1)}/100m²) 用途${r.uses} 未達:${r.unmet.join('、') || '-'} ${r.thin ? '【薄い】' : ''} | ${r.request.slice(0, 50)}`);
