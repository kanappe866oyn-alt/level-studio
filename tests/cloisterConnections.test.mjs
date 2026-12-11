import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateSpatialPlan } from '../src/core/spatialPlan.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const crossLinks = p => p.connections.filter(c => c.from === 'court' && ['west_lane', 'east_lane'].includes(c.to)).map(c => c.to);
test('192 seeds vary only optional court links, preserve the three main routes and replay rule24', () => {
  const patterns = new Set(), orientations = new Set();
  for (let seed=0;seed<192;seed++) {
    const old=createProceduralTerrainLayout(seed,{version:24});
    const next=createProceduralTerrainLayout(seed,{version:25});
    assert.equal(next.variation.version,25);
    assert.deepEqual(validateSpatialPlan(next.plan),next.plan);
    if(next.variation.family!=='cloister') { assert.deepEqual(next.plan,old.plan); continue; }
    const links=crossLinks(next.plan); patterns.add(JSON.stringify(links)); orientations.add(next.variation.rotation);
    assert.deepEqual(links,[['west_lane','east_lane'],['west_lane'],['east_lane'],[]][Math.floor(seed/12)%4]);
    assert.deepEqual(next.plan.areas,old.plan.areas);
    assert.deepEqual(next.plan.requirements,old.plan.requirements);
    for(const c of old.plan.connections.filter(c=>!(c.from==='court'&&['west_lane','east_lane'].includes(c.to)))) assert.ok(next.plan.connections.some(n=>JSON.stringify(n)===JSON.stringify(c)));
    // Every area still belongs to a cycle, including the upper return loop.
    for(const a of next.plan.areas) assert.ok(next.plan.connections.filter(c=>c.from===a.id||c.to===a.id).length>=2,a.id);
    assert.deepEqual(createProceduralTerrainLayout(seed,{version:24}),old);
  }
  assert.equal(patterns.size,4); assert.equal(orientations.size,4);
  const saved=JSON.parse(fs.readFileSync(fixture('output/cloister-rhythm-8.json')));
  // This fixture predates the rule24 prose correction from 20m to 24x22m.
  const {intent:_oldIntent,...savedPlan}=saved.metadata.design_rationale.spatial_design.plan;
  const {intent,...replay}=createProceduralTerrainLayout(8,{version:24}).plan;
  assert.match(intent,/低い24×22m/);assert.deepEqual(replay,savedPlan);
});

test('all four connection patterns generate, survive import and pass real portal walking and required sights', () => {
  const rows=[];
  for(const seed of [8,20,32,44]) {
    const {project:p}=createSampleProject({id:'spatial-varied',mode:'free',theme:'harbor'},{seed,version:25});
    const d=p.metadata.design_rationale.spatial_design;
    const imported=validateProjectImport(JSON.parse(JSON.stringify(p)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects,p.objects);
    const r=recheckSpatialStage(imported.objects,d);
    assert.ok(r.passed,r.issues.join('\n')); assert.equal(r.routes,3);
    assert.ok(r.buildingApproaches.every(b=>b.passed));assert.ok(r.sightlines.every(s=>s.passed));
    assert.equal(r.terrainJoins.walking.passedDirections,d.plan.connections.length*12);
    fs.writeFileSync(`output/cloister-connections-${seed}.json`,JSON.stringify(p));
    const row={seed,rotation:d.variation.rotation,crossLinks:crossLinks(d.plan),objects:p.objects.length,routes:r.routes,entrances:r.buildingApproaches.length,portalDirections:r.terrainJoins.walking.passedDirections,visibleSamples:r.sightlines.map(s=>s.visibleSamples)};
    rows.push(row);console.log(JSON.stringify(row));
  }
  fs.writeFileSync('output/cloister-connections-summary.json',JSON.stringify({passed:true,version:25,rows},null,2));
});
