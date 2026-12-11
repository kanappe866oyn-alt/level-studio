import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { placePlazaFurniture } from '../src/core/spatialPlazaFurniture.js';
import { createSpatialWorld, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const make = (seed, version) => {
  const { plan, variation } = createProceduralTerrainLayout(seed, { version });
  const s = buildSpatialStage(plan); s.design_rationale.spatial_design.variation = variation; return s;
};
function walkShelter(objects, area, group) {
  const parts = objects.filter(o => o.id.startsWith(group.id + '_'));
  const roof = parts.find(o => o.id.endsWith('_roof')), back = parts.find(o => o.id.endsWith('_back'));
  const floor = objects.find(o => o.id === 'sp_area_' + area.id), alongX = area.width >= area.depth;
  for (const leg of parts.filter(o => o.id.includes('_leg_'))) for (const dx of [-.5,0,.5]) for (const dz of [-.5,0,.5]) {
    const [x,z] = worldXZ(leg, dx * leg.size[0], dz * leg.size[2]);
    const y = surfaceTop(floor, x, z); assert.notEqual(y,null); assert.ok(leg.pos[1] - leg.size[1]/2 <= y + 1e-8);
  }
  const y = surfaceTop(floor, roof.pos[0], roof.pos[2]);
  assert.ok(roof.pos[1] - roof.size[1]/2 - y >= 2.4);
  const sign = Math.sign(back.pos[alongX ? 2 : 0] - roof.pos[alongX ? 2 : 0]);
  const point = v => alongX ? [roof.pos[0],roof.pos[2]+sign*v] : [roof.pos[0]+sign*v,roof.pos[2]];
  const from = point(-1.3), to = point(-.35), world = createSpatialWorld(objects);
  let walker = {x:from[0], z:from[1], y, vy:0};
  for (const [a,b] of [[from,to],[to,from]]) {
    for (let i=0;i<40;i++) walker=advanceWalker(world,walker,(b[0]-a[0])/40,(b[1]-a[1])/40,.008);
    assert.ok(Math.hypot(walker.x-b[0],walker.z-b[1])<.03); assert.ok(Math.abs(walker.y-y)<.03);
  }
  assert.ok(world.blocked(back.pos[0],back.pos[2],y));
}
test('four market and cloister orientations admit usable shelters; bridge and terrace furniture remain compatible', () => {
  for (const seed of [0,3,6,12,8,20,32,56,2,5,11,17,1,4,7,22]) {
    const base = make(seed,22), next=placePlazaFurniture(base), old=placePlazaFurniture(make(seed,21));
    const family=base.design_rationale.spatial_design.variation.family;
    const groups=next.design_rationale.spatial_design.plaza_furniture.groups.filter(g=>g.rest);
    if (['market','cloister'].includes(family)) {assert.equal(groups.length,2,'seed '+seed); for(const g of groups) walkShelter(next.objects,next.areas.find(a=>a.id===g.areaId),g);}
    else assert.deepEqual(next.objects,old.objects);
    assert.deepEqual(placePlazaFurniture(next).objects,next.objects);
  }
});
test('occupied, unsupported and unknown-family sites do not acquire new shelters', () => {
  const base=make(8,22), next=placePlazaFurniture(base), g=next.design_rationale.spatial_design.plaza_furniture.groups.find(g=>g.rest);
  const roof=next.objects.find(o=>o.id===g.id+'_roof');
  const obstacle={...roof,id:'manual-roof',spatialAppearance:undefined};
  assert.ok(!placePlazaFurniture({...base,objects:[...base.objects,obstacle]}).objects.some(o=>o.id.startsWith(g.id+'_')));
  assert.ok(!placePlazaFurniture({...base,objects:base.objects.filter(o=>o.id!=='sp_area_court')}).objects.some(o=>o.id.startsWith('sp_plaza_street_rest_')));
  base.design_rationale.spatial_design.variation.family='custom';
  assert.ok(!placePlazaFurniture(base).objects.some(o=>o.id.startsWith('sp_plaza_street_rest_')));
});
test('completed generation preserves authored sights, entrances, all portal directions, import and shelter walking', () => {
  const rows=[];
  for(const seed of [0,2,8]) {
    const {project:p}=createSampleProject({id:'spatial-varied',mode:'free',theme:'harbor'},{seed,version:22});
    const d=p.metadata.design_rationale.spatial_design, before=JSON.parse(fs.readFileSync(fixture('output/family-wayfinding-normal-'+seed+'.json')));
    assert.equal(d.variation.version,22);
    for(const o of before.objects.filter(o=>o.role==='landform' && o.id.startsWith('sp_area_'))) assert.deepEqual(p.objects.find(n=>n.id===o.id),o);
    assert.deepEqual(d.validation.sightlines,before.metadata.design_rationale.spatial_design.validation.sightlines);
    const imported=validateProjectImport(JSON.parse(JSON.stringify(p)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);assert.deepEqual(imported.objects,p.objects);
    const r=recheckSpatialStage(p.objects,d);assert.ok(r.passed,r.issues.join('\n'));assert.equal(r.terrainJoins.walking.passedDirections,d.plan.connections.length*12);assert.ok(r.buildingApproaches.every(b=>b.passed));
    const areas=make(seed,22).areas;
    const groups=d.plaza_furniture.groups.filter(g=>g.rest);for(const g of groups)walkShelter(p.objects,areas.find(a=>a.id===g.areaId),g);
    fs.writeFileSync('output/family-shelters-'+seed+'.json',JSON.stringify(p));
    rows.push({seed,objects:p.objects.length,shelters:groups.length,routes:r.routes,entrances:r.buildingApproaches.length,portalDirections:r.terrainJoins.walking.passedDirections});
  }
  fs.writeFileSync('output/family-shelters-summary.json',JSON.stringify({passed:true,version:22,rows},null,2));
});
