import test from 'node:test';
import assert from 'node:assert/strict';
import ORIENTATION from '../src/data/model_orientation.json' with {type:'json'};
import {approachWays,faceApproachModels} from '../src/core/approachFacing.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const floor={id:'floor',name:'地面',role:'ground',type:'box',pos:[0,-.1,0],size:[60,.2,80],rot:[0,0,0],variant:1,material:0};
// A way along z, from z=-16 to z=20.
const path={id:'path',name:'参道',role:'corridor',type:'box',pos:[0,-.04,2],size:[4,.1,36],rot:[0,0,0],variant:1,material:0};
const prop=(id,variant,x,z,extra={})=>{const size=getModelDefault('prop',variant).size;return {id,name:id,role:'prop',variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
const HALL=76,HONDEN=77,OFFICE=83,KOMAINU=79,CHAIR=5;
const turn=(objects,options)=>{const raw=structuredClone(objects),next=structuredClone(objects),{changes}=faceApproachModels(raw,next,options);return {changes,by:id=>next.find(o=>o.id===id),yaw:id=>next.find(o=>o.id===id).rot[1]};};
const front=yaw=>[Math.sin(yaw),Math.cos(yaw)];

test('a hall at the end of a way, left at the default turn with its front away from the way, is turned to face back along it',()=>{
 const objects=[floor,path,prop('hall',HALL,0,18),prop('honden',HONDEN,0,26),prop('box',81,0,13.4)];
 const result=turn(objects);
 for(const id of ['hall','honden','box']){assert.ok(Math.abs(Math.abs(result.yaw(id))-Math.PI)<1e-3,`${id} yaw ${result.yaw(id)}`);}
 assert.deepEqual(result.changes.map(c=>c.id).sort(),['box','hall','honden']);
 for(const id of ['hall','honden','box'])assert.deepEqual(result.by(id).pos,objects.find(o=>o.id===id).pos,'only the turn changes');
 assert.match(result.changes[0].reason,/path/);
});

test('a model beside a way turns to the nearest point of the way; one already facing it, or aimed or turned by the AI, is left alone',()=>{
 const office=prop('office',OFFICE,8,4);
 const result=turn([floor,path,office]);
 const [fx,fz]=front(result.yaw('office'));assert.ok(fx<-.99&&Math.abs(fz)<.05,`front ${fx},${fz}`);
 assert.deepEqual(turn([floor,path,{...office,rot:[0,-Math.PI/2,0]}]).changes,[],'already facing the way');
 assert.deepEqual(turn([floor,path,{...office,rot:[0,.9,0]}]).changes,[],'the AI turned it');
 const raw=[floor,path,{...office,facingTargetId:'path'}];
 assert.deepEqual(faceApproachModels(raw,structuredClone(raw)).changes,[],'the AI aimed it');
});

test('only models registered as approached from the front are turned, and only upright, ordinary ones',()=>{
 // buildings carry the flag too (they are structures a way may end at), but only props are turned by this pass
 const approached=Object.entries(ORIENTATION).filter(([k,v])=>v.approach&&k.startsWith('prop/')).map(([k])=>k).sort();
 assert.deepEqual(approached,['prop/76','prop/77','prop/80','prop/81','prop/82','prop/83','prop/88','prop/97','prop/98']);
 assert.deepEqual(turn([floor,path,prop('chair',CHAIR,0,18),prop('komainu',KOMAINU,3,18)]).changes,[],'a chair faces its table, a guardian its partner');
 const hall=prop('hall',HALL,0,18);
 for(const change of [{customModelUrl:'x.glb'},{surface:'wood'},{rot:[.2,0,0]},{type:'cylinder'}])assert.deepEqual(turn([floor,path,{...hall,...change}]).changes,[],JSON.stringify(change));
});

test('no way near, a way too far, a way on both sides of equal length, or a plaza instead of a way: nothing is turned',()=>{
 const hall=prop('hall',HALL,0,18);
 assert.deepEqual(turn([floor,hall]).changes,[]);
 assert.deepEqual(turn([floor,{...path,pos:[0,-.04,-40]},hall]).changes,[],'out of reach');
 const middle=prop('middle',HALL,0,2);
 assert.deepEqual(turn([floor,path,middle]).changes,[],'on the way with the same length either side');
 const plaza={...path,id:'plaza',size:[16,.1,18],pos:[0,-.04,4]};
 assert.deepEqual(approachWays([plaza]),[]);
 assert.deepEqual(turn([floor,plaza,hall]).changes,[]);
});

test('drawn paths and terrain paths are ways too',()=>{
 const spline={id:'trail',name:'小道',role:'path',type:'spline',variant:1,material:0,pos:[0,0,0],size:[2,.1,2],rot:[0,0,0],points:[[0,0,-14],[0,0,2],[0,0,12]]};
 const hall=prop('hall',HALL,0,18);
 assert.ok(Math.abs(Math.abs(turn([floor,spline,hall]).yaw('hall'))-Math.PI)<1e-3);
 const terrainPaths=[{width:3,points:[{x:0,z:-14},{x:0,z:12}]},{from:'terrace',points:[{x:20,z:0},{x:30,z:0}]}];
 assert.ok(Math.abs(Math.abs(turn([floor,hall],{paths:terrainPaths}).yaw('hall'))-Math.PI)<1e-3);
 assert.equal(approachWays([floor],terrainPaths).length,1,'a terrace is not a way');
});

test('on the ordinary assembly path the turn is recorded, positions only move for real overlaps, and pinned coordinates keep every turn',()=>{
 const objects=[floor,path,prop('hall',HALL,0,18),prop('honden',HONDEN,0,26)];
 const assemble=(request='')=>{const raw=structuredClone(objects);return assembleGeneration(raw,validateObjects(structuredClone(raw)),{requirements:[]},{request});};
 const result=assemble();assert.deepEqual(result.issues,[]);
 const hall=result.objects.find(o=>o.id==='hall');assert.ok(Math.abs(Math.abs(hall.rot[1])-Math.PI)<1e-3);
 assert.deepEqual(hall.pos,objects[2].pos);
 assert.equal(result.changes.filter(c=>/正面が.*反対を向いていた/.test(c.reason)).length,2);
 const pinned=assemble('座標を固定して配置する');assert.deepEqual(pinned.objects.find(o=>o.id==='hall').rot,[0,0,0]);
});
