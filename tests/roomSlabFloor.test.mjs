import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverRoomSlabFloor} from '../src/core/roomSlabFloor.js';

const slab={id:'room_floor',name:'実験室床',role:'room',type:'box',variant:0,material:0,pos:[0,0,0],size:[12,.2,12],rot:[0,0,0],surface:'metal',surfaceY:.1};
const stand=(id)=>({id,name:id,role:'prop',type:'box',variant:64,material:0,pos:[0,.5,0],size:[1,1,1],rot:[0,0,0],supportId:'room_floor'});

test('the live lab: a floor-sized slab written as a room marker, with furniture standing on it, becomes the ground; everything else is kept',()=>{
 const draft={objects:[slab,stand('console_1')],design_rationale:{overall_intent:'x'}};
 const result=recoverRoomSlabFloor(draft);
 assert.equal(result.changes.length,1);
 const floor=result.draft.objects[0];
 assert.equal(floor.role,'ground');assert.equal(floor.variant,1);
 assert.deepEqual({...floor,role:'room',variant:0},slab,'size, position, surface and surfaceY are unchanged');
 assert.strictEqual(result.draft.objects[1],draft.objects[1]);
 assert.equal(draft.objects[0].role,'room','the input is not edited');
});

test('with a ground already there the slab becomes a platform; a thin marker, a tall room volume and an unreferenced unnamed slab are left alone',()=>{
 const ground={id:'g',name:'地面',role:'ground',type:'box',variant:1,material:0,pos:[0,-.05,0],size:[40,.1,40],rot:[0,0,0]};
 assert.equal(recoverRoomSlabFloor({objects:[ground,slab,stand('a')]}).draft.objects[1].role,'platform');
 const marker={...slab,size:[1,.2,1]},volume={...slab,size:[12,3,12]},plain={...slab,id:'zone',name:'区画'};
 for(const o of [marker,volume])assert.deepEqual(recoverRoomSlabFloor({objects:[o,stand('a')]}).changes,[]);
 assert.deepEqual(recoverRoomSlabFloor({objects:[plain]}).changes,[]);
 assert.equal(recoverRoomSlabFloor({objects:[{...plain,name:'実験室の床'}]}).changes.length,1,'named as a floor');
 assert.deepEqual(recoverRoomSlabFloor({objects:[{...slab,role:'prop'},stand('a')]}).changes,[]);
 assert.deepEqual(recoverRoomSlabFloor({}).changes,[]);
});
