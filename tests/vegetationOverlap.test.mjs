import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCollisions,validateObjects} from '../src/core/rules.js';
import {getCollisionParts} from '../src/core/spatialGeometry.js';
import {getModelDefault} from '../src/core/modelCatalog.js';
import {nativeModelsIntersect} from '../src/core/nativeModelOverlap.js';

const model=(id,role,variant,x,z,extra={})=>{const size=getModelDefault(role,variant).size;return {id,name:id,role,variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
const count=objects=>inspectCollisions(validateObjects(objects)).count;

test('shrubs under a canopy and plants among plants are not overlap candidates, but a trunk through another object still is',()=>{
 const tree=model('tree',"tree",13,0,0),size=tree.size;
 assert.equal(count([model('a','plant',10,0,0),model('b','plant',10,.2,.1),model('c','plant',8,-.3,0)]),0,'plants overlap by design');
 assert.equal(count([tree,model('shrub','plant',16,size[0]*.3,0)]),0,'a shrub under the canopy edge');
 assert.equal(count([tree,model('rock','rock',5,0,0)]),1,'a rock at the trunk is a real overlap');
 assert.equal(count([tree,{...model('bench','prop',3,size[0]*.5,0)}]),0,'a bench under the outer canopy is not touching the trunk');
 assert.equal(count([tree,{...model('bench','prop',3,0,0)}]),1,'a bench on the trunk is');
 assert.equal(count([tree,model('tree2','tree',13,size[0]*.15,0)]),1,'two trunks in one place are');
 assert.equal(count([tree,model('tree2','tree',13,size[0]*.7,0)]),0,'two canopies that touch are not');
});

test('the review uses the solid core only; walking collision still uses the whole box',()=>{
 const tree=model('tree','tree',13,0,0),plant=model('plant','plant',10,0,0);
 for(const o of [tree,plant])assert.deepEqual(getCollisionParts(o),[o]);
});

test('a gate or lamp standing on a thin flat path is resting on it, not colliding; one sunk through it still is',()=>{
 const path={id:'path',name:'path',role:'corridor',type:'box',variant:1,material:0,pos:[0,0,0],size:[3,.1,20],rot:[0,0,0]};
 const gate=model('gate','prop',75,0,0);gate.pos[1]=gate.size[1]/2+.05;
 assert.equal(count([path,gate]),0);
 const sunk={...gate,pos:[0,gate.size[1]/2-.8,0]};
 assert.equal(count([path,sunk]),1);
 const slab={...path,size:[3,1.2,20],pos:[0,.6,0]};
 assert.equal(count([slab,{...gate,pos:[0,gate.size[1]/2+1.2,0]}]),0,'a thick block under something is checked by the usual rules only when it overlaps');
});

// A plant is judged by its solid core against the real surfaces of a verified model (the 社務所 hall: base slab ±2.4 m, walls ±2.2 m, roof ±2.9 m above 2.46 m).
const hall=()=>model('hall','prop',83,0,0),shrubAt=(x,z=0,extra={})=>{const s=model('shrub','plant',16,x,z,extra);return s;};
const core=s=>s.size[0]*.3;
test('a shrub under the eave of a verified hall is clear; one whose core cuts the base, or is buried in a wall, is a model-checked candidate',()=>{
 const under=shrubAt(2.4+core(shrubAt(0))+.1),slab=shrubAt(2.4+core(shrubAt(0))-.1);
 assert.equal(nativeModelsIntersect(hall(),under),false,'under the roof edge, beside the slab');
 assert.equal(nativeModelsIntersect(under,hall()),false,'order does not matter');
 assert.equal(count([hall(),under]),0,'the box overlap that used to be reported is gone');
 assert.equal(nativeModelsIntersect(hall(),slab),true);
 const review=inspectCollisions(validateObjects([hall(),slab]));assert.equal(review.count,1);assert.equal(review.pairs[0].method,'model');
 const buried=shrubAt(0,0);buried.pos[1]=1.2;
 assert.equal(nativeModelsIntersect(hall(),buried),true,'inside a closed wall solid without touching its surface');
 const inside=shrubAt(0,0);assert.equal(nativeModelsIntersect(hall(),inside),true);
});

test('trees are judged by the trunk core; unverified models, tilted or custom plants keep the old box check',()=>{
 const tree=x=>model('tree','tree',13,x,0),trunk=tree(0).size[0]*.15;
 // the trunk runs the full height, so it must clear the roof overhang (±2.9 m), not only the base slab (±2.4 m)
 assert.equal(nativeModelsIntersect(hall(),tree(2.9+trunk+.1)),false);
 assert.equal(nativeModelsIntersect(hall(),tree(2.9+trunk-.1)),true,'a trunk through the roof edge');
 const shrub=shrubAt(0);
 assert.equal(nativeModelsIntersect(hall(),{...shrub,rot:[.2,0,0]}),null);
 assert.equal(nativeModelsIntersect(hall(),{...shrub,customModelUrl:'custom.glb'}),null);
 assert.equal(nativeModelsIntersect(model('flat','prop',1,0,0),shrub),null,'a model that is not verified');
 assert.equal(nativeModelsIntersect(shrub,shrubAt(.2)),null,'two plants never reach the mesh check');
});
