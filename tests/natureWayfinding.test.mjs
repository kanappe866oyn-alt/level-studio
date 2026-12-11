import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { createSpatialWorld, surfaceTop, worldXZ, footprintContains, boxesOverlap } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects, checkCollisions } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('direction cues point to ascending stairs, the high bridge and the goal plaza', () => {
  const { objects, patches } = buildNature(DEFAULT_NATURE_PLAN);
  const posts = objects.filter(o => o.name === '上り階段の石の目印');
  assert.equal(posts.length, 8);
  assert.equal(objects.filter(o => o.id.includes('_direction_')).length, 12);
  for (const patch of patches) {
    const stones = objects.filter(o => o.id.startsWith(`${patch.id}_direction_`));
    const average = i => stones.reduce((sum, o) => sum + o.pos[i], 0) / stones.length;
    const target = patch.level < 2 ? objects.find(o => o.id === `${patch.id}_stairs`) :
      objects.find(o => o.id === (patch.id === 'bank_0_2' ? 'nature_bridge_2' : 'nature_goal'));
    const yaw = (stones[0].rot[1] + stones[1].rot[1]) / 2;
    const dx = target.pos[0] - average(0), dz = target.pos[2] - average(2);
    assert.ok((-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.hypot(dx, dz) > 0.99);
    assert.equal(boxesOverlap(...stones), false);
  }
});

test('cues are supported and preserve full stair access at extreme sizes and relief', () => {
  for (const variation of [{}, { width: 48, depth: 48, rise: 3, channelWidth: 10, relief: 1.2, density: 'dense' },
    { width: 80, depth: 80, rise: 1, channelWidth: 4, terrainSeed: 65535 }]) {
    const { objects, patches } = buildNature({ ...DEFAULT_NATURE_PLAN, ...variation }), world = createSpatialWorld(objects);
    const cues = objects.filter(o => /_(direction|stair_post|stair_cap)_/.test(o.id));
    for (const cue of cues) {
      const land = objects.find(o => o.terrainProfile && cue.id.startsWith(o.id));
      for (const dx of [-cue.size[0] / 2, 0, cue.size[0] / 2]) for (const dz of [-cue.size[2] / 2, 0, cue.size[2] / 2]) {
        const [x, z] = worldXZ(cue, dx, dz);
        assert.equal(footprintContains(land, x, z), true);
      }
      if (cue.id.includes('_stair_post_')) assert.ok(Math.abs(cue.pos[1] - cue.size[1] / 2 - surfaceTop(land, cue.pos[0], cue.pos[2])) < 1e-6);
      if (cue.id.includes('_direction_')) {
        const others = createSpatialWorld(objects.filter(o => o.id !== cue.id));
        assert.ok(Math.abs(others.floor(cue.pos[0], cue.pos[2], cue.pos[1] - cue.size[1] / 2) - cue.pos[1] + cue.size[1] / 2) <= 0.06);
      }
      for (const prop of objects.filter(o => ['tree', 'rock', 'plant'].includes(o.role))) assert.equal(boxesOverlap(cue, prop), false);
    }
    assert.equal(checkCollisions(objects), checkCollisions(objects.filter(o => !cues.includes(o))));
    for (const patch of patches.filter(p => p.level < 2)) for (const offset of [-1, 0, 1]) {
      const stair = objects.find(o => o.id === `${patch.id}_stairs`);
      let state = { x: patch.x + offset, y: patch.y, z: patch.z - patch.depth / 2 + 4, vy: 0 };
      const endZ = stair.pos[2] - stair.size[2] / 2 - 0.7;
      while (state.z > endZ + 0.04) {
        const before = state.z;
        state = advanceWalker(world, state, 0, -0.04, 0.01);
        assert.ok(state.z < before, JSON.stringify({ variation, patch: patch.id, state }));
        assert.equal(world.dangerous(state.x, state.z, state.y), false);
      }
      assert.ok(Math.abs(state.y - stair.pos[1] - stair.size[1] / 2) < 0.11);
    }
  }
});

test('cues retain dimensions and direction after normalization and project restoration; athletic mode stays undecorated', () => {
  const { objects } = buildNature(DEFAULT_NATURE_PLAN);
  const cues = objects.filter(o => /_(direction|stair_post|stair_cap)_/.test(o.id));
  for (const restored of [validateObjects(objects), validateProjectImport(JSON.parse(JSON.stringify({ objects })), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects]) {
    for (const cue of cues) {
      const copy = restored.find(o => o.id === cue.id);
      assert.deepEqual(copy.size, cue.size);
      copy.pos.forEach((value, i) => assert.ok(Math.abs(value - cue.pos[i]) < 1e-6));
      copy.rot.forEach((value, i) => assert.ok(Math.abs(value - cue.rot[i]) < 1e-6));
    }
  }
  assert.equal(buildNature(DEFAULT_NATURE_PLAN, 'platforming').objects.some(o => /_(direction|stair_post|stair_cap)_/.test(o.id)), false);
});
