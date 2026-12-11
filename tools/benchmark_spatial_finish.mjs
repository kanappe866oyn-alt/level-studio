import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { createSettlementTerrainPlan } from '../src/core/spatialPlan.js';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';

const label = process.argv[2];
if (!label || !/^[a-z-]+$/.test(label)) throw new Error('計測名を英小文字とハイフンで指定してください。');
const measurements = [];
let start = performance.now();
const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'spatial-terrain'));
measurements.push({ name: 'terrain-starter', ms: performance.now() - start, value: sample });
start = performance.now();
let requests = 0;
const stage = await generatePlannedSpatialStage({ prompt: '', userPrompt: '', mode: 'free', signal: new AbortController().signal,
  requestPlan: async () => { requests++; return createSettlementTerrainPlan(); }, validateStage: () => [] });
measurements.push({ name: 'planned-terrain', ms: performance.now() - start, value: stage });
writeFileSync(`output/spatial-finish-${label}.json`, JSON.stringify({ providerRequests: 0, controlledPlanCallbacks: requests, measurements }, null, 2));
for (const row of measurements) console.log(`${row.name}: ${row.ms.toFixed(1)} ms`);
