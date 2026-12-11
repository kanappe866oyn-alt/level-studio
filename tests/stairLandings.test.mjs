import test from 'node:test';
import assert from 'node:assert/strict';
import { planStairLandings, stairAttachment } from '../src/core/stairLandings.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { inspectTerrainRoutes } from '../src/core/terrainRouteInspection.js';
import { surfaceTop, createSpatialWorld, worldXZ } from '../src/core/spatialGeometry.js';

const box = (id, role, pos, size, extra = {}) => ({ id, role, type: 'box', pos, size, rot: [0, 0, 0], variant: 1, ...extra });
const cliffStage = (over = {}) => ({
  objects: [box('ground', 'ground', [0, -.5, 0], [64, 1, 64]), box('top', 'platform', [0, 6, -16], [40, .5, 24], { supportId: '__generated_terrain' }), box('stair', 'climb', [0, 3, -4], [4, 6, 8])],
  terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [{ radius: 12, points: [{ x: -32, z: -16, rise: 6 }, { x: 0, z: -16, rise: 6 }, { x: 32, z: -16, rise: 6 }] }],
    pads: [{ x: 0, z: -16, width: 36, depth: 20, height: 6 }], paths: [{ width: 4, points: [{ x: 0, z: 16, height: 0 }, { x: 0, z: -4, height: 0 }] }], ...over },
});
const assemble = draft => { const raw = compileTerrainDesign(structuredClone(draft)); const out = assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {}); return { raw, out, objects: validateObjects(out.objects) }; };

test('a stair with no floors named gets the platform it meets and the terrain below, a landing, and a road that ends on the landing', () => {
  const draft = cliffStage(), plan = planStairLandings(draft, { requirements: [] });
  const stair = plan.draft.objects.find(o => o.id === 'stair');
  assert.equal(stair.stairTo, 'top'); assert.equal(stair.stairFrom, '__generated_terrain');
  assert.deepEqual(plan.changes.map(c => c.kind), ['stairFloorsNamed', 'stairLandingAdded', 'roadEndMovedToStairLanding']);
  const road = plan.changes.find(c => c.kind === 'roadEndMovedToStairLanding');
  assert.equal(road.before.at(-1).z, -4); assert.ok(road.after.at(-1).z > 0);
  assert.equal(plan.draft.terrainDesign.paths[0].width, 4);
  assert.equal(draft.objects.find(o => o.id === 'stair').stairTo, undefined, 'the input is not changed');
});

test('the planned stair joins both floors and can be walked up and down, with no road or object in the way', () => {
  const { out, raw, objects } = assemble(planStairLandings(cliffStage(), { requirements: [] }).draft);
  assert.deepEqual(out.issues, []);
  const nav = inspectGeneratedNavigation(objects);
  assert.deepEqual(nav.issues, []);
  assert.deepEqual(inspectTerrainRoutes(objects, raw.terrainCompilation).issues, []);
  const stair = objects.find(o => o.id === 'stair'), terrain = objects.find(o => o.id === '__generated_terrain'), top = objects.find(o => o.id === 'top');
  const [fx, fz] = worldXZ(stair, 0, -(stair.size[2] / 2 + .38)), [ux, uz] = worldXZ(stair, 0, stair.size[2] / 2 + .38);
  assert.ok(Math.abs(surfaceTop(terrain, fx, fz) - (stair.pos[1] - stair.size[1] / 2)) <= .12, 'the foot is on flat ground');
  assert.ok(Math.abs(surfaceTop(top, ux, uz) - (stair.pos[1] + stair.size[1] / 2)) <= .12, 'the top meets the platform');
  assert.ok(!createSpatialWorld(objects).blocked(fx, fz, surfaceTop(terrain, fx, fz)));
});

test('what the plan may not guess it leaves alone: two equally near platforms, a fixed road, a plaza in the way', () => {
  const two = cliffStage(); two.objects.push(box('other', 'platform', [0, 6, -16.5], [40, .5, 24], { supportId: '__generated_terrain' }));
  assert.deepEqual(planStairLandings(two, { requirements: [] }).changes, []);
  const fixed = planStairLandings(cliffStage(), { requirements: [{ kind: 'height', role: 'path' }] });
  assert.equal(fixed.draft.terrainDesign.paths[0].points.at(-1).z, -4, 'a road whose height the user fixed is not shortened');
  const named = cliffStage(); named.objects[2].stairFrom = 'ground'; named.objects[2].stairTo = 'top';
  assert.deepEqual(planStairLandings(named, { requirements: [] }).changes, []);
  const blocked = cliffStage({ pads: [{ x: 0, z: -16, width: 36, depth: 20, height: 6 }, { x: 0, z: 9, width: 20, depth: 10, height: 2 }] });
  assert.ok(!planStairLandings(blocked, { requirements: [] }).changes.some(c => c.kind === 'stairLandingAdded'));
});

test('an existing plaza that is already flat at the foot is used instead of adding a landing', () => {
  const draft = cliffStage({ pads: [{ x: 0, z: -16, width: 36, depth: 20, height: 6 }, { x: 0, z: 8, width: 20, depth: 12, height: 0 }] });
  const plan = planStairLandings(draft, { requirements: [] });
  assert.ok(plan.changes.some(c => c.kind === 'stairFloorsNamed'));
  assert.ok(!plan.changes.some(c => c.kind === 'stairLandingAdded'));
});

test('the attachment matches the assembly: the foot the plan assumed is where the assembly puts the stair', () => {
  const planned = planStairLandings(cliffStage(), { requirements: [] }).draft;
  const attach = stairAttachment(planned.objects.find(o => o.id === 'stair'), planned.objects.find(o => o.id === 'top'));
  const { objects } = assemble(planned), stair = objects.find(o => o.id === 'stair');
  const [x, z] = worldXZ(stair, 0, stair.size[2] / 2);
  assert.ok(Math.hypot(x - attach.edge[0], z - attach.edge[1]) < .05);
});

test('a platform resting on the terrain is seated before the stair is fitted, so the stair top meets the platform top', () => {
  const { objects } = assemble(planStairLandings(cliffStage(), { requirements: [] }).draft);
  const stair = objects.find(o => o.id === 'stair'), top = objects.find(o => o.id === 'top');
  assert.ok(Math.abs(stair.pos[1] + stair.size[1] / 2 - (top.pos[1] + top.size[1] / 2)) <= .12);
});

test('a walker really climbs the planned stair from the landing to the platform and comes back down', async () => {
  const { advanceWalker } = await import('../src/core/walkingPhysics.js');
  const { objects } = assemble(planStairLandings(cliffStage(), { requirements: [] }).draft);
  const stair = objects.find(o => o.id === 'stair'), terrain = objects.find(o => o.id === '__generated_terrain'), top = objects.find(o => o.id === 'top');
  const world = createSpatialWorld(objects), L = stair.size[2];
  const at = s => worldXZ(stair, 0, s * L / 2); // s = -1 foot end, +1 top end
  const walk = (from, to, state) => {
    const [x0, z0] = at(from), [x1, z1] = at(to), n = 600;
    for (let i = 0; i < n; i++) state = advanceWalker(world, state, (x1 - x0) / n, (z1 - z0) / n, .016);
    return state;
  };
  const [sx, sz] = at(-1.4);
  let state = { x: sx, z: sz, y: surfaceTop(terrain, sx, sz), vy: 0 };
  state = walk(-1.4, 1.6, state);
  assert.ok(Math.abs(state.y - surfaceTop(top, state.x, state.z)) < .25, `reached the platform (y=${state.y})`);
  state = walk(1.6, -1.4, state);
  assert.ok(Math.abs(state.y - surfaceTop(terrain, state.x, state.z)) < .25, `came back to the landing (y=${state.y})`);
});
