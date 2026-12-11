import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateSpatialPlan, independentRouteCount } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import ASSETS from '../src/assets.json' with { type:'json' };

test('version 11 expands only the hillside family and retains legacy draw order and version 10 plans', () => {
  let hillsides=0;
  for(let seed=0;seed<96;seed++) {
    const old=createProceduralTerrainLayout(seed,{version:10}),current=createProceduralTerrainLayout(seed,{version:11});
    assert.equal(current.variation.rotation,old.variation.rotation); assert.equal(current.variation.mirrored,old.variation.mirrored);
    assert.deepEqual(validateSpatialPlan(current.plan),current.plan);
    assert.deepEqual(createProceduralTerrainLayout(seed,{version:11}),current);
    if(current.variation.family!=='terraces'){assert.deepEqual(current.plan,old.plan);continue;}
    hillsides++;
    assert.equal(old.plan.areas.length,7); assert.ok([7,8].includes(old.plan.connections.length));
    assert.equal(current.plan.areas.length,12); assert.ok([16,17].includes(current.plan.connections.length));
    assert.equal(independentRouteCount(current.plan.areas,current.plan.connections),3);
    const mid=current.plan.areas.find(a=>a.id==='south_market'); assert.equal(mid.level,0.5);
    const returnStreet=current.plan.areas.find(a=>a.id==='north_landing'); assert.equal(returnStreet.level,1);
  }
  assert.equal(hillsides,32);
  const saved=JSON.parse(readFileSync(fixture('output/recessed-frontages-browser.json')));
  const d=saved.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(d.variation.seed,{version:d.variation.version}).plan,d.plan);
});

test('four orientations walk every hillside connection and portal lane on the actual four floor levels', () => {
  const rotations=new Set();
  for(const seed of [1,4,7,22]) {
    const layout=createProceduralTerrainLayout(seed),stage=buildSpatialStage(layout.plan),world=createSpatialWorld(stage.objects);
    rotations.add(layout.variation.rotation);
    assert.deepEqual([...new Set(stage.areas.map(a=>a.y))].sort((a,b)=>a-b),[0,2,4,6]);
    for(const a of stage.areas)assert.ok(Math.abs(world.floor(a.x,a.z,a.y)-a.y)<0.05,`${seed}:${a.id}`);
    const r=inspectSpatialStage(stage);assert.deepEqual(r.issues,[],`seed ${seed}`);
    assert.equal(r.independentRoutes,3); assert.equal(r.terrainJoins.walking.passedDirections,stage.connections.length*12);
    assert.ok(inspectConnectionWalking(stage).every(c=>c.forward&&c.backward));
    assert.ok(recheckSpatialStage(validateObjects(stage.objects),stage.design_rationale.spatial_design).passed);
  }
  assert.equal(rotations.size,4);
});

test('finished hillside imports with three routes; missing transverse floor is detected although other routes survive', () => {
  const project=JSON.parse(readFileSync(fixture('output/terrace-crossings-project.json')));
  const d=project.metadata.design_rationale.spatial_design,{objects}=validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.equal(d.variation.version,11);
  const r=recheckSpatialStage(objects,d); assert.ok(r.passed,JSON.stringify(r.issues));assert.equal(r.routes,3);
  const broken=recheckSpatialStage(objects.filter(o=>o.id!=='sp_area_south_market'),d);
  assert.equal(broken.passed,false); assert.ok(broken.issues.some(s=>s.includes('中段の横断広場')));
});
