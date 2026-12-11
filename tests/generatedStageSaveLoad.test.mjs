import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { expandDesignFeatures, splitRoadsAtBridges, orientBridges, bridgeRoadsOverRivers } from '../src/core/designFeatures.js';
import { assembleGeneration, finishGenerationSurfaces } from '../src/core/generationAssembly.js';
import { dressGeneratedTerrain } from '../src/core/terrainDressing.js';
import { validateObjects, applyDiff, SEMANTIC_PREFABS, MODE_CONFIG, checkCollisions } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { derivedWalkingViews } from '../src/core/stageViews.js';

// A finished generated stage with a winding river, terraces joined by stairs, a bridge and the dressing.
function finishedStage() {
  let draft = { objects: [{ id: 'ground', role: 'ground', type: 'box', name: '地面', pos: [0, -0.5, 0], size: [56, 1, 56], rot: [0, 0, 0], variant: 1 },
    { id: 'bridge', role: 'bridge', type: 'box', pos: [14, 0.3, 4], size: [4, 0.4, 14], rot: [0, 0, 0], variant: 1, supportId: '__generated_terrain' }],
  terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [{ x: -20, z: 20, radius: 14, rise: 3 }], ridges: [], pads: [], paths: [],
    rivers: [{ width: 6, points: [{ x: 14, z: -26 }, { x: 16, z: -6 }, { x: 12, z: 14 }, { x: 14, z: 26 }] }],
    terraces: [{ x: -14, z: -4, width: 16, depth: 28, direction: 'east', levels: 2, rise: 1.25, height: 0, link: 'stairs' }],
    formations: [{ x: -4, z: -24, count: 3, height: 10, spread: 8 }] } };
  for (const f of [expandDesignFeatures, orientBridges, d => bridgeRoadsOverRivers(d, null), d => splitRoadsAtBridges(d, null)]) draft = f(draft).draft;
  const raw = compileTerrainDesign(draft), assembled = assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {});
  assert.deepEqual(assembled.issues, []);
  const objects = validateObjects(assembled.objects), dressed = dressGeneratedTerrain({ objects, brief: { requirements: [] }, compilation: raw.terrainCompilation, mode: 'free', normalize: validateObjects });
  return { objects: finishGenerationSurfaces(dressed.objects, { requirements: [] }), rationale: { ground_size: [56, 56], spatial_plan: 'x', overall_intent: 'x', key_decisions: [], tradeoffs: [], terrain_compilation: raw.terrainCompilation, generation_assembly: { version: 1, changes: assembled.changes } } };
}

test('a generated stage saves to JSON and loads back unchanged: every object, the river, the terrain and the walking check', () => {
  const { objects, rationale } = finishedStage();
  const saved = JSON.parse(JSON.stringify({ metadata: { game_mode: 'free', design_rationale: rationale }, objects }));
  const loaded = validateProjectImport(saved, SEMANTIC_PREFABS, MODE_CONFIG).objects;
  assert.equal(loaded.length, objects.length);
  for (const [i, o] of loaded.entries()) {
    assert.equal(o.id, objects[i].id);
    assert.deepEqual(o.pos.map(v => +v.toFixed(3)), objects[i].pos.map(v => +v.toFixed(3)), `${o.id} stays where it was`);
    assert.deepEqual(o.size.map(v => +v.toFixed(3)), objects[i].size.map(v => +v.toFixed(3)), `${o.id} keeps its size`);
  }
  const river = loaded.find(o => o.role === 'water');
  assert.ok(river.riverProfile && river.riverProfile.sections.length >= 2, 'the winding river keeps its course');
  assert.deepEqual(inspectGeneratedNavigation(loaded).issues, inspectGeneratedNavigation(objects).issues, 'walkable exactly as before');
  assert.deepEqual(inspectGeneratedNavigation(loaded).issues, []);
  assert.deepEqual(derivedWalkingViews(loaded).map(v => v.kind), derivedWalkingViews(objects).map(v => v.kind));
});

test('the existing edit operations still work on a generated stage: move, remove, add, and the result still loads', () => {
  const { objects } = finishedStage();
  const tree = objects.find(o => o.role === 'tree'), before = checkCollisions(objects);
  const edited = applyDiff(objects, { update: [{ id: tree.id, pos: [tree.pos[0] + 1, tree.pos[1], tree.pos[2]] }], remove: [objects.find(o => o.role === 'plant').id],
    add: [{ id: 'note_marker', name: '目印', role: 'landmark', type: 'box', variant: 1, material: 0, pos: [-24, 1, -24], size: [2.76, 9.9, 2.9], rot: [0, 0, 0] }] });
  assert.equal(edited.length, objects.length);
  assert.equal(edited.find(o => o.id === tree.id).pos[0], tree.pos[0] + 1);
  const reloaded = validateProjectImport(JSON.parse(JSON.stringify({ objects: edited })), SEMANTIC_PREFABS, MODE_CONFIG).objects;
  assert.equal(reloaded.length, edited.length);
  assert.ok(checkCollisions(reloaded) >= 0 && before >= 0);
  assert.ok(reloaded.find(o => o.role === 'water' && o.riverProfile), 'the river survives editing and reloading');
});
