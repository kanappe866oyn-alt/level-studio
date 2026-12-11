import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('version 16 resizes hillside footprints and mouths while retaining graph, route width, levels and legacy replay', () => {
  for (let seed = 0; seed < 96; seed++) {
    const old = createProceduralTerrainLayout(seed, { version: 15 }), next = createProceduralTerrainLayout(seed, { version: 16 });
    assert.deepEqual(next.variation, { ...old.variation, version: 16 });
    assert.deepEqual(validateSpatialPlan(next.plan), next.plan);
    if (next.variation.family !== 'terraces') { assert.deepEqual(next.plan, old.plan); continue; }
    assert.deepEqual(next.plan.connections.map(({ flare: _flare, ...c }) => c), old.plan.connections.map(({ flare: _flare, ...c }) => c));
    for (const [i, c] of next.plan.connections.entries()) if (c.flare !== old.plan.connections[i].flare) {
      assert.ok([c.from, c.to].includes('landing')); assert.equal(c.flare, 0.25);
    }
    assert.deepEqual(next.plan.buildings, old.plan.buildings);
    assert.deepEqual(next.plan.requirements, old.plan.requirements);
    assert.deepEqual(next.plan.areas.map(({ width: _w, depth: _d, ...a }) => a), old.plan.areas.map(({ width: _w, depth: _d, ...a }) => a));
    for (const id of ['market', 'garden']) {
      const a = next.plan.areas.find(a => a.id === id);
      assert.deepEqual([a.width, a.depth].sort((a, b) => a - b), [14, 16]);
    }
    for (const id of ['landing', 'south_west', 'south_east']) {
      const a = next.plan.areas.find(a => a.id === id); assert.deepEqual([a.width, a.depth], [8, 8]);
    }
    assert.deepEqual(createProceduralTerrainLayout(seed, { version: 15 }), old);
  }
  const saved = JSON.parse(readFileSync(fixture('output/terrace-rest-browser.json')));
  const design = saved.metadata.design_rationale.spatial_design;
  assert.equal(design.variation.version, 15);
  assert.deepEqual(createProceduralTerrainLayout(design.variation.seed, { version: 15 }).plan, design.plan);
});

test('four finished orientations preserve widened courts, all entrances and full controller portal widths after import', () => {
  const rotations = new Set();
  for (const seed of [1, 4, 7, 22]) {
    const p = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed, version: 16 }).project;
    const d = p.metadata.design_rationale.spatial_design, world = createSpatialWorld(p.objects);
    rotations.add(d.variation.rotation);
    for (const a of d.plan.areas) assert.ok(Math.abs(world.floor(a.gx * 16, a.gz * 16, a.level * 4) - a.level * 4) < 0.05, `${seed}:${a.id}`);
    for (const id of ['market', 'garden']) {
      const a = d.plan.areas.find(a => a.id === id), floor = p.objects.find(o => o.id === `sp_area_${id}`);
      assert.ok(floor.size[0] * floor.size[2] > 140, `${id} has actual expanded paving`);
      assert.equal(a.width * a.depth, 224);
    }
    const imported = validateProjectImport(JSON.parse(JSON.stringify(p)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, p.objects);
    const report = recheckSpatialStage(imported.objects, d);
    assert.ok(report.passed, report.issues.join('\n')); assert.equal(report.routes, 3);
    assert.equal(report.terrainJoins.walking.passedDirections, d.plan.connections.length * 12);
    assert.ok(report.buildingApproaches.every(b => b.passed));
    assert.equal(d.plaza_furniture.groups.filter(g => g.rest).length, 4);
    const broken = recheckSpatialStage(imported.objects.filter(o => o.id !== 'sp_area_market'), d);
    assert.equal(broken.passed, false, 'a visually absent court cannot pass by relying on the surrounding terrain');
  }
  assert.equal(rotations.size, 4);
});
