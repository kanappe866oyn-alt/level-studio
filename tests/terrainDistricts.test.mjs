import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3, Color } from 'three';
import { createSpatialWallGeometry, spatialWallCourseHeights, hasSpatialWallCourses } from '../src/core/spatialWallGeometry.js';
import { TERRAIN_DISTRICTS, applyTerrainMaterials } from '../src/core/terrainMaterials.js';
import { createSettlementTerrainPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('wall courses retain a closed, outward box at short, tall and narrow sizes', () => {
  for (const size of [[0.25, 0.8, 0.1], [0.25, 2.8, 12], [4, 0.1, 0.25], [0.7, 6.7, 0.8]]) {
    const g = createSpatialWallGeometry(size), p = g.attributes.position, [crown, foot] = spatialWallCourseHeights(size[1]);
    g.boundingBox.getSize(new Vector3()).toArray().forEach((v, i) => assert.ok(Math.abs(v - size[i]) < 1e-6));
    assert.ok(g.boundingBox.getCenter(new Vector3()).length() < 1e-6);
    assert.equal(g.groups.length, 3);
    let volume = 0;
    const edges = new Map();
    for (const group of g.groups) for (let i = group.start; i < group.start + group.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => new Vector3().fromBufferAttribute(p, g.index.getX(i + k)));
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      assert.ok(normal.length() > 0);
      const centre = a.clone().add(b).add(c).divideScalar(3);
      assert.ok(normal.dot(centre) > 0, 'all triangles face outward');
      if (group.materialIndex === 1) assert.ok(Math.min(a.y, b.y, c.y) >= size[1] / 2 - crown - 1e-6);
      if (group.materialIndex === 2) assert.ok(Math.max(a.y, b.y, c.y) <= -size[1] / 2 + foot + 1e-6);
      volume += a.dot(b.clone().cross(c)) / 6;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const key = [u, v].map(p => p.toArray().map(v => v.toFixed(6)).join(',')).sort().join(':');
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    }
    assert.ok([...edges.values()].every(n => n === 2), 'no open seams or internal faces');
    assert.ok(Math.abs(volume - size[0] * size[1] * size[2]) < 1e-5);
    const colors = ['#c29b7e', '#795746', '#7a695e'], painted = createSpatialWallGeometry(size, colors);
    assert.equal(painted.index, null);
    assert.equal(painted.attributes.position.count, g.index.count);
    for (const group of painted.groups) {
      const expected = new Color(colors[group.materialIndex]).toArray();
      for (let i = group.start; i < group.start + group.count; i++) {
        const original = g.index.getX(i);
        for (let k = 0; k < 3; k++) {
          assert.equal(painted.attributes.position.array[i * 3 + k], p.array[original * 3 + k]);
          assert.ok(Math.abs(painted.attributes.color.array[i * 3 + k] - expected[k]) < 1e-6);
        }
      }
    }
    painted.dispose();
    g.dispose();
  }
});

const stage = buildSpatialStage(createSettlementTerrainPlan());
test('district finish connects each building lot to its source and preserves all geometry and native models', () => {
  const reapplied = applyTerrainMaterials(stage.objects, stage.areas, stage.connections);
  assert.deepEqual(reapplied, stage.objects);
  for (const object of stage.objects.filter(o => o.buildingPlacement)) {
    assert.equal(object.color, null);
    assert.equal(object.spatialAppearance, undefined);
    const root = `sp_build_${object.buildingPlacement.plotId}_`;
    const wall = stage.objects.find(o => o.id.startsWith(root) && o.role === 'wall');
    assert.equal(wall.spatialAppearance.areaId, object.buildingPlacement.from);
    assert.equal(wall.color, TERRAIN_DISTRICTS[wall.spatialAppearance.district].wall);
    assert.ok(hasSpatialWallCourses(wall));
  }
  assert.equal(stage.objects.find(o => o.id === 'sp_area_centre').color, TERRAIN_DISTRICTS.court.floor);
  assert.equal(stage.objects.find(o => o.id === 'sp_area_high_n').color, TERRAIN_DISTRICTS.high.floor);
  const wall = stage.objects.find(o => hasSpatialWallCourses(o));
  assert.equal(hasSpatialWallCourses({ ...wall, role: 'building' }), false);
  const luminance = hex => { const c = new Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
  for (const palette of Object.values(TERRAIN_DISTRICTS)) assert.ok(luminance(palette.crown) < luminance(palette.wall));
});

test('district courses survive saved projects and recovery, while malformed metadata is rejected', () => {
  const objects = validateObjects(stage.objects);
  const project = { objects, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects, JSON.parse(JSON.stringify(objects)));
  const editor = { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true };
  const restored = validateDraft({ id: 'districts', savedAt: new Date().toISOString(), ...createDraftSnapshot(project, editor) });
  const walls = list => list.filter(hasSpatialWallCourses).map(o => [o.id, o.spatialAppearance]);
  assert.deepEqual(walls(restored.project.objects), walls(objects));
  assert.ok(walls(objects).length > 0);
  const bad = structuredClone(objects.find(hasSpatialWallCourses)); bad.spatialAppearance.edgeTrim = 'yes';
  assert.throws(() => validateProjectImport({ objects: [bad] }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /仕上げ/);
});
