import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCollisions} from '../src/core/rules.js';
import {isWallEndJoin} from '../src/core/wallJoins.js';

const wall=(id,pos,size,yaw=0,extra={})=>({id,name:id,role:'wall',type:'box',variant:1,material:0,pos,size,rot:[0,yaw,0],...extra});
const north=wall('n',[0,1.5,-4.95],[11,3,.1]),west=wall('w',[-5.45,1.5,0],[.1,3,10]),south=wall('s',[0,1.5,4.95],[11,3,.1]),east=wall('e',[5.45,1.5,0],[.1,3,10]);

test('a closed room of four walls has joined corners, not collisions',()=>{
 assert.equal(isWallEndJoin(north,west),true);assert.equal(isWallEndJoin(west,north),true);
 assert.equal(checkCollisions([north,west,south,east]),0);
});

test('a T-junction ending inside the through wall is a join; a rotated room is joined identically',()=>{
 assert.equal(checkCollisions([wall('a',[0,1.5,0],[8,3,.1]),wall('b',[0,1.5,2.05],[.1,3,4])]),0);
 const turn=(o,t)=>{const c=Math.cos(t),s=Math.sin(t);return {...o,pos:[c*o.pos[0]+s*o.pos[2],o.pos[1],-s*o.pos[0]+c*o.pos[2]],rot:[0,o.rot[1]+t,0]};};
 assert.equal(checkCollisions([north,west,south,east].map(o=>turn(o,.7))),0);
});

test('walls crossing through each other, running along each other, skewed or merely slab-like remain candidates',()=>{
 assert.equal(checkCollisions([wall('a',[0,1.5,0],[8,3,.1]),wall('b',[0,1.5,0],[.1,3,8])]),1,'a plus-shaped crossing passes through both');
 assert.equal(checkCollisions([wall('a',[0,1.5,0],[8,3,.1]),wall('b',[1,1.5,.03],[8,3,.1])]),1,'parallel overlap');
 assert.equal(checkCollisions([wall('a',[0,1.5,0],[8,3,.1]),wall('b',[0,1.5,1],[.1,3,4],Math.PI/4)]),1,'skewed junction');
 assert.equal(checkCollisions([wall('a',[0,1.5,0],[8,3,.1]),wall('b',[2,1.5,1.5],[1,3,3])]),1,'thick slab, not a wall segment');
 assert.equal(isWallEndJoin(north,{...west,role:'building'}),false);assert.equal(isWallEndJoin(north,{...west,customModelUrl:'x.glb'}),false);
 assert.equal(isWallEndJoin(north,{...west,spatialAppearance:{railing:true}}),false);
});

test('a run of one fence part laid end to end, with ends overlapping by a hair, is not a collision; a real overlap, a crossing and other things still are',async()=>{
 const {isRunJoin}=await import('../src/core/wallJoins.js');
 const {inspectCollisions}=await import('../src/core/rules.js');
 const part=(id,x,z,extra={})=>({id,name:id,role:'barrier',variant:3,type:'box',material:0,pos:[x,.76,z],size:[4.4,1.52,.22],rot:[0,0,0],...extra});
 const ground={id:'g',role:'ground',type:'box',pos:[0,-.1,0],size:[60,.2,60],rot:[0,0,0],variant:1,material:0};
 // the live farm: 4.4 m parts set 4.3 m apart
 assert.equal(isRunJoin(part('a',0,0),part('b',4.3,0)),true);
 assert.equal(isRunJoin(part('b',4.3,0),part('a',0,0)),true);
 assert.equal(isRunJoin(part('a',0,0),part('b',4.3,0,{rot:[0,Math.PI,0]})),true,'turned half a turn is the same line');
 assert.equal(isRunJoin(part('a',0,0),part('b',3.4,0)),false,'a metre of overlap is a real overlap');
 assert.equal(isRunJoin(part('a',0,0),part('b',4.3,.5)),false,'offset from the line');
 assert.equal(isRunJoin(part('a',0,0),part('b',0,4.3,{rot:[0,Math.PI/2,0]})),false,'across, not end to end');
 assert.equal(isRunJoin(part('a',0,0),part('b',4.3,0,{role:'cover'})),false,'another role');
 assert.equal(isRunJoin(part('a',0,0),part('b',4.3,0,{customModelUrl:'x.glb'})),false);
 assert.equal(isRunJoin(part('a',0,0),{...part('b',4.3,0),role:'barrier',size:[1,3,2.5]}),false,'a block is not a run part');
 const run=Array.from({length:11},(_,i)=>part('f'+i,-21.5+i*4.3,0));
 assert.equal(inspectCollisions([ground,...run]).count,0,'eleven parts set 4.3 m apart: no candidates');
 assert.equal(inspectCollisions([ground,part('a',0,0),part('b',3.4,0)]).count,1);
});
