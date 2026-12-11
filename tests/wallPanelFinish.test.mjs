import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createSpatialWallGeometry, createSpatialRailingGeometry, hasSpatialWallPanels, hasMutedRailingPosts } from '../src/core/spatialWallGeometry.js';
import { readFileSync } from 'node:fs';
import { railingParts } from '../src/core/railingParts.js';

const colors = ['#c29b7e', '#795746', '#7a695e'];
test('painted wall bays remain one closed outward box with unchanged bounds and volume on either axis', () => {
  for (const size of [[12, 2.8, 0.25], [0.25, 2.8, 12], [2.4, 1.4, 0.7]]) {
    const geometry = createSpatialWallGeometry(size, colors, true), p = geometry.attributes.position;
    geometry.computeBoundingBox();
    geometry.boundingBox.getSize(new Vector3()).toArray().forEach((n, i) => assert.ok(Math.abs(n - size[i]) < 1e-5));
    let volume = 0;
    const edges = new Map();
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => new Vector3().fromBufferAttribute(p, i + k));
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c)) > 0);
      volume += a.dot(b.clone().cross(c)) / 6;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const key = [u, v].map(p => p.toArray().map(n => n.toFixed(5)).join(',')).sort().join(':');
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    }
    assert.ok([...edges.values()].every(n => n === 2), 'no open seam or internal duplicate face');
    assert.ok(Math.abs(volume - size[0] * size[1] * size[2]) < 1e-4);
    const paint = geometry.attributes.color.array;
    assert.ok(new Set(Array.from({ length: paint.length / 3 }, (_, i) => [...paint.slice(i * 3, i * 3 + 3)].join(','))).size > 3);
    for (const attr of ['position', 'normal', 'uv', 'color']) assert.ok([...geometry.attributes[attr].array].every(Number.isFinite));
    geometry.dispose();
  }
  const huge = createSpatialWallGeometry([100000, 2.8, 0.25], colors, true);
  assert.ok(huge.attributes.position.count < 5000); huge.dispose();
});

test('muted railing posts change colour only and retain every collision part and opening', () => {
  for (const [size, axis] of [[[12, 0.8, 0.25], 'x'], [[0.25, 0.8, 6], 'z']]) {
    const old = createSpatialRailingGeometry(size, colors, axis), next = createSpatialRailingGeometry(size, colors, axis, true);
    for (const attr of ['position', 'normal', 'uv']) assert.deepEqual(next.attributes[attr].array, old.attributes[attr].array);
    assert.equal(next.attributes.position.count, railingParts(size, axis).length * 36);
    assert.notDeepEqual(next.attributes.color.array, old.attributes.color.array);
    old.dispose(); next.dispose();
  }
});

test('real saved cloister targets long structural walls and rails while leaving native buildings and portal signs alone', () => {
  const { objects } = JSON.parse(readFileSync(fixture('output/final-review-cloister.json')));
  const panels = objects.filter(hasSpatialWallPanels), rails = objects.filter(hasMutedRailingPosts);
  assert.ok(panels.length > 0 && rails.length > 0);
  for (const o of objects.filter(o => o.role === 'building' || o.spatialAppearance?.category === 'portal' || o.spatialAppearance?.category === 'sign')) assert.equal(hasSpatialWallPanels(o), false);
  const wall = panels[0];
  for (const changed of [{ id: 'manual-wall' }, { customModelUrl: '/wall.glb' }, { size: [0.25, 0.8, 12] }, { spatialAppearance: { ...wall.spatialAppearance, category: 'trim' } }]) assert.equal(hasSpatialWallPanels({ ...wall, ...changed }), false);
});
