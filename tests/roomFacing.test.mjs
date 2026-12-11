import test from 'node:test';
import assert from 'node:assert/strict';
import { validateObjects } from '../src/core/rules.js';
import { faceModelsToRoom } from '../src/core/roomFacing.js';

const box = (id, name, role, pos, size, extra = {}) => ({ id, name, role, type: 'box', variant: 1, material: 0, pos, size, rot: [0, 0, 0], ...extra });
const room = (shelfZ, extra = {}) => validateObjects([
  box('gnd', '床', 'ground', [0, -.05, 0], [10, .1, 10]),
  box('wallS', '南の壁', 'wall', [0, 1.5, 4.9], [10, 3, .2]),
  box('wallN', '北の壁', 'wall', [0, 1.5, -4.9], [10, 3, .2]),
  box('shelf', '陳列棚', 'prop', [0, 1, shelfZ], [1.2, 2, .5], { variant: 110, ...extra }),
]);

test('a shelf whose front looks at a wall is turned to the open side, with its place and size unchanged', () => {
  const objects = room(4.3);   // front is +Z: the south wall is 0.3 m ahead
  const result = faceModelsToRoom(objects, { normalize: validateObjects });
  const shelf = result.objects.find(o => o.id === 'shelf'), before = objects.find(o => o.id === 'shelf');
  assert.equal(result.changes[0].kind, 'faceOpenSide');
  assert.ok(Math.abs(Math.abs(shelf.rot[1]) - Math.PI) < 1e-3);
  assert.deepEqual(shelf.pos, before.pos); assert.deepEqual(shelf.size, before.size);
});

test('a shelf already facing open floor, one the AI turned, one aimed at a target and a failed check are left alone', () => {
  assert.equal(faceModelsToRoom(room(-4.3), { normalize: validateObjects }).changes.length, 0);
  assert.equal(faceModelsToRoom(room(4.3, { rot: [0, .5, 0] }), { normalize: validateObjects }).changes.length, 0);
  assert.equal(faceModelsToRoom(room(4.3), { raw: [{ id: 'shelf', facingTargetId: 'wallN' }], normalize: validateObjects }).changes.length, 0);
  const refused = faceModelsToRoom(room(4.3), { normalize: validateObjects, validate: () => false });
  assert.equal(refused.changes.length, 0);
});

test('small things on a shared route and shelves in front of an entrance are moved aside; the places a route leads to are not', async () => {
  const { clearWalkingZones } = await import('../src/core/walkingClearance.js');
  const objects = validateObjects([
    box('gnd', '床', 'ground', [0, -.05, 0], [12, .1, 20]),
    box('route', '共用通路', 'corridor', [0, 0, 0], [2, .1, 16]),
    box('chair', 'キャンプチェア', 'prop', [0, .55, -2], [.6, 1.1, .6], { variant: 100 }),
    box('fire', '焚き火の石囲い', 'prop', [0, .1, 6], [1.1, .2, 1], { variant: 52 }),
  ]);
  const result = clearWalkingZones(objects, { normalize: validateObjects });
  const chair = result.objects.find(o => o.id === 'chair'), fire = result.objects.find(o => o.id === 'fire');
  assert.ok(Math.abs(chair.pos[0]) >= 1.3, 'the chair is off the route');
  assert.equal(chair.pos[2], -2);
  assert.deepEqual(fire.pos, objects.find(o => o.id === 'fire').pos);
  assert.equal(result.changes[0].kind, 'clearedWalkingZone');
  assert.equal(clearWalkingZones(objects, { normalize: validateObjects, validate: () => false }).changes.length, 0);
});

test('a named bus stop and a ticket gate without signs get a bus-stop sign beside the shelter and a direction sign off to the side of the entrance', async () => {
  const { addDestinationSigns } = await import('../src/core/destinationSigns.js');
  const objects = validateObjects([
    box('gnd', '床', 'ground', [0, -.05, 0], [24, .1, 24]),
    box('shelter', 'バス停の待合屋根', 'prop', [-5, 1.5, -3], [3.7, 3, 1.4], { variant: 153 }),
    box('way', '通路', 'path', [0, 0, 0], [6, .1, 20]),
  ]);
  const result = addDestinationSigns(objects, { request: '改札から出て、バス停の待合所まで歩ける。', normalize: validateObjects });
  const names = result.objects.filter(o => /^dest_sign/.test(o.id)).map(o => o.name);
  assert.deepEqual(names.sort(), ['色板を並べた行き先案内標識', '赤い丸のバス停の標識'].sort());
  assert.deepEqual(result.objects.filter(o => !/^dest_sign/.test(o.id)), objects);
  assert.equal(addDestinationSigns(objects, { request: '公園の広場', normalize: validateObjects }).additions.length, 0);
  assert.equal(addDestinationSigns(result.objects, { request: '改札から出て、バス停の待合所まで歩ける。', normalize: validateObjects }).additions.length, 0);
});

test('equipment shut inside a building exterior is put just outside it; free equipment is left alone', async () => {
  const { moveEquipmentOutOfBuildings } = await import('../src/core/buildingEquipmentRepair.js');
  const { inspectGeneratedNavigation } = await import('../src/core/generatedStageInspection.js');
  const objects = validateObjects([
    box('gnd', '床', 'ground', [0, -.05, 0], [30, .1, 30]),
    box('barn', '納屋', 'building', [0, 3, 0], [8, 6, 8], { variant: 29 }),
    box('hay', '干し草の俵', 'prop', [0, .5, 0], [.7, .52, .49], { variant: 130 }),
    box('trough', '水飲み場', 'prop', [10, .5, 10], [.7, .52, .49], { variant: 130 }),
  ]);
  const result = moveEquipmentOutOfBuildings(objects, { normalize: validateObjects, validate: c => !inspectGeneratedNavigation(c).issues.some(i => /建物外観/.test(i)) });
  const hay = result.objects.find(o => o.id === 'hay'), barn = result.objects.find(o => o.id === 'barn');
  assert.equal(result.changes.length, 1);
  assert.ok(Math.abs(hay.pos[0] - barn.pos[0]) >= barn.size[0] / 2 + .3 || Math.abs(hay.pos[2] - barn.pos[2]) >= barn.size[2] / 2 + .3);
  assert.equal(hay.pos[1] - hay.size[1] / 2, 0);
  assert.deepEqual(result.objects.find(o => o.id === 'trough').pos, objects.find(o => o.id === 'trough').pos);
  assert.equal(moveEquipmentOutOfBuildings(result.objects, { normalize: validateObjects }).changes.length, 0);
});
