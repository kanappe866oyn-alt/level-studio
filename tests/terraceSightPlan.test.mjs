import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { inspectSpatialSightlines } from '../src/core/spatialSightlines.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('96 recipes retain all floors, links and buildings while hillside sight contracts respect the optional garden stair', () => {
  let direct = 0, protectedGarden = 0;
  for (let seed = 0; seed < 96; seed++) {
    const old = createProceduralTerrainLayout(seed, { version: 16 }), next = createProceduralTerrainLayout(seed, { version: 17 });
    assert.deepEqual(next.variation, { ...old.variation, version: 17 });
    if (next.variation.family !== 'terraces') { assert.deepEqual(next.plan, old.plan); continue; }
    assert.deepEqual(next.plan.connections, old.plan.connections);
    assert.deepEqual(next.plan.buildings, old.plan.buildings);
    assert.deepEqual(next.plan.areas, old.plan.areas.map(a => a.id === 'landing' ? { ...a, enclosure: 'walled' } : a));
    const stair = next.plan.connections.some(c => [c.from, c.to].includes('garden') && [c.from, c.to].includes('landing'));
    const hidden = next.plan.requirements.sightlines.some(s => s.from === 'landing' && s.to === 'garden');
    assert.equal(hidden, !stair); if (stair) direct++; else protectedGarden++;
    assert.equal(next.plan.requirements.minimumRoutes, 3);
  }
  assert.ok(direct > 0 && protectedGarden > 0);
  const p = JSON.parse(readFileSync(fixture('output/terrace-spaces-browser.json')));
  const d = p.metadata.design_rationale.spatial_design;
  assert.equal(d.variation.version, 16);
  assert.deepEqual(createProceduralTerrainLayout(d.variation.seed, { version: 16 }).plan, d.plan);
});

test('four finished orientations preserve every authored sight sample through models, import and full-width walking', () => {
  const rotations = new Set();
  for (const seed of [1, 4, 7, 22]) {
    const layout = createProceduralTerrainLayout(seed), base = buildSpatialStage(layout.plan);
    const before = inspectSpatialSightlines(base.objects, base.areas, base.plan.requirements.sightlines);
    assert.ok(before.every(s => s.passed));
    const p = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed }).project;
    const d = p.metadata.design_rationale.spatial_design;
    rotations.add(d.variation.rotation);
    const imported = validateProjectImport(JSON.parse(JSON.stringify(p)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, p.objects);
    const report = recheckSpatialStage(imported.objects, d);
    assert.ok(report.passed, `${seed}: ${report.issues.join('\n')}`);
    assert.equal(report.routes, 3);
    assert.equal(report.terrainJoins.walking.passedDirections, d.plan.connections.length * 12);
    assert.ok(report.buildingApproaches.every(b => b.passed));
    assert.deepEqual(report.sightlines.map(s => [s.from, s.to, s.visibleSamples]), before.map(s => [s.from, s.to, s.visibleSamples]));
    assert.ok(report.sightlines.filter(s => s.relation === 'hidden').every(s => s.visibleSamples === 0));
  }
  assert.equal(rotations.size, 4);
});

test('removing the guarded wall or obstructing the overlook breaks the relevant sight contract', () => {
  const stage = buildSpatialStage(createProceduralTerrainLayout(43).plan);
  const condition = stage.plan.requirements.sightlines.find(s => s.from === 'landing' && s.to === 'garden');
  assert.equal(inspectSpatialSightlines(stage.objects, stage.areas, [condition])[0].visibleSamples, 0);
  const opened = stage.objects.filter(o => !o.id.startsWith('sp_wall_landing_') && !o.id.startsWith('sp_gate_landing_'));
  const exposed = inspectSpatialSightlines(opened, stage.areas, [condition])[0];
  assert.ok(exposed.visibleSamples > 0); assert.equal(exposed.passed, false);
  const blocker = { id: 'manual-view-obstruction', role: 'wall', pos: [0, 5, 12], size: [40, 20, 2], rot: [0, 0, 0], variant: 1 };
  const sight = stage.plan.requirements.sightlines.find(s => s.from === 'landing' && s.to === 'market');
  assert.equal(inspectSpatialSightlines([...stage.objects, blocker], stage.areas, [sight])[0].passed, false);
});

test('the direct garden stair also finishes with protected sights in the opposite mirrored branch', () => {
  const p = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed: 19 }).project;
  const d = p.metadata.design_rationale.spatial_design;
  assert.equal(d.variation.mirrored, false);
  assert.ok(d.plan.connections.some(c => [c.from, c.to].includes('garden') && [c.from, c.to].includes('landing')));
  assert.ok(!d.plan.requirements.sightlines.some(s => s.from === 'landing' && s.to === 'garden'));
  assert.ok(d.validation.sightlines.every(s => s.passed));
  assert.equal(d.validation.independentRoutes, 3);
});
