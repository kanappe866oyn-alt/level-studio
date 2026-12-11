import test from 'node:test';
import assert from 'node:assert/strict';
import { expandRepeatedModelPlacements } from '../src/core/repeatedModelPlacement.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { validateObjects } from '../src/core/rules.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { inspectDirectGenerationDraft } from '../src/core/directGenerationValidation.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';

const floor = { id: 'g', role: 'ground', name: '地面', type: 'box', pos: [0, -.1, 0], size: [20, .2, 14], rot: [0, 0, 0], variant: 1, material: 1 };
const native = (id, role, variant, x, z) => { const size = getModelDefault(role, variant).size; return { id, name: id, role, variant, type: 'box', material: 0, profile: null, size, pos: [x, size[1] / 2, z], rot: [0, 0, 0] }; };

test('declared repetition modes are enforced atomically and do not leak into final objects',()=>{
  const plant=native('p','plant',13,0,0),grid={rows:2,columns:3,step_width:1,step_depth:1,yaw:0,row_offset:0};
  for(const fields of [{repeat_mode:'grid',placement_grid:null,placements:[]},{repeat_mode:'single',placement_grid:grid},{repeat_mode:'manual',placements:[]},{repeat_mode:'other'}]){
    const draft={objects:[floor,{...plant,...fields}]},result=expandRepeatedModelPlacements(draft);
    assert.ok(result.issues.length);assert.strictEqual(result.draft,draft);assert.deepEqual(result.changes,[]);
  }
  for(const [fields,count]of [[{repeat_mode:'single',placements:[],placement_grid:null},1],[{repeat_mode:'grid',placements:[],placement_grid:grid},6],[{repeat_mode:'manual',placements:[{pos:[4,1,4],rot:[0,0,0]}],placement_grid:null},2]]){
    const result=expandRepeatedModelPlacements({objects:[{...plant,...fields}]});assert.deepEqual(result.issues,[]);assert.equal(result.draft.objects.length,count);assert.ok(result.draft.objects.every(o=>o.repeat_mode===undefined));
  }
});

test('an AI-authored staggered patch expands its exact count and yaw without counting its origin twice',()=>{
  const plant={...native('patch','plant',13,10,-5),rot:[0,.7,0],placements:[],placement_grid:{rows:3,columns:4,step_width:2,step_depth:3,yaw:Math.PI/2,row_offset:.3}};
  const draft={objects:[{...floor,size:[40,.2,24]},plant],design_rationale:{composition_groups:[{label:'花の帯',purpose:'厚みを持つ',object_ids:['patch']}]}};
  const before=structuredClone(draft),result=expandRepeatedModelPlacements(draft);
  assert.deepEqual(result.issues,[]);assert.equal(result.draft.objects.length,13);
  const copies=result.draft.objects.slice(1),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
  near(copies[1].pos[0],10);near(copies[1].pos[2],-7);
  near(copies[4].pos[0],13);near(copies[4].pos[2],-5.3);
  near(copies[11].pos[0],16);near(copies[11].pos[2],-11);
  for(const o of copies){assert.deepEqual(o.rot,plant.rot);assert.equal(o.pos[1],plant.pos[1]);assert.equal(o.placement_grid,undefined);assert.equal(o.placements,undefined);}
  assert.equal(new Set(copies.map(o=>JSON.stringify(o.pos))).size,12);
  assert.deepEqual(result.draft.design_rationale.composition_groups[0].object_ids,copies.map(o=>o.id));
  assert.deepEqual(draft,before);assert.strictEqual(expandRepeatedModelPlacements(result.draft).draft,result.draft);
});

test('invalid grids, mixed placement forms and procedural grid substitutions fail atomically',()=>{
  const plant=native('patch','plant',13,0,0),valid={rows:2,columns:3,step_width:1,step_depth:1,yaw:0,row_offset:0};
  for(const grid of [{...valid,rows:0},{...valid,columns:1.5},{...valid,rows:30},{...valid,step_width:0},{...valid,step_depth:NaN},{...valid,row_offset:Infinity}]){
    const draft={objects:[floor,{...plant,placement_grid:grid}]},result=expandRepeatedModelPlacements(draft);assert.ok(result.issues.length);assert.strictEqual(result.draft,draft);
  }
  for(const extra of [{surface:'wood'},{placements:[{pos:[5,1,5],rot:[0,0,0]}]}])assert.ok(expandRepeatedModelPlacements({objects:[floor,{...plant,...extra,placement_grid:valid}]}).issues.length);
  assert.ok(expandRepeatedModelPlacements({objects:[{...floor,placement_grid:valid}]}).issues.length);
  assert.deepEqual(expandRepeatedModelPlacements({objects:[{...plant,placement_grid:null,placements:[]}]}).draft.objects,[plant]);
});

test('expands only explicitly listed native positions, counts the base once, and links all instances to their group', () => {
  const tree = native('tree', 'tree', 14, -5, 0), extra = [{ pos: [0, tree.pos[1], 0], rot: [0, .3, 0] }, { pos: [5, tree.pos[1], 0], rot: [0, .7, 0] }];
  const draft = { objects: [floor, { ...tree, placements: extra }], design_rationale: { composition_groups: [{ label: '木のまとまり', purpose: '木陰を作る', object_ids: ['tree'] }] } };
  const before = structuredClone(draft), result = expandRepeatedModelPlacements(draft);
  assert.deepEqual(result.issues, []); assert.equal(result.draft.objects.length, 4);
  assert.deepEqual(result.draft.objects.slice(1).map(o => o.id), ['tree', 'tree__copy1', 'tree__copy2']);
  assert.deepEqual(result.draft.objects[2].pos, extra[0].pos); assert.deepEqual(result.draft.objects[3].rot, extra[1].rot);
  assert.deepEqual(result.draft.design_rationale.composition_groups[0].object_ids, ['tree', 'tree__copy1', 'tree__copy2']);
  assert.ok(result.draft.objects.every(o => o.placements === undefined));
  assert.deepEqual(draft, before); assert.equal(expandRepeatedModelPlacements(result.draft).draft, result.draft);
});

test('does not create a distribution for sparse scenes or invent an omitted extra position', () => {
  const draft = { objects: [floor, native('stall', 'prop', 66, 0, -2)] };
  assert.equal(expandRepeatedModelPlacements(draft).draft, draft);
  const explicitEmpty = { objects: [floor, { ...draft.objects[1], placements: [] }] };
  assert.equal(expandRepeatedModelPlacements(explicitEmpty).draft.objects.length, 2);
  const emptyFloor = { objects: [{ ...floor, placements: [] }] };
  assert.deepEqual(expandRepeatedModelPlacements(emptyFloor).issues, []);
  assert.deepEqual(expandRepeatedModelPlacements(emptyFloor).draft.objects, [floor]);
});

test('repeated furniture keeps the real model and faces its target from each independently specified position', () => {
  const chair = { ...native('chair', 'prop', 4, -2, 0), facingTargetId: 'table', placements: [{ pos: [2, getModelDefault('prop', 4).size[1] / 2, 0], rot: [0, 0, 0] }] };
  const result = expandRepeatedModelPlacements({ objects: [floor, native('table', 'prop', 8, 0, 0), chair] });
  assert.deepEqual(result.issues, []);
  const built = assembleGeneration(result.draft.objects, validateObjects(result.draft.objects), { requirements: [] });
  assert.deepEqual(built.issues, []);
  const chairs = built.objects.filter(o => o.variant === 4);
  assert.equal(chairs.length, 2); assert.ok(chairs.every(o => o.role === 'prop' && !o.spatialAppearance));
  assert.ok(Math.abs(chairs[0].rot[1] - Math.PI / 2) < 1e-8);
  assert.ok(Math.abs(chairs[1].rot[1] + Math.PI / 2) < 1e-8);
});

test('invalid extra positions, repeated poses, conflicting IDs and procedural substitutions fail without a partial expansion', () => {
  const tree = native('tree', 'tree', 14, -5, 0);
  for (const bad of [
    { ...tree, placements: [{ pos: tree.pos, rot: tree.rot }] },
    { ...tree, placements: [{ pos: [2, Infinity, 0], rot: [0, 0, 0] }] },
    { ...tree, placements: [{ pos: [2, 3, 0] }] },
    { ...tree, surface: 'wood', placements: [{ pos: [4, 3, 0], rot: [0, 0, 0] }] },
    { ...tree, variant: 999, placements: [{ pos: [4, 3, 0], rot: [0, 0, 0] }] },
  ]) {
    const draft = { objects: [floor, bad] }, result = expandRepeatedModelPlacements(draft);
    assert.ok(result.issues.length); assert.equal(result.draft, draft); assert.deepEqual(result.changes, []);
  }
  const collision = { objects: [floor, { ...tree, placements: [{ pos: [4, 3, 0], rot: [0, 0, 0] }] }, { ...tree, id: 'tree__copy1' }] };
  assert.ok(expandRepeatedModelPlacements(collision).issues.length);
  assert.deepEqual(JSON.parse(serializeSceneForAI([{ ...tree, placements: [{ pos: [4, 3, 0], rot: [0, 0, 0] }] }]))[0].placements, [{ pos: [4, 3, 0], rot: [0, 0, 0] }]);
});

test('the real generation pipeline validates final expanded counts and keeps normal saved model sizes', async () => {
  const tree = native('tree', 'tree', 14, -5, 0), request = '幅20m、奥行14m。木を3本使う。';
  const brief = { imageObservations: [], requirements: [{ kind: 'count', role: 'tree', targetRole: 'tree', comparison: 'exact', value: '3', evidence: '木を3本' }], designGoals: [], spatialStrategy: '指定した木の間を歩けるよう配置', unsupported: [] };
  const rationale = { overall_intent: '木を指定通り配置', key_decisions: [], tradeoffs: [], composition_groups: [{ label: '樹木', purpose: '3本のまとまり', object_ids: ['tree'] }] };
  const result = await generateFaithfulStage({ request, theme: '', mode: 'free', hasImage: false, signal: new AbortController().signal,
    requestBrief: async () => brief, requestDraft: async () => ({ objects: [floor, { ...tree, placements: [{ pos: [0, tree.pos[1], 0], rot: [0, 0, 0] }, { pos: [5, tree.pos[1], 0], rot: [0, .2, 0] }] }], design_rationale: rationale }),
    normalize: validateObjects, validateStage: (o, raw) => inspectDirectGenerationDraft(o, 'free', raw), basePrompt: '' });
  assert.equal(result.objects.filter(o => o.role === 'tree').length, 3);
  assert.ok(result.objects.every(o => o.placements === undefined));
  for (const saved of [validateObjects(result.objects), validateObjects(JSON.parse(serializeSceneForAI(result.objects)))]) for (const o of saved.filter(o => o.role === 'tree')) assert.deepEqual(o.size, tree.size);
  assert.deepEqual(result.design_rationale.generation_composition.groups[0].missingIds, []);
  assert.equal(result.design_rationale.composition_groups[0].object_ids.length, 3);
});

test('a count on the wrong axis is named in the issue, so the repair can move it; a fence line of either orientation expands',()=>{
  const fence={...native('fence_east','barrier',3,24,-22),rot:[0,-Math.PI/2,0]};
  // the live farm run: columns=11 with only step_depth set would stack eleven fences on one spot
  const slip={rows:1,columns:11,step_width:0,step_depth:4.4,yaw:1.57,row_offset:0};
  const failed=expandRepeatedModelPlacements({objects:[floor,{...fence,placement_grid:slip}]});
  assert.equal(failed.issues.length,1);
  assert.match(failed.issues[0],/columns=11なのにstep_width=0/);
  assert.match(failed.issues[0],/rows=個数・columns=1・step_depth=部品の長さ/);
  assert.match(expandRepeatedModelPlacements({objects:[floor,{...fence,placement_grid:{...slip,rows:6,columns:1,step_depth:0}}]}).issues[0],/rows=6なのにstep_depth=0/);
  const ok=expandRepeatedModelPlacements({objects:[floor,{...fence,placement_grid:{rows:11,columns:1,step_width:0,step_depth:4.4,yaw:0,row_offset:0}}]});
  assert.deepEqual(ok.issues,[]);
  const copies=ok.draft.objects.filter(o=>o.id.startsWith('fence_east'));
  assert.equal(copies.length,11);
  assert.ok(copies.every(o=>o.pos[0]===24&&o.pos[2]>=-22&&o.pos[2]<=22),'a line along +Z from the base');
  assert.equal(copies[10].pos[2],22);
});

test('a line turned the wrong way round (yaw +90° runs toward -Z) is laid the other way when that is the only way to stay on the floor',()=>{
  const ground={...floor,size:[64,.2,64]};
  const fence={...native('fence_east','barrier',3,28,-26.4),rot:[0,1.57,0],placements:[],placement_grid:{rows:1,columns:13,step_width:4.4,step_depth:0,yaw:1.57,row_offset:0}};
  const result=expandRepeatedModelPlacements({objects:[ground,fence]});
  assert.deepEqual(result.issues,[]);
  const copies=result.draft.objects.filter(o=>o.id.startsWith('fence_east'));
  assert.equal(copies.length,13);
  assert.ok(copies.every(o=>Math.abs(o.pos[0]-28)<.1&&o.pos[2]>=-26.5&&o.pos[2]<=26.5),'the 13 fences run from the north end to the south end');
  assert.ok(Math.abs(copies[12].pos[2]-26.4)<.1);
  assert.ok(result.changes.some(c=>c.id==='fence_east'&&/逆向き/.test(c.reason)));
  // as written it fits: untouched. Neither way fits: untouched. A floor-less scene: untouched.
  const fits=expandRepeatedModelPlacements({objects:[ground,{...fence,pos:[28,.76,26.4]}]});
  assert.ok(fits.draft.objects.filter(o=>o.id.startsWith('fence_east')).every(o=>o.pos[2]<=26.41&&o.pos[2]>=-26.41));
  assert.ok(!fits.changes.some(c=>/逆向き/.test(c.reason)));
  const tiny=expandRepeatedModelPlacements({objects:[{...ground,size:[64,.2,20]},fence]});
  assert.ok(!tiny.changes.some(c=>/逆向き/.test(c.reason)),'neither direction fits a 20 m floor');
  const bare=expandRepeatedModelPlacements({objects:[fence]});
  assert.ok(!bare.changes.some(c=>/逆向き/.test(c.reason)));
});
