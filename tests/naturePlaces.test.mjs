import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { createSpatialWorld, surfaceTop, worldXZ, footprintContains, boxesOverlap } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects, checkCollisions } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('places have distinct visible features and markers stand on their actual paving', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), world = createSpatialWorld(stage.objects);
  assert.equal(stage.objects.filter(o => o.id.endsWith('_plaza')).length, 4);
  assert.equal(stage.objects.filter(o => o.name === '入口を示す石柱').length, 2);
  assert.equal(stage.objects.filter(o => o.name === '広場脇の石の腰掛け').length, 4);
  const tower = stage.objects.find(o => o.role === 'landmark');
  assert.ok(tower.size[1] > 5 && tower.size[0] < 2 && tower.size[2] < 2);
  const base = stage.objects.find(o => o.id === `${tower.id}_base`);
  assert.ok(Math.abs(tower.pos[1] - tower.size[1] / 2 - surfaceTop(base, tower.pos[0], tower.pos[2])) < 1e-6);
  for (const marker of stage.objects.filter(o => ['spawn', 'checkpoint', 'goal'].includes(o.role))) {
    const foot = marker.pos[1] - marker.size[1] / 2;
    assert.ok(Math.abs(world.floor(marker.pos[0], marker.pos[2], foot) - foot) < 1e-6);
    assert.equal(world.blocked(marker.pos[0], marker.pos[2], foot), false);
    assert.equal(world.dangerous(marker.pos[0], marker.pos[2], foot), false);
  }
});

test('place footprints stay supported and planting avoids the full destination reservation', () => {
  for (const variation of [{}, { width: 48, depth: 48, rise: 3, density: 'dense', relief: 1.2 }, { width: 80, depth: 80, rise: 1, terrainSeed: 65535 }]) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, ...variation });
    const places = stage.objects.filter(o => o.role === 'corridor' || o.role === 'wall' || o.role === 'landmark');
    for (const place of places) {
      const land = stage.objects.find(o => o.terrainProfile && place.id.startsWith(o.id));
      for (const dx of [-place.size[0] / 2, place.size[0] / 2]) for (const dz of [-place.size[2] / 2, place.size[2] / 2]) {
        const [x, z] = worldXZ(place, dx, dz);
        assert.ok(footprintContains(land, x, z));
      }
      for (const prop of stage.objects.filter(o => ['tree', 'rock'].includes(o.role))) assert.equal(boxesOverlap(place, prop), false);
    }
    const normalized = validateObjects(stage.objects);
    for (const place of places) {
      const o = normalized.find(o => o.id === place.id);
      assert.deepEqual(o.size, place.size);
      o.pos.forEach((value, i) => assert.ok(Math.abs(value - place.pos[i]) < 1e-6));
    }
    assert.deepEqual(validateProjectImport({ objects: stage.objects }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, stage.objects);
  }
});

test('a walker can leave the entry, visit a rest plaza, cross the bridge and enter the goal plaza', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), world = createSpatialWorld(stage.objects);
  const spawn = stage.objects.find(o => o.role === 'spawn'), goal = stage.objects.find(o => o.role === 'goal');
  let state = { x: spawn.pos[0], y: spawn.pos[1] - spawn.size[1] / 2, z: spawn.pos[2], vy: 0 };
  const travel = (x, z) => {
    const steps = Math.ceil(Math.hypot(x - state.x, z - state.z) / 0.04);
    const dx = (x - state.x) / steps, dz = (z - state.z) / steps;
    for (let i = 0; i < steps; i++) {
      state = advanceWalker(world, state, dx, dz, 0.01);
      assert.equal(world.dangerous(state.x, state.z, state.y), false);
    }
    for (let i = 0; i < 20; i++) state = advanceWalker(world, state, 0, 0, 0.01);
    assert.ok(Math.hypot(x - state.x, z - state.z) < 0.05, JSON.stringify(state));
  };
  const middle = stage.patches[1], high = stage.patches[2], east = stage.patches.at(-1);
  travel(middle.x, middle.z);
  assert.ok(Math.abs(state.y - middle.y - 0.08) < 1e-6);
  travel(high.x, high.z);
  travel(east.x, east.z);
  travel(goal.pos[0], goal.pos[2]);
  assert.ok(Math.abs(state.y - goal.pos[1] + goal.size[1] / 2) < 1e-6);
});

test('athletic stages keep their floor-and-platform composition without decorative place roles', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN, 'platforming');
  assert.equal(stage.objects.some(o => ['corridor', 'wall', 'landmark'].includes(o.role)), false);
});

test('supported thin paving is contact, while deep or unsupported paving still counts as overlap', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN);
  const land = stage.objects.find(o => o.id === 'bank_0_0'), plaza = stage.objects.find(o => o.id === 'bank_0_0_plaza');
  assert.equal(checkCollisions([land, plaza]), 0);
  assert.equal(checkCollisions([plaza, land]), 0);
  assert.equal(checkCollisions([land, { ...plaza, pos: [plaza.pos[0], plaza.pos[1] - 0.3, plaza.pos[2]] }]), 1);
  assert.equal(checkCollisions([land, { ...plaza, pos: [land.pos[0] + land.size[0] / 2, plaza.pos[1], land.pos[2]] }]), 1);
});
