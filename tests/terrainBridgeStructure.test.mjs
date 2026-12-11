import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeStructureParts, articulatedPierParts, bridgeMemberHasClearance } from '../src/core/terrainBridgeStructure.js';
import { getBounds, worldXZ, surfaceTop } from '../src/core/spatialGeometry.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSettlementTerrainPlan } from '../src/core/spatialPlan.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

const deck = yaw => ({ id: 'deck', role: 'landform', type: 'box', pos: [0, 3.85, 0], size: [12, 0.3, 24], rot: [0, yaw, 0],
  terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, curve: { offset: 3, width: 4, flare: 0.75 } } });
const link = { rise: 0 };

test('curved structural beams stay below their deck and preserve a standing underpass in every orientation', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const d = deck(yaw), under = { id: 'under', role: 'bridge', pos: [0, -0.15, 0], size: [20, 0.3, 4], rot: [0, yaw, 0] };
    const members = bridgeStructureParts(d, link, [d, under]);
    assert.ok(members.length > 40);
    for (const m of members) {
      assert.ok(m.size.every(v => Number.isFinite(v) && v > 0));
      assert.ok(m.pos[1] + m.size[1] / 2 <= 3.7 + 1e-9);
      assert.ok(bridgeMemberHasClearance(m, [d, under]));
      assert.ok(surfaceTop(d, m.pos[0], m.pos[2]) !== null, 'no floating beam beside the deck');
      const b = getBounds(m); assert.ok(b.maxX > b.minX && b.maxZ > b.minZ);
    }
    const ray = y => [-10, 10].map(x => { const [wx, wz] = worldXZ(d, x, 0); return [wx, y, wz]; });
    assert.equal(members.some(m => segmentHitsBox(...ray(1.65), m)), false);
    assert.equal(members.some(m => segmentHitsBox(...ray(3.55), m)), true, 'beams have real collision and sight geometry');
    const raised = { ...under, pos: [0, 1.85, 0] };
    assert.deepEqual(bridgeStructureParts(d, link, [d, raised]), [], 'insufficient overhead space rejects a continuous beam assembly');
  }
  assert.deepEqual(bridgeStructureParts(deck(0), { rise: 4 }, []), []);
});

test('articulated piers remain inside the old support footprint with connected footing, shaft and capital', () => {
  const p = { id: 'pier', role: 'wall', type: 'box', pos: [5, 0.5, 4], size: [0.7, 7, 0.8], rot: [0, Math.PI / 3, 0] };
  const parts = articulatedPierParts(p), before = getBounds(p);
  assert.equal(parts.length, 3);
  assert.ok(parts[1].size[0] < p.size[0] && parts[1].size[2] < p.size[2]);
  parts.forEach((part, i) => {
    const bounds = getBounds(part);
    assert.ok(bounds.minX >= before.minX && bounds.maxX <= before.maxX && bounds.minZ >= before.minZ && bounds.maxZ <= before.maxZ);
    if (i) assert.ok(Math.abs(part.pos[1] - part.size[1] / 2 - parts[i - 1].pos[1] - parts[i - 1].size[1] / 2) < 1e-9);
  });
  assert.equal(parts[0].pos[1] - parts[0].size[1] / 2, -3);
  assert.equal(parts[2].pos[1] + parts[2].size[1] / 2, 4);
});

test('the settlement keeps route and sight requirements and saves editable structural members', () => {
  const stage = buildSpatialStage(createSettlementTerrainPlan()), supports = stage.objects.filter(o => o.spatialAppearance?.category === 'support');
  assert.ok(supports.length > 40);
  assert.ok(supports.some(o => o.id.includes('_support_long_')));
  assert.ok(supports.some(o => o.id.endsWith('_capital')));
  const report = inspectSpatialStage(stage);
  assert.deepEqual(report.issues, []);
  assert.equal(report.independentRoutes, 3);
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const imported = validateProjectImport(JSON.parse(JSON.stringify({ objects: stage.objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } })), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects.filter(o => o.spatialAppearance?.category === 'support'), supports);
  const normalized = validateObjects(stage.objects);
  for (const part of supports) assert.deepEqual(normalized.find(o => o.id === part.id).pos, part.pos, 'normalization must not ground overhead members onto the bridge deck');
  assert.ok(recheckSpatialStage(normalized, stage.design_rationale.spatial_design).passed);
});
