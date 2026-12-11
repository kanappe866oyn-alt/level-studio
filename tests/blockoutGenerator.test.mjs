import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBlockout, DEFAULT_BLOCKOUT_PLAN, validateBlockoutPlan, generatePlannedBlockout } from '../src/core/blockoutGenerator.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('all layouts and dimension extremes retain access to every high area', () => {
  for (const layout of ['west-high', 'east-high', 'both-high']) for (const elevation of [2.8, 4]) for (const laneWidth of [3, 5]) {
    const stage = buildBlockout({ ...DEFAULT_BLOCKOUT_PLAN, layout, elevation, laneWidth });
    const report = analyzeWalkability(stage.objects);
    assert.equal(report.status, 'checked', JSON.stringify(report));
    assert.deepEqual(report.issues, []);
    assert.equal(report.reachable.length, layout === 'both-high' ? 5 : 3);
    assert.deepEqual(validateProjectImport({ objects: stage.objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, stage.objects);
  }
});

test('player ascends a high route, crosses it, descends and walks under it', () => {
  const world = createSpatialWorld(buildBlockout().objects);
  let state = { x: 0, y: 0, z: 14, vy: 0 };
  const move = (dx, dz, count) => { for (let i = 0; i < count; i++) state = advanceWalker(world, state, dx, dz, 0.01); };
  move(-0.05, 0, 320);
  assert.ok(Math.abs(state.y - 3.28) < 0.01, JSON.stringify(state));
  move(0, -0.05, 560);
  assert.ok(Math.abs(state.z + 14) < 0.01, JSON.stringify(state));
  move(0.05, 0, 320);
  assert.ok(Math.abs(state.x) < 0.01 && Math.abs(state.y - 0.08) < 0.01, JSON.stringify(state));
  state = { x: -16, y: 0, z: 0, vy: 0 };
  move(0, 0.05, 60);
  assert.ok(Math.abs(state.z - 3) < 0.01 && Math.abs(state.y) < 0.01, JSON.stringify(state));
});

test('connection graph survives removal of any one route edge', () => {
  const stage = buildBlockout();
  for (const removed of stage.connections) {
    const seen = new Set(['entry']);
    for (let i = 0; i < stage.areas.length; i++) for (const edge of stage.connections.filter(c => c !== removed)) {
      if (seen.has(edge.from)) seen.add(edge.to);
      if (seen.has(edge.to)) seen.add(edge.from);
    }
    assert.equal(seen.size, stage.areas.length);
  }
  assert.deepEqual(stage, buildBlockout());
});

test('invalid plans and unsupported modes fail; orchestration repairs and cancels', async () => {
  for (const patch of [{ elevation: 1 }, { elevation: NaN }, { layout: 'random' }, { laneWidth: 0 }, { courtyard: 'yes' }, { intent: '' }]) assert.throws(() => validateBlockoutPlan({ ...DEFAULT_BLOCKOUT_PLAN, ...patch }));
  assert.throws(() => buildBlockout(DEFAULT_BLOCKOUT_PLAN, 'combat'));
  let calls = 0;
  const stage = await generatePlannedBlockout({ prompt: '立体マップ', mode: 'free', signal: new AbortController().signal,
    requestPlan: async () => ({ ...DEFAULT_BLOCKOUT_PLAN, elevation: ++calls === 1 ? 1 : 3.2 }),
    validateStage: objects => analyzeWalkability(objects).issues,
  });
  assert.equal(calls, 2); assert.equal(stage.areas.length, 7);
  const controller = new AbortController();
  await assert.rejects(generatePlannedBlockout({ prompt: '', mode: 'free', signal: controller.signal,
    requestPlan: async () => { controller.abort(); return DEFAULT_BLOCKOUT_PLAN; },
    validateStage: () => assert.fail('cancelled stage must not be validated'),
  }), { name: 'AbortError' });
});
