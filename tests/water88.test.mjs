import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDiorama} from '../src/diorama/generate.js';
import {interpretRequest} from '../src/diorama/interpret.js';
import {readBlueprint,BLUEPRINT_SCHEMA,blueprintPrompt} from '../src/diorama/ai.js';
import {UNDERWATER_WORLDS,UNDERWATER_SHAPES} from '../src/diorama/underwaterCatalog.js';
import {resolveTheme,THEMES} from '../src/diorama/themes.js';
import {createSpatialWorld} from '../src/core/spatialGeometry.js';
import {createPlayProgress} from '../src/core/playProgress.js';
import {resolvePlayStart} from '../src/core/playStart.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
import {inspectDiveVolumes,checkDiveRoutes} from '../src/core/diveNavigation.js';
import {inspectUnderwaterStage} from '../src/core/underwaterNavigation.js';
import {stageFingerprint,stageSimilarity} from '../src/diorama/novelty.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {SEMANTIC_PREFABS,MODE_CONFIG} from '../src/core/rules.js';
import {inventory82} from '../tools/indoor_eval82.mjs';
import {judgeFidelity} from '../src/diorama/fidelity.js';
import {stageTags} from '../src/diorama/tags.js';
const make=(text='さんご礁の水中ステージ',seed=7,rest={})=>generateDiorama({text,mode:'athletic',seed,...rest});

test('88: all twelve named underwater worlds are met only while their real motif parts remain',()=>{
 for(const [id,w]of Object.entries(UNDERWATER_WORLDS)){
  const r=make(`${w.name}の水中ステージ`),value=`underwater_world:${id}`;
  assert.equal(r.report.underwater.world,id);
  assert.equal(r.report.fidelity.items.find(i=>i.value===value)?.status,'met',id);
  assert.ok(stageTags(r.objects).has(`underwater:${id}`),id);
  const judge=objects=>judgeFidelity({requirements:[{kind:'place',value,quote:w.name}],source:'local',objects,report:r.report,plan:r.plan,analysis:{checks:r.report.checks}}).items[0].status;
  const removed=r.objects.filter(o=>!o.diorama?.tags?.includes(`underwater:${id}`));
  assert.equal(judge(removed),'missed',`${id}: scenery removed`);
  const labelsOnly=r.objects.map(o=>o.diorama?.tags?.includes(`underwater:${id}`)?{...o,diorama:{...o.diorama,parts:o.diorama.parts.filter(p=>p.underwaterWorld!==id)}}:o);
  assert.equal(judge(labelsOnly),'missed',`${id}: labels and ambient fish alone do not count`);
 }
});

test('88: tall scenery stays out of the first swim view for all worlds and ten seeds',()=>{
 for(const w of Object.values(UNDERWATER_WORLDS))for(let seed=1;seed<=10;seed++){
  const r=make(`${w.name}の水中ステージ`,seed),[start,next]=r.plan.underwater.route;
  const length=Math.hypot(next[0]-start[0],next[2]-start[2]),ux=(next[0]-start[0])/length,uz=(next[2]-start[2])/length;
  for(const o of r.objects.filter(o=>o.name.includes('景物')))for(const p of o.diorama?.parts||[]){
   if(p.a!==undefined||p.s[1]<2||p.s[1]<3*Math.max(p.s[0],p.s[2]))continue;
   const x=o.pos[0]+p.p[0]-start[0],z=o.pos[2]+p.p[2]-start[2],along=x*ux+z*uz;
   if(along<=0||along>=length/2)continue;
   assert.ok(Math.abs(-x*uz+z*ux)>Math.hypot(p.s[0],p.s[2])/2+.35,`${w.name}/${seed}: post in first view`);
  }
 }
});

test('88: reef banks visibly mark both sides while all outside scenery stays out of physics',()=>{
 const r=make('さんご礁の水中ステージ',3),[a,b]=r.plan.underwater.route,l=Math.hypot(b[0]-a[0],b[2]-a[2]),ux=(b[0]-a[0])/l,uz=(b[2]-a[2])/l;
 const bank=r.objects.find(o=>o.name==='さんご礁の水際の景物');assert.ok(bank);
 const coral=bank.diorama.parts.filter(p=>p.underwaterWorld==='coral');assert.ok(coral.length>=12);
 const sides=new Set(coral.map(p=>Math.sign(-(bank.pos[0]+p.p[0]-a[0])*uz+(bank.pos[2]+p.p[2]-a[2])*ux)));
 assert.ok(sides.has(-1)&&sides.has(1));assert.ok(coral.some(p=>bank.pos[1]+p.p[1]>4));
 for(const o of r.objects.filter(o=>o.name.includes('景物')||o.name.includes('外縁'))){assert.equal(o.diorama.colliders.length,0);assert.equal(o.diorama.hazards.length,0);}
 assert.ok(r.plan.underwater.boxes.every(b=>Math.min(b.s[0],b.s[2])===7));
});

test('88: twelve actual worlds and twelve course graphs combine independently',()=>{
 assert.equal(Object.keys(UNDERWATER_WORLDS).length,12);assert.equal(Object.keys(UNDERWATER_SHAPES).length,12);
 const forms=new Set(),looks=new Set();
 for(const world of Object.keys(UNDERWATER_WORLDS))for(const shape of Object.keys(UNDERWATER_SHAPES)){
  const r=make('水中ステージ',7,{themeId:`underwater_${world}`,layout:`underwater_${shape}`});
  assert.equal(r.report.underwater.world,world);assert.equal(r.report.underwater.shape,shape);
  assert.ok(r.report.checks.every(c=>c.ok),`${world}/${shape}`);
  forms.add(JSON.stringify(r.plan.underwater.paths));
  if(shape==='voyage')looks.add(JSON.stringify(r.objects.filter(o=>o.name.includes('景物')).map(o=>o.diorama.parts.map(p=>[p.g,p.p,p.s]))));
 }
 assert.equal(forms.size,12);assert.equal(looks.size,12);
});
test('88: plain local words and AI strings reach whole stages without schema enums',()=>{
 for(const text of ['海の底を進む','水中ステージ','沈没船を探検する','海底洞窟']){
  assert.equal(interpretRequest(text).mode,'athletic');assert.ok(make(text).plan.underwater);
 }
 assert.ok(make('さんご礁の水中ステージの途中に輪と泡がある').plan.underwater);
 const bp=readBlueprint({mode:'athletic',theme:'マングローブの根',layout:'水中ステージ・分岐合流'});
 assert.equal(bp.layout,'underwater');assert.equal(bp.underwater.world,'mangrove');assert.equal(bp.underwater.shape,'fork');
 const r=make('青い冒険',7,{blueprint:bp});assert.equal(r.report.underwater.world,'mangrove');assert.equal(r.report.underwater.shape,'fork');
 assert.ok(r.report.fidelity.items.some(i=>i.value==='dive'&&i.status==='met'));
 assert.ok(r.objects.some(o=>o.diorama?.env?.underwater));
 assert.equal(BLUEPRINT_SCHEMA.properties.layout.enum,undefined);assert.equal(BLUEPRINT_SCHEMA.properties.modules.items.enum,undefined);
 assert.ok(blueprintPrompt('').length<18000);assert.ok(!blueprintPrompt('').includes('underwater_switchback'));
});
test('88: section requests and other modes retain their own water policy',()=>{
 assert.equal(make('途中で潜るアスレチック').plan.underwater,undefined);
 for(const mode of ['free','fps'])assert.equal(generateDiorama({text:'さんご礁の水中ステージ',mode,seed:7}).plan.underwater,undefined);
 assert.equal(resolveTheme('underwater_coral').sky.bg,resolveTheme('undersea').sky.bg);
 assert.equal(resolveTheme('mangrove').sky.bg,THEMES.mangrove.sky.bg);
 assert.equal(resolveTheme('mangrove').name,THEMES.mangrove.name);
});
test('88: a diver starts, activates checkpoints and finishes at depth; recovery stays at that depth',()=>{
 const r=make(),w=createSpatialWorld(r.objects,{swimming:'dive'}),start=resolvePlayStart(r.objects,w,r.report.playStart);
 assert.deepEqual(start,r.report.playStart);
 const p=createPlayProgress(r.objects,w,start);assert.ok(p.snapshot().hasGoal);
 for(const q of r.plan.underwater.route)p.arrive(q);
 assert.ok(p.snapshot().goalReached);assert.equal(p.snapshot().checkpointCount,p.snapshot().checkpointTotal);
 const recovered=p.recover().feet;assert.ok(w.waterAt(recovered[0],recovered[2],recovered[1]));
 const fps=createSpatialWorld(r.objects,{swimming:false});assert.notDeepEqual(resolvePlayStart(r.objects,fps,start),start);
});
test('88: seeds change physical geometry and chapter 70 reads a nonempty underwater footprint',()=>{
 const prints=[],signatures=new Set();
 for(let seed=1;seed<=10;seed++){const r=make(undefined,seed);signatures.add(JSON.stringify(r.objects.map(o=>[o.name,o.pos,o.size,o.diorama?.parts])));const fp=stageFingerprint(r);assert.ok(fp.fill>0);assert.ok(fp.skeleton.includes('a')||fp.skeleton.includes('b')||fp.skeleton.includes('c')||fp.skeleton.includes('d'));prints.push(fp);}
 assert.equal(signatures.size,10);assert.ok(prints.some(p=>stageSimilarity(p,prints[0])<.7));
});
test('88: existing water 87 tools swim the entire course and every sampled pocket escapes',()=>{
 const r=make('沈没船を探検する');assert.ok(checkDiveRoutes(r.objects).every(r=>r.ok));
 const proof=inspectDiveVolumes(r.objects);assert.ok(proof.ok,JSON.stringify(proof));assert.ok(proof.samples>100);assert.equal(proof.escaped,proof.samples);
});
test('88: old JSON and imported underwater markers/route metadata retain physical behavior',()=>{
 const r=make('海藻の森の水中ステージ');
 const saved=JSON.parse(JSON.stringify({metadata:{game_mode:'platforming'},objects:r.objects}));
 const loaded=validateProjectImport(saved,SEMANTIC_PREFABS,MODE_CONFIG).objects;
 assert.deepEqual(loaded.map(o=>o.diorama),saved.objects.map(o=>o.diorama));
 assert.ok(checkDiveRoutes(loaded).every(r=>r.ok));
 const w=createSpatialWorld(loaded,{swimming:'dive'}),p=createPlayProgress(loaded,w,r.report.playStart);p.arrive(r.plan.anchors.goal);assert.ok(p.snapshot().goalReached);
});
test('88: the breadth table adds worlds and course graphs once, without invented mechanics',async()=>{
 const inv=await inventory82();assert.equal(inv.counts.underwaterWorlds,12);assert.equal(inv.counts.underwaterShapes,12);assert.equal(inv.counts.mechanics,12);assert.equal(inv.total,1029);
});
test('88: an actually blocked swimming course fails and a submerged goal cannot trigger through a wall',()=>{
 const r=make('さんご礁の水中ステージ・輪をたどる長い旅'),[a,b]=r.plan.underwater.route;
 const p=a.map((v,i)=>(v+b[i])/2),alongX=Math.abs(a[0]-b[0])>Math.abs(a[2]-b[2]);
 const wall={id:'wall',role:'wall',type:'box',pos:[p[0],9,p[2]],size:alongX?[.3,18,20]:[20,18,.3],rot:[0,0,0]};
 assert.equal(inspectUnderwaterStage([...r.objects,wall],r.plan,{audit:false}).ok,false);
 const box=(id,role,pos,size,extra={})=>({id,role,type:'box',pos,size,rot:[0,0,0],...extra});
 const objects=[box('w','water',[0,4,0],[10,8,10],{waterKind:'dive'}),box('barrier','wall',[.5,4,0],[.1,8,4]),box('g','goal',[.9,2,0],[1,.2,1],{diorama:{swimTarget:true}})];
 const world=createSpatialWorld(objects,{swimming:'dive'}),progress=createPlayProgress(objects,world,[0,2,0]);
 progress.arrive([.1,2,0]);assert.equal(progress.snapshot().goalReached,false);
 progress.arrive([1,2,0]);assert.equal(progress.snapshot().goalReached,true);
});
test('88: dock fences stop map-edge falls and every ship roof stays inside its water footprint',()=>{
 for(let seed=1;seed<=10;seed++){
  const r=make('沈没船を探検する',seed),world=createSpatialWorld(r.objects,{swimming:'dive'}),d=r.plan.underwater.dock;
  for(const [dx,dz]of [[-1,0],[0,-1],[0,1]]){
   let s={x:d[0],y:d[1],z:d[2],vy:0};
   for(let i=0;i<300;i++){s=advanceWalker(world,s,dx*5/60,dz*5/60,1/60);assert.ok(s.y>=18.1,`dock ${seed}`);}
  }
  const sea=r.plan.underwater.boxes;
  for(const o of r.objects)for(const c of o.diorama?.colliders||[]){
   if(!c.walk||c.s[1]!==.5)continue;
   const p=o.pos.map((v,i)=>v+c.p[i]);
   for(const u of [-1,1])for(const v of [-1,1]){
    const angle=c.ry||0,x=p[0]+u*c.s[0]/2*Math.cos(angle)+v*c.s[2]/2*Math.sin(angle),z=p[2]-u*c.s[0]/2*Math.sin(angle)+v*c.s[2]/2*Math.cos(angle);
    assert.ok(sea.some(b=>Math.abs(x-b.p[0])<=b.s[0]/2+.01&&Math.abs(z-b.p[2])<=b.s[2]/2+.01),`roof ${seed}`);
   }
  }
 }
});
