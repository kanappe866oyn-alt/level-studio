import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { finishTerrainDistrictColors } from '../src/core/terrainDistrictColors.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const root = fixture('output/all-family-screens');
const geometry = objects => objects.map(({ color: _a, color2: _b, color3: _c, detectedColorCount: _d, ...o }) => o);
const stageFor = p => {
  const d = structuredClone(p.metadata.design_rationale); d.spatial_design.variation.version = 21;
  const plan = d.spatial_design.plan;
  return { objects: structuredClone(p.objects), plan, design_rationale: d,
    areas: plan.areas.map(a => ({ ...a, x: a.gx * 16, y: a.level * 4, z: a.gz * 16 })) };
};
test('all four families and orientations retain exact geometry while route colours and native building paint survive import', () => {
  const files = fs.readdirSync(root).filter(f => /^(market|terraces|bridge|cloister)-\d+\.json$/.test(f));
  assert.equal(files.length, 16); const rows = [];
  for (const file of files) {
    const p = JSON.parse(fs.readFileSync(`${root}/${file}`)), stage = stageFor(p), snapshot = structuredClone(stage);
    const result = finishTerrainDistrictColors(stage);
    assert.deepEqual(stage, snapshot); assert.deepEqual(geometry(result.objects), geometry(stage.objects));
    const record = result.design_rationale.spatial_design.terrain_wayfinding;
    assert.equal(record.districts.length, 3); assert.ok(record.districts.every(d => d.paintedObjects > 0), file);
    for (const o of stage.objects.filter(o => o.modelGrounding || o.spatialAppearance?.category === 'support')) assert.deepEqual(result.objects.find(n => n.id === o.id), o);
    const project = { ...p, objects: result.objects, metadata: { ...p.metadata, design_rationale: result.design_rationale } };
    assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, project.objects);
    // The two side corridors must be distinguishable even at equal height.
    if (file.startsWith('cloister')) {
      const west = result.objects.find(o => o.id === 'sp_area_west_lane'), east = result.objects.find(o => o.id === 'sp_area_east_lane');
      assert.equal(west.pos[1], east.pos[1]); assert.notEqual(west.color, east.color);
      assert.equal(west.terrainProfile.surfaceMaterial, east.terrainProfile.surfaceMaterial);
    }
    result.objects.find(o => o.role === 'landform').color = '#123456';
    assert.equal(finishTerrainDistrictColors(result), result, 'manual repaint remains authoritative');
    rows.push({ file, districts: record.districts.map(d => ({ label: d.label, paintedObjects: d.paintedObjects })) });
  }
  fs.writeFileSync('output/family-wayfinding-matrix.json', JSON.stringify({ passed: true, version: 21, rows }, null, 2));
});
test('normal generation paints all new families while preserving terrain, entrances, authored sights and complete portal walking', () => {
  for (let seed = 0; seed < 96; seed++) assert.deepEqual(createProceduralTerrainLayout(seed, { version: 21 }).plan, createProceduralTerrainLayout(seed, { version: 20 }).plan);
  for (const seed of [0, 2, 8]) {
    const before = JSON.parse(fs.readFileSync(fixture(`output/family-gardens-normal-${seed}.json`)));
    const { project } = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed, version: 21 });
    const d = project.metadata.design_rationale.spatial_design;
    assert.equal(d.variation.version, 21); assert.equal(d.terrain_wayfinding.districts.length, 3);
    assert.deepEqual(geometry(project.objects), geometry(before.objects));
    assert.ok(d.terrain_wayfinding.districts.every(d => d.paintedObjects > 0));
    const r = recheckSpatialStage(project.objects, d); assert.ok(r.passed, r.issues.join('\n'));
    assert.equal(r.terrainJoins.walking.passedDirections, d.plan.connections.length * 12);
    assert.ok(r.buildingApproaches.every(b => b.passed));
    assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, project.objects);
    fs.writeFileSync(`output/family-wayfinding-normal-${seed}.json`, JSON.stringify(project));
  }
});
test('legacy and unknown recipes remain unchanged and custom artwork is never recoloured', () => {
  const p = JSON.parse(fs.readFileSync(fixture('output/family-gardens-normal-8.json')));
  for (const variation of [{ version: 20, family: 'cloister' }, { version: 21, family: 'custom' }]) {
    const stage = stageFor(p); stage.design_rationale.spatial_design.variation = variation;
    assert.equal(finishTerrainDistrictColors(stage), stage);
  }
  const stage = stageFor(p), o = stage.objects.find(o => o.id === 'sp_area_court');
  const custom = { ...o, customModelUrl: 'blob:custom-art', color: '#ff00ff' };
  stage.objects = stage.objects.map(n => n === o ? custom : n);
  const next = finishTerrainDistrictColors(stage);
  assert.equal(next.objects.find(n => n.id === o.id), custom);
});
