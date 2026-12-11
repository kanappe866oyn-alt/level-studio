import { fixture } from './support/fixtures.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { buildSpatialStage, finishSpatialStage, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { decorateSpatialStage, spatialTexturePixels, validateSpatialAppearance, SPATIAL_SURFACES } from '../src/core/spatialAppearance.js';
import { DEFAULT_SPATIAL_PLAN } from '../src/core/spatialPlan.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const geometry = o => ({ id: o.id, role: o.role, type: o.type, variant: o.variant, pos: o.pos, size: o.size, rot: o.rot });

test('platform columns meet floor undersides and preserve an unsampled lower floor footprint', () => {
  const base = buildSpatialStage();
  const first = finishSpatialStage(base);
  const columns = first.objects.filter(o => o.id.startsWith('sp_finish_platform_'));
  assert.equal(columns.length, 8);
  for (const o of columns) {
    const area = first.areas.find(a => a.id === o.spatialAppearance.areaId);
    assert.ok(Math.abs(o.pos[1] + o.size[1] / 2 - (area.y - 0.3)) < 1e-8);
    assert.ok(Math.abs(o.pos[1] - o.size[1] / 2 + 8.5) < 1e-8);
    assert.equal(o.role, 'wall');
  }
  // No checkpoint or designed connection at this corner: preserve the floor
  // itself rather than relying on the usual navigation samples to detect it.
  base.objects.push({ id: 'manual_lower_floor', name: '下の通路', role: 'bridge', type: 'box',
    pos: [-20.3, -0.15, 11.7], size: [2, 0.3, 2], rot: [0, 0, 0], variant: 1, material: 0 });
  const guarded = finishSpatialStage(base);
  assert.deepEqual(guarded.design_rationale.spatial_design.finish.rejectedGroups.filter(g => !g.startsWith('module:')), ['support:high_s']);
  assert.equal(guarded.objects.filter(o => o.id.startsWith('sp_finish_platform_')).length, 4);
  assert.ok(guarded.objects.filter(o => o.id.startsWith('sp_finish_platform_')).every(o => o.spatialAppearance.areaId === 'high_n'));
  assert.equal(guarded.objects.filter(o => o.spatialAppearance?.category === 'roof').length, 3);
  assert.deepEqual(inspectSpatialStage(guarded).sightlines, inspectSpatialStage(base).sightlines);
});

test('finish preserves every original collider, movement result and visibility sample', () => {
  const base = buildSpatialStage(), finished = finishSpatialStage(base);
  for (const o of base.objects) assert.deepEqual(geometry(finished.objects.find(f => f.id === o.id)), geometry(o));
  assert.ok(finished.objects.length > base.objects.length);
  assert.equal(finished.design_rationale.spatial_design.finish.sightlinesPreserved, true);
  assert.deepEqual(finished.design_rationale.spatial_design.finish.rejectedGroups, ['module:front_under_north', 'module:front_under_south']);
  assert.equal(finished.objects.filter(o => o.spatialAppearance?.category === 'roof').length, 3);
  assert.equal(finished.objects.filter(o => o.spatialAppearance?.category === 'sign').length, 6);
  assert.deepEqual(inspectSpatialStage(finished).sightlines, inspectSpatialStage(base).sightlines);
  const normalized = { ...finished, objects: validateObjects(finished.objects) };
  assert.deepEqual(inspectSpatialStage(normalized).issues, []);
  assert.deepEqual(inspectSpatialStage(normalized).sightlines, inspectSpatialStage(base).sightlines);
  for (const o of base.objects) assert.deepEqual(geometry(normalized.objects.find(f => f.id === o.id)), geometry(o));
  const a = createSpatialWorld(base.objects), b = createSpatialWorld(normalized.objects);
  let first = { x: 0, y: 0, z: 16, vy: 0 }, second = { ...first };
  for (const [dx, dz, count] of [[-0.05, 0, 320], [0, -0.05, 640], [0.05, 0, 320]]) for (let i = 0; i < count; i++) {
    first = advanceWalker(a, first, dx, dz, 0.01); second = advanceWalker(b, second, dx, dz, 0.01);
    assert.deepEqual(second, first);
  }
});

test('trims remain inside their original yaw-rotated wall volumes', () => {
  const base = buildSpatialStage(), decorated = decorateSpatialStage(base);
  for (const trim of decorated.objects.filter(o => o.spatialAppearance?.category === 'trim')) {
    const parentId = trim.id.replace(/^sp_finish_/, '').replace(/_(crown|foot)$/, '');
    const parent = base.objects.find(o => o.id === parentId);
    assert.ok(parent);
    assert.equal(trim.pos[0], parent.pos[0]); assert.equal(trim.pos[2], parent.pos[2]);
    assert.deepEqual(trim.rot, parent.rot);
    assert.ok(trim.size[0] <= parent.size[0] && trim.size[2] <= parent.size[2]);
    assert.ok(trim.pos[1] - trim.size[1] / 2 >= parent.pos[1] - parent.size[1] / 2 - 1e-8);
    assert.ok(trim.pos[1] + trim.size[1] / 2 <= parent.pos[1] + parent.size[1] / 2 + 1e-8);
  }
});

test('reapplying finish is deterministic and does not duplicate architecture', () => {
  const first = finishSpatialStage(buildSpatialStage()), again = finishSpatialStage(first);
  assert.deepEqual(again.objects, first.objects);
  assert.deepEqual(finishSpatialStage(buildSpatialStage()).objects, first.objects);
});

test('unsafe supports are discarded if they would block a manually extended low passage', () => {
  const base = buildSpatialStage();
  // A manually extended low spur ends where a proposed bridge support would go.
  base.objects = base.objects.filter(o => o.id !== 'sp_wall_under_south_0');
  base.objects.push({ id: 'spur', name: '低層の追加通路', role: 'bridge', type: 'box', pos: [-18.125, -0.15, 5.3], size: [1.3, 0.3, 5], rot: [0, 0, 0], variant: 1, material: 0 });
  base.objects.push({ id: 'spur_target', name: '追加通路の確認地点', role: 'checkpoint', type: 'box', pos: [-18.125, 0.05, 7.2], size: [0.4, 0.1, 0.4], rot: [0, 0, 0], variant: 1, material: 0 });
  const finish = finishSpatialStage(base);
  assert.equal(finish.design_rationale.spatial_design.finish.architectureAccepted, false);
  assert.deepEqual(finish.design_rationale.spatial_design.finish.rejectedGroups.filter(g => !g.startsWith('module:')), ['bridge:sp_link_3']);
  assert.equal(finish.objects.filter(o => o.spatialAppearance?.category === 'backdrop').length, 8);
  assert.equal(finish.objects.filter(o => o.spatialAppearance?.category === 'roof').length, 3);
  assert.deepEqual(inspectSpatialStage(finish).issues, []);
  assert.deepEqual(inspectSpatialStage(finish).sightlines, inspectSpatialStage(base).sightlines);
  const broken = buildSpatialStage();
  broken.objects = broken.objects.filter(o => o.id !== 'sp_area_goal');
  assert.throws(() => finishSpatialStage(broken), /構造を確認/);
});

test('bridge columns preserve a lower floor even without a checkpoint on it', () => {
  const base = buildSpatialStage();
  base.objects.push({ id: 'manual_bridge_floor', name: '橋脚付近の追加床', role: 'bridge', type: 'box',
    pos: [-18.125, -0.15, 7.2], size: [1.3, 0.3, 1.3], rot: [0, 0, 0], variant: 1, material: 0 });
  const finish = finishSpatialStage(base);
  assert.deepEqual(finish.design_rationale.spatial_design.finish.rejectedGroups.filter(g => !g.startsWith('module:')), ['bridge:sp_link_3']);
  assert.equal(finish.objects.some(o => o.id.startsWith('sp_finish_bridge_sp_link_3_')), false);
  assert.equal(finish.objects.filter(o => o.spatialAppearance?.category === 'backdrop').length, 8);
  assert.equal(finish.objects.filter(o => o.id.startsWith('sp_finish_platform_')).length, 8);
  assert.deepEqual(finishSpatialStage(finish).objects, finish.objects);
  assert.deepEqual(inspectSpatialStage(finish).sightlines, inspectSpatialStage(base).sightlines);
});

test('actual Gemini layout can be finished, imported and recovered with its materials', () => {
  const original = JSON.parse(readFileSync(fixture('output/spatial-map-gemini-2026-10-14.json'), 'utf8'));
  const base = { ...buildSpatialStage(original.metadata.design_rationale.spatial_design.plan), objects: original.objects, design_rationale: original.metadata.design_rationale };
  const finished = finishSpatialStage(base);
  const project = { metadata: { ...original.metadata, design_rationale: finished.design_rationale }, objects: validateObjects(finished.objects), logs: createEmptyLogs() };
  validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const draft = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true });
  const restored = validateDraft({ id: 'finished', savedAt: new Date().toISOString(), ...draft });
  assert.deepEqual(restored.project.objects.map(o => o.spatialAppearance), project.objects.map(o => o.spatialAppearance));
  assert.deepEqual(restored.project.metadata.design_rationale.spatial_design.finish, finished.design_rationale.spatial_design.finish);
  const bad = structuredClone(project); bad.objects[0].spatialAppearance.surface = 'javascript';
  assert.throws(() => validateProjectImport(bad, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /外観設定/);
});

test('district materials use reproducible texture data and reject unsupported inputs', () => {
  const distinct = new Set();
  for (const surface of SPATIAL_SURFACES) {
    const pixels = spatialTexturePixels(surface, 32);
    assert.equal(pixels.length, 32 * 32 * 4);
    assert.deepEqual(pixels, spatialTexturePixels(surface, 32));
    distinct.add(Buffer.from(pixels).toString('base64'));
    assert.ok(pixels.filter((_, i) => i % 4 === 3).every(n => n === 255));
  }
  assert.ok(distinct.size >= 6);
  assert.throws(() => spatialTexturePixels('unknown'));
  assert.throws(() => spatialTexturePixels('brick', 100000));
  assert.throws(() => validateSpatialAppearance({ version: 1, style: 'unknown' }));
  assert.throws(() => validateSpatialAppearance({ version: 1, style: 'harbor', surface: 'sign', district: 'lane', category: 'sign', areaId: '../room' }));
});

test('roofs, doorway heads and awnings retain clearance and do not introduce walkable rooftops', () => {
  const stage = finishSpatialStage(buildSpatialStage());
  const world = createSpatialWorld(stage.objects);
  for (const a of stage.areas.filter(a => a.enclosure === 'walled')) {
    assert.equal(world.floor(a.x, a.z, a.y), a.y);
    assert.equal(world.blocked(a.x, a.z, a.y), false);
    const roof = stage.objects.find(o => o.spatialAppearance?.category === 'roof' && o.spatialAppearance.areaId === a.id);
    assert.ok(roof.pos[1] - roof.size[1] / 2 >= a.y + 2.8 - 1e-6);
    assert.equal(roof.role, 'wall');
    const portals = stage.objects.filter(o => o.spatialAppearance?.areaId === a.id && /_(lintel|canopy|sign)$/.test(o.id));
    assert.ok(portals.every(o => o.pos[1] - o.size[1] / 2 >= a.y + 2.4 - 1e-6));
  }
});

test('an awning cannot cut one direct stair route even when other routes still reach all areas', () => {
  const plan = structuredClone(DEFAULT_SPATIAL_PLAN);
  plan.areas.forEach(a => { a.width = 10; a.depth = 10; });
  plan.areas.find(a => a.id === 'entry').enclosure = 'walled';
  const base = buildSpatialStage(plan);
  const finished = finishSpatialStage(base);
  assert.ok(finished.design_rationale.spatial_design.finish.rejectedGroups.includes('room:entry'));
  assert.ok(finished.design_rationale.spatial_design.finish.connectionWalking.every(c => c.forward && c.backward));
  assert.equal(finished.objects.some(o => o.spatialAppearance?.areaId === 'entry' && o.spatialAppearance.category === 'roof'), false);
  assert.equal(finished.objects.some(o => o.spatialAppearance?.areaId === 'east_mid' && o.spatialAppearance.category === 'roof'), true);
});
