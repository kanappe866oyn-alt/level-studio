// (2026-12-22, docs chapter 94) the inside of a school: the doorway is open (no window drawn over it), outdoor things
// stay outside the rooms, the corridor between two blocks is walked through, classrooms have a board on a wall without
// windows with desks facing it, the entrance has shoe lockers, 職員室 is beside the entrance
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateDiorama } from '../src/diorama/generate.js';
import { readBlueprint } from '../src/diorama/ai.js';
import { furnishRoom } from '../src/diorama/furnishRooms.js';
import { createRng } from '../src/diorama/rng.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';

const campus = seed => generateDiorama({ text: '学校の中', mode: 'free', seed, blueprint: readBlueprint({ mode: 'free', layout: 'campus' }) });
const partsAt = (r, test) => r.objects.flatMap(o => (o.diorama?.parts || []).map(p => ({ o, p, x: o.pos[0] + p.p[0], y: o.pos[1] + p.p[1], z: o.pos[2] + p.p[2] }))).filter(test);

test('the school entrance has no window (nor the wall under one) across its doorway', () => {
  for (const seed of [2, 3, 7]) {
    const r = campus(seed);
    const door = r.plan.districts.find(d => d.id === 'door').p, z1 = door[2] - 2;
    const across = partsAt(r, ({ x, y, z, p }) => Math.abs(x - door[0]) < 0.9 && Math.abs(z - z1) < 0.5 && y > 0.2 && y < 2.2 && p.s[0] > 1.0 && p.s[2] < 0.3);
    assert.deepEqual(across.map(a => a.o.name), [], `seed ${seed}`);
  }
});

test('outdoor things (flower beds, benches, trees) are never placed inside the building rooms', () => {
  for (const seed of [1, 2, 3]) {
    const r = generateDiorama({ text: '学校の中', mode: 'free', seed });
    const rects = r.plan.floorGraph.rooms.filter(m => m.role !== 'garden').flatMap(m => m.rects);
    const asked = r.objects.filter(o => /（依頼）|（広げた分）/.test(o.name) && !/本棚|木箱|樽/.test(o.name));
    for (const o of asked) assert.ok(!rects.some(([x0, z0, x1, z1]) => o.pos[0] > x0 && o.pos[0] < x1 && o.pos[2] > z0 && o.pos[2] < z1), `${o.name} seed ${seed}`);
  }
});

test('2棟と渡り廊下: the corridor and the block behind are walked into, every room reached on foot', () => {
  const r = campus(2);
  assert.equal(r.plan.variant.comp, 'rows');
  const back = r.plan.floorGraph.rooms.filter(m => (m.floor || 0) === 0 && m.rects.every(q => q[3] <= -13));
  assert.ok(back.length >= 4, 'rooms in the block behind');
  const rows = walkRooms(r);
  assert.deepEqual(rows.filter(x => !x.ok), []);
});

test('a classroom: the board on a wall without windows, desks facing it, also when a door is near the front', () => {
  const OX = -28, OZ = -21, cellBox = (c, r) => [OX + c * 4, OZ + r * 4, OX + c * 4 + 4, OZ + r * 4 + 4];
  const room = { cells: [[5, 1], [5, 0], [6, 1], [6, 0]], kind: 'classroom', role: 'room' };
  for (const door of [[-2, -13], [-6, -13]]) {
    const res = furnishRoom({ room, doors: [door], cellBox, rng: createRng(5), kind: 'classroom', outside: (c, r, dc, dr) => dr === -1 && r === 0 });
    const board = res.items.find(o => o.k === 'board');
    assert.ok(board, 'a board');
    assert.ok(board.z > OZ + 0.6, 'not on the windowed back wall');
    assert.ok(res.items.filter(o => o.k === 'studentdesk').length >= 12, 'a class of desks');
  }
});

test('the school entrance has shoe lockers and 職員室 opens beside it', () => {
  for (const seed of [1, 2, 3]) {
    const r = generateDiorama({ text: '学校の中', mode: 'free', seed });
    const shoes = partsAt(r, ({ o, p }) => o.name === '昇降口の家具' && Math.abs(p.s[0] - 1.8) < 0.01 && Math.abs(p.s[1] - 1.8) < 0.01);
    assert.ok(shoes.length >= 1, `下駄箱 seed ${seed}`);
    const rooms = r.plan.floorGraph.rooms.filter(m => (m.floor || 0) === 0);
    const ent = rooms.find(m => m.role === 'entrance'), office = rooms.find(m => m.name === '職員室');
    const touch = ent.rects.some(a => office.rects.some(b => (Math.abs(a[2] - b[0]) < 0.01 || Math.abs(a[0] - b[2]) < 0.01) && a[1] < b[3] && b[1] < a[3] || (Math.abs(a[3] - b[1]) < 0.01 || Math.abs(a[1] - b[3]) < 0.01) && a[0] < b[2] && b[0] < a[2]));
    assert.ok(touch, `職員室 beside 昇降口 seed ${seed}`);
  }
});
