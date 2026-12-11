import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCompositionProgram,compositionProgramSchema,bindCompositionProgram,fitCompositionProgram,canPlanCompositionProgram,fitCompositionProgramCapacity} from '../src/core/compositionProgram.js';
const ground={id:'ground',role:'ground',type:'box',pos:[0,-.1,0],size:[12,.2,10],rot:[0,0,0]},stage={objects:[ground]},request='共同作業と休憩、歩く帯を組み合わせる。';
const region=(id,position,width,depth,usage='populate')=>({id,label:id,purpose:'同じ用途に使う',evidence:'共同作業と休憩、歩く帯',usage,position,yaw:0,width,depth,gap_width:usage==='populate'?1:0,gap_depth:usage==='populate'?1:0,min_assemblies:usage==='open'?0:usage==='one_place'?1:3});
test('space allocations can reserve circulation without overlapping functional regions or changing the ground',()=>{
 const program={intent:'使う範囲を先に決める',allocation_reason:'床を用途へ配分する',regions:[region('work',[-3,0,-1],4,6),region('walk',[0,0,0],1,9,'open'),region('rest',[3,0,2],3,3,'one_place')]},before=structuredClone({program,stage});
 assert.deepEqual(inspectCompositionProgram(program,stage,request),[]);assert.deepEqual({program,stage},before);
 const overlap=structuredClone(program);overlap.regions[1].width=3;assert.ok(inspectCompositionProgram(overlap,stage,request).some(s=>s.includes('work（')&&s.includes('walk（')));
 const outside=structuredClone(program);outside.regions[0].position[0]=-5;assert.ok(inspectCompositionProgram(outside,stage,request).some(s=>s.includes('四隅')));
});
test('assembly facing never rotates the world-aligned floor allocation, and wall thickness stays excluded',()=>{
 const r=region('work',[3.5,0,0],2,5);r.yaw=Math.PI/2;
 assert.deepEqual(inspectCompositionProgram({regions:[r]},stage,request),[]);r.position[0]=5.5;assert.ok(inspectCompositionProgram({regions:[r]},stage,request).length);
 const wall={id:'wall',role:'wall',type:'box',pos:[0,1.5,0],size:[.2,3,10],rot:[0,0,0]};assert.ok(inspectCompositionProgram({regions:[region('work',[0,0,0],3,3)]},{objects:[ground,wall]},request).some(s=>s.includes('壁 wall')));
});
test('region identities, source evidence and usage counts are validated before model placement',()=>{
 const r=region('work',[0,0,0],3,3);
 for(const changed of [{...r,evidence:'ユーザーが言っていない用途'},{...r,min_assemblies:0},{...r,usage:'open'},{...r,id:'__proto__'},{...r,position:[0,3,0]}])assert.ok(inspectCompositionProgram({regions:[changed]},stage,request).length);
 assert.ok(inspectCompositionProgram({regions:[r,r]},stage,request).some(s=>s.includes('id')));
});

test('evidence schema uses actual quotes and invalid quotes never skip geometry checks',()=>{
 const schema=compositionProgramSchema(request);assert.ok(schema.properties.regions.items.properties.evidence.enum.every(q=>request.includes(q)));
 const r={...region('bad',[20,0,0],3,3),evidence:'invented'},issues=inspectCompositionProgram({regions:[r]},stage,request);
 assert.ok(issues.some(s=>s.includes('evidence')));assert.ok(issues.some(s=>s.includes('四隅')));
});
test('region fitting records bounded translations without changing dimensions or planned counts',()=>{
 const program={regions:[region('a',[-2,0,0],3,3),region('b',[.8,0,0],3,3)]},before=structuredClone(program),fitted=fitCompositionProgram(program,stage,request);
 assert.deepEqual(inspectCompositionProgram(fitted,stage,request),[]);assert.deepEqual(program,before);assert.ok(fitted.geometry_fits.translations.length);
 for(const r of fitted.regions){const o=program.regions.find(o=>o.id===r.id);for(const k of ['width','depth','usage','min_assemblies'])assert.equal(r[k],o[k]);assert.ok(Math.hypot(r.position[0]-o.position[0],r.position[2]-o.position[2])<=2.000001);}
});
test('binding rotates a prototype while preserving world allocation axes and empty circulation',()=>{
 const r=region('a',[2,0,0],3,5,'one_place');r.yaw=Math.PI/2;
 const program={regions:[r,region('walk',[-2,0,0],1,8,'open')]},details={units:[{id:'a',target_span:[1,2],members:[{id:'m',position:[1,0,2],yaw:0}]}]},before=structuredClone(details),bound=bindCompositionProgram(program,details);
 assert.equal(bound.units.length,1);assert.equal(bound.units[0].placement_region.max_count,1);assert.deepEqual(bound.units[0].placements,[{position:[2,0,0],yaw:0}]);assert.ok(Math.abs(bound.units[0].members[0].position[0]-2)<1e-8);assert.ok(Math.abs(bound.units[0].members[0].position[2]+1)<1e-8);assert.deepEqual(details,before);
 assert.throws(()=>bindCompositionProgram(program,{units:[]}));assert.throws(()=>bindCompositionProgram(program,{units:[{id:'wrong'}]}));
});
test('vegetation and exact-coordinate requests keep their established planning path',()=>{
 assert.equal(canPlanCompositionProgram(stage,'家具で周囲まで作り込む。'),true);assert.equal(canPlanCompositionProgram(stage,'森は不要。室内を作り込む。'),true);assert.equal(canPlanCompositionProgram(stage,'花と下草の豊かな帯を作る。'),false);assert.equal(canPlanCompositionProgram(stage,'机の座標を固定する。'),false);
 assert.equal(canPlanCompositionProgram(stage,'幅11mの室内を作り込む。机を3台だけ。'),false);
});

test('capacity fitting keeps the allocated area, minimum, gaps and open regions while fitting measured prototypes',()=>{
 const program={regions:[{...region('work',[2,0,1],3,3),min_assemblies:2},region('open',[-3,0,0],1,8,'open')]},before=structuredClone(program);
 const fitted=fitCompositionProgramCapacity(program,{unitId:'work',minimum:2,footprint:[1.902,1.902],alternatives:[{width:2,depth:4.7}]},stage,request);
 assert.ok(fitted);assert.deepEqual(inspectCompositionProgram(fitted,stage,request),[]);assert.deepEqual(program,before);
 const work=fitted.regions[0];assert.ok(work.width*work.depth>=9);for(const k of ['min_assemblies','gap_width','gap_depth','usage'])assert.equal(work[k],program.regions[0][k]);assert.equal(fitted.geometry_fits.capacityAdjustments[0].source,'native_model_bounds');
 assert.deepEqual(fitted.regions.find(r=>r.id==='open'),program.regions.find(r=>r.id==='open'));
 assert.equal(fitCompositionProgramCapacity(program,{unitId:'open',alternatives:[{width:2,depth:2}]},stage,request),null);
 assert.equal(fitCompositionProgramCapacity(program,{unitId:'work',minimum:2,footprint:[20,20],alternatives:[{width:40,depth:20}]},stage,request),null);
});
