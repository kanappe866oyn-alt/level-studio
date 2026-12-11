import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { terrainMeshData, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { natureTexturePixels, natureNormalPixels, terrainSurfaceUVs } from '../src/core/natureAppearance.js';
import { worldXZ } from '../src/core/spatialGeometry.js';
import { createSettlementTerrainPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { applyTerrainMaterials } from '../src/core/terrainMaterials.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const stage = buildSpatialStage(createSettlementTerrainPlan());
test('district paving has distinct reproducible exportable colour and normal textures', () => {
  const textures = [];
  for (const kind of ['paving', 'setts', 'brick-paving', 'slate']) {
    const color = natureTexturePixels(kind), normal = natureNormalPixels(kind);
    assert.deepEqual(natureTexturePixels(kind), color);
    assert.equal(color.length, 128 * 128 * 4);
    for (const previous of textures) assert.notDeepEqual(color, previous);
    textures.push(color);
    for (let i = 0; i < normal.length; i += 4) {
      assert.ok(Math.abs(Math.hypot(...Array.from(normal.slice(i, i + 3), v => v / 255 * 2 - 1)) - 1) < 0.015);
      assert.equal(normal[i + 3], 255);
    }
  }
  for (const [id, kind] of [['entry', 'paving'], ['centre', 'setts'], ['east_s', 'brick-paving'], ['high_n', 'slate']]) {
    const profile = stage.objects.find(o => o.id === `sp_area_${id}`).terrainProfile;
    assert.equal(profile.surfaceMaterial, kind); assert.equal(profile.surfaceMapping, 'world');
    assert.deepEqual(validateTerrainProfile(JSON.parse(JSON.stringify(profile))), profile);
  }
  const legacy = { seed: 0, relief: 0, edgeRoughness: 0, surfaceMaterial: 'paving' };
  assert.equal(validateTerrainProfile(legacy).surfaceMapping, undefined);
  assert.throws(() => validateTerrainProfile({ ...legacy, surfaceMapping: 'random' }), /配置設定/);
  assert.throws(() => validateTerrainProfile({ ...legacy, surfaceMaterial: 'random' }), /素材/);
});

test('paving aligns at shared world coordinates across rotated floors and does not collapse on stair risers', () => {
  const floor = (pos, yaw) => ({ role: 'landform', pos, rot: [0, yaw, 0], size: [12, 0.3, 12], terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, surfaceMapping: 'world' } });
  for (const object of [floor([0, -0.15, 0], 0), floor([4, -0.15, 1], Math.PI / 2)]) {
    const data = terrainMeshData(object), uv = terrainSurfaceUVs(data, object);
    const indices = [...new Set(data.indices.slice(0, data.topIndexCount))];
    const k = indices.find(k => { const [x, z] = worldXZ(object, data.positions[k * 3], data.positions[k * 3 + 2]); return Math.abs(x - 3) < 1e-8 && Math.abs(z - 2) < 1e-8; });
    assert.notEqual(k, undefined);
    assert.ok(Math.abs(uv[k * 2] - 1) < 1e-9 && Math.abs(uv[k * 2 + 1] - 2 / 3) < 1e-9);
  }
  const stairs = stage.objects.find(o => o.terrainProfile?.stepCount), data = terrainMeshData(stairs), uv = terrainSurfaceUVs(data, stairs), p = data.positions;
  let risers = 0;
  for (const [a, b, c] of data.triangles) {
    const u = [0, 1, 2].map(k => p[b * 3 + k] - p[a * 3 + k]), v = [0, 1, 2].map(k => p[c * 3 + k] - p[a * 3 + k]);
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(ny) > 1e-9 || Math.hypot(nx, nz) < 1e-9) continue;
    const area = (uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1]);
    assert.ok(Math.abs(area) > 1e-10, 'vertical stone faces retain a two-dimensional texture'); risers++;
  }
  assert.ok(risers >= 10);
});

test('paving changes neither physical terrain nor routes, and its mapping survives save and normalization', () => {
  const before = JSON.parse(readFileSync(fixture('output/spatial-terrain-before-paving-patterns.json'))).objects;
  // Isolate the appearance pass from subsequent changes to stage construction.
  // Plaza furniture is added after that pass and has its own soil finish.
  const painted = applyTerrainMaterials(before.filter(o => !o.id.startsWith('sp_plaza_')), stage.areas, stage.connections, stage.plan.openRailings);
  for (const o of painted) {
    const old = before.find(b => b.id === o.id); assert.ok(old, o.id);
    for (const key of ['pos', 'size', 'rot', 'role', 'variant']) assert.deepEqual(o[key], old[key]);
    if (o.terrainProfile) assert.deepEqual(terrainMeshData(o).positions, terrainMeshData(old).positions);
  }
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const objects = validateObjects(stage.objects), project = { objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, JSON.parse(JSON.stringify(objects)));
  assert.ok(recheckSpatialStage(objects, stage.design_rationale.spatial_design).passed);
});
