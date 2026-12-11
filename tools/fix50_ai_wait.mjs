// (2026-11-26, docs chapter 50) do the shorter AI waits (first model 4 s, whole 8 s; before 6 s and 10 s) turn any
// answer into a failure? Nothing is sent: each recorded call is replayed by a stand-in that answers after the recorded
// time (ok / 503), or never (no answer), through the real requestBlueprint.
//   node tools/fix50_ai_wait.mjs > output/fix-2026-11-26/ai-wait-replay.txt
import fs from 'node:fs';
import { requestBlueprint, blueprintFailure } from '../src/diorama/ai.js';

// a sentence's calls in order: [result, seconds] ('ok' | '503' | 'hang' = no answer before the stand-in is cut off)
// 11-25 (最終チェック, 再チェック3回目, the reviewer's 10 calls; a5 was not timed and is left out)
const REVIEW = [
  ['a1', [['503', 2.3], ['ok', 2.8]]],
  ['a2', [['hang', 6.0], ['ok', 2.7]]],
  ['a3', [['ok', 2.7]]],
  ['a4', [['503', 1.5], ['hang', 8.5]]],
  ['a6', [['503', 1.7], ['ok', 2.2]]],
];
// 11-23/24 (output/recheck-2026-11-24/ai-wait/calls.jsonl): each call alone as a first try (the old second model there
// answered 404 and is no longer used)
const CALLS = fs.readFileSync('output/recheck-2026-11-24/ai-wait/calls.jsonl', 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(c => !/404/.test(c.result));
const SAVED = [...CALLS.map(c => [`${c.id}@${c.model.replace('gemini-', '')}`, [[c.result === 'ok' ? 'ok' : '503', c.ms / 1000]]])];

const ANSWER = { mode: 'free', theme: 'canal_city', mood: 'day', water: true, layout: null, modules: [], escape: false, onTopic: true, title: 't', concept: 'c', requirements: [], tuning: {}, contents: {}, skeleton: { shape: 'auto', areas: [] } };
function replayAI(steps) {
  let i = 0;
  return class {
    getGenerativeModel() {
      return { generateContent: (_, { signal } = {}) => new Promise((resolve, reject) => {
        const [kind, s] = steps[Math.min(i++, steps.length - 1)];
        signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
        if (kind === 'hang') return;
        setTimeout(() => (kind === 'ok' ? resolve({ response: { text: () => JSON.stringify(ANSWER) } }) : reject(Object.assign(new Error('[503 Service Unavailable] (replay)'), { status: 503 }))), s * 1000);
      }) };
    }
  };
}
async function run(steps, timeoutMs, firstTryMs) {
  const t = Date.now();
  let calls = 0;
  try {
    await requestBlueprint({ GoogleGenerativeAI: replayAI(steps), apiKey: 'replay', model: 'm1', text: 'x', mode: 'auto', timeoutMs, firstTryMs, onCall: () => calls++ });
    return { result: 'ok', s: +((Date.now() - t) / 1000).toFixed(1), calls };
  } catch (e) { return { result: blueprintFailure(e), s: +((Date.now() - t) / 1000).toFixed(1), calls }; }
}
const POLICIES = { before: [10000, 6000], after: [8000, 4000] };
const rows = [];
for (const [id, steps] of [...REVIEW, ...SAVED]) {
  const row = { id, steps: steps.map(([k, s]) => `${k} ${s}s`).join(' → ') };
  for (const [name, [total, first]] of Object.entries(POLICIES)) row[name] = await run(steps, total, first);
  rows.push(row); console.log(JSON.stringify(row));
}
// the stand-ins of the editor (levelStudioDev.aiFail): busy answers 503 at once, hang never answers
for (const [id, steps] of [['stand-in busy', [['503', 0.3], ['503', 0.3]]], ['stand-in hang', [['hang', 0], ['hang', 0]]]]) {
  const row = { id, steps: steps.map(([k, s]) => `${k} ${s}s`).join(' → ') };
  for (const [name, [total, first]] of Object.entries(POLICIES)) row[name] = await run(steps, total, first);
  rows.push(row); console.log(JSON.stringify(row));
}
const okB = rows.filter(r => r.before.result === 'ok').length, okA = rows.filter(r => r.after.result === 'ok').length;
const lost = rows.filter(r => r.before.result === 'ok' && r.after.result !== 'ok').map(r => r.id);
const sum = k => +rows.reduce((a, r) => a + r[k].s, 0).toFixed(1);
console.log(JSON.stringify({ sentences: rows.length, okBefore: okB, okAfter: okA, lost, waitBefore: sum('before'), waitAfter: sum('after') }));
