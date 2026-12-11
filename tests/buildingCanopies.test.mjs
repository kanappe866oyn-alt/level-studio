import { test } from 'node:test';
import assert from 'node:assert/strict';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { placeBuildingCanopies, isBuildingCanopy } from '../src/core/buildingCanopies.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { localXZ, regroundTerrainObjects, createSpatialWorld, worldXZ } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { scaledBuildingEntry } from '../src/core/buildingKit.js';

function base(variant = 2, side = 'south', variants) {
  const p = createTerrainSpatialPlan();
  p.areas = p.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
  p.connections = p.connections.slice(0, 2); p.requirements = { minimumRoutes: 1, sightlines: [] };
  p.buildings = [{ id: 'house', from: side === 'north' ? 'goal' : side === 'south' ? 'entry' : 'centre', side, variant, ...(variants ? { variants } : {}) }];
  return buildSpatialStage(p);
}

test('native facade pergolas fit three building variants in four directions and leave all entrances walkable', () => {
  for (const variant of [1, 2, 3]) for (const side of ['north', 'south', 'east', 'west']) {
    const stage = base(variant, side), finished = placeBuildingCanopies(stage);
    const parts = finished.objects.filter(isBuildingCanopy), model = stage.objects.find(o => o.buildingPlacement);
    assert.ok(parts.length >= 12, `${variant}:${side}: accepted pergola`);
    assert.deepEqual(finished.objects.slice(0, stage.objects.length), stage.objects);
    assert.ok(inspectBuildingApproaches(finished).every(c => c.forward && c.backward));
    const entry = scaledBuildingEntry(model);
    for (const part of parts.filter(p => p.id.includes('_post_') || p.id.includes('_foot_'))) {
      const [x] = localXZ(model, part.pos[0], part.pos[2]);
      assert.ok(Math.abs(x - entry.ramp.x) - part.size[0] / 2 > entry.ramp.width / 2 + 0.35);
    }
    assert.ok(finished.design_rationale.spatial_design.building_canopies.groups[0].clearance >= 2.8);
  }
});

test('pergolas persist through normalization/import, keep authored heights on regrounding and are repeatable', () => {
  const stage = placeBuildingCanopies(base()), parts = stage.objects.filter(isBuildingCanopy);
  assert.deepEqual(placeBuildingCanopies(stage).objects, stage.objects);
  const shape = ({ id, pos, size, rot, spatialAppearance, color }) => ({ id, pos, size, rot, spatialAppearance, color });
  assert.deepEqual(validateObjects(stage.objects).filter(isBuildingCanopy).map(shape), parts.map(shape));
  const restored = validateProjectImport(JSON.parse(JSON.stringify({ objects: stage.objects, metadata: { game_mode: 'free' } })), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(restored.objects.filter(isBuildingCanopy), parts);
  const pad = stage.objects.find(o => o.id === 'sp_build_house_pad'), moved = { ...pad, pos: [pad.pos[0], pad.pos[1] + 0.2, pad.pos[2]] };
  assert.deepEqual(regroundTerrainObjects(stage.objects, pad, moved, ASSETS.SEMANTIC_PREFABS).filter(isBuildingCanopy), parts);
  const manual = { ...parts[0], spatialAppearance: undefined, name: '手動の部材' };
  const edited = placeBuildingCanopies({ ...stage, objects: stage.objects.map(o => o.id === manual.id ? manual : o) });
  assert.deepEqual(edited.objects.find(o => o.id === manual.id), manual);
  assert.equal(edited.objects.filter(isBuildingCanopy).length, 0);
});

test('unsupported feet, occupied frontage and protected eye pairs reject the complete pergola', () => {
  const stage = base(), finished = placeBuildingCanopies(stage), foot = finished.objects.find(o => o.id.endsWith('_canopy_foot_-1'));
  const narrow = placeBuildingCanopies({ ...stage, objects: stage.objects.map(o => o.id === 'sp_build_house_pad' ? { ...o, size: [1, o.size[1], 1] } : o) });
  assert.equal(narrow.objects.filter(isBuildingCanopy).length, 0);
  const occupied = placeBuildingCanopies({ ...stage, objects: [...stage.objects, { ...foot, id: 'manual-wall', spatialAppearance: undefined }] });
  assert.equal(occupied.objects.filter(isBuildingCanopy).length, 0);
  const observers = [-1, 1].map((side, i) => ({ id: `observer${i}`, x: foot.pos[0], z: foot.pos[2] + side * 0.5, y: foot.pos[1] - 0.14, width: 0.1, depth: 0.1 }));
  const guarded = placeBuildingCanopies({ ...stage, areas: [...stage.areas, ...observers], plan: { ...stage.plan, requirements: { ...stage.plan.requirements,
    sightlines: [{ from: 'observer0', to: 'observer1', relation: 'visible' }] } } });
  assert.equal(guarded.objects.filter(isBuildingCanopy).length, 0);
  assert.equal(guarded.design_rationale.spatial_design.building_canopies.rejected[0].reason, 'sight');
});

test('mixed native rows form continuous covered streets in four orientations with clear entrances and supported walking beneath', () => {
  for (const side of ['north', 'south', 'east', 'west']) {
    const original = base(1, side, [1, 2, 3]), before = structuredClone(original.objects);
    const finished = placeBuildingCanopies(original), record = finished.design_rationale.spatial_design.building_canopies;
    assert.equal(record.groups.length, 3, side);
    assert.equal(record.links.length, 2, side);
    assert.deepEqual(record.rejected, []);
    assert.deepEqual(original.objects, before);
    assert.ok(inspectBuildingApproaches(finished).every(c => c.forward && c.backward));
    const roofs = finished.objects.filter(o => isBuildingCanopy(o) && o.id.endsWith('_roof'));
    assert.equal(roofs.length, 5);
    const pad = original.objects.find(o => o.id === 'sp_build_house_pad'), world = createSpatialWorld(finished.objects);
    assert.ok(roofs.every(r => Math.abs(r.pos[1] - roofs[0].pos[1]) < 1e-9));
    const spans = roofs.map(r => { const [x] = localXZ(pad, r.pos[0], r.pos[2]); return [x - r.size[0] / 2, x + r.size[0] / 2]; }).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < spans.length; i++) assert.ok(Math.abs(spans[i][0] - spans[i - 1][1]) < 1e-8, 'roof panels meet without missing sections');
    for (const roof of roofs) for (const dx of [-0.4, 0, 0.4]) {
      const [x, z] = worldXZ(roof, dx * roof.size[0], 0), feet = pad.pos[1] + pad.size[1] / 2;
      const floor = world.floor(x, z, feet);
      assert.ok(Number.isFinite(floor) && Math.abs(floor - feet) <= 0.6);
      assert.equal(world.dangerous(x, z, floor), false);
    }
    assert.deepEqual(placeBuildingCanopies(finished).objects, finished.objects);
    const shape = ({ id, pos, size, rot, spatialAppearance, color }) => ({ id, pos, size, rot, spatialAppearance, color });
    assert.deepEqual(validateObjects(finished.objects).filter(isBuildingCanopy).map(shape), finished.objects.filter(isBuildingCanopy).map(shape));
  }
});

test('an obstacle or protected eye ray in the row gap rejects the connector while keeping both supported frontage frames', () => {
  const original = base(1, 'south', [1, 2]), finished = placeBuildingCanopies(original);
  const roof = finished.objects.find(o => o.id.includes('_canopy_join_') && o.id.endsWith('_roof'));
  assert.ok(roof);
  const obstacle = { ...roof, id: 'manual-roof-obstacle', spatialAppearance: undefined };
  const occupied = placeBuildingCanopies({ ...original, objects: [...original.objects, obstacle] });
  assert.equal(occupied.design_rationale.spatial_design.building_canopies.groups.length, 2);
  assert.equal(occupied.design_rationale.spatial_design.building_canopies.links.length, 0);
  assert.ok(occupied.objects.includes(obstacle));
  const observers = [-1, 1].map((side, i) => ({ id: `roof_eye_${i}`, x: roof.pos[0], z: roof.pos[2] + side * (roof.size[2] / 2 + 0.1), y: roof.pos[1] - 1.65, width: 0.01, depth: 0.01 }));
  const guarded = placeBuildingCanopies({ ...original, areas: [...original.areas, ...observers], plan: { ...original.plan, requirements: {
    ...original.plan.requirements, sightlines: [{ from: 'roof_eye_0', to: 'roof_eye_1', relation: 'visible' }] } } });
  assert.equal(guarded.design_rationale.spatial_design.building_canopies.links.length, 0);
  assert.equal(guarded.design_rationale.spatial_design.building_canopies.rejected.at(-1).reason, 'sight');
});
