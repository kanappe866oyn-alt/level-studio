// (2026-12-07, docs chapter 63 after the merge) Can the real AI read "1文で作り直す" requests (requestEditReading: words
// only, no positions)? A few representative sentences, the ones the local reading knows and everyday wordings it may
// not. One call per sentence (the other model only when the first is busy, so at most two), the editor's own time limit.
// The key is read from .env and never printed.
//   DRY=1 node tools/edit_ai_check.mjs   the local reading only, nothing is sent
//   node tools/edit_ai_check.mjs         the real AI (OUT=output/edit-2026-12-07/ai-edit.json)
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { requestEditReading } from '../src/diorama/ai.js';
import { readEditLocal, unitWords } from '../src/diorama/editWords.js';
import { DEFAULT_CLOUD_MODEL } from '../src/core/modelProfiles.js';

// [sentence, the chosen thing's name, what the reading should say]
export const EDIT_AI_CASES = [
  ['この建物を学校に', '街の家1', { action: 'kind', value: 'school' }],
  ['ここを図書館みたいな部屋にして', '保健室', { action: 'kind', value: 'library' }],
  ['このあたりに木をたくさん植えて', '中央広場', { action: 'add', value: ['forest', 'tree'] }],
  ['噴水を置いて', '中央広場', { action: 'add', value: 'fountain3' }],
  ['この家を取り壊して', '街の家2', { action: 'remove' }],
  ['木をちょっと間引いて', '公園の木', { action: 'thin' }],
  ['この部屋をもう少し広くして', '職員室', { action: 'resize', amount: 'more' }],
  ['もう一階高くして', '街の家1', { action: 'floors' }],
  ['この建物を奥にずらして', '街の家3', { action: 'move', dir: 'back' }],
  ['玄関を道に向けて', '街の家3', { action: 'turn', dir: 'path' }],
  ['夕暮れの雰囲気にして', '町の地面', { action: 'look', look: 'sunset' }],
  ['今日の天気は？', '街の家1', { action: 'unknown' }],
];

const dry = !!process.env.DRY;
const out = path.resolve(process.env.OUT || 'output/edit-2026-12-07/ai-edit.json');
const env = Object.fromEntries((fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '').split(/\r?\n/).map(l => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map(m => [m[1], m[2].replace(/^["']|["']$/g, '')]));
const apiKey = env.VITE_GEMINI_API_KEY || env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';
if (!dry && !apiKey) { console.error('no key in .env'); process.exit(1); }
const fits = (r, want) => Object.entries(want).every(([k, v]) => (Array.isArray(v) ? v.includes(r?.[k]) : r?.[k] === v));
let calls = 0;
const rows = [];
for (const [text, selected, want] of EDIT_AI_CASES) {
  const local = readEditLocal(text);
  const row = { text, selected, want, local: { action: local.action, unit: local.unit, value: local.value, amount: local.amount, dir: local.dir, look: local.look }, localFits: fits(local, want) };
  if (!dry) {
    const t = Date.now();
    try {
      const ai = await requestEditReading({ GoogleGenerativeAI, apiKey, model: DEFAULT_CLOUD_MODEL, text, selected, unitHint: unitWords(text) || '', temperature: 0, onCall: () => calls++ });
      row.ai = { action: ai.action, unit: ai.unit, value: ai.value, amount: ai.amount, dir: ai.dir, look: ai.look, readBy: ai.readBy };
      row.aiFits = fits(ai, want);
    } catch (error) { row.aiError = String(error?.message || error).slice(0, 160); }
    row.ms = Date.now() - t;
  }
  rows.push(row);
}
const summary = { sentences: rows.length, calls, localFits: rows.filter(r => r.localFits).length, aiFits: dry ? null : rows.filter(r => r.aiFits).length, aiErrors: rows.filter(r => r.aiError).length };
fs.mkdirSync(path.dirname(out), { recursive: true });
if (!dry) fs.writeFileSync(out, JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary));
for (const r of rows) console.log(`${r.localFits ? 'o' : 'x'}${dry ? '' : r.aiFits ? 'o' : 'x'} ${r.text} → 手元 ${r.local.action}/${r.local.value ?? r.local.dir ?? r.local.look ?? ''}${r.ai ? ` AI ${r.ai.action}/${r.ai.value ?? r.ai.dir ?? r.ai.look ?? ''} ${r.ms}ms` : ''}${r.aiError ? ` AIエラー ${r.aiError}` : ''}`);
