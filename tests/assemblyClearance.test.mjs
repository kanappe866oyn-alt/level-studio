import test from 'node:test';
import assert from 'node:assert/strict';
import {compileCompositionUnits} from '../src/core/compositionUnits.js';
import {nativeModelsIntersect} from '../src/core/nativeModelOverlap.js';
import {fitObjectClearance} from '../src/core/assemblyClearance.js';
import {inspectCollisions} from '../src/core/rules.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const floor={id:'floor',name:'床',role:'ground',type:'box',pos:[0,-.1,0],size:[30,.2,30],rot:[0,0,0],variant:1,material:0};
const coverage=()=>({mode:'single',width:0,depth:0,gap_width:0,gap_depth:0,stagger:false});
const member=(id,key,position=[0,0,0],extra={})=>({id,name:id,model_key:key,position,yaw:0,support_member:'',facing_member:'',coverage:coverage(),...extra});
const unit=(members,extra={})=>({id:'u',label:'使う場所',purpose:'実物の関係を保つ',spacing_layer:'none',max_gap:0,target_span:[0,0],placements:[{position:[0,0,0],yaw:0},{position:[6,0,3],yaw:Math.PI/2}],members,...extra});
const plan=u=>({overall_intent:'今回の用途',spatial_plan:'場所を設計する',tradeoffs:[],units:[u]});
const stage={objects:[floor],design_rationale:{overall_intent:'初期',key_decisions:[],tradeoffs:[]},ground_fit:{mode:'preserve',margin:0},atmosphere:{mode:'preserve'}};
const compile=(u,fit=true)=>{const p=plan(u),before=structuredClone(p),result=compileCompositionUnits(stage,p,{fitFurniture:fit});assert.deepEqual(p,before,'the AI plan is never edited');return result;};
const objectOf=(result,placement,id)=>result.draft.objects.find(o=>o.id===`u__${placement}__${id}`);
const workstation=()=>unit([member('desk','prop/11'),member('monitor','prop/23',[0,.75,0],{support_member:'desk'}),member('books','prop/72',[-.4,.75,0],{support_member:'desk',yaw:.5})]);

test('a tabletop sibling that the real mesh intersects slides clear on its own desk; nothing is resized or added',()=>{
 const raw=compile(workstation(),false),fit=compile(workstation());assert.deepEqual(fit.issues,[]);
 assert.equal(nativeModelsIntersect(objectOf(raw,1,'monitor'),objectOf(raw,1,'books')),true);
 assert.equal(inspectCollisions(raw.draft.objects).count>=2,true);
 for(const placement of [1,2]){
  const monitor=objectOf(fit,placement,'monitor'),books=objectOf(fit,placement,'books'),rawBooks=objectOf(raw,placement,'books');
  assert.equal(nativeModelsIntersect(monitor,books),false);assert.deepEqual(monitor.pos,objectOf(raw,placement,'monitor').pos);
  assert.deepEqual(books.size,rawBooks.size);assert.equal(books.pos[1],rawBooks.pos[1]);assert.equal(books.supportId,rawBooks.supportId);
  assert.ok(Math.hypot(books.pos[0]-rawBooks.pos[0],books.pos[2]-rawBooks.pos[2])<=.5+1e-9);
 }
 assert.deepEqual(inspectNativeModelPlacement(fit.draft.objects),[]);assert.deepEqual(inspectCollisions(fit.draft.objects),{count:0,pairs:[]});
 assert.equal(fit.draft.objects.length,raw.draft.objects.length);
 const record=fit.draft.design_rationale.generation_units.clearance;assert.equal(record.length,1);
 assert.deepEqual({unit:record[0].unitId,member:record[0].memberId,against:record[0].against},{unit:'u',member:'books',against:['monitor']});
 assert.ok(fit.changes.some(c=>c.id==='u__books__clearance'));
});

test('every placement of one assembly receives the same rigid correction, so rotated copies stay clear too',()=>{
 const fit=compile(workstation());
 const rel=placement=>{const desk=objectOf(fit,placement,'desk'),books=objectOf(fit,placement,'books'),yaw=desk.rot[1],dx=books.pos[0]-desk.pos[0],dz=books.pos[2]-desk.pos[2];
  return [Math.cos(yaw)*dx-Math.sin(yaw)*dz,Math.sin(yaw)*dx+Math.cos(yaw)*dz];};
 const [a,b]=[rel(1),rel(2)];assert.ok(Math.abs(a[0]-b[0])<1e-9&&Math.abs(a[1]-b[1])<1e-9);
});

test('a chair intersecting a corner desk is moved, not the desk that carries the tray, and keeps facing it',()=>{
 const u=unit([member('desk','prop/12'),member('chair','prop/4',[.3,0,.6],{yaw:Math.PI,facing_member:'desk'}),member('tray','prop/74',[-.3,.75,-.3],{support_member:'desk'})]);
 const raw=compile(u,false),fit=compile(u);assert.deepEqual(fit.issues,[]);
 assert.equal(nativeModelsIntersect(objectOf(raw,1,'desk'),objectOf(raw,1,'chair')),true);
 const desk=objectOf(fit,1,'desk'),chair=objectOf(fit,1,'chair');
 assert.equal(nativeModelsIntersect(desk,chair),false);assert.deepEqual(desk.pos,objectOf(raw,1,'desk').pos);
 assert.equal(chair.facingTargetId,'u__1__desk');assert.deepEqual(chair.size,objectOf(raw,1,'chair').size);
 assert.equal(inspectCollisions(fit.draft.objects).count,0);assert.deepEqual(inspectNativeModelPlacement(fit.draft.objects),[]);
 assert.deepEqual(fit.draft.design_rationale.generation_units.clearance.map(c=>c.memberId),['chair']);
});

test('strict placements and assemblies that already clear are untouched; the fit leaves a record only when it acts',()=>{
 const strict=compile(workstation(),false);assert.equal(strict.draft.design_rationale.generation_units.clearance,undefined);
 assert.equal(strict.draft.design_rationale.generation_units.version,1);
 const clear=unit([member('desk','prop/11'),member('monitor','prop/23',[0,.75,0],{support_member:'desk'}),member('books','prop/72',[-.8,.75,0],{support_member:'desk'})]);
 const fit=compile(clear);assert.deepEqual(fit.draft.design_rationale.generation_units.clearance,[]);
 assert.deepEqual(fit.draft.objects.map(o=>o.pos),compile(clear,false).draft.objects.map(o=>o.pos));
});

test('an overlap that no 50 cm correction can separate is returned to the AI with the members and positions, not delivered',()=>{
 const stacked=unit([member('first','prop/11'),member('second','prop/11',[.1,0,0])]);
 const result=compile(stacked);assert.strictEqual(result.draft,stage);
 assert.match(result.issues[0],/first\(prop\/11\).*second\(prop\/11\).*交差.*0\.5m/);
 assert.deepEqual(compile(stacked,false).issues,[]);
});

test('a member that carries others cannot be slid out from under them',()=>{
 const u=unit([member('desk','prop/11'),member('other','prop/11',[.1,0,0]),member('book','prop/72',[0,.75,0],{support_member:'desk'}),member('mug','prop/73',[.1,.75,0],{support_member:'other'})]);
 assert.ok(compile(u).issues.some(s=>s.includes('交差')));
});

// The ordinary AI path: final objects with the AI's own coordinates, no unit plan.
const prop=(id,variant,x,z,extra={})=>{const size=getModelDefault('prop',variant).size;return {id,name:id,role:'prop',variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
const assemble=(objects,options,request='')=>{const raw=structuredClone(objects),out=assembleGeneration(raw,validateObjects(raw),{requirements:[]},{request,...options});return out;};
const direct=()=>[floor,prop('desk',12,0,0),prop('chair',4,.3,.6,{rot:[0,Math.PI,0],facingTargetId:'desk'}),prop('monitor',23,-2,0),prop('books',72,-2.3,.04)];

test('direct AI coordinates get the same real-surface clearance in the shared assembly, keeping everything else',()=>{
 const raw=direct();raw[3].supportId='floor';
 const result=assemble(raw);assert.deepEqual(result.issues,[]);
 const by=id=>result.objects.find(o=>o.id===id),src=id=>raw.find(o=>o.id===id);
 assert.equal(nativeModelsIntersect(by('desk'),by('chair')),false);assert.equal(nativeModelsIntersect(by('monitor'),by('books')),false);
 assert.deepEqual(by('desk').pos,src('desk').pos);assert.deepEqual(by('chair').size,src('chair').size);assert.equal(result.objects.length,raw.length);
 assert.equal(by('chair').pos[1],src('chair').pos[1]);assert.ok(Math.hypot(by('chair').pos[0]-.3,by('chair').pos[2]-.6)<=.5+1e-9);
 const moved=result.changes.filter(c=>/表面が.*交差/.test(c.reason)).map(c=>c.id).sort();assert.deepEqual(moved,['books','chair']);
 assert.equal(inspectCollisions(result.objects).count,0);assert.deepEqual(inspectNativeModelPlacement(result.objects),[]);
});

test('requests that pin coordinates and floating-allowed assemblies are never slid',()=>{
 const raw=direct();raw[3].supportId='floor';
 for(const result of [assemble(raw,{},'椅子はX=0.3、Z=0.6に置く'),assemble(raw,{allowFloating:true})]){
  assert.deepEqual(result.objects.map(o=>o.pos),assemble(raw,{allowFloating:true}).objects.map(o=>o.pos));
  assert.equal(result.changes.some(c=>/表面が.*交差/.test(c.reason)),false);assert.ok(inspectCollisions(result.objects).count>=2);
 }
});

test('a model that carries something, or a shape not verified, is not moved by the shared assembly',()=>{
 const objects=[floor,prop('desk',11,0,0),prop('other',11,.1,0),{...prop('custom',11,.05,0),customModelUrl:'blob:custom'}];
 const result=assemble(objects);assert.deepEqual(result.objects.find(o=>o.id==='custom').pos,objects[3].pos);
 assert.ok(result.objects.every(o=>o.id==='other'||JSON.stringify(o.pos)===JSON.stringify(objects.find(p=>p.id===o.id).pos)));
});

test('a keyboard sunk into its desk is lifted onto the desktop; floor furniture under the desk is left where it is',()=>{
 const raw=[floor,prop('desk',11,0,0),prop('keyboard',24,0,.2),prop('bin',22,0,-.05)];
 const result=assemble(raw);assert.deepEqual(result.issues,[]);
 const by=id=>result.objects.find(o=>o.id===id),src=id=>raw.find(o=>o.id===id),top=by('desk').pos[1]+by('desk').size[1]/2;
 assert.ok(Math.abs(by('keyboard').pos[1]-by('keyboard').size[1]/2-top)<1e-9,'the keyboard rests on the desktop');
 assert.deepEqual([by('keyboard').pos[0],by('keyboard').pos[2]],[src('keyboard').pos[0],src('keyboard').pos[2]]);
 assert.deepEqual(by('keyboard').size,src('keyboard').size);assert.equal(by('keyboard').modelGrounding.surfaceId,'desk');
 assert.ok(result.changes.some(c=>c.id==='keyboard'&&/天板の上へ載せ直した/.test(c.reason)));
 assert.deepEqual(inspectNativeModelPlacement(result.objects),[]);assert.equal(inspectCollisions(result.objects).pairs.some(({ids})=>ids.includes('keyboard')&&ids.includes('desk')),false,'a resting object is not a collision');
 assert.equal(by('bin').pos[1],src('bin').pos[1],'a bin under a desk is floor furniture and is never lifted onto it');
});

test('on the ordinary path a pair deeper than 50 cm is separated within one metre; an assembly unit still hands it back to the AI',()=>{
 const sofa=prop('sofa',6,0,0),table=prop('table',10,0,.1);
 const result=assemble([floor,sofa,table]);assert.deepEqual(result.issues,[]);
 const by=id=>result.objects.find(o=>o.id===id),moved=Math.hypot(by('table').pos[0]-table.pos[0],by('table').pos[2]-table.pos[2]);
 assert.equal(nativeModelsIntersect(by('sofa'),by('table')),false);assert.deepEqual(by('sofa').pos,sofa.pos);
 assert.ok(moved>.5&&moved<=1+1e-9,`moved ${moved}`);assert.deepEqual(by('table').size,table.size);
 const stacked=unit([member('first','prop/6'),member('second','prop/10',[0,0,.1])]);
 assert.match(compile(stacked).issues[0]??'',/0\.5m/);
 // the AI cannot see the surfaces and hands the same positions back: the message names a spot that is clear
 const hint=/例えば(\w+)をローカル位置\[(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\]へ動かすと交差しません/.exec(compile(stacked).issues[0]??'');
 assert.ok(hint,'a suggested clear position is named');
 const [,moverId,x,y,z]=hint,suggested=unit([member('first','prop/6'),member('second','prop/10',[0,0,.1])]);
 suggested.members.find(m=>m.id===moverId).position=[+x,+y,+z];
 assert.deepEqual(compile(suggested).issues,[],'the suggested position really is clear');
});

// Plants and trees are movable too, but only the foliage steps aside: its solid core is what the review counts.
const plantAt=(id,variant,x,z,extra={})=>{const size=getModelDefault('plant',variant).size;return {id,name:id,role:'plant',variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
test('a shrub whose core cuts a verified hall steps aside on the ordinary path; the hall, the shrub size and its footing are kept',()=>{
 const hall=prop('hall',83,0,0),shrub=plantAt('shrub',16,-2.1,0),far=plantAt('far',16,-9,6);
 assert.equal(nativeModelsIntersect(hall,shrub),true);
 const result=assemble([floor,hall,shrub,far]);assert.deepEqual(result.issues,[]);
 const by=id=>result.objects.find(o=>o.id===id);
 assert.equal(nativeModelsIntersect(by('hall'),by('shrub')),false);assert.equal(inspectCollisions(result.objects).count,0);
 assert.deepEqual(by('hall').pos,hall.pos);assert.deepEqual(by('shrub').size,shrub.size);assert.equal(by('shrub').pos[1],shrub.pos[1]);
 assert.deepEqual(by('far').pos,far.pos,'a plant that touches nothing is left');
 assert.ok(Math.hypot(by('shrub').pos[0]-shrub.pos[0],by('shrub').pos[2]-shrub.pos[2])<=1.45+1e-9);
 assert.deepEqual(result.changes.filter(c=>/表面が.*交差/.test(c.reason)).map(c=>c.id),['shrub']);
 assert.deepEqual(assemble([floor,hall,shrub],{},'座標を固定して配置').objects.find(o=>o.id==='shrub').pos,shrub.pos,'pinned coordinates are never slid');
 const raised=plantAt('raised',16,0,0);raised.pos[1]=1.2;
 assert.deepEqual(fitObjectClearance(validateObjects([floor,hall,raised])).moves,[],'foliage that does not stand on a floor is not guessed at');
});

test('foliage gives way to a smaller built model rather than the model giving way',()=>{
 const lantern=prop('lantern',78,0,0),shrub=plantAt('shrub',17,.3,0);
 assert.ok(shrub.size[0]*shrub.size[2]>lantern.size[0]*lantern.size[2]);
 const result=assemble([floor,lantern,shrub]);assert.deepEqual(result.issues,[]);
 const by=id=>result.objects.find(o=>o.id===id);
 assert.deepEqual(by('lantern').pos,lantern.pos);assert.equal(nativeModelsIntersect(by('lantern'),by('shrub')),false);
 assert.notDeepEqual(by('shrub').pos,shrub.pos);
});

test('foliage standing inside a pavilion, where a planting belt ran across it, is moved clear of it even when that takes more than the usual reach',()=>{
 const pavilion=prop('pavilion',80,0,0),shrub=plantAt('shrub',16,.2,.2);
 assert.equal(nativeModelsIntersect(pavilion,shrub),true);
 const result=assemble([floor,pavilion,shrub]);assert.deepEqual(result.issues,[]);
 const by=id=>result.objects.find(o=>o.id===id),moved=Math.hypot(by('shrub').pos[0]-shrub.pos[0],by('shrub').pos[2]-shrub.pos[2]);
 assert.equal(nativeModelsIntersect(by('pavilion'),by('shrub')),false);assert.deepEqual(by('pavilion').pos,pavilion.pos);assert.deepEqual(by('shrub').size,shrub.size);
 assert.ok(moved>1&&moved<=4+1e-9,`moved ${moved}`);assert.equal(inspectCollisions(result.objects).count,0);
 // a built model inside another keeps the smaller reach
 const lantern=prop('lantern',78,.2,.2);assert.ok(fitObjectClearance([floor,pavilion,lantern],{request:''}).moves.every(m=>m.distance<=2.5+1e-9));
});

test('unresolved overlaps of every unit are returned together, so one retry can fix them all',()=>{
 const stackedA=unit([member('first','prop/6'),member('second','prop/10',[0,0,.1])],{id:'ua',placements:[{position:[-6,0,0],yaw:0}]});
 const stackedB=unit([member('first','prop/6'),member('second','prop/10',[0,0,.1])],{id:'ub',placements:[{position:[6,0,0],yaw:0}]});
 const result=compileCompositionUnits(stage,{overall_intent:'今回の用途',spatial_plan:'場所を設計する',tradeoffs:[],units:[stackedA,stackedB]},{fitFurniture:true});
 assert.equal(result.issues.length,1);
 const lines=result.issues[0].split('\n');
 assert.equal(lines.length,2);assert.match(lines[0],/^ua:/);assert.match(lines[1],/^ub:/);
 assert.strictEqual(result.draft,stage);
});

test('a region narrower than the assembly takes it turned a quarter turn when that fits (a wide stall group in a lane); rigid, and still refused when neither way fits',()=>{
 const wide=()=>[member('left','prop/11',[-1.1,0,0]),member('right','prop/11',[1.1,0,0])];
 const lane=(width,depth=20)=>unit(wide(),{id:'lane',min_assemblies:3,placements:[{position:[0,0,0],yaw:0}],placement_region:{mode:'fit_units',width,depth,gap_width:.3,gap_depth:.3,stagger:false}});
 const turned=compile(lane(2.2),false);
 assert.deepEqual(turned.issues,[]);
 const by=id=>turned.draft.objects.filter(o=>o.id.endsWith('__'+id));
 assert.ok(by('left').length>=3&&by('right').length===by('left').length,'at least the planned number of groups');
 for(const o of turned.draft.objects.filter(o=>o.role==='prop')){assert.ok(Math.abs(o.pos[0])+Math.min(o.size[0],o.size[2])/2<=1.1+1e-6,`${o.id} stays inside the 2.2 m lane`);assert.ok(Math.abs(Math.abs(o.rot[1])-Math.PI/2)<1e-6,'turned a quarter turn');}
 // the pair keeps its relation: the two desks are still 2.2 m apart centre to centre, now along the lane
 const l=by('left')[0],r=by('right')[0];assert.ok(Math.abs(Math.hypot(l.pos[0]-r.pos[0],l.pos[2]-r.pos[2])-2.2)<1e-6);
 assert.ok(Math.abs(l.pos[0]-r.pos[0])<1e-6,'along the lane, not across it');
 // wide enough as written: untouched
 const fits=compile(lane(6),false);assert.deepEqual(fits.issues,[]);
 for(const o of fits.draft.objects.filter(o=>o.role==='prop'))assert.ok(Math.abs(o.rot[1])<1e-6);
 // neither way: still the error
 assert.match(compile(lane(.5),false).issues[0]??'',/収まりません/);
});

test('an assembly wider than its region either way is reported with the capacity record the space program uses to grow the region',()=>{
 const wide=[member('left','prop/11',[-1.1,0,0]),member('right','prop/11',[1.1,0,0])];
 const lane=unit(wide,{id:'lane',min_assemblies:1,placements:[{position:[0,0,0],yaw:0}],placement_region:{mode:'fit_units',width:.5,depth:.5,gap_width:.3,gap_depth:.3,stagger:false}});
 const result=compile(lane,false);
 assert.match(result.issues[0],/収まりません/);
 const issue=result.capacityIssue;
 assert.ok(issue,'the capacity record is returned');
 assert.equal(issue.unitId,'lane');
 const [w,d]=issue.footprint;assert.ok(w>2.2&&d>.7);
 assert.ok(issue.alternatives.length>=1&&issue.alternatives[0].width>=w-1e-6&&issue.alternatives[0].depth>=d-1e-6,'the first option holds one whole assembly');
});

test('a region short of the assembly by a hair (up to half a metre or 10%) takes it centred instead of failing the generation; a larger shortfall is still an error',()=>{
 const wide=()=>[member('left','prop/11',[-1.1,0,0]),member('right','prop/11',[1.1,0,0])];
 const strip=(width,depth)=>unit(wide(),{id:'strip',min_assemblies:1,placements:[{position:[0,0,0],yaw:0}],placement_region:{mode:'fit_units',width,depth,gap_width:.3,gap_depth:.3,stagger:false}});
 // the pair measures about 3.63 m x 0.77 m
 const close=compile(strip(3.4,.8),false);
 assert.deepEqual(close.issues,[]);
 const placed=close.draft.objects.filter(o=>o.role==='prop');
 assert.equal(placed.length,2);
 assert.ok(placed.every(o=>Math.abs(o.rot[1])<1e-6),'not turned: the lenient fit keeps the AI\'s orientation');
 assert.ok(Math.abs((placed[0].pos[0]+placed[1].pos[0])/2)<1e-6,'centred on the region');
 assert.match(compile(strip(2.9,.8),false).issues[0]??'',/収まりません/);
});
