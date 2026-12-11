// (2026-11-28, docs chapter 54) Texture finish: which surfaces get which photo, how the photo is baked to detail,
// and that the photos are where the app looks for them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NATURE, DETAIL_MEAN, bakeDetail, natureFamily, materialKey, mergeParts } from '../src/diorama/render/geometry.js';

const box = (p, s, o = {}) => ({ g: 'box', p, s, r: [0, o.ry || 0, 0], c: o.c || '#b0a890', ...o });

test('every photo a family names is in public/textures/ambientcg (colour and normal), with the licence note', () => {
  const files = new Set(Object.values(NATURE).flatMap(f => [f.file, f.cover, f.grain]).filter(Boolean));
  assert.ok(files.size >= 6);
  // (ch.58) MK_ photos are the MegaKit bark (public/textures/megakit), the rest ambientCG
  const dir = f => f.startsWith('MK_') ? 'megakit' : 'ambientcg';
  for (const f of files) for (const kind of ['Color', 'NormalGL']) assert.ok(fs.existsSync(`public/textures/${dir(f)}/${f}_${kind}.jpg`), `${f}_${kind}`);
  for (const d of ['ambientcg', 'megakit']) assert.match(fs.readFileSync(`public/textures/${d}/LICENSE.txt`, 'utf8'), /CC0/);
});

test('surfaces pick their family: ground and grass tops, rocks, built blocks, panels; plain parts keep none', () => {
  assert.equal(natureFamily(box([0, 0, 0], [4, 0.3, 4], { tx: 'grass' })).id, 'grass');
  assert.equal(natureFamily({ g: 'rock', p: [0, 0, 0], s: [2, 2, 2], c: '#a0522d', m: 'rock', tx: 'rock' }).id, 'rock');
  // (ch.57) built floors: the mottled slab paving (was 'stone')
  assert.equal(natureFamily(box([0, 0, 0], [6, 0.3, 6])).id, 'paving');
  assert.equal(natureFamily(box([0, 0, 0], [6, 0.3, 6], { tx: 'panel' })).id, 'panel');
  // (ch.56) small parts are finished too (they were flat painted colour)
  assert.equal(natureFamily(box([0, 0, 0], [0.4, 0.4, 0.4])).id, 'fine');
  assert.equal(natureFamily(box([0, 0, 0], [6, 0.1, 6], { m: 'water' })), null);
  assert.equal(materialKey(box([0, 0, 0], [6, 0.3, 6])), '#b0a890|std|0|npaving');
  // (ch.56) the toy and candy islands have their own finish (option A by default)
  assert.equal(natureFamily(box([0, 0, 0], [6, 0.3, 6], { tx: 'toy' })).id, 'toyPlastic');
  assert.equal(materialKey(box([0, 0, 0], [6, 0.3, 6], { tx: 'candy' })), '#b0a890|std|0|ncandyGlaze');
});

test('a built block splits into paving on top and masonry on the sides; shapes are unchanged', () => {
  const part = box([1, 2, 3], [4, 3, 5]);
  const out = mergeParts([part]);
  const keys = out.map(m => m.key).sort();
  assert.deepEqual(keys, ['#b0a890|std|0|npaving', '#b0a890|std|0|nstoneSide']);
  const top = out.find(m => m.key.endsWith('npaving')).geometry, side = out.find(m => m.key.endsWith('nstoneSide')).geometry;
  for (let i = 0; i < top.attributes.normal.count; i++) assert.ok(Math.abs(top.attributes.normal.getY(i)) > 0.7);
  for (let i = 0; i < side.attributes.normal.count; i += 3) assert.ok(Math.abs(side.attributes.normal.getY(i)) <= 0.7);
  // together they cover exactly the block
  const bb = g => { g.computeBoundingBox(); return g.boundingBox; };
  const min = [0, 1, 2].map(k => Math.min(bb(top).min.getComponent(k), bb(side).min.getComponent(k)));
  const max = [0, 1, 2].map(k => Math.max(bb(top).max.getComponent(k), bb(side).max.getComponent(k)));
  assert.deepEqual(min.map(v => +v.toFixed(3)), [-1, 0.5, 0.5]);
  assert.deepEqual(max.map(v => +v.toFixed(3)), [3, 3.5, 5.5]);
});

test('neighbouring ground blocks share texture coordinates along their joint (the picture runs on)', () => {
  const [m] = mergeParts([box([0, 0, 0], [2, 0.3, 2], { tx: 'ground' }), box([2, 0, 0], [2, 0.3, 2], { tx: 'ground' })]);
  const pos = m.geometry.attributes.position, uv = m.geometry.attributes.uv, nor = m.geometry.attributes.normal;
  const at = new Map();
  for (let i = 0; i < pos.count; i++) {
    if (nor.getY(i) < 0.7 || Math.abs(pos.getX(i) - 1) > 1e-6) continue;
    const k = `${pos.getZ(i).toFixed(3)}`, v = [uv.getX(i), uv.getY(i)].map(n => +n.toFixed(5)).join(',');
    if (at.has(k)) assert.equal(at.get(k), v); else at.set(k, v);
  }
  assert.ok(at.size >= 2);
});

test('baking a photo to detail keeps the average near DETAIL_MEAN and greys it by the chroma', () => {
  const px = [];
  for (let i = 0; i < 64; i++) px.push(60 + (i % 8) * 20, 120 + (i % 5) * 10, 40, 255);
  const data = Uint8ClampedArray.from(px);
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const grey = bakeDetail(data, 0);
  let mean = 0;
  for (let i = 0; i < grey.length; i += 4) { assert.equal(grey[i], grey[i + 1]); assert.equal(grey[i + 1], grey[i + 2]); mean += lin(grey[i]); }
  assert.ok(Math.abs(mean / 64 - DETAIL_MEAN) < 0.05, String(mean / 64));
  const tinted = bakeDetail(data, 1);
  assert.ok(tinted.some((v, i) => i % 4 === 0 && v !== tinted[i + 1]));
});
