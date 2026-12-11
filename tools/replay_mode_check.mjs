// No network: feeds a saved AI response through generateFaithfulStage in a chosen mode, to see how that mode's pipeline treats it.
//   node tools/replay_mode_check.mjs <combat|free|platforming> <saved-case-id>
import fs from 'node:fs';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import { TERRAIN_DESIGN_PROMPT } from '../src/core/terrainDesign.js';
const [mode, id] = process.argv.slice(2), dir = 'eval/responses/gemini-3.5-flash-lite';
const saved = JSON.parse(fs.readFileSync(`${dir}/${id}.json`, 'utf8')), reviews = fs.existsSync(`${dir}/${id}.review.json`) ? JSON.parse(fs.readFileSync(`${dir}/${id}.review.json`, 'utf8')) : [];
const cases = Object.fromEntries(['cases.verify8.json', 'cases.verify7.json'].flatMap(f => JSON.parse(fs.readFileSync(`eval/${f}`, 'utf8'))).map(c => [c.id, c]));
const item = cases[id]; let calls = 0;
const paired = createPairedStageDesigner({ basePrompt: TERRAIN_DESIGN_PROMPT, requestDesign: async () => { calls++; return saved; }, requestRepair: async p => { calls++; throw new Error('repair requested (would be a further AI call). Issues: ' + p.slice(p.lastIndexOf('問題:'))); } });
let r = 0;
try {
  const result = await generateFaithfulStage({ request: item.request, theme: item.theme, mode, hasImage: !!item.image, signal: AbortSignal.timeout(60000), basePrompt: TERRAIN_DESIGN_PROMPT, normalize: validateObjects,
    validateStage: (objects, raw) => inspectDraft(objects, mode, { includeCollisions: false, includeNavigation: !raw }), requestBrief: paired.requestBrief, requestDraft: paired.requestDraft,
    requestReview: async () => { calls++; return reviews[r++] ?? { checks: [], omissions: [] }; } });
  const roles = {}; for (const o of result.objects) roles[o.role] = (roles[o.role] || 0) + 1;
  console.log(mode, 'OK objects', result.objects.length, JSON.stringify(roles), 'calls', calls);
} catch (e) { console.log(mode, 'FAIL', e.code || e.name, String(e.message).slice(0, 400), 'calls', calls); }
