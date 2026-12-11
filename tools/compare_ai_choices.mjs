// Compare which mode / map type / world / time of day two runs picked for the same requests, e.g. before and after
// a change to the AI prompt. Reads either report:
//   tools/diorama_prompt_eval.mjs     { rows: [{ i, text, local, ai }] }
//   tools/diorama_fidelity_eval.mjs   { results: [{ id, text, local, ai }] }
//   tools/diorama_breadth_capture.mjs { rows: [{ id, built: { mode, theme, request } }] }   (what the editor built)
//   a plain list                      [{ id, mode, layout, theme, mood }]
//   node tools/compare_ai_choices.mjs before.json after.json [ai|local]
import fs from 'node:fs';

const [a, b, side = 'ai'] = process.argv.slice(2);
const load = file => {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rows = Array.isArray(d) ? d : d.rows || d.results;
  return new Map(rows.map(r => {
    const key = r.id ?? r.i;
    const c = r.built ? { mode: r.built.mode, layout: r.built.request?.layout, theme: r.built.theme, mood: r.built.request?.blueprint?.mood || r.built.request?.mood }
      : r[side] && typeof r[side] === 'object' ? r[side] : r;
    return [String(key), c && c.mode ? { mode: c.mode, layout: c.layout, theme: c.theme, mood: c.mood || 'day', text: r.text } : null];
  }));
};
const A = load(a), B = load(b);
const fields = ['mode', 'layout', 'theme', 'mood'];
const diff = Object.fromEntries(fields.map(f => [f, []]));
let both = 0, same = 0;
for (const [key, x] of A) {
  const y = B.get(key);
  if (!x || !y) continue;
  both++;
  const changed = fields.filter(f => x[f] !== y[f]);
  if (!changed.length) same++;
  for (const f of changed) diff[f].push(`${key}: ${x[f]} -> ${y[f]}`);
}
console.log(`${side}: ${both} requests in both, ${same} with the same mode, type, world and time of day`);
for (const f of fields) console.log(`${f} changed ${diff[f].length}${diff[f].length ? ': ' + diff[f].join(' / ') : ''}`);
