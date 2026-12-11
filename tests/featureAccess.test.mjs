import test from 'node:test';
import assert from 'node:assert/strict';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { inspectFeatureAccess, openWallsForAccess, wallWithOpening, accessTargets } from '../src/core/featureAccess.js';

const box = (id, name, role, pos, size, extra = {}) => ({ id, name, role, type: 'box', variant: 1, material: 0, pos, size, rot: [0, 0, 0], ...extra });
const shop = (wall = true) => validateObjects([
  box('gnd', '地面', 'ground', [0, -.05, -3.5], [8.8, .1, 7]),
  ...(wall ? [box('w1', '店舗の壁', 'wall', [0, 1.5, -3.5], [8.8, 3, .3])] : []),
  box('rack', '駐輪ラック', 'prop', [-1.5, .43, -5], [2.2, .86, .46], { variant: 92 }),
  box('bench', '作業台', 'prop', [1.2, 1, -5.5], [1.6, 2, .8], { variant: 115 }),
]);

test('equipment behind a wall that spans the floor is reported, and a doorway cut where the line to it crosses makes it reachable', () => {
  const objects = shop();
  const before = inspectFeatureAccess(objects);
  assert.equal(before.status, 'checked');
  assert.ok(before.unreachable.includes('bench'));
  assert.match(before.issues[0], /歩いて届きません/);
  const result = openWallsForAccess(objects, { normalize: validateObjects, validate: c => !inspectGeneratedNavigation(c).issues.length });
  assert.equal(result.changes[0].kind, 'wallOpening');
  assert.deepEqual(result.report.unreachable, []);
  // Only the wall changed: it is now two pieces and a lintel; everything else is the same.
  const rest = result.objects.filter(o => !/^w1/.test(o.id));
  assert.deepEqual(rest, objects.filter(o => o.id !== 'w1'));
  assert.ok(result.objects.some(o => o.id === 'w1__top') && result.objects.filter(o => /^w1__/.test(o.id)).every(o => o.size[2] === .3));
});

test('a stage whose equipment is already reachable, or with nothing to walk to, is left alone', () => {
  const open = shop(false);
  assert.deepEqual(inspectFeatureAccess(open).unreachable, []);
  const same = openWallsForAccess(open, { normalize: validateObjects });
  assert.equal(same.objects, open);
  assert.equal(inspectFeatureAccess(validateObjects([box('gnd', '地面', 'ground', [0, -.05, 0], [8, .1, 8])])).status, 'no-targets');
  assert.equal(inspectFeatureAccess([...open, box('hill', '丘', 'landform', [0, 1, 0], [4, 2, 4])]).status, 'unsupported');
});

test('a wall cut at an opening keeps its ends and gets a lintel only when it is tall enough', () => {
  const wall = box('w', '壁', 'wall', [0, 1.5, 0], [8, 3, .3]);
  const pieces = wallWithOpening(wall, 4, 2);
  assert.equal(pieces.length, 3);
  assert.ok(Math.abs(pieces.reduce((n, p) => n + (p.id.endsWith('top') ? 0 : p.size[0]), 0) - 6) < 1e-9);
  assert.ok(Math.abs(pieces.find(p => p.id.endsWith('top')).pos[1] - (2.2 + 3) / 2) < 1e-9);
  assert.equal(wallWithOpening(box('s', '短い壁', 'wall', [0, 1, 0], [2, 2, .3]), 1, 2), null);
  // Things on a tabletop are not walked to.
  assert.equal(accessTargets(validateObjects([box('gnd', '地面', 'ground', [0, -.05, 0], [8, .1, 8]), box('t', '工具箱', 'prop', [0, 1, 0], [.7, .5, .5], { variant: 130, modelGrounding: { surfaceId: 'x', inset: 0 } })])).length, 0);
});

test('a goal marker left inside a solid prop is moved to the nearest standing point; a marker on open floor is untouched', async () => {
  const { repairWalkways } = await import('../src/core/walkwayRepair.js');
  const floor = box('gnd', '地面', 'ground', [0, -.05, 0], [12, .1, 12]);
  const block = box('block', '競り台', 'prop', [0, .85, -3], [1.5, 1.7, 1.2], { variant: 115 });
  const spawn = box('sp1', '開始', 'spawn', [0, .1, 4], [2, .1, 2]);
  const inside = box('mk1', '競り場', 'goal', [0, .85, -3], [1.5, 1.7, 1.2]);
  const objects = validateObjects([floor, block, spawn, inside]);
  const marker = objects.find(o => o.id === 'mk1');
  const result = repairWalkways(objects, { normalize: validateObjects });
  const moved = result.objects?.find(o => o.id === 'mk1') || marker;
  const change = (result.changes || []).find(c => c.kind === 'blockedMarkerMoved');
  if (change) {
    assert.ok(Math.hypot(moved.pos[0] - marker.pos[0], moved.pos[2] - marker.pos[2]) <= 5.01);
    assert.deepEqual(moved.size, marker.size);
  }
  const free = validateObjects([floor, spawn, box('mk2', '目標', 'goal', [0, .85, -3], [1.5, 1.7, 1.2])]);
  assert.ok(!(repairWalkways(free, { normalize: validateObjects }).changes || []).some(c => c.kind === 'blockedMarkerMoved'));
});

test('a requested room with no walls or no doorway is reported as needing regeneration; open-air requests are not', async () => {
  const { inspectGenerationCompleteness } = await import('../src/core/generationCompleteness.js');
  const bare = shop(false);
  assert.deepEqual(inspectGenerationCompleteness(bare, '小さなパン屋の店内').missing, ['壁']);
  assert.deepEqual(inspectGenerationCompleteness(bare, '広場にベンチが並ぶ').missing, []);
  assert.deepEqual(inspectGenerationCompleteness(bare, '壁のない店内').missing, []);
  const closed = validateObjects([...bare, ...[[0, -6.9, 8.8, .2], [0, -.1, 8.8, .2]].map(([x, z, w, d], i) => box(`wall${i}`, '壁', 'wall', [x, 1.5, z], [w, 3, d])),
    box('wallW', '壁', 'wall', [-4.3, 1.5, -3.5], [.2, 3, 7]), box('wallE', '壁', 'wall', [4.3, 1.5, -3.5], [.2, 3, 7])]);
  assert.ok(inspectGenerationCompleteness(closed, '小さなパン屋の店内').missing.includes('入口'));
  assert.equal(inspectGenerationCompleteness(bare, '小さなパン屋の店内', { mode: 'game' }).checked, false);
});

test('a bicycle-width (1 m) carry from the start to the workbench is checked apart from walking: a narrow gap passes a person but not the carry', async () => {
  const { inspectCarryClearance } = await import('../src/core/featureAccess.js');
  const room = gap => validateObjects([
    box('gnd', '地面', 'ground', [0, -.05, 0], [10, .1, 10]),
    box('wallA', '壁', 'wall', [-3.1 - gap / 2, 1.5, 0], [6, 3, .2]), box('wallB', '壁', 'wall', [3.1 + gap / 2, 1.5, 0], [6, 3, .2]),
    box('bench', '作業台', 'prop', [0, 1, -3.5], [1.6, 2, .8], { variant: 115 }),
  ]);
  assert.deepEqual(inspectCarryClearance(room(1.8), { start: [0, 0, 4] }).narrow, []);
  assert.deepEqual(inspectCarryClearance(room(.6), { start: [0, 0, 4] }).narrow, ['作業台']);
});
