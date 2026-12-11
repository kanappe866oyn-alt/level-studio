import { writeFile } from 'node:fs/promises';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { isSpatialRailing } from '../src/core/railingParts.js';

const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'spatial-terrain'));
const stage = { ...buildSpatialStage(sample.project.metadata.design_rationale.spatial_design.plan), objects: sample.project.objects,
  design_rationale: sample.project.metadata.design_rationale };
const report = inspectSpatialStage(stage);
const walking = inspectConnectionWalking(stage);
const recheck = recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design);
if (report.issues.length || walking.some(c => !c.forward || !c.backward) || !recheck.passed) throw new Error('立体地形の検証に失敗しました。');
await writeFile(new URL('../output/spatial-terrain-foundation.json', import.meta.url), JSON.stringify(sample.project, null, 2));
await writeFile(new URL('../output/spatial-terrain-foundation-report.json', import.meta.url), JSON.stringify({
  origin: 'offline-authored-plan-through-general-spatial-generator', providerRequests: 0,
  objects: stage.objects.length, landforms: stage.objects.filter(o => o.role === 'landform').length,
  nativeModels: stage.design_rationale.spatial_design.terrain_models,
  plazaFurniture: stage.design_rationale.spatial_design.plaza_furniture,
  buildingFoundations: stage.design_rationale.spatial_design.building_foundations,
  buildingCanopies: stage.design_rationale.spatial_design.building_canopies,
  railings: stage.objects.filter(isSpatialRailing).map(o => ({ id: o.id, size: o.size })),
  buildingRows: stage.plan.buildings.filter(p => (p.variants?.length || p.count || 1) > 1).map(p => ({ id: p.id, from: p.from,
    count: p.variants?.length || p.count || 1, variants: p.variants || Array(p.count || 1).fill(p.variant) })),
  ramps: stage.objects.filter(o => o.terrainProfile?.grade && !o.terrainProfile.stepCount).map(o => ({ id: o.id, rise: o.terrainProfile.grade, run: o.size[2] })),
  curvedStairs: stage.objects.filter(o => o.terrainProfile?.stepCount).map(o => ({ id: o.id, rise: o.terrainProfile.grade, run: o.size[2], steps: o.terrainProfile.stepCount, curve: o.terrainProfile.curve })),
  flaredPaths: stage.connections.filter(c => c.flare).map(c => ({ id: c.object_id, from: c.from, to: c.to, middleWidth: c.width, mouthWidth: c.width + 2 * c.flare })),
  report, walking, recheck,
}, null, 2));
console.log(`${stage.objects.length} objects; ${walking.length * 2} connection directions; ${report.independentRoutes} routes; provider requests: 0`);
