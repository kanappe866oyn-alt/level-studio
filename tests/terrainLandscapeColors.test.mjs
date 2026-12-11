import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Color } from 'three';
import { terrainSurfaceColors } from '../src/core/natureAppearance.js';
import { terrainMeshData, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const field = fn => ({ id: 'landscape', role: 'landform', type: 'box', name: '地形', variant: 1, material: 1,
  pos: [0, 0, 0], size: [8, 8, 4], rot: [0, 0, 0], color: '#668363', color2: '#82786b',
  terrainProfile: { seed: 17, relief: 0, edgeRoughness: 0, surfaceMaterial: 'grass', surfaceBlend: 'slope',
    surfaceGrid: { columns: 9, rows: 5, heights: Array.from({ length: 45 }, (_, k) => fn(k % 9, Math.floor(k / 9))) } } });
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const at = (colors, i, j) => colors.slice((j * 9 + i) * 3, (j * 9 + i) * 3 + 3);

test('actual triangle slopes expose more stone while broad flat ground retains vegetation', () => {
  const flat = field(() => 0.4), steep = field(i => 0.1 + i * 0.1);
  const a = terrainSurfaceColors(terrainMeshData(flat), flat), b = terrainSurfaceColors(terrainMeshData(steep), steep);
  const rock = new Color(flat.color2).toArray(), grass = new Color(flat.color).toArray();
  assert.ok(distance(at(a, 4, 2), grass) < distance(at(a, 4, 2), rock));
  assert.ok(distance(at(b, 4, 2), rock) < distance(at(a, 4, 2), rock));
  assert.ok(distance(at(a, 4, 2), at(b, 4, 2)) > 0.025);
  for (const colors of [a, b]) assert.ok(colors.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
});

test('concave feet receive earth tint, rectangular/deformed grids remain deterministic and geometry is identical', () => {
  const hollow = field(i => 0.2 + Math.abs(i - 4) * 0.08), ridge = field(i => 0.7 - Math.abs(i - 4) * 0.08);
  hollow.terrainProfile.edgeRoughness = ridge.terrainProfile.edgeRoughness = 0.12;
  const a = terrainMeshData(hollow), b = terrainMeshData(ridge);
  const colors = terrainSurfaceColors(a, hollow), top = terrainSurfaceColors(b, ridge);
  assert.ok(distance(at(colors, 4, 2), at(top, 4, 2)) > 0.02);
  assert.equal(colors.length, a.positions.length);
  assert.deepEqual(terrainSurfaceColors(a, hollow), colors);
  const legacy = structuredClone(hollow); delete legacy.terrainProfile.surfaceBlend;
  assert.deepEqual(terrainMeshData(legacy).positions, a.positions);
  assert.deepEqual(terrainMeshData(legacy).indices, a.indices);
  assert.notDeepEqual(terrainSurfaceColors(a, legacy), colors);
  assert.ok(terrainSurfaceColors(a, { ...hollow, rot: [0, Math.PI / 2, 0] }).every(Number.isFinite));
});

test('the optional finish survives normalization/import and rejects incompatible terrain', () => {
  const object = field(i => 0.1 + i * 0.1), objects = validateObjects([object]);
  const normalized = objects.find(o => o.id === object.id);
  assert.equal(normalized.terrainProfile.surfaceBlend, 'slope');
  const restored = validateProjectImport(JSON.parse(JSON.stringify({ objects, metadata: { game_mode: 'free' } })), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(restored.objects.find(o => o.id === object.id).terrainProfile, normalized.terrainProfile);
  for (const change of [{ surfaceBlend: 'unknown' }, { surfaceGrid: undefined }, { surfaceMaterial: 'paving' }]) {
    assert.throws(() => validateTerrainProfile({ ...object.terrainProfile, ...change }), /斜面の色分け/);
  }
});
