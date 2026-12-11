import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { stackedPlazaPlan } from './lib/stackedPlazaPlan.mjs';
import { buildSpatialStage, finishSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';

const stage = finishSpatialStage(buildSpatialStage(stackedPlazaPlan()));
const report = inspectSpatialStage(stage), walking = inspectConnectionWalking(stage), objects = validateObjects(stage.objects);
const recheck = recheckSpatialStage(objects, stage.design_rationale.spatial_design);
assert.deepEqual(report.issues, []); assert.ok(walking.every(c => c.forward && c.backward)); assert.ok(recheck.passed);
const project = { objects, metadata: { game_mode: 'free', theme: '上下に重なる広場（構造検証用）', generator: 'controlled-stacked-plaza', design_rationale: stage.design_rationale }, logs: createEmptyLogs(), aiReview: null };
writeFileSync('output/stacked-plaza-project.json', JSON.stringify(project, null, 2));
writeFileSync('output/stacked-plaza-report.json', JSON.stringify({ providerRequests: 0, origin: 'controlled-plan-through-general-generator', objects: objects.length,
  supports: objects.filter(o => o.id.includes('_support_area_')), walking, recheck }, null, 2));
console.log(`${objects.length} objects; ${walking.length * 2} walking directions; ${objects.filter(o => o.id.includes('_support_area_')).length} plaza support members`);
