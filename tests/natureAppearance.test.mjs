import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, OrthographicCamera, Vector3 } from 'three';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { hasNatureAppearance, natureLightingBounds, terrainSurfaceUVs, boxSurfaceUVs, planarUVs, natureNormalPixels } from '../src/core/natureAppearance.js';
import { terrainMeshData, sampleTerrain } from '../src/core/terrainSurface.js';
import { riverMeshData } from '../src/core/riverSurface.js';
import { getBounds } from '../src/core/spatialGeometry.js';

test('natural lighting survives project serialization and its shadow camera covers shifted, large stages', () => {
  for (const scene of STARTER_SCENES) assert.equal(hasNatureAppearance(createSampleProject(scene).project.objects), scene.id === 'nature');
  const original = buildNature({ ...DEFAULT_NATURE_PLAN, width: 80, depth: 80 }).objects;
  const restored = JSON.parse(JSON.stringify(original));
  assert.equal(hasNatureAppearance(restored), true);
  assert.deepEqual(natureLightingBounds(original), natureLightingBounds(restored));
  const objects = restored.map(o => ({ ...o, pos: [o.pos[0] + 37, o.pos[1], o.pos[2] - 24], rot: [0, Math.PI / 5, 0] }));
  const { centre, radius, span } = natureLightingBounds(objects);
  const camera = new OrthographicCamera(-radius, radius, radius, -radius, 0.5, span * 3);
  camera.position.set(centre[0] - span * 0.45, centre[1] + span * 0.7, centre[2] + span * 0.35);
  camera.lookAt(new Vector3(...centre)); camera.updateMatrixWorld();
  for (const o of objects) {
    const b = getBounds(o);
    for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) for (const y of [o.pos[1] - o.size[1] / 2, o.pos[1] + o.size[1] / 2]) {
      const p = new Vector3(x, y, z).project(camera);
      assert.ok(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && Math.abs(p.z) <= 1, JSON.stringify(p));
    }
  }
});

test('texture coordinates cover every exported vertex, preserve geometry and maintain a metre-based repeat scale', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN);
  const land = stage.objects.find(o => o.terrainProfile), river = stage.objects.find(o => o.riverProfile);
  const data = terrainMeshData(land), before = structuredClone(data.positions), height = sampleTerrain(land, 3, 2);
  for (const [positions, uv] of [[data.positions, terrainSurfaceUVs(data)], [riverMeshData(river).positions, planarUVs(riverMeshData(river).positions, 4)]]) {
    assert.equal(uv.length, positions.length / 3 * 2);
    assert.ok(uv.every(Number.isFinite));
  }
  assert.deepEqual(data.positions, before);
  assert.equal(sampleTerrain(land, 3, 2), height);
  const uvRange = width => {
    const geometry = new BoxGeometry(width, 0.12, 4);
    const uv = boxSurfaceUVs(geometry.attributes.position.array, geometry.attributes.normal.array);
    const values = Array.from({ length: 4 }, (_, i) => uv[(8 + i) * 2]);
    geometry.dispose(); return Math.max(...values) - Math.min(...values);
  };
  assert.ok(Math.abs(uvRange(8) - uvRange(4) * 2) < 1e-6);
});

test('exportable normal textures contain unit directions and reproducible local surface detail', () => {
  for (const kind of ['grass', 'rock', 'granite', 'paving', 'wood', 'water']) {
    const data = natureNormalPixels(kind);
    assert.deepEqual(natureNormalPixels(kind), data);
    assert.equal(data.length, 128 * 128 * 4);
    for (let i = 0; i < data.length; i += 4) {
      const length = Math.hypot(data[i] / 255 * 2 - 1, data[i + 1] / 255 * 2 - 1, data[i + 2] / 255 * 2 - 1);
      assert.ok(Math.abs(length - 1) < 0.015);
      assert.equal(data[i + 3], 255);
    }
  }
});
