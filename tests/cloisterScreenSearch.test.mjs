import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placeTerrainLongSightScreens } from '../src/core/terrainLongSightScreens.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { worldXZ,localXZ } from '../src/core/spatialGeometry.js';
import ASSETS from '../src/assets.json' with {type:'json'};
const owned=o=>o.id.startsWith('sp_long_screen_')&&o.spatialAppearance?.moduleId?.startsWith('path_screen_long_');
const load=seed=>JSON.parse(fs.readFileSync(fixture(`output/cloister-spacing-${seed}.json`)));
const stage=p=>{const d=structuredClone(p.metadata.design_rationale);d.spatial_design.variation.version=27;const plan=d.spatial_design.plan;
 return {objects:structuredClone(p.objects),plan,areas:plan.areas.map(a=>({...a,x:a.gx*16,z:a.gz*16,y:a.level*4})),design_rationale:d};};

test('eight layouts reduce long rays with six groups, fit existing curbs, preserve every other object and pass imported real walking',()=>{
 const rows=[];
 for(const seed of [8,20,32,44,56,68,80,92]) {
  const p=load(seed),base=stage(p),original=structuredClone(base),next=placeTerrainLongSightScreens(base),d=next.design_rationale.spatial_design,r=d.long_sight_screens;
  assert.deepEqual(base,original);assert.deepEqual(next.objects.filter(o=>!owned(o)),base.objects.filter(o=>!owned(o)));
  assert.equal(r.version,2);assert.equal(r.groups.length,6);assert.equal(r.addedObjects,24);
  assert.equal(r.legacyAfterLongRays,p.metadata.design_rationale.spatial_design.long_sight_screens.afterLongRays);
  assert.ok(r.afterLongRays<r.legacyAfterLongRays);assert.equal(r.placement,'expanded');
  for(const group of r.groups) {
   const source=next.objects.find(o=>o.id===group.source);
   for(const part of next.objects.filter(o=>o.id.startsWith(`${group.id}_`))) for(const dx of [-.5,.5]) for(const dz of [-.5,.5]) {
    const [x,z]=worldXZ(part,part.size[0]*dx,part.size[2]*dz),[lx,lz]=localXZ(source,x,z);
    assert.ok(Math.abs(lx)<=source.size[0]/2+1e-8);assert.ok(Math.abs(lz)<=source.size[2]/2+1e-8);
   }
  }
  assert.deepEqual(placeTerrainLongSightScreens(next).objects,next.objects);
  const project={...p,objects:next.objects,metadata:{...p.metadata,design_rationale:next.design_rationale}};
  const imported=validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects,next.objects);
  const checked=recheckSpatialStage(imported.objects,d);assert.ok(checked.passed,checked.issues.join('\n'));assert.equal(checked.routes,3);
  assert.equal(checked.terrainJoins.walking.passedDirections,d.plan.connections.length*12);assert.ok(checked.buildingApproaches.every(b=>b.passed));
  assert.deepEqual(checked.sightlines.map(s=>s.visibleSamples),p.metadata.design_rationale.spatial_design.validation.sightlines.map(s=>s.visibleSamples));
  rows.push({seed,before:r.legacyAfterLongRays,after:r.afterLongRays,groups:r.groups.length,entrances:checked.buildingApproaches.length,portalDirections:checked.terrainJoins.walking.passedDirections});
 }
 fs.writeFileSync('output/cloister-screen-search-summary.json',JSON.stringify({passed:true,version:27,rows},null,2));
});

test('normal rule27 generation preserves rule26 geometry and old replay, including selected end panels',()=>{
 for(const seed of [8,56]) {
  const {project:p}=createSampleProject({id:'spatial-varied',mode:'free',theme:'harbor'},{seed,version:27}),old=load(seed),d=p.metadata.design_rationale.spatial_design;
  assert.equal(d.variation.version,27);assert.deepEqual(d.plan,old.metadata.design_rationale.spatial_design.plan);
  assert.deepEqual(p.objects.filter(o=>!owned(o)),old.objects.filter(o=>!owned(o)));
  assert.ok(d.long_sight_screens.afterLongRays<old.metadata.design_rationale.spatial_design.long_sight_screens.afterLongRays);
  if(seed===56) assert.ok(d.long_sight_screens.groups.some(g=>g.id.includes('edge_')));
  fs.writeFileSync(`output/cloister-screen-search-${seed}.json`,JSON.stringify(p));
 }
 const old=createSampleProject({id:'spatial-varied',mode:'free',theme:'harbor'},{seed:8,version:26}).project;
 assert.deepEqual(old.objects,load(8).objects);
 for(let seed=0;seed<96;seed++) assert.deepEqual(createProceduralTerrainLayout(seed,{version:27}).plan,createProceduralTerrainLayout(seed,{version:26}).plan);
});

test('manual identifiers and foreign walking decks remain protected under the expanded search',()=>{
 const base=stage(load(56)),selected=placeTerrainLongSightScreens(base),group=selected.design_rationale.spatial_design.long_sight_screens.groups.find(g=>g.id.includes('edge_'));
 const panel=selected.objects.find(o=>o.id===`${group.id}_panel`),manual={...panel,spatialAppearance:undefined};
 const guarded=placeTerrainLongSightScreens({...base,objects:[...base.objects,manual]});
 assert.deepEqual(guarded.objects.find(o=>o.id===manual.id),manual);
 assert.ok(!guarded.design_rationale.spatial_design.long_sight_screens.groups.some(g=>g.id===group.id));
 const deck={id:'foreign-walking-deck',role:'bridge',type:'box',pos:[panel.pos[0],panel.pos[1]-.3,panel.pos[2]],size:[3,.2,3],rot:[0,0,0],variant:1};
 const protectedDeck=placeTerrainLongSightScreens({...base,objects:[...base.objects,deck]});
 assert.ok(!protectedDeck.design_rationale.spatial_design.long_sight_screens.groups.some(g=>g.id===group.id));
 for(const variation of [{version:26,family:'cloister'},{version:27,family:'market'},{version:27,family:'bridge'}]) {
  const s=stage(load(8));s.design_rationale.spatial_design.variation=variation;
  assert.equal(placeTerrainLongSightScreens(s).design_rationale.spatial_design.long_sight_screens.version,1);
 }
});
