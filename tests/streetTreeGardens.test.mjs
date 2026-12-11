import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placeStreetTreeGardens, isStreetTreeGarden } from '../src/core/streetTreeGardens.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { surfaceTop, regroundTerrainObjects } from '../src/core/spatialGeometry.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const read = name => JSON.parse(fs.readFileSync(fixture(`output/${name}.json`)));
const stageFrom = project => {
  const rationale = structuredClone(project.metadata.design_rationale), plan = rationale.spatial_design.plan;
  rationale.spatial_design.variation.version = 36;
  return { objects: project.objects, design_rationale: rationale, plan, connections: plan.connections,
    areas: plan.areas.map(a => ({ ...a, x: a.gx * 16, z: a.gz * 16, y: a.level * 4 })) };
};
const floor = { id: 'sp_area_court', role: 'landform', type: 'box', pos: [0, -0.5, 0], size: [40, 1, 40], rot: [0, 0, 0],
  terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0 } };
const simple = () => ({ objects: [floor], design_rationale: { spatial_design: { variation: { version: 36 } } },
  plan: { requirements: { sightlines: [] } }, connections: [],
  areas: [{ id: 'court', name: '中庭', kind: 'courtyard', enclosure: 'open', level: 0, x: 0, y: 0, z: 0, width: 40, depth: 40 }] });

test('garden assemblies stay grounded, retain native proportions and follow their soil when edited', () => {
  const base = simple(), next = placeStreetTreeGardens(base);
  assert.deepEqual(base.objects, [floor]);
  assert.equal(next.design_rationale.spatial_design.street_tree_gardens.groups.length, 2);
  assert.deepEqual(placeStreetTreeGardens(next), next);
  for (const tree of next.objects.filter(o => o.role === 'tree')) {
    const soil = next.objects.find(o => o.id === tree.modelGrounding.surfaceId), ref = getModelDefault('tree', tree.variant);
    const ratios = tree.size.map((n, i) => n / ref.size[i]);
    assert.ok(Math.max(...ratios) - Math.min(...ratios) < 1e-10);
    assert.ok(Math.abs(tree.pos[1] - tree.size[1] / 2 - surfaceTop(soil, tree.pos[0], tree.pos[2]) + 0.04) < 1e-9);
    const raised = { ...soil, pos: [soil.pos[0], soil.pos[1] + 0.3, soil.pos[2]] };
    const moved = regroundTerrainObjects(next.objects.map(o => o.id === soil.id ? raised : o), soil, raised, ASSETS.SEMANTIC_PREFABS);
    assert.ok(Math.abs(moved.find(o => o.id === tree.id).pos[1] - tree.pos[1] - 0.3) < 1e-9);
  }
});

test('upper floor solids and their standing space reject complete gardens rather than cutting off tree crowns', () => {
  const base = simple(), upper = { id: 'manual_upper_floor', role: 'bridge', type: 'box', pos: [0, 2.1, 0], size: [40, 0.3, 40], rot: [0, 0, 0] };
  const next = placeStreetTreeGardens({ ...base, objects: [...base.objects, upper] });
  assert.equal(next.objects.filter(isStreetTreeGarden).length, 0);
  assert.ok(next.design_rationale.spatial_design.street_tree_gardens.rejected.overlap > 0);
  assert.deepEqual(next.objects.find(o => o.id === upper.id), upper);
});

test('narrow courts and old generation rules retain their original geometry', () => {
  const base = simple(); base.areas[0].width = 10;
  assert.deepEqual(placeStreetTreeGardens(base).objects, base.objects);
  const old = simple(); old.design_rationale.spatial_design.variation.version = 35;
  assert.equal(placeStreetTreeGardens(old), old);
});

test('four finished families preserve all prior objects, walking directions, entrances and authored views through import', () => {
  const oldMatrix = read('mountain-settlement-matrix'), rows = [];
  for (const seed of [0, 1, 2, 8]) {
    const before = read(`mountain-settlement-normal-${seed}`), stage = stageFrom(before), next = placeStreetTreeGardens(stage);
    assert.deepEqual(next.objects.filter(o => !isStreetTreeGarden(o)), before.objects);
    assert.equal(new Set(next.objects.map(o => o.id)).size, next.objects.length);
    const project = { ...before, objects: next.objects, metadata: { ...before.metadata, design_rationale: next.design_rationale } };
    const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    const actual = recheckSpatialStage(imported.objects, next.design_rationale.spatial_design);
    assert.ok(actual.passed, actual.issues.join('\n'));
    assert.deepEqual(actual.sightlines.map(s => s.visibleSamples), before.metadata.design_rationale.spatial_design.validation.sightlines.map(s => s.visibleSamples));
    const previous = oldMatrix.rows.find(r => r.seed === seed);
    assert.equal(actual.terrainJoins.walking.passedDirections, previous.directions);
    assert.equal(actual.buildingApproaches.filter(b => b.passed).length, previous.entrances);
    const gardens = next.design_rationale.spatial_design.street_tree_gardens;
    assert.equal(gardens.groups.length, seed === 1 ? 0 : 2);
    assert.equal(gardens.addedObjects, gardens.groups.length * 10);
    rows.push({ seed, objects: next.objects.length, gardens: gardens.groups.length, directions: previous.directions, entrances: previous.entrances });
    fs.writeFileSync(`output/street-trees-finished-${seed}.json`, JSON.stringify(project));
  }
  fs.writeFileSync('output/street-trees-matrix.json', JSON.stringify({ passed: true, rule: 36, rows }, null, 2));
});

test('normal worker generation applies the finishing pass, while saved rule 35 replays its existing stage', () => {
  const scene = { id: 'spatial-varied', mode: 'free', theme: 'harbor' };
  const current = createSampleProject(scene, { seed: 8, version: 36 }).project;
  const expected = read('street-trees-finished-8');
  assert.deepEqual(current.objects, expected.objects);
  fs.writeFileSync('output/street-trees-normal-8.json', JSON.stringify(current));
  assert.deepEqual(createSampleProject(scene, { seed: 8, version: 35 }).project.objects, read('mountain-settlement-normal-8').objects);
});
