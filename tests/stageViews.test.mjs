import { fixture, hasFixture } from './support/fixtures.mjs';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { overviewView, walkingViews, matchingPlayDirection, eyeLevelView } from '../src/core/stageViews.js';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { createSpatialWorld, getBounds } from '../src/core/spatialGeometry.js';
import { PLAYER_EYE_HEIGHT } from '../src/core/worldScale.js';
import { spatialOverviewView } from '../src/core/stageViews.js';
import { readFileSync } from 'node:fs';
import { presentationViews } from '../src/core/stagePresentation.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';

// (2026-12-10, docs chapter 71) skipped when the saved stages are missing: the saved stage came from the real AI (Gemini) and was lost with output/ on 2026-12-09; it cannot be made again without calling the AI
const SPACE_SAVED = ['park', 'market'].every(s => existsSync(new URL(`../deliverables/2026-11-10-space/projects/${s}-after.json`, import.meta.url)));
test('saved park and market previews find a real subject and a safe view with a clear sightline', { skip: SPACE_SAVED ? false : 'deliverables/2026-11-10-space is missing: the saved stage came from the real AI (Gemini) and was lost with output/ on 2026-12-09; it cannot be made again without calling the AI' }, () => {
  for (const [scene, focusId] of [['park', 'f1'], ['market', 'tb1']]) {
    const project = JSON.parse(readFileSync(new URL(`../deliverables/2026-11-10-space/projects/${scene}-after.json`, import.meta.url), 'utf8'));
    const { objects } = project, before = structuredClone(objects);
    const space = project.metadata.design_rationale.generation_space;
    const world = createSpatialWorld(objects);
    const views = presentationViews(objects, space);
    assert.deepEqual(views.map(v => v.kind), ['entry', 'feature']);
    for (const view of views) {
      const [x, y, z] = view.feet;
      assert.equal(view.focusId, focusId);
      assert.equal(world.floor(x, z, y), y);
      assert.ok(!world.blocked(x, z, y));
      assert.ok(!world.parts.some(o => o.id !== focusId && segmentHitsBox(view.position, view.target, o)));
    }
    assert.deepEqual(objects, before);
    assert.deepEqual(presentationViews(objects.filter(o => o.id !== space.focus), space), []);
  }
});

test('flat generated scenes offer a safe eye-level view and a matching play direction without modifying the project', { skip: ['space', 'lounge'].every(n => hasFixture(`output/ground-fit/${n}.project.json`)) ? false : 'output/ground-fit is missing: the saved stage came from the real AI (Gemini) and was lost with output/ on 2026-12-09; it cannot be made again without calling the AI' }, () => {
  for (const name of ['space', 'lounge']) {
    const { objects } = JSON.parse(readFileSync(fixture(`output/ground-fit/${name}.project.json`), 'utf8'));
    const before = structuredClone(objects), world = createSpatialWorld(objects);
    for (const requested of [[0, 0, 0], [-100, 0, -100], objects.find(o => o.role === 'prop').pos]) {
      const view = eyeLevelView(objects, requested);
      assert.ok(view, name);
      const [x, y, z] = view.feet;
      assert.equal(world.floor(x, z, y), y);
      assert.equal(world.blocked(x, z, y), false);
      assert.equal(world.dangerous(x, z, y), false);
      assert.equal(view.position[1] - y, PLAYER_EYE_HEIGHT);
      assert.ok(view.target[1] <= view.position[1]);
      assert.ok(Math.atan2(view.position[1] - view.target[1], Math.hypot(view.target[0] - x, view.target[2] - z)) <= Math.PI / 12 + 1e-8);
      assert.ok(Math.hypot(view.target[0] - x, view.target[2] - z) > .5);
      assert.deepEqual(matchingPlayDirection([view], view.feet), view.target);
    }
    assert.deepEqual(objects, before);
  }
});

test('eye-level inspection is unavailable without safe support and works on displaced upper floors', () => {
  assert.equal(eyeLevelView([]), null);
  const floor = { id: 'floor', role: 'platform', type: 'box', pos: [40, 5, -30], size: [8, .2, 8], rot: [0, .7, 0] };
  const view = eyeLevelView([floor], [40, 5.1, -30]);
  assert.deepEqual(view.feet, [40, 5.1, -30]);
  assert.equal(view.position[1], 5.1 + PLAYER_EYE_HEIGHT);
  assert.equal(eyeLevelView([{ ...floor, role: 'prop' }]), null);
  const wall = { id: 'solid', role: 'wall', type: 'box', pos: [40, 6.5, -30], size: [20, 3, 20], rot: [0, 0, 0] };
  assert.equal(eyeLevelView([floor, wall], [40, 5.1, -30]), null);
});

test('balanced generic overviews centre projected geometry and keep every corner visible in different aspect ratios', () => {
  const objects = [{ id: 'g', role: 'ground', type: 'box', pos: [0, -.5, 0], size: [48, 1, 48], rot: [0, 0, 0] },
    { id: 'raised', role: 'wall', type: 'box', pos: [-14, 8, 10], size: [7, 16, 9], rot: [0, .4, 0] }];
  for (const scene of [[objects[0]], objects]) for (const aspect of [.6, 1, 2.4]) {
    const view = overviewView(scene, 50, aspect, { balance: true }), camera = new PerspectiveCamera(50, aspect, .1, 2000);
    camera.position.set(...view.position); camera.lookAt(new Vector3(...view.target)); camera.updateMatrixWorld();
    const points = scene.flatMap(o => { const b = getBounds(o); return [b.minX, b.maxX].flatMap(x => [b.minZ, b.maxZ].flatMap(z => [-1, 1].map(sign => new Vector3(x, o.pos[1] + sign * o.size[1] / 2, z).project(camera)))); });
    for (const p of points) assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1);
    for (const axis of ['x', 'y']) assert.ok(Math.abs(Math.min(...points.map(p => p[axis])) + Math.max(...points.map(p => p[axis]))) < .001);
  }
});

test('overview contains stage corners at wide and narrow canvas aspect ratios', () => {
  const stage = buildNature({ ...DEFAULT_NATURE_PLAN, width: 80, depth: 80 });
  for (const aspect of [0.6, 1, 2.4]) {
    const view = overviewView(stage.objects, 50, aspect), camera = new PerspectiveCamera(50, aspect, 0.1, 2000);
    camera.position.set(...view.position); camera.lookAt(new Vector3(...view.target)); camera.updateMatrixWorld();
    for (const o of stage.objects) {
      const b = getBounds(o);
      for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) for (const y of [o.pos[1] - o.size[1] / 2, o.pos[1] + o.size[1] / 2]) {
        const point = new Vector3(x, y, z).project(camera);
        assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1);
      }
    }
  }
  assert.equal(overviewView([]), null);
});

test('walking viewpoints use supported eye height and face the actual next connection', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), world = createSpatialWorld(stage.objects), views = walkingViews(stage.objects);
  assert.deepEqual(views.map(v => v.kind), ['entry', 'rest', 'vista']);
  for (const view of views) {
    assert.ok(Math.abs(view.position[1] - view.feet[1] - PLAYER_EYE_HEIGHT) < 1e-6);
    assert.equal(world.floor(view.feet[0], view.feet[2], view.feet[1]), view.feet[1]);
    assert.equal(world.dangerous(...[view.feet[0], view.feet[2], view.feet[1]]), false);
    const role = view.kind === 'rest' ? 'climb' : 'bridge';
    assert.ok(stage.objects.some(o => o.role === role && o.pos[0] === view.target[0] && o.pos[2] === view.target[2]));
    assert.strictEqual(matchingPlayDirection(views, view.feet), view.target);
  }
  assert.equal(matchingPlayDirection(views, [99, 0, 99]), undefined);
});

test('deleted or unsupported destinations are unavailable and views do not mutate scene geometry', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), before = structuredClone(stage.objects);
  walkingViews(stage.objects); overviewView(stage.objects);
  assert.deepEqual(stage.objects, before);
  assert.equal(walkingViews(stage.objects.filter(o => o.role !== 'goal')).some(v => v.kind === 'vista'), false);
  const floating = stage.objects.map(o => o.role === 'spawn' ? { ...o, pos: [o.pos[0], o.pos[1] + 5, o.pos[2]] } : o);
  assert.equal(walkingViews(floating).some(v => v.kind === 'entry'), false);
});

test('spatial overview fits playable and manually added geometry without framing distant decoration', () => {
  const { objects } = JSON.parse(readFileSync(fixture('output/spatial-map-wayfinding-finish.json'), 'utf8'));
  const before = structuredClone(objects);
  const manual = { id: 'manual-platform', role: 'bridge', type: 'box', pos: [45, 0, 0], size: [8, 0.3, 8], rot: [0, 0, 0] };
  for (const scene of [objects, [...objects, manual]]) for (const aspect of [0.6, 1, 2.4]) {
    const view = spatialOverviewView(scene, 50, aspect), camera = new PerspectiveCamera(50, aspect, 0.1, 2000);
    camera.position.set(...view.position); camera.lookAt(new Vector3(...view.target)); camera.updateMatrixWorld();
    for (const o of scene.filter(o => !['sp_ground', 'sp_void'].includes(o.id) && !['backdrop', 'support'].includes(o.spatialAppearance?.category))) {
      const b = getBounds(o);
      for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) for (const y of [o.pos[1] - o.size[1] / 2, o.pos[1] + o.size[1] / 2]) {
        const point = new Vector3(x, y, z).project(camera);
        assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1, o.id);
      }
    }
  }
  const normal = overviewView(objects), focused = spatialOverviewView(objects);
  const distance = v => Math.hypot(...v.position.map((p, i) => p - v.target[i]));
  assert.ok(distance(focused) < distance(normal) * 0.8);
  assert.deepEqual(objects, before);
  assert.equal(spatialOverviewView([]), null);
  const foundation = objects.filter(o => o.id === 'sp_ground');
  assert.deepEqual(spatialOverviewView(foundation), overviewView(foundation));
});

test('overview looks into a three-walled room through its opening and keeps the default corner without walls', () => {
  const box = (id, role, pos, size) => ({ id, role, type: 'box', pos, size, rot: [0, 0, 0] });
  const floor = box('g', 'ground', [0, -0.05, 0], [10, 0.1, 10]);
  const room = [floor, box('n', 'wall', [0, 1.5, -5], [10, 3, 0.2]), box('w', 'wall', [-5, 1.5, 0], [0.2, 3, 10]), box('e', 'wall', [5, 1.5, 0], [0.2, 3, 10])];
  const open = overviewView(room, 50, 16 / 9), plain = overviewView([floor, box('p', 'prop', [0, 0.5, 0], [1, 1, 1])], 50, 16 / 9);
  // Opening faces +Z: the camera sits on the +Z axis side, centred on X, instead of behind the east wall.
  assert.ok(open.position[2] > open.target[2] && Math.abs(open.position[0] - open.target[0]) < 1e-6);
  assert.ok(plain.position[0] > plain.target[0] && plain.position[2] > plain.target[2]);
});
