import test from 'node:test';
import assert from 'node:assert/strict';
import {fitGeneratedGround} from '../src/core/generatedGroundFit.js';
import {worldXZ,footprintContains,createSpatialWorld} from '../src/core/spatialGeometry.js';
import {resolvePlayStart} from '../src/core/playStart.js';
const object=(id,role,x,z,size=[2,2,2],rot=[0,0,0])=>({id,role,type:'box',pos:[x,size[1]/2,z],size,rot,material:0});
const ground={...object('g','ground',0,0,[60,.2,50]),pos:[0,-.1,0]};
const contents=[object('a','prop',12,8),object('b','prop',18,12,[4,3,4])];
const scene=[ground,...contents],options={plan:{mode:'content',margin:2},request:'実物の範囲と歩く余白に合わせる。',brief:{requirements:[]}};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('only the ground is fitted to actual contents plus the AI margin, preserving all content poses and sizes',()=>{
 const before=structuredClone(scene),r=fitGeneratedGround(scene,options),g=r.objects[0];
 assert.equal(r.report.applied,true);assert.equal(r.objects.length,scene.length);assert.deepEqual(g.size,[13,.2,11]);assert.deepEqual(g.pos,[15.5,-.1,10.5]);
 assert.equal(g.id,ground.id);assert.equal(g.material,ground.material);
 assert.equal(r.objects[1],contents[0]);assert.equal(r.objects[2],contents[1]);assert.deepEqual(scene,before);
 assert.ok(Object.values(r.report.achievedMargins).every(v=>v===2));
 const spawn=object('start','spawn',24,9,[.1,.1,.1]);
 const withSpawn=fitGeneratedGround([...scene,spawn],options);assert.ok(footprintContains(withSpawn.objects[0],24,9,1.9));
});

test('the ground local frame handles translation and yaw, and pitched objects use their full projected box',()=>{
 const r=fitGeneratedGround(scene,options),angle=.63,movedGround={...ground,pos:[30,-.1,-20],rot:[0,angle,0]};
 const moved=[movedGround,...contents.map(o=>{const[x,z]=worldXZ(movedGround,o.pos[0],o.pos[2]);return {...o,pos:[x,o.pos[1],z],rot:[0,angle,0]};})];
 const t=fitGeneratedGround(moved,options);t.objects[0].size.forEach((v,i)=>close(v,r.objects[0].size[i]));
 const expected=worldXZ(movedGround,r.objects[0].pos[0],r.objects[0].pos[2]);close(t.objects[0].pos[0],expected[0]);close(t.objects[0].pos[2],expected[1]);
 const tilted=fitGeneratedGround([ground,object('tilt','prop',12,8,[2,4,1],[Math.PI/2,0,0])],options);
 close(tilted.objects[0].size[0],6);close(tilted.objects[0].size[2],8);
});

test('explicit ground dimensions, area and whitespace veto fitting even if the AI chooses content mode',()=>{
 for(const request of ['幅20m、奥行18mの地面。','20×18mのステージ','10m四方の敷地','面積100平方メートルの展示','幅二十メートルの床','a 20m wide room','手前に広い余白を残す。','広い余白。屋台だけ。','余白を広く。','余白を埋めずに保つ。','余白はそのまま残す。','余白を縮めない。','床を縮小しない。']){
  const r=fitGeneratedGround(scene,{...options,request});assert.equal(r.objects,scene,request);assert.equal(r.report.applied,false,request);
 }
 const brief={requirements:[{kind:'groundWidth',role:'ground',value:60}]};assert.equal(fitGeneratedGround(scene,{...options,brief}).objects,scene);
 assert.equal(fitGeneratedGround(scene,{...options,request:'植物を巨大化して埋めない。'}).report.applied,true);
  assert.equal(fitGeneratedGround(scene,{...options,request:'主役が大きな空き地の隅に孤立しないようにする。'}).report.applied,true);
  assert.equal(fitGeneratedGround(scene,{...options,request:'広い余白のある展示。'}).report.applied,false);
});

test('a local measured path width does not become an unrelated ground width',()=>{
 const request='幅2mの通路を残す。';
 const r=fitGeneratedGround(scene,{...options,request,brief:{requirements:[{kind:'width',role:'corridor',evidence:request,value:2}]}});
 assert.equal(r.report.applied,true);
  assert.equal(fitGeneratedGround(scene,{...options,request:'人が歩く幅2m以上の通路を残す。'}).report.applied,true);
  assert.equal(fitGeneratedGround(scene,{...options,request:'通路のあるステージの幅20m。'}).report.applied,false);
});

test('legacy scenes, reference images, compiled terrain and profile geometry retain their domains',()=>{
 assert.equal(fitGeneratedGround(scene).objects,scene);
 for(const extra of [{hasImage:true},{mode:'combat'},{terrainCompilation:{source:{}}},{plan:{mode:'preserve',margin:0}}])assert.equal(fitGeneratedGround(scene,{...options,...extra}).objects,scene);
 const shaped=[...scene,{...object('hill','landform',0,0),terrainProfile:{}}];assert.equal(fitGeneratedGround(shaped,options).objects,shaped);
 const invalid=fitGeneratedGround(scene,{...options,plan:{mode:'content',margin:0}});assert.ok(invalid.issues.length);
});

test('fitting never enlarges the original domain or hides invalid contents, and full floor slabs prevent cropping',()=>{
 const outside=[ground,object('outside','prop',32,0)];assert.equal(fitGeneratedGround(outside,options).objects,outside);
 const floor=[ground,{...ground,id:'floor',role:'platform'}];assert.equal(fitGeneratedGround(floor,options).objects,floor);
 const edge=[ground,object('edge','prop',28,0)];const r=fitGeneratedGround(edge,options);
 assert.equal(r.report.limitedByOriginalDomain,true);
 assert.ok(r.objects[0].size[0]<=ground.size[0]);assert.ok(r.objects[0].pos[0]+r.objects[0].size[0]/2<=30+1e-6);
 assert.ok(Object.values(r.report.achievedMargins).every(n=>n>=0));
});

test('the play start can recover onto a fitted floor far beyond the previous local search radius',()=>{
 const r=fitGeneratedGround(scene,options),world=createSpatialWorld(r.objects);
 const feet=resolvePlayStart(r.objects,world,[-50,0,-50]);
 assert.ok(footprintContains(r.objects[0],feet[0],feet[2]));assert.ok(Number.isFinite(world.floor(feet[0],feet[2],feet[1])));
 assert.equal(world.blocked(...[feet[0],feet[2],feet[1]]),false);
});
