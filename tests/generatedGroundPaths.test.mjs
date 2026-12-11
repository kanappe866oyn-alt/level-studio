import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileGeneratedGroundPaths, groundLevelStreetPaths, inspectGroundStreetPlacement } from '../src/core/generatedGroundPaths.js';
import { inspectRequirements } from '../src/core/generationFidelity.js';
import { inspectRequestedFrontages } from '../src/core/requestedFrontages.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { inspectTerrainRoutes } from '../src/core/terrainRouteInspection.js';
import { validateObjects } from '../src/core/rules.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
const brief = { requirements: [{ kind: 'count', role: 'path', value: 1 }] };
test('flat AI-authored paving boxes become real floor geometry with the same dimensions; spline and thick paths stay intact', () => {
  const draft = input('path'); draft.terrainDesign.enabled = false; draft.objects[1].surface = 'paving';
  const compiled = compileGeneratedGroundPaths(draft, brief);
  assert.equal(compiled.draft.objects[1].role, 'corridor');
  assert.deepEqual(compiled.draft.objects[1].size, draft.objects[1].size);
  assert.deepEqual(compiled.draft.objects[1].pos, draft.objects[1].pos);
  assert.equal(draft.objects[1].role, 'path');
  for (const extra of [{ points: [[0, 0, 0], [0, 0, 10]] }, { type: 'spline' }, { size: [4, 2, 24] }]) {
    const other = structuredClone(draft); Object.assign(other.objects[1], extra);
    assert.equal(compileGeneratedGroundPaths(other, brief).changes.length, 0);
  }
});
test('slightly raised paving within walking step height counts as a road and its ends can be crossed both ways; buried paving does not', () => {
  for (const [height, thickness] of [[.04, .1], [.27, .3]]) {
    const draft = input('corridor'); draft.terrainDesign.enabled = false;
    draft.objects[1].size[1] = thickness; draft.objects[1].pos[1] = height - thickness / 2;
    const objects = validateObjects(draft.objects), world = createSpatialWorld(objects);
    assert.equal(groundLevelStreetPaths(objects).length, 1);
    assert.deepEqual(inspectGroundStreetPlacement(objects), []);
    for (const direction of [-1, 1]) {
      let state = { x: 0, y: 0, z: -13 * direction, vy: 0 };
      for (let n = 0; n < 520; n++) state = advanceWalker(world, state, 0, .05 * direction, .016);
      assert.ok(Math.abs(state.z - 13 * direction) < .1);
      assert.ok(Math.abs(state.y) < .1);
    }
  }
  const buried = input('corridor'); buried.terrainDesign.enabled = false; buried.objects[1].pos[1] = -.2;
  assert.equal(groundLevelStreetPaths(validateObjects(buried.objects)).length, 0);
  assert.equal(inspectGroundStreetPlacement(validateObjects(buried.objects)).length, 1);
  const floating = input('corridor'); floating.objects[1].pos[1] = .25;
  assert.equal(groundLevelStreetPaths(validateObjects(floating.objects)).length, 0);
  assert.match(inspectGroundStreetPlacement(validateObjects(floating.objects))[0], /下面に隙間/);
});
test('flat paving is a real street without adding terrain; upper corridors are not', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const draft = input('corridor', yaw); draft.terrainDesign.enabled = false;
    const objects = validateObjects(draft.objects);
    const checks = inspectRequirements(objects, { requirements: [{ kind: 'count', role: 'path', value: 1, comparison: 'exact' }, { kind: 'width', role: 'path', value: 4, comparison: 'exact' }] });
    assert.ok(checks.every(c => c.passed));
    assert.equal(groundLevelStreetPaths(objects).length, 1);
    const building = { id: 'b', role: 'building', variant: 4, pos: [10 * Math.cos(yaw), 4.7, -10 * Math.sin(yaw)], rot: [0, yaw - Math.PI / 2, 0] };
    assert.deepEqual(inspectRequestedFrontages([...objects, building], null, '正面を通りに向ける。').issues, []);
    const raised = structuredClone(objects); raised[1].pos[1] = 4;
    assert.equal(groundLevelStreetPaths(raised).length, 0);
    assert.equal(inspectRequirements(raised, { requirements: [{ kind: 'count', role: 'path', value: 1, comparison: 'exact' }] })[0].passed, false);
  }
});
function input(role, yaw = 0) {
  return { objects: [{ id: 'g', role: 'ground', type: 'box', pos: [0, -.5, 0], size: [64, 1, 64], rot: [0, 0, 0] },
    { id: 'street', name: '歩行用の通り', role, type: 'box', pos: [0, .04, 0], size: [4, .04, 24], rot: [0, yaw, 0], surfaceY: .06, color: '#999999' }],
    terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [{ x: 20, z: 20, radius: 8, rise: 3 }], ridges: [], pads: [], paths: [] } };
}
test('AI street boxes retain dimensions, direction, paving and IDs while becoming real walkable terrain paths', () => {
  for (const role of ['path', 'corridor']) for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const draft = input(role, yaw), before = structuredClone(draft), result = compileGeneratedGroundPaths(draft, brief);
    assert.deepEqual(draft, before); assert.equal(result.changes.length, 1);
    assert.equal(result.draft.terrainDesign.paths[0].width, 4);
    assert.equal(result.draft.objects[1].id, 'street'); assert.equal(result.draft.objects[1].role, 'corridor');
    assert.deepEqual(result.draft.objects[1].size, [4, .04, 24]);
    assert.equal(result.draft.objects[1].color, '#999999');
    const built = compileTerrainDesign(result.draft);
    assert.deepEqual(inspectTerrainRoutes(validateObjects(built.objects), built.terrainCompilation).issues, []);
    assert.equal(compileGeneratedGroundPaths(result.draft, brief).changes.length, 0);
  }
});
test('elevated routes, non-street corridors, solid boxes and explicit path designs are not reinterpreted', () => {
  const raised = input('corridor'); raised.objects[1].surfaceY = 4;
  assert.equal(compileGeneratedGroundPaths(raised, brief).changes.length, 0);
  const bridge = input('corridor'); bridge.objects[1].supportId = 'bridge';
  assert.equal(compileGeneratedGroundPaths(bridge, brief).changes.length, 0);
  const room = input('corridor'); room.objects[1].name = '回廊'; room.objects[1].id = 'gallery';
  assert.equal(compileGeneratedGroundPaths(room, brief).changes.length, 0);
  const thick = input('path'); thick.objects[1].size[1] = 2;
  assert.equal(compileGeneratedGroundPaths(thick, brief).changes.length, 0);
  assert.equal(compileGeneratedGroundPaths(input('corridor'), {}).changes.length, 0);
});
