import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { stageShadowBounds } from '../src/core/stageShadowBounds.js';
import { natureLightingBounds } from '../src/core/natureAppearance.js';
import { getBounds } from '../src/core/spatialGeometry.js';
import { isSpatialLandscapeDecoration } from '../src/core/stageViews.js';

test('all four towns fit the focused shadow projection and background casters retain depth coverage', () => {
  const rows = [];
  for (const seed of [0, 1, 2, 8]) {
    const project = JSON.parse(fs.readFileSync(fixture(`output/street-trees-finished-${seed}.json`)));
    const objects = project.objects, before = structuredClone(objects);
    const { centre, span, radius } = natureLightingBounds(objects);
    const eye = [centre[0] - span * 0.45, centre[1] + span * 0.7, centre[2] + span * 0.35];
    const fit = stageShadowBounds(objects, eye, centre);
    const view = new Matrix4().lookAt(new Vector3(...eye), new Vector3(...centre), new Vector3(0, 1, 0)).setPosition(...eye).invert();
    for (const object of objects.filter(o => o.id !== 'sp_void')) {
      const b = getBounds(object);
      const primary = !['sp_ground', 'sp_terrain_surround'].includes(object.id) &&
        !['backdrop', 'foundation'].includes(object.spatialAppearance?.category) && !isSpatialLandscapeDecoration(object);
      for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) for (const y of [object.pos[1] - object.size[1] / 2, object.pos[1] + object.size[1] / 2]) {
        const p = new Vector3(x, y, z).applyMatrix4(view);
        assert.ok(-p.z > fit.near && -p.z < fit.far, `${seed}: caster depth`);
        if (primary) assert.ok(p.x > fit.left && p.x < fit.right && p.y > fit.bottom && p.y < fit.top, `${seed}: receiver`);
      }
    }
    const densityGain = radius * 2 / Math.max(fit.right - fit.left, fit.top - fit.bottom);
    assert.ok(densityGain > 2);
    assert.ok(fit.normalBias >= 0.035 && fit.normalBias <= 0.12);
    assert.ok((fit.far - fit.near) * Math.abs(fit.bias) <= fit.texel * 1.101, 'depth bias is bounded by shadow texel size');
    assert.deepEqual(objects, before);
    rows.push({ seed, densityGain, texel: fit.texel });
  }
  console.log('Shadow resolution:', JSON.stringify(rows));
});

test('manual distant objects stay covered, quality changes texel size, and empty scenes are safe', () => {
  const object = { id: 'manual-tree', role: 'tree', pos: [140, 2, 0], size: [3, 4, 3], rot: [0, 0, 0] };
  const eye = [0, 300, 300], target = [0, 0, 0];
  const standard = stageShadowBounds([object], eye, target, 1024), high = stageShadowBounds([object], eye, target, 2048);
  assert.ok(standard.left < 138.5 && standard.right > 141.5);
  assert.equal(high.texel, standard.texel / 2);
  assert.equal(stageShadowBounds([], eye, target), null);
});
