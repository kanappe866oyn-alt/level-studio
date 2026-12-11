// The AI wait table (2026-11-24, docs chapter 48): one request per line, one try each (no retry, no fallback), with the
// time it was sent, the model, the result (ok or the error status) and how long it took. The readings that came back
// are saved (blueprints.json) so the tests and tools can build them again with 0 calls.
//   node tools/diorama_ai_wait.mjs OUT=<dir>      env: MODELS=gemini-3.5-flash-lite,gemini-2.5-flash-lite  IDS=a4,a3  TIMEOUT=40000
// The key comes from .env (VITE_GEMINI_API_KEY) or GEMINI_API_KEY and is never printed or written.
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { blueprintPrompt, readBlueprint, BLUEPRINT_SCHEMA } from '../src/diorama/ai.js';

const REQUESTS = {
  a3: { mode: 'athletic', text: '溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック' },
  a4: { mode: 'fps', text: '学校の校舎と校庭で、2チームが旗を取り合う対戦' },
  a6: { mode: 'athletic', text: 'お菓子の国のアスレチック' },
  a7: { mode: 'fps', text: '港の倉庫街で銃撃戦' },
  a8: { mode: 'free', text: '古いお屋敷の中を、部屋をめぐって探索する' },
};
const out = path.resolve(process.env.OUT || 'output/recheck-2026-11-24/ai-wait');
fs.mkdirSync(out, { recursive: true });
const apiKey = process.env.GEMINI_API_KEY || (() => { try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; } })();
const hide = s => (apiKey ? String(s).split(apiKey).join('***') : String(s));
const models = (process.env.MODELS || 'gemini-3.5-flash-lite').split(',');
const ids = (process.env.IDS || Object.keys(REQUESTS).join(',')).split(',');
const timeoutMs = Number(process.env.TIMEOUT || 40000);
const logFile = path.join(out, 'calls.jsonl');
const bpFile = path.join(out, 'blueprints.json');
const saved = fs.existsSync(bpFile) ? JSON.parse(fs.readFileSync(bpFile, 'utf8')) : {};
const genAI = new GoogleGenerativeAI(apiKey);
for (const model of models) for (const id of ids) {
  const q = REQUESTS[id];
  const m = genAI.getGenerativeModel({ model, generationConfig: { temperature: 0.3, maxOutputTokens: 2048, responseMimeType: 'application/json', responseSchema: BLUEPRINT_SCHEMA } });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const at = new Date().toISOString();
  const t = Date.now();
  let row;
  try {
    const r = await m.generateContent([blueprintPrompt(q.text, { mode: q.mode })], { signal: controller.signal });
    const bp = readBlueprint(JSON.parse(r.response.text()));
    saved[`${id}@${model}`] = bp;
    row = { at, model, id, result: 'ok', ms: Date.now() - t };
  } catch (e) {
    row = { at, model, id, result: controller.signal.aborted ? 'timeout' : `error ${e?.status || ''}`.trim(), ms: Date.now() - t, message: hide(e?.message || e).slice(0, 140) };
  } finally { clearTimeout(timer); }
  fs.appendFileSync(logFile, JSON.stringify(row) + '\n');
  console.log(JSON.stringify(row));
  await new Promise(r => setTimeout(r, 1500));
}
fs.writeFileSync(bpFile, JSON.stringify(saved, null, 1));
