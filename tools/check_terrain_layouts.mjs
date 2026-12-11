import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { terrainLayoutCases, rotateTerrainPlan } from './lib/terrainLayoutCases.mjs';
import { buildSpatialStage, finishSpatialStage, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { spatialConnectionPoints } from '../src/core/terrainCurve.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const root = new URL('../output/terrain-layouts/', import.meta.url);
mkdirSync(root, { recursive: true });
const write = (name, value) => writeFileSync(new URL(name, root), JSON.stringify(value, null, 2));
const results = [];
const failuresOnly = process.argv.includes('--failures-only');
if (process.argv.slice(2).some(arg => arg !== '--failures-only')) throw new Error('不明な検査オプションです。');
function walk(objects, areas, connections) {
  const world = createSpatialWorld(objects), rows = [];
  for (const c of connections) {
    const points = spatialConnectionPoints(areas.find(a => a.id === c.from), areas.find(a => a.id === c.to), c);
    for (const reverse of [false, true]) {
      const route = reverse ? [...points].reverse() : points, start = route[0], end = route.at(-1);
      let state = { x: start.x, y: start.y, z: start.z, vy: 0 }, dangerous = false;
      for (let segment = 1; segment < route.length; segment++) {
        const a = route[segment - 1], b = route[segment], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05));
        for (let i = 0; i < count; i++) {
          state = advanceWalker(world, state, (b.x - a.x) / count, (b.z - a.z) / count, 0.01);
          dangerous ||= world.dangerous(state.x, state.z, state.y);
        }
      }
      for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0, 0, 0.01);
      const error = Math.hypot(state.x - end.x, state.y - end.y, state.z - end.z);
      rows.push({ from: reverse ? c.to : c.from, to: reverse ? c.from : c.to, error, dangerous, passed: error < 0.05 && !dangerous });
    }
  }
  return rows;
}

for (const example of failuresOnly ? [] : terrainLayoutCases()) for (let turn = 0; turn < 4; turn++) {
  const id = `${example.id}-${turn * 90}`;
  try {
    const stage = finishSpatialStage(buildSpatialStage(rotateTerrainPlan(example.plan, turn)));
    const report = inspectSpatialStage(stage);
    assert.deepEqual(report.issues, []);
    const project = { objects: stage.objects, metadata: { game_mode: 'free', theme: `${example.label}（構造検証用）`, generator: 'controlled-terrain-layout', design_rationale: stage.design_rationale }, logs: createEmptyLogs(), aiReview: null };
    const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, stage.objects);
    const normalized = validateObjects(imported.objects), recheck = recheckSpatialStage(normalized, stage.design_rationale.spatial_design);
    assert.ok(recheck.passed, recheck.issues.join('\n'));
    assert.equal(recheck.routes, 2);
    assert.equal(recheck.connections.length, 7);
    assert.equal(recheck.buildingApproaches.length, example.plan.buildings.length);
    const controller = walk(normalized, stage.areas, stage.connections);
    assert.equal(controller.length, 14);
    assert.ok(controller.every(r => r.passed), JSON.stringify(controller.filter(r => !r.passed)));
    write(`${id}.json`, project); write(`${id}-report.json`, { recheck, controller });
    results.push({ id, passed: true, objects: normalized.length, routes: recheck.routes, connections: 7, controllerDirections: controller.length, buildings: recheck.buildingApproaches.length, levels: [...new Set(stage.areas.map(a => a.y))].sort((a, b) => a - b) });
    console.log(`PASS ${id}: ${normalized.length} objects; 14 controller directions`);
  } catch (error) {
    results.push({ id, passed: false, error: error.message }); process.exitCode = 1;
    console.error(`FAIL ${id}: ${error.message.slice(0, 1000)}`);
  }
}
if (!failuresOnly) write('summary.json', { generatedAt: new Date().toISOString(), providerRequests: 0, scope: '異なる2グラフ×4方向の地形生成・外観配置・JSON読込・正規化・全接続の実移動。固定設計であり新規AI生成精度は未測定。', passed: results.every(r => r.passed), results });

// Negative controls: detect a broken upper route and a low underpass ceiling
// without accepting the still-intact route count as a complete-map success.
const faults = [];
for (const [id, file] of [['missing-upper-floor', 'six-metre-terraces-0'], ['low-underpass-ceiling', 'bridge-courtyard-0']]) {
  try {
    const project = JSON.parse(readFileSync(new URL(`${file}.json`, root), 'utf8'));
    const design = project.metadata.design_rationale.spatial_design;
    let objects;
    if (id === 'missing-upper-floor') objects = project.objects.filter(o => o.id !== 'sp_area_upper');
    else objects = [...project.objects, { id: 'negative-control-ceiling', role: 'wall', type: 'box', variant: 1,
      pos: [-24, 1.6, 0], size: [10, 0.3, 10], rot: [0, 0, 0] }];
    const report = recheckSpatialStage(objects, design);
    assert.equal(report.passed, false);
    assert.ok(report.connections.some(c => !c.passed));
    if (id === 'missing-upper-floor') assert.equal(report.routes, 1);
    else {
      assert.equal(report.routes, 2, 'main routes remain valid despite a broken underpass');
      const stage = buildSpatialStage(design.plan);
      const walking = walk(objects, stage.areas, stage.connections);
      assert.ok(walking.filter(c => c.from === 'underpass' || c.to === 'underpass').every(c => !c.passed));
      assert.ok(walking.filter(c => ['south_deck', 'north_deck'].includes(c.from) && ['south_deck', 'north_deck'].includes(c.to)).every(c => c.passed));
    }
    faults.push({ id, passed: true, detectedIssues: report.issues, remainingRoutes: report.routes });
    console.log(`PASS ${id}: invalid geometry detected`);
  } catch (error) { faults.push({ id, passed: false, error: error.message }); process.exitCode = 1; console.error(`FAIL ${id}: ${error.message}`); }
}
write('negative-controls.json', { providerRequests: 0, passed: faults.every(r => r.passed), results: faults });
