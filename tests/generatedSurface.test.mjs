import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateObjects } from '../src/core/rules.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import { assembleGeneration, finishGenerationSurfaces } from '../src/core/generationAssembly.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { getModelDefault } from '../src/core/modelCatalog.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';

test('a named courtyard fountain or paved local walk does not pave an entire garden ground',()=>{
 const ground={id:'g',role:'ground',type:'box',pos:[0,-.1,0],size:[22,.2,18],rot:[0,0,0],variant:1,material:0};
 for(const goal of [{description:'石造り中庭噴水の周りに花を植える'},{description:'石畳の散策路で巡る'},{description:'石畳の広場',evidence:'庭園に小さな噴水と花を置く'}]){
   assert.equal(finishGenerationSurfaces([ground],{designGoals:[goal]})[0].spatialAppearance,undefined);
 }
 for(const evidence of ['石畳の広場を作る','地面全体を石舗装にする'])assert.equal(finishGenerationSurfaces([ground],{designGoals:[{evidence}]})[0].spatialAppearance.surface,'paving');
});
import { GENERATED_SURFACE_COLORS } from '../src/core/generatedSurface.js';

const box = (id, role, pos, size, extra = {}) => ({ id, name: id, type: 'box', role, pos, size, rot: [0, 0, 0], variant: 1, material: 1, ...extra });
const ground = box('g', 'ground', [0, -.5, 0], [30, 1, 30]);
test('an uncoloured metal floor or stair uses its material colour rather than role grass/wood/orange defaults; explicit colours survive', () => {
  for (const role of ['ground', 'platform', 'climb', 'prop']) {
    const raw = box('part', role, [0, 1, 0], [3, 2, 4], { surface: 'metal' });
    const objects = validateObjects([...(role === 'ground' ? [] : [ground]), raw]);
    assert.equal(objects.find(o => o.id === 'part').color, GENERATED_SURFACE_COLORS.metal);
    const saved = validateObjects(JSON.parse(serializeSceneForAI(objects)));
    assert.equal(saved.find(o => o.id === 'part').color, GENERATED_SURFACE_COLORS.metal);
    const painted = validateObjects([...(role === 'ground' ? [] : [ground]), { ...raw, color: '#2266ff' }]);
    assert.equal(painted.find(o => o.id === 'part').color, '#2266ff');
  }
});
test('ground materials work for non-town scenes and survive repair serialization and project import', () => {
  for (const surface of ['metal', 'concrete', 'wood', 'grass', 'soil']) {
    const objects = validateObjects([{ ...ground, surface }]);
    const project = { objects, metadata: { game_mode: 'free', theme: '宇宙基地' }, logs: createEmptyLogs() };
    const snapshot=createDraftSnapshot(project,{inputText:'',dummyPos:[0,0,0],showDummy:true,isPartialEdit:false});
    for (const saved of [objects,validateObjects(objects),validateObjects(JSON.parse(serializeSceneForAI(objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects,validateDraft({id:surface,savedAt:new Date().toISOString(),...snapshot}).project.objects]) {
      assert.equal(saved[0].spatialAppearance.surface, surface);
      assert.deepEqual(saved[0].size, ground.size);
      assert.deepEqual(saved[0].pos, ground.pos);
    }
  }
});
test('AI-authored wooden bench retains joined geometry and wood through assembly, repair and project recovery', () => {
  const raw = [ground, box('seat', 'platform', [3, .35, 0], [1.8, .2, .5], { surface: 'wood', surfaceY: .45 }),
    box('leg1', 'wall', [2.35, .125, 0], [.15, .25, .4], { surface: 'wood' }), box('leg2', 'wall', [3.65, .125, 0], [.15, .25, .4], { surface: 'wood' })];
  const assembled = assembleGeneration(raw, validateObjects(raw), { requirements: [] });
  assert.deepEqual(assembled.issues, []);
  const objects = finishGenerationSurfaces(assembled.objects, { designGoals: [{ description: '石畳の広場' }] });
  const seat = objects.find(o => o.id === 'seat');
  assert.deepEqual(seat.size, [1.8, .2, .5]);
  for (const leg of objects.filter(o => o.id.startsWith('leg'))) assert.ok(Math.abs(leg.pos[1] + leg.size[1] / 2 - (seat.pos[1] - seat.size[1] / 2)) < 1e-6);
  const project = { objects, metadata: { game_mode: 'free', theme: '商店街' }, logs: createEmptyLogs() };
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 8], showDummy: true, isPartialEdit: false });
  const recovered = validateDraft({ id: 'wood', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  const repairObjects = validateObjects(JSON.parse(serializeSceneForAI(objects)));
  for (const saved of [validateObjects(objects), repairObjects, recovered.project.objects, validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects]) {
    for (const id of ['seat', 'leg1', 'leg2']) {
      const o = saved.find(o => o.id === id), original = objects.find(o => o.id === id);
      assert.equal(o.spatialAppearance.surface, 'wood'); assert.deepEqual(o.size, original.size); assert.deepEqual(o.pos, original.pos);
    }
  }
});
test('invalid materials and material overrides of GLB models fail clearly', () => {
  for (const extra of [{ surface: 'glass' }, { surface: 'wood', role: 'building' }, { surface: 'wood', role: 'tree' }, { surface: 'wood', type: 'sphere' }, { surface: 'wood', customModelUrl: 'local.glb' }]) {
    const objects = [ground, box('bad', 'wall', [5, 1, 0], [1, 2, 1], extra)];
    assert.ok(inspectDraft(objects, 'free').some(i => i.includes('surface')));
  }
  const models = validateObjects([ground, box('shop', 'building', [8, 4.7, 0], [9.55, 9.4, 11.51], { variant: 4 })]);
  assert.equal(finishGenerationSurfaces(models).find(o => o.id === 'shop').spatialAppearance, undefined);
});

test('explicit prop material builds authored furniture rather than a native bookshelf, including after saving and repair', () => {
  const raw = [ground,
    box('seat', 'prop', [3, 10, 0], [1.8, .15, .5], { surface: 'wood', surfaceY: .45 }),
    box('leg1', 'prop', [2.35, 10, 0], [.15, .3, .4], { surface: 'wood', surfaceY: .3 }),
    box('leg2', 'wall', [3.65, 10, 0], [.15, .3, .4], { surface: 'wood', surfaceY: .3 }),
    box('shelf', 'prop', [8, 1.1, 0], [1, 1, 1])];
  const assembled = assembleGeneration(raw, validateObjects(raw), { requirements: [] });
  assert.deepEqual(assembled.issues, []);
  const objects = finishGenerationSurfaces(assembled.objects);
  const project = { objects, metadata: { game_mode: 'free', theme: '街' }, logs: createEmptyLogs() };
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 8], showDummy: true, isPartialEdit: false });
  const recovered = validateDraft({ id: 'furniture', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  for (const saved of [objects, validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))), recovered.project.objects,
    validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects]) {
    const seat = saved.find(o => o.id === 'seat');
    assert.deepEqual(seat.size, [1.8, .15, .5]);
    assert.ok(Math.abs(seat.pos[1] - .375) < 1e-6);
    assert.equal(seat.modelDimensions, undefined);
    assert.equal(seat.spatialAppearance.surface, 'wood');
    for (const leg of saved.filter(o => o.id.startsWith('leg'))) {
      assert.ok(Math.abs(leg.pos[1] - .15) < 1e-6);
      assert.ok(Math.abs(leg.pos[1] + leg.size[1] / 2 - (seat.pos[1] - seat.size[1] / 2)) < 1e-6);
    }
    const shelf = saved.find(o => o.id === 'shelf');
    assert.deepEqual(shelf.size, getModelDefault('prop', 1).size);
    assert.equal(shelf.spatialAppearance, undefined);
    const world = createSpatialWorld(saved);
    assert.equal(world.blocked(3, 0, 0), true);
    assert.equal(world.blocked(0, 0, 0), false);
  }
  const tilted = [ground, box('bad', 'prop', [3, 1, 0], [1, 1, 1], { surface: 'wood', surfaceY: 1, rot: [.2, 0, 0] })];
  assert.equal(assembleGeneration(tilted, validateObjects(tilted), { requirements: [] }).issues.length, 1);
});
