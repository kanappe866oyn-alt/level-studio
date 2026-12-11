import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWalkability } from '../src/core/walkability.js';
test('structured stages can omit duplicate traversal without reporting a false pass; ordinary stages still traverse',()=>{
 const objects=[{id:'floor',role:'ground',pos:[0,-.5,0],size:[8,1,8],rot:[0,0,0]},
 {id:'start',role:'spawn',pos:[-2,.05,0],size:[.1,.1,.1]}, {id:'goal',role:'goal',pos:[2,.05,0],size:[.1,.1,.1]}];
 const normal=analyzeWalkability(objects), deferred=analyzeWalkability(objects,{skipTraversal:true});
 assert.ok(normal.reachable.length>0);assert.equal(deferred.status,'unavailable');assert.equal(deferred.reachable.length,0);assert.equal(deferred.unreachable.length,0);assert.equal(deferred.levels,normal.levels);assert.ok(deferred.notes.some(n=>n.includes('現在のマップを再確認')));
});
