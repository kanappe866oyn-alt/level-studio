// (2026-11-26, docs chapter 51) every timed AI call (11-24 to 11-26) in one table, and each sentence's calls replayed
// through the wait rules: ch.50 (first model cut off at 4 s, 8 s in all) and ch.51 (at 4 s the other model is asked
// too, the first keeps going; 8 s in all). Nothing is sent: a stand-in answers after the recorded time (ok / 503), or
// never ('hang').
//   git show 5de4fe0:src/diorama/ai.js > src/diorama/ai_ch50_for_replay.tmp.js   (the ch.50 rule, removed afterwards)
//   node tools/fix51_ai_wait.mjs > output/fix-2026-11-27/ai-wait-replay.txt
import fs from 'node:fs';
import { requestBlueprint, blueprintFailure } from '../src/diorama/ai.js';

// --- 1. the calls: [day, sentence, model, result, seconds, order (1 = the first model, 2 = the other)]
const CALLS = [];
// 11-24 morning (JST 07:54-07:55, output/recheck-2026-11-24/ai-wait/calls.jsonl, one call each; the 404s of the old
// second model left out)
for (const c of fs.readFileSync('output/recheck-2026-11-24/ai-wait/calls.jsonl', 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(c => !/404/.test(c.result)))
  CALLS.push(['11-24朝', c.id, c.model.replace('gemini-', ''), c.result === 'ok' ? 'ok' : '503', c.ms / 1000, 1]);
// 11-24 evening (再チェック2回目), 11-25 (3回目), 11-26 (4回目): the reviewer's tables in 最終チェック_2026-11-23.md
const T = (day, rows) => rows.forEach(r => CALLS.push([day, ...r]));
T('11-24夜', [['a1', '3.5-flash-lite', 'ok', 2.7, 1], ['a2', '3.5-flash-lite', 'ok', 2.3, 1], ['a3', '3.5-flash-lite', 'ok', 2.6, 1], ['a4', '3.5-flash-lite', 'ok', 2.7, 1], ['a5', '3.5-flash-lite', '503', 1.6, 1], ['a5', '3.1-flash-lite', 'ok', 5.4, 2], ['a6', '3.5-flash-lite', 'ok', 2.3, 1], ['a7', '3.5-flash-lite', 'ok', 2.3, 1]]);
T('11-25', [['a1', '3.5-flash-lite', '503', 2.3, 1], ['a1', '3.1-flash-lite', 'ok', 2.8, 2], ['a2', '3.5-flash-lite', 'hang', 6.0, 1], ['a2', '3.1-flash-lite', 'ok', 2.7, 2], ['a3', '3.5-flash-lite', 'ok', 2.7, 1], ['a4', '3.5-flash-lite', '503', 1.5, 1], ['a4', '3.1-flash-lite', 'hang', 8.5, 2], ['a6', '3.5-flash-lite', '503', 1.7, 1], ['a6', '3.1-flash-lite', 'ok', 2.2, 2]]);
T('11-26', [['a1', '3.5-flash-lite', '503', 2.6, 1], ['a1', '3.1-flash-lite', '503', 4.1, 2], ['a2', '3.5-flash-lite', '503', 3.8, 1], ['a2', '3.1-flash-lite', '503', 4.2, 2], ['a3', '3.5-flash-lite', 'ok', 2.7, 1], ['a4', '3.5-flash-lite', 'ok', 3.3, 1], ['a5', '3.5-flash-lite', 'ok', 2.9, 1], ['a6', '3.5-flash-lite', '503', 2.2, 1], ['a6', '3.1-flash-lite', 'hang', 5.8, 2]]);

const range = xs => (xs.length ? `${Math.min(...xs).toFixed(1)}-${Math.max(...xs).toFixed(1)} s (${xs.length})` : '-');
console.log('## calls: how long a success, a 503 and no answer took, by model and order');
for (const model of ['3.5-flash-lite', '3.1-flash-lite']) for (const order of [1, 2]) for (const kind of ['ok', '503', 'hang']) {
  const xs = CALLS.filter(c => c[2] === model && c[5] === order && c[3] === kind).map(c => c[4]);
  if (xs.length) console.log(JSON.stringify({ model, order, kind, range: range(xs), values: xs }));
}
const firstOk = CALLS.filter(c => c[5] === 1 && c[3] === 'ok').map(c => c[4]);
console.log(JSON.stringify({ calls: CALLS.length, firstModelOkMax: Math.max(...firstOk), firstModelOkOver4s: firstOk.filter(x => x > 4).length }));

// --- 2. replay: each sentence as it was asked (its calls in order), and a few cases not seen yet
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
const old = await import(new URL('../src/diorama/ai_ch50_for_replay.tmp.js', import.meta.url));
async function run(fn, steps) {
  const t = Date.now(); let calls = 0;
  try { await fn({ GoogleGenerativeAI: replayAI(steps), apiKey: 'replay', model: 'm1', text: 'x', mode: 'auto', onCall: () => calls++ }); return { result: 'ok', s: +((Date.now() - t) / 1000).toFixed(1), calls }; }
  catch (e) { return { result: blueprintFailure(e), s: +((Date.now() - t) / 1000).toFixed(1), calls }; }
}
// a sentence's calls: a first-model call starts a new sentence
const sentences = [];
for (const c of CALLS) {
  if (c[5] === 1) sentences.push({ id: `${c[0]} ${c[1]}`, steps: [] });
  sentences.at(-1).steps.push([c[3], c[4]]);
}
const extra = [
  ['もし: 1つ目が答えず、2つ目が5.4秒で成功', [['hang', 0], ['ok', 5.4]]],
  ['もし: 1つ目が4.5秒で成功', [['ok', 4.5], ['ok', 2.7]]],
  ['もし: 1つ目が6.5秒で成功、2つ目は混雑', [['ok', 6.5], ['503', 2.0]]],
  ['身代わり（混み合い）', [['503', 0.3], ['503', 0.3]]],
  ['身代わり（答えない）', [['hang', 0], ['hang', 0]]],
];
const rows = [];
console.log('## replay (ch.50: the first model cut off at 4 s / ch.51: at 4 s the other model is asked too; 8 s in all)');
for (const [id, steps] of [...sentences.map(s => [s.id, s.steps]), ...extra]) {
  const row = { id, steps: steps.map(([k, x]) => `${k} ${x}s`).join(' -> '), ch50: await run(old.requestBlueprint, steps), ch51: await run(requestBlueprint, steps) };
  rows.push(row); console.log(JSON.stringify(row));
}
const recorded = rows.filter(r => !/^もし|身代わり/.test(r.id));
const sum = (list, k) => +list.reduce((a, r) => a + r[k].s, 0).toFixed(1);
const okOf = (list, k) => list.filter(r => r[k].result === 'ok').length;
const failWait = (list, k) => list.filter(r => r[k].result !== 'ok').map(r => r[k].s);
console.log(JSON.stringify({ sentences: recorded.length, okCh50: okOf(recorded, 'ch50'), okCh51: okOf(recorded, 'ch51'), lostByCh50: rows.filter(r => r.ch51.result === 'ok' && r.ch50.result !== 'ok').map(r => r.id), lostByCh51: rows.filter(r => r.ch50.result === 'ok' && r.ch51.result !== 'ok').map(r => r.id), waitCh50: sum(recorded, 'ch50'), waitCh51: sum(recorded, 'ch51'), failWaitMaxCh50: Math.max(...failWait(rows, 'ch50')), failWaitMaxCh51: Math.max(...failWait(rows, 'ch51')), callsCh50: rows.reduce((a, r) => a + r.ch50.calls, 0), callsCh51: rows.reduce((a, r) => a + r.ch51.calls, 0) }));
