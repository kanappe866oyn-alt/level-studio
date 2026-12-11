import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with {type:'json'};
const read=name=>JSON.parse(fs.readFileSync(`output/cloister-screen-search-${name}.json`));
const p=read('browser'),d=p.metadata.design_rationale.spatial_design,s=d.long_sight_screens;
assert.equal(d.variation.version,27);assert.equal(d.variation.seed,8);assert.equal(s.legacyAfterLongRays,318);assert.equal(s.afterLongRays,304);
const comparable=v=>typeof v==='number'?Math.round(v*1e9)/1e9:Array.isArray(v)?v.map(comparable):v&&typeof v==='object'?
 Object.fromEntries(Object.entries(v).filter(([k])=>k!=='detectedColorCount').map(([k,n])=>[k,comparable(n)])):v;
assert.deepEqual(comparable(p.objects),comparable(read('8').objects));
const imported=validateProjectImport(p,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG),r=recheckSpatialStage(imported.objects,d);
assert.ok(r.passed,r.issues.join('\n'));assert.equal(r.routes,3);assert.equal(r.buildingApproaches.filter(b=>b.passed).length,10);
assert.equal(r.terrainJoins.walking.passedDirections,240);assert.deepEqual(r.sightlines.map(s=>s.visibleSamples),[63]);
const matrix=read('summary');assert.equal(matrix.passed,true);assert.equal(matrix.rows.length,8);
for(const row of matrix.rows) {assert.equal(row.groups,6);assert.ok(row.after<row.before);}
const glb=read('export-report');assert.equal(glb.checked.length,p.objects.filter(o=>o.terrainProfile).length);
for(const phase of ['generate','restore']) {
 const n=read(`desktop-${phase}-report`);assert.equal(n.passed,true);assert.ok(n.bundleRoot.includes('0.1.20'));assert.equal(n.objects,1941);assert.equal(n.blockedExternalRequests,0);
 if(phase==='generate') {assert.equal(n.geometryWorker.portalDirections,240);assert.equal(n.geometryWorker.entrances,10);}
 else assert.equal(n.persistenceAcrossProcesses,true);
}
for(const [name,count] of [['tests',10],['legacy-tests',2]]) {
 const log=fs.readFileSync(`output/cloister-screen-search-${name}.log`,'utf8');assert.match(log,new RegExp(`ℹ pass ${count}\\r?\\n`));assert.match(log,/ℹ fail 0/);
}
fs.writeFileSync('output/cloister-screen-search-delivery-report.json',JSON.stringify({passed:true,version:27,desktop:'0.1.20',tests:12,profiles:matrix.rows,
 browser:{objects:1941,groups:6,legacyLongRays:318,longRays:304,entrances:10,portalDirections:240,glbBytes:glb.bytes},
 scope:'8配置の保存後歩行・指定視線と通常生成2例、旧ルール再現、関連12テスト、実画面の保存・GLB照合、Windows同梱生成・検査・圧縮保存・別プロセス復元。全件一括検査・競技バランスの実証ではない。'},null,2));
console.log('PASS same six groups, long rays reduced across eight layouts, browser export and Windows 0.1.20');
