import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama, rerollPiece } from '../src/diorama/generate.js';
import { judgeFidelity, requirementsFor, largestWaterPatch } from '../src/diorama/fidelity.js';
import { UNDERWATER_WORLDS, UNDERWATER_SHAPES, underwaterStory } from '../src/diorama/underwaterCatalog.js';
import { materialFor, materialKey, updateLiquids, playClock } from '../src/diorama/render/geometry.js';
import { pieceDisplayName } from '../src/diorama/pieceNames.js';
import { roomOf } from '../src/diorama/regenerate.js';
import { inspectWater } from '../src/core/waterNavigation.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { cleanScene } from '../functions/_lib/reviewClean.js';
const text='沈没船の中を抜ける海の底のコース';
const blueprint={mode:'athletic',theme:'undersea',layout:'underwater',underwater:{world:'wreck',shape:'ship'},vertical:['cave'],flow:['gate'],requirements:[
 {kind:'place',value:'undersea',quote:'海の底',source:'ai'},
 {kind:'play',value:'none',quote:'沈没船の中を抜ける',source:'ai'},
 {kind:'vertical',value:'cave',quote:'洞窟（入口と中の通り道）',source:'ai'},
]};
test('90: the actual ship course satisfies the requested sea bottom and passage, without AI additions',()=>{
 for(let seed=1;seed<=10;seed++){
  const r=generateDiorama({text,mode:'athletic',seed,blueprint});
  assert.equal(r.report.underwater.world,'wreck');assert.equal(r.report.underwater.shape,'ship');
  assert.ok(r.report.fidelity.items.every(i=>i.status==='met'),JSON.stringify(r.report.fidelity.items));
  assert.ok(!r.report.fidelity.items.some(i=>i.value==='cave'||i.value==='gate'));
  for(const i of r.report.fidelity.items)assert.doesNotMatch(i.reason,/検査|経路|ゲームと同じ|手元|型・世界観/);
 }
 assert.equal(requirementsFor({text,blueprint}).addedByAI.length,1);
 assert.equal(requirementsFor({text,blueprint:{requirements:[{kind:'object',value:'none',quote:''}]}}).list.some(i=>i.value==='none'),false);
 const asked=requirementsFor({text:'洞窟を通り、空を飛んで帰る',blueprint:{requirements:[{kind:'vertical',value:'cave',quote:'洞窟'},{kind:'play',value:'none',quote:'空を飛んで帰る'}]}});
 assert.equal(asked.list.filter(i=>i.source!=='local').length,2,'explicit unsupported requests remain visible');
});
test('90: flow and height results use complete, specific sentences without diagnostic details',()=>{
 const report={mode:'free',layout:'indoor',themeId:'school',metrics:{roofDeck:true},checks:[{id:'reach',ok:true},{id:'flow_keys',ok:true}],flow:{steps:[{kind:'key'}]}};
 const f=judgeFidelity({requirements:[{kind:'vertical',value:'roof',quote:'屋上'},{kind:'flow',value:'key',quote:'鍵と扉'}],source:'local',objects:[],report,plan:{}});
 assert.deepEqual(f.items.map(i=>i.reason),['「屋上」へ行けます','鍵を取って扉を開けられます']);
 report.checks[1].ok=false;report.flow.missing=[{kind:'key',why:'internal_graph_route_0'}];
 const failed=judgeFidelity({requirements:[{kind:'flow',value:'key',quote:'鍵と扉'}],source:'local',objects:[],report,plan:{}});
 assert.equal(failed.items[0].status,'partial');assert.doesNotMatch(failed.items[0].reason,/internal|_|検査/);
});
test('90: all 144 world and route descriptions are complete Japanese sentences',()=>{
 for(const world of Object.keys(UNDERWATER_WORLDS))for(const shape of Object.keys(UNDERWATER_SHAPES)){
  const s=underwaterStory(world,shape);
  assert.ok(s.endsWith('金色のゴールを目指します。'));
  assert.doesNotMatch(s,/を、|抜けるで|巡るで|登るで|するで|Space|Shift|検査|経路/);
  assert.ok(s.length<115);
 }
});
test('90: a lakeside village has a broad lake with local reading and different AI layouts on every variation',()=>{
 for(const ai of [undefined,{mode:'free',theme:'forest_village',layout:'forest',requirements:[{kind:'place',value:'lake',quote:'湖'},{kind:'place',value:'village',quote:'村'}]}])for(let seed=1;seed<=5;seed++)for(const vary of [0,1,4]){
  const r=generateDiorama({text:'湖のほとりの村',mode:'free',seed,vary,blueprint:ai});
  assert.equal(r.report.layout,'lake');assert.ok(largestWaterPatch(r.objects)>=300);
  assert.equal(r.report.fidelity.items.find(i=>i.value==='lake').status,'met');
  assert.equal(r.report.fidelity.items.find(i=>i.value==='village').status,'met');
 }
});
test('90: a whole town also has a lake beside it, and removing water or houses changes the verdict',()=>{
 const r=generateDiorama({text:'湖のほとりの村をまるごと歩く',mode:'free',seed:7});
 assert.equal(r.report.layout,'town');assert.ok(largestWaterPatch(r.objects)>1000);
 assert.equal(inspectWater(r.objects,{spacing:2}).ok,true,'the lake has a real swimming exit back to the bank');
 const judge=objects=>judgeFidelity({requirements:[{kind:'place',value:'lake',quote:'湖'},{kind:'place',value:'village',quote:'村'}],source:'local',objects,report:r.report,plan:r.plan}).items;
 assert.ok(judge(r.objects).every(i=>i.status==='met'));
 const dry=r.objects.map(o=>!o.diorama?.parts?o:{...o,diorama:{...o.diorama,parts:o.diorama.parts.filter(p=>p.m!=='water')}});
 assert.equal(judge(dry)[0].status,'missed');
 assert.equal(judge(r.objects.filter(o=>o.diorama?.kind!=='building'))[1].status,'missed');
 const ponds=[-10,10].map(x=>({pos:[x,0,0],diorama:{parts:[{m:'water',c:'#3399cc',g:'cyl',p:[0,0,0],s:[8,.1,8]}]}}));
 assert.ok(largestWaterPatch(ponds)<100,'two small separated ponds never count as a lake');
});
test('90: readable part names preserve seeded keys and rebuilding only replaces the selected part',()=>{
 const request={text:'水の上を跳んで渡るコース',mode:'athletic',seed:3};
 const r=generateDiorama(request);
 assert.equal(pieceDisplayName('通路0_0_0'),'スタートの通路');
 assert.equal(pieceDisplayName('通路1_0_13'),'1番目と2番目の間の通路');
 assert.equal(pieceDisplayName('組み立てた町の地形'),'町の地面');
 assert.equal(pieceDisplayName('オフィス2・2階の給湯室'),'オフィス（2番目）・2階の給湯室');
 assert.doesNotMatch(r.report.layoutName,/骨格|組み立て|か所/);
 for(const o of r.objects)assert.doesNotMatch(o.name,/[a-zA-Z_]|景物|外縁|^\d+\./);
 const fps=generateDiorama({text:'峡谷の水門で撃ち合う',mode:'fps',seed:7});
 assert.ok(fps.objects.some(o=>o.name==='射線を切る壁（1番目）'));
 const old=r.objects.find(o=>o.diorama?.kind==='section');assert.ok(old);
 const next=rerollPiece(r.objects,{request,report:r.report,plan:r.plan},old.name);assert.ok(next);
 assert.equal(next.request.pieceVariation[old.diorama.sourceName],1);
 assert.equal(next.objects.filter((o,i)=>o!==r.objects[i]).length,1);
});
test('90: only dive water becomes see-through while editing and returns to the same play material',()=>{
 const prior=playClock.start;
 try{
  playClock.start=null;
  const part={m:'water',c:'#3a9ed4',waterKind:'dive'};
  const mat=materialFor(materialKey(part));const key=materialKey(part);
  updateLiquids(1,0,null);assert.equal(mat.opacity,.12);assert.equal(mat.userData.editorAlpha.value,.25);
  playClock.start=0;updateLiquids(2,0,null);
  assert.equal(mat.opacity,.52);assert.equal(mat.userData.editorAlpha.value,1);assert.equal(materialKey(part),key);
  assert.equal(mat,materialFor(key));
  playClock.start=null;updateLiquids(3,0,null);assert.equal(mat.opacity,.12);
  const fall=materialFor(materialKey({...part,waterKind:'fall'}));assert.equal(fall.opacity,.98);
 }finally{playClock.start=prior;updateLiquids(0,0,null);}
});
test('90: the real wave shader reduces its view-angle sheen only during editing',async()=>{
 const oldDocument=globalThis.document, oldImage=globalThis.ImageData;
 try{
  globalThis.document={createElement:()=>({getContext:()=>({putImageData(){}})})};
  globalThis.ImageData=class{constructor(data,width,height){Object.assign(this,{data,width,height});}};
  const render=await import('../src/diorama/render/geometry.js?words90-shader');
  const m=render.materialFor(render.materialKey({m:'water',c:'#399ed4',waterKind:'dive'}));
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <normalmap_pars_fragment>'};
  m.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/diffuseColor.a = mix\( diffuseColor.a, 1.0, waterFres \* 0.8 \) \* uWaterEditor/);
  assert.equal(shader.uniforms.uWaterEditor.value,.25);
  render.playClock.start=0;render.updateLiquids(1,0,null);assert.equal(shader.uniforms.uWaterEditor.value,1);assert.equal(m.opacity,.52);
  render.playClock.start=null;render.updateLiquids(2,0,null);assert.equal(shader.uniforms.uWaterEditor.value,.25);
 }finally{
  if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  if(oldImage===undefined)delete globalThis.ImageData;else globalThis.ImageData=oldImage;
 }
});
test('90: numbered rooms keep their floor and furniture relationships after the display name changes',()=>{
 const r=generateDiorama({text:'学校の中を歩く。教室を三つ',mode:'free',seed:3});
 const rooms=r.objects.filter(o=>/^教室\d+$/.test(o.diorama?.sourceName||''));assert.ok(rooms.length>=3);
 for(const main of rooms){
  const room=roomOf(r.objects,r.plan,main);assert.ok(room);assert.equal(room.key,main.diorama.sourceName);
  assert.ok(room.pieces.includes(main));assert.ok(room.floorP);assert.ok(room.furn);
  assert.equal(room.floorP.name,`${main.name}の床`);assert.equal(room.furn.name,`${main.name}の家具`);
  assert.equal(roomOf(r.objects,r.plan,room.furn).key,room.key);
  assert.doesNotMatch(room.furn.name,/教室\d/);
 }
});
test('90: school interiors in athletic mode stay inside across seeds',()=>{
 for(let seed=1;seed<=10;seed++){
  const r=generateDiorama({text:'学校の中のアスレチック',mode:'athletic',seed});
  assert.equal(r.report.layout,'rooms');assert.ok(r.report.checks.every(c=>c.ok));
  assert.ok(r.report.story.includes('教室'));
 }
});
test('90: review names fit the existing endpoint contract while editor names remain complete',()=>{
 const name='🪸'.repeat(21),objects=[{id:'sample',name,role:'prop',type:'box'}];
 const text=serializeSceneForAI(objects),packed=JSON.parse(text);
 assert.equal(objects[0].name,name);assert.equal([...packed[0].name].length,20);
 assert.equal(cleanScene(text).json,text);
});

test('final check: an AI that files 「海の底」 as a cave on an underwater stage still counts it as made', () => {
  const r = generateDiorama({ text: '沈没船の中を抜ける海の底のコース', mode: 'athletic', seed: 3 });
  const plan = r.plan || r.report?.plan;
  const objects = r.objects;
  const item = judgeFidelity({ requirements: [{ kind: 'vertical', value: 'cave', quote: '海の底', source: 'ai' }], source: 'ai', objects, report: r.report, analysis: r.analysis, plan }).items[0];
  assert.equal(item.status, 'met', item.why || item.reason);
});
