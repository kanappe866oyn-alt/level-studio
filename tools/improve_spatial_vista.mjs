import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { getCollisionParts } from '../src/core/spatialGeometry.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { SPATIAL_GRID } from '../src/core/spatialPlan.js';
import { PLAYER_EYE_HEIGHT } from '../src/core/worldScale.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const source = 'output/spatial-map-ai-two-routes-2026-10-15.json';
const original = JSON.parse(readFileSync(new URL(`../${source}`, import.meta.url), 'utf8'));
const design = original.metadata.design_rationale.spatial_design;
const before = recheckSpatialStage(original.objects, design);
assert.ok(before.passed);
const sight = before.sightlines.find(s => s.relation === 'visible');
assert.ok(sight);
const samples = id => {
  const a = design.plan.areas.find(a => a.id === id);
  return [-0.3, 0, 0.3].flatMap(dx => [-0.3, 0, 0.3].map(dz => [a.gx * SPATIAL_GRID + dx * a.width, a.level * 4 + PLAYER_EYE_HEIGHT, a.gz * SPATIAL_GRID + dz * a.depth]));
};
const blockers = original.objects.flatMap(getCollisionParts);
const blockedBy = new Map();
for (const from of samples(sight.from)) for (const to of samples(sight.to)) {
  const hits = new Set(blockers.filter(o => segmentHitsBox(from, to, o)).map(o => o.id));
  for (const id of hits) blockedBy.set(id, (blockedBy.get(id) || 0) + 1);
}
const obstructionCounts = [...blockedBy].map(([id, rays]) => ({ id, name: original.objects.find(o => o.id === id)?.name, rays })).sort((a, b) => b.rays - a.rays);
const candidates = [];
// Preserve all area IDs, levels, connections, widths of walking links and request
// conditions. Compare only high-platform width and the western branch's X grid.
for (const westGrid of [-1, -2]) for (const highWidth of [10, 9, 8]) {
  const plan = structuredClone(design.plan);
  plan.areas.filter(a => a.gx < 0).forEach(a => { a.gx = westGrid; });
  plan.areas.find(a => a.id === sight.from).width = highWidth;
  try {
    const stage = await generatePlannedSpatialStage({ mode: 'free', userPrompt: design.request_contract.request,
      prompt: '保存済み設計の視界調整。新規AI生成ではありません。', signal: new AbortController().signal,
      requestPlan: async () => structuredClone(plan), validateStage: () => [] });
    const report = recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design);
    const view = report.sightlines.find(s => s.from === sight.from && s.to === sight.to);
    candidates.push({ westGrid, highWidth, accepted: report.passed, visibleSamples: view.visibleSamples,
      ratio: view.ratio, detour: Math.max(...report.routeViews.map(r => r.distance)), stage, report });
  } catch (error) { candidates.push({ westGrid, highWidth, accepted: false, error: error.message }); }
}
// 50% is an explicit target for this refinement experiment, not a new global
// definition of "visible" and not a measure of competitive balance.
const viable = candidates.filter(c => c.accepted && c.ratio >= 0.5).sort((a, b) => a.detour - b.detour || Math.abs(10 - a.highWidth) - Math.abs(10 - b.highWidth));
const summary = { origin: 'programmatic-refinement-of-saved-ai-result', source, targetRatio: 0.5,
  generatedAt: new Date().toISOString(), newProviderCalls: 0, obstructionCounts,
  before: { visibleSamples: sight.visibleSamples, ratio: sight.ratio, routeDistances: before.routeViews.map(r => r.distance) },
  candidates: candidates.map(({ stage: _stage, report: _report, ...row }) => row) };
assert.ok(viable.length, '歩行・指定条件を保ち、半数以上の目線が通る候補がありません。');
const best = viable[0];
const rationale = best.stage.design_rationale;
rationale.overall_intent += ' 保存済みAI設計をプログラムで調整し、高台から中庭への見通しを改善した比較版です。新規AI生成ではありません。';
rationale.tradeoffs.push('高台を含む西側の枝を1区画西へ離すため、迂回路の距離が増えます。対戦バランスは未評価です。');
const project = { ...original, metadata: { ...original.metadata, theme: '高台の見通しを改善した比較版',
  design_rationale: rationale, refinement: { source, origin: summary.origin, westGrid: best.westGrid, highWidth: best.highWidth } },
  objects: best.stage.objects, aiReview: null };
const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
assert.ok(recheckSpatialStage(imported.objects, rationale.spatial_design).passed);
summary.selected = { westGrid: best.westGrid, highWidth: best.highWidth, visibleSamples: best.visibleSamples, ratio: best.ratio,
  routeDistances: best.report.routeViews.map(r => r.distance), report: best.report };
writeFileSync(new URL('../output/spatial-map-two-routes-vista-refined.json', import.meta.url), JSON.stringify(project, null, 2));
writeFileSync(new URL('../output/spatial-vista-refinement.json', import.meta.url), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ blockers: obstructionCounts.slice(0, 4), candidates: summary.candidates, selected: { westGrid: best.westGrid, highWidth: best.highWidth, visibleSamples: best.visibleSamples } }));
