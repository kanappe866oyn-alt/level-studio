import test from 'node:test';
import assert from 'node:assert/strict';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { inspectCollisions } from '../src/core/rules.js';
import { boundaryPieces, shapeStageSpace, shellFloor } from '../src/core/stageShell.js';
import { worldXZ } from '../src/core/spatialGeometry.js';

const box = (id, name, role, pos, size, extra = {}) => ({ id, name, role, type: 'box', variant: 1, material: 0, pos, size, rot: [0, 0, 0], ...extra });
const room = () => validateObjects([
  box('floor', '床', 'ground', [0, -.1, 0], [10, .2, 10], { spatialAppearance: { version: 1, style: 'harbor', surface: 'wood', district: 'neutral', category: 'structure', moduleId: 'direct_generation' } }),
  box('counter', 'カウンター', 'prop', [0, .5, -3.5], [3, 1, .8]),
]);
const span = { minX: -5, maxX: 5, minZ: -5, maxZ: 5, top: 0 };
const proposal = (over = {}) => ({ setting: '室内', focus: 'counter', purpose: '喫茶店の外周と入口', groundSurface: '', route: [], openings: [],
  boundary: [
    { name: '南の壁', kind: 'wall', x1: -5, z1: 5, x2: 5, z2: 5, height: 3, thickness: .2, surface: 'stucco', openings: [{ kind: 'entrance', at: .7, width: 1.6, sill: 0, top: 2.2 }] },
    { name: '西の壁', kind: 'wall', x1: -5, z1: -5, x2: -5, z2: 5, height: 3, thickness: .2, surface: 'brick', openings: [{ kind: 'window', at: .5, width: 2, sill: .9, top: 2.1 }] },
  ], ...over });
const run = (objects, answer, extra = {}) => shapeStageSpace({ objects, request: '小さな喫茶店の店内', theme: '', mode: 'free', hasImage: false, brief: { requirements: [] },
  signal: new AbortController().signal, requestShell: async () => answer, normalize: validateObjects, onStatus() {}, validate: c => !inspectGeneratedNavigation(c).issues.length, ...extra });

test('boundary line leaves a doorway and frames a window', () => {
  const built = boundaryPieces(proposal().boundary[0], span, 0);
  const lengths = built.pieces.map(p => p.size[0]);
  assert.equal(built.openings.length, 1);
  // The line is kept inside the floor (9.8 m after the half thickness), minus the 1.6 m doorway: 8.2 m of full-height wall and a lintel over the doorway.
  assert.ok(Math.abs(lengths.filter((_, i) => built.pieces[i].size[1] === 3).reduce((a, b) => a + b, 0) - 8.2) < .01);
  assert.ok(built.pieces.some(p => /入口の上/.test(p.name)));
  const window = boundaryPieces(proposal().boundary[1], span, 1);
  assert.ok(window.pieces.some(p => /窓の下/.test(p.name)) && window.pieces.some(p => /窓の上/.test(p.name)));
  // The wall runs along the segment: its centre lies on it and local X follows the direction.
  const full = built.pieces[0], [x, z] = worldXZ(full, full.size[0] / 2, 0);
  assert.ok(Math.abs(z - 4.9) < .01 && x > -5);
});

test('walls with an entrance, a window and a route are added and nothing existing moves', async () => {
  const objects = room();
  const answer = proposal({ route: [{ name: '入口から奥へ', surface: 'paving', width: 1.6, xs: [2.2, 2.2, 0], zs: [4.6, 0, -2] }] });
  const result = await run(objects, answer);
  assert.equal(result.status, 'applied');
  assert.deepEqual(result.objects.slice(0, objects.length), objects);
  assert.ok(result.additions.some(a => a.part === 'route') && result.additions.some(a => a.part === 'boundary'));
  assert.ok(result.objects.filter(o => o.role === 'wall').every(o => o.spatialAppearance?.surface));
  assert.deepEqual(inspectCollisions(result.objects).pairs.filter(p => p.ids.some(id => id.startsWith('shell_'))), []);
});

test('a closed boundary without an entrance, a diagonal through a prop, or a line outside the floor is not used', async () => {
  const closed = proposal();
  closed.boundary = [[-5, 5, 5, 5], [-5, -5, 5, -5], [-5, -5, -5, 5], [5, -5, 5, 5]].map(([x1, z1, x2, z2], i) => ({ name: `壁${i}`, kind: 'wall', x1, z1, x2, z2, height: 3, thickness: .2, surface: 'stucco' }));
  closed.openings = [];
  // A closed boundary that forgot the doorway is not shut: one is cut where a person coming in faces the focus, on the side away from it.
  const a = await run(room(), closed);
  assert.equal(a.status, 'applied');
  assert.equal(a.addedEntrance, true);
  assert.ok(a.objects.some(o => /入口の上/.test(o.name)));
  assert.deepEqual(inspectGeneratedNavigation(a.objects).issues, []);
  // The doorway is on the wall farthest from the counter (north wall z=-5 is next to it), so a south or side wall holds it.
  const lintel = a.objects.find(o => /入口の上/.test(o.name));
  assert.ok(lintel.pos[2] > -4);
  // With no clear spot for a doorway nothing is added and the closed boundary is not used.
  const blocked = room(); blocked.push(...[-4, -2, 0, 2, 4].map((x, i) => box(`crate${i}`, '箱', 'prop', [x, .5, 4.4], [1.6, 1, 1.6])), ...[-4, -2, 0, 2, 4].map((z, i) => box(`crateW${i}`, '箱', 'prop', [-4.4, .5, z], [1.6, 1, 1.6])),
    ...[-4, -2, 0, 2, 4].map((z, i) => box(`crateE${i}`, '箱', 'prop', [4.4, .5, z], [1.6, 1, 1.6])), ...[-4, -2, 0, 2, 4].map((x, i) => box(`crateN${i}`, '箱', 'prop', [x, .5, -4.4], [1.6, 1, 1.6])));
  const stuck = await run(validateObjects(blocked), closed);
  assert.ok(!stuck.objects.some(o => o.role === 'wall' && /壁\d/.test(o.name)) || stuck.status !== 'applied');
  // Walls on one side only leave the rest open, so no doorway is demanded.
  const oneSide = await run(room(), { ...closed, boundary: closed.boundary.slice(0, 1) });
  assert.equal(oneSide.status, 'applied');
  const crossing = proposal(); crossing.boundary = [{ name: '商品を貫く壁', kind: 'wall', x1: -4, z1: -4.5, x2: 4, z2: -2.5, height: 3, thickness: .2, surface: 'stucco' }];
  crossing.openings = [{ boundaryIndex: 0, kind: 'entrance', at: .1, width: 1.5, sill: 0, top: 2.2 }];
  const b = await run(room(), crossing);
  assert.equal(b.objects.length, room().length);
  assert.ok(b.dropped.some(d => /重なる/.test(d.why)));
  const outside = boundaryPieces({ ...proposal().boundary[0], x1: -50, x2: 50 }, span, 0);
  assert.ok(outside.pieces.every(p => Math.abs(p.pos[0]) + p.size[0] / 2 <= 5.001));
});

test('terrain, images, fixed coordinates, "no walls" and a missing proposal leave the stage alone', async () => {
  const objects = room();
  assert.equal(shellFloor([...objects, box('hill', '丘', 'landform', [0, 1, 0], [10, 2, 10])]), null);
  let calls = 0;
  const count = async () => { calls++; return proposal(); };
  await run(objects, null, { requestShell: count, hasImage: true });
  await run(objects, null, { requestShell: count, request: '座標 x=3 に置く' });
  await run(objects, null, { requestShell: count, mode: 'game' });
  assert.equal(calls, 0);
  const noWalls = await run(objects, proposal(), { request: '壁は不要の屋外の広場' });
  assert.ok(noWalls.objects.every(o => o.role !== 'wall'));
  const failed = await run(objects, null, { requestShell: async () => { throw Object.assign(new Error('x'), { status: 503 }); } });
  assert.equal(failed.status, 'unavailable');
  assert.deepEqual(failed.objects, objects);
});

test('a plain ground with no material takes the material the proposal names, a styled one keeps its own', async () => {
  const plain = validateObjects([box('floor', '床', 'ground', [0, -.1, 0], [10, .2, 10]), box('bench', 'ベンチ', 'prop', [0, .5, 0], [1.5, 1, .5])]);
  const changed = await run(plain, proposal({ boundary: [], groundSurface: 'concrete' }));
  assert.equal(changed.objects.find(o => o.id === 'floor').spatialAppearance.surface, 'concrete');
  const kept = await run(room(), proposal({ boundary: [], groundSurface: 'concrete' }));
  assert.equal(kept.objects.find(o => o.id === 'floor').spatialAppearance.surface, 'wood');
});

test('a contrasting floor finish stays with its anchor, keeps the route clear, and respects an explicit floor choice', async () => {
  const objects = room();
  const answer = proposal({ boundary: [], floorZones: [
    { name: 'カウンターの足元', anchorId: 'counter', surface: 'paving', x: 0, z: -3.5, width: 3.5, depth: 2 },
    { name: '使われない角', anchorId: 'counter', surface: 'concrete', x: 3.5, z: 3.5, width: 2, depth: 2 },
  ] });
  const final = await run(objects, answer);
  assert.deepEqual(final.objects.slice(0, objects.length), objects);
  assert.equal(final.objects.at(-1).spatialAppearance.surface, 'paving');
  assert.equal(final.additions.length, 1);
  assert.equal(final.additions[0].part, 'floorZone');
  const kept = await run(objects, answer, { request: '小さな喫茶店。床はすべて木材。' });
  assert.deepEqual(kept.objects, objects);
  const path = box('keep-route', '通路', 'corridor', [0, -.025, -3.5], [2, .1, 2]);
  const protectedScene = validateObjects([...objects, path]);
  assert.deepEqual((await run(protectedScene, answer)).objects, protectedScene);
});

test('a doorway in a fence is marked by a taller post on each side, and the pieces do not overlap', () => {
  const built = boundaryPieces({ name: '手前の柵', kind: 'fence', x1: -5, z1: 5, x2: 5, z2: 5, height: 1.2, thickness: .1, surface: 'wood', openings: [{ kind: 'entrance', at: .5, width: 2, sill: 0, top: 2 }] }, span, 0);
  const posts = built.pieces.filter(p => /門柱/.test(p.name));
  assert.equal(posts.length, 2);
  assert.ok(posts.every(p => p.size[1] > 1.2 + .5));
  const objects = validateObjects([box('floor', '床', 'ground', [0, -.1, 0], [10, .2, 10]), ...built.pieces]);
  assert.deepEqual(inspectCollisions(objects).pairs, []);
});

test('a door the stage already holds on a boundary becomes the opening in that wall', async () => {
  const objects = validateObjects([box('floor', '床', 'ground', [0, -.1, 0], [16, .2, 20]), box('door', '正面の自動ドア', 'door', [0, 1.5, 10], [3, 3, .4]), box('desk', '受付', 'prop', [0, .5, 2], [1.4, 1, .6])]);
  const answer = { setting: '室内', focus: 'desk', purpose: '', groundSurface: '', route: [], openings: [], boundary: [
    { name: '正面壁', kind: 'wall', x1: -8, z1: 10, x2: 8, z2: 10, height: 3.2, thickness: .3, surface: 'concrete' }] };
  const result = await run(objects, answer);
  assert.equal(result.status, 'applied');
  const wallPieces = result.objects.filter(o => o.id.startsWith('shell_'));
  assert.ok(wallPieces.length >= 2 && wallPieces.every(p => Math.abs(p.pos[0]) > 1.5 + p.size[0] / 2 - .01 || p.pos[1] > 3));
});

test('a boundary line that runs through a building is pushed outward to the floor edge instead of being dropped', async () => {
  const objects = validateObjects([box('floor', '床', 'ground', [0, -.1, 0], [30, .2, 30]), box('hall', '競り場', 'platform', [0, 1.5, -8], [22.5, 3, 13]), box('crate', '木箱', 'prop', [0, .4, 3], [1, .8, .5])]);
  const answer = { setting: '屋外の市場', focus: 'hall', purpose: '', groundSurface: '', route: [], openings: [{ boundaryIndex: 1, kind: 'entrance', at: .5, width: 3, sill: 0, top: 2 }], boundary: [
    { name: '西の塀', kind: 'fence', x1: -11.25, z1: -14, x2: -11.25, z2: 14, height: 1.2, thickness: .2, surface: 'wood' },
    { name: '手前の塀', kind: 'fence', x1: -14, z1: 14, x2: 14, z2: 14, height: 1.2, thickness: .2, surface: 'wood' }] };
  const result = await run(objects, answer, { validate: () => true });
  assert.equal(result.status, 'applied');
  const west = result.objects.filter(o => /西の塀/.test(o.name));
  assert.ok(west.length && west.every(o => o.pos[0] < -11.25 - .2));
  assert.ok(west.every(o => o.pos[0] - o.size[2] / 2 >= -15.001 || o.size[0] < o.size[2]));
});

test('a shell that could not be used is asked for once more, and the second answer is used when it works', async () => {
  let calls = 0; const prompts = [];
  const flaky = async prompt => { prompts.push(prompt); if (++calls === 1) throw Object.assign(new Error('busy'), { status: 503 }); return proposal(); };
  const result = await run(room(), null, { requestShell: flaky });
  assert.equal(calls, 2);
  assert.equal(result.status, 'applied');
  // Twice busy: the stage is left as it was, after exactly two asks.
  calls = 0;
  const never = await run(room(), null, { requestShell: async () => { calls++; throw Object.assign(new Error('busy'), { status: 503 }); } });
  assert.equal(calls, 2); assert.equal(never.status, 'unavailable');
  // A refused answer is asked again with the reason.
  calls = 0; const seen = [];
  const bad = { ...proposal(), boundary: [{ name: '壁', kind: 'wall', x1: -4, z1: -4.5, x2: 4, z2: -2.5, height: 3, thickness: .2, surface: 'stucco' }], openings: [] };
  await run(room(), null, { requestShell: async prompt => { calls++; seen.push(prompt); return calls === 1 ? bad : proposal(); } });
  assert.match(seen[1], /前回の提案は採用されませんでした/);
});

test('a viewing strip of a different floor is laid in front of a stall, and the stage still walks', async () => {
  const { addViewingStrips } = await import('../src/core/stageShell.js');
  const { getNativeModelOrientation } = await import('../src/core/nativeModelFacing.js');
  const objects = validateObjects([
    box('floor', '床', 'ground', [0, -.1, 0], [12, .2, 12], { spatialAppearance: { version: 1, style: 'harbor', surface: 'paving', district: 'neutral', category: 'structure', moduleId: 'direct_generation' } }),
    box('stall', '氷を敷いた魚の陳列台', 'prop', [0, 1, -3], [2.5, 2.4, 1.3], { variant: 226 }),
  ]);
  const getFront = o => { const f = getNativeModelOrientation(o.role, o.variant); return f ? [Math.round(Math.sin(o.rot[1] + f.frontYaw)), Math.round(Math.cos(o.rot[1] + f.frontYaw))] : null; };
  const result = addViewingStrips(objects, { getFront, normalize: validateObjects, validate: c => !inspectGeneratedNavigation(c).issues.length });
  const strip = result.objects.find(o => o.id.startsWith('shell_strip'));
  assert.ok(strip && result.additions[0].kind === 'viewingStrip');
  assert.ok(strip.pos[2] > -3 + .65 - .2 && strip.spatialAppearance.surface !== 'paving');
  assert.deepEqual(result.objects.filter(o => !o.id.startsWith('shell_strip')), objects);
});
