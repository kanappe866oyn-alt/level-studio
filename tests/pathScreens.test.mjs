import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { placePathScreens } from '../src/core/pathScreens.js';
import { getCollisionParts, regroundTerrainObjects } from '../src/core/spatialGeometry.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { validateObjects } from '../src/core/rules.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const screen = o => o.spatialAppearance?.moduleId?.startsWith('path_screen_');
const base = () => buildSpatialStage(createProceduralTerrainLayout(2, { version: 5 }).plan);

test('four orientations block the long centre eye ray inside existing boundary widths and retain full controller routes and authored sights', () => {
  for (const seed of [2, 5, 8, 11]) {
    const stage = buildSpatialStage(createProceduralTerrainLayout(seed, { version: 5 }).plan), finished = placePathScreens(stage);
    const groups = finished.design_rationale.spatial_design.path_screens.groups;
    assert.equal(groups.length, 1); assert.equal(groups[0].objects, 72);
    assert.ok(groups[0].afterVisibleSamples < groups[0].beforeVisibleSamples);
    assert.deepEqual(finished.objects.slice(0, stage.objects.length), stage.objects);
    for (const p of finished.objects.filter(screen)) {
      const sourceId = p.id.slice(p.spatialAppearance.moduleId.length + 1).replace(/_(panel|cap)$/, '');
      const wall = stage.objects.find(o => o.id === sourceId);
      assert.ok(wall); assert.deepEqual(p.rot, wall.rot);
      assert.equal(p.pos[0], wall.pos[0]); assert.equal(p.pos[2], wall.pos[2]);
      assert.ok(p.size[0] <= wall.size[0]); assert.equal(p.size[2], wall.size[2]);
    }
    const a = stage.areas.find(a => a.id === 'high_s'), b = stage.areas.find(a => a.id === 'high_n');
    const ray = [[a.x, a.y + 1.65, a.z], [b.x, b.y + 1.65, b.z]];
    assert.equal(stage.objects.flatMap(getCollisionParts).some(o => segmentHitsBox(...ray, o)), false);
    assert.equal(finished.objects.flatMap(getCollisionParts).some(o => segmentHitsBox(...ray, o)), true);
    assert.deepEqual(inspectConnectionWalking(finished), inspectConnectionWalking(stage));
    const report = inspectSpatialStage(finished);
    assert.deepEqual(report.issues, []); assert.deepEqual(report.sightlines, inspectSpatialStage(stage).sightlines);
    assert.equal(report.terrainJoins.walking.passedDirections, 168);
  }
});

test('screen panels retain authored heights through normalization and regrounding and repeated finishing is stable', () => {
  const stage = placePathScreens(base()), parts = stage.objects.filter(screen);
  const shape = ({ id, pos, size, rot, spatialAppearance, color }) => ({ id, pos, size, rot, spatialAppearance, color });
  assert.deepEqual(validateObjects(stage.objects).filter(screen).map(shape), parts.map(shape));
  assert.deepEqual(placePathScreens(stage).objects, stage.objects);
  const floor = stage.objects.find(o => o.id === 'sp_link_3');
  assert.deepEqual(regroundTerrainObjects(stage.objects, floor, { ...floor, pos: [floor.pos[0], floor.pos[1] + 0.2, floor.pos[2]] }, ASSETS.SEMANTIC_PREFABS).filter(screen), parts);
});

test('required clear views, another floor standing volume and manually retained identifiers reject complete screens', () => {
  const stage = base(), candidate = placePathScreens(stage), p = candidate.objects.find(screen);
  const sight = { ...stage, plan: { ...stage.plan, requirements: { ...stage.plan.requirements, sightlines: [{ from: 'high_s', to: 'high_n', relation: 'visible' }] } } };
  assert.equal(placePathScreens(sight).objects.filter(screen).length, 0);
  const floor = { id: 'upper_manual_floor', name: '別の階', role: 'bridge', pos: [p.pos[0], p.pos[1] - 0.1, p.pos[2]], size: [2, 0.2, 2], rot: p.rot };
  assert.equal(placePathScreens({ ...stage, objects: [...stage.objects, floor] }).objects.filter(screen).length, 0);
  const manual = { ...p, spatialAppearance: undefined };
  const protectedStage = placePathScreens({ ...stage, objects: [...stage.objects, manual] });
  assert.deepEqual(protectedStage.objects.find(o => o.id === p.id), manual);
  assert.equal(protectedStage.objects.filter(screen).length, 0);
});

test('saved version 3 plans remain unchanged and screen opt-in is optional and terrain-only', () => {
  const saved = JSON.parse(readFileSync(fixture('output/terrain-courts-browser.json')));
  const d = saved.metadata.design_rationale.spatial_design;
  const old = createProceduralTerrainLayout(d.variation.seed, { version: d.variation.version });
  assert.deepEqual(old.plan, d.plan); assert.equal(old.plan.pathScreens, undefined);
  const stage = buildSpatialStage(old.plan); assert.strictEqual(placePathScreens(stage), stage);
  assert.throws(() => validateSpatialPlan({ ...old.plan, pathScreens: 'true' }));
  assert.throws(() => validateSpatialPlan({ ...old.plan, foundation: undefined, pathScreens: true }));
});
