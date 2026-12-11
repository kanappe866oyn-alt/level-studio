import test from 'node:test';
import assert from 'node:assert/strict';
import {compositionUnitSchema,compositionUnitPlanContext,canPlanCompositionUnits,mergeCompositionUnitRepair} from '../src/core/compositionUnitPlan.js';
import {getModelDefault} from '../src/core/modelCatalog.js';
import {createPairedStageDesigner} from '../src/core/pairedStageDesign.js';
import {inspectGeneratedNavigation} from '../src/core/generatedStageInspection.js';

const floor={id:'floor',role:'ground',type:'box',pos:[0,-.1,0],size:[14,.2,12],rot:[0,0,0],variant:1,material:0};
const size=getModelDefault('prop',11).size;
const stage={objects:[floor,{id:'old',name:'デスク',role:'prop',type:'box',variant:11,material:0,pos:[0,size[1]/2,0],size,rot:[0,0,0]}],ground_fit:{mode:'preserve',margin:0},design_rationale:{overall_intent:'初期案',key_decisions:[],tradeoffs:[]}};
const plan={overall_intent:'制作する場所',spatial_plan:'床の内側で使う',tradeoffs:[],units:[{id:'work',label:'作業',purpose:'机を使う',spacing_layer:'none',max_gap:0,target_span:[0,0],placements:[{position:[2,0,1],yaw:0}],members:[{id:'desk',name:'デスク',model_key:'prop/11',position:[0,0,0],yaw:0,support_member:'',facing_member:'',coverage:{mode:'single',width:0,depth:0,gap_width:0,gap_depth:0,stagger:false}}]}]};

test('an exterior building covering the walking floor goes to structural repair instead of moving furniture', async () => {
  const building = {...floor, id:'shop', role:'building', variant:14, pos:[0,3.5,0], size:[13.8,7,11.8]};
  const input = {...stage, objects:[...stage.objects, building]};
  const issues = inspectGeneratedNavigation([floor, building]).issues;
  assert.ok(issues.some(issue => issue.startsWith('shop:') && issue.includes('床 floor')));
  assert.deepEqual(inspectGeneratedNavigation([floor, {...building, size:[4,7,4]}]).issues, []);
  let unitCalls = 0;
  const paired = createPairedStageDesigner({
    basePrompt:'', request:'生活感を出す。',
    requestDesign:async () => ({brief:{}, stage:input}),
    requestCompositionPlan:async () => { unitCalls++; return plan; },
    requestRepair:async () => ({objects:[floor]}),
  });
  await paired.requestBrief('read');
  const draft = await paired.requestDraft('design', {brief:{}});
  assert.ok(draft.objects.some(o => o.id === 'shop'));
  const repaired = await paired.requestDraft('repair', {brief:{}, repairIssues:issues});
  assert.equal(unitCalls, 1);
  assert.deepEqual(repaired.objects, [floor]);
});

test('unit planning receives verified requirements and only the offered model keys; coarse native quantities and positions are not copied',()=>{
  const request='幅14m、奥行12m。デスクを使い、生活感を出す。木は不要。';
  const brief={requirements:[{kind:'groundWidth',value:14}],unsupported:[]};
  const input=compositionUnitPlanContext({request,brief,stage});
  assert.ok(input.modelKeys.includes('prop/11'));assert.ok(input.modelKeys.every(k=>!k.startsWith('tree/')));
  assert.ok(input.prompt.includes(request));assert.ok(input.prompt.includes(JSON.stringify(brief)));
  assert.ok(input.prompt.includes('"id":"floor"'));assert.ok(!input.prompt.includes('"id":"old"'));
  const schema=compositionUnitSchema(input.modelKeys);
  assert.deepEqual(schema.properties.units.items.properties.members.items.properties.model_key.enum,input.modelKeys);
  assert.ok(schema.required.includes('units'));
  assert.equal(canPlanCompositionUnits(stage),true);
  for(const excluded of [{...stage,terrainDesign:{enabled:true}},{...stage,objects:[floor]},{...stage,objects:[...stage.objects,{role:'landform'}]}])assert.equal(canPlanCompositionUnits(excluded),false);
  assert.equal(canPlanCompositionUnits(stage,{hasImage:true}),false);
  const coarseStrategy='初期案だけの壁際配置に固定';
  const refined=compositionUnitPlanContext({request,brief:{...brief,spatialStrategy:coarseStrategy},stage});assert.ok(!refined.prompt.includes(coarseStrategy));assert.ok(refined.prompt.includes(JSON.stringify(brief)));
});

test('a rich flat scene preserves architecture and repairs the compact local plan instead of listing expanded objects',async()=>{
  let calls=0;
  const paired=createPairedStageDesigner({request:'生活感を出す。',basePrompt:'base',requestDesign:async()=>({brief:{},stage}),requestCompositionPlan:async(prompt,context)=>{
    calls++;assert.ok(prompt.includes('【検証済み条件】'));assert.ok(context.modelKeys.includes('prop/11'));
    if(calls>1){assert.ok(prompt.includes('検査で見つかった問題'));assert.ok(prompt.includes('机を内側へ'));}
    return calls>1?{spatial_plan:plan.spatial_plan,tradeoffs:[],anchor_updates:[],unit_updates:[]}:plan;
  },requestRepair:()=>assert.fail('expanded scene must not be sent for full regeneration')});
  await paired.requestBrief('read');const before=structuredClone(stage),result=await paired.requestDraft('contract',{brief:{requirements:[]}});
  assert.equal(calls,1);assert.deepEqual(result.objects[0],floor);assert.ok(!result.objects.some(o=>o.id==='old'));
  const desk=result.objects.find(o=>o.role==='prop');assert.deepEqual(desk.size,size);assert.deepEqual([desk.pos[0],desk.pos[2]],[2,1]);
  assert.ok(result.compositionUnitChanges.length);assert.deepEqual(stage,before);
  const repaired=await paired.requestDraft('large expanded repair prompt',{brief:{},repairIssues:['机を内側へ']});assert.equal(calls,2);assert.deepEqual(repaired.objects,result.objects);
});

test('a required anchor repair asks only for the structure, keeping the already valid unit plan unchanged',async()=>{
 const path={...floor,id:'walk',role:'path',size:[2,.1,10],placements:[{pos:[2,.01,2],rot:[0,0,0]}]},input={...stage,objects:[...stage.objects,path]};
 let calls=0;
 const paired=createPairedStageDesigner({basePrompt:'',request:'豊かな庭園に曲がる散策路。',requestDesign:async()=>({brief:{},stage:input}),requestRepair:()=>assert.fail('whole scene fallback'),requestCompositionPlan:async(p,c)=>{
  calls++;if(calls===1){assert.deepEqual(c.requiredAnchorIds,['walk']);return plan;}
  assert.equal(c.anchorsOnly,true);assert.ok(!p.includes('"units":'));
  return{anchor_updates:[{id:'walk',name:'曲がる道',role:'path',type:'spline',pos:[0,.01,0],size:[2,.1,10],rot:[0,0,0],surface:'paving',points:[[0,.01,-4],[2,.01,0],[0,.01,4]]}]};
 }});
 await paired.requestBrief('read');const output=await paired.requestDraft('contract');assert.equal(calls,2);
 assert.equal(output.objects.find(o=>o.id==='walk').type,'spline');assert.deepEqual(output.design_rationale.generation_units.plan.units,plan.units);
});

test('unit repair patches preserve all unrelated places and reject unknown or duplicate unit IDs',()=>{
 const original={...plan,units:[plan.units[0],{...structuredClone(plan.units[0]),id:'other'}]},before=structuredClone(original),updated={...structuredClone(plan.units[0]),purpose:'机上の関係を直す'};
 const result=mergeCompositionUnitRepair(original,{anchor_updates:[],unit_updates:[updated]});assert.deepEqual(result.units,[updated,original.units[1]]);assert.deepEqual(original,before);
 for(const unit_updates of [[{...updated,id:'unknown'}],[updated,updated]])assert.throws(()=>mergeCompositionUnitRepair(original,{anchor_updates:[],unit_updates}),/元と同じ/);
});

test('bad unit plans get one bounded retry and never fall back to the old coarse scene',async()=>{
  let calls=0;
  const paired=createPairedStageDesigner({basePrompt:'',request:'豊かな空間。',requestDesign:async()=>({brief:{},stage}),requestCompositionPlan:async p=>{if(calls++)assert.match(p,/前の単位設計の問題/);return{units:[]};},requestRepair:()=>assert.fail('no coarse fallback')});
  await paired.requestBrief('read');await assert.rejects(paired.requestDraft('contract'),/展開できません/);assert.equal(calls,2);
});

test('repair can change placement but cannot lower the original spacing or assigned-area targets',()=>{
 const original=structuredClone(plan),u=original.units[0];u.spacing_layer='furnishings';u.max_gap=1;u.target_span=[4,3];u.min_assemblies=4;u.placement_region={mode:'area',width:7,depth:6,gap_width:1,gap_depth:1,stagger:false};
 const before=structuredClone(original),updated={...structuredClone(u),label:'別の目標',spacing_layer:'none',max_gap:100,target_span:[0,0],min_assemblies:1,placement_region:{mode:'manual',width:0,depth:0,gap_width:0,gap_depth:0,stagger:false},placements:[{position:[-2,0,1],yaw:0}]};
 const merged=mergeCompositionUnitRepair(original,{anchor_updates:[],unit_updates:[updated]});
 for(const k of ['label','spacing_layer','max_gap','target_span','placement_region','min_assemblies'])assert.deepEqual(merged.units[0][k],u[k]);
 assert.deepEqual(merged.units[0].placements,updated.placements);assert.deepEqual(original,before);
 assert.throws(()=>mergeCompositionUnitRepair(original,{anchor_updates:[{id:'wall'},{id:'wall'}],unit_updates:[]}),/重複/);
});

test('preserve in a repair retains the last explicit ground finish for reproducible plans',()=>{
 const original={...plan,ground_surface:'grass',ground_color:'#ffffff'};
 const merged=mergeCompositionUnitRepair(original,{anchor_updates:[],unit_updates:[],ground_surface:'preserve',ground_color:'preserve'});
 assert.equal(merged.ground_surface,'grass');assert.equal(merged.ground_color,'#ffffff');
 const changed=mergeCompositionUnitRepair(original,{anchor_updates:[],unit_updates:[],ground_surface:'soil',ground_color:'#ccaa88'});assert.equal(changed.ground_surface,'soil');assert.equal(changed.ground_color,'#ccaa88');
});

test('reference images and terrain keep their established full-stage design path',async()=>{
  for(const options of [{hasImage:true},{stage:{...stage,terrainDesign:{enabled:true}}}]){
    const paired=createPairedStageDesigner({basePrompt:'',request:'豊かな空間。',hasImage:options.hasImage,requestDesign:async()=>({brief:{},stage:options.stage||stage}),requestCompositionPlan:()=>assert.fail('unsupported unit scope'),requestRepair:async(p,c)=>{assert.equal(c.development,true);return{objects:['full-stage']};}});
    await paired.requestBrief('read');assert.deepEqual(await paired.requestDraft('contract'),{objects:['full-stage']});
  }
});

test('new-generation fitting stays disabled for explicitly fixed coordinates',async()=>{
 const nearEdge=structuredClone(plan);nearEdge.units[0].placements=[{position:[6.5,0,0],yaw:0}];
 for(const [request,shouldFit]of [['生活感を出す。',true],['生活感を出す。X=6.5の位置を固定。',false]]){
  const paired=createPairedStageDesigner({basePrompt:'',request,requestDesign:async()=>({brief:{},stage}),requestCompositionPlan:async()=>nearEdge});
  await paired.requestBrief('read');const generated=await paired.requestDraft('contract');const x=generated.objects.find(o=>o.role==='prop').pos[0];
  assert.equal(!!generated.design_rationale.generation_units.geometryFit,shouldFit);assert.equal(shouldFit?x<6.5:x===6.5,true);
 }
});

test('functional regions bind prototypes to physical packing and stay fixed during selective repairs',async()=>{
 const request='生活感を出す。',program={regions:[{id:'work',label:'作業',purpose:'机を使う',evidence:'生活感を出す',usage:'populate',position:[0,0,0],yaw:0,width:6,depth:3,gap_width:.5,gap_depth:.5,min_assemblies:3}]};
 let programs=0,details=0;
 const paired=createPairedStageDesigner({basePrompt:'',request,requestDesign:async()=>({brief:{},stage}),requestCompositionProgram:async()=>{programs++;return program;},requestCompositionPlan:async(p,c)=>{
  details++;
  if(details===1){assert.deepEqual(c.program,program);assert.match(p,/検査済みの用途別/);return structuredClone(plan);}
  const changed=structuredClone(plan.units[0]);changed.placements=[{position:[60,0,0],yaw:0}];changed.min_assemblies=1;
  return {anchor_updates:[],unit_updates:[changed]};
 }});
 await paired.requestBrief('read');const built=await paired.requestDraft('contract',{brief:{}});assert.ok(built.objects.length>=4);assert.equal(programs,1);
 const repaired=await paired.requestDraft('repair',{brief:{},repairIssues:['部材を調整']});assert.deepEqual(repaired.objects,built.objects);assert.equal(programs,1);
 const u=repaired.design_rationale.generation_units.plan.units[0];assert.equal(u.min_assemblies,3);assert.deepEqual(u.placements,[{position:[0,0,0],yaw:0}]);
});

test('measured allocation fitting reuses the same physical prototype without requesting bigger replacement furniture',async()=>{
 const request='生活感を出す。',r={id:'work',label:'作業',purpose:'机を使う',evidence:'生活感を出す',usage:'populate',position:[0,0,0],yaw:0,width:2,depth:1,gap_width:.5,gap_depth:.5,min_assemblies:2};
 let programs=0,details=0;
 const paired=createPairedStageDesigner({basePrompt:'',request,requestDesign:async()=>({brief:{},stage}),requestCompositionProgram:async p=>{
  programs++;if(programs===2)assert.match(p,/実物一組は幅.*領域の候補/);return {regions:[{...r,width:programs===1?2:4}]};
 },requestCompositionPlan:async()=>{details++;return structuredClone(plan);}});
 await paired.requestBrief('read');const result=await paired.requestDraft('contract',{brief:{}});
 assert.equal(programs,1);assert.equal(details,1);assert.equal(result.objects.filter(o=>o.role==='prop').length,2);
 assert.equal(result.design_rationale.generation_units.plan.space_program.geometry_fits.capacityAdjustments.length,1);
 assert.deepEqual(result.design_rationale.generation_units.plan.units[0].members,plan.units[0].members);
});

test('after a support repair the measured allocation fits without another AI request',async()=>{
 const request='生活感を出す。',r={id:'work',label:'作業',purpose:'机を使う',evidence:'生活感を出す',usage:'populate',position:[0,0,0],yaw:0,width:2,depth:1,gap_width:.5,gap_depth:.5,min_assemblies:2};
 let programs=0,details=0;
 const broken=structuredClone(plan);broken.units[0].members[0].support_member='missing';
 const paired=createPairedStageDesigner({basePrompt:'',request,requestDesign:async()=>({brief:{},stage}),requestCompositionProgram:async()=>({regions:[{...r,width:++programs===1?2:4}]}),requestCompositionPlan:async()=>++details===1?broken:structuredClone(plan)});
 await paired.requestBrief('read');const result=await paired.requestDraft('contract',{brief:{}});
 assert.equal(programs,1);assert.equal(details,2);assert.equal(result.objects.filter(o=>o.role==='prop').length,2);
});

test('a problem on an object no unit or anchor owns goes to the ordinary repair, which can change it; unit problems still go to the unit repair',async()=>{
 const fence={id:'fence_east',name:'木の杭柵（東）',role:'barrier',type:'box',variant:3,material:0,pos:[6,.76,-5],size:[4.4,1.52,.22],rot:[0,1.57,0],placements:[],placement_grid:{rows:1,columns:3,step_width:0,step_depth:4.4,yaw:1.57,row_offset:0}};
 const input={...stage,objects:[...stage.objects,fence]};
 let unitCalls=0,repairs=[];
 const paired=createPairedStageDesigner({basePrompt:'',request:'豊かな空間。',requestDesign:async()=>({brief:{},stage:input}),requestCompositionPlan:async()=>{unitCalls++;return plan;},requestRepair:async(prompt,context)=>{repairs.push({prompt,context});return{objects:[floor]};}});
 await paired.requestBrief('read');await paired.requestDraft('contract',{brief:{}});
 assert.equal(unitCalls,1);
 const result=await paired.requestDraft('repair prompt',{brief:{},repairIssues:['fence_east: placement_gridは元の1個を含む2〜65個の実モデル配列です。 columns=3なのにstep_width=0のため、全部が同じ位置に重なります。']});
 assert.equal(unitCalls,1,'no second unit round');assert.equal(repairs.length,1);assert.equal(repairs[0].prompt,'repair prompt');assert.deepEqual(result.objects,[floor]);
 // afterwards the units are no longer the owner of the scene
 await paired.requestDraft('again',{brief:{},repairIssues:['机を内側へ']});assert.equal(unitCalls,1);assert.equal(repairs.length,2);
 // a unit-owned problem, or a line that names a unit member too, stays with the unit repair; a loose object's line anywhere takes the ordinary repair
 let secondCalls=0,secondRepairs=0;
 const second=createPairedStageDesigner({basePrompt:'',request:'豊かな空間。',requestDesign:async()=>({brief:{},stage:input}),requestCompositionPlan:async()=>{secondCalls++;return secondCalls===1?plan:{spatial_plan:plan.spatial_plan,tradeoffs:[],anchor_updates:[],unit_updates:[]};},requestRepair:async()=>{secondRepairs++;return{objects:[floor]};}});
 await second.requestBrief('read');const first=await second.requestDraft('contract',{brief:{}});assert.equal(secondCalls,1);
 const deskId=first.objects.find(o=>o.role==='prop').id;assert.ok(deskId.includes('__'));
 await second.requestDraft('x',{brief:{},repairIssues:[`${deskId}: 壁に重なります`]});assert.equal(secondCalls,2);
 await second.requestDraft('x',{brief:{},repairIssues:[`fence_east: ${deskId}と重なります`]});assert.equal(secondCalls,3,'a line naming a unit member too stays a unit problem');
 await second.requestDraft('x',{brief:{},repairIssues:['床の広さが足りません']});assert.equal(secondCalls,4);assert.equal(secondRepairs,0);
 await second.requestDraft('x',{brief:{},repairIssues:[`${deskId}: 壁に重なります`,'fence_east: 建物の底面全体を支持できません。']});
 assert.equal(secondCalls,4,'a loose object line anywhere takes the ordinary repair');assert.equal(secondRepairs,1);
});

test('extra positions on a fixed-size catalogue model that is not a unit kind (a fence part) are kept for later expansion, not demanded back as a path or wall',async()=>{
 const fence={id:'fence_east',name:'木の杭柵（東）',role:'barrier',type:'box',variant:3,material:0,pos:[6,.76,-5],size:[4.4,1.52,.22],rot:[0,1.57,0],placements:[{pos:[6,.76,-.6],rot:[0,1.57,0]},{pos:[6,.76,3.8],rot:[0,1.57,0]}]};
 const walk={...floor,id:'walk',role:'path',size:[2,.1,10],placements:[{pos:[2,.01,2],rot:[0,0,0]}]};
 const input={...stage,objects:[...stage.objects,fence]};
 assert.deepEqual(compositionUnitPlanContext({request:'豊かな空間。',brief:{},stage:input}).requiredAnchorIds,[]);
 assert.deepEqual(compositionUnitPlanContext({request:'豊かな空間。',brief:{},stage:{...input,objects:[...input.objects,walk]}}).requiredAnchorIds,['walk'],'a basic shape still has to be redrawn');
 let calls=0;
 const paired=createPairedStageDesigner({basePrompt:'',request:'豊かな空間。',requestDesign:async()=>({brief:{},stage:input}),requestRepair:()=>assert.fail('no full regeneration'),requestCompositionPlan:async(prompt,context)=>{calls++;assert.deepEqual(context.requiredAnchorIds,[]);return plan;}});
 await paired.requestBrief('read');const out=await paired.requestDraft('contract',{brief:{}});
 assert.equal(calls,1);
 const kept=out.objects.find(o=>o.id==='fence_east');assert.equal(kept.placements.length,2,'the extra positions are expanded later by the ordinary step');
});

test('a unit or member id the model wrote with a stray character is cleaned, duplicates get a suffix, and the references to it follow; good ids are untouched',async()=>{
 const {sanitizeCompositionUnitIds}=await import('../src/core/compositionUnitPlan.js');
 const member=(id,extra={})=>({...plan.units[0].members[0],id,...extra});
 const unit=(id,members)=>({...structuredClone(plan.units[0]),id,members});
 const raw={...structuredClone(plan),units:[unit('grape_棚_unit',[member('棚',{}),member('desk_棚',{support_member:'棚'})]),unit('grape_棚_unit',[member('desk')]),unit('work',[member('desk')])]};
 const before=structuredClone(raw);
 const {plan:clean,changes}=sanitizeCompositionUnitIds(raw);
 assert.deepEqual(raw,before,'the model\'s plan is never edited');
 assert.deepEqual(clean.units.map(u=>u.id),['grape_unit','grape_unit_2','work']);
 assert.deepEqual(clean.units[0].members.map(m=>m.id),['member','desk']);
 assert.equal(clean.units[0].members[1].support_member,'member','the reference followed the renamed member');
 assert.ok(changes.some(c=>c.kind==='unitIdCleaned'&&c.before==='grape_棚_unit'));
 // nothing to clean: the same plan comes back
 const fine=sanitizeCompositionUnitIds(plan);assert.strictEqual(fine.plan,plan);assert.deepEqual(fine.changes,[]);
 // and the whole designer accepts the plan instead of failing the generation
 const dirty={...structuredClone(plan),units:[unit('場所_unit',[member('desk')])]};
 const paired=createPairedStageDesigner({basePrompt:'',request:'豊かな空間。',requestDesign:async()=>({brief:{},stage}),requestRepair:()=>assert.fail('no full regeneration'),requestCompositionPlan:async()=>dirty});
 await paired.requestBrief('read');const out=await paired.requestDraft('contract',{brief:{}});
 assert.ok(out.objects.some(o=>o.id.startsWith('unit__')&&o.role==='prop'),'compiled under the cleaned id');
});

test('a repair that makes the assembly bigger has its region measured again instead of failing on the old size',async()=>{
 const request='生活感を出す。',region={id:'work',label:'作業',purpose:'机を使う',evidence:'生活感を出す',usage:'populate',position:[0,0,0],yaw:0,width:5.4,depth:.9,gap_width:.5,gap_depth:.5,min_assemblies:3};
 let programs=0,details=0;
 const paired=createPairedStageDesigner({basePrompt:'',request,requestDesign:async()=>({brief:{},stage}),requestCompositionProgram:async()=>{programs++;return {regions:[region]};},requestCompositionPlan:async()=>{
  details++;
  if(details===1)return structuredClone(plan);
  // the repair adds a second desk beside the first: the assembly is now about twice as wide, so three of them no longer fit in 5.4 m x 0.9 m
  const bigger=structuredClone(plan.units[0]);
  bigger.members.push({...structuredClone(bigger.members[0]),id:'desk2',position:[2.4,0,0]});
  return {anchor_updates:[],unit_updates:[bigger]};
 }});
 await paired.requestBrief('read');const built=await paired.requestDraft('contract',{brief:{}});
 assert.equal(built.objects.filter(o=>o.role==='prop').length,3);
 const repaired=await paired.requestDraft('repair',{brief:{},repairIssues:['机を増やす']});
 const props=repaired.objects.filter(o=>o.role==='prop');
 assert.equal(props.length,6,'three assemblies of two desks');
 assert.equal(programs,1);
 const program=repaired.design_rationale.generation_units.plan.space_program;
 assert.equal(program.regions[0].min_assemblies,3,'the planned number is kept');
 assert.ok(program.regions[0].width*program.regions[0].depth>5.4*.9,'the region was made larger');
 assert.ok(program.geometry_fits.capacityAdjustments.length>=1);
});
