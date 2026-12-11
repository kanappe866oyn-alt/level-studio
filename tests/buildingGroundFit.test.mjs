import test from 'node:test';
import assert from 'node:assert/strict';
import {seatBuildingsOnGround} from '../src/core/buildingGroundFit.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {generatedPlacementIssues} from '../src/core/generatedStageInspection.js';
import {validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const floor=(w=36,d=36)=>({id:'gr1',name:'地面',role:'ground',type:'box',pos:[0,-.1,0],size:[w,.2,d],rot:[0,0,0],variant:1,material:0});
const building=(id,variant,x,z,extra={})=>{const size=getModelDefault('building',variant).size;return {id,name:id,role:'building',variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],supportId:'gr1',...extra};};
const STATION=23;

test('the live station: a building 20 cm past the edge of its floor is slid back on by the least distance, nothing else changes',()=>{
 const station=building('stn1',STATION,0,-12);
 // the model put it at z=-12; its depth 12.4 m reaches z=-18.2 on a 36 m floor (edge -18)
 assert.ok(station.pos[2]-station.size[2]/2<-18,'it overruns the floor');
 assert.ok(generatedPlacementIssues([floor(),station]).some(i=>/底面全体を支持できません/.test(i)));
 const result=seatBuildingsOnGround([floor(),station]);
 assert.equal(result.moves.length,1);
 const [move]=result.moves;assert.equal(move.id,'stn1');
 assert.ok(move.distance>=.2&&move.distance<=.35,`moved ${move.distance}`);
 assert.equal(move.after[1],station.pos[1],'height unchanged');
 const moved={...station,pos:move.after};
 assert.deepEqual(generatedPlacementIssues([floor(),moved]),[]);
 assert.ok(moved.pos[2]-moved.size[2]/2>=-18,'inside the floor');
 assert.ok(Math.abs(moved.pos[0])<.05,'slid straight back, not sideways');
});

test('an overrun of more than a metre, a building already on its floor, a custom shape and a pinned request are left alone',()=>{
 const wide=building('far',STATION,0,-14);
 assert.ok(wide.pos[2]-wide.size[2]/2<-19.5,'more than 1 m past the edge');
 assert.deepEqual(seatBuildingsOnGround([floor(),wide]).moves,[]);
 assert.deepEqual(seatBuildingsOnGround([floor(),building('ok',STATION,0,-10)]).moves,[]);
 assert.deepEqual(seatBuildingsOnGround([floor(),building('c',STATION,0,-12,{customModelUrl:'x.glb'})]).moves,[]);
 const fixed=a=>assembleGeneration(structuredClone(a),validateObjects(structuredClone(a)),{requirements:[]},{request:'座標を固定して配置する'});
 assert.deepEqual(fixed([floor(),building('stn1',STATION,0,-12)]).objects.find(o=>o.id==='stn1').pos,building('stn1',STATION,0,-12).pos);
});

test('a building is never slid into a neighbouring building to find room; the assembly records the move and the inspection then passes',()=>{
 const station=building('stn1',STATION,0,-12),neighbour=building('next',8,0,0);
 // its near edge is 10 cm from the station: the 20 cm the station needs would push it into the neighbour
 neighbour.pos=[0,neighbour.pos[1],-5.8+.1+neighbour.size[2]/2];
 assert.deepEqual(seatBuildingsOnGround([floor(),station,neighbour]).moves,[],'no room: left for the inspection to report');
 const raw=[floor(),station];
 const result=assembleGeneration(structuredClone(raw),validateObjects(structuredClone(raw)),{requirements:[]},{request:''});
 const moved=result.objects.find(o=>o.id==='stn1');
 assert.notDeepEqual(moved.pos,station.pos);
 assert.deepEqual(moved.size,station.size);assert.deepEqual(moved.rot,station.rot);
 assert.ok(result.changes.some(c=>c.id==='stn1'&&/床の内側へ/.test(c.reason)));
 assert.deepEqual(result.issues.filter(i=>/底面全体を支持できません/.test(i)),[]);
 assert.deepEqual(generatedPlacementIssues(result.objects),[]);
});

test('a surfaceY the model wrote on a catalogue building, fence part, landmark or tower is ignored (position and support are still checked), not a failure that costs a repair round',()=>{
 const native=(id,role,variant,x,z)=>{const size=getModelDefault(role,variant).size,o={id,name:id,role,variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],supportId:'gr1'};return {...o,surfaceY:o.pos[1]+size[1]/2};};
 const objects=[floor(60,60),native('house','building',19,-10,0),native('fence','barrier',3,8,8),native('mill','landmark',3,10,-10)];
 const result=assembleGeneration(structuredClone(objects),validateObjects(structuredClone(objects)),{requirements:[]},{request:''});
 assert.deepEqual(result.issues.filter(i=>/surfaceY/.test(i)),[]);
 assert.equal(result.changes.filter(c=>/収録モデルへのsurfaceY/.test(c.reason)).length,3);
 for(const id of ['house','fence','mill'])assert.deepEqual(result.objects.find(o=>o.id===id).pos,objects.find(o=>o.id===id).pos,'nothing is moved by it');
 // a generated floor keeps its surfaceY meaning
 const slab={id:'slab',name:'床',role:'platform',type:'box',pos:[0,.5,0],size:[4,1,4],rot:[0,0,0],variant:1,material:0,surfaceY:3};
 const out=assembleGeneration(structuredClone([floor(),slab]),validateObjects(structuredClone([floor(),slab])),{requirements:[]},{request:''}).objects.find(o=>o.id==='slab');
 assert.equal(out.pos[1]+out.size[1]/2,3);
});

test('a building far past its floor is reported with a spot on the floor that carries it, or with the floor being too small',()=>{
 const far=building('bg1',4,0,-13.5);
 const ground=floor(24,30);
 const message=generatedPlacementIssues([ground,far]).find(i=>/底面全体を支持できません/.test(i));
 assert.ok(message);
 const hint=/例えば中心を\[(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\]へ動かす/.exec(message);
 assert.ok(hint,message);
 const moved={...far,pos:[+hint[1],+hint[2],+hint[3]]};
 assert.deepEqual(generatedPlacementIssues([ground,moved]),[],'the named spot really is supported');
 const tiny=generatedPlacementIssues([floor(6,6),far]).find(i=>/底面全体を支持できません/.test(i));
 assert.match(tiny,/床が建物の実寸より小さい/);
});
