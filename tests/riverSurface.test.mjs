import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { riverMeshData, riverContains, sectionOffset, validateRiverProfile } from '../src/core/riverSurface.js';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import { createSpatialWorld, footprintContains, worldXZ, getBounds } from '../src/core/spatialGeometry.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('rendered river edges coincide with both rendered bank edges at every shared section', () => {
  for (const variation of [{}, { width: 48, depth: 48, rise: 3, channelWidth: 4 }, { width: 80, depth: 80, rise: 1, channelWidth: 10 }]) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, ...variation });
    const water = stage.objects.find(o => o.role === 'water');
    for (const land of stage.objects.filter(o => o.terrainProfile?.shoreline)) {
      const data = terrainMeshData(land);
      const n = Math.round(land.size[0] / data.cellX);
      for (let j = 0; j <= n; j++) {
        const k = (j * (n + 1) + (land.terrainProfile.shoreline.side === 1 ? n : 0)) * 3;
        const x = data.positions[k] + land.pos[0], z = data.positions[k + 2] + land.pos[2];
        const centre = sectionOffset(water.riverProfile.sections, z / water.size[2]) * water.size[0];
        near(x, centre - land.terrainProfile.shoreline.side * water.size[0] * water.riverProfile.widthRatio / 2);
        assert.equal(footprintContains(land, x, z), true);
        assert.equal(footprintContains(land, x + land.terrainProfile.shoreline.side * 0.01, z), false);
      }
    }
    assert.equal(analyzeWalkability(stage.objects).status, 'checked');
  }
});

test('water hazard follows the rendered strip rather than its enclosing box, including yaw and scaling', () => {
  const original = buildNature(DEFAULT_NATURE_PLAN).objects.find(o => o.role === 'water');
  for (const water of [original, { ...original, pos: [13, -1.1, -7], size: [20, 2.2, 70], rot: [0, Math.PI / 3, 0] }]) {
    const data = riverMeshData(water), world = createSpatialWorld([water]);
    for (let i = 0; i < data.topIndexCount; i += 3) {
      const ids = data.indices.slice(i, i + 3);
      const x = ids.reduce((sum, k) => sum + data.positions[k * 3], 0) / 3;
      const z = ids.reduce((sum, k) => sum + data.positions[k * 3 + 2], 0) / 3;
      assert.equal(riverContains(water, x, z), true);
      const [wx, wz] = worldXZ(water, x, z);
      assert.equal(world.dangerous(wx, wz, 0), true);
      assert.equal(world.dangerous(wx, wz, 0.4), false);
    }
    const section = water.riverProfile.sections.find(p => p[1] > 0.01);
    const z = section[0] * water.size[2], centre = section[1] * water.size[0], half = water.riverProfile.widthRatio * water.size[0] / 2;
    const [x, wz] = worldXZ(water, centre - half - 0.05, z);
    assert.equal(world.dangerous(x, wz, 0), false);
  }
});

test('bent bank bounds include all mesh vertices so walking indexes extended shores', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN);
  const world = createSpatialWorld(stage.objects);
  for (const land of stage.objects.filter(o => o.terrainProfile?.shoreline)) {
    const bounds = getBounds(land), data = terrainMeshData(land);
    for (let i = 0; i < data.positions.length; i += 3) {
      const x = data.positions[i] + land.pos[0], z = data.positions[i + 2] + land.pos[2];
      assert.ok(x >= bounds.minX - 1e-6 && x <= bounds.maxX + 1e-6 && z >= bounds.minZ - 1e-6 && z <= bounds.maxZ + 1e-6);
    }
    const side = land.terrainProfile.shoreline.side;
    const section = land.terrainProfile.shoreline.sections.find(p => p[1] * side > 0.01);
    const x = land.pos[0] + side * land.size[0] / 2 + section[1] * land.size[0] - side * 0.4;
    const z = land.pos[2] + section[0] * land.size[2];
    assert.ok(Number.isFinite(world.floor(x, z, land.pos[1] + land.size[1] / 2)));
  }
});

test('flow profiles survive normalization, AI serialization, JSON and autosave restoration', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), water = stage.objects.find(o => o.role === 'water');
  const project = { objects: stage.objects, metadata: { game_mode: 'free' }, logs: { participantId: '', aiGenerateCount: 0, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] } };
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true });
  const restored = validateDraft({ id: 'river', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  for (const objects of [validateObjects(stage.objects), JSON.parse(serializeSceneForAI(stage.objects)), restored.project.objects, validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects]) {
    assert.deepEqual(objects.find(o => o.id === water.id).riverProfile, water.riverProfile);
    assert.deepEqual(riverMeshData(objects.find(o => o.id === water.id)), riverMeshData(water));
    for (const land of stage.objects.filter(o => o.terrainProfile?.shoreline)) assert.deepEqual(objects.find(o => o.id === land.id).terrainProfile.shoreline, land.terrainProfile.shoreline);
  }
});

test('straight and dry channels preserve routes, while malformed profiles fail before rendering', () => {
  for (const waterEnabled of [true, false]) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, riverBend: 0, waterEnabled });
    assert.equal(analyzeWalkability(stage.objects).status, 'checked');
    assert.ok(stage.objects.filter(o => o.terrainProfile?.shoreline).every(o => o.terrainProfile.shoreline.sections.every(p => p[1] === 0)));
  }
  const water = buildNature(DEFAULT_NATURE_PLAN).objects.find(o => o.role === 'water');
  for (const profile of [{ widthRatio: NaN, sections: [] }, { widthRatio: 0.8, sections: [[-0.5, 0.4], [0.5, 0]] }, { widthRatio: 0.5, sections: [[-0.5, 0], [-0.5, 0]] }, { widthRatio: 0.5, sections: [[-0.5, 0], [0.5, Infinity]] }]) {
    assert.throws(() => validateRiverProfile(profile));
    assert.throws(() => validateProjectImport({ objects: [{ ...water, riverProfile: profile }] }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG));
  }
});
