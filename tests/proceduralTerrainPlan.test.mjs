import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, finishSpatialStageWithReport } from '../src/core/spatialStageGenerator.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('seeded grammar reproduces plans and varies topology, orientation, heights and dimensions within bounded rules', () => {
  const signatures = new Set(), families = new Set(), graphs = new Set(), heights = new Set();
  for (let seed = 0; seed < 96; seed++) {
    const layout = createProceduralTerrainLayout(seed);
    assert.deepEqual(createProceduralTerrainLayout(seed), layout);
    assert.deepEqual(validateSpatialPlan(layout.plan), layout.plan);
    signatures.add(JSON.stringify(layout.plan)); families.add(layout.variation.family);
    graphs.add(`${layout.plan.areas.length}:${layout.plan.connections.length}`);
    heights.add(Math.max(...layout.plan.areas.map(a => a.level * 4)));
  }
  assert.equal(families.size, 4); assert.ok(graphs.size >= 5); assert.deepEqual([...heights].sort(), [4, 6]);
  assert.ok(signatures.size >= 60);
  for (const seed of [-1, 0.5, NaN, Infinity, 0x100000000]) assert.throws(() => createProceduralTerrainLayout(seed));
  assert.equal(createProceduralTerrainLayout(0xffffffff).variation.seed, 0xffffffff);
});

test('24 seeded assemblies retain physical navigation, all authored sights and portal lanes', () => {
  for (let seed = 0; seed < 24; seed++) {
    const stage = buildSpatialStage(createProceduralTerrainLayout(seed).plan), report = inspectSpatialStage(stage);
    assert.deepEqual(report.issues, [], `seed ${seed}`);
    assert.equal(report.terrainJoins.walking.passedDirections, stage.connections.length * 12, `seed ${seed}`);
  }
});

test('all three families finish and import with reproducible saved seed metadata and unchanged shapes', () => {
  const scene = STARTER_SCENES.find(s => s.id === 'spatial-varied');
  for (const seed of [0, 1, 2, 3, 4, 8]) {
    const sample = createSampleProject(scene, { seed });
    const design = sample.project.metadata.design_rationale.spatial_design;
    assert.equal(design.variation.seed, seed);
    assert.deepEqual(design.plan, createProceduralTerrainLayout(seed).plan);
    const objects = validateObjects(sample.project.objects);
    const imported = validateProjectImport({ ...sample.project, objects: JSON.parse(JSON.stringify(objects)) }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, JSON.parse(JSON.stringify(objects)));
    assert.equal(recheckSpatialStage(imported.objects, design).passed, true, `seed ${seed}`);
  }
  const layout = createProceduralTerrainLayout(6), a = finishSpatialStageWithReport(buildSpatialStage(layout.plan));
  const b = finishSpatialStageWithReport(buildSpatialStage(createProceduralTerrainLayout(6).plan));
  assert.deepEqual(a.stage.objects, b.stage.objects);
});
