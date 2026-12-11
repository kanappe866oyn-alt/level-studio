import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeTerrainLongSightScreens } from '../src/core/terrainLongSightScreens.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { createSpatialWorld, localXZ, worldXZ } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const p = JSON.parse(readFileSync(fixture('output/terrace-sights-browser.json')));
const makeStage = () => {
  const d = structuredClone(p.metadata.design_rationale); d.spatial_design.variation.version = 18;
  return { objects: structuredClone(p.objects), plan: d.spatial_design.plan,
    areas: d.spatial_design.plan.areas.map(a => ({ ...a, x: a.gx * 16, z: a.gz * 16, y: a.level * 4 })), design_rationale: d };
};
test('long sight screens retain every existing object, fit the source curbs and preserve edge walking and saved dimensions', () => {
  const before = makeStage(), snapshot = structuredClone(before), next = placeTerrainLongSightScreens(before);
  assert.deepEqual(before, snapshot);
  assert.deepEqual(next.objects.slice(0, before.objects.length), before.objects);
  const record = next.design_rationale.spatial_design.long_sight_screens;
  assert.equal(record.beforeLongRays, 187); assert.equal(record.afterLongRays, 142); assert.equal(record.groups.length, 6);
  const oldWorld = createSpatialWorld(before.objects), world = createSpatialWorld(next.objects);
  let standingChecks = 0;
  for (const group of record.groups) {
    const source = before.objects.find(o => o.id === group.source), along = source.size[0] >= source.size[2] ? 0 : 2;
    const normal = along === 0 ? 2 : 0;
    for (const part of next.objects.filter(o => o.id.startsWith(`${group.id}_`))) {
      for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) {
        const [x, z] = worldXZ(part, part.size[0] * dx, part.size[2] * dz), [lx, lz] = localXZ(source, x, z);
        assert.ok(Math.abs(lx) <= source.size[0] / 2 + 1e-8); assert.ok(Math.abs(lz) <= source.size[2] / 2 + 1e-8);
      }
    }
    for (const offset of [-0.25, 0, 0.25]) for (const side of [-1, 1]) {
      const local = [0, 0, 0]; local[along] = source.size[along] * offset; local[normal] = side * 0.6;
      const [x, z] = worldXZ(source, local[0], local[2]), y = source.pos[1] - source.size[1] / 2;
      if (Math.abs(oldWorld.floor(x, z, y) - y) > 0.05 || oldWorld.blocked(x, z, y)) continue;
      assert.equal(world.blocked(x, z, y), false); standingChecks++;
    }
  }
  assert.ok(standingChecks >= 6);
  const screenDimensions = objects => objects.filter(o => o.id.startsWith('sp_long_screen_')).map(({ id, pos, size, rot, spatialAppearance, color }) => ({ id, pos, size, rot, spatialAppearance, color }));
  assert.deepEqual(screenDimensions(validateObjects(next.objects)), screenDimensions(next.objects));
  assert.deepEqual(placeTerrainLongSightScreens(next).objects, next.objects);
});

test('normal generation in four orientations reduces long rays and retains authored sights, all entrances and full-width portals', () => {
  const rotations = new Set();
  for (const seed of [1, 4, 7, 22]) {
    const project = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor' }, { seed }).project;
    const d = project.metadata.design_rationale.spatial_design, record = d.long_sight_screens;
    rotations.add(d.variation.rotation);
    assert.ok(record.groups.length > 0 && record.groups.length <= 6);
    assert.ok(record.afterLongRays < record.beforeLongRays);
    const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, project.objects);
    const report = recheckSpatialStage(imported.objects, d);
    assert.ok(report.passed, `${seed}: ${report.issues.join('\n')}`); assert.equal(report.routes, 3);
    assert.ok(report.sightlines.every(s => s.passed));
    assert.equal(report.terrainJoins.walking.passedDirections, d.plan.connections.length * 12);
    assert.ok(report.buildingApproaches.every(b => b.passed));
  }
  assert.equal(rotations.size, 4);
});

test('legacy and other families are unchanged; manual identifiers and another deck reserve their space', () => {
  for (let seed = 0; seed < 96; seed++) assert.deepEqual(createProceduralTerrainLayout(seed, { version: 18 }).plan, createProceduralTerrainLayout(seed, { version: 17 }).plan);
  for (const variation of [{ version: 17, family: 'terraces' }, { version: 18, family: 'market' }, { version: 19, family: 'custom' }]) {
    const stage = makeStage(); stage.design_rationale.spatial_design.variation = variation;
    assert.equal(placeTerrainLongSightScreens(stage), stage);
  }
  const base = makeStage(), next = placeTerrainLongSightScreens(base), record = next.design_rationale.spatial_design.long_sight_screens;
  const id = record.groups[0].id, panel = next.objects.find(o => o.id === `${id}_panel`);
  const manual = { ...panel, spatialAppearance: undefined };
  const protectedStage = placeTerrainLongSightScreens({ ...base, objects: [...base.objects, manual] });
  assert.deepEqual(protectedStage.objects.find(o => o.id === panel.id), manual);
  assert.ok(!protectedStage.design_rationale.spatial_design.long_sight_screens.groups.some(g => g.id === id));
  const deck = { id: 'other-deck', role: 'bridge', type: 'box', pos: [...panel.pos], size: [3, 0.2, 3], rot: [0, 0, 0], variant: 1 };
  deck.pos[1] -= 0.3;
  const guarded = placeTerrainLongSightScreens({ ...base, objects: [...base.objects, deck] });
  assert.ok(!guarded.design_rationale.spatial_design.long_sight_screens.groups.some(g => g.id === id));
});
