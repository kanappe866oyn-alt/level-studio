import assert from 'node:assert/strict';
import { test } from 'node:test';
import { terrainMeshData, terrainContainsAtHeight, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { terrainSurfaceUVs } from '../src/core/natureAppearance.js';
import { createSpatialWorld, worldXZ, WALKING } from '../src/core/spatialGeometry.js';

const terrain = () => ({ id: 'cliff', role: 'landform', type: 'box', pos: [3, 1, -4], size: [24, 6, 18], rot: [0, 0.4, 0], terrainProfile: { seed: 17, relief: 0.6, edgeRoughness: 0.08 } });

test('layered cliffs preserve every walking triangle and leave legacy profiles unchanged', () => {
  const legacy = terrain(), modern = { ...legacy, terrainProfile: { ...legacy.terrainProfile, cliffRelief: 0.45 } };
  const oldMesh = terrainMeshData(legacy), newMesh = terrainMeshData(modern);
  const topCount = Math.max(...oldMesh.indices.slice(0, oldMesh.topIndexCount)) + 1;
  assert.deepEqual(newMesh.positions.slice(0, topCount * 3), oldMesh.positions.slice(0, topCount * 3));
  assert.deepEqual(newMesh.triangles, oldMesh.triangles);
  assert.equal(newMesh.wallTriangles.length, oldMesh.wallTriangles.length * 3);
  const zero = { ...legacy, terrainProfile: { ...legacy.terrainProfile, cliffRelief: 0 } };
  assert.deepEqual(terrainMeshData(zero).positions, oldMesh.positions);
  assert.deepEqual(terrainMeshData(JSON.parse(JSON.stringify(modern))).positions, newMesh.positions);
  modern.terrainProfile.cliffRelief = 0.2;
  assert.notDeepEqual(terrainMeshData(modern).positions, newMesh.positions);
  const uv = terrainSurfaceUVs(newMesh);
  assert.equal(uv.length, newMesh.positions.length / 3 * 2);
  for (const quad of newMesh.sideQuads) assert.equal(uv[quad.start * 2], quad.distance / 3);
  for (const cliffRelief of [-1, 0.46, null, Infinity]) assert.throws(() => validateTerrainProfile({ ...legacy.terrainProfile, cliffRelief }));
});

test('points immediately inside and outside rendered wall triangles agree with the cliff volume', () => {
  const object = terrain(); object.terrainProfile.cliffRelief = 0.45;
  const { positions: p, wallTriangles } = terrainMeshData(object);
  for (const triangle of wallTriangles) {
    const [a, b, c] = triangle.map(k => p.slice(k * 3, k * 3 + 3));
    const centre = a.map((v, i) => (v + b[i] + c[i]) / 3);
    const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i]);
    const nx = ab[1] * ac[2] - ab[2] * ac[1], nz = ab[0] * ac[1] - ab[1] * ac[0];
    const length = Math.hypot(nx, nz), dx = nx / length * 0.0001, dz = nz / length * 0.0001;
    assert.equal(terrainContainsAtHeight(object, centre[0] - dx, centre[1], centre[2] - dz), true);
    assert.equal(terrainContainsAtHeight(object, centre[0] + dx, centre[1], centre[2] + dz), false);
  }
});

test('walking obstruction uses the recessed wall at body height after rotation', () => {
  const object = terrain(); object.terrainProfile = { seed: 17, relief: 0, edgeRoughness: 0, cliffRelief: 0.45 };
  const modern = createSpatialWorld([object]);
  const legacy = createSpatialWorld([{ ...object, terrainProfile: { ...object.terrainProfile, cliffRelief: 0 } }]);
  let differences = 0;
  for (let x = 11.5; x <= 12.6; x += 0.02) {
    const [wx, wz] = worldXZ(object, x, 6);
    const footY = -1.7;
    const blocked = modern.blocked(wx, wz, footY);
    if (legacy.blocked(wx, wz, footY) && !blocked) differences++;
    if (x < 11.6) assert.equal(blocked, true);
    if (x > 12 + WALKING.radius) assert.equal(blocked, false);
  }
  assert.ok(differences > 0, 'Recessed space must not retain the old invisible wall');
});
