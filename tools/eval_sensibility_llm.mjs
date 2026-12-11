// Does asking the AI which feelings a request implies reach further than the word table alone? It knows words no table lists
// (喫茶店, 武家屋敷, 忍者屋敷). One small request per probe: the model names concept ids from the table's own list, and
// selectModelContext then takes them as `feelings`. Needs the key in .env (never printed). Run: node tools/eval_sensibility_llm.mjs [model] [set...]
import {loadEnv} from 'vite';
import {GoogleGenerativeAI, SchemaType} from '@google/generative-ai';
import {CONCEPTS} from '../src/core/sensibility.js';
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import {evaluate, UNSEEN, UNSEEN_2, EVERYDAY, HELD_OUT, PROBES} from './eval_sensibility.mjs';

const key = loadEnv('development', process.cwd(), 'VITE_').VITE_GEMINI_API_KEY;
if (!key) { console.log('no key configured'); process.exit(0); }
const [modelName = 'gemini-3.5-flash-lite', ...setNames] = process.argv.slice(2);
const SETS = {first: PROBES, held: HELD_OUT, everyday: EVERYDAY, unseen: UNSEEN, unseen2: UNSEEN_2};
const chosen = (setNames.length ? setNames : ['unseen', 'unseen2']).filter(name => SETS[name]);
const ids = CONCEPTS.map(c => c.id);
const model = new GoogleGenerativeAI(key).getGenerativeModel({model: modelName, generationConfig: {temperature: 0.1, maxOutputTokens: 300, responseMimeType: 'application/json',
  responseSchema: {type: SchemaType.OBJECT, properties: {concepts: {type: SchemaType.ARRAY, items: {type: SchemaType.STRING, enum: ids}, maxItems: 6}}, required: ['concepts']}}});
const list = CONCEPTS.filter(c => c.axis !== 'mood').map(c => `${c.id}=${c.label}`).join(' / ');
const scrub = text => String(text || '').split(key).join('[KEY]').slice(0, 200);
const ask = async request => {
  const prompt = `3Dの場面を作る依頼から、その依頼が感じさせる雰囲気・場所・様式・材質・用途に当てはまる概念を、次の一覧のidから最大6つ選ぶ。依頼に出てくる物の名前ではなく、感じ方や場所の性質で選ぶ。\n概念: ${list}\n依頼: ${request}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try { const result = await model.generateContent(prompt); return JSON.parse(result.response.text()).concepts.filter(id => ids.includes(id)); }
    catch (error) { if (attempt === 2) return {error: scrub(error.message)}; await new Promise(r => setTimeout(r, 3000)); }
  }
};
for (const name of chosen) {
  const probes = SETS[name], named = new Map();
  for (const probe of probes) named.set(probe.request, await ask(probe.request));
  const failed = [...named.values()].filter(v => !Array.isArray(v)).length;
  const run = options => evaluate({probes, select: (request, o) => selectModelContext(request, {...o, ...options(request)})});
  const off = run(() => ({feeling: false})), table = run(() => ({})), llm = run(request => ({feelings: Array.isArray(named.get(request)) ? named.get(request) : []}));
  const count = list => list.filter(r => r.passed).length;
  console.log(`== ${name}: word table off ${count(off)}/${probes.length}, table ${count(table)}/${probes.length}, table + AI feelings ${count(llm)}/${probes.length}${failed ? ` (${failed} AI answers failed)` : ''}`);
  for (const r of llm) if (!r.passed) console.log(`   MISS ${r.hits}/${r.min} ${r.request} -> ${JSON.stringify(named.get(r.request))}`);
}
