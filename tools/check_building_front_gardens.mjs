import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const p=JSON.parse(fs.readFileSync('output/front-gardens-browser.json')),d=p.metadata.design_rationale.spatial_design;
assert.equal(d.variation.version,23);assert.equal(p.objects.length,1898);assert.equal(d.building_front_gardens.groups.length,18);
const plants=p.objects.filter(o=>o.id.startsWith('sp_front_garden_')&&o.role==='plant');assert.equal(plants.length,18);
for(const plant of plants){assert.equal(plant.spatialAppearance,undefined);assert.equal(plant.modelDimensions.path,'/plant/2.glb');const soil=p.objects.find(o=>o.id===plant.modelGrounding.surfaceId);assert.ok(soil.terrainProfile);assert.equal(soil.spatialAppearance,undefined);}
assert.deepEqual(validateProjectImport(JSON.parse(JSON.stringify(p)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,p.objects);
const report=recheckSpatialStage(p.objects,d);assert.ok(report.passed,report.issues.join('\n'));assert.equal(report.routes,3);assert.equal(report.buildingApproaches.filter(b=>b.passed).length,9);assert.equal(report.terrainJoins.walking.passedDirections,240);
const glb=JSON.parse(fs.readFileSync('output/front-gardens-export-report.json'));assert.equal(glb.frontGardens.length,72);assert.equal(glb.nativeModels.filter(o=>o.id.startsWith('sp_front_garden_')).length,18);
for(const phase of ['generate','restore']){const r=JSON.parse(fs.readFileSync('output/front-gardens-desktop-'+phase+'-report.json'));assert.equal(r.passed,true);assert.ok(r.bundleRoot.includes('0.1.14'));assert.equal(r.objects,1898);assert.equal(r.blockedExternalRequests,0);}
const logs=['fit','complete','recipe','recovery'].map(k=>fs.readFileSync('output/front-gardens-'+k+'-tests.log','utf8'));assert.ok(logs.every(s=>/ℹ fail 0/.test(s)));const tests=logs.reduce((sum,s)=>sum+Number(s.match(/ℹ pass (\d+)/)[1]),0);assert.equal(tests,20);
fs.writeFileSync('output/front-gardens-delivery-report.json',JSON.stringify({passed:true,version:23,desktop:'0.1.14',objects:1898,planters:18,routes:3,entrances:9,portalDirections:240,tests,glbBytes:glb.bytes,scope:'関連20テスト、実画面の保存・読込・全接続口と入口、GLB照合、Windows同梱生成・圧縮保存・復元。全テスト一括実行ではない。'},null,2));
console.log('PASS building front gardens, compressed recovery and Windows 0.1.14');
