import test from 'node:test';
import assert from 'node:assert/strict';
import {dropMisplacedProfiles} from '../src/core/misplacedProfiles.js';
import {bindCompositionProgram} from '../src/core/compositionProgram.js';

const ground={id:'base_ground',name:'地面',role:'ground',type:'box',pos:[0,-.1,0],size:[80,.2,80],rot:[0,0,0],variant:0,material:0,surface:'concrete',surfaceY:0,terrainProfile:{seed:1,relief:.1,edgeRoughness:.1}};

test('the live industry run: a relief written onto the plain ground is dropped, nothing else changes; a landform and a river keep theirs',()=>{
 const landform={id:'hill',role:'landform',type:'box',pos:[0,1,0],size:[10,2,10],rot:[0,0,0],terrainProfile:{seed:2,relief:1,edgeRoughness:.1}};
 const water={id:'river',role:'water',type:'box',pos:[0,0,0],size:[4,.2,30],rot:[0,0,0],riverProfile:{width:4}};
 const draft={objects:[ground,landform,water],design_rationale:{overall_intent:'x'}};
 const result=dropMisplacedProfiles(draft);
 assert.equal(result.changes.length,1);assert.equal(result.changes[0].id,'base_ground');
 const {terrainProfile:_dropped,...expected}=ground;
 assert.deepEqual(result.draft.objects[0],expected);
 assert.strictEqual(result.draft.objects[1],landform);assert.strictEqual(result.draft.objects[2],water);
 assert.ok(ground.terrainProfile,'the input is not edited');
 const prop={id:'p',role:'prop',type:'box',pos:[0,0,0],size:[1,1,1],rot:[0,0,0],riverProfile:{width:1},terrainProfile:{seed:1}};
 assert.equal(dropMisplacedProfiles({objects:[prop]}).changes.length,2);
 assert.deepEqual(dropMisplacedProfiles({objects:[landform,water]}).changes,[]);
 assert.deepEqual(dropMisplacedProfiles({}).changes,[]);
});

const region=(id,usage,extra={})=>({id,label:id,purpose:'用途',evidence:'広場',usage,position:[0,0,0],yaw:0,width:10,depth:10,gap_width:0,gap_depth:0,min_assemblies:usage==='open'?0:1,...extra});
const unit=id=>({id,members:[{id:'m',name:'m',model_key:'prop/11',position:[0,0,0],yaw:0,support_member:'',facing_member:'',coverage:{mode:'single',width:0,depth:0,gap_width:0,gap_depth:0,stagger:false}}],target_span:[0,0]});

test('a unit given for a region called open makes that region a place for one assembly; mismatches that are not that stay errors',()=>{
 const program={regions:[region('fountain_area','open'),region('emergency_area','open')]};
 const bound=bindCompositionProgram(program,{units:[unit('fountain_area'),unit('emergency_area')]});
 assert.deepEqual(bound.units.map(u=>u.id),['fountain_area','emergency_area']);
 assert.deepEqual(bound.space_program.regions.map(r=>r.usage),['one_place','one_place']);
 assert.equal(bound.units[0].placement_region.max_count,1);
 assert.equal(program.regions[0].usage,'open','the AI program is never edited');
 // a real walking band beside a populated region stays open and gets no unit
 const mixed={regions:[region('shop','populate',{min_assemblies:2}),region('walk','open')]};
 assert.deepEqual(bindCompositionProgram(mixed,{units:[unit('shop')]}).units.map(u=>u.id),['shop']);
 // an unknown unit id, a missing populated region or a duplicate is still the error
 for(const units of [[unit('fountain_area'),unit('nowhere')],[unit('fountain_area'),unit('fountain_area')]])assert.throws(()=>bindCompositionProgram({regions:[region('fountain_area','open'),region('emergency_area','open')]},{units}),/一対一/);
 assert.throws(()=>bindCompositionProgram({regions:[region('shop','populate'),region('walk','open')]},{units:[unit('walk')]}),/一対一/);
});
