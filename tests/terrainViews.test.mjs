import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { terrainViews, terrainSightClear } from '../src/core/terrainViews.js';
import { raiseBuriedOnTerrain } from '../src/core/terrainSeating.js';
import { surfaceTop } from '../src/core/spatialGeometry.js';

// A generated hill with one road from the foot to a flat top where the windmill stands (a recorded stage).
const stage = JSON.parse(readFileSync(new URL('./fixtures/windmillHill.json', import.meta.url), 'utf8'));
const rationale = { terrain_compilation: stage.terrain_compilation };

test('a road gives entrance, rest and top views that stand on the terrain and see their target', () => {
  const views = terrainViews(stage.objects, rationale);
  assert.deepEqual(views.map(v => v.kind), ['entry', 'rest', 'vista']);
  const terrain = stage.objects.find(o => o.id === '__generated_terrain');
  for (const v of views) {
    assert.ok(Math.abs(v.feet[1] - surfaceTop(terrain, v.feet[0], v.feet[2])) < 1e-6, `${v.kind} stands on the terrain`);
    assert.ok(Math.abs(v.position[1] - v.feet[1] - 1.6) < .5, `${v.kind} is at eye height`);
    assert.ok(terrainSightClear(stage.objects, v.position, v.target), `${v.kind} sees its target`);
  }
  // The entrance is at the foot of the road (low), the top view near its end (high).
  assert.ok(views[0].feet[1] < views[2].feet[1] - 4);
});

test('no road, no terrain views', () => {
  assert.deepEqual(terrainViews(stage.objects, {}), []);
  assert.deepEqual(terrainViews(stage.objects.filter(o => o.id !== '__generated_terrain'), rationale), []);
});

test('a landmark buried in a raised pad is lifted to the surface; the rest is untouched', () => {
  const result = raiseBuriedOnTerrain(stage.objects);
  assert.equal(result.changes.length, 1);
  const windmill = result.objects.find(o => o.id === 'w1'), before = stage.objects.find(o => o.id === 'w1');
  const terrain = stage.objects.find(o => o.id === '__generated_terrain');
  assert.ok(Math.abs(windmill.pos[1] - windmill.size[1] / 2 - surfaceTop(terrain, windmill.pos[0], windmill.pos[2])) < .01);
  assert.deepEqual([windmill.pos[0], windmill.pos[2], windmill.size, windmill.rot], [before.pos[0], before.pos[2], before.size, before.rot]);
  assert.equal(raiseBuriedOnTerrain(result.objects).changes.length, 0, 'second pass changes nothing');
});

// ---- entrance view when no marked entrance sees the subject ----
import { presentationViews } from '../src/core/stagePresentation.js';
const box = (id, role, pos, size) => ({ id, name: id, role, type: 'box', variant: 0, material: 0, color: null, pos, size, rot: [0, 0, 0] });

test('a gate across the entrance does not leave the stage without an entrance view: the far end of the floor that sees the subject is used', () => {
  const objects = [
    box('ground', 'ground', [0, -.05, 0], [30, .1, 50]),
    box('stage', 'prop', [0, 1.5, 10], [3.4, 3, 4.5]),
    box('gate', 'prop', [0, 2, -22], [5, 4, .5]),
    box('lanterns', 'prop', [0, 1.3, -20.6], [4.5, 2.6, .5]),
  ];
  const [entry] = presentationViews(objects, { status: 'applied', focus: 'stage' }).filter(v => v.kind === 'entry');
  assert.ok(entry, 'an entrance view exists');
  assert.ok(entry.feet[2] < -10 && entry.feet[2] > -20, `in front of the gate (z=${entry.feet[2]})`);
  assert.deepEqual(entry.target.map(v => +v.toFixed(1)).slice(0, 1), [0]);
});

test('a lamp post right beside the line of sight rejects that viewpoint', () => {
  const objects = [
    box('ground', 'ground', [0, -.05, 0], [30, .1, 50]),
    box('stage', 'prop', [0, 1.5, 10], [3.4, 3, 4.5]),
    box('lamp', 'prop', [1.7, 1.75, -4], [.4, 3.5, .4]),
  ];
  for (const v of presentationViews(objects, { status: 'applied', focus: 'stage' })) {
    const fromX = v.position[0], fromZ = v.position[2];
    const across = (1.7 - fromX) * (v.target[2] - fromZ) - (-4 - fromZ) * (v.target[0] - fromX);
    const along = Math.hypot(v.target[0] - fromX, v.target[2] - fromZ);
    assert.ok(Math.abs(across) / along > .3 || Math.abs(fromZ - -4) > Math.abs(v.target[2] - fromZ), `${v.kind}: lamp is not on the view line`);
  }
});
