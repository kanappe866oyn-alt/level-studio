import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { withRecessedFrontages } from '../src/core/buildingFrontages.js';
import { buildingKit, buildingPlotLayout } from '../src/core/buildingKit.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildingReservations, terrainFloorReservations } from '../src/core/proceduralBuildings.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const overlap = (a,b) => a.minX < b.maxX-0.01 && a.maxX > b.minX+0.01 && a.minZ < b.maxZ-0.01 && a.maxZ > b.minZ+0.01;
test('96 new recipes reserve recessed rows without occupying streets or neighbouring lots, retaining version 9 plans', () => {
  let changed = 0;
  for(let seed=0;seed<96;seed++) {
    const old=createProceduralTerrainLayout(seed,{version:9}).plan,snapshot=structuredClone(old);
    const next=createProceduralTerrainLayout(seed,{version:10}).plan;
    assert.deepEqual(next,withRecessedFrontages(old,seed)); assert.deepEqual(old,snapshot);
    assert.deepEqual(validateSpatialPlan(next),next);
    assert.deepEqual(next.areas,old.areas); assert.deepEqual(next.connections,old.connections);
    const floors=terrainFloorReservations(next);
    for(const plot of next.buildings.filter(p=>p.setbacks)) {
      changed++;
      assert.ok(plot.setbacks.includes(0)); assert.ok(plot.setbacks.some(v=>v>0));
      const own=buildingReservations(next,plot),others=next.buildings.filter(p=>p.id!==plot.id).flatMap(p=>buildingReservations(next,p));
      assert.ok(own.every(a=>[...floors,...others].every(b=>!overlap(a,b))));
    }
  }
  assert.ok(changed>50);
  const saved=JSON.parse(readFileSync(fixture('output/building-appearance-browser.json')));
  const design=saved.metadata.design_rationale.spatial_design;
  assert.deepEqual(createProceduralTerrainLayout(design.variation.seed,{version:9}).plan,design.plan);
});

test('native footprints fit the extended plot and move backwards by the specified amount in all four orientations', () => {
  for(const side of ['north','east','south','west']) {
    const plot={id:'row',variant:1,variants:[1,2,3],side,setbacks:[0,1.5,3]};
    const a={x:0,z:0,y:2,width:12,depth:12};
    const l=buildingPlotLayout(plot,a),front=l.lot[1]/2-1;
    for(let i=0;i<3;i++) {
      const unit=l.units[i];assert.deepEqual(unit.kit.size,buildingKit(plot.variants[i]).size);
      assert.ok(Math.abs(front-(unit.localZ+unit.kit.size[2]/2)-plot.setbacks[i])<1e-9);
      assert.ok(unit.localZ-unit.kit.size[2]/2>=-l.lot[1]/2+1-1e-9);
    }
  }
});

test('malformed setbacks cannot be silently truncated or produce a nonfinite layout', () => {
  const p=createProceduralTerrainLayout(8,{version:9}).plan;
  const n=p.buildings[0].variants.length;
  for(const setbacks of [[],[0],Array(n).fill(-1),Array(n).fill(3.1),Array(n).fill(NaN),Array(n).fill('1'),new Array(n)]) {
    assert.throws(()=>validateSpatialPlan({...p,buildings:p.buildings.map((b,i)=>i===0?{...b,setbacks}:b)}));
  }
});

test('finished recessed street fronts import with all entrances and physical portals; moving a recessed house is detected', () => {
  const project=JSON.parse(readFileSync(fixture('output/recessed-frontages-project.json')));
  const d=project.metadata.design_rationale.spatial_design;
  assert.equal(d.variation.version,10);
  const {objects}=validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  const report=recheckSpatialStage(objects,d);
  assert.ok(report.passed,JSON.stringify(report.issues)); assert.equal(report.routes,3);
  assert.equal(report.terrainJoins.walking.passedDirections,240); assert.equal(report.buildingApproaches.length,9);
  const plot=d.plan.buildings.find(p=>p.setbacks?.some(v=>v>0)),index=plot.setbacks.findIndex(v=>v>0);
  const id=`sp_build_${plot.id}_unit_${index+1}_model`,model=objects.find(o=>o.id===id); assert.ok(model);
  const areas=d.plan.areas.map(a=>({...a,x:a.gx*16,z:a.gz*16,y:a.level*4}));
  const broken=objects.map(o=>o.id===id?{...o,pos:[o.pos[0]+0.5,o.pos[1],o.pos[2]]}:o);
  assert.ok(inspectBuildingApproaches({objects:broken,plan:d.plan,areas}).some(r=>!r.passed&&r.reason.includes('寸法・向き・位置')));
});
