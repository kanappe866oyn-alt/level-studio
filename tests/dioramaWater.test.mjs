// (2026-11-27) Water that looks like water: own-made wave map, world-aligned wave coordinates, night dimming.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { waterNormalPixels, liquidNight, nightDim, mergeParts, WAVE_TILE, materialKey, materialFor, updateLiquids, nightMaterials } from '../src/diorama/render/geometry.js';
import { THEMES, MOODS, resolveTheme } from '../src/diorama/themes.js';

test('the wave map is the same every time, tiles without a seam and holds upward normals', () => {
  const { nrm, size } = waterNormalPixels(64);
  assert.deepEqual(nrm, waterNormalPixels(64).nrm);
  let seam = 0, inner = 0;
  for (let y = 0; y < size; y++) {
    const px = (x) => [0, 1, 2].map(c => nrm[(y * size + x) * 4 + c]);
    const d = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
    seam = Math.max(seam, d(px(size - 1), px(0)));
    inner = Math.max(inner, d(px(size / 2 - 1), px(size / 2)));
  }
  // across the wrap the step is no bigger than between two neighbours inside the tile
  assert.ok(seam <= inner * 1.5 + 2, `seam ${seam} vs inner ${inner}`);
  for (let i = 0; i < size * size; i++) assert.ok(nrm[i * 4 + 2] > 160, 'normals point up');
});

test('night is read from the light: only the night mood counts as night', () => {
  for (const id of Object.keys(THEMES)) {
    const theme = THEMES[id];
    if (theme.defaultMood === 'night') continue;
    assert.equal(liquidNight(resolveTheme(id, null).light), 0, id);
    for (const mood of ['sunset', 'morning']) assert.equal(liquidNight(resolveTheme(id, mood).light), 0, `${id} ${mood}`);
    assert.equal(liquidNight(resolveTheme(id, 'night').light), 1, `${id} night`);
  }
  assert.equal(liquidNight(MOODS.night.light), 1);
  assert.equal(liquidNight(undefined), 0);
});

test('cool water dims at night, lava and candy syrup keep glowing', () => {
  assert.ok(nightDim(new THREE.Color('#3fa8e0'), 1) < 0.5);
  assert.equal(nightDim(new THREE.Color('#3fa8e0'), 0), 1);
  assert.equal(nightDim(new THREE.Color('#ff5a1a'), 1), 1);
  assert.equal(nightDim(new THREE.Color('#ff9ac8'), 1), 1);
});

test('water gets wave coordinates from world position, so neighbouring pools line up', () => {
  const part = (x) => ({ g: 'box', p: [x, 0, 0], s: [4, 0.1, 4], c: '#3fa8e0', m: 'water' });
  const [a] = mergeParts([part(0)]), [b] = mergeParts([part(4)]);
  const uvAt = (g, wantX) => {
    const pos = g.geometry.attributes.position, uv = g.geometry.attributes.uv, nor = g.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - wantX) < 1e-4 && nor.getY(i) > 0.7) return uv.getX(i);
    return null;
  };
  // the shared edge at x = 2 has the same wave coordinate on both pools
  assert.ok(Math.abs(uvAt(a, 2) - 2 / WAVE_TILE) < 1e-4);
  assert.ok(Math.abs(uvAt(b, 2) - 2 / WAVE_TILE) < 1e-4);
  assert.equal(a.key, materialKey(part(0)));
});

test('the frame update dims water at night and restores it by day', () => {
  const mat = materialFor(materialKey({ g: 'box', p: [0, 0, 0], s: [1, 1, 1], c: '#3fa8e0', m: 'water' }));
  assert.ok(nightMaterials.has(mat));
  const day = mat.color.clone();
  updateLiquids(0, 1, null);
  assert.ok(mat.color.b < day.b * 0.7 && mat.emissiveIntensity < 0.1, `${mat.color.b} ${mat.emissiveIntensity}`);
  updateLiquids(0, 0, null);
  assert.ok(Math.abs(mat.color.b - day.b) < 1e-6 && mat.emissiveIntensity > 0.15);
});
