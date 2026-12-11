import fs from 'node:fs';
import assert from 'node:assert/strict';
import { terrainContour } from '../src/core/terrainContours.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with {type:'json'};
const read=name=>JSON.parse(fs.readFileSync('output/'+name+'.json'));
const p=read('cloister-rhythm-browser'),d=p.metadata.design_rationale.spatial_design,old=read('front-gardens-8');
assert.equal(d.variation.version,24);assert.equal(d.variation.seed,8);assert.equal(d.plan.sharedSupportJoints,true);assert.match(d.plan.intent,/24×22/);
const paving=project=>project.objects.filter(o=>o.role==='landform'&&o.id.startsWith('sp_area_court')).reduce((sum,o)=>{
 const points=terrainContour(o);return sum+Math.abs(points.reduce((n,p,i)=>{const q=points[(i+1)%points.length];return n+p[0]*q[1]-p[1]*q[0]},0))/2;
},0);
assert.equal(paving(old),391);assert.equal(paving(p),519);
assert.deepEqual(d.plan.requirements,old.metadata.design_rationale.spatial_design.plan.requirements);
assert.deepEqual(d.plan.areas.map(a=>({id:a.id,gx:a.gx,gz:a.gz,level:a.level})),old.metadata.design_rationale.spatial_design.plan.areas.map(a=>({id:a.id,gx:a.gx,gz:a.gz,level:a.level})));
assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(p)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,p.objects);
const r=recheckSpatialStage(p.objects,d);assert.ok(r.passed,r.issues.join('\n'));assert.equal(r.routes,3);assert.equal(r.buildingApproaches.filter(b=>b.passed).length,9);assert.equal(r.terrainJoins.walking.passedDirections,240);
const glb=read('cloister-rhythm-export-report');assert.equal(glb.checked.length,p.objects.filter(o=>o.terrainProfile).length);
for(const phase of ['generate','restore']){const n=read('cloister-rhythm-desktop-'+phase+'-report');assert.equal(n.passed,true);assert.ok(n.bundleRoot.includes('0.1.15'));assert.equal(n.objects,1904);assert.equal(n.blockedExternalRequests,0);}
const tests=fs.readFileSync('output/cloister-rhythm-tests.log','utf8');assert.match(tests,/ℹ pass 13/);assert.match(tests,/ℹ fail 0/);
const legacy=fs.readFileSync('output/cloister-rhythm-legacy-tests.log','utf8');assert.match(legacy,/ℹ pass 2/);assert.match(legacy,/ℹ fail 0/);
const matrix=read('cloister-rhythm-summary');assert.equal(matrix.passed,true);assert.equal(new Set(matrix.rows.map(r=>r.rotation)).size,4);
fs.writeFileSync('output/cloister-rhythm-delivery-report.json',JSON.stringify({passed:true,version:24,desktop:'0.1.15',objects:p.objects.length,pavingBefore:paving(old),pavingAfter:paving(p),routes:3,entrances:9,portalDirections:240,tests:15,glbBytes:glb.bytes,scope:'96設計と4方向の完成形、関連15テスト、実画面の保存・読込・入口・全接続口、GLB照合とWindows同梱生成・保存・復元。対戦と景観品質の保証ではない。'},null,2));
console.log('PASS cloister geometry, 391 -> 519 square metres, all portals and Windows 0.1.15');
