import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildStreetGateways } from '../src/core/streetGateways.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSettlementTerrainPlan } from '../src/core/spatialPlan.js';
import { getBounds, createSpatialWorld } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { applyTerrainMaterials } from '../src/core/terrainMaterials.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const before = JSON.parse(readFileSync(fixture('output/spatial-terrain-before-gateways.json'))).objects;
const stage = buildSpatialStage(createSettlementTerrainPlan());
const gates = stage.objects.filter(o => o.spatialAppearance?.moduleId === 'street_gateway');
const headers = gates.filter(o => o.id.endsWith('_header'));

test('gateway jambs replace existing wall ends without narrowing the original openings', () => {
  assert.ok(headers.length >= 3);
  const oldWorld = createSpatialWorld(before), world = createSpatialWorld(stage.objects);
  for (const header of headers) {
    const root = header.id.slice(0, -7), area = stage.areas.find(a => a.id === header.spatialAppearance.areaId);
    const side = root.slice(`sp_gate_${area.id}_`.length), along = ['north', 'south'].includes(side) ? 0 : 2;
    assert.equal(header.pos[1] - header.size[1] / 2, area.y + 2.8);
    for (let i = 0; i < 2; i++) {
      const original = before.find(o => o.id === `sp_wall_${area.id}_${side}_${i}`);
      const wall = stage.objects.find(o => o.id === original.id), post = gates.find(o => o.id === `${root}_post_${i}`);
      assert.ok(Math.abs(wall.size[along] + post.size[along] - original.size[along]) < 1e-9);
      const a = getBounds(original), b = getBounds(wall), c = getBounds(post);
      for (const axis of ['X', 'Z']) {
        assert.ok(Math.abs(Math.min(b[`min${axis}`], c[`min${axis}`]) - a[`min${axis}`]) < 1e-9);
        assert.ok(Math.abs(Math.max(b[`max${axis}`], c[`max${axis}`]) - a[`max${axis}`]) < 1e-9);
      }
    }
    for (let offset = -1.5; offset <= 1.5; offset += 0.1) {
      const p = [...header.pos]; p[along] += offset;
      assert.equal(world.blocked(p[0], p[2], area.y), oldWorld.blocked(p[0], p[2], area.y));
    }
  }
});

test('unsafe overhead assemblies are omitted and reapplying gateways does not duplicate them', () => {
  assert.deepEqual(buildStreetGateways(stage.objects, stage.areas, stage.connections, stage.plan.requirements), stage.objects);
  const raw = stage.objects.filter(o => !gates.includes(o)).map(o => before.find(b => b.id === o.id && o.id.startsWith('sp_wall_')) || o);
  const header = headers[0], area = stage.areas.find(a => a.id === header.spatialAppearance.areaId);
  const floor = { id: 'manual-upper-route', role: 'bridge', type: 'box', pos: [header.pos[0], area.y + 1.85, header.pos[2]], size: [8, 0.3, 8], rot: [0, 0, 0] };
  const rejected = buildStreetGateways([...raw, floor], stage.areas, stage.connections, stage.plan.requirements);
  assert.ok(!rejected.some(o => o.id === header.id));
  assert.deepEqual(rejected.find(o => o.id === floor.id), floor);
});

test('framed streets keep routes, sight requirements and authored heights after save and normalization', () => {
  assert.deepEqual(inspectSpatialStage(stage).issues, []);
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const objects = validateObjects(stage.objects);
  for (const g of gates) assert.deepEqual(objects.find(o => o.id === g.id).pos, g.pos);
  assert.ok(recheckSpatialStage(objects, stage.design_rationale.spatial_design).passed);
  const project = { objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, JSON.parse(JSON.stringify(objects)));
  assert.deepEqual(applyTerrainMaterials(stage.objects, stage.areas, stage.connections), stage.objects);
});
