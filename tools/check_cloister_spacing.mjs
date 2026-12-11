import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with {type:'json'};
const read=name=>JSON.parse(fs.readFileSync(`output/cloister-spacing-${name}.json`));
const p=read('browser'),d=p.metadata.design_rationale.spatial_design;
assert.equal(d.variation.version,26);assert.equal(d.variation.seed,8);
// Allow engine rounding and the renderer's observed material-count annotation.
const comparable=v=>typeof v==='number'?Math.round(v*1e9)/1e9:Array.isArray(v)?v.map(comparable):v&&typeof v==='object'?
 Object.fromEntries(Object.entries(v).filter(([k])=>k!=='detectedColorCount').map(([k,n])=>[k,comparable(n)])):v;
assert.deepEqual(comparable(p.objects),comparable(read('8').objects));
const imported=validateProjectImport(p,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG),r=recheckSpatialStage(imported.objects,d);
assert.ok(r.passed,r.issues.join('\n'));assert.equal(r.routes,3);assert.equal(r.buildingApproaches.filter(b=>b.passed).length,10);
assert.equal(r.terrainJoins.walking.passedDirections,240);assert.ok(r.routeViews.every(v=>v.distance<100));
const matrix=read('summary');assert.equal(matrix.passed,true);assert.equal(matrix.rows.length,8);assert.equal(new Set(matrix.rows.map(r=>r.rotation)).size,4);
for(const row of matrix.rows) {assert.equal(row.routes,3);assert.ok(row.ramps>0);assert.ok(row.routeLengths.every(n=>n<100));}
const glb=read('export-report');assert.equal(glb.checked.length,p.objects.filter(o=>o.terrainProfile).length);
for(const phase of ['generate','restore']) {
 const native=read(`desktop-${phase}-report`);assert.equal(native.passed,true);assert.ok(native.bundleRoot.includes('0.1.19'));
 assert.equal(native.objects,1941);assert.equal(native.blockedExternalRequests,0);
 if(phase==='generate') {assert.equal(native.geometryWorker.portalDirections,240);assert.equal(native.geometryWorker.entrances,10);}
 else assert.equal(native.persistenceAcrossProcesses,true);
}
for(const [name,count] of [['tests',11],['legacy-tests',3]]) {
 const log=fs.readFileSync(`output/cloister-spacing-${name}.log`,'utf8');assert.match(log,new RegExp(`ℹ pass ${count}\\r?\\n`));assert.match(log,/ℹ fail 0/);
}
fs.writeFileSync('output/cloister-spacing-delivery-report.json',JSON.stringify({passed:true,version:26,desktop:'0.1.19',tests:14,
 plannedSeeds:192,profiles:matrix.rows,browser:{seed:8,objects:1941,entrances:10,portalDirections:240,glbBytes:glb.bytes},
 scope:'192設計、8配置の完成形（計4方向）、関連14テスト、実画面の保存・読込・GLB形状照合、Windows同梱生成・検査・圧縮保存・別プロセス復元。全配置×全方向、全テスト一括、競技バランスの評価ではない。'},null,2));
console.log('PASS eight cloister spacing profiles and ramps, browser JSON/GLB, Windows 0.1.19');
