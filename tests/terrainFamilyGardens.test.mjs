import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placeTerrainGardenClusters } from '../src/core/terrainGardenClusters.js';
import { placeTerrainLongSightScreens } from '../src/core/terrainLongSightScreens.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { terrainModelFit } from '../src/core/spatialTerrainModels.js';
import { isWalkable } from '../src/core/spatialGeometry.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const root = fixture('output/all-family-screens');
const read = file => JSON.parse(fs.readFileSync(`${root}/${file}`));
const garden = o => o.id.startsWith('sp_garden_cluster_');
const screen = o => o.id.startsWith('sp_long_screen_');
const makeStage = p => {
  const rationale = structuredClone(p.metadata.design_rationale), plan = rationale.spatial_design.plan;
  rationale.spatial_design.variation.version = 20;
  return { objects: p.objects.filter(o => !screen(o)), plan, design_rationale: rationale,
    areas: plan.areas.map(a => ({ ...a, x: a.gx * 16, z: a.gz * 16, y: a.level * 4 })) };
};
test('four families in four orientations add fitted gardens without altering floors, entrances, authored eyes or full-width portals', () => {
  const files = fs.readdirSync(root).filter(f => /^(market|terraces|bridge|cloister)-\d+\.json$/.test(f));
  assert.equal(files.length, 16);
  const rows = [];
  for (const file of files) {
    const old = read(file), base = makeStage(old), next = placeTerrainGardenClusters(base);
    assert.deepEqual(next.objects.filter(o => !garden(o)), base.objects.filter(o => !garden(o)));
    assert.deepEqual(placeTerrainGardenClusters(next).objects, next.objects);
    const terrain = next.objects.find(o => o.id === 'sp_terrain_surround');
    const floors = next.objects.filter(o => isWalkable(o) && !['sp_ground', terrain.id].includes(o.id));
    const added = next.objects.filter(garden); assert.ok(added.length > 0 && added.length <= 54, file);
    for (const o of added) assert.ok(terrainModelFit(o, terrain, floors).passed, `${file}:${o.id}`);
    const finished = placeTerrainLongSightScreens(next), d = finished.design_rationale.spatial_design;
    const project = { ...old, objects: finished.objects, metadata: { ...old.metadata, design_rationale: finished.design_rationale } };
    assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, project.objects);
    const r = recheckSpatialStage(finished.objects, d);
    assert.ok(r.passed, `${file}: ${r.issues.join('\n')}`);
    assert.equal(r.routes, d.plan.requirements.minimumRoutes);
    assert.ok(r.buildingApproaches.every(b => b.passed));
    assert.equal(r.terrainJoins.walking.passedDirections, d.plan.connections.length * 12);
    assert.deepEqual(r.sightlines.map(s => s.visibleSamples), old.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    rows.push({ file, models: added.length, trees: added.filter(o => o.role === 'tree').length, routes: r.routes,
      entrances: r.buildingApproaches.length, portalDirections: r.terrainJoins.walking.passedDirections });
  }
  fs.writeFileSync('output/family-gardens-matrix.json', JSON.stringify({ passed: true, version: 20, providerRequests: 0, rows }, null, 2));
});
test('normal generation includes gardens for all newly supported families and keeps version 19 plans reproducible', () => {
  for (let seed = 0; seed < 96; seed++) assert.deepEqual(createProceduralTerrainLayout(seed, { version: 20 }).plan, createProceduralTerrainLayout(seed, { version: 19 }).plan);
  for (const seed of [0, 2, 8]) {
    const { project } = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed, version: 20 });
    const d = project.metadata.design_rationale.spatial_design;
    assert.equal(d.variation.version, 20); assert.ok(d.terrain_gardens.models > 0);
    assert.deepEqual(project.objects.filter(o => !garden(o) && !screen(o)), read(`normal-${seed}.json`).objects.filter(o => !garden(o) && !screen(o)));
    const r = recheckSpatialStage(project.objects, d); assert.ok(r.passed, r.issues.join('\n'));
    assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, project.objects);
    fs.writeFileSync(`output/family-gardens-normal-${seed}.json`, JSON.stringify(project));
  }
});
test('manual identifiers survive and reserve their occupied space during garden replacement', () => {
  const base = makeStage(read('normal-8.json')), snapshot = structuredClone(base);
  const first = placeTerrainGardenClusters(base), model = first.objects.find(garden);
  const manual = { id: model.id, name: '手動の物体', role: 'wall', type: 'box', variant: 1, material: 1, color: '#aabbcc',
    pos: [...model.pos], size: [...model.size], rot: [...model.rot] };
  const next = placeTerrainGardenClusters({ ...base, objects: [...base.objects, manual] });
  assert.deepEqual(next.objects.find(o => o.id === manual.id), manual);
  assert.equal(next.objects.filter(o => o.id === manual.id).length, 1);
  assert.ok(next.gardenClusters.checks.every(c => c.id !== manual.id));
  assert.deepEqual(base, snapshot);
});
