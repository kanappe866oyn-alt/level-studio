import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { terrainAreaStructure } from '../src/core/terrainAreaStructure.js';
import { bridgeMemberHasClearance } from '../src/core/terrainBridgeStructure.js';
import { isWalkable, getCollisionParts, createSpatialWorld } from '../src/core/spatialGeometry.js';
import ASSETS from '../src/assets.json' with {type:'json'};

test('96 plans retain graph and height while only rule24 cloisters resize courts and preserve old replay',()=>{
 for(let seed=0;seed<96;seed++){
  const old=createProceduralTerrainLayout(seed,{version:23}),next=createProceduralTerrainLayout(seed,{version:24});
  assert.equal(next.variation.version,24);assert.deepEqual(validateSpatialPlan(next.plan),next.plan);
  if(next.variation.family!=='cloister'){assert.deepEqual(next.plan,old.plan);continue;}
  assert.equal(next.plan.sharedSupportJoints,true);assert.deepEqual(next.plan.requirements,old.plan.requirements);
  assert.deepEqual(next.plan.connections,old.plan.connections);
  assert.deepEqual(next.plan.areas.map(({width:_w,depth:_d,...a})=>a),old.plan.areas.map(({width:_w,depth:_d,...a})=>a));
  const size=id=>{const a=next.plan.areas.find(a=>a.id===id);return [a.width,a.depth].sort((a,b)=>a-b);};
  assert.deepEqual(size('court'),[22,24]);assert.deepEqual(size('sky_gallery'),[8,20]);assert.deepEqual(size('west_lane'),[10,24]);
  assert.deepEqual(createProceduralTerrainLayout(seed,{version:23}),old);
 }
 const saved=JSON.parse(fs.readFileSync(fixture('output/front-gardens-8.json')));assert.deepEqual(createProceduralTerrainLayout(8,{version:23}).plan,saved.metadata.design_rationale.spatial_design.plan);
 for(const value of ['yes',1,null])assert.throws(()=>validateSpatialPlan({...createProceduralTerrainLayout(8,{version:24}).plan,sharedSupportJoints:value}));
 const plan=createProceduralTerrainLayout(8,{version:24}).plan;assert.throws(()=>validateSpatialPlan({...plan,foundation:undefined}));
});

test('wide-court frames require explicit joints and keep lower standing space, walls and eye rays protected',()=>{
 for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const d={id:'sp_area_upper',role:'landform',type:'box',pos:[0,5.85,0],size:[20,.3,8],rot:[0,yaw,0],terrainProfile:{seed:0,relief:0,edgeRoughness:0}};
  const l={id:'low',role:'bridge',type:'box',pos:[0,-.15,0],size:[24,.3,22],rot:[0,yaw,0]};
  const joint={sharedSupportJoints:true};assert.deepEqual(terrainAreaStructure(d,[d,l]),[]);
  const parts=terrainAreaStructure(d,[d,l],[],[],undefined,joint);assert.equal(parts.length,18);
  assert.ok(parts.every(p=>bridgeMemberHasClearance(p,[d,l])));
  const beam={id:'sp_neighbor_support_long_0',role:'wall',pos:[0,5.54,0],size:[40,.32,40],rot:[0,0,0],spatialAppearance:{category:'support',moduleId:'bridge_structure'}};
  assert.equal(terrainAreaStructure(d,[d,l],[beam],[],undefined,joint).length,18);
  assert.deepEqual(terrainAreaStructure(d,[d,l],[{...beam,spatialAppearance:undefined}],[],undefined,joint),[]);
  assert.deepEqual(terrainAreaStructure(d,[d,l],[{...beam,size:[40,.8,40]}],[],undefined,joint),[]);
  assert.deepEqual(terrainAreaStructure(d,[d,l],[],[[[-40,5.55,0],[40,5.55,0]]],undefined,joint),[]);
  assert.deepEqual(terrainAreaStructure(d,[d,{...l,pos:[0,4.85,0]}],[],[],undefined,joint),[]);
 }
});

test('four completed orientations rebuild real enlarged floors and supports with all routes, entrances, sights and imported portal walking',()=>{
 const rows=[],rotations=new Set();
 for(const seed of [8,20,32,56]){
  const {project:p}=createSampleProject({id:'spatial-varied',mode:'free',theme:'harbor'},{seed,version:24});const d=p.metadata.design_rationale.spatial_design;
  rotations.add(d.variation.rotation);assert.equal(d.variation.version,24);
  const a=d.plan.areas.find(a=>a.id==='court');assert.equal(a.width*a.depth,528);
  const old=createProceduralTerrainLayout(seed,{version:23}).plan.areas.find(a=>a.id==='court');assert.equal(old.width*old.depth,400);
  const world=createSpatialWorld(p.objects);for(const a of d.plan.areas)assert.ok(Math.abs(world.floor(a.gx*16,a.gz*16,a.level*4)-a.level*4)<.05,a.id);
  const frames=p.objects.filter(o=>o.id.startsWith('sp_area_sky_gallery_support_area_'));assert.equal(frames.length,18);
  const floors=p.objects.filter(isWalkable).flatMap(getCollisionParts);assert.ok(frames.every(p=>bridgeMemberHasClearance(p,floors)));
  const imported=validateProjectImport(JSON.parse(JSON.stringify(p)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);assert.deepEqual(imported.objects,p.objects);
  const r=recheckSpatialStage(imported.objects,d);assert.ok(r.passed,r.issues.join('\n'));assert.equal(r.routes,3);assert.ok(r.buildingApproaches.every(b=>b.passed));assert.equal(r.terrainJoins.walking.passedDirections,d.plan.connections.length*12);assert.ok(r.sightlines.every(s=>s.passed));
  fs.writeFileSync('output/cloister-rhythm-'+seed+'.json',JSON.stringify(p));rows.push({seed,rotation:d.variation.rotation,objects:p.objects.length,routes:r.routes,entrances:r.buildingApproaches.length,portalDirections:r.terrainJoins.walking.passedDirections,visibleSamples:r.sightlines.map(s=>s.visibleSamples)});
 }
 assert.equal(rotations.size,4);fs.writeFileSync('output/cloister-rhythm-summary.json',JSON.stringify({passed:true,version:24,rows},null,2));
});
