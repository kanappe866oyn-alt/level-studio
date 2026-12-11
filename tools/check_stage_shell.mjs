// Replays or sends one shell proposal for a saved stage. --live sends the request text and layout of the given file to Gemini (use only your own test stages).
//   node tools/check_stage_shell.mjs <drafts-or-project.json> [--live] [--out=dir]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { loadEnv } from 'vite';
import { STAGE_SHELL_SCHEMA, shapeStageSpace } from '../src/core/stageShell.js';
import { generationThinking } from '../src/core/generationThinking.js';
import { requestNatureJSON } from '../src/core/natureAIRequest.js';
import { DEFAULT_CLOUD_MODEL } from '../src/core/modelProfiles.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
const file = process.argv[2], live = process.argv.includes('--live');
const out = process.argv.find(a => a.startsWith('--out='))?.slice(6) || 'output/composition-space/shell';
await mkdir(out, { recursive: true });
const j = JSON.parse(await readFile(file, 'utf8')), project = j.drafts?.[0]?.project || j;
const rationale = project.metadata.design_rationale, objects = validateObjects(project.objects.filter(o => !o.id.startsWith('shell_')));
const key = loadEnv('development', process.cwd(), 'VITE_').VITE_GEMINI_API_KEY;
const model = new GoogleGenerativeAI(key).getGenerativeModel({ model: DEFAULT_CLOUD_MODEL, generationConfig: { ...generationThinking(DEFAULT_CLOUD_MODEL), maxOutputTokens: 4096, temperature: .3, responseMimeType: 'application/json', responseSchema: STAGE_SHELL_SCHEMA } });
const name = file.split(/[\/]/).pop().replace(/\..*/, '');
const result = await shapeStageSpace({ objects, request: rationale.generation_request, theme: project.metadata.theme || '', mode: 'free', hasImage: false, brief: rationale.generation_contract,
  signal: AbortSignal.timeout(60000), normalize: validateObjects, onStatus: () => {}, validate: c => !inspectGeneratedNavigation(c).issues.length,
  requestShell: async prompt => { await writeFile(`${out}/${name}.prompt.txt`, prompt); const a = live ? await requestNatureJSON({ model, parts: [prompt], signal: AbortSignal.timeout(60000), step: 'drafting', timeoutMs: 45000, retryDelaysMs: [] }) : JSON.parse(await readFile(`${out}/${name}.proposal.json`, 'utf8')); await writeFile(`${out}/${name}.proposal.json`, JSON.stringify(a, null, 2)); return a; } });
console.log(JSON.stringify({ name, status: result.status, error: result.error, added: result.additions.length, dropped: result.dropped, setting: result.setting }, null, 1));
