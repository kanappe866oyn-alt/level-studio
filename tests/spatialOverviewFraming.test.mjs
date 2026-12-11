import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { overviewView, spatialOverviewView, spatialWalkingViews, isSpatialLandscapeDecoration } from '../src/core/stageViews.js';
import { getBounds } from '../src/core/spatialGeometry.js';

const { objects } = JSON.parse(readFileSync(fixture('output/building-variation-browser.json')));
const primary = objects.filter(o => !['sp_ground', 'sp_void', 'sp_terrain_surround'].includes(o.id) && !['backdrop', 'support', 'foundation'].includes(o.spatialAppearance?.category));
function projection(scene, view, fov, aspect) {
  const camera = new PerspectiveCamera(fov, aspect, 0.1, 10000);
  camera.position.set(...view.position); camera.lookAt(new Vector3(...view.target)); camera.updateMatrixWorld();
  const points = [];
  for (const o of scene) {
    const b = getBounds(o);
    for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) for (const y of [o.pos[1] - o.size[1] / 2, o.pos[1] + o.size[1] / 2]) points.push(new Vector3(x, y, z).project(camera));
  }
  return { minX: Math.min(...points.map(p => p.x)), maxX: Math.max(...points.map(p => p.x)), minY: Math.min(...points.map(p => p.y)), maxY: Math.max(...points.map(p => p.y)), points };
}

test('current landscape families frame their playable streets rather than distant decorative mountains and groves', () => {
  const rows = [];
  for (const seed of [0, 1, 2, 8]) {
    const { objects } = JSON.parse(readFileSync(fixture(`output/street-trees-finished-${seed}.json`)));
    const before = structuredClone(objects);
    const oldPrimary = objects.filter(o => !['sp_ground', 'sp_void', 'sp_terrain_surround'].includes(o.id) && !['backdrop', 'support', 'foundation'].includes(o.spatialAppearance?.category));
    const streets = oldPrimary.filter(o => !isSpatialLandscapeDecoration(o));
    assert.ok(streets.some(o => o.role === 'building'));
    for (const aspect of [0.5, 1, 1280 / 608, 3.2]) {
      const current = spatialOverviewView(objects, 50, aspect), framed = projection(streets, current, 50, aspect);
      assert.ok(framed.points.every(p => Math.abs(p.x) <= 0.901 && Math.abs(p.y) <= 0.901 && Math.abs(p.z) < 1));
      const distant = objects.map(o => isSpatialLandscapeDecoration(o) ? { ...o, pos: [o.pos[0] * 100, o.pos[1], o.pos[2] * 100] } : o);
      assert.deepEqual(spatialOverviewView(distant, 50, aspect), current);
    }
    const aspect = 1280 / 608, old = projection(streets, overviewView(oldPrimary, 50, aspect, { balance: true }), 50, aspect);
    const next = projection(streets, spatialOverviewView(objects, 50, aspect), 50, aspect);
    const widthGain = (next.maxX - next.minX) / (old.maxX - old.minX);
    assert.ok(widthGain > 1.15, `seed ${seed}: ${widthGain}`);
    assert.deepEqual(objects, before);
    rows.push({ seed, widthGain, backgroundObjects: objects.filter(isSpatialLandscapeDecoration).length });
  }
  // A user's manually placed tree and rock remain part of the visible scene.
  assert.equal(isSpatialLandscapeDecoration({ id: 'manual-tree', role: 'tree', variant: 4 }), false);
  assert.equal(isSpatialLandscapeDecoration({ id: 'sp_outer_garden_custom', role: 'tree', variant: 4, customModelUrl: 'blob:edited' }), false);
  console.log('Current framing:', JSON.stringify(rows));
});

test('primary terrain, native models and manual geometry fit centred projections with margins across fifteen lens and canvas combinations', () => {
  const before = structuredClone(objects);
  for (const fov of [35, 50, 75]) for (const aspect of [0.45, 0.6, 1, 1280 / 608, 3.2]) {
    const view = spatialOverviewView(objects, fov, aspect), p = projection(primary, view, fov, aspect);
    assert.ok(p.points.every(p => Math.abs(p.x) <= 0.901 && Math.abs(p.y) <= 0.901 && Math.abs(p.z) < 1));
    assert.ok(Math.abs(p.minX + p.maxX) < 1e-6); assert.ok(Math.abs(p.minY + p.maxY) < 1e-6);
    assert.ok(view.target[1] >= 0 && view.target[1] < 20, 'orbit pivot stays at a useful stage height');
  }
  assert.deepEqual(objects, before);
});

test('generated landscape cannot shrink the framing, while a distant manual landform remains in frame and fallback views stay usable', () => {
  const normal = spatialOverviewView(objects, 50, 2);
  const enlarged = objects.map(o => o.id === 'sp_terrain_surround' ? { ...o, pos: [1000, -200, 1000], size: [10000, 1000, 10000] } : o);
  assert.deepEqual(spatialOverviewView(enlarged, 50, 2), normal);
  const manual = { id: 'manual_land', role: 'landform', pos: [180, 20, -120], size: [20, 4, 20], rot: [0, Math.PI / 4, 0] };
  const scene = [...objects, manual], view = spatialOverviewView(scene, 50, 0.6);
  assert.ok(projection([...primary, manual], view, 50, 0.6).points.every(p => Math.abs(p.x) <= 0.901 && Math.abs(p.y) <= 0.901));
  assert.equal(spatialOverviewView([]), null);
  const background = objects.filter(o => o.id === 'sp_terrain_surround');
  assert.deepEqual(spatialOverviewView(background), overviewView(background));
});

test('the saved ten-house stage uses more screen area than its old foundation-inclusive framing', () => {
  const aspect = 1280 / 608;
  const previous = overviewView(objects.filter(o => !['sp_ground', 'sp_void'].includes(o.id) && !['backdrop', 'support', 'foundation'].includes(o.spatialAppearance?.category)), 50, aspect);
  const old = projection(primary, previous, 50, aspect), next = projection(primary, spatialOverviewView(objects, 50, aspect), 50, aspect);
  assert.ok(next.maxX - next.minX > (old.maxX - old.minX) * 1.3);
  assert.ok(next.maxY - next.minY > (old.maxY - old.minY) * 1.3);
});

test('walking previews face outgoing goal routes, prefer the ascending lane, and do not depend on connection order', () => {
  const project = JSON.parse(readFileSync(fixture('output/building-variation-browser.json')));
  const plan = project.metadata.design_rationale.spatial_design.plan;
  const views = spatialWalkingViews(objects, plan);
  assert.deepEqual(spatialWalkingViews(objects, { ...plan, connections: [...plan.connections].reverse() }), views);
  for (const view of views.filter(v => v.kind !== 'vista')) {
    const from = plan.areas.find(a => Math.hypot(a.gx * 16 - view.feet[0], a.gz * 16 - view.feet[2]) < 1e-6);
    const to = plan.areas.find(a => Math.hypot(a.gx * 16 - view.target[0], a.gz * 16 - view.target[2]) < 1e-6);
    assert.ok(to && plan.connections.some(c => c.from === from.id && c.to === to.id || c.to === from.id && c.from === to.id));
  }
  const lane = views.find(v => v.kind === 'lane'), expected = objects.find(o => o.id === 'sp_marker_east_mid');
  assert.equal(lane.target[0], expected.pos[0]); assert.equal(lane.target[2], expected.pos[2]);
  const absent = objects.filter(o => o.id !== 'sp_area_east_mid');
  assert.notDeepEqual(spatialWalkingViews(absent, plan).find(v => v.kind === 'lane').target, lane.target);
});
