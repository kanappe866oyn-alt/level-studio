import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Vector3 } from 'three';
import LIBRARY from '../src/data/model_library.json' with { type: 'json' };
import ASSETS from '../src/assets.json' with { type: 'json' };
import { getModelDefault, selectNativePropModel } from '../src/core/modelCatalog.js';
import { inspectNativeModelSelection, isNativeModelSupport,recoverRequestedNativeModels,inspectRequestedVegetationTextures } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement, inspectRequestedTabletopPlacement } from '../src/core/nativeModelPlacement.js';
import { validateObjects } from '../src/core/rules.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';

test('an explicit leaf/bark/petal texture request cannot be passed with an untextured native crown',()=>{
 const old={id:'old',role:'tree',variant:13},textured={id:'new',role:'tree',variant:16},request='葉の重なりや樹皮、花弁の形が読み取れるモデルと元のテクスチャを使う。';
 assert.equal(inspectRequestedVegetationTextures([old,textured],request).length,1);assert.match(inspectRequestedVegetationTextures([old],request)[0],/tree\/16/);
 assert.deepEqual(inspectRequestedVegetationTextures([textured],request),[]);assert.deepEqual(inspectRequestedVegetationTextures([old],'広葉樹を一本。'),[]);assert.deepEqual(inspectRequestedVegetationTextures([old],'葉のテクスチャは不要。'),[]);
 assert.deepEqual(inspectRequestedVegetationTextures([{...old,customModelUrl:'custom.glb'}],request),[]);
});

test('floor-seated native furniture must keep its measured footprint on the floor, including rotation and adjoining floor pieces',()=>{
 const floor={id:'floor',role:'ground',type:'box',pos:[0,-.1,0],size:[6,.2,6],rot:[0,0,0]},size=getModelDefault('prop',15).size;
 const cabinet={id:'cabinet',role:'prop',variant:15,type:'box',pos:[2.9,size[1]/2,0],size,rot:[0,0,0]},before=structuredClone(cabinet);
 assert.match(inspectNativeModelPlacement([floor,cabinet])[0],/外縁が床から/);
 assert.deepEqual(inspectNativeModelPlacement([floor,{...cabinet,pos:[2,size[1]/2,0]}]),[]);
 const rotated={...cabinet,pos:[0,size[1]/2,2.9],rot:[0,Math.PI/2,0]};assert.ok(inspectNativeModelPlacement([floor,rotated]).length);
 const extension={...floor,id:'extension',pos:[5,-.1,0]};assert.deepEqual(inspectNativeModelPlacement([floor,extension,cabinet]),[]);
 const wall={id:'wall',role:'wall',type:'box',pos:[2.9,1.5,0],size:[.2,3,6],rot:[0,0,0]};assert.match(inspectNativeModelPlacement([floor,wall,{...cabinet,pos:[2.3,size[1]/2,0]}])[0],/壁 wall.*交差/);
 assert.deepEqual(inspectNativeModelPlacement([floor,wall,{...cabinet,pos:[1.8,size[1]/2,0]}]),[]);
 assert.deepEqual(cabinet,before);
});
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { measureVisibleModel } from '../src/core/modelSizing.js';
import { buildAssetKnowledgeText } from '../src/core/assetPrompt.js';
import { loadGLBGeometry } from '../tools/load_glb_geometry.mjs';
import { validateGenerationBrief } from '../src/core/generationFidelity.js';

const ground = { id: 'g', role: 'ground', type: 'box', name: '床', pos: [0, -.1, 0], size: [16, .2, 16], rot: [0, 0, 0], variant: 1, material: 1 };
const native = (id, variant, x = 0, z = 0) => { const size = getModelDefault('prop', variant).size; return { id, role: 'prop', type: 'box', name: id, variant, material: 0, pos: [x, size[1] / 2, z], size, rot: [0, 0, 0] }; };

test('explicit shipped-model intent resolves a redundant surface only for a matching native name and variant',()=>{
 const object={...native('table',10),name:'ローテーブル',surface:'wood',profile:null,supportId:'g',terrainProfile:{seed:0,relief:0,edgeRoughness:0},surfaceY:.4};
 const draft={objects:[ground,object]},before=structuredClone(draft);
 const r=recoverRequestedNativeModels(draft,'収録3Dモデルの形と元の材質、実寸を使う。');
 assert.equal(r.changes.length,1);assert.deepEqual(draft,before);
 const model=r.draft.objects[1];for(const key of ['surface','terrainProfile','surfaceY'])assert.equal(model[key],undefined);
 for(const key of ['id','pos','size','rot','variant','material','supportId'])assert.deepEqual(model[key],object[key]);
 for(const request of ['収録モデルを使わない。','収録モデルを使ってはいけない。','既存モデルを使いません。','木の箱を自作してテーブルを作る。','収録モデルと自作の部材を使う。','木のテーブル。'])assert.equal(recoverRequestedNativeModels(draft,request).draft,draft,request);
 assert.equal(recoverRequestedNativeModels({objects:[{...object,variant:11}]},'収録モデルを使う。').changes.length,0);
});

test('a bench location beside a shelter is not a request to substitute a shelter for that bench',()=>{
  for(const name of ['背なしベンチシェルター前','背なしベンチ（シェルター前）','シェルター前の背なしベンチ','背なしベンチ東']){
    const object={...native('bench',3),name};
    assert.deepEqual(inspectNativeModelSelection([object]).issues,[],name);
    const recovered=recoverRequestedNativeModels({objects:[{...object,surface:'wood'}]},'収録3Dモデルの元の材質を活かす。');
    assert.equal(recovered.changes.length,1,name);assert.equal(recovered.draft.objects[0].surface,undefined);
  }
  assert.equal(inspectNativeModelSelection([{...native('wrong',3),name:'曲がった屋根の公共シェルター'}]).issues.length,1);
  for(const name of ['デスクの脚','ローテーブル風の土台','ローテーブルではない'])assert.equal(recoverRequestedNativeModels({objects:[{...native('part',10),name,surface:'wood'}]},'収録モデルを使う。').changes.length,0,name);
});

test('all registered real GLBs load, match their recorded dimensions and keep local image dependencies embedded', async () => {
  assert.ok(Object.keys(LIBRARY).length >= 48); assert.ok(ASSETS.SEMANTIC_PREFABS.prop.variants >= 50);
  for (let variant = 3; variant <= 50; variant++) assert.ok(LIBRARY[`prop/${variant}`]);
  for (const [key, info] of Object.entries(LIBRARY)) {
    const bytes = await readFile(new URL(`../public/${key}.glb`, import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256);
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    assert.ok((json.images || []).every(i => i.bufferView !== undefined || i.uri.startsWith('data:')));
    const [role, variant] = key.split('/');
    const scene = await loadGLBGeometry(bytes), actual = measureVisibleModel(scene), expected = getModelDefault(role, Number(variant)).bounds;
    actual.size.forEach((v, i) => assert.ok(Math.abs(v - expected.size[i]) < 1e-6, key));
    assert.ok(json.materials.length); scene.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material.dispose(); } });
  }
  for (const pack of ['furniture', 'factory']) assert.match(await readFile(new URL(`../public/licenses/model-library/${pack}.txt`, import.meta.url), 'utf8'), /CC0/);
});

test('normalization preserves all new models, their actual dimensions and native colour default through five saved forms', () => {
  const objects = validateObjects([ground, ...Array.from({ length: 48 }, (_, i) => native(`p${i}`, i + 3, i * 3, 0))]);
  const project = { objects, metadata: { game_mode: 'free' }, logs: createEmptyLogs() }, snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false });
  const restored = validateDraft({ id: 'native-models', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) }).project.objects;
  for (const saved of [objects, validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, restored]) for (const o of saved.filter(o => o.role === 'prop')) {
    assert.equal(o.variant, objects.find(p => p.id === o.id).variant); assert.equal(o.color, null); assert.equal(o.spatialAppearance, undefined);
    assert.deepEqual(o.size, getModelDefault('prop', o.variant).size); assert.equal(o.modelDimensions.path, `/prop/${o.variant}.glb`);
  }
  const keyboard = objects.find(o => o.variant === 24); assert.ok(keyboard.size[1] < .04);
});

test('a monitor and thin keyboard stay on the actual desk after assembly, AI serialization, import and draft recovery', () => {
  for (const yaw of [0, .7, Math.PI / 2]) {
    const desk = { ...native('desk', 11), rot: [0, yaw, 0], supportId: 'g' };
    const [x, z] = worldXZ(desk, 0, .2);
    const raw = [ground, { ...native('screen', 23), supportId: 'desk' }, desk, { ...native('keys', 24, x, z), supportId: 'desk' }];
    const built = assembleGeneration(raw, validateObjects(raw), { requirements: [] }); assert.deepEqual(built.issues, []);
    const project = { objects: built.objects, metadata: { game_mode: 'free' }, logs: createEmptyLogs() };
    const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false });
    for (const saved of [validateObjects(built.objects), validateObjects(JSON.parse(serializeSceneForAI(built.objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, validateDraft({ id: 'desk', savedAt: new Date().toISOString(), ...snapshot }).project.objects]) {
      assert.deepEqual(inspectNativeModelPlacement(saved), []);
      for (const o of saved.filter(o => ['screen', 'keys'].includes(o.id))) { assert.ok(Math.abs(o.pos[1] - o.size[1] / 2 - .75) < 1e-7); assert.equal(o.modelGrounding.surfaceId, 'desk'); }
    }
  }
});

test('the corner desk has no invisible support across its empty corner and detached desktop objects fail', () => {
  const desk = validateObjects([ground, native('corner', 12)]).find(o => o.id === 'corner'); assert.equal(isNativeModelSupport(desk), true);
  const triangles = LIBRARY['prop/12'].supportTriangles;
  const point = new Vector3(...[triangles[0].reduce((s, p) => s + p[0], 0) / 3 * desk.size[0], .75, triangles[0].reduce((s, p) => s + p[1], 0) / 3 * desk.size[2]]);
  assert.equal(surfaceTop(desk, point.x, point.z), .75);
  const samples = [-.4, -.2, .2, .4].flatMap(u => [-.4, -.2, .2, .4].map(v => surfaceTop(desk, u * desk.size[0], v * desk.size[2])));
  assert.ok(samples.some(h => h === null)); assert.ok(samples.some(h => h === .75));
  assert.ok(inspectNativeModelPlacement([ground, desk, { ...native('screen', 23, 5, 5), modelGrounding: { surfaceId: 'corner', inset: 0 } }]).length);
});

test('explicit tabletop intent resolves floor-seated devices to the one real tabletop under each device',()=>{
  const request='実際の天板に載ったモニターやキーボードを使う。';
  const raw=[ground,{...native('desk1',11,-3,0),supportId:'g'},{...native('desk2',11,3,0),supportId:'g'},
    {...native('screen1',23,-3,0),supportId:'g'},{...native('screen2',23,3,0),supportId:'g'},
    {...native('keys1',24,-3,.2),supportId:'g'},{...native('keys2',24,3,.2),supportId:'g'}];
  assert.equal(inspectRequestedTabletopPlacement(validateObjects(raw),request).length,4);
  const result=assembleGeneration(raw,validateObjects(raw),{requirements:[]},{request});assert.deepEqual(result.issues,[]);
  const reordered=[raw[0],...raw.slice(3),...raw.slice(1,3).map(o=>({...o,pos:[o.pos[0],7,o.pos[2]]}))];
  const reorderedResult=assembleGeneration(reordered,validateObjects(reordered),{requirements:[]},{request});
  assert.deepEqual(inspectNativeModelPlacement(reorderedResult.objects),[]);
  assert.deepEqual(inspectRequestedTabletopPlacement(reorderedResult.objects,request),[]);
  assert.deepEqual(inspectNativeModelPlacement(result.objects),[]);assert.deepEqual(inspectRequestedTabletopPlacement(result.objects,request),[]);
  for(const id of ['screen1','keys1','screen2','keys2']){
    const o=result.objects.find(o=>o.id===id);assert.equal(o.modelGrounding.surfaceId,id.endsWith('1')?'desk1':'desk2');
    assert.ok(Math.abs(o.pos[1]-o.size[1]/2-.75)<1e-7);
  }
  const noIntent=assembleGeneration(raw,validateObjects(raw),{requirements:[]});
  // Without a stated tabletop intent nothing is re-resolved by the request. A device standing inside its desk (same footprint, at the
  // desk's base height) is still sunk into it, so the shared clearance lifts it onto that desk without moving it sideways.
  for(const o of noIntent.objects.filter(o=>o.id.startsWith('screen'))){
    const before=raw.find(r=>r.id===o.id);assert.deepEqual([o.pos[0],o.pos[2]],[before.pos[0],before.pos[2]]);assert.deepEqual(o.size,validateObjects(raw).find(r=>r.id===o.id).size);
    assert.equal(o.modelGrounding.surfaceId,o.id.endsWith('1')?'desk1':'desk2');
  }
  const floorIntent='机上のモニター、床にキーボードを置く。';
  assert.equal(inspectRequestedTabletopPlacement(validateObjects(raw),floorIntent).length,2);
  const ambiguous=[...raw,{...native('overlap',11,-3,0),supportId:'g'}];
  const blocked=assembleGeneration(ambiguous,validateObjects(ambiguous),{requirements:[]},{request});
  assert.ok(inspectRequestedTabletopPlacement(blocked.objects,request).some(s=>s.startsWith('screen1:')));
});

test('known names cannot relabel a bookshelf as a chair, table or machine; actual model families pass', () => {
  for (const [name, variant] of [['椅子', 4], ['デスク', 11], ['ソファ', 6], ['ベンチ', 3], ['産業機械', 35]]) {
    assert.equal(inspectNativeModelSelection([{ ...native('wrong', 1), name }]).issues.length, 1);
    assert.deepEqual(inspectNativeModelSelection([{ ...native('right', variant), name }]).issues, []);
  }
  assert.deepEqual(inspectNativeModelSelection([{ ...native('custom-shape', 1), name: '椅子', surface: 'wood' }]).issues, []);
  assert.equal(inspectNativeModelSelection([{ ...native('robot', 1), role: 'objective', name: 'ロボットアーム' }]).issues.length, 1);
  assert.deepEqual(inspectNativeModelSelection([{ ...native('table', 8), name: 'コーヒーマシン用テーブル' }, { ...native('coffee', 29), name: 'テーブルの上のコーヒーマシン' }]).issues, []);
  const prompt = buildAssetKnowledgeText(['prop'], { compact: true }); assert.match(prompt, /variant=11 デスク/); assert.match(prompt, /variant=43 操作パネル/); assert.match(prompt, /surfaceを付けるとGLBを使わず/);
});

test('a keyboard rounded just outside a tabletop is fitted a small distance inside it without a new model or floor drop', () => {
  const raw = [ground, { ...native('desk', 11), supportId: 'g' }, { ...native('keys', 24, 0, .4), supportId: 'desk' }];
  const built = assembleGeneration(raw, validateObjects(raw), { requirements: [] }); assert.deepEqual(built.issues, []);
  const keys = built.objects.find(o => o.id === 'keys'); assert.ok(keys.pos[2] < .33 && keys.pos[2] > .1); assert.equal(keys.variant, 24);
  assert.ok(Math.abs(keys.pos[1] - keys.size[1] / 2 - .75) < 1e-7); assert.ok(built.changes.some(c => c.reason.includes('天板内')));
});

test('selecting a native model in the inspector actually replaces procedural geometry while retaining its base height', () => {
  const before = { ...native('shape', 1), type: 'extrusion', size: [2, 4, 1], pos: [2, 5, 3], surface: 'wood', profile: {}, spatialAppearance: { moduleId: 'direct_generation' } };
  const after = selectNativePropModel(before, 6);
  assert.equal(after.type, 'box'); assert.equal(after.variant, 6); assert.equal(after.spatialAppearance, undefined); assert.equal(after.profile, undefined); assert.equal(after.surface, undefined);
  assert.equal(after.pos[1] - after.size[1] / 2, 3); assert.equal(after.color, null); assert.equal(after.material, 0);
});

test('walls on named sides remain an enclosure goal, not an invented mandatory wall-object count', () => {
  const request = '北と東西に壁を置く。';
  const brief = validateGenerationBrief({ imageObservations: [], requirements: [{ kind: 'count', role: 'wall', targetRole: 'wall', comparison: 'atLeast', value: '3', evidence: request }], designGoals: [], spatialStrategy: '三方を囲う', unsupported: [] }, { request, mode: 'free' });
  assert.equal(brief.requirements.filter(r => r.role === 'wall').length, 0); assert.ok(brief.designGoals.some(g => g.evidence === request));
  const explicit = '北に壁を3枚置く。';
  const kept = validateGenerationBrief({ imageObservations: [], requirements: [{ kind: 'count', role: 'wall', targetRole: 'wall', comparison: 'exact', value: '3', evidence: explicit }], designGoals: [], spatialStrategy: '北に壁', unsupported: [] }, { request: explicit, mode: 'free' });
  assert.ok(kept.requirements.some(r => r.kind === 'count' && r.role === 'wall' && r.value === 3));
});

test('a light-role object numbered and named as the catalogue street lamp becomes that prop; others are untouched', async () => {
  const { recoverMislabelledNativeRole } = await import('../src/core/modelLibrary.js');
  const lamp = { id: 'l1', type: 'box', role: 'light', variant: 69, material: 1, name: '街灯1', size: [1.25, 3.53, 0.56], pos: [0, 1.7, 0], rot: [0, 0, 0] };
  const plain = { id: 'l2', type: 'box', role: 'light', variant: 1, name: '街灯', size: [1, 3, 1], pos: [2, 1.5, 0], rot: [0, 0, 0] };
  const wrongName = { id: 'l3', type: 'box', role: 'light', variant: 69, name: '白い柱', size: [1, 3, 1], pos: [4, 1.5, 0], rot: [0, 0, 0] };
  const result = recoverMislabelledNativeRole({ objects: [lamp, plain, wrongName] });
  assert.deepEqual(result.draft.objects.map(o => o.role), ['prop', 'light', 'light']);
  assert.equal(result.draft.objects[0].variant, 69);
  assert.equal(result.changes.length, 1);
});

test('a role whose catalogue has no such number, named as the catalogue prop of that number, becomes that prop; real models of the role are kept', async () => {
  const { recoverMislabelledNativeRole } = await import('../src/core/modelLibrary.js');
  const base = { type: 'box', material: 0, size: [1, 1, 1], pos: [0, .5, 0], rot: [0, 0, 0] };
  // the live station run: a bicycle written as vehicle 99 (the catalogue's bicycle is prop 99)
  const bike = { ...base, id: 'bike1', role: 'vehicle', variant: 99, name: '自転車' };
  const car = { ...base, id: 'car', role: 'vehicle', variant: 7, name: '自転車' };
  const wrongName = { ...base, id: 'x', role: 'vehicle', variant: 99, name: '赤いスポーツカー' };
  const result = recoverMislabelledNativeRole({ objects: [bike, car, wrongName] });
  assert.deepEqual(result.draft.objects.map(o => o.role), ['prop', 'vehicle', 'vehicle']);
  assert.equal(result.draft.objects[0].variant, 99);
  assert.equal(result.changes.length, 1);
  assert.match(result.changes[0].reason, /vehicle役にその番号のモデルは無く/);
});

test('a name that only a generic word of another model matches is not a mismatch for a descriptive model of the same kind; a specific word still is', async () => {
  const { inspectNativeModelSelection } = await import('../src/core/modelLibrary.js');
  const bench = (name, variant) => inspectNativeModelSelection([{ id: 'b', name, role: 'prop', variant, type: 'box' }]);
  // prop/3 is the backless bench (its alias is the plain "ベンチ"); prop/153 is the park bench with a backrest
  for (const name of ['背もたれ付きの公園ベンチ', '公園ベンチ', 'ベンチ', 'バス停のベンチ']) assert.deepEqual(bench(name, 153).issues, [], name);
  assert.deepEqual(bench('ベンチ', 3).issues, []);
  assert.equal(bench('背なしベンチ', 153).issues.length, 1, 'the specific word names the other model');
  assert.equal(bench('背もたれ付きの公園ベンチ', 3).issues.length, 1, 'the exact label of the park bench is not the backless bench');
  // a word that is not the chosen model's own noun still fails: a desk lamp is not "デスク"
  const lamp = Object.entries((await import('../src/data/model_library.json', { with: { type: 'json' } })).default).find(([k, v]) => k.startsWith('prop/') && /デスクライト|卓上ライト/.test(v.label));
  if (lamp) assert.equal(bench('デスク', Number(lamp[0].split('/')[1])).issues.length, 1);
});
