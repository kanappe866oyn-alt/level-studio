import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color } from 'three';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import { riverMeshData, riverContains } from '../src/core/riverSurface.js';
import { terrainSurfaceColors, riverSurfaceColors, planarUVs } from '../src/core/natureAppearance.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';

const colorAt = (colors, index) => colors.slice(index * 3, index * 3 + 3);
const colorDistance = (rgb, color) => Math.hypot(rgb[0] - color.r, rgb[1] - color.g, rgb[2] - color.b);

test('grass edges blend toward rock, cliff bases darken, and the worn central route retains its colour', () => {
  const land = buildNature(DEFAULT_NATURE_PLAN).objects.find(o => o.id === 'bank_0_0');
  const data = terrainMeshData(land), original = structuredClone(data), colors = terrainSurfaceColors(data, land);
  const n = Math.round(land.size[0] / data.cellX), row = n + 1, grass = new Color(land.color);
  const edge = 3 * row, inner = 3 * row + 3, path = 3 * row + n / 2;
  assert.ok(colorDistance(colorAt(colors, edge), grass) > colorDistance(colorAt(colors, inner), grass));
  const soil = grass.clone().lerp(new Color('#aa9270'), 0.7);
  assert.ok(colorDistance(colorAt(colors, path), soil) < 1e-6);
  const topCount = Math.max(...data.indices.slice(0, data.topIndexCount)) + 1;
  const firstSide = topCount + 1;
  assert.ok(colorAt(colors, firstSide + 2).reduce((a, b) => a + b, 0) < colorAt(colors, firstSide).reduce((a, b) => a + b, 0));
  assert.equal(colors.length, data.positions.length);
  assert.ok(colors.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
  assert.deepEqual(terrainSurfaceColors(data, land), colors);
  assert.deepEqual(data, original);
});

test('water edge highlights stay within half a metre of the bank and preserve the chosen centre colour after restoration', () => {
  for (const channelWidth of [4, 10]) {
    const river = buildNature({ ...DEFAULT_NATURE_PLAN, channelWidth }).objects.find(o => o.role === 'water');
    const data = riverMeshData(river), original = structuredClone(data), colors = riverSurfaceColors(data, river), base = new Color(river.color);
    for (let row = 0; row < river.riverProfile.sections.length; row++) {
      const k = row * 5;
      assert.ok(colorDistance(colorAt(colors, k), base) > 0.1);
      assert.ok(colorDistance(colorAt(colors, k + 4), base) > 0.1);
      for (const i of [1, 2, 3]) assert.ok(colorDistance(colorAt(colors, k + i), base) < 1e-6);
      assert.ok(data.positions[(k + 1) * 3] - data.positions[k * 3] <= 0.5 + 1e-6);
    }
    assert.equal(colors.length, data.positions.length);
    assert.ok(colors.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
    assert.equal(planarUVs(data.positions).length, data.positions.length / 3 * 2);
    const restored = JSON.parse(JSON.stringify(river));
    assert.deepEqual(riverSurfaceColors(riverMeshData(restored), restored), colors);
    assert.deepEqual(data, original);
  }
});

test('the subdivided water volume is closed and the visible strip still agrees with water danger detection', () => {
  const river = buildNature(DEFAULT_NATURE_PLAN).objects.find(o => o.role === 'water');
  const data = riverMeshData(river), world = createSpatialWorld([river]), edges = new Map();
  const key = index => data.positions.slice(index * 3, index * 3 + 3).map(v => v.toFixed(7)).join(',');
  for (let i = 0; i < data.indices.length; i += 3) {
    const ids = data.indices.slice(i, i + 3);
    for (let j = 0; j < 3; j++) {
      const pair = [key(ids[j]), key(ids[(j + 1) % 3])].sort().join('|');
      edges.set(pair, (edges.get(pair) || 0) + 1);
    }
    if (i < data.topIndexCount) {
      const x = ids.reduce((sum, k) => sum + data.positions[k * 3], 0) / 3;
      const z = ids.reduce((sum, k) => sum + data.positions[k * 3 + 2], 0) / 3;
      assert.equal(riverContains(river, x, z), true);
      assert.equal(world.dangerous(x + river.pos[0], z + river.pos[2], 0), true);
      assert.equal(world.dangerous(x + river.pos[0], z + river.pos[2], 0.4), false);
    }
  }
  assert.ok([...edges.values()].every(count => count === 2));
});
