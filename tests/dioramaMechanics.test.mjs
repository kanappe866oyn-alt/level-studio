// Ways of playing (2026-11-16, docs chapter 41): vehicles, a treasure to attack and defend, hiding, falling
// chandeliers, ice, many different sections, and the ruined park and grassland worlds. Each is built by code and
// checked by the walker (mechanics.js); all are askOnly, so a request that does not ask never gets them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { THEMES, PICKABLE_THEME_IDS } from '../src/diorama/themes.js';
import { MODULES, RANDOM_MODULE_IDS } from '../src/diorama/plans/course.js';
import { playAsked, fallingWindows } from '../src/diorama/mechanics.js';
import { createDioramaDynamics } from '../src/diorama/dynamics.js';
import { vehicleSpots, rideWorld, RIDE } from '../src/diorama/vehicles.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { PLAY_VALUES } from '../src/diorama/requirements.js';

const clean = r => r.report.checks.every(c => c.ok) && !r.report.repairs.length;
const why = r => r.report.checks.filter(c => !c.ok).map(c => `${c.id}: ${c.detail}`).join(' / ');

test('the new types, worlds and sections are only asked for', () => {
  for (const [mode, id] of [['fps', 'rally'], ['fps', 'heist'], ['free', 'maze'], ['free', 'meadow']]) assert.ok(LAYOUTS[mode][id]?.askOnly, id);
  for (const id of ['ruined_park', 'grassland']) { assert.ok(THEMES[id]?.askOnly, id); assert.ok(!PICKABLE_THEME_IDS.includes(id)); }
  for (const id of ['chandelier', 'ice', 'snowball']) { assert.ok(MODULES[id]?.askOnly, id); assert.ok(!RANDOM_MODULE_IDS.includes(id)); }
  for (let seed = 1; seed <= 10; seed++) for (const mode of ['free', 'fps', 'athletic']) {
    const r = generateDiorama({ text: '', mode, seed });
    assert.ok(!['rally', 'heist', 'maze', 'meadow'].includes(r.report.layout), `${mode} ${seed}: ${r.report.layout}`);
    assert.ok(!(r.report.course?.modules || []).some(m => MODULES[m].askOnly), `${mode} ${seed}`);
    assert.equal(r.report.mechanics, undefined);
  }
  for (const v of ['vehicle', 'defend', 'hide', 'variety', 'chandelier', 'ice', 'snowball']) assert.ok(PLAY_VALUES.includes(v), v);
});

test('reading the ways of playing from plain words and from the AI requirements', () => {
  assert.deepEqual(playAsked({ text: 'バギーに乗って砂丘を走りながら撃ち合う' }), ['vehicle']);
  assert.deepEqual(playAsked({ text: '宝を守る側と奪う側に分かれて戦う' }), ['defend']);
  assert.deepEqual(playAsked({ text: '生け垣の迷路でかくれんぼ' }), ['hide']);
  assert.deepEqual(playAsked({ text: 'いろんな仕掛けが次々に出てくるコース' }), ['variety']);
  assert.deepEqual(playAsked({ text: '森の隠れ里を散策する' }), []);
  assert.deepEqual(playAsked({ text: '広い砂漠', blueprint: { requirements: [{ kind: 'play', value: 'vehicle', quote: '車' }] } }), ['vehicle']);
});

test('vehicles: buggies by both spawns, and they drive round both bases and the centre on any two roads', () => {
  for (const seed of [1, 2, 3]) {
    const r = generateDiorama({ text: 'バギーに乗って砂丘を走りながら撃ち合うチーム戦', seed });
    assert.equal(r.report.layout, 'rally');
    assert.ok(clean(r), why(r));
    assert.ok(r.report.mechanics.vehicle.ok);
    assert.equal(vehicleSpots(r.objects).length, 4);
  }
});

test('riding keeps to flat ground: a half-metre step that a walker takes stops a car', () => {
  const world = createSpatialWorld([
    { id: 'g', type: 'box', role: 'platform', pos: [0, -0.5, 0], size: [20, 1, 20], rot: [0, 0, 0] },
    { id: 's', type: 'box', role: 'platform', pos: [3, 0.25, 0], size: [2, 0.5, 4], rot: [0, 0, 0] },
  ]);
  assert.equal(world.floor(3, 0, 0), 0.5);
  const car = rideWorld(world);
  assert.ok(car.floor(3, 0, 0) < 0.5);
  assert.ok(RIDE.step < 0.5);
});

test('attack and defend: a treasure room with four ways in, the defenders nearer, a way out with any door shut', () => {
  for (const seed of [1, 2, 3]) {
    const r = generateDiorama({ text: '金庫の宝物を盗む側と守る側に分かれて戦う', seed });
    assert.equal(r.report.layout, 'heist');
    assert.ok(clean(r), why(r));
    assert.ok(r.report.mechanics.defend.ok);
    assert.ok(r.objects.some(o => (o.diorama?.tags || []).includes('treasure')));
  }
});

test('hiding: the hedge maze, rooms with screens, and an outdoor shooter with booths all pass the hiding check', () => {
  for (const [text, layout] of [['生け垣の迷路でかくれんぼして遊びたい', 'maze'], ['暗い屋敷で、物陰に隠れながら不意打ちし合う撃ち合い', 'indoor']]) for (const seed of [1, 2]) {
    const r = generateDiorama({ text, seed });
    assert.equal(r.report.layout, layout);
    assert.ok(clean(r), `${text} ${seed}: ${why(r)}`);
    assert.ok(r.report.mechanics.hide.ok);
  }
  const out = generateDiorama({ text: '夜の街で隠れながら撃ち合う', layout: 'threelane' });
  assert.ok(clean(out), why(out));
  assert.ok(out.report.hideouts?.[0]?.placed > 0);
});

test('falling chandeliers hang up more than half the time, on a course and in the rooms', () => {
  for (const req of [{ text: 'シャンデリアが落ちてくるのをよけるアスレチック' }, { text: '幽霊屋敷の部屋を家具を足場に進む。落ちてくるシャンデリアをよける', layout: 'rooms', themeId: 'haunted' }]) {
    const r = generateDiorama(req);
    assert.ok(clean(r), why(r));
    assert.ok(r.report.mechanics.chandelier.ok);
    const w = fallingWindows(r.objects);
    assert.ok(w.length >= 2 && w.every(x => x.open >= 0.5), JSON.stringify(w));
  }
});

test('ice: the slide check passes and in play a player keeps sliding after letting go of the keys', () => {
  const r = generateDiorama({ text: 'つるつる滑る氷の床を渡っていくコース' });
  assert.ok(clean(r), why(r));
  assert.ok(r.report.mechanics.ice.ok);
  const ice = r.objects.flatMap(o => (o.diorama?.colliders || []).filter(c => c.slip).map(c => ({ o, c })))[0];
  // start at one end of the slab and walk along it (its long side is its own x), then let go of the keys
  const a = (ice.o.rot?.[1] || 0) + (ice.c.ry || 0), ux = Math.cos(a), uz = -Math.sin(a);
  const cx = ice.o.pos[0] + ice.c.p[0], cz = ice.o.pos[2] + ice.c.p[2], y0 = ice.o.pos[1] + ice.c.p[1] + ice.c.s[1] / 2;
  const dyn = createDioramaDynamics(r.objects);
  dyn.update(0);
  let s = { x: cx - ux * 2.2, y: y0, z: cz - uz * 2.2, vy: 0 };
  const dt = 1 / 60;
  for (let i = 0; i < 20; i++) s = dyn.act({ ...s, x: s.x + ux * 0.08, z: s.z + uz * 0.08 }, dt, i * dt);
  assert.ok(s.onIce);
  const before = [s.x, s.z];
  for (let i = 20; i < 40; i++) s = dyn.act({ ...s }, dt, i * dt);
  const slid = Math.hypot(s.x - before[0], s.z - before[1]);
  assert.ok(slid > 0.25, `slid ${slid}`);
});

test('many different sections: at least ten kinds, never the same twice in a row', () => {
  const r = generateDiorama({ text: 'いろんな仕掛けが次々に出てくるアスレチック' });
  assert.ok(clean(r), why(r));
  assert.ok(r.report.mechanics.variety.ok);
  const m = r.report.course.modules;
  assert.ok(new Set(m).size >= 10);
  for (let i = 1; i < m.length; i++) assert.notEqual(m[i], m[i - 1]);
});

test('the ruined amusement park and the grassland', () => {
  const ruined = generateDiorama({ text: '誰もいなくなった、さびれた遊園地を歩いてみたい' });
  assert.equal(ruined.report.themeId, 'ruined_park');
  assert.ok(clean(ruined), why(ruined));
  assert.equal(generateDiorama({ text: '遊園地を散歩する' }).report.themeId, 'amusement_park');
  const grass = generateDiorama({ text: 'どこまでも続く草原をのんびり歩く' });
  assert.equal(grass.report.themeId, 'grassland');
  assert.equal(grass.report.layout, 'meadow');
  assert.ok(clean(grass), why(grass));
  assert.ok(grass.objects.some(o => (o.diorama?.tags || []).includes('grassland')));
});

test('the fidelity judge: a way of playing the stage carries and checks is met', () => {
  const r = generateDiorama({ text: '広大な砂漠で、車で走り回りながら撃ち合えるマップ', blueprint: { mode: 'fps', requirements: [{ kind: 'play', value: 'vehicle', quote: '車で走り回りながら', match: 'same' }] } });
  const item = r.report.fidelity.items.find(i => i.kind === 'play');
  assert.equal(item.status, 'met', item.reason);
});

test('an AI play item that is only the mode itself is left out; one naming more than the mode is kept', async () => {
  const { requirementsFor, isModeItself } = await import('../src/diorama/fidelity.js');
  const none = quote => ({ kind: 'play', value: 'none', quote });
  for (const q of ['チーム戦', '飛び移る', 'ゆっくり歩ける', 'すぐ敵に出会える']) assert.ok(isModeItself(none(q)), q);
  for (const q of ['車で走り回りながら撃ち合える', '隠れながら撃ち合う', '滑りながら進む', '動く家具']) assert.ok(!isModeItself(none(q)), q);
  const got = requirementsFor({ text:'チーム戦、動く家具、車', blueprint: { requirements: [none('チーム戦'), none('動く家具'), { kind: 'play', value: 'vehicle', quote: '車' }] } });
  assert.deepEqual(got.list.map(r => r.quote), ['動く家具', '車']);
  assert.deepEqual(got.modeItself, ['チーム戦']);
});

test('(2026-11-17) the mode named as a place or thing is left out; the town types are a village and the volcano world a volcano', async () => {
  const { isModeItself } = await import('../src/diorama/fidelity.js');
  const { stageTags } = await import('../src/diorama/tags.js');
  assert.ok(isModeItself({ kind: 'object', value: 'none', quote: '障害物' }));
  assert.ok(isModeItself({ kind: 'play', value: 'none', quote: 'スナイパーが活躍できる' }));
  assert.ok(!isModeItself({ kind: 'object', value: 'none', quote: '地球' }));
  assert.ok(!isModeItself({ kind: 'place', value: 'none', quote: '火山' }));
  const town = generateDiorama({ text: 'ゆっくり歩ける、花畑と風車の村', mode: 'free', layout: 'hill' });
  assert.ok(stageTags(town.objects, town.report.layout).has('village'));
  const lava = generateDiorama({ text: '溶岩が流れる火山を、岩から岩へ跳んで渡る', themeId: 'volcano_forge' });
  assert.ok(stageTags(lava.objects, lava.report.layout).has('volcano'));
});
