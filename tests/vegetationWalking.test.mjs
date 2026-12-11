import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpatialWorld,WALKING} from '../src/core/spatialGeometry.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const ground={id:'g',role:'ground',type:'box',pos:[0,-.1,0],size:[40,.2,40],rot:[0,0,0],variant:1,material:0};
const model=(id,role,variant,x,z,extra={})=>{const size=getModelDefault(role,variant).size;return {id,name:id,role,variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
const walk=(world,from,to)=>{
 let state={x:from[0],z:from[1],y:0,vy:0};const steps=Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/.08);
 for(let i=0;i<steps;i++)state=advanceWalker(world,state,(to[0]-from[0])/steps,(to[1]-from[1])/steps,.016);
 return state;
};

test('a person is stopped by a tree\'s trunk core, not by the whole canopy box: the live cherry tree row no longer closes the yard',()=>{
 const cherry=model('cherry','tree',21,0,0);
 assert.ok(cherry.size[0]>7,'the canopy box is wide');
 const world=createSpatialWorld([ground,cherry]);
 // through the canopy box but well clear of the trunk core (core is 30% of the box width)
 const side=cherry.size[0]*.3/2+WALKING.radius+.5;
 assert.equal(world.blocked(side,0,0),false,'beside the trunk is open');
 assert.equal(world.blocked(0,0,0),true,'the trunk itself is solid');
 const end=walk(world,[-9,side],[9,side]);
 assert.ok(Math.hypot(end.x-9,end.z-side)<.3,`walked past the trunk (stopped at ${end.x.toFixed(1)},${end.z.toFixed(1)})`);
 const blocked=walk(world,[-9,0],[9,0]);
 assert.ok(blocked.x<0,'walking straight at the trunk is stopped before it');
});

test('shrubs stop at their core, other things keep their whole box, and a tree that is a custom or generated shape is not narrowed',()=>{
 const shrub=model('shrub','plant',38,0,0),rock=model('rock','rock',8,6,0),hall=model('hall','building',19,-8,6);
 const world=createSpatialWorld([ground,shrub,rock,hall]);
 const edge=(o)=>o.size[0]/2-.02;
 assert.equal(world.blocked(rock.pos[0]+edge(rock),rock.pos[2],0),true,'a rock keeps its whole box');
 assert.equal(world.blocked(hall.pos[0]+edge(hall)-.5,hall.pos[2],0),true,'a building keeps its whole box');
 assert.equal(world.blocked(shrub.size[0]*.6/2+WALKING.radius+.3,0,0),false,'the outer leaves of a wide shrub are walked through');
 assert.equal(world.blocked(0,0,0),true);
 const custom={...model('custom','tree',21,12,12),customModelUrl:'x.glb'};
 const cw=createSpatialWorld([ground,custom]);
 assert.equal(cw.blocked(12+custom.size[0]/2-.1,12,0),true,'a custom model keeps its box');
});
