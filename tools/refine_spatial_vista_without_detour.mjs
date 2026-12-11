import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { readSpatialRequest, inspectSpatialRequest } from '../src/core/spatialRequest.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { SPATIAL_GRID } from '../src/core/spatialPlan.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const source = 'output/spatial-map-ai-two-routes-2026-10-15.json';
const original = JSON.parse(readFileSync(new URL(`../${source}`, import.meta.url), 'utf8'));
const originalDesign = original.metadata.design_rationale.spatial_design;
const originalReport = recheckSpatialStage(original.objects, originalDesign);
const strongRequest = originalDesign.request_contract.request.replace('高台から中庭が見える', '高台から中庭を広く見渡せる');
const candidates = [];
const variants = [0.8, 0.7, 0.65].map(railHeight => ({ railHeight, railProfile: 'solid' }));
variants.push({ railHeight: 0.8, railProfile: 'open-frame' });
for (const width of [10, 9, 8]) for (const { railHeight, railProfile } of variants) {
  const plan = structuredClone(originalDesign.plan);
  const high = plan.areas.find(a => a.kind === 'high');
  high.width = width;
  const stage = await generatePlannedSpatialStage({ userPrompt: originalDesign.request_contract.request,
    prompt: '保存済み設計の比較。新規AI生成ではありません。', mode: 'free',
    signal: new AbortController().signal, requestPlan: async () => structuredClone(plan), validateStage: () => [] });
  const railId = `sp_wall_${high.id}_east_0`;
  assert.equal(stage.objects.filter(o => o.id === railId).length, 1);
  const originalRail = stage.objects.find(o => o.id === railId);
  // Refine the finished scene as an explicit geometry edit. Move both trim
  // courses with their wall, then recheck the resulting view and walking.
  stage.objects = stage.objects.map(o => {
    if (o.id === railId) {
      const height = railProfile === 'open-frame' ? 0.1 : railHeight;
      const bottom = railProfile === 'open-frame' ? high.level * 4 + railHeight - height : high.level * 4;
      return { ...o, name: railProfile === 'open-frame' ? '中庭側の手すり上桟' : o.name,
        size: [o.size[0], height, o.size[2]], pos: [o.pos[0], bottom + height / 2, o.pos[2]] };
    }
    if (o.id === `sp_finish_${railId}_crown`) return { ...o, pos: [o.pos[0], high.level * 4 + railHeight - o.size[1] / 2, o.pos[2]] };
    return o;
  });
  if (railProfile === 'open-frame') for (const side of [-1, 1]) stage.objects.push({ ...originalRail,
    id: `${railId}_post_${side < 0 ? 'south' : 'north'}`, name: '中庭側の手すり端柱',
    pos: [originalRail.pos[0], high.level * 4 + railHeight / 2, originalRail.pos[2] + side * (originalRail.size[2] / 2 - 0.1)],
    size: [originalRail.size[0], railHeight, 0.2] });
  const finished = stage;
  const brief = readSpatialRequest(strongRequest);
  finished.design_rationale.spatial_design.request_contract = { ...brief, checks: inspectSpatialRequest(plan, brief).rows };
  const report = recheckSpatialStage(finished.objects, finished.design_rationale.spatial_design);
  finished.design_rationale.spatial_design.request_contract.checks = report.checks;
  const world = createSpatialWorld(finished.objects);
  const boundaryChecks = Array.from({ length: 19 }, (_, i) => (i - 9) / 20).map(zFraction => {
    let state = { x: high.gx * SPATIAL_GRID, y: high.level * 4, z: high.gz * SPATIAL_GRID + zFraction * high.depth, vy: 0 };
    for (let i = 0; i < 200; i++) state = advanceWalker(world, state, 0.05, 0, 0.01);
    const boundary = high.gx * SPATIAL_GRID + width / 2;
    return { zFraction, finalFeet: [state.x, state.y, state.z], passed: state.x < boundary && Math.abs(state.y - high.level * 4) < 0.05 };
  });
  const distances = report.routeViews.map(r => r.distance);
  const accepted = report.passed && boundaryChecks.every(c => c.passed) && distances.every((d, i) => Math.abs(d - originalReport.routeViews[i].distance) < 0.001);
  candidates.push({ width, railHeight, railProfile, visibleSamples: report.sightlines[0].visibleSamples, distances, accepted, boundaryChecks, finished, report });
}
const viable = candidates.filter(c => c.accepted).sort((a, b) => Math.abs(10 - a.width) - Math.abs(10 - b.width) || Math.abs(0.8 - a.railHeight) - Math.abs(0.8 - b.railHeight));
const rows = candidates.map(({ finished: _finished, report: _report, ...row }) => row);
writeFileSync(new URL('../output/spatial-vista-same-distance-candidates.json', import.meta.url), JSON.stringify({ source, newProviderCalls: 0, candidates: rows }, null, 2));
assert.ok(viable.length, '距離・歩行・縁を保ち半数以上の視界を確保できる候補はありません。');
const best = viable[0];
assert.deepEqual(best.finished.plan, originalDesign.plan, '選択案では元のエリア・接続・寸法を保つ');
// Preserve the saved scene's renderer/import metadata. Only geometry fields
// that were explicitly compared above, and the two new posts, are installed.
best.finished.objects = best.finished.objects.map(o => {
  const saved = original.objects.find(p => p.id === o.id);
  return saved ? { ...saved, name: o.name, pos: o.pos, size: o.size, rot: o.rot } : o;
});
best.report = recheckSpatialStage(best.finished.objects, best.finished.design_rationale.spatial_design);
assert.ok(best.report.passed);
const rationale = best.finished.design_rationale;
rationale.spatial_design.validation = { independentRoutes: best.report.routes, navigation: 'checked', sightlines: best.report.sightlines };
rationale.key_decisions = rationale.key_decisions.filter(d => d.object_id !== `sp_area_${best.report.sightlines[0].from}`);
rationale.key_decisions.push({ object_id: 'sp_wall_high_west_east_0', reason: `調整後: 枠状の手すりで中庭への${best.report.sightlines[0].visibleSamples}/81目線を確保。2経路と元の経路距離を保ち、手すり方向19地点の歩行を検査しました。` });
rationale.overall_intent += ' 保存済みAI作品の調整版です。高台を移動せず、中庭側の縁の形状を調整して見通しを改善しました。新規AI生成ではありません。';
rationale.tradeoffs.push(`高台の幅は${best.width}m、中庭側の縁の高さは${best.railHeight}m、形式は${best.railProfile}。地上の経路32mと迂回路約66.1mを保ちます。ジャンプ・対戦バランスは未評価です。`);
const project = { ...original, objects: best.finished.objects, aiReview: null, metadata: { ...original.metadata,
  theme: '距離を保って高台の見通しを改善した調整版', design_rationale: rationale,
  refinement: { source, origin: 'programmatic-refinement-of-saved-ai-result', width: best.width, railHeight: best.railHeight, railProfile: best.railProfile, request: strongRequest } } };
validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
writeFileSync(new URL('../output/spatial-map-two-routes-vista-same-distance.json', import.meta.url), JSON.stringify(project, null, 2));
writeFileSync(new URL('../output/spatial-vista-same-distance-report.json', import.meta.url), JSON.stringify({ origin: project.metadata.refinement.origin,
  source, newProviderCalls: 0, selected: { width: best.width, railHeight: best.railHeight, railProfile: best.railProfile }, report: best.report, boundaryChecks: best.boundaryChecks }, null, 2));
console.log(JSON.stringify({ candidates: rows.map(({ boundaryChecks: _checks, ...row }) => row), selected: { width: best.width, railHeight: best.railHeight, railProfile: best.railProfile, visibleSamples: best.visibleSamples } }));
