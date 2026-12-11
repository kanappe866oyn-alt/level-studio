import test from 'node:test';
import assert from 'node:assert/strict';
import {compactReviewObjects,compactReviewComposition,compactReviewCoverage} from '../src/core/generationReviewContext.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {describeGeneratedComposition} from '../src/core/generatedComposition.js';
import {compositionReviewTargets} from '../src/core/compositionReview.js';
import {describeRequestedModelCoverage} from '../src/core/requestedModelCoverage.js';

const b=(id,role,x,z)=>({id,name:id,role,type:'box',variant:role==='plant'?13:1,material:0,pos:[x,.5,z],size:[1,1,1],rot:[0,0,0]});
test('review packing retains every actual pose, size, material, colour and shape across repeated and unique objects',()=>{
 const objects=[b('floor','ground',0,0),...Array.from({length:60},(_,i)=>b(`flower_${i}`,'plant',i%10,Math.floor(i/10))),{...b('painted','plant',1,2),color:'#ff00ff'},
   {...b('walk','path',0,0),type:'spline',points:[[0,0,0],[1,0,2],[2,0,0]],surface:'paving'},
   {...b('shape','prop',3,2),profile:{outline:[[-.5,-.5],[.5,-.5],[0,.5]],holes:[]},surface:'wood'}];
 const source=JSON.parse(serializeSceneForAI(objects,{compactTerrain:true})),before=structuredClone(objects),packed=compactReviewObjects(objects);
 const unpacked=packed.instances.map(([id,template,x,y,z,rx,ry,rz,name])=>({...packed.templates[template],id,name,pos:[x,y,z],rot:[rx,ry,rz]}));
 assert.deepEqual(unpacked,source);assert.deepEqual(objects,before);assert.ok(JSON.stringify(packed).length<JSON.stringify(source).length*.65);
});

test('review summaries keep measured groups, model counts and actual gap endpoints without repeated neighbour tables',()=>{
 const objects=[{...b('floor','ground',0,0),size:[30,1,30]},...Array.from({length:60},(_,i)=>b(`flower_${i}`,'plant',i%10,Math.floor(i/10)))];
 const groups=[{label:'帯',purpose:'層を作る',object_ids:objects.slice(1).map(o=>o.id),spacing_layer:'understory',max_gap:.2,target_span:[10,6]}];
 const report=describeGeneratedComposition(objects,{groups}),before=structuredClone(report),summary=compactReviewComposition(report),targets=compositionReviewTargets(report);
 assert.equal(summary.groups[0].memberCount,60);assert.equal(summary.groups[0].layers.understory.count,60);
 assert.deepEqual(summary.groups[0].layers.understory.localExtents,report.groups[0].layers.understory.localExtents);
 assert.equal(summary.groups[0].layers.understory.largestConnectionGap,report.groups[0].layers.understory.largestConnectionGap);
 assert.deepEqual(targets[0].members.map(m=>m.id).sort(),[targets[0].from,targets[0].to].sort());
 assert.deepEqual(report,before);assert.ok(JSON.stringify(summary).length<JSON.stringify(report).length*.3);
 const coverage=describeRequestedModelCoverage('花を植える。',objects),compact=compactReviewCoverage(coverage);
 assert.deepEqual(compact.terms.map(t=>t.matchingCount),coverage.terms.map(t=>t.matchingObjects.length));
});
