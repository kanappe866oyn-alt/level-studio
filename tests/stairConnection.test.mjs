import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { planStairConnection, applyStairConnection, removeConnection, normalizeConnectionSpec, connectionFloors } from '../src/core/stairConnection.js';
import { applyGeneratedConnections, roadEndsOf, roadPathsOf, stairsCoveredByConnections } from '../src/core/generatedConnections.js';
import { getBounds, surfaceTop } from '../src/core/spatialGeometry.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { getModeSchemas } from '../src/core/generationSchemas.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { getStairLayout } from '../src/core/assemblySizing.js';

const box = (id, role, pos, size, extra = {}) => ({ id, name: id, role, type: 'box', pos, size, rot: [0, 0, 0], variant: 1, ...extra });
const room = (deckTop = 1.5, extra = []) => validateObjects([box('ground', 'ground', [0, -.5, 0], [40, 1, 40]), box('deck', 'platform', [0, deckTop - .25, -8], [8, .5, 6]), box('spawn', 'spawn', [0, .5, 12]), ...extra]);
const checksOf = plan => Object.fromEntries(plan.checks.map(c => [c.id, c.passed]));

test('a spec is read the same from the AI (snake_case) and from the editor, and bad ones say why', () => {
  assert.deepEqual(normalizeConnectionSpec({ kind: 'stairs', from_id: 'a', to_id: 'b', shape: 'switchback', from_point: [1, 2], landing_depth: 2.5, width: 1.5, side: '+x' }),
    { kind: 'stairs', fromId: 'a', toId: 'b', shape: 'switchback', fromPoint: [1, 2], landingDepth: 2.5, width: 1.5, side: '+x' });
  assert.match(normalizeConnectionSpec({ kind: 'stairs', fromId: 'a', toId: 'a' }).error, /同じ床/);
  assert.match(normalizeConnectionSpec({ kind: 'ramp', fromId: 'a', toId: 'b' }).error, /未対応/);
  assert.match(normalizeConnectionSpec({ kind: 'stairs', fromId: 'a' }).error, /両方/);
});

test('a straight stair is computed from the real floors: its top meets the upper floor, its foot the ground, and it is walked both ways', () => {
  const objects = room(), plan = planStairConnection(objects, { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'auto' });
  assert.equal(plan.ok, true); assert.equal(plan.passed, true);
  const [flight] = plan.parts;
  assert.equal(plan.parts.length, 1); assert.equal(flight.role, 'climb'); assert.equal(flight.size[1], 1.5); assert.ok(Math.abs(flight.size[2] - 2.4) < 0.01);
  assert.ok(Math.abs(flight.pos[1] + flight.size[1] / 2 - 1.5) < 1e-6, 'top = deck top');
  assert.ok(Math.abs(flight.pos[1] - flight.size[1] / 2) < 1e-6, 'foot on the ground');
  assert.equal(plan.summary.side, '+z', 'the edge that faces the spawn is used');
  assert.deepEqual(checksOf(plan), { 'top-height': true, 'foot-height': true, 'step-height': true, width: true, clear: true, 'walk-up': true, 'walk-down': true, inspection: true, direction: true });
  const after = validateObjects([...objects, ...plan.parts]);
  assert.deepEqual(inspectGeneratedNavigation(after).issues, [], 'the stage now has no unreachable floor');
});

test('a folded stair has two flights facing opposite ways and a landing between them at the half height', () => {
  const objects = room(3.5), plan = planStairConnection(objects, { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'switchback' });
  assert.equal(plan.ok, true); assert.equal(plan.passed, true); assert.equal(plan.summary.shapeFulfilled, true);
  const [lower, landing, upper] = plan.parts;
  assert.deepEqual([lower.role, landing.role, upper.role], ['climb', 'platform', 'climb']);
  assert.ok(Math.abs(Math.abs(lower.rot[1] - upper.rot[1]) - Math.PI) < 0.01, 'the flights climb in opposite directions');
  assert.ok(Math.abs(landing.pos[1] + landing.size[1] / 2 - (lower.pos[1] + lower.size[1] / 2)) < 1e-6, 'the lower flight ends at the landing');
  assert.ok(Math.abs(landing.pos[1] + landing.size[1] / 2 - (upper.pos[1] - upper.size[1] / 2)) < 1e-6, 'the upper flight starts at the landing');
  assert.ok(Math.abs(upper.pos[1] + upper.size[1] / 2 - 3.5) < 1e-6);
  assert.ok(landing.size[2] >= 1.2 && landing.size[0] >= 4, 'a landing people can stand and turn on');
  assert.equal(plan.checks.find(c => c.id === 'shape').passed, true);
  assert.equal(plan.summary.flights.length, 2);
});

test('a long flight is folded back by default when there is room, and left straight when the rise is small', () => {
  assert.equal(planStairConnection(room(3.5), { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'auto' }).summary.shape, 'straight', 'nine steps still fit one flight');
  assert.equal(planStairConnection(room(5), { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'auto' }).summary.shape, 'switchback');
  assert.equal(planStairConnection(room(1.5), { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'auto' }).summary.shape, 'straight');
});

test('a person and the AI naming the same floors get the same parts, each walkable', () => {
  const objects = room(3.5), spec = { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'switchback', id: 'conn_1' };
  const manual = applyStairConnection(objects, spec, { normalize: validateObjects, allowFallback: false });
  const viaAi = applyGeneratedConnections(objects, [{ kind: 'stairs', from_id: 'ground', to_id: 'deck', shape: 'switchback', id: 'conn_1' }], { normalize: validateObjects });
  assert.equal(manual.applied, true); assert.equal(viaAi.report[0].status, 'built');
  const strip = list => list.filter(o => o.connection).map(({ id, pos, size, rot }) => ({ id, pos, size, rot }));
  assert.deepEqual(strip(viaAi.objects), strip(manual.objects));
  assert.deepEqual(viaAi.report[0].checks, manual.plan.checks.map(({ id, passed, detail }) => ({ id, passed, detail })), 'the same checks, with the same results');
  for (const result of [manual.objects, viaAi.objects]) assert.deepEqual(inspectGeneratedNavigation(result).issues, []);
});

test('the parts are ordinary editable objects: XYZ, saved JSON, and removal as one set', () => {
  const objects = applyStairConnection(room(3.5), { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'switchback' }, { normalize: validateObjects }).objects;
  const parts = objects.filter(o => o.connection);
  assert.equal(parts.length, 3);
  for (const part of parts) { assert.ok(part.pos.every(Number.isFinite) && part.size.every(v => v > 0) && part.rot.every(Number.isFinite)); assert.equal(part.connection.id, 'conn_1'); }
  const reloaded = validateObjects(JSON.parse(JSON.stringify(objects)));
  assert.deepEqual(reloaded.filter(o => o.connection).map(o => [o.id, o.pos, o.size, o.rot, o.connection]), parts.map(o => [o.id, o.pos, o.size, o.rot, o.connection]), 'a saved and reloaded stage keeps the stair exactly');
  const logs = { participantId: 'User_01', aiGenerateCount: 0, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] };
  const draft = { id: 'd1', savedAt: new Date().toISOString(), ...createDraftSnapshot({ metadata: { game_mode: 'free' }, objects, logs, aiReview: null }, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false }) };
  assert.deepEqual(validateDraft(JSON.parse(JSON.stringify(draft))).project.objects.filter(o => o.connection).map(o => [o.id, o.pos, o.size, o.rot, o.connection]), parts.map(o => [o.id, o.pos, o.size, o.rot, o.connection]), 'the autosave / saved JSON keeps the stair and its set');
  assert.equal(removeConnection(objects, 'conn_1').length, objects.length - 3);
  assert.ok(connectionFloors(objects).every(f => f.id !== 'conn_1_flight1'), 'stairs are not offered as floors to connect');
});

test('what stands where the stair would go is avoided; a request that cannot be met says so', () => {
  const wall = box('wall', 'wall', [0, 1.5, -2.5], [8, 3, 0.4]);
  const blocked = room(1.5, [wall]), side = planStairConnection(blocked, { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'auto' });
  assert.equal(side.ok, true); assert.notEqual(side.summary.side, '+z', 'another edge of the deck is used');
  const forced = planStairConnection(blocked, { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'auto', side: '+z' });
  assert.equal(forced.ok, false); assert.ok(forced.issues.some(t => /ぶつかる/.test(t)), 'the reason is stated');
});

test('a folded stair that does not fit is not silently replaced for a person, and is flagged when the AI path falls back', () => {
  const tight = validateObjects([box('ground', 'ground', [0, -.5, -1], [10, 1, 10]), box('deck', 'platform', [0, 1.25, -8], [8, .5, 4]), box('spawn', 'spawn', [0, .5, 2])]);
  const strict = planStairConnection(tight, { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'switchback' }, { allowFallback: false });
  const lenient = planStairConnection(tight, { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'switchback' });
  if (strict.ok) assert.equal(strict.summary.shape, 'switchback');
  else { assert.equal(lenient.summary.shape, 'straight'); assert.equal(lenient.summary.shapeFulfilled, false); assert.match(lenient.issues[0], /折り返し/); }
});

test('floors that are too close in height need no stair; unknown or unstandable targets are refused with a reason', () => {
  assert.equal(planStairConnection(room(0.2), { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'auto' }).noStairNeeded, true);
  assert.match(planStairConnection(room(), { kind: 'stairs', fromId: 'ground', toId: 'nowhere', shape: 'auto' }).issues[0], /nowhere/);
  const objects = room(1.5, [box('wall', 'wall', [10, 1, 0], [1, 2, 6])]);
  assert.match(planStairConnection(objects, { kind: 'stairs', fromId: 'wall', toId: 'deck', shape: 'auto' }).issues[0], /歩ける床ではありません/);
});

test('on generated terrain: from the end of a road up to a porch on a hill, walked from the road end itself', () => {
  const draft = {
    objects: [box('ground', 'ground', [0, -.5, 0], [64, 1, 64]), box('porch', 'platform', [0, 5.7, -18], [10, .4, 6], { supportId: '__generated_terrain', surfaceY: 5.9 })],
    terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [{ radius: 14, points: [{ x: -32, z: -20, rise: 3.5 }, { x: 0, z: -20, rise: 3.5 }, { x: 32, z: -20, rise: 3.5 }] }],
      pads: [{ x: 0, z: -18, width: 30, depth: 16, height: 3.5 }], paths: [{ width: 3, points: [{ x: 0, z: 24, height: 0 }, { x: 0, z: 6, height: 0.2 }, { x: 0, z: 0, height: 0.4 }] }] },
  };
  const raw = compileTerrainDesign(structuredClone(draft)), objects = validateObjects(assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {}).objects);
  const roadEnds = roadEndsOf(raw.terrainCompilation);
  assert.ok(roadEnds.some(([x, z]) => x === 0 && z === 0));
  for (const shape of ['straight', 'switchback']) {
    const plan = planStairConnection(objects, { kind: 'stairs', fromId: '__generated_terrain', toId: 'porch', shape, fromPoint: [0, 0] }, { roadEnds });
    assert.equal(plan.ok, true, plan.issues.join()); assert.equal(plan.passed, true, JSON.stringify(plan.checks.filter(c => !c.passed)));
    assert.equal(plan.checks.find(c => c.id === 'walk-from-approach').passed, true, 'walked from the road end');
    assert.equal(plan.summary.shape, shape);
    // a straight stair begins where the road ends (the arrival point) and climbs to the porch's edge; a folded one stands at the porch
    const first = plan.parts.find(p => p.role === 'climb'), dir = [Math.sin(first.rot[1]), Math.cos(first.rot[1])], foot = [first.pos[0] - dir[0] * first.size[2] / 2, first.pos[2] - dir[1] * first.size[2] / 2];
    if (shape === 'straight') { assert.ok(Math.hypot(foot[0], foot[1]) < 0.6, 'the foot is at the road end'); assert.ok(Math.abs(plan.summary.rise - 5.5) < 0.1); }
    else assert.equal(plan.summary.rise, 2.4);
  }
  const built = applyGeneratedConnections(objects, [{ kind: 'stairs', from_id: '__generated_terrain', to_id: 'porch', shape: 'switchback', from_point: [0, 0], purpose: '道の終点から玄関のポーチへ' }], { normalize: validateObjects, roadEnds });
  assert.equal(built.report[0].status, 'built'); assert.equal(built.report[0].summary.landing.size[2] >= 1.2, true);
  assert.equal(built.changes[0].kind, 'connectionBuilt');
});

test('a stair the model drew itself beside the upper floor is replaced, not doubled', () => {
  const drawn = box('own_stair', 'climb', [0, .75, -3.8], [2, 1.5, 2.4], { rot: [0, Math.PI, 0] });
  const built = applyGeneratedConnections(room(1.5, [drawn]), [{ kind: 'stairs', from_id: 'ground', to_id: 'deck', shape: 'straight' }], { normalize: validateObjects });
  assert.equal(built.report[0].status, 'built');
  assert.equal(built.objects.filter(o => o.role === 'climb').length, 1);
  assert.deepEqual(built.changes[0].replaced, ['own_stair']);
});

test('an unmet connection is reported and the stage goes on; the AI schema offers connections', () => {
  const built = applyGeneratedConnections(room(), [{ kind: 'stairs', from_id: 'ground', to_id: 'missing', shape: 'auto' }, { kind: 'stairs', from_id: 'ground', to_id: 'deck', shape: 'auto', id: 'a' }], { normalize: validateObjects });
  assert.equal(built.report[0].status, 'unmet'); assert.equal(built.report[1].status, 'built');
  const schema = getModeSchemas('free').fullObjectsSchema;
  assert.ok(schema.properties.connections.items.properties.shape.enum.includes('switchback'));
  assert.ok(!schema.required.includes('connections'));
  const flight = built.objects.find(o => o.id === 'a_flight');
  assert.ok(getBounds(flight) && surfaceTop(flight, 0, -3.8) > 0);
});

test('a hand-drawn stair for floors that connections also join is recognised; one the assembly cannot place is dropped, not an issue', () => {
  const draft = {
    connections: [{ kind: 'stairs', from_id: 'g1', to_id: 'porch', shape: 'switchback' }],
    objects: [box('g1', 'ground', [0, -.5, 0], [40, 1, 40]), box('porch', 'platform', [0, 3.25, -8], [8, .5, 6]), box('c1', 'climb', [0, 1.5, -3], [2, 3, 4], { stairFrom: 'g1', stairTo: 'porch' }),
      box('c2', 'climb', [0, 1.5, -2.5], [2, 3, 4]), box('far', 'climb', [30, 1.5, 30], [2, 3, 4]), box('ladder', 'climb', [0, 1.5, -3], [1, 3, 1], { variant: 2 })],
  };
  assert.deepEqual([...stairsCoveredByConnections(draft)].sort(), ['c1', 'c2']);
  assert.equal(stairsCoveredByConnections({ objects: draft.objects }).size, 0, 'without connections nothing is covered');
  const broken = { ...draft, objects: draft.objects.map(o => o.id === 'c1' ? { ...o, size: [9, 3, 4] } : o) };
  const normalized = validateObjects(broken.objects);
  const plain = assembleGeneration(broken.objects, normalized, { requirements: [] }, {});
  const covered = assembleGeneration(broken.objects, normalized, { requirements: [] }, { coveredStairs: stairsCoveredByConnections(broken) });
  assert.ok(plain.issues.some(t => t.startsWith('c1:')), 'on its own the stair wider than the floor edge is an issue');
  assert.ok(!covered.issues.some(t => t.startsWith('c1:')), 'covered by a connection it is dropped instead');
  assert.ok(covered.changes.some(c => c.kind === 'unusableStairDropped' && c.id === 'c1'));
});

test('a cabin on a hill: the building is the upper end, the stair is a flight of low steps up the slope with a landing half way', () => {
  const draft = {
    objects: [box('ground', 'ground', [0, -.5, 0], [64, 1, 64]), box('hut', 'building', [0, 6.7, -17], [8.9, 6.68, 9.25], { supportId: '__generated_terrain' })],
    terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [], pads: [{ x: 0, z: 16, width: 8, depth: 6, height: 0 }, { x: 0, z: -14, width: 16, depth: 14, height: 4 }], paths: [{ width: 3, points: [{ x: 0, z: 26, height: 0 }, { x: 0, z: 16, height: 0 }] }] },
  };
  const raw = compileTerrainDesign(structuredClone(draft)), objects = validateObjects(assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {}).objects);
  const options = { roadEnds: roadEndsOf(raw.terrainCompilation), roadPaths: roadPathsOf(raw.terrainCompilation) };
  const built = applyStairConnection(objects, { kind: 'stairs', fromId: '__generated_terrain', toId: 'hut', shape: 'auto' }, { normalize: validateObjects, ...options });
  assert.equal(built.applied, true, built.plan.issues.join());
  assert.equal(built.plan.passed, true, JSON.stringify(built.plan.checks.filter(c => !c.passed)));
  const flights = built.objects.filter(o => o.connection?.part === 'flight'), landings = built.objects.filter(o => o.connection?.part === 'landing');
  assert.equal(flights.length, 2); assert.equal(landings.length, 1);
  for (const f of flights) { assert.ok(f.stepRise < 0.3, 'low risers on a gentle slope'); assert.equal(getStairLayout(f.size, f.stepRise).count, built.plan.summary.flights.find(x => x.id === f.id).steps, 'drawn with the planned step count'); }
  const reloaded = validateObjects(JSON.parse(JSON.stringify(built.objects)));
  assert.deepEqual(reloaded.filter(o => o.connection?.part === 'flight').map(o => o.stepRise), flights.map(o => o.stepRise), 'the riser is kept by a save and reload');
  assert.deepEqual(inspectGeneratedNavigation(built.objects).issues, [], 'the generated-stage walking check accepts it');
  const folded = planStairConnection(objects, { kind: 'stairs', fromId: '__generated_terrain', toId: 'hut', shape: 'switchback' }, options);
  assert.equal(folded.ok, true); assert.equal(folded.summary.shapeFulfilled, false); assert.match(folded.issues[0], /折り返し/, 'a folded stair that does not fit says so');
});

test('everything the editor imports from the connection modules exists (a missing export blanks the whole editor)', async () => {
  const root = new URL('../', import.meta.url);
  for (const file of ['src/App.jsx', 'src/components/ConnectionPanel.jsx', 'src/components/SidebarRight.jsx']) {
    const source = fs.readFileSync(new URL(file, root), 'utf8');
    for (const [, names, from] of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']*(?:stairConnection|connectionKinds|generatedConnections)\.js)'/g)) {
      const mod = await import(new URL(from, new URL(file, root)).href);
      for (const name of names.split(',').map(n => n.trim()).filter(Boolean)) assert.equal(typeof mod[name], 'function', `${file} imports ${name} from ${from}`);
    }
  }
});
