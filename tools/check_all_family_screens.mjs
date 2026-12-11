import fs from 'node:fs';
import assert from 'node:assert/strict';
import { placeTerrainLongSightScreens } from '../src/core/terrainLongSightScreens.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const baselineRoot = 'output/generation-families-v18', out = 'output/all-family-screens';
fs.mkdirSync(out, { recursive: true });
const baseline = JSON.parse(fs.readFileSync(`${baselineRoot}/summary.json`));
assert.equal(baseline.completed, 16); assert.ok(baseline.passed);
const results = [];
for (const row of baseline.results) {
  const p = JSON.parse(fs.readFileSync(`${baselineRoot}/${row.key}.json`)), d = structuredClone(p.metadata.design_rationale);
  d.spatial_design.variation.version = 19;
  const plan = d.spatial_design.plan;
  const stage = { objects: p.objects, plan, design_rationale: d, areas: plan.areas.map(a => ({ ...a, x: a.gx * 16, z: a.gz * 16, y: a.level * 4 })) };
  const next = placeTerrainLongSightScreens(stage), design = next.design_rationale.spatial_design;
  const oldScreens = new Set(p.objects.filter(o => o.id.startsWith('sp_long_screen_')).map(o => o.id));
  assert.deepEqual(next.objects.filter(o => !o.id.startsWith('sp_long_screen_')), p.objects.filter(o => !oldScreens.has(o.id)));
  assert.deepEqual(placeTerrainLongSightScreens(next).objects, next.objects);
  const project = { ...p, objects: next.objects, metadata: { ...p.metadata, design_rationale: next.design_rationale } };
  assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, project.objects);
  const r = recheckSpatialStage(next.objects, design), screens = design.long_sight_screens;
  assert.ok(r.passed, `${row.key}: ${r.issues.join('\n')}`);
  assert.equal(r.routes, row.routes); assert.equal(r.terrainJoins.walking.passedDirections, row.portalDirections);
  assert.ok(r.buildingApproaches.every(b => b.passed));
  assert.deepEqual(r.sightlines.map(s => s.visibleSamples), p.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
  assert.ok(screens.afterLongRays <= screens.beforeLongRays);
  assert.ok(screens.groups.length <= 6);
  // Replay saved version 18 keeps all three other families exactly unchanged.
  if (!row.key.startsWith('terraces')) {
    const legacy = { ...stage, design_rationale: p.metadata.design_rationale };
    assert.equal(placeTerrainLongSightScreens(legacy), legacy);
  }
  fs.writeFileSync(`${out}/${row.key}.json`, JSON.stringify(project));
  results.push({ key: row.key, seed: row.seed, passed: true, screens: screens.groups.length, before: screens.beforeLongRays, after: screens.afterLongRays,
    routes: r.routes, portals: r.terrainJoins.walking.passedDirections, entrances: r.buildingApproaches.length });
  console.log(`PASS ${row.key}: screens=${screens.groups.length} long rays=${screens.beforeLongRays}→${screens.afterLongRays}`);
}
// Exercise the actual normal finishing pipeline, in addition to the isolated
// deterministic finisher matrix; palette order and normalization must agree.
for (const seed of [0, 2, 8]) {
  const { project } = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed });
  const d = project.metadata.design_rationale.spatial_design, r = recheckSpatialStage(project.objects, d);
  assert.equal(d.variation.version, 19); assert.ok(r.passed, r.issues.join('\n'));
  const expected = results.find(row => row.seed === seed);
  assert.ok(expected); assert.equal(d.long_sight_screens.groups.length, expected.screens);
  assert.equal(d.long_sight_screens.afterLongRays, expected.after);
  assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, project.objects);
  fs.writeFileSync(`${out}/normal-${seed}.json`, JSON.stringify(project));
  console.log(`PASS normal seed=${seed} family=${d.variation.family}`);
}
fs.writeFileSync(`${out}/summary.json`, JSON.stringify({ passed: true, version: 19, providerRequests: 0, results, normalGenerationSeeds: [0,2,8] }, null, 2));
