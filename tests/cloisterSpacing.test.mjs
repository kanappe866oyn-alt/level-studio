import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { bridgeMemberHasClearance } from '../src/core/terrainBridgeStructure.js';
import { isWalkable,getCollisionParts } from '../src/core/spatialGeometry.js';
import ASSETS from '../src/assets.json' with {type:'json'};

test('192 plans vary street-stack spacing with safe ramps and retain rule25 topology and replay',()=>{
 const profiles=new Set(),orientations=new Set();
 for(let seed=0;seed<192;seed++) {
  const old=createProceduralTerrainLayout(seed,{version:25}),next=createProceduralTerrainLayout(seed,{version:26});
  assert.equal(next.variation.version,26);assert.deepEqual(validateSpatialPlan(next.plan),next.plan);
  if(next.variation.family!=='cloister'){assert.deepEqual(next.plan,old.plan);continue;}
  const a=id=>next.plan.areas.find(a=>a.id===id),distance=(a,b)=>Math.hypot(a.gx-b.gx,a.gz-b.gz)*16;
  const west=distance(a('court'),a('west_lane')),east=distance(a('court'),a('east_lane'));
  profiles.add(`${west}:${east}`);orientations.add(next.variation.rotation);
  assert.ok([22,24,26].includes(west)&&[22,24,26].includes(east));
  for(const side of ['west','east']) {
   assert.equal(distance(a(`${side}_lane`),a(`${side}_upper`)),0);
   assert.equal(distance(a(`${side}_upper`),a(`${side}_corner`)),16);
   assert.equal(distance(a(`${side}_tower`),a(`north_${side}`)),16);
  }
  assert.deepEqual(next.plan.areas.map(({gx:_x,gz:_z,...a})=>a),old.plan.areas.map(({gx:_x,gz:_z,...a})=>a));
  assert.deepEqual(next.plan.requirements,old.plan.requirements);
  assert.deepEqual(next.plan.connections.map(c=>[c.from,c.to]),old.plan.connections.map(c=>[c.from,c.to]));
  for(const c of next.plan.connections.filter(c=>c.traversal==='ramp')) {
   const from=a(c.from),to=a(c.to),axis=from.gx===to.gx?'depth':'width';
   const run=distance(from,to)-(from[axis]+to[axis])/2;
   assert.ok(run>=Math.abs(from.level-to.level)*4*3,`${seed} ${c.from}:${c.to}`);
  }
  assert.deepEqual(createProceduralTerrainLayout(seed,{version:25}),old);
 }
 assert.equal(profiles.size,8);assert.equal(orientations.size,4);
 const saved=JSON.parse(fs.readFileSync(fixture('output/cloister-connections-20.json')));
 assert.deepEqual(createProceduralTerrainLayout(20,{version:25}).plan,saved.metadata.design_rationale.spatial_design.plan);
});

test('eight finished spacing profiles preserve stairs, slopes, underpass headroom, imports and verified routes',()=>{
 const rows=[];
 for(const seed of [8,20,32,44,56,68,80,92]) {
  const {project:p}=createSampleProject({id:'spatial-varied',mode:'free',theme:'harbor'},{seed,version:26});
  const d=p.metadata.design_rationale.spatial_design;
  const imported=validateProjectImport(JSON.parse(JSON.stringify(p)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects,p.objects);
  const r=recheckSpatialStage(imported.objects,d);assert.ok(r.passed,r.issues.join('\n'));assert.equal(r.routes,3);
  assert.ok(r.buildingApproaches.every(b=>b.passed));assert.ok(r.sightlines.every(s=>s.passed));
  assert.equal(r.terrainJoins.walking.passedDirections,d.plan.connections.length*12);
  const floors=p.objects.filter(isWalkable).flatMap(getCollisionParts);
  const sky=p.objects.filter(o=>o.id.startsWith('sp_area_sky_gallery_support_area_'));
  assert.equal(sky.length,18);assert.ok(sky.every(o=>bridgeMemberHasClearance(o,floors)));
  assert.ok(d.plan.connections.some(c=>c.traversal==='ramp'));assert.ok(d.plan.connections.some(c=>c.traversal==='stairs'));
  assert.ok(r.routeViews.every(v=>v.distance<100),'keep representative detours below 100m');
  fs.writeFileSync(`output/cloister-spacing-${seed}.json`,JSON.stringify(p));
  const row={seed,rotation:d.variation.rotation,objects:p.objects.length,routes:r.routes,entrances:r.buildingApproaches.length,
   portalDirections:r.terrainJoins.walking.passedDirections,visibleSamples:r.sightlines.map(s=>s.visibleSamples),ramps:d.plan.connections.filter(c=>c.traversal==='ramp').length,
   routeLengths:r.routeViews.map(v=>v.distance),longRaysBefore:d.long_sight_screens.beforeLongRays,longRaysAfter:d.long_sight_screens.afterLongRays};
  rows.push(row);console.log(JSON.stringify(row));
 }
 assert.equal(new Set(rows.map(r=>r.rotation)).size,4);
 fs.writeFileSync('output/cloister-spacing-summary.json',JSON.stringify({passed:true,version:26,rows},null,2));
});
