import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpatialStage, finishSpatialStage, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { spatialArchitectureModules } from '../src/core/spatialArchitecture.js';
import { validateSpatialAppearance, spatialLabelKind, spatialTexturePixels } from '../src/core/spatialAppearance.js';
import { boxesOverlap, getCollisionParts, isWalkable, WALKING } from '../src/core/spatialGeometry.js';

test('accepted building modules are complete, editable solids and preserve all lower floor clearance', () => {
  const base = buildSpatialStage(), result = finishSpatialStage(base);
  const proposed = spatialArchitectureModules(base);
  const modules = result.objects.filter(o => o.spatialAppearance?.moduleId);
  assert.ok(modules.some(o => o.spatialAppearance.category === 'building'));
  assert.ok(modules.some(o => o.spatialAppearance.category === 'foundation'));
  const ids = new Set(modules.map(o => o.spatialAppearance.moduleId));
  for (const id of ids) {
    assert.deepEqual(modules.filter(o => o.spatialAppearance.moduleId === id).map(o => o.id), proposed.filter(o => o.spatialAppearance.moduleId === id).map(o => o.id));
  }
  const clearances = base.objects.filter(o => isWalkable(o) && o.role !== 'ground').flatMap(getCollisionParts).map(o => ({ ...o,
    pos: [o.pos[0], o.pos[1] + o.size[1] / 2 + WALKING.height / 2, o.pos[2]],
    size: [o.size[0] + 2 * WALKING.radius, WALKING.height, o.size[2] + 2 * WALKING.radius] }));
  for (const o of modules) {
    assert.equal(o.role, 'wall');
    assert.ok(!clearances.some(c => boxesOverlap(o, c)), o.id);
    assert.equal(validateSpatialAppearance(o.spatialAppearance).moduleId, o.spatialAppearance.moduleId);
  }
  assert.equal(result.objects.some(o => o.spatialAppearance?.moduleId === 'front_under_north'), false);
  assert.equal(result.objects.some(o => o.spatialAppearance?.moduleId === 'front_under_south'), false);
  assert.deepEqual(inspectSpatialStage(result).sightlines, inspectSpatialStage(base).sightlines);
});

test('a manually added basement prevents solid infill below its floor above', () => {
  for (const role of ['bridge', 'ground']) {
    const base = buildSpatialStage();
    base.objects.push({ id: 'manual_basement', name: '後から追加した地下床', role, type: 'box',
      pos: [0, -4.15, 16], size: [3, 0.3, 3], rot: [0, 0, 0], variant: 1, material: 0 });
    const result = finishSpatialStage(base);
    assert.ok(result.design_rationale.spatial_design.finish.rejectedGroups.includes('module:base_entry'));
    assert.equal(result.objects.some(o => o.spatialAppearance?.moduleId === 'base_entry'), false);
    assert.ok(result.objects.some(o => o.spatialAppearance?.moduleId === 'base_goal'));
    const preserved = result.objects.find(o => o.id === 'manual_basement');
    assert.deepEqual(preserved.pos, [0, -4.15, 16]);
    assert.deepEqual(preserved.size, [3, 0.3, 3]);
    assert.equal(preserved.role, role);
    assert.throws(() => validateSpatialAppearance({ ...result.objects.find(o => o.spatialAppearance?.moduleId).spatialAppearance, moduleId: '../bad' }));
  }
});

test('entry, courtyard and goal have different facades and checked landmarks with readable labels', () => {
  const stage = finishSpatialStage(buildSpatialStage());
  const bodies = ['entry', 'centre', 'goal'].map(id => stage.objects.find(o => o.id.startsWith(`sp_finish_urban_front_${id}_`) && o.id.endsWith('_body')));
  assert.ok(bodies.every(Boolean));
  assert.equal(new Set(bodies.map(o => o.spatialAppearance.surface)).size, 3);
  assert.equal(new Set(bodies.map(o => o.color)).size, 3);
  const textures = bodies.map(o => spatialTexturePixels(o.spatialAppearance.surface, 32));
  assert.equal(new Set(textures.map(t => Buffer.from(t).toString('base64'))).size, 3);
  assert.ok(stage.objects.some(o => o.id.includes('_landmark_lintel')));
  assert.ok(stage.objects.some(o => o.name.includes('中庭') && o.id.includes('_landmark_lantern')));
  assert.ok(stage.objects.some(o => o.id.includes('_landmark_tower')));
  for (const label of ['港町の入口', '中央広場', '目的地']) {
    const sign = stage.objects.find(o => o.spatialAppearance?.label === label && o.spatialAppearance.category === 'building');
    assert.ok(sign, label);
    assert.equal(spatialLabelKind(sign), 'sign');
    assert.equal(sign.role, 'wall');
    assert.ok(stage.objects.some(o => o.spatialAppearance?.moduleId === sign.spatialAppearance.moduleId && o.id.endsWith('_body')));
    assert.equal(validateSpatialAppearance(sign.spatialAppearance).label, label);
  }
});
