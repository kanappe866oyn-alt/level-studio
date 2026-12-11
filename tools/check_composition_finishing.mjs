// Compare the same saved layout before and after a single finishing request.
// Default mode checks local fixtures against saved layouts. --live-synthetic
// sends only the artificial workshop below, with no saved project input.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { loadEnv } from 'vite';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { COMPOSITION_FINISH_SCHEMA, finishSparseComposition } from '../src/core/compositionFinishing.js';
import { describeStageDensity } from '../src/core/compositionDevelopment.js';
import { inspectDirectGenerationDraft } from '../src/core/directGenerationValidation.js';
import { inspectGeneratedNavigation, generatedPlacementIssues, inspectRequestedClearPaths } from '../src/core/generatedStageInspection.js';
import { requirementIssues } from '../src/core/generationFidelity.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { generationThinking } from '../src/core/generationThinking.js';
import { requestNatureJSON } from '../src/core/natureAIRequest.js';
import { DEFAULT_CLOUD_MODEL } from '../src/core/modelProfiles.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { inspectCollisions, validateObjects } from '../src/core/rules.js';

const live = process.argv.includes('--live-synthetic');
const root = 'output/composition-finishing';
await mkdir(root, { recursive: true });
const key = live ? loadEnv('development', process.cwd(), 'VITE_').VITE_GEMINI_API_KEY : null;
if (live && !key) throw new Error('NO_KEY');
const model = key ? new GoogleGenerativeAI(key).getGenerativeModel({ model: DEFAULT_CLOUD_MODEL, generationConfig: {
  ...generationThinking(DEFAULT_CLOUD_MODEL), maxOutputTokens: 2048, temperature: .2, responseMimeType: 'application/json', responseSchema: COMPOSITION_FINISH_SCHEMA,
} }) : null;
const report = [];
const workshop = () => {
  const box = (id, name, role, pos, size, variant = 1) => ({ id, name, role, type: 'box', variant, material: 0, pos, size, rot: [0, 0, 0] });
  const bench = getModelDefault('prop', 115).size;
  return { objects: validateObjects([box('floor', '床', 'ground', [0, -.1, 0], [16, .2, 14]),
    box('way', '通路', 'corridor', [0, -.04, 0], [2, .1, 12]), box('bench', '万力付きの作業台', 'prop', [-4, bench[1] / 2, 0], bench, 115)]),
    metadata: { game_mode: 'free', theme: '', design_rationale: {
      overall_intent: '工具を取り出し、作業台で修理する工房', key_decisions: [], tradeoffs: [],
      generation_request: '自転車を修理する小さな工房。作業台のそばで工具と材料を手に取れて、入口から奥の通路は歩ける場所。',
      generation_contract: { requirements: [] },
    } } };
};
for (const id of live ? ['synthetic-workshop'] : ['E2-alley', 'F-onsen', 'D-gallery', 'C-plaza']) {
  const source = live ? 'synthetic test fixture' : `deliverables/2026-11-07-finish/stages/${id}.project.json`;
  const project = live ? workshop() : JSON.parse(await readFile(source, 'utf8'));
  const { objects, metadata } = project, rationale = metadata.design_rationale;
  const { generation_request: request, generation_contract: brief } = rationale;
  const signal = AbortSignal.timeout(25000);
  let calls = 0;
  const finish = await finishSparseComposition({ objects, request, theme: metadata.theme, mode: metadata.game_mode, hasImage: false, brief, signal,
    normalize: validateObjects, onStatus: () => {},
    requestFinish: async prompt => {
      calls++;
      const file = `${root}/${id}.proposal.json`;
      if (!live) return JSON.parse(await readFile(file, 'utf8'));
      const answer = await requestNatureJSON({ model, parts: [prompt], signal, step: 'drafting', timeoutMs: 18000, retryDelaysMs: [] });
      await writeFile(file, JSON.stringify(answer, null, 2));
      return answer;
    },
    validate: candidate => ![
      ...inspectDirectGenerationDraft(candidate, 'free', false), ...requirementIssues(candidate, brief, rationale.terrain_compilation),
      ...inspectNativeModelPlacement(candidate), ...generatedPlacementIssues(candidate), ...inspectRequestedClearPaths(candidate, request),
      ...inspectGeneratedNavigation(candidate).issues,
    ].length,
  });
  const before = describeStageDensity(objects, request), after = describeStageDensity(finish.objects, request);
  const row = { id, source, live, calls, status: finish.status || 'unchanged', error: finish.error, before, after, additions: finish.additions };
  assert.deepEqual(finish.objects.slice(0, objects.length), objects);
  if (before.verdict === 'limited-by-request') assert.equal(calls, 0);
  if (finish.additions.length) {
    const newIds = new Set(finish.additions.map(o => o.id));
    assert.ok(inspectCollisions(finish.objects).pairs.every(p => p.ids.every(id => !newIds.has(id))));
    const candidate = { ...project, objects: finish.objects, metadata: { ...metadata, design_rationale: { ...rationale, generation_density: after,
      generation_finish: { status: finish.status, added: finish.additions.length, reviewedBaseObjects: objects.length },
      generation_assembly: { ...rationale.generation_assembly, changes: [...(rationale.generation_assembly?.changes || []), ...finish.additions] },
    } } };
    const saved = JSON.stringify(candidate, null, 2);
    const restored = validateObjects(validateProjectImport(JSON.parse(saved), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects);
    const geometry = list => list.map(({ id, role, variant, pos, size, rot }) => ({ id, role, variant, pos, size, rot }));
    assert.deepEqual(geometry(restored), geometry(finish.objects));
    await writeFile(`${root}/${id}.finished.project.json`, saved);
  }
  report.push(row);
  console.log(JSON.stringify({ id, calls, status: row.status, error: row.error, before: before.objects, after: after.objects, verdict: after.verdict }));
}
await writeFile(`${root}/verification-${live ? 'live' : 'replay'}.json`, JSON.stringify(report, null, 2));
