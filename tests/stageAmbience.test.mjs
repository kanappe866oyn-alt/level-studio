import test from 'node:test';
import assert from 'node:assert/strict';
import { stageAmbience, dimHex } from '../src/core/stageAmbience.js';

const box = (id, role, pos, size, rot = [0, 0, 0]) => ({ id, name: id, role, type: 'box', variant: 0, material: 0, color: null, pos, size, rot });
const room = [
  box('floor', 'ground', [0, -.05, 0], [10, .1, 8]),
  box('wallN', 'wall', [0, 1.5, -4], [10, 3, .2]), box('wallS', 'wall', [0, 1.5, 4], [10, 3, .2]),
  box('wallW', 'wall', [-5, 1.5, 0], [8, 3, .2], [0, Math.PI / 2, 0]), box('wallE', 'wall', [5, 1.5, 0], [8, 3, .2], [0, Math.PI / 2, 0]),
  box('counter', 'prop', [0, .5, -3], [1.6, 1, .7]),
];

test('a room walled on all sides is lit from inside: warm lamps over the subject and along the way to it, inside the walls', () => {
  const a = stageAmbience(room, { generation_space: { status: 'applied', focus: 'counter' } });
  assert.equal(a.kind, 'indoor');
  assert.equal(a.lights.length, 3);
  assert.deepEqual([a.lights[0].pos[0], a.lights[0].pos[2]].map(v => +v.toFixed(1)), [0, -3], 'the first lamp is over the subject');
  for (const l of a.lights) { assert.ok(Math.abs(l.pos[0]) <= 4.2 && Math.abs(l.pos[2]) <= 3.2, 'inside the floor'); assert.ok(l.pos[1] > 2 && l.pos[1] <= 3, 'under the wall top'); }
  assert.ok(a.lights[2].pos[2] > a.lights[0].pos[2], 'the later lamps lie toward the entrance side');
  assert.ok(a.backdrop < 1 && a.groundTone < 1);
});

test('an open floor (one wall) is outdoors: no lamps, backdrop untouched', () => {
  const open = room.filter(o => o.id === 'floor' || o.id === 'wallN' || o.id === 'counter');
  const a = stageAmbience(open, null);
  assert.equal(a.kind, 'outdoor'); assert.equal(a.lights.length, 0); assert.equal(a.backdrop, undefined);
});

test('an atmosphere (dusk) lifts the dark ground half outdoors; terrain is always outdoors', () => {
  assert.equal(stageAmbience(room.slice(0, 1), { generation_atmosphere: { mode: 'custom', horizon_color: '#aa5522' } }).groundTone, .75);
  assert.equal(stageAmbience([...room.slice(0, 1), { ...box('__generated_terrain', 'landform', [0, 0, 0], [60, 4, 60]) }], null).kind, 'outdoor');
});

test('the switch turns the finish off, and dimHex scales a colour', () => {
  globalThis.__LEVEL_STUDIO_NO_AMBIENCE__ = true;
  try { assert.equal(stageAmbience(room, null), null); } finally { delete globalThis.__LEVEL_STUDIO_NO_AMBIENCE__; }
  assert.equal(dimHex('#808080', .5), '#404040');
  assert.equal(dimHex('nonsense', .5), 'nonsense');
});
