import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCity, DEFAULT_CITY_PLAN, validateCityPlan } from '../src/core/cityGenerator.js';
import { generatePlannedCity } from '../src/core/cityPlanning.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { boxesOverlap, createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('identical plans produce identical editable geometry and valid importable projects', () => {
  for (const mode of ['free', 'combat']) {
    const a = buildCity(DEFAULT_CITY_PLAN, mode), b = buildCity(DEFAULT_CITY_PLAN, mode);
    assert.deepEqual(a, b);
    assert.deepEqual(validateProjectImport({ objects: a.objects, metadata: { game_mode: mode, design_rationale: a.design_rationale } }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, a.objects);
    assert.equal(new Set(a.objects.map(o => o.id)).size, a.objects.length);
    for (const o of a.objects) assert.ok(ASSETS.MODE_CONFIG[mode].roles.includes(o.role));
  }
});

test('size, height and density extremes retain connected routes in both modes', () => {
  for (const mode of ['free', 'combat']) {
    for (const variation of [
      { width: 64, depth: 64, roadWidth: 8, elevation: 4, density: 'dense' },
      { width: 96, depth: 96, roadWidth: 4, elevation: 0, density: 'sparse' },
      { elevation: 0.1 }, { elevation: 2 }, { elevation: 2.6 },
    ]) {
      const stage = buildCity({ ...DEFAULT_CITY_PLAN, ...variation }, mode);
      const report = analyzeWalkability(stage.objects);
      assert.equal(report.status, 'checked', `${mode} ${JSON.stringify(variation)} ${JSON.stringify(report)}`);
      if (variation.elevation === 0) assert.ok(!stage.objects.some(o => o.role === 'climb'));
      for (const [role, count] of Object.entries(ASSETS.MODE_CONFIG[mode].minCounts)) assert.ok(stage.objects.filter(o => o.role === role).length >= count);
    }
  }
});

test('measured buildings stay inside their lots and do not overlap one another', () => {
  const city = buildCity({ ...DEFAULT_CITY_PLAN, width: 64, depth: 64, density: 'dense', districts: ['commercial', 'plaza', 'residential', 'commercial'] });
  const buildings = city.objects.filter(o => o.role === 'building');
  for (const building of buildings) {
    const district = city.districts.find(q => building.id.startsWith(q.id));
    assert.ok(Math.abs(building.pos[0] - district.x) + building.size[0] / 2 <= district.width / 2);
    assert.ok(Math.abs(building.pos[2] - district.z) + building.size[2] / 2 <= district.depth / 2);
    assert.ok(Math.abs(building.pos[1] - building.size[1] / 2 - district.y) < 1e-5);
    assert.ok(building.modelDimensions);
  }
  for (let i = 0; i < buildings.length; i++) for (let j = i + 1; j < buildings.length; j++) assert.equal(boxesOverlap(buildings[i], buildings[j]), false);
});

test('a player walks from the street up the computed stairs to the raised plaza', () => {
  const city = buildCity(DEFAULT_CITY_PLAN);
  const goal = city.objects.find(o => o.role === 'goal');
  const world = createSpatialWorld(city.objects);
  let state = { x: 0, y: 0, z: 0, vy: 0 };
  const move = (dx, dz, count) => { for (let i = 0; i < count; i++) state = advanceWalker(world, state, dx, dz, 0.01); };
  move(0.05, 0, Math.round(goal.pos[0] / 0.05));
  move(0, -0.05, Math.round(-goal.pos[2] / 0.05));
  assert.ok(Math.abs(state.x - goal.pos[0]) < 0.06, JSON.stringify(state));
  assert.ok(Math.abs(state.z - goal.pos[2]) < 0.06, JSON.stringify(state));
  assert.ok(Math.abs(state.y - DEFAULT_CITY_PLAN.elevation - 0.08) < 0.01, JSON.stringify(state));
  const bridge = city.objects.find(o => o.id === 'city_upper_bridge');
  assert.ok(bridge.pos[1] - bridge.size[1] / 2 >= 2.2);
});

test('invalid AI plans are rejected instead of silently clamped or substituted', () => {
  for (const patch of [{ width: NaN }, { width: 200 }, { elevation: -1 }, { elevation: 5 }, { density: 'random' }, { districts: ['plaza'] }, { districts: ['park', 'park', 'park', 'park'] }, { groundColor: 'red' }, { intent: '' }]) assert.throws(() => validateCityPlan({ ...DEFAULT_CITY_PLAN, ...patch }));
  assert.throws(() => buildCity(DEFAULT_CITY_PLAN, 'platforming'));
});

test('plan repair re-requests only a compact plan and validates the assembled stage', async () => {
  let calls = 0, validations = 0;
  const stage = await generatePlannedCity({ prompt: '都市を設計', mode: 'free', signal: new AbortController().signal,
    requestPlan: async prompt => { calls++; if (calls === 2) assert.match(prompt, /width/); return { ...DEFAULT_CITY_PLAN, width: calls === 1 ? 200 : 80 }; },
    validateStage: objects => { validations++; return analyzeWalkability(objects).issues; },
  });
  assert.equal(calls, 2); assert.equal(validations, 1); assert.ok(stage.objects.length);
});

test('cancellation discards the late plan and never assembles or validates it', async () => {
  const controller = new AbortController(); let validated = false;
  await assert.rejects(generatePlannedCity({ prompt: '都市', mode: 'free', signal: controller.signal,
    requestPlan: async () => { controller.abort(); return DEFAULT_CITY_PLAN; }, validateStage: () => { validated = true; return []; },
  }), { name: 'AbortError' });
  assert.equal(validated, false);
});

test('persistent plan or stage failures stop after three attempts', async () => {
  let calls = 0;
  await assert.rejects(generatePlannedCity({ prompt: '都市', mode: 'free', signal: new AbortController().signal,
    requestPlan: async () => { calls++; return DEFAULT_CITY_PLAN; }, validateStage: () => ['経路未接続'],
  }), /経路未接続/);
  assert.equal(calls, 3);
});
