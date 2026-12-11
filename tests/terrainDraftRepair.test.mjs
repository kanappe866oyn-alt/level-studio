import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retainTerrainDomain} from '../src/core/terrainDraftRepair.js';
import {compileTerrainDesign} from '../src/core/terrainDesign.js';
import {generateFaithfulStage} from '../src/core/generationFidelity.js';
import {validateObjects} from '../src/core/rules.js';
import {inspectDraft} from '../src/core/generationQuality.js';
const ground=()=>({id:'ground',role:'ground',pos:[3,-.5,4],size:[64,1,48],rot:[0,0,0]});
const stage=objects=>({terrainDesign:{enabled:true},objects});
test('omitted terrain domain is retained exactly without mutating the response',()=>{
  const original=ground(),first=retainTerrainDomain(stage([original]),null);
  const response=stage([{id:'tree',role:'tree'}]),before=structuredClone(response);
  const result=retainTerrainDomain(response,first.ground);
  assert.deepEqual(result.draft.objects[0],original);assert.deepEqual(response,before);
  assert.equal(result.change.kind,'retainedTerrainDomain');
  result.draft.objects[0].pos[0]=99;assert.equal(first.ground.pos[0],3);
});
test('never invent a ground or override an explicit change, disabled design or ID conflict',()=>{
  assert.equal(retainTerrainDomain(stage([]),null).change,null);
  const changed=ground();changed.size[0]=80;
  assert.equal(retainTerrainDomain(stage([changed]),ground()).ground.size[0],80);
  assert.equal(retainTerrainDomain({terrainDesign:{enabled:false},objects:[]},ground()).ground,null);
  assert.equal(retainTerrainDomain(stage([{id:'ground',role:'platform'}]),ground()).change,null);
  assert.equal(retainTerrainDomain(stage([ground(),ground()]),ground()).ground,null);
  const invalid=ground();invalid.size[0]=NaN;
  assert.equal(retainTerrainDomain(stage([]),invalid).change,null);
});

test('normal repair pipeline retains the domain and records the correction after full validation',async()=>{
  const initial={objects:[ground()],terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[],pads:[{x:3,z:4,width:8,depth:8,height:NaN}],paths:[]},design_rationale:{overall_intent:'平場',key_decisions:[],tradeoffs:[]}};
  const repaired=structuredClone(initial);repaired.objects=[];repaired.terrainDesign.pads[0].height=0;
  let calls=0;
  const result=await generateFaithfulStage({request:'平場を作る',theme:'',mode:'free',hasImage:false,signal:new AbortController().signal,basePrompt:'',requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'平場',unsupported:[]}),requestDraft:async()=>calls++?repaired:initial,normalize:validateObjects,validateStage:(objects,raw)=>inspectDraft(objects,'free',{includeCollisions:false,includeNavigation:!raw})});
  assert.equal(calls,2);
  assert.deepEqual(result.objects.find(o=>o.role==='ground').size,[64,1,48]);
  assert.ok(result.design_rationale.generation_assembly.changes.some(c=>c.kind==='retainedTerrainDomain'&&c.attempt===2));
  assert.deepEqual(repaired.objects,[]);
});

test('a response without any ground gets one from the width and depth the user stated', async () => {
  const { retainTerrainDomain } = await import('../src/core/terrainDraftRepair.js');
  const draft = { objects: [{ id: 'tree1', role: 'tree' }], terrainDesign: { enabled: true } };
  const stated = { requirements: [{ kind: 'groundWidth', role: 'ground', comparison: 'exact', value: 64 }, { kind: 'groundDepth', role: 'ground', comparison: 'exact', value: 48 }] };
  const made = retainTerrainDomain(draft, null, stated);
  assert.deepEqual(made.draft.objects[0].size, [64, 0.1, 48]);
  assert.equal(made.change.kind, 'terrainDomainFromRequest');
  assert.equal(retainTerrainDomain(draft, null, { requirements: [stated.requirements[0]] }).ground, null);
  assert.equal(retainTerrainDomain(draft, null, null).ground, null);
  assert.equal(retainTerrainDomain({ ...draft, terrainDesign: { enabled: false } }, null, stated).change.kind, 'terrainDomainFromRequest'); // a flat request is covered too
});

test('a tree or rock standing on a road is slid aside, keeping kind and count', async () => {
  const { clearRoadsOfDecoration } = await import('../src/core/terrainDraftRepair.js');
  const draft = { objects: [{ id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [64, 0.1, 64], rot: [0, 0, 0] },
      { id: 'oak', role: 'tree', variant: 1, pos: [1, 0, -18], size: [3, 4, 3] }, { id: 'far', role: 'tree', variant: 1, pos: [20, 0, 20], size: [3, 4, 3] }],
    terrainDesign: { enabled: true, paths: [{ width: 4, points: [{ x: 0, z: -25, height: 0 }, { x: 0, z: 25, height: 0 }] }] } };
  const { draft: fixed, changes } = clearRoadsOfDecoration(draft);
  const oak = fixed.objects.find(o => o.id === 'oak');
  assert.equal(changes.length, 1);
  assert.ok(Math.abs(oak.pos[0]) >= 2 + 3.8 + 0.35 - 0.01 || Math.abs(oak.pos[2] + 18) > 0);
  assert.deepEqual(fixed.objects.find(o => o.id === 'far').pos, [20, 0, 20]);
  assert.equal(fixed.objects.filter(o => o.role === 'tree').length, 2);
  assert.deepEqual(draft.objects[1].pos, [1, 0, -18]);
  assert.deepEqual(clearRoadsOfDecoration({ ...draft, terrainDesign: { enabled: false } }).changes, []);
});

test('a fence part, a barricade and a car lying on a road are slid aside like any decoration; a monument or gate keeps its place', async () => {
  const { clearRoadsOfDecoration } = await import('../src/core/terrainDraftRepair.js');
  const { getModelDefault } = await import('../src/core/modelCatalog.js');
  const put = (id, role, variant, x, z) => ({ id, role, variant, pos: [x, 0, z], size: getModelDefault(role, variant).size, rot: [0, 0, 0] });
  const draft = { terrainDesign: { enabled: true, pads: [], paths: [{ width: 4, points: [{ x: 0, z: -25, height: 0 }, { x: 0, z: 25, height: 0 }] }] },
    objects: [{ id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [64, 0.1, 64], rot: [0, 0, 0] },
      put('fence', 'barrier', 9, 0, -10), put('sandbags', 'cover', 14, 0.5, 0), put('car', 'vehicle', 4, -0.5, 12),
      put('beside', 'barrier', 9, 6, -10), put('hall', 'landmark', 1, 0, 20)] };
  const { draft: fixed, changes } = clearRoadsOfDecoration(draft);
  assert.deepEqual(changes.map(c => c.objectId).sort(), ['car', 'fence', 'sandbags']);
  const at = id => fixed.objects.find(o => o.id === id).pos;
  for (const id of ['fence', 'sandbags', 'car']) {
    const o = fixed.objects.find(item => item.id === id);
    assert.ok(Math.abs(o.pos[0]) - o.size[0] / 2 >= 2 + 0.35 - 0.01, id + ' now stands clear of the road');
    assert.equal(o.pos[1], 0, 'only the position on the ground changes');
  }
  assert.deepEqual(at('beside'), [6, 0, -10]);
  assert.deepEqual(at('hall'), [0, 0, 20]);
  assert.deepEqual(fixed.objects.map(o => o.role), draft.objects.map(o => o.role), 'kind and count are kept');
});

test('a flat request without any ground also gets the size the user stated', async () => {
  const { retainTerrainDomain } = await import('../src/core/terrainDraftRepair.js');
  const stated = { requirements: [{ kind: 'groundWidth', role: 'ground', comparison: 'exact', value: 56 }, { kind: 'groundDepth', role: 'ground', comparison: 'exact', value: 56 }] };
  const flat = { objects: [{ id: 'b', role: 'building' }], terrainDesign: { enabled: false } };
  assert.deepEqual(retainTerrainDomain(flat, null, stated).draft.objects[0].size, [56, 0.1, 56]);
  assert.equal(retainTerrainDomain({ objects: [{ id: 'g', role: 'ground' }], terrainDesign: { enabled: false } }, null, stated).change, null);
  assert.equal(retainTerrainDomain({ objects: [] }, null, stated).change, null);
});

test('objects pointing at a generated terrain that a flat request never builds are seated on the ground', async () => {
  const { redirectMissingTerrainSupport } = await import('../src/core/terrainDraftRepair.js');
  const draft = { objects: [{ id: 'g', role: 'ground' }, { id: 'plaza', role: 'platform', supportId: '__generated_terrain' }], terrainDesign: { enabled: false } };
  const { draft: fixed, changes } = redirectMissingTerrainSupport(draft);
  assert.equal(fixed.objects[1].supportId, 'g');
  assert.equal(changes.length, 1);
  assert.equal(draft.objects[1].supportId, '__generated_terrain');
  assert.equal(redirectMissingTerrainSupport({ ...draft, terrainDesign: { enabled: true } }).changes.length, 0);
  assert.equal(redirectMissingTerrainSupport({ ...draft, objects: [...draft.objects, { id: 'g2', role: 'ground' }] }).changes.length, 0);
});

test('landform profile values just past the editor limits are pulled to the limit; valid ones are untouched', async () => {
  const { clampTerrainProfiles } = await import('../src/core/terrainDraftRepair.js');
  const draft = { objects: [{ id: 'cliff', role: 'landform', terrainProfile: { seed: 123, relief: 0.5, edgeRoughness: 0.2 } }, { id: 'ok', role: 'landform', terrainProfile: { seed: 1, relief: 0.4, edgeRoughness: 0.05 } }, { id: 'tree', role: 'tree' }] };
  const { draft: fixed, changes } = clampTerrainProfiles(draft);
  assert.equal(fixed.objects[0].terrainProfile.edgeRoughness, 0.12);
  assert.equal(fixed.objects[0].terrainProfile.relief, 0.5);
  assert.equal(fixed.objects[1], draft.objects[1]);
  assert.equal(changes.length, 1);
  assert.equal(draft.objects[0].terrainProfile.edgeRoughness, 0.2);
  assert.equal(clampTerrainProfiles({ objects: [draft.objects[1]] }).changes.length, 0);
});

test('a road drawn too short for its climb is extended at its free end; it is left alone when it cannot be', async () => {
  const { lengthenSteepRoads } = await import('../src/core/terrainDraftRepair.js');
  const ground = { id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [64, 0.1, 64], rot: [0, 0, 0] };
  const design = over => ({ enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [{ x: 0, z: -10, width: 20, depth: 20, height: 6 }],
    paths: [{ width: 4, points: [{ x: 0, z: 16, height: 0 }, { x: 0, z: -0.2, height: 6 }] }], ...over });
  const { draft, changes } = lengthenSteepRoads({ objects: [ground], terrainDesign: design() });
  assert.equal(changes.length, 1);
  const road = draft.terrainDesign.paths[0].points;
  assert.ok(road[0].z > 16 && road[0].z <= 30 && road[0].height === 0 && road[1].z === -0.2);
  // the same compile that rejected it now accepts it
  assert.doesNotThrow(() => compileTerrainDesign({ objects: [ground], terrainDesign: { ...draft.terrainDesign, hills: [], ridges: [] } }));
  // no room inside the ground: unchanged
  assert.equal(lengthenSteepRoads({ objects: [ground], terrainDesign: design({ paths: [{ width: 4, points: [{ x: 0, z: 29, height: 0 }, { x: 0, z: 10, height: 12 }] }] }) }).changes.length, 0);
  // a gentle road is untouched
  assert.equal(lengthenSteepRoads({ objects: [ground], terrainDesign: design({ paths: [{ width: 4, points: [{ x: 0, z: 25, height: 5 }, { x: 0, z: 5, height: 6 }] }] }) }).changes.length, 0);
});

test('a rock beside a slanting road is moved far enough that its corner does not narrow the road', async () => {
  // Recorded from the app (gemini-3.5-flash-lite): the rock stood 2.2 m from a diagonal road and the first
  // fix moved it by an edge-based distance, leaving its corner inside the walking width.
  const { clearRoadsOfDecoration, fitTerrainDesignToGround } = await import('../src/core/terrainDraftRepair.js');
  const { inspectTerrainRoutes } = await import('../src/core/terrainRouteInspection.js');
  const { assembleGeneration } = await import('../src/core/generationAssembly.js');
  const { validateObjects } = await import('../src/core/rules.js');
  const { readFileSync } = await import('node:fs');
  const { stage } = JSON.parse(readFileSync(new URL('../eval/responses/gemini-3.5-flash-lite/app_park__app.json', import.meta.url), 'utf8'));
  const fitted = fitTerrainDesignToGround(stage).draft, cleared = clearRoadsOfDecoration(fitted);
  assert.equal(cleared.changes.length, 1);
  const compiled = compileTerrainDesign(cleared.draft);
  const objects = assembleGeneration(compiled.objects, validateObjects(compiled.objects), { requirements: [] }).objects;
  assert.deepEqual(inspectTerrainRoutes(objects, compiled.terrainCompilation).issues, []);
});

test('with no size in the request, a missing ground takes the size the model wrote in its own rationale; the request wins when it has one', async () => {
  const { retainTerrainDomain } = await import('../src/core/terrainDraftRepair.js');
  const draft = { objects: [{ id: 'b', role: 'building' }], terrainDesign: { enabled: true }, design_rationale: { ground_size: [60, 60] } };
  const viaRationale = retainTerrainDomain(draft, null, { requirements: [] });
  assert.deepEqual(viaRationale.draft.objects[0].size, [60, 0.1, 60]);
  assert.equal(viaRationale.change.kind, 'terrainDomainFromRationale');
  const stated = { requirements: [{ kind: 'groundWidth', role: 'ground', comparison: 'exact', value: 40 }, { kind: 'groundDepth', role: 'ground', comparison: 'exact', value: 30 }] };
  assert.deepEqual(retainTerrainDomain(draft, null, stated).draft.objects[0].size, [40, 0.1, 30]);
  assert.equal(retainTerrainDomain({ ...draft, design_rationale: { ground_size: [500, 60] } }, null, { requirements: [] }).ground, null);
  assert.equal(retainTerrainDomain({ ...draft, design_rationale: {} }, null, { requirements: [] }).ground, null);
});

test('numbers just past the terrain design limits are pulled in; a large overshoot is left to fail', async () => {
  const { clampTerrainDesignRanges } = await import('../src/core/terrainDraftRepair.js');
  const draft = over => ({ objects: [], terrainDesign: { enabled: true, baseHeight: 0, hills: [{ x: 0, z: 0, radius: 10, rise: 13 }], ridges: [], pads: [], paths: [{ width: 4, points: [{ x: 0, z: 0, height: -6 }, { x: 5, z: 5, height: 1 }] }], ...over } });
  const { draft: fixed, changes } = clampTerrainDesignRanges(draft());
  assert.equal(fixed.terrainDesign.paths[0].points[0].height, -5);
  assert.equal(fixed.terrainDesign.hills[0].rise, 12);
  assert.equal(changes.length, 2);
  assert.equal(clampTerrainDesignRanges(draft({ hills: [{ x: 0, z: 0, radius: 10, rise: 30 }] })).draft.terrainDesign.hills[0].rise, 30);
  assert.equal(clampTerrainDesignRanges({ objects: [], terrainDesign: { enabled: false } }).changes.length, 0);
});

test('a road is regraded around a plaza it passes without touching the plaza, the route or the width, and says what changed', async () => {
  const { regradeRoadsNearPads } = await import('../src/core/terrainDraftRepair.js');
  const ground = { id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [64, 0.1, 64], rot: [0, 0, 0] };
  const draft = (points, over = {}) => ({ objects: [ground], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [],
    pads: [{ x: 0, z: -24, width: 10, depth: 10, height: 4 }], paths: [{ width: 4, points }], ...over } });
  const points = [{ x: 0, z: 25, height: 0 }, { x: 0, z: -5, height: 2 }, { x: 0, z: -17, height: 3 }];
  // as drawn, the road ends 2 m from the plaza at 1 m below it, inside its zone: the compile refuses it
  assert.throws(() => compileTerrainDesign(draft(points)), /標高が一致しません/);
  const { draft: fixed, changes } = regradeRoadsNearPads(draft(points));
  const road = fixed.terrainDesign.paths[0];
  assert.doesNotThrow(() => compileTerrainDesign(fixed));
  assert.deepEqual(fixed.terrainDesign.pads, draft(points).terrainDesign.pads);       // the plaza is untouched
  assert.equal(road.width, 4);                                                          // so is the width
  for (const point of points) assert.ok(road.points.some(q => q.x === point.x && q.z === point.z), `${point.z} kept`); // and every authored point stays on the route
  assert.ok(road.points.every(q => q.x === 0));                                         // added points lie on the route
  const regraded = changes.find(c => c.kind === 'roadRegradedNearPad');
  assert.deepEqual([regraded.before, regraded.after], [3, 4]);                          // before and after are recorded
  assert.ok(changes.some(c => c.kind === 'roadPointAdded' && c.before === null));
  // a road that runs into the plaza is the compile's own job (gradeAdjustments): nothing is done twice
  assert.equal(regradeRoadsNearPads(draft([{ x: 0, z: 25, height: 0 }, { x: 0, z: -17, height: 3 }, { x: 0, z: -24, height: 4 }])).changes.length, 0);
  assert.equal(points[2].height, 3);                                                    // the model's own draft is not mutated
});

test('a road is left alone when the user gave it a height or width, when the change would be a redesign, or when two plazas disagree', async () => {
  const { regradeRoadsNearPads } = await import('../src/core/terrainDraftRepair.js');
  const ground = { id: 'g', role: 'ground', pos: [0, -0.05, 0], size: [64, 0.1, 64], rot: [0, 0, 0] };
  const make = (points, pads = [{ x: 0, z: -24, width: 10, depth: 10, height: 4 }]) => ({ objects: [ground], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads, paths: [{ width: 4, points }] } });
  const near = [{ x: 0, z: 25, height: 0 }, { x: 0, z: -5, height: 2 }, { x: 0, z: -17, height: 3 }];
  for (const kind of ['height', 'elevation', 'width']) assert.equal(regradeRoadsNearPads(make(near), { requirements: [{ kind, role: 'path' }] }).changes.length, 0, kind);
  assert.equal(regradeRoadsNearPads(make(near), { requirements: [{ kind: 'padElevation', role: 'landform' }] }).changes.length > 0, true);
  assert.equal(regradeRoadsNearPads(make([{ x: 0, z: 25, height: 0 }, { x: 0, z: -5, height: 0.2 }, { x: 0, z: -17, height: 0.2 }], [{ x: 0, z: -24, width: 10, depth: 10, height: 9 }])).changes.length, 0); // a >3 m change
  const twoPlazas = [{ x: -5, z: -17, width: 8, depth: 6, height: 2 }, { x: 5, z: -17, width: 8, depth: 6, height: 6 }];
  assert.equal(regradeRoadsNearPads(make([{ x: 0, z: 25, height: 0 }, { x: 0, z: -8, height: 4 }, { x: 0, z: -17, height: 4 }], twoPlazas)).changes.length, 0);
  assert.equal(regradeRoadsNearPads(make([{ x: 0, z: 25, height: 0 }, { x: 0, z: -2, height: 4 }])).changes.length, 0); // nothing near a plaza
});

test('a climb that runs on into a plaza only counts the road outside it, so a short ramp is lengthened', async () => {
  const { lengthenSteepRoads } = await import('../src/core/terrainDraftRepair.js');
  const ground = { id: 'g', role: 'ground', pos: [0, -.5, 0], size: [64, 1, 64], rot: [0, 0, 0] };
  const design = { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [{ x: 0, z: -16, width: 64, depth: 32, height: 6 }], paths: [{ width: 6, points: [{ x: 0, z: 11.4, height: 0 }, { x: 0, z: -8, height: 6 }] }] };
  const { draft, changes } = lengthenSteepRoads({ objects: [ground], terrainDesign: design });
  assert.equal(changes.length, 1);
  assert.ok(draft.terrainDesign.paths[0].points[0].z > 11.4);
  assert.equal(draft.terrainDesign.paths[0].points[0].height, 0);
  assert.doesNotThrow(() => compileTerrainDesign({ objects: [ground], terrainDesign: draft.terrainDesign }));
});

test('a platform box that repeats a terrain plaza is dropped and what stood on it is pointed at the terrain; one a stair names is kept', async () => {
  const { dropPlatformsDuplicatingPads } = await import('../src/core/terrainDraftRepair.js');
  const pad = { x: 0, z: -16, width: 64, depth: 32, height: 6 };
  const draft = { terrainDesign: { enabled: true, pads: [pad], paths: [] }, objects: [
    { id: 'top', role: 'platform', pos: [0, 3, -16], size: [64, 6, 32], rot: [0, 0, 0] },
    { id: 'house', role: 'building', pos: [0, 6, -16], size: [8, 4, 8], supportId: 'top' }] };
  const out = dropPlatformsDuplicatingPads(draft);
  assert.deepEqual(out.draft.objects.map(o => o.id), ['house']);
  assert.equal(out.draft.objects[0].supportId, '__generated_terrain');
  assert.equal(out.changes[0].kind, 'platformDuplicatingPadDropped');
  const named = { ...draft, objects: [...draft.objects, { id: 's', role: 'climb', stairFrom: 'ground', stairTo: 'top' }] };
  assert.deepEqual(dropPlatformsDuplicatingPads(named).changes, []);
  const higher = { ...draft, objects: [{ ...draft.objects[0], pos: [0, 9, -16] }, draft.objects[1]] };
  assert.deepEqual(dropPlatformsDuplicatingPads(higher).changes, []);
});

test('a stair with no floors named on a climbing road is dropped, unless the request asks for a stair or it names its floors', async () => {
  const { dropStairsDuplicatingRoads } = await import('../src/core/terrainDraftRepair.js');
  const road = { width: 6, points: [{ x: 0, z: 20, height: 0 }, { x: 0, z: -8, height: 6 }] };
  const draft = { terrainDesign: { enabled: true, pads: [], paths: [road] }, objects: [{ id: 'stair', role: 'climb', pos: [0, 3, 0], size: [6, 6, 8], rot: [0, 0, 0] }] };
  assert.deepEqual(dropStairsDuplicatingRoads(draft, { requirements: [] }).draft.objects, []);
  assert.deepEqual(dropStairsDuplicatingRoads(draft, { requirements: [{ kind: 'count', role: 'climb', targetRole: 'climb' }] }).changes, []);
  const named = { ...draft, objects: [{ ...draft.objects[0], stairFrom: 'a', stairTo: 'b' }] };
  assert.deepEqual(dropStairsDuplicatingRoads(named, { requirements: [] }).changes, []);
  const away = { ...draft, objects: [{ ...draft.objects[0], pos: [20, 3, 0] }] };
  assert.deepEqual(dropStairsDuplicatingRoads(away, { requirements: [] }).changes, []);
});

test('a wide tree beside a narrow road is moved to the nearest free spot, not measured by a circle around it', async () => {
  const { clearRoadsOfDecoration } = await import('../src/core/terrainDraftRepair.js');
  const draft = { terrainDesign: { enabled: true, pads: [], paths: [{ width: 4, points: [{ x: -10, z: 15, height: 0 }, { x: -10, z: 3, height: 0 }] }] },
    objects: [{ id: 'g', role: 'ground', pos: [0, -.5, 0], size: [40, 1, 40], rot: [0, 0, 0] }, { id: 't', role: 'tree', variant: 1, pos: [-15, 2, 10], size: [2.5, 3.5, 2.5], rot: [0, 0, 0] }] };
  const out = clearRoadsOfDecoration(draft);
  assert.equal(out.changes.length, 1);
  const tree = out.draft.objects.find(o => o.id === 't');
  assert.ok(Math.abs(tree.pos[0] + 10) > 2.4 + 3.8 || Math.abs(tree.pos[2] - 9) > 8);
});

test('a stair the reference image or a goal names is never taken for a duplicate of the road', async () => {
  const { dropStairsDuplicatingRoads } = await import('../src/core/terrainDraftRepair.js');
  const road = { width: 6, points: [{ x: 0, z: 20, height: 0 }, { x: 0, z: -8, height: 6 }] };
  const draft = { terrainDesign: { enabled: true, pads: [], paths: [road] }, objects: [{ id: 'stair', role: 'climb', pos: [0, 3, 0], size: [6, 6, 8], rot: [0, 0, 0] }] };
  assert.equal(dropStairsDuplicatingRoads(draft, { requirements: [], imageObservations: ['中央に石造りの階段がある'], designGoals: [] }).changes.length, 0);
  assert.equal(dropStairsDuplicatingRoads(draft, { requirements: [], imageObservations: [], designGoals: [{ description: '階段のある広場', source: 'request' }] }).changes.length, 0);
  assert.equal(dropStairsDuplicatingRoads(draft, { requirements: [], imageObservations: ['崖と草地'], designGoals: [] }).changes.length, 1);
});

test('a road that stops a few metres short of a plaza at another height is carried into it; far, same-height or user-fixed roads are left alone', async () => {
  const { connectRoadEndsToPads } = await import('../src/core/terrainDraftRepair.js');
  const design = (end, extra = {}) => ({ enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [{ x: 0, z: -16, width: 36, depth: 20, height: 6 }], paths: [{ width: 4, points: [{ x: 0, z: 16, height: 0 }, { x: 0, z: end, height: 0 }] }], ...extra });
  const out = connectRoadEndsToPads({ terrainDesign: design(-4) }, { requirements: [] });
  assert.deepEqual(out.draft.terrainDesign.paths[0].points.at(-1), { x: 0, z: -6 + -0.5, height: 6 });
  assert.equal(out.changes[0].before.height, 0);
  assert.equal(out.changes[0].after.height, 6);
  assert.deepEqual(connectRoadEndsToPads({ terrainDesign: design(4) }, { requirements: [] }).changes, []);
  assert.deepEqual(connectRoadEndsToPads({ terrainDesign: design(-4) }, { requirements: [{ kind: 'height', role: 'path' }] }).changes, []);
  assert.equal(compileTerrainDesign({ objects: [{ id: 'g', role: 'ground', type: 'box', pos: [0, -.5, 0], size: [64, 1, 64], rot: [0, 0, 0] }], terrainDesign: out.draft.terrainDesign }).objects.length > 1, true);
});

test('the road is flat across a plaza it passes: the point added where it leaves the zone lies inside the zone', async () => {
  const { regradeRoadsNearPads } = await import('../src/core/terrainDraftRepair.js');
  const draft = { objects: [{ id: 'g', role: 'ground', type: 'box', pos: [0, -.5, 0], size: [64, 1, 64], rot: [0, 0, 0] }], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [{ x: 15, z: 10, width: 10, depth: 10, height: 1 }], paths: [{ width: 4, points: [{ x: -28, z: -28, height: 0 }, { x: 5, z: 0, height: 0 }, { x: 28, z: 28, height: 0 }] }] } };
  const out = regradeRoadsNearPads(draft, { requirements: [] });
  assert.ok(out.changes.length > 0);
  assert.doesNotThrow(() => compileTerrainDesign(structuredClone({ objects: draft.objects, terrainDesign: out.draft.terrainDesign })));
});

test('an all-zero landform profile on a platform is taken off; one that asks for relief is left to be refused', async () => {
  const { clampTerrainProfiles } = await import('../src/core/terrainDraftRepair.js');
  const draft = o => ({ objects: [{ id: 'p', role: 'platform', pos: [0, 2, 0], size: [8, 4, 8], terrainProfile: o }] });
  const dropped = clampTerrainProfiles(draft({ seed: 1, relief: 0, edgeRoughness: 0 }));
  assert.equal(dropped.draft.objects[0].terrainProfile, undefined);
  assert.equal(dropped.changes[0].kind, 'emptyTerrainProfileDropped');
  assert.deepEqual(clampTerrainProfiles(draft({ seed: 1, relief: 0.5, edgeRoughness: 0 })).changes, []);
});

test('a road that ends just outside a plaza\'s edge is carried on until enough road remains; its height and width do not change', async () => {
  const { dropCrowdedRoadPoints } = await import('../src/core/terrainDraftRepair.js');
  const design = { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [{ x: 0, z: 16, width: 30, depth: 20, height: 0 }], paths: [{ width: 4, points: [{ x: 0, z: 16, height: 0 }, { x: 0, z: 5, height: 0 }] }] };
  const draft = { objects: [{ id: 'g', role: 'ground', type: 'box', pos: [0, -.5, 0], size: [56, 1, 56], rot: [0, 0, 0] }], terrainDesign: design };
  assert.throws(() => compileTerrainDesign(structuredClone(draft)), /0.5m未満/);
  const out = dropCrowdedRoadPoints(draft);
  assert.equal(out.changes[0].kind, 'roadEndMovedFromPlazaEdge');
  assert.equal(out.draft.terrainDesign.paths[0].points[1].height, 0);
  assert.equal(out.draft.terrainDesign.paths[0].width, 4);
  assert.ok(out.draft.terrainDesign.paths[0].points[1].z < 5);
  assert.doesNotThrow(() => compileTerrainDesign(structuredClone(out.draft)));
});

test('a stair whose named floors are not floors (the start marker, a missing ID) loses the names and is worked out from where it stands; a stair that names real floors is left alone', async () => {
  const { clearInvalidStairFloors } = await import('../src/core/terrainDraftRepair.js');
  const base = { terrainDesign: { enabled: true }, objects: [{ id: 'spawn', role: 'spawn' }, { id: 'top', role: 'platform' }, { id: 'bad', role: 'climb', stairFrom: 'spawn', stairTo: 'top' }, { id: 'gone', role: 'climb', stairFrom: '__generated_terrain', stairTo: 'nowhere' }, { id: 'good', role: 'climb', stairFrom: '__generated_terrain', stairTo: 'top' }] };
  const out = clearInvalidStairFloors(base);
  const get = id => out.draft.objects.find(o => o.id === id);
  assert.equal(get('bad').stairFrom, undefined); assert.equal(get('bad').stairTo, undefined);
  assert.equal(get('gone').stairTo, undefined);
  assert.equal(get('good').stairTo, 'top');
  assert.equal(out.changes.length, 2);
  assert.equal(out.changes[0].before.stairFrom, 'spawn');
});
