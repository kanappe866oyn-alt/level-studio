// Compares two replay summaries (tools/replay_recorded_runs.mjs) run by run.
//   node tools/compare_replays.mjs off1 after1
import { readFile } from 'node:fs/promises';
const [a, b] = process.argv.slice(2);
const read = async name => JSON.parse(await readFile(`output/finish-2026-11-07/replay-${name}.json`, 'utf8'));
const [A, B] = [await read(a), await read(b)];
const by = new Map(B.results.map(r => [r.run, r]));
const good = o => o === 'passed' || o === 'reached-review';
const tally = rs => rs.reduce((t, r) => (t[r.outcome] = (t[r.outcome] || 0) + 1, t), {});
const both = A.results.filter(r => by.has(r.run));
const rec = both.filter(r => !r.recorded.passed);
const improved = both.filter(r => !good(r.outcome) && good(by.get(r.run).outcome));
const worse = both.filter(r => good(r.outcome) && !good(by.get(r.run).outcome));
const lines = [];
lines.push(`runs ${both.length}; recorded failures ${rec.length}`);
lines.push(`${a}: ${JSON.stringify(tally(both))}`);
lines.push(`${b}: ${JSON.stringify(tally(both.map(r => by.get(r.run))))}`);
lines.push(`recorded failures that now get through to the review / pass without another model call: ${a} ${rec.filter(r => good(r.outcome)).length} -> ${b} ${rec.filter(r => good(by.get(r.run).outcome)).length} (of ${rec.length})`);
lines.push(`recorded passes that still reach review or pass: ${a} ${both.filter(r => r.recorded.passed && good(r.outcome)).length} -> ${b} ${both.filter(r => r.recorded.passed && good(by.get(r.run).outcome)).length} (of ${both.filter(r => r.recorded.passed).length})`);
lines.push(`improved (${improved.length}): ${improved.map(r => r.run).join(', ')}`);
lines.push(`worse (${worse.length}): ${worse.map(r => `${r.run}[${by.get(r.run).outcome}]`).join(', ')}`);
const kinds = {};
for (const r of both) for (const k of by.get(r.run).changes) kinds[k] = (kinds[k] || 0) + 1;
lines.push(`repairs recorded in finished stages: ${JSON.stringify(kinds)}`);
console.log(lines.join('\n'));
