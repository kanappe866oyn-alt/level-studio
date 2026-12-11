import test from 'node:test';
import assert from 'node:assert/strict';
import {compileCompositionUnits,isCompositionUnitNative} from '../src/core/compositionUnits.js';
import {getModelDefault} from '../src/core/modelCatalog.js';
import {validateObjects} from '../src/core/rules.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {inspectRequestedClearPaths} from '../src/core/generatedStageInspection.js';
import {requirementIssues} from '../src/core/generationFidelity.js';

const floor={id:'floor',name:'床',role:'ground',type:'box',pos:[0,-.1,0],size:[30,.2,30],rot:[0,0,0],variant:1,material:0};
const native=(id,key)=>{const [role,v]=key.split('/'),size=getModelDefault(role,+v).size;return{id,role,variant:+v,type:'box',material:0,pos:[0,size[1]/2,0],size,rot:[0,0,0]};};
const coverage=()=>({mode:'single',width:0,depth:0,gap_width:0,gap_depth:0,stagger:false});
const member=(id,key,position=[0,0,0])=>({id,name:id,model_key:key,position,yaw:0,support_member:'',facing_member:'',coverage:coverage()});
const unit=members=>({id:'u',label:'使う場所',purpose:'実物の関係を保つ',spacing_layer:'none',max_gap:0,target_span:[0,0],placements:[{position:[4,0,-2],yaw:Math.PI/2}],members});
const plan=u=>({overall_intent:'今回の用途',spatial_plan:'場所を設計する',tradeoffs:[],units:[u]});
const stage={objects:[floor,native('old','prop/11')],design_rationale:{overall_intent:'初期',key_decisions:[{object_id:'floor',reason:'支持床'}],tradeoffs:[]},ground_fit:{mode:'preserve',margin:0},atmosphere:{mode:'preserve'}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('one-place allocations centre one asymmetric assembly and still reject undersized regions',()=>{
 const u=unit([member('desk','prop/11',[2,0,0])]);u.placements=[{position:[0,0,0],yaw:0}];u.placement_region={mode:'fit_units',width:8,depth:8,gap_width:0,gap_depth:0,stagger:false,max_count:1};
 const result=compileCompositionUnits(stage,plan(u));assert.deepEqual(result.issues,[]);assert.equal(result.draft.objects.length,2);near(result.draft.objects.find(o=>o.role==='prop').pos[0],0);
 u.placement_region.width=.1;assert.ok(compileCompositionUnits(stage,plan(u)).issues.length);
});

test('an oversized book cannot pass a shelf opening as a supported prototype by changing only height',()=>{
 const shelf=member('shelf','prop/14'),book={...member('book','prop/2',[0,.4,0]),support_member:'shelf'},p=plan(unit([shelf,book]));
 const result=compileCompositionUnits(stage,p);assert.ok(result.issues.some(s=>s.includes('実在する支持面')&&s.includes('高さだけ')));assert.strictEqual(result.draft,stage);
});

test('local units replace only native contents, keeping architecture/custom parts and exact native dimensions',()=>{
 const wall={...floor,id:'wall',role:'wall',size:[.2,3,20]},custom={...native('custom','prop/11'),customModelUrl:'data:model/gltf-binary;base64,YQ=='},primitive={...native('primitive','prop/11'),surface:'wood'};
 const input={...stage,objects:[...stage.objects,wall,custom,primitive]},p=plan(unit([member('desk','prop/11',[1,.2,2])])),before=structuredClone({input,p});
 const result=compileCompositionUnits(input,p);assert.deepEqual(result.issues,[]);assert.equal(result.draft.objects.length,5);
 for(const kept of [floor,wall,custom,primitive])assert.deepEqual(result.draft.objects.find(o=>o.id===kept.id),kept);
 const desk=result.draft.objects.find(o=>o.id==='u__1__desk'),size=getModelDefault('prop',11).size;
 assert.deepEqual(desk.size,size);near(desk.pos[0],6);near(desk.pos[2],-3);near(desk.pos[1],.2+size[1]/2);near(desk.rot[1],Math.PI/2);assert.equal(desk.material,0);assert.equal(desk.supportId,'floor');
 assert.deepEqual({input,p},before);assert.deepEqual(result.draft.atmosphere,stage.atmosphere);assert.equal(result.draft.design_rationale.generation_units.expansion[0].count,1);
 assert.equal(isCompositionUnitNative(custom),false);assert.equal(isCompositionUnitNative(primitive),false);
});

test('area coverage computes enough real instances from rotated footprints and centres a staggered patch',()=>{
 const m=member('flowers','plant/13'),size=getModelDefault('plant',13).size;m.yaw=Math.PI/2;
 m.coverage={mode:'area',width:size[2]*3+.4,depth:size[0]*2+.2,gap_width:.2,gap_depth:.2,stagger:true};
 const u=unit([m]);u.placements=[{position:[0,0,0],yaw:0}];const result=compileCompositionUnits(stage,plan(u));assert.deepEqual(result.issues,[]);
 const plants=result.draft.objects.filter(o=>o.role==='plant');assert.equal(plants.length,6);assert.equal(new Set(plants.map(o=>JSON.stringify(o.pos))).size,6);
 const xs=plants.map(o=>o.pos[0]),zs=plants.map(o=>o.pos[2]);near(Math.min(...xs)+Math.max(...xs),0);near(Math.min(...zs)+Math.max(...zs),0);
 assert.ok(Math.max(...xs)-Math.min(...xs)+size[2]>=m.coverage.width-1e-7);assert.ok(Math.max(...zs)-Math.min(...zs)+size[0]>=m.coverage.depth-1e-7);
 assert.equal(result.draft.design_rationale.generation_units.expansion[0].columns,3);assert.equal(result.draft.design_rationale.generation_units.expansion[0].rows,2);
});

test('repeated local workstation units resolve support and facing IDs separately, then assemble on actual tabletops',()=>{
 const desk=member('desk','prop/11'),monitor={...member('monitor','prop/23',[0,0,0]),support_member:'desk'},chair={...member('chair','prop/5',[0,0,1]),facing_member:'desk'};
 const u=unit([desk,monitor,chair]);u.placements=[{position:[-3,0,0],yaw:0},{position:[3,0,0],yaw:Math.PI}];
 const result=compileCompositionUnits(stage,plan(u));assert.deepEqual(result.issues,[]);
 for(const i of [1,2]){assert.equal(result.draft.objects.find(o=>o.id===`u__${i}__monitor`).supportId,`u__${i}__desk`);assert.equal(result.draft.objects.find(o=>o.id===`u__${i}__chair`).facingTargetId,`u__${i}__desk`);}
 const built=assembleGeneration(result.draft.objects,validateObjects(result.draft.objects),{requirements:[]});assert.deepEqual(built.issues,[]);assert.deepEqual(inspectNativeModelPlacement(built.objects),[]);
 const models=built.objects.filter(o=>o.role==='prop'&&o.variant===23);assert.equal(models.length,2);for(const o of models)assert.ok(o.pos[1]>getModelDefault('prop',11).size[1]);
});

test('invalid units fail atomically, including cycle/ambiguous references, excessive area, duplicates and unsafe IDs',()=>{
 const valid=plan(unit([member('desk','prop/11')]));
 const badPlans=[{...valid,units:[]},structuredClone(valid),structuredClone(valid),structuredClone(valid),structuredClone(valid),structuredClone(valid),structuredClone(valid),structuredClone(valid)];
 badPlans[1].units[0].members[0].model_key='prop/9999';
 badPlans[2].units[0].members[0].position=[NaN,0,0];
 badPlans[3].units[0].members[0].coverage={mode:'area',width:100,depth:100,gap_width:0,gap_depth:0,stagger:false};
 badPlans[4].units[0].members.push(structuredClone(badPlans[4].units[0].members[0]));
 badPlans[5].units[0].members[0].support_member='desk';
 badPlans[6].units[0].id='__proto__';
 badPlans[7].units[0].placements.push(structuredClone(badPlans[7].units[0].placements[0]));
 for(const p of badPlans){const before=structuredClone(p),result=compileCompositionUnits(stage,p);assert.ok(result.issues.length);assert.strictEqual(result.draft,stage);assert.deepEqual(result.changes,[]);assert.deepEqual(p,before);}
 const a={...member('a','prop/11'),support_member:'b'},b={...member('b','prop/11'),support_member:'a'};assert.ok(compileCompositionUnits(stage,plan(unit([a,b]))).issues.some(s=>s.includes('循環')));
 const area={...member('many','prop/11'),coverage:{mode:'area',width:4,depth:4,gap_width:0,gap_depth:0,stagger:false}},child={...member('child','prop/23'),support_member:'many'};assert.ok(compileCompositionUnits(stage,plan(unit([area,child]))).issues.length);
});

test('AI-authored path updates replace invalid repetition with one actual curve and keep the ground exact',()=>{
 const path={...floor,id:'path',role:'path',pos:[0,.01,0],size:[2,.1,10],placements:[{pos:[3,.01,2],rot:[0,0,0]}]};
 const p=plan(unit([member('tree','tree/16')]));p.anchor_updates=[{id:'path',name:'曲がる散策路',role:'path',type:'spline',pos:[0,.01,0],size:[2,.1,10],rot:[0,0,0],surface:'paving',points:[[0,.01,-5],[2,.01,0],[0,.01,5]]}];
 const result=compileCompositionUnits({...stage,objects:[...stage.objects,path]},p);assert.deepEqual(result.issues,[]);
 assert.deepEqual(result.draft.objects.find(o=>o.role==='ground'),floor);const built=result.draft.objects.find(o=>o.id==='path');assert.deepEqual(built.points,p.anchor_updates[0].points);assert.equal(built.placements,undefined);
 const bad=structuredClone(p);bad.anchor_updates[0]={...bad.anchor_updates[0],id:'floor',role:'path'};assert.ok(compileCompositionUnits(stage,bad).issues.length);
 const zero=structuredClone(p);zero.anchor_updates[0].size=[2,0,0];const curve=compileCompositionUnits(stage,zero);assert.deepEqual(curve.issues,[]);assert.deepEqual(curve.draft.objects.find(o=>o.id==='path').points,p.anchor_updates[0].points);assert.ok(curve.draft.objects.find(o=>o.id==='path').size.every(n=>n>0));
});

test('plantable area subtracts an explicitly clear walk while single instances and explicit counts still require validation',()=>{
 const flowerSize=getModelDefault('plant',13).size,flower=member('flowers','plant/13');
 flower.coverage={mode:'area',width:4+flowerSize[0],depth:flowerSize[2],gap_width:2-flowerSize[0],gap_depth:0,stagger:false};
 const u=unit([flower]);u.placements=[{position:[0,0,0],yaw:0}];
 const path={...floor,id:'walk',role:'path',type:'spline',pos:[90,0,90],size:[1,.1,10],points:[[0,0,-5],[0,0,0],[0,0,5]]};
 const input={...stage,objects:[...stage.objects,path]},p=plan(u),request='歩く帯を空ける。';
 const unmasked=compileCompositionUnits(input,p),masked=compileCompositionUnits(input,p,{request});
 assert.deepEqual(masked.issues,[]);assert.equal(unmasked.draft.objects.filter(o=>o.role==='plant').length,3);assert.equal(masked.draft.objects.filter(o=>o.role==='plant').length,2);
 assert.equal(masked.draft.design_rationale.generation_units.expansion[0].excludedOnRequestedWalk,1);
 assert.deepEqual(inspectRequestedClearPaths(masked.draft.objects,request),[]);
 assert.ok(requirementIssues(masked.draft.objects,{requirements:[{kind:'count',role:'plant',comparison:'exact',value:3,evidence:'花を3株'}]}).length);
 const single=plan({...u,members:[member('flower','plant/13')]});const singleResult=compileCompositionUnits(input,single,{request});
 assert.equal(singleResult.draft.objects.filter(o=>o.role==='plant').length,1);assert.equal(inspectRequestedClearPaths(singleResult.draft.objects,request).length,1);
});

test('whole workstation assemblies fill only their AI-assigned region and retain independent supports under rotation',()=>{
 const desk=member('desk','prop/11',[.4,0,0]),monitor={...member('screen','prop/23',[.4,0,0]),support_member:'desk'},chair={...member('chair','prop/5',[.4,0,1.1]),facing_member:'desk'};
 const u=unit([desk,monitor,chair]);u.placement_region={mode:'fit_units',width:7,depth:6,gap_width:1.1,gap_depth:1.1,stagger:false};
 const p=plan(u),before=structuredClone(p),result=compileCompositionUnits(stage,p);assert.deepEqual(result.issues,[]);assert.deepEqual(p,before);
 const layout=result.draft.design_rationale.generation_units.layouts[0];assert.ok(layout.count>=4);assert.equal(layout.count,layout.rows*layout.columns);
 assert.equal(result.draft.objects.length,1+layout.count*3);
 const assembled=assembleGeneration(result.draft.objects,validateObjects(result.draft.objects),{requirements:[]});assert.deepEqual(assembled.issues,[]);assert.deepEqual(inspectNativeModelPlacement(assembled.objects),[]);
 const props=assembled.objects.filter(o=>o.role==='prop');
 for(const o of props){const localX=-(o.pos[2]+2),localZ=o.pos[0]-4,c=Math.abs(Math.cos(o.rot[1]-Math.PI/2)),s=Math.abs(Math.sin(o.rot[1]-Math.PI/2));
  assert.ok(Math.abs(localX)+(o.size[0]*c+o.size[2]*s)/2<=3.5+1e-7);assert.ok(Math.abs(localZ)+(o.size[0]*s+o.size[2]*c)/2<=3+1e-7);
 }
 for(let i=1;i<=layout.count;i++){assert.equal(result.draft.objects.find(o=>o.id===`u__${i}__screen`).supportId,`u__${i}__desk`);assert.equal(result.draft.objects.find(o=>o.id===`u__${i}__chair`).facingTargetId,`u__${i}__desk`);}
 const bad=structuredClone(p);bad.units[0].placement_region.width=.1;assert.strictEqual(compileCompositionUnits(stage,bad).draft,stage);
 const excessive=structuredClone(p);Object.assign(excessive.units[0].placement_region,{width:50,depth:50});assert.ok(compileCompositionUnits(stage,excessive).issues.some(s=>s.includes('32')));
});

test('ground finishing changes only the selected surface or tint, preserving exact floor geometry',()=>{
 const p={...plan(unit([member('tree','tree/16')])),ground_surface:'grass',ground_color:'#ffffff'};
 const result=compileCompositionUnits(stage,p);assert.deepEqual(result.issues,[]);const g=result.draft.objects[0];
 assert.equal(g.surface,'grass');assert.equal(g.color,'#ffffff');for(const k of ['id','pos','size','rot'])assert.deepEqual(g[k],floor[k]);
 const tint=compileCompositionUnits(stage,{...p,ground_surface:'preserve',ground_color:'#112233'});assert.equal(tint.draft.objects[0].color,'#112233');assert.equal(tint.draft.objects[0].surface,undefined);
 const wood=compileCompositionUnits(stage,{...p,ground_surface:'wood',ground_color:'natural'});assert.equal(wood.draft.objects[0].color,'#98704a');
 const white=compileCompositionUnits(stage,{...p,ground_surface:'wood',ground_color:'#ffffff'});assert.equal(white.draft.objects[0].color,'#ffffff');
 const grass=compileCompositionUnits(stage,{...p,ground_surface:'grass',ground_color:'natural'});assert.equal(grass.draft.objects[0].color,'#ffffff');
});

test('area vegetation is intersected with the actual rotated ground while explicit single trees are never removed',()=>{
 const g={...floor,size:[4,.2,10],rot:[0,Math.PI/2,0]},tree=member('trees','tree/16'),size=getModelDefault('tree',16).size;
 tree.coverage={mode:'area',width:12,depth:size[2],gap_width:.2,gap_depth:0,stagger:false};
 const u={...unit([tree]),placements:[{position:[0,0,0],yaw:0}]},result=compileCompositionUnits({...stage,objects:[g]},plan(u));assert.deepEqual(result.issues,[]);
 const trees=result.draft.objects.filter(o=>o.role==='tree');assert.ok(trees.length);assert.ok(trees.every(o=>Math.abs(o.pos[0])<=5));assert.ok(result.draft.design_rationale.generation_units.expansion[0].excludedOutsideGround>0);
 const single=compileCompositionUnits({...stage,objects:[g]},plan({...u,members:[member('single','tree/16',[20,0,0])]}));assert.equal(single.draft.objects.filter(o=>o.role==='tree').length,1);
});

test('AI-authored minimum assembly counts must be actualized by poses or physical region packing',()=>{
 const u=unit([member('desk','prop/11')]);u.min_assemblies=4;
 const insufficient=compileCompositionUnits(stage,plan(u));assert.strictEqual(insufficient.draft,stage);assert.match(insufficient.issues[0],/計画したmin_assemblies=4.*実際の配置は1/);
 u.placement_region={mode:'fit_units',width:6,depth:4,gap_width:1,gap_depth:1,stagger:false};const packed=compileCompositionUnits(stage,plan(u));assert.deepEqual(packed.issues,[]);assert.ok(packed.draft.design_rationale.generation_units.capacity[0].actual>=4);
 u.placement_region={mode:'manual',width:0,depth:0,gap_width:0,gap_depth:0,stagger:false};u.placements=[-4,-2,0,2].map(x=>({position:[x,0,0],yaw:0}));assert.deepEqual(compileCompositionUnits(stage,plan(u)).issues,[]);
});

test('bounded furniture fitting translates the complete assembly without changing its local members, count, rotation or ground',()=>{
 const g={...floor,size:[11,.2,10]},wall={id:'east_wall',role:'wall',type:'box',pos:[5.4,1.5,0],size:[.2,3,10],rot:[0,0,0]};
 const input={...stage,objects:[g,wall]},u={...unit([member('cabinet','prop/15',[.3,0,0]),member('shelf','prop/14',[-1.3,0,0])]),placements:[{position:[4.5,0,-3],yaw:0}]},p=plan(u),before=structuredClone(p);
 const unfit=compileCompositionUnits(input,p),fit=compileCompositionUnits(input,p,{fitFurniture:true});assert.deepEqual(fit.issues,[]);assert.deepEqual(p,before);
 assert.ok(inspectNativeModelPlacement(unfit.draft.objects).length);assert.deepEqual(inspectNativeModelPlacement(fit.draft.objects),[]);
 const record=fit.draft.design_rationale.generation_units.fits[0];assert.ok(record.distance>0&&record.distance<=.3+1e-8);
 for(const m of u.members){const a=unfit.draft.objects.find(o=>o.id.endsWith('__'+m.id)),b=fit.draft.objects.find(o=>o.id===a.id);assert.deepEqual(b.size,a.size);assert.deepEqual(b.rot,a.rot);near(b.pos[0]-a.pos[0],record.after.position[0]-record.before.position[0]);near(b.pos[2]-a.pos[2],record.after.position[2]-record.before.position[2]);}
 assert.deepEqual(fit.draft.objects[0],g);assert.deepEqual(fit.draft.objects[1],wall);assert.equal(fit.draft.objects.length,unfit.draft.objects.length);
 const distant=structuredClone(p);distant.units[0].placements[0].position[0]=5;const stillInvalid=compileCompositionUnits(input,distant,{fitFurniture:true});assert.equal(stillInvalid.draft.design_rationale.generation_units.fits.length,0);assert.ok(inspectNativeModelPlacement(stillInvalid.draft.objects).length);
});

test('a member put on a model with no registered top is told the model, which members of the unit can hold things, and what else to do',()=>{
 // prop/123 (a school desk with its chair) has no free top; prop/11 (a desk) has one
 const onPedestal=plan(unit([member('pedestal','prop/123'),{...member('book','prop/74',[0,.9,0]),support_member:'pedestal'}]));
 const message=compileCompositionUnits(stage,onPedestal,{}).issues.join(' / ');
 assert.match(message,/support_member=pedestal/);
 assert.match(message,/学校の机と椅子/);
 assert.match(message,/このunitに天板のあるモデルはありません/);
 assert.match(message,/support_memberを空にして床へ置く/);
 const withDesk=plan(unit([member('desk','prop/11'),member('pedestal','prop/123',[2,0,0]),{...member('book','prop/74',[2,.9,0]),support_member:'pedestal'}]));
 assert.match(compileCompositionUnits(stage,withDesk,{}).issues.join(' / '),/同じunitで天板があるのは desk です/);
});
