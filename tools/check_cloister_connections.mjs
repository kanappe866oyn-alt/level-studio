import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with {type:'json'};
const read=name=>JSON.parse(fs.readFileSync(`output/cloister-connections-${name}.json`));
const p=read('browser'), d=p.metadata.design_rationale.spatial_design;
assert.equal(d.variation.version,25);assert.equal(d.variation.seed,20);
// V8 builds can differ in the last bit of computed railing angles.
const rounded=value=>typeof value==='number'?Math.round(value*1e9)/1e9:
  Array.isArray(value)?value.map(rounded):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).filter(([k])=>k!=='detectedColorCount').map(([k,v])=>[k,rounded(v)])):value;
assert.deepEqual(rounded(p.objects),rounded(read('20').objects));
const imported=validateProjectImport(p,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
const r=recheckSpatialStage(imported.objects,d);
assert.ok(r.passed,r.issues.join('\n'));assert.equal(r.routes,3);
assert.equal(r.buildingApproaches.filter(b=>b.passed).length,9);
assert.equal(r.terrainJoins.walking.passedDirections,228);
const matrix=read('summary');assert.equal(matrix.passed,true);
assert.equal(new Set(matrix.rows.map(row=>JSON.stringify(row.crossLinks))).size,4);
assert.deepEqual(matrix.rows.map(row=>row.portalDirections),[240,228,228,216]);
const exportReport=read('export-report');assert.equal(exportReport.checked.length,p.objects.filter(o=>o.terrainProfile).length);
for(const seed of [8,20]) for(const phase of ['generate','restore']) {
  const n=read(`desktop-${seed}-${phase}-report`);
  assert.equal(n.passed,true);assert.ok(n.bundleRoot.includes('0.1.16'));assert.equal(n.blockedExternalRequests,0);
  assert.equal(n.objects,seed===8?1904:1861);
  if(phase==='generate') {assert.equal(n.geometryWorker.passed,true);assert.equal(n.geometryWorker.portalDirections,seed===8?240:228);}
  else assert.equal(n.persistenceAcrossProcesses,true);
}
// The expensive four-result generation test passed on its first run. Other
// cases were rerun after updating version bounds and the historic prose check.
assert.match(fs.readFileSync('output/cloister-connections-tests.log','utf8'),/✔ all four connection patterns generate/);
for(const [name,count] of [['design-tests',1],['recipe-tests',9],['legacy-tests',2]]) {
 const log=fs.readFileSync(`output/cloister-connections-${name}.log`,'utf8');
 assert.match(log,new RegExp(`ℹ pass ${count}\\r?\\n`));assert.match(log,/ℹ fail 0/);
}
fs.writeFileSync('output/cloister-connections-delivery-report.json',JSON.stringify({passed:true,version:25,desktop:'0.1.16',tests:13,
  plannedSeeds:192,generatedPatterns:matrix.rows, browser:{seed:20,objects:p.objects.length,routes:3,entrances:9,portalDirections:228,glbBytes:exportReport.bytes},
  scope:'4接続パターンの完成生成・読込・実歩行、192設計、関連13件（修正後の個別再実行を含む）。Windows同梱版8・20の生成・検査・圧縮保存・別プロセス復元。全件一括検査、競技バランスと全方向の全パターンの完成形検査ではない。'},null,2));
console.log('PASS four cloister connection patterns, browser save/export, Windows 0.1.16 seeds 8 and 20');
