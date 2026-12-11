import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { trailPoints, trailDistance, trailReservations } from '../src/core/natureTrails.js';
import { terrainMeshData, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { terrainSurfaceColors } from '../src/core/natureAppearance.js';
import { createSpatialWorld, getBounds } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('both mid-level detours reconnect to the main path and can be walked in either direction across terrain extremes', () => {
  for (const variation of [{}, { width: 48, depth: 48, rise: 3, channelWidth: 10, relief: 1.2, terrainSeed: 65535, density: 'dense' },
    { width: 80, depth: 80, rise: 1, channelWidth: 4, relief: 1.2, terrainSeed: 0 }]) {
    const { objects } = buildNature({ ...DEFAULT_NATURE_PLAN, ...variation }), world = createSpatialWorld(objects);
    const lands = objects.filter(o => o.terrainProfile?.trail);
    assert.equal(lands.length, 2);
    for (const land of lands) for (const reverse of [false, true]) {
      const points = trailPoints(land);
      assert.ok(Math.abs(points[0][0]) < 1e-6 && Math.abs(points.at(-1)[0]) < 1e-6);
      assert.ok(Math.max(...points.map(p => Math.abs(p[0]))) >= 4);
      if (reverse) points.reverse();
      const waypoints = [[0, 0], ...points, [0, 0]].map(([x, z]) => [land.pos[0] + x, land.pos[2] + z]);
      let state = { x: waypoints[0][0], y: land.pos[1] + land.size[1] / 2 + 0.08, z: waypoints[0][1], vy: 0 };
      for (const [x, z] of waypoints.slice(1)) {
        const count = Math.max(1, Math.ceil(Math.hypot(x - state.x, z - state.z) / 0.04));
        const dx = (x - state.x) / count, dz = (z - state.z) / count;
        for (let i = 0; i < count; i++) {
          state = advanceWalker(world, state, dx, dz, 0.01);
          assert.equal(world.dangerous(state.x, state.z, state.y), false);
          assert.ok(Number.isFinite(world.floor(state.x, state.z, state.y)));
        }
        assert.ok(Math.hypot(state.x - x, state.z - z) < 0.05, JSON.stringify({ variation, id: land.id, state, target: [x, z] }));
      }
    }
  }
});

test('trees, rocks and understory keep clear of the reserved detour footprints', () => {
  for (const terrainSeed of [0, 17, 65535]) {
    const { objects } = buildNature({ ...DEFAULT_NATURE_PLAN, terrainSeed, density: 'dense' });
    for (const land of objects.filter(o => o.terrainProfile?.trail)) {
      for (const reservation of trailReservations(land)) for (const prop of objects.filter(o => o.id.startsWith(land.id) && ['tree', 'rock', 'plant'].includes(o.role))) {
        const a = getBounds(reservation), b = getBounds(prop);
        assert.equal(a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ, false);
      }
    }
  }
});

test('trail shape and exported vertex colours survive normalization, project import, draft recovery and AI serialization', () => {
  const { objects } = buildNature(DEFAULT_NATURE_PLAN);
  const editor = { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false };
  const draft = validateDraft({ id: 'trail-test', savedAt: new Date().toISOString(), ...createDraftSnapshot({ objects, metadata: {}, logs: createEmptyLogs() }, editor) });
  const restoredSets = [validateObjects(objects), validateProjectImport({ objects }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, draft.project.objects, JSON.parse(serializeSceneForAI(objects))];
  for (const land of objects.filter(o => o.terrainProfile?.trail)) {
    const data = terrainMeshData(land), colors = terrainSurfaceColors(data, land);
    const bare = { ...land, terrainProfile: { ...land.terrainProfile, trail: undefined } };
    assert.notDeepEqual(terrainSurfaceColors(data, bare), colors);
    for (const restored of restoredSets) {
      const copy = restored.find(o => o.id === land.id);
      assert.deepEqual(copy.terrainProfile.trail, land.terrainProfile.trail);
      assert.deepEqual(terrainMeshData(copy).positions, data.positions);
      assert.deepEqual(terrainSurfaceColors(terrainMeshData(copy), copy), colors);
    }
    const resized = { ...land, size: [land.size[0] * 1.2, land.size[1], land.size[2] * 1.2] };
    assert.ok(Math.abs(trailPoints(resized)[6][0] - trailPoints(land)[6][0] * 1.2) < 1e-6);
    const cached = terrainMeshData(land);
    land.terrainProfile.trail.points[6][0] *= 0.8;
    assert.notStrictEqual(terrainMeshData(land), cached);
  }
});

test('invalid trail settings fail before import; legacy and platforming surfaces retain their original layout', () => {
  const { objects } = buildNature(DEFAULT_NATURE_PLAN), land = objects.find(o => o.terrainProfile?.trail);
  for (const trail of [null, { width: 0, points: [[0, 0], [0.2, 0]] }, { width: 2, points: [[0, 0]] },
    { width: 2, points: [[0, 0], [Infinity, 0]] }, { width: 2, points: [[0, 0], [0.46, 0]] },
    { width: 2, points: Array.from({ length: 33 }, () => [0, 0]) }]) {
    const invalid = { ...land, terrainProfile: { ...land.terrainProfile, trail } };
    assert.throws(() => validateTerrainProfile(invalid.terrainProfile));
    assert.throws(() => validateProjectImport({ objects: [invalid] }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG));
  }
  assert.equal(buildNature(DEFAULT_NATURE_PLAN, 'platforming').objects.some(o => o.terrainProfile?.trail), false);
  const bare = { ...land, terrainProfile: { ...land.terrainProfile, trail: undefined } };
  assert.equal(terrainMeshData(bare).triangles.length, 12 * 12 * 2);
  assert.equal(trailDistance([[0, 0], [0, 0]], 3, 4), 5);
});
