import { test } from 'node:test';
import assert from 'node:assert/strict';
import { terrainMeshData, terrainContainsAtHeight, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { terrainMasonryColors, terrainSurfaceUVs, natureTexturePixels, natureNormalPixels } from '../src/core/natureAppearance.js';
import { Color } from 'three';

const land = profile => ({ id: 'terrain', role: 'landform', type: 'box', pos: [0, 0, 0], size: [12, 7, 10],
  color: '#b5c1bc', color2: '#8b918b', terrainProfile: { seed: 29, relief: 0, edgeRoughness: 0, ...profile } });
const volume = data => {
  const p = data.positions;
  let sum = 0;
  for (let i = 0; i < data.indices.length; i += 3) {
    const [a, b, c] = data.indices.slice(i, i + 3).map(k => p.slice(k * 3, k * 3 + 3));
    sum += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return sum / 6;
};

test('retaining coping preserves the actual terrain volume, walking surface and recessed wall', () => {
  for (const profile of [{ cornerCut: 1, cliffRelief: 0.35 }, { curve: { offset: 2, width: 4, flare: 0.75 }, grade: 4 },
    { curve: { offset: 1.5, width: 4 }, grade: 4, stepCount: 10 }, { relief: 0.6 }]) {
    const before = land(profile), after = land({ ...profile, sideMaterial: 'masonry' });
    const a = terrainMeshData(before), b = terrainMeshData(after);
    assert.ok(Math.abs(volume(a) - volume(b)) < 1e-7);
    assert.deepEqual(a.positions.slice(0, Math.max(...a.indices.slice(0, a.topIndexCount)) * 3 + 3),
      b.positions.slice(0, Math.max(...b.indices.slice(0, b.topIndexCount)) * 3 + 3));
    for (let x = -6; x <= 6; x += 0.5) for (let z = -5; z <= 5; z += 1) {
      assert.equal(sampleTerrain(after, x, z), sampleTerrain(before, x, z));
      for (const y of [-3.4, -1.5, 0, 2.5, 3.4]) assert.equal(terrainContainsAtHeight(after, x, y, z), terrainContainsAtHeight(before, x, y, z));
    }
    assert.ok(b.sideQuads.some(q => q.finishBand === 'cap'));
    assert.ok(b.positions.every(Number.isFinite));
  }
});

test('stone courses keep metre scale on resized terrain and the coping has a distinct colour', () => {
  const object = land({ sideMaterial: 'masonry' }), data = terrainMeshData(object);
  const colors = terrainMasonryColors(data, object), uv = terrainSurfaceUVs(data, object);
  assert.equal(colors.length, data.positions.length);
  assert.ok(colors.every(Number.isFinite));
  const cap = data.sideQuads.find(q => q.finishBand === 'cap'), face = data.sideQuads.find(q => q.finishBand === 'face');
  assert.notDeepEqual(colors.slice(cap.start * 3, cap.start * 3 + 3), colors.slice(face.start * 3, face.start * 3 + 3));
  assert.deepEqual(colors.slice(0, 3), new Color(object.color).toArray());
  for (const size of [[12, 7, 10], [24, 14, 20], [0.2, 0.1, 0.2]]) {
    const o = { ...object, size }, d = terrainMeshData(o), u = terrainSurfaceUVs(d, o);
    for (const q of d.sideQuads) {
      assert.ok(Math.abs((u[(q.start + 1) * 2] - u[q.start * 2]) * 2 - q.segment * (q.coordinates ? q.coordinates[1][0] - q.coordinates[0][0] : 1)) < 1e-10);
      for (let j = 0; j < (q.coordinates?.length || 4); j++) assert.equal(u[(q.start + j) * 2 + 1], d.positions[(q.start + j) * 3 + 1] / 2);
    }
  }
  assert.equal(uv.length, data.positions.length / 3 * 2);
  const texture = natureTexturePixels('masonry'), normal = natureNormalPixels('masonry');
  assert.deepEqual(texture, natureTexturePixels('masonry'));
  assert.ok(new Set(texture).size > 12);
  for (let i = 0; i < normal.length; i += 4) assert.ok(Math.abs(Math.hypot(...Array.from(normal.slice(i, i + 3)).map(v => v / 255 * 2 - 1)) - 1) < 0.015);
});

test('masonry settings survive serialization, invalidate cached meshes and reject unsupported materials', () => {
  const object = land({ cliffRelief: 0.35 }), before = terrainMeshData(object);
  object.terrainProfile.sideMaterial = 'masonry';
  const after = terrainMeshData(object);
  assert.notEqual(before, after);
  assert.deepEqual(terrainMeshData(JSON.parse(JSON.stringify(object))), after);
  assert.equal(validateTerrainProfile(object.terrainProfile).sideMaterial, 'masonry');
  assert.throws(() => validateTerrainProfile({ ...object.terrainProfile, sideMaterial: 'unknown' }), /側面素材/);
});
