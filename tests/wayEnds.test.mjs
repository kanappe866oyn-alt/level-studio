import test from 'node:test';
import assert from 'node:assert/strict';
import {trimWayEnds} from '../src/core/wayEnds.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const floor={id:'floor',name:'地面',role:'ground',type:'box',pos:[0,-.1,0],size:[60,.2,80],rot:[0,0,0],variant:1,material:0};
// A way along z from z=-16 to z=20.
const way=(extra={})=>({id:'path',name:'参道',role:'corridor',type:'box',pos:[0,-.04,2],size:[4,.1,36],rot:[0,0,0],variant:1,material:0,...extra});
const model=(id,role,variant,x,z,extra={})=>{const size=getModelDefault(role,variant).size;return {id,name:id,role,variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
const HALL=76,HONDEN=77,TORII=75,LANTERN=78,VENDING=97;
const span=(o,axis)=>[o.pos[axis]-o.size[axis]/2,o.pos[axis]+o.size[axis]/2];

test('a way whose end runs under a hall stops where the hall begins; its start, width, thickness and height stay',()=>{
 const hall=model('hall',  'prop',HALL,0,18),input=way();
 const {trims}=trimWayEnds([floor,input,hall],{requirements:[]});
 assert.equal(trims.length,1);const [t]=trims;
 assert.equal(t.id,'path');assert.deepEqual(t.structures,['hall']);
 const [near]=span(hall,2),[start,end]=[t.pos[2]-t.size[2]/2,t.pos[2]+t.size[2]/2];
 assert.ok(Math.abs(start-(-16))<1e-3,'the start stays');assert.ok(end<=near&&near-end<.02,`ends at ${end}, the hall begins at ${near}`);
 assert.deepEqual([t.size[0],t.size[1]],[input.size[0],input.size[1]]);assert.equal(t.pos[0],0);assert.equal(t.pos[1],input.pos[1]);
 assert.ok(Math.abs(t.metres-(20-end))<1e-2);
});

test('ends under two structures in a row, a start under a hall, a turned way, and a building are all handled; the far end is kept',()=>{
 const hall=model('hall','prop',HALL,0,15),honden=model('honden','prop',HONDEN,0,22.2);
 const chain=trimWayEnds([floor,way(),hall,honden],{requirements:[]}).trims[0];
 assert.deepEqual(chain.structures,['hall'],'one stop, at the nearer structure');
 assert.ok(chain.pos[2]+chain.size[2]/2<=span(hall,2)[0]);
 // the mirror: the start (z=-16) under a hall at the other end
 const mirrored=trimWayEnds([floor,way(),model('hall','prop',HALL,0,-18)],{requirements:[]}).trims[0];
 assert.ok(Math.abs(mirrored.pos[2]+mirrored.size[2]/2-20)<1e-3,'the far end stays');assert.ok(mirrored.pos[2]-mirrored.size[2]/2>=span(model('hall','prop',HALL,0,-18),2)[1]-1e-3);
 // a way laid along x
 const along=way({pos:[2,-.04,0],size:[36,.1,4]}),eastern=model('hall','prop',HALL,18,0,{rot:[0,Math.PI/2,0]});
 const turned=trimWayEnds([floor,along,eastern],{requirements:[]}).trims[0];
 assert.ok(turned.pos[0]+turned.size[0]/2<=18-eastern.size[2]/2+1e-3&&Math.abs(turned.pos[0]-turned.size[0]/2+16)<1e-3);
 assert.equal(turned.size[2],4);
 // an ordinary shipped building counts too
 assert.equal(trimWayEnds([floor,way(),model('house','building',5,0,18)],{requirements:[]}).trims.length,1);
});

test('a stub of at most 3 m left beyond a structure the way runs full width under is cut back to that structure; a longer way beyond it is a way through',()=>{
 const stopsAt=(hallZ)=>{const hall=model('hall','prop',HALL,0,hallZ),t=trimWayEnds([floor,way(),hall],{requirements:[]}).trims[0];return {t,near:span(hall,2)[0]};};
 const short=stopsAt(15);
 assert.ok(short.t,'a 0.8 m stub');assert.ok(Math.abs(short.t.pos[2]+short.t.size[2]/2-short.near)<.02);
 assert.equal(stopsAt(12).t,undefined,'3.8 m beyond: the way goes on past the hall');
 assert.ok(stopsAt(14.2).t,'about 2.6 m beyond');
 // the live case: a hall, then a short gap, then the main hall at the end of the way
 const live=trimWayEnds([floor,way({pos:[0,-.04,3],size:[4,.1,38]}),model('hall','prop',HALL,0,16),model('honden','prop',HONDEN,0,24)],{requirements:[]}).trims[0];
 assert.ok(Math.abs(live.pos[2]+live.size[2]/2-span(model('hall','prop',HALL,0,16),2)[0])<.02,'the way stops at the nearer hall, not at the far one');
});

test('nothing is trimmed unless the whole end is under a building or an approached hall, and the way stays long enough',()=>{
 const none=(objects,brief={requirements:[]})=>assert.deepEqual(trimWayEnds(objects,brief).trims,[]);
 none([floor,way(),model('gate','prop',TORII,0,-16)]);                 // a gate is passed under, not stopped at
 none([floor,way(),model('lamp','prop',LANTERN,0,20)]);                 // a lantern at the end
 none([floor,way(),model('vending','prop',VENDING,0,20)]);              // narrower than the way: the way goes round it
 none([floor,way(),model('hall','prop',HALL,0,2)]);                     // in the middle: both ends are outside
 none([floor,way(),model('hall','prop',HALL,6,20)]);                    // only half of the end is under it
 none([floor,way({pos:[0,-.04,15],size:[4,.1,6]}),model('hall','prop',HALL,0,18)]);   // what is left would be shorter than 3 m
 none([floor,way({size:[4,.1,6],pos:[0,-.04,0]}),model('hall','prop',HALL,0,0)]);      // the whole way is under it
 none([floor,way(),model('hall','prop',HALL,0,18,{customModelUrl:'hall.glb'})]);
 none([floor,way(),model('hall','prop',HALL,0,18,{rot:[.2,0,0]})]);
 none([floor,way({customModelUrl:'way.glb'}),model('hall','prop',HALL,0,18)]);
 none([floor,way({size:[4,.5,36]}),model('hall','prop',HALL,0,18)]);   // a thick slab is not a way
 const hall=model('hall','prop',HALL,0,18);
 none([floor,way(),hall],{requirements:[{kind:'depth',role:'corridor',targetRole:'corridor',comparison:'exact',value:36}]});
 assert.equal(trimWayEnds([floor,way(),hall],{requirements:[{kind:'width',role:'wall'}]}).trims.length,1,'a requirement on another role does not hold it');
});

test('on the ordinary assembly path the stop is recorded, only the way changes, and pinned coordinates keep it',()=>{
 const objects=[floor,way(),model('hall','prop',HALL,0,18),model('honden','prop',HONDEN,0,26)];
 const assemble=(request='')=>{const raw=structuredClone(objects);return assembleGeneration(raw,validateObjects(structuredClone(raw)),{requirements:[]},{request});};
 const result=assemble();assert.deepEqual(result.issues,[]);
 const path=result.objects.find(o=>o.id==='path');assert.ok(path.size[2]<30&&path.size[2]>25,`length ${path.size[2]}`);
 assert.deepEqual(path.size.slice(0,2),[4,.1]);
 for(const id of ['hall','honden'])assert.deepEqual(result.objects.find(o=>o.id===id).pos,objects.find(o=>o.id===id).pos);
 assert.equal(result.changes.filter(c=>c.id==='path'&&/建物の手前で止めた/.test(c.reason)).length,1);
 const pinned=assemble('座標を固定して配置する').objects.find(o=>o.id==='path');assert.deepEqual(pinned.size,[4,.1,36]);
});
