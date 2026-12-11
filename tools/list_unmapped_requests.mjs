// How a feeling dictionary grows from real wording: lists the requests found in recorded runs (output/requested-town/*/request.json) and in
// saved drafts, projects or research-log exports (the app's own 研究ログ: logs.promptHistory) given as arguments, that the word table (src/core/sensibility.js) reads as fewer than two feelings, with the
// descriptive words it did not recognise. Those words are the candidates to add (with the model words that show the same feeling).
// Run: node tools/list_unmapped_requests.mjs [more.json ...]   (--json prints the unread requests as JSON)
import fs from 'node:fs';
import path from 'node:path';
import {conceptsInText, CONCEPTS} from '../src/core/sensibility.js';

const requests = new Map();
const add = (text, source) => { if (typeof text === 'string' && text.trim().length >= 4 && !requests.has(text.trim())) requests.set(text.trim(), source); };
const dir = 'output/requested-town';
if (fs.existsSync(dir)) for (const name of fs.readdirSync(dir)) {
  const file = path.join(dir, name, 'request.json');
  if (fs.existsSync(file)) try { add(JSON.parse(fs.readFileSync(file, 'utf8')).request, name); } catch { /* unreadable record */ }
}
// Every text a file holds that is a request: a recorded run, a project's metadata, a research log's prompt history, a list of drafts.
const collect = (value, source, depth = 0) => {
  if (!value || typeof value !== 'object' || depth > 4) return;
  if (Array.isArray(value)) { for (const item of value) typeof item === 'string' ? add(item, source) : collect(item, source, depth + 1); return; }
  for (const key of ['request', 'inputText', 'prompt', 'theme']) if (typeof value[key] === 'string' && key !== 'theme') add(value[key], source);
  for (const key of ['promptHistory', 'logs', 'metadata', 'project', 'drafts']) collect(value[key], source, depth + 1);
  if (Array.isArray(value.promptHistory)) for (const text of value.promptHistory) add(text, source);
};
for (const file of process.argv.slice(2).filter(arg => !arg.startsWith('--'))) try {
  collect(JSON.parse(fs.readFileSync(file, 'utf8')), file);
} catch { /* not a request file */ }

const known = new Set(CONCEPTS.flatMap(concept => concept.request.map(word => word.toLowerCase())));
const feelingWords = /[一-龠ぁ-んァ-ヶー]{1,8}(?:風|っぽい|らしい|のような|みたい|感|雰囲気|的な|めいた|な感じ)/g;
let unread = 0;
const unreadList = [];
for (const [text, source] of requests) {
  const {invoked} = conceptsInText(text);
  if (invoked.size >= 2) continue;
  unread++;
  unreadList.push({request: text, source, feelings: invoked.size});
  const words = [...new Set((text.match(feelingWords) || []).filter(word => ![...known].some(k => word.includes(k))))];
  console.log(`${invoked.size} feeling(s)  ${text.slice(0, 70)}${text.length > 70 ? '…' : ''}  [${source}]${words.length ? `\n    words not in the table: ${words.join(' / ')}` : ''}`);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(unreadList, null, 1));
console.log(`\n${requests.size} requests, ${unread} read as fewer than two feelings by the word table`);
