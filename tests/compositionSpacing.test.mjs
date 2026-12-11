import test from 'node:test';
import assert from 'node:assert/strict';
import {orientedFootprintGap,describeFootprintSpacing} from '../src/core/compositionFootprints.js';
import {describeGeneratedComposition} from '../src/core/generatedComposition.js';
import {worldXZ,getBounds} from '../src/core/spatialGeometry.js';
import {captureCompositionSpacing,inspectCompositionSpacing,compositionReviewTargets,validateCompositionReview,compositionMemberKey} from '../src/core/compositionReview.js';
import {validateObjects} from '../src/core/rules.js';
const box=(id,role,x,z,size=[1,1,1],angle=0)=>({id,role,type:'box',pos:[x,size[1]/2,z],size,rot:[0,angle,0]});
const ground={...box('g','ground',0,0,[20,1,18]),pos:[0,-.5,0]};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('a connected tiny patch cannot replace the AI planned extent with a floor or canopy',()=>{
  const plants=[box('a','plant',-.5,0),box('b','plant',.5,0)];
  const objects=[ground,box('tree','tree',0,0,[12,7,10]),box('floor','platform',0,0,[18,.1,16]),...plants];
  const group={label:'植栽帯',purpose:'奥行きのある低い植栽',object_ids:['tree','floor','a','b'],spacing_layer:'understory',max_gap:.2,target_span:[4,3]};
  const {contracts,issues}=captureCompositionSpacing([group],objects);
  assert.deepEqual(issues,[]);
  const report=describeGeneratedComposition(objects,{groups:[group]});
  assert.equal(report.groups[0].layers.understory.largestConnectionGap,0);
  assert.match(inspectCompositionSpacing(contracts,report)[0],/広がりは\[2,1\]/);
  const reduced={...group,target_span:[2,1]};
  assert.match(inspectCompositionSpacing(contracts,describeGeneratedComposition(objects,{groups:[reduced]}))[0],/縮めて合格/);
  const expanded=[...objects,...[-1,0,1,2].flatMap((x,i)=>[-1,0,1].map((z,j)=>box(`more${i}${j}`,'plant',x,z)))];
  assert.deepEqual(inspectCompositionSpacing(contracts,describeGeneratedComposition(expanded,{groups:[{...group,object_ids:expanded.filter(o=>o.role==='plant').map(o=>o.id)}]})),[]);
  assert.deepEqual(group.target_span,[4,3]);
});

test('span plans handle single instances, legacy data, invalid spans and intentional sparse scenes',()=>{
  const a=box('a','plant',0,0),objects=[ground,a],group={label:'帯',object_ids:['a'],spacing_layer:'understory',max_gap:.2,target_span:[4,2]};
  const plan=captureCompositionSpacing([group],objects);
  assert.equal(plan.contracts.length,1);
  assert.match(inspectCompositionSpacing(plan.contracts,describeGeneratedComposition(objects,{groups:[group]}))[0],/広がり/);
  assert.equal(captureCompositionSpacing([{...group,spacing_layer:'none',target_span:[0,0]}],objects).contracts.length,0);
  const {target_span:_span,...legacy}=group;
  assert.equal(captureCompositionSpacing([legacy],objects).contracts.length,0);
  for(const span of [[-1,2],[1],null,[Infinity,2],[201,2]])assert.ok(captureCompositionSpacing([{...group,target_span:span}],objects).issues.length);
});

test('rotated parallel thin footprints retain their actual gap when world boxes overlap',()=>{
  const a=box('a','prop',0,0,[6,1,.4],Math.PI/4), b=box('b','prop',Math.SQRT2,Math.SQRT2,[6,1,.4],Math.PI/4);
  const aa=getBounds(a),bb=getBounds(b);assert.ok(aa.maxX>bb.minX&&aa.maxZ>bb.minZ);
  close(orientedFootprintGap(a,b),1.6);close(orientedFootprintGap(b,a),1.6);
  const transformed=[a,b].map(o=>{const [x,z]=worldXZ({pos:[17,0,-31],rot:[0,.63,0]},o.pos[0],o.pos[2]);return {...o,pos:[x,o.pos[1],z],rot:[0,o.rot[1]+.63,0]};});
  close(orientedFootprintGap(...transformed),1.6);
  close(orientedFootprintGap(a,a),0);
  close(orientedFootprintGap(box('flat','prop',0,0,[8,1,.3]),box('upright','prop',6,0,[8,1,.3],Math.PI/2)),1.85);
});

test('connection gaps expose isolated pairs even when every individual has a touching neighbour',()=>{
  const objects=[-4,-3,3,4].map((x,i)=>box(`p${i}`,'plant',x,0));
  const before=JSON.stringify(objects),report=describeFootprintSpacing(objects);
  assert.ok(report.nearest.every(r=>r.footprintGap===0));
  assert.equal(report.largestConnectionGap,5);
  assert.equal(report.connectionGaps[0].footprintGap,5);
  assert.equal(JSON.stringify(objects),before);assert.equal(report.passed,undefined);
  assert.equal(describeFootprintSpacing([]).largestConnectionGap,null);
  assert.equal(describeFootprintSpacing([objects[0]]).nearest[0].nearestId,null);
});

test('a room-wide wooden platform does not count as furnished coverage or erase the gap to a remote pot',()=>{
  const floor=box('floor','platform',0,0,[20,.2,18]);
  const objects=[ground,floor,box('sofa','prop',-4,0,[2,1,1]),box('pot','prop',4,0,[.2,.5,.2])];
  const r=describeGeneratedComposition(objects,{groups:[{label:'休憩',purpose:'家具と鉢植えを近くに',object_ids:['floor','sofa','pot']}]});
  assert.equal(r.subjectCount,2);assert.ok(r.footprintFraction<.03);
  assert.ok(r.nearest.every(n=>!['g','floor'].includes(n.nearestId)));
  close(r.groups[0].layers.furnishings.largestConnectionGap,6.9);
  assert.ok(!r.groups[0].subjectIds.includes('floor'));
  const tilted=describeGeneratedComposition([ground,{...floor,rot:[.1,0,0]},objects[2],objects[3]]);
  assert.equal(tilted.subjectCount,2,'a pitched floor is still a floor for composition, regardless of its walkability');
  const withPond=describeGeneratedComposition([...objects,box('pond','water',0,0,[18,.2,16])]);
  assert.equal(withPond.layers.furnishings.count,2);assert.equal(withPond.layers.landscape.count,1);
});

test('a wide canopy cannot hide the gap between low plants in the same claimed planting bed',()=>{
  const plants=[box('flower1','plant',-2,0,[.4,.6,.4]),box('flower2','plant',2,0,[.4,.6,.4])];
  const r=describeGeneratedComposition([ground,box('tree','tree',0,0,[8,6,8]),...plants],{groups:[{label:'植栽帯',purpose:'低い花の連続',object_ids:['tree','flower1','flower2']}]});
  assert.equal(r.layers.canopy.count,1);assert.equal(r.layers.understory.count,2);
  assert.ok(r.layers.canopy.groundFootprintFraction>r.layers.understory.groundFootprintFraction);
  close(r.groups[0].layers.understory.largestConnectionGap,3.6);
  assert.equal(r.groups[0].layers.canopy.largestConnectionGap,null);
  assert.equal(r.issues,undefined);
});

test('authored spacing contracts survive repairs and cannot be relaxed by deleting members or increasing the bound',()=>{
  const objects=[ground,box('a','plant',-2,0),box('b','plant',2,0)],group={label:'植栽帯',purpose:'連続',object_ids:['a','b'],spacing_layer:'understory',max_gap:.2};
  const captured=captureCompositionSpacing([group],objects);assert.deepEqual(captured.issues,[]);
  const partial=captureCompositionSpacing([group,{label:'単体',object_ids:['a'],spacing_layer:'understory',max_gap:1}],objects);
  assert.deepEqual(partial.issues,[]);assert.deepEqual(partial.contracts,captured.contracts);
  const report=gs=>describeGeneratedComposition(objects,{groups:gs});
  assert.match(inspectCompositionSpacing(captured.contracts,report([group]))[0],/3m/);
  assert.match(inspectCompositionSpacing(captured.contracts,report([{...group,max_gap:10}]))[0],/目標の距離/);
  assert.match(inspectCompositionSpacing(captured.contracts,report([{...group,object_ids:['a']}]))[0],/欠落/);
  const moved=[objects[0],objects[1],{...objects[2],pos:[-.8,.5,0]}];
  assert.deepEqual(inspectCompositionSpacing(captured.contracts,describeGeneratedComposition(moved,{groups:[group]})),[]);
  const renamed=moved.map(o=>o.id==='b'?{...o,id:'new_b'}:o);
  assert.deepEqual(inspectCompositionSpacing(captured.contracts,describeGeneratedComposition(renamed,{groups:[{...group,object_ids:['a','new_b']}]})),[],'new-generation internal IDs may change without losing the actual model membership');
  const separate=captureCompositionSpacing([{...group,spacing_layer:'none',max_gap:0}],objects);assert.deepEqual(separate.contracts,[]);
  assert.deepEqual(captureCompositionSpacing([{label:'old',object_ids:['a','b']}],objects),{contracts:[],issues:[]});
  assert.ok(captureCompositionSpacing([{...group,max_gap:NaN}],objects).issues.length);
});

test('raw surface primitives and their normalized forms have the same spacing identity',()=>{
 const raw={...box('table','prop',0,0,[1.2,.4,.7]),variant:10,surface:'wood'};
 const normalized=validateObjects([raw]).find(o=>o.id===raw.id);
 assert.equal(compositionMemberKey(raw),'primitive:prop/box');assert.equal(compositionMemberKey(normalized),compositionMemberKey(raw));
 assert.equal(compositionMemberKey({...raw,surface:undefined}),'prop/10');
});

test('composition review must cite the actual longest connecting gap and preserve sparse design decisions',()=>{
  const objects=[ground,box('a','plant',-2,0),box('b','plant',2,0)],groups=[{label:'離れた展示',purpose:'間を広く空ける',object_ids:['a','b']}];
  const report=describeGeneratedComposition(objects,{groups}),[t]=compositionReviewTargets(report);
  const c={groupIndex:0,layer:'understory',fromId:t.from,toId:t.to,gap:t.footprintGap,passed:true,detail:'展示を隔てる余白の指定なのでこの距離を保つ'};
  assert.equal(validateCompositionReview([c],report)[0].passed,true);
  assert.throws(()=>validateCompositionReview(undefined,report),/欠落/);
  assert.throws(()=>validateCompositionReview([{...c,gap:0}],report),/観測値/);
  assert.throws(()=>validateCompositionReview([{...c,toId:'invented'}],report),/観測値/);
});
