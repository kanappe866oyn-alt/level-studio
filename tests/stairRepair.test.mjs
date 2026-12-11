import test from 'node:test';
import assert from 'node:assert/strict';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { connectUnreachableFloors, planStair } from '../src/core/stairRepair.js';

const ground = { id: 'g', role: 'ground', type: 'box', name: '地面', pos: [0, -.1, 0], size: [60, .2, 60], rot: [0, 0, 0], variant: 0 };
const spawn = { id: 's', role: 'spawn', type: 'box', name: '開始', pos: [0, .05, -20], size: [2, .1, 2], rot: [0, 0, 0], variant: 1 };
const deck = (id, pos, size) => ({ id, role: 'platform', type: 'box', name: id, pos, size, rot: [0, 0, 0], variant: 1 });
const goal = (pos) => ({ id: 'goal', role: 'goal', type: 'box', name: '目的地', pos, size: [1.5, .2, 1.5], rot: [0, 0, 0], variant: 1 });

test('a floor higher than a step gets the missing stair, in two unrelated scenes (an inner hall and a tower deck)', () => {
  for (const [label, scene] of [
    ['inner hall 3 m up', [ground, spawn, deck('hall', [0, 2.9, 12], [16, .2, 16]), goal([0, 3.1, 12])]],
    ['tower deck 4.2 m up, to the side', [ground, spawn, deck('tower', [14, 4.1, 0], [8, .2, 8]), goal([14, 4.3, 0])]],
  ]) {
    const objects = validateObjects(structuredClone(scene));
    const before = inspectGeneratedNavigation(objects);
    assert.ok(before.gaps.length > 0 && before.issues.length > 0, `${label}: unreachable to begin with`);
    const fixed = connectUnreachableFloors(objects, { normalize: validateObjects });
    assert.ok(fixed.changes.length >= 1 && fixed.changes.every(c => c.kind === 'missingStairBuilt'), label);
    const after = inspectGeneratedNavigation(fixed.objects);
    assert.deepEqual(after.issues, [], `${label}: every floor can be walked to and back`);
    const stairs = fixed.objects.filter(o => o.role === 'climb');
    assert.equal(stairs.length, fixed.changes.length);
    // Targeted: the floors, the start and the goal are exactly as they were.
    for (const id of ['g', 's', 'goal']) assert.deepEqual(fixed.objects.find(o => o.id === id).pos, objects.find(o => o.id === id).pos, `${label}: ${id}`);
    assert.equal(fixed.objects.length, objects.length + stairs.length);
  }
});

test('nothing is built when everything can already be walked to, or the stage cannot be improved', () => {
  const flat = validateObjects(structuredClone([ground, spawn, deck('low', [0, .2, 12], [10, .4, 10]), goal([0, .5, 12])]));
  assert.deepEqual(inspectGeneratedNavigation(flat).issues, []);
  const same = connectUnreachableFloors(flat, { normalize: validateObjects });
  assert.equal(same.changes.length, 0);
  assert.equal(same.objects, flat);
});

test('a stair is planned only for a real step: the rise must exceed a step and stay within reason', () => {
  assert.equal(planStair([ground], { rise: .3, near: { x: 0, z: 0, y: 0 }, targetPos: [0, 0, 5], targetY: .3, to: 'x' }, 0), null);
  assert.equal(planStair([ground], { rise: 40, near: { x: 0, z: 0, y: 0 }, targetPos: [0, 0, 5], targetY: 40, to: 'x' }, 0), null);
  const stair = planStair([ground], { rise: 2, near: { x: 0, z: 0, y: 0 }, targetPos: [0, 2, 8], targetY: 2, to: 'x' }, 0);
  assert.equal(stair.role, 'climb');
  assert.equal(stair.size[1], 2);
  assert.ok(stair.size[2] >= 2, 'a run long enough for 0.4 m steps');
});

test('a stair that names no real floor is taken out, not sent back; the missing stair is then built where the walk stops', async () => {
  const { assembleGeneration } = await import('../src/core/generationAssembly.js');
  const raw = structuredClone([ground, spawn, deck('hall', [0, 2.9, 12], [16, .2, 16]), goal([0, 3.1, 12]),
    { id: 'c1', role: 'climb', type: 'box', name: '階段', variant: 1, pos: [0, 1.5, 5], size: [2, 3, 6], rot: [0, 0, 0], stairFrom: 'nowhere', stairTo: 'hall' }]);
  const assembled = assembleGeneration(raw, validateObjects(raw), { requirements: [] }, {});
  assert.deepEqual(assembled.issues.filter(i => /階段|stair/.test(i)), []);
  assert.ok(assembled.changes.some(c => c.kind === 'unusableStairDropped' && c.id === 'c1'));
  assert.ok(!assembled.objects.some(o => o.id === 'c1'));
  const objects = validateObjects(assembled.objects);
  const fixed = connectUnreachableFloors(objects, { normalize: validateObjects });
  assert.ok(fixed.changes.length >= 1);
  assert.deepEqual(inspectGeneratedNavigation(fixed.objects).issues, []);
  // a stair that does name real floors is untouched by this
  const good = structuredClone([ground, spawn, deck('hall', [0, 2.9, 12], [16, .2, 16]), { id: 'c2', role: 'climb', type: 'box', name: '階段', variant: 1, pos: [0, 1.5, 3.2], size: [2, 3, 5], rot: [0, 0, 0], stairFrom: 'g', stairTo: 'hall' }]);
  const kept = assembleGeneration(good, validateObjects(good), { requirements: [] }, {});
  assert.ok(!kept.changes.some(c => c.kind === 'unusableStairDropped'));
});

test('a stair the model drew that something stands across is rebuilt where the walk stops, only if the check then has fewer problems', async () => {
  const { assembleGeneration } = await import('../src/core/generationAssembly.js');
  const wall = { id: 'w', role: 'prop', type: 'box', name: '石の塊', variant: 0, surface: 'paving', pos: [0, 2.2, -0.5], size: [6, 2.4, 1.2], rot: [0, 0, 0] };
  const raw = structuredClone([ground, spawn, deck('hall', [0, 2.9, 12], [16, .2, 16]), goal([0, 3.1, 12]),
    { id: 'c1', role: 'climb', type: 'box', name: '階段', variant: 1, pos: [0, 1.5, 2], size: [2, 3, 6], rot: [0, 0, 0], stairFrom: 'g', stairTo: 'hall' }, wall]);
  const assembled = assembleGeneration(raw, validateObjects(raw), { requirements: [] }, {});
  const objects = validateObjects(assembled.objects);
  const before = inspectGeneratedNavigation(objects);
  assert.ok(before.issues.some(i => i.startsWith('c1:')), 'the stair is blocked to begin with: ' + before.issues.join(' / ').slice(0, 200));
  const fixed = connectUnreachableFloors(objects, { normalize: validateObjects });
  assert.ok(fixed.changes.some(c => c.kind === 'blockedStairReplaced'));
  assert.ok(inspectGeneratedNavigation(fixed.objects).issues.length < before.issues.length);
  assert.deepEqual(fixed.objects.find(o => o.id === 'w').pos, wall.pos, 'the wall is not moved');
});
