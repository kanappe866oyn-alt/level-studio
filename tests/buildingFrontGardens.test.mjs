import { fixture } from './support/fixtures.mjs';
import { createSampleProject } from '../src/core/sampleProjects.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { placeBuildingCanopies } from '../src/core/buildingCanopies.js';
import { placeBuildingFoundations } from '../src/core/buildingFoundations.js';
import { placeBuildingFrontGardens, isBuildingFrontGarden } from '../src/core/buildingFrontGardens.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { scaledBuildingEntry } from '../src/core/buildingKit.js';
import { localXZ, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
function base(variant=2,side='south') {
 const plan=createTerrainSpatialPlan();plan.areas=plan.areas.filter(a=>['entry','centre','goal'].includes(a.id));
 plan.connections=plan.connections.slice(0,2);plan.requirements={minimumRoutes:1,sightlines:[]};
 if(variant===3)plan.areas.forEach(a=>a.level=.5);
 plan.buildings=[{id:'house',from:side==='north'?'goal':side==='south'?'entry':'centre',side,variant}];
 const s=placeBuildingCanopies(placeBuildingFoundations(buildSpatialStage(plan)));s.design_rationale.spatial_design.variation={version:23,family:'terraces'};return s;
}
test('three native buildings in four directions have supported planters outside entrance ramps and usable approaches',()=>{
 for(const variant of [1,2,3])for(const side of ['north','south','east','west']){
  const s=base(variant,side),n=placeBuildingFrontGardens(s),model=s.objects.find(o=>o.buildingPlacement),entry=scaledBuildingEntry(model);
  const groups=n.design_rationale.spatial_design.building_front_gardens.groups;assert.equal(groups.length,2,variant+side);
  assert.deepEqual(n.objects.slice(0,s.objects.length),s.objects);assert.deepEqual(placeBuildingFrontGardens(n).objects,n.objects);
  assert.ok(inspectBuildingApproaches(n).every(r=>r.passed));
  const pad=s.objects.find(o=>o.id==='sp_build_house_pad');
  for(const p of n.objects.filter(isBuildingFrontGarden)){
   const [x,z]=localXZ(model,p.pos[0],p.pos[2]);assert.ok(Math.abs(x-entry.ramp.x)-p.size[0]/2>entry.ramp.width/2+.35);
   assert.ok(z+p.size[2]/2+.35<entry.ramp.near);
   for(const dx of [-.5,0,.5])for(const dz of [-.5,0,.5]){const [wx,wz]=worldXZ(p,dx*p.size[0],dz*p.size[2]);assert.ok(Math.abs(surfaceTop(pad,wx,wz)-(model.pos[1]-model.size[1]/2))<1e-8);}
   if(p.role==='plant'){assert.equal(p.spatialAppearance,undefined,'native shrub must use its GLB renderer');const soil=n.objects.find(o=>o.id===p.modelGrounding.surfaceId);assert.equal(soil.spatialAppearance,undefined,'soil must use the terrain renderer');assert.ok(Math.abs(p.pos[1]-p.size[1]/2-(soil.pos[1]+soil.size[1]/2)+.02)<1e-8);}
  }
 }
});
test('manual identifiers, occupied sites, missing supports and legacy or unknown recipes are preserved',()=>{
 const s=base(),n=placeBuildingFrontGardens(s),first=n.objects.find(o=>o.role==='wall' && isBuildingFrontGarden(o)),group=n.design_rationale.spatial_design.building_front_gardens.groups[0];
 for(const variation of [{family:'terraces'},{version:22,family:'terraces'},{version:23,family:'custom'}]){const old={...s,design_rationale:structuredClone(s.design_rationale)};old.design_rationale.spatial_design.variation=variation;assert.equal(placeBuildingFrontGardens(old),old);}
 const manual={...first,spatialAppearance:undefined};const edited=placeBuildingFrontGardens({...s,objects:[...s.objects,manual]});assert.equal(edited.objects.find(o=>o.id===manual.id),manual);assert.ok(!edited.design_rationale.spatial_design.building_front_gardens.groups.some(g=>g.id===group.id));
 const obstacle={...first,id:'manual-obstacle',role:'wall',spatialAppearance:undefined};assert.ok(!placeBuildingFrontGardens({...s,objects:[...s.objects,obstacle]}).design_rationale.spatial_design.building_front_gardens.groups.some(g=>g.id===group.id));
 assert.equal(placeBuildingFrontGardens({...s,objects:s.objects.filter(o=>o.id!=='sp_build_house_pad')}).objects.filter(isBuildingFrontGarden).length,0);
 const narrow={...s,objects:s.objects.map(o=>o.id==='sp_build_house_pad'?{...o,size:[1,o.size[1],1]}:o)};assert.equal(placeBuildingFrontGardens(narrow).objects.filter(isBuildingFrontGarden).length,0);
 const upper={...first,id:'upper-floor',role:'bridge',spatialAppearance:undefined,pos:[first.pos[0],first.pos[1]-.3,first.pos[2]],size:[1,.05,1]};assert.ok(!placeBuildingFrontGardens({...s,objects:[...s.objects,upper]}).design_rationale.spatial_design.building_front_gardens.groups.some(g=>g.id===group.id));
});
test('four completed family examples retain saved geometry, import, authored sights, every entrance and every portal direction',()=>{
 const rows=[];
 for(const seed of [0,2,8,43]){
  const p=JSON.parse(fs.readFileSync(fixture('output/front-gardens-'+seed+'.json'))),d=p.metadata.design_rationale.spatial_design;
  assert.equal(d.variation.version,23);assert.ok(d.building_front_gardens.groups.length>0);
  const previous=seed===43 ? createSampleProject({id:'spatial-varied',mode:'free',theme:'harbor'},{seed,version:22}).project : JSON.parse(fs.readFileSync(fixture('output/family-shelters-'+seed+'.json')));
  for(const o of previous.objects.filter(o=>o.id.startsWith('sp_area_')||o.buildingPlacement))assert.deepEqual(p.objects.find(n=>n.id===o.id),o);
  assert.deepEqual(d.validation.sightlines,previous.metadata.design_rationale.spatial_design.validation.sightlines);
  const imported=validateProjectImport(JSON.parse(JSON.stringify(p)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);assert.deepEqual(imported.objects,p.objects);
  const r=recheckSpatialStage(p.objects,d);assert.ok(r.passed,r.issues.join('\n'));assert.ok(r.buildingApproaches.every(b=>b.passed));assert.equal(r.terrainJoins.walking.passedDirections,d.plan.connections.length*12);
  rows.push({seed,objects:p.objects.length,planters:d.building_front_gardens.groups.length,routes:r.routes,entrances:r.buildingApproaches.length,portals:r.terrainJoins.walking.passedDirections});
 }
 fs.writeFileSync('output/front-gardens-summary.json',JSON.stringify({passed:true,version:23,rows},null,2));
});
