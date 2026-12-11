import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { interpretRequest } from '../src/diorama/interpret.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { routeFallSpots } from '../src/diorama/validate.js';
import { flowStateObjects } from '../src/diorama/flow.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';
import { walkFlow } from '../tools/flow_walk.mjs';

const readings = JSON.parse(fs.readFileSync(new URL('./fixtures/ai-readings73.json', import.meta.url), 'utf8'));
const request = (id, seed, ai = true) => { const a = readings.find(x => x.id === id); return { text: a.text, mode: 'auto', seed, ...(ai ? { blueprint: a.blueprint } : {}) }; };
const passes = r => assert.deepEqual(r.report.checks.filter(c => !c.ok), [], `${r.report.title} seed ${r.report.seed}`);
const allRooms = r => {
  const open = new Set(r.objects.flatMap(o => o.diorama?.flow?.id ? [o.diorama.flow.id] : []));
  assert.deepEqual(walkRooms({ ...r, objects: flowStateObjects(r.objects, { open, doors: true, bridges: false }) }).filter(x => !x.ok), [], `seed ${r.report.seed}`);
};
const box = (id, pos, size, role = 'platform') => ({ id, type: 'box', role, pos, size, rot: [0, 0, 0] });

test('landing on a tread does not depend on clearance from its side rail, at 30 offsets', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const x = seed / 10;
    const w = createSpatialWorld([box('tread', [x, -0.15, 0], [2, 0.3, 4]), box('rail', [x - 1.2, 1, 0], [0.3, 2, 4], 'wall')]);
    let s = { x: x - 0.9, y: 0.5, z: 0, vy: 0 };
    for (let i = 0; i < 120; i++) s = advanceWalker(w, s, 0, 0, 1 / 60);
    assert.equal(s.y, 0);
  }
});

test('moving edge inspection detects the old side-wall floor rejection', () => {
  const w = createSpatialWorld([box('floor', [0, -0.15, 0], [4, .3, 4]), box('rail', [-1.2, 1, 0], [.3, 2, 4], 'wall')]);
  const bad = { ...w, support: undefined, ledge: undefined };
  const paths = [[{ x: -.9, z: 0, h: .5 }, { x: -.9, z: -.5, h: 0 }, { x: -.9, z: -1, h: 0 }]];
  assert.ok(routeFallSpots(bad, paths).fell.length > 0);
  assert.equal(routeFallSpots(w, paths).fell.length, 0);
});

test('lakeside village: 40 seeds and all four placements retain the cycle and every walked area', () => {
  for (let seed = 1; seed <= 40; seed++) for (let vary = 0; vary <= 3; vary++) {
    const r = generateDiorama({ text: '湖のほとりの小さな村を散歩する', mode: 'free', seed, vary });
    passes(r); allRooms(r);
  }
});

test('saved island AI: high slopes never overlap the port, 30 seeds', () => {
  for (let seed = 1; seed <= 30; seed++) { const r = generateDiorama(request('F02', seed)); passes(r); allRooms(r); }
});

test('saved AI preserves school rooms and real basement floors, 30 seeds each', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const basement = generateDiorama(request('F09', seed)); passes(basement);
    assert.equal(basement.report.metrics.basement, 1, `seed ${seed}`); allRooms(basement);
    const school = generateDiorama(request('F07', seed)); passes(school);
    assert.equal(school.report.layout, 'campus');
    assert.ok(school.plan.floorGraph.rooms.some(r => r.kind === 'classroom')); allRooms(school);
  }
});

test('AI skeleton and defence words keep the explicit FPS sites, control hill and sniper field, 30 seeds', () => {
  for (let seed = 1; seed <= 30; seed++) for (const [id, layout] of [['P03', 'bomb2'], ['P04', 'bomb3'], ['P05', 'control'], ['P06', 'sniper']]) {
    const r = generateDiorama(request(id, seed)); passes(r); assert.equal(r.report.layout, layout); allRooms(r);
    if (id === 'P03' || id === 'P04') {
      assert.equal(r.report.tactical.sites.length, id === 'P03' ? 2 : 3);
      assert.ok(r.report.fidelity.items.filter(q => q.value === 'defend').every(q => q.status === 'met'));
    }
  }
});

test('tower interior stays a free walk with a reachable roof, AI and local, 30 seeds', () => {
  for (let seed = 1; seed <= 30; seed++) for (const ai of [false, true]) {
    const r = generateDiorama(request('F08', seed, ai)); passes(r);
    assert.equal(r.report.mode, 'free'); assert.ok(r.report.metrics.roofDeck); allRooms(r);
    assert.ok(r.report.fidelity.items.filter(q => q.value === 'tower').every(q => q.status === 'met'));
    assert.ok(!r.report.flow?.kinds.includes('topdown'));
  }
});

test('castle key to basement: real walking through opened doors, 30 seeds', async () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = generateDiorama(request('F06', seed)); passes(r);
    assert.equal(r.report.metrics.basement, 2);
    assert.ok(r.report.flow?.steps.some(s => s.kind === 'key'));
    assert.ok(r.report.fidelity.items.every(q => q.status === 'met'), `key reflection seed ${seed}`);
    assert.ok((await walkFlow(r)).ok, `seed ${seed}`);
  }
});

test('small AI and local houses always install the requested key and door, 30 seeds each',async()=>{
  for(let seed=1;seed<=30;seed++)for(const ai of [true,false]){
    const r=generateDiorama(request('F04',seed,ai));passes(r);
    assert.ok(r.report.flow?.steps.some(s=>s.kind==='key'),`${seed} ${ai}`);
    assert.ok(r.report.fidelity.items.filter(q=>q.quote==='鍵'||q.quote==='扉').every(q=>q.kind==='flow'&&q.status==='met'));
    assert.ok((await walkFlow(r)).ok,`${seed} ${ai}`);
  }
});

test('cave shortcut switch lies within the actual far chamber and works, 40 seeds', async () => {
  for (let seed = 1; seed <= 40; seed++) {
    const r = generateDiorama({ text: '洞窟を探検して、奥まで行くと近道が開く', mode: 'free', seed }); passes(r);
    const step = r.plan.flow?.steps.find(s => s.kind === 'shortcut'); assert.ok(step, `seed ${seed}: no shortcut`);
    const far = r.plan.districts.find(d => /^奥/.test(d.name));
    assert.ok(Math.hypot(...step.opener.p.map((v, i) => v - far.p[i])) <= 6, `seed ${seed}: switch outside chamber`);
    assert.ok((await walkFlow(r)).ok, `seed ${seed}: flow walk`);
  }
});

test('switch bridges on islands have clear landings and are walked in both states, 30 seeds', async () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = generateDiorama(request('F12', seed)); passes(r);
    assert.ok(r.plan.flow?.steps.some(s => s.bridge), `seed ${seed}: bridge missing`);
    assert.ok((await walkFlow(r)).ok, `seed ${seed}`);
  }
});

test('headlines remove ordering words; hospital underground is inside; lava escape survives fallback', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = generateDiorama({ text: '最初に学校の中を歩く', mode: 'free', seed }); passes(r);
    assert.ok(!/最初|まず/.test(r.report.title));
    assert.equal(interpretRequest('病院の地下を探検する', { seed }).layout, 'mansion');
    assert.equal(interpretRequest(readings.find(x => x.id === 'A03').text, { seed }).mode, 'athletic');
  }
});

test('fidelity recognises installed flows and actual basement floors, and reports missing flows honestly', () => {
  for (const id of ['F04', 'F05', 'F06', 'F09', 'F10', 'P01']) {
    const r = generateDiorama(request(id, 1)); passes(r);
    const items = r.report.fidelity.items.filter(q => ['flow', 'vertical'].includes(q.kind));
    assert.ok(items.length); assert.ok(items.every(q => q.status === 'met'), `${id}: ${JSON.stringify(items)}`);
  }
});

test('tower return is built and walked from the summit back to the start, 30 seeds', () => {
  for(let seed=1;seed<=30;seed++)for(const ai of [true,false]){
    const r=generateDiorama(request('A04',seed,ai));passes(r);
    assert.equal(r.report.course.escape,null,`unasked lava ${seed} ${ai}`);
    const step=r.plan.flow?.steps.find(s=>s.kind==='topdown');assert.ok(step,`seed ${seed}: missing return`);
    const objects=flowStateObjects(r.objects,{open:new Set([`${step.id}:switch`,`${step.id}:bridge`]),doors:true,bridges:true});
    assert.deepEqual(walkRooms({objects,report:{playStart:step.bridge.a},plan:{districts:[{name:'return',p:r.report.playStart}]}},{downhill:true}).filter(x=>!x.ok),[],`seed ${seed}`);
  }
});
