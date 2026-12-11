import test from 'node:test';
import assert from 'node:assert/strict';
import { derivedWalkingViews } from '../src/core/stageViews.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';

const stage = () => {
  const draft = { objects: [{ id: 'ground', role: 'ground', type: 'box', name: '地面', pos: [0, -0.5, 0], size: [48, 1, 48], rot: [0, 0, 0], variant: 1 }],
    terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [], paths: [], rivers: [{ width: 6, points: [{ x: 12, z: -20 }, { x: 12, z: 20 }] }], terraces: [{ x: -14, z: 0, width: 16, depth: 26, direction: 'east', levels: 2, rise: 1.25, height: 0, link: 'stairs' }] } };
  draft.objects.push({ id: 'bridge', role: 'bridge', type: 'box', pos: [12, 0.3, 0], size: [4, 0.4, 10], rot: [0, 0, 0], variant: 1, supportId: '__generated_terrain' });
  const raw = compileTerrainDesign(draft);
  return validateObjects(assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {}).objects);
};

test('a generated stage with a stair and a bridge gets entry, rest and vista viewpoints, each on reachable ground and facing the next thing to walk to', () => {
  const objects = stage(), views = derivedWalkingViews(objects);
  assert.deepEqual(views.map(v => v.kind).sort(), ['entry', 'rest', 'vista']);
  for (const v of views) {
    assert.ok(v.position[1] > v.feet[1] && Number.isFinite(v.target[0]));
    assert.ok(Math.abs(v.position[0]) < 24 && Math.abs(v.position[2]) < 24, 'inside the stage');
  }
  const [entry, vista] = [views.find(v => v.kind === 'entry'), views.find(v => v.kind === 'vista')];
  assert.ok(vista.feet[1] > entry.feet[1] + 0.8, 'the vista is on the upper floor of the stair');
});

test('a stage with neither a stair nor a bridge has no derived viewpoints', () => {
  assert.deepEqual(derivedWalkingViews([{ id: 'g', role: 'ground', type: 'box', pos: [0, -0.5, 0], size: [20, 1, 20], rot: [0, 0, 0] }]), []);
});
