import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const project = JSON.parse(fs.readFileSync('output/terrace-spaces-browser.json'));
const design = project.metadata.design_rationale.spatial_design;
assert.equal(design.variation.version, 16);
assert.equal(design.variation.seed, 43);
const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
assert.deepEqual(imported.objects, project.objects);
const generated = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed: 43, version: 16 }).project;
const stripDetection = objects => objects.map(({ detectedColorCount: _detected, ...o }) => o);
let maxNumericDifference = 0;
const compare = (actual, expected, label) => {
  if (typeof actual === 'number' && typeof expected === 'number') {
    const delta = Math.abs(actual - expected); maxNumericDifference = Math.max(maxNumericDifference, delta);
    assert.ok(delta <= 1e-9, `${label}: ${actual} != ${expected}`); return;
  }
  if (actual && expected && typeof actual === 'object' && typeof expected === 'object') {
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), label);
    for (const key of Object.keys(actual)) compare(actual[key], expected[key], `${label}.${key}`);
  } else assert.equal(actual, expected, label);
};
compare(stripDetection(project.objects), stripDetection(generated.objects), 'objects');
const previous = JSON.parse(fs.readFileSync('output/terrace-rest-browser.json'));
const old = previous.metadata.design_rationale.spatial_design.plan;
const pavedArea = (p, id) => p.objects.filter(o => [`sp_area_${id}`, `sp_area_${id}_floor_north`, `sp_area_${id}_floor_south`].includes(o.id)).reduce((n, o) => n + o.size[0] * o.size[2], 0);
const areas = ['market', 'garden', 'destination', 'landing', 'south_west', 'south_east'].map(id => {
  const a = design.plan.areas.find(a => a.id === id), before = old.areas.find(a => a.id === id);
  assert.equal(a.level, before.level);
  return { id, previous: [before.width, before.depth], current: [a.width, a.depth], elevation: a.level * 4,
    ...(['market', 'garden'].includes(id) ? { previousPavingSquareMetres: pavedArea(previous, id), pavingSquareMetres: pavedArea(project, id) } : {}) };
});
const report = recheckSpatialStage(imported.objects, design);
assert.ok(report.passed, report.issues.join('\n')); assert.equal(report.routes, 3);
assert.equal(report.terrainJoins.walking.passedDirections, 192);
assert.equal(report.buildingApproaches.filter(b => b.passed).length, 10);
const result = { date: '2026-10-18', version: 16, seed: 43, objects: project.objects.length,
  areas, shelters: design.plaza_furniture.groups.filter(g => g.rest),
  gardens: design.terrain_gardens.models, reproducedFromSeed: true, numericTolerance: 1e-9, maxNumericDifference, excludedComparisonProperty: 'detectedColorCount',
  providerRequests: 0, recheck: report };
fs.writeFileSync('output/terrace-spaces-summary.json', JSON.stringify(result, null, 2));
console.log(`${project.objects.length} objects reproduced; court paving ${areas[0].previousPavingSquareMetres}→${areas[0].pavingSquareMetres} m²; 3 routes / 10 entrances / 192 portal directions passed`);
