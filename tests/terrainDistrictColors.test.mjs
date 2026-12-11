import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { finishTerrainDistrictColors, TERRACE_DISTRICTS } from '../src/core/terrainDistrictColors.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const p = JSON.parse(readFileSync(fixture('output/terrace-courts-browser.json')));
const design = p.metadata.design_rationale.spatial_design;
const makeStage = () => ({ objects: structuredClone(p.objects), plan: design.plan,
  areas: design.plan.areas.map(a => ({ ...a, x: a.gx * 16, y: a.level * 4, z: a.gz * 16 })),
  design_rationale: { ...structuredClone(p.metadata.design_rationale), spatial_design: { ...structuredClone(design), variation: { ...design.variation, version: 14 } } } });
const geometry = objects => objects.map(({ color: _color, color2: _color2, color3: _color3, ...o }) => o);

test('version 14 retains the complete structural plans for 96 seeds', () => {
  for (let seed = 0; seed < 96; seed++) assert.deepEqual(createProceduralTerrainLayout(seed, { version: 14 }).plan, createProceduralTerrainLayout(seed, { version: 13 }).plan);
});

test('district colours follow area identities through rotation while preserving all physics and manual edits', () => {
  for (let turn = 0; turn < 4; turn++) {
    const stage = makeStage();
    for (const o of stage.objects) {
      for (let i = 0; i < turn; i++) [o.pos[0], o.pos[2]] = [-o.pos[2], o.pos[0]];
      o.rot[1] += turn * Math.PI / 2;
    }
    const snapshot = structuredClone(stage), after = finishTerrainDistrictColors(stage);
    assert.deepEqual(stage, snapshot);
    assert.deepEqual(geometry(after.objects), geometry(stage.objects));
    const record = after.design_rationale.spatial_design.terrain_wayfinding;
    assert.ok(record.districts.every(d => d.paintedObjects > 0));
    for (const d of TERRACE_DISTRICTS) for (const id of d.areas) assert.equal(after.objects.find(o => o.id === `sp_area_${id}`).color, d.floor);
    for (const o of after.objects.filter(o => o.buildingPlacement)) {
      const d = TERRACE_DISTRICTS.find(d => d.areas.includes(o.buildingPlacement.from));
      if (d) assert.deepEqual([o.color, o.color2, o.color3], [d.wall, d.roof, d.trim]);
    }
    after.objects.find(o => o.id === 'sp_area_market').color = '#123456';
    assert.equal(finishTerrainDistrictColors(after), after);
  }
  for (const variation of [{ version: 13, family: 'terraces' }, { version: 14, family: 'bridge' }]) {
    const stage = makeStage(); stage.design_rationale.spatial_design.variation = variation;
    assert.equal(finishTerrainDistrictColors(stage), stage);
  }
});

test('district finish imports and retains three routes, all entrances and full portal widths', () => {
  const stage = finishTerrainDistrictColors(makeStage());
  const next = { ...p, objects: stage.objects, metadata: { ...p.metadata, design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(next)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects, next.objects);
  const r = recheckSpatialStage(imported.objects, stage.design_rationale.spatial_design);
  assert.ok(r.passed, r.issues.join('\n')); assert.equal(r.routes, 3);
  assert.equal(r.terrainJoins.walking.passedDirections, 192);
  assert.equal(r.buildingApproaches.filter(b => b.passed).length, 10);
});
