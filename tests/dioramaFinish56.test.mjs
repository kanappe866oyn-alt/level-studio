// (2026-11-29, docs chapter 56) Every surface of a stage gets its world's finish: no flat painted part next to photo
// surfaces; roofs, wood, round plazas, leaves, metal; the candy / toy / space options; liquids other than water.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NATURE, LOOK, natureFamily, materialKey, mergeParts, gooKind, isWood } from '../src/diorama/render/geometry.js';
import { PATTERNS } from '../src/diorama/render/finishPatterns.js';
import { generateDiorama } from '../src/diorama/generate.js';

const PLAIN = new Set(['water', 'goo', 'falls', 'foam', 'cloud', 'glass', 'glow']);
const partsOf = req => generateDiorama({ ...req, useAI: false }).objects.flatMap(o => o.diorama?.parts || []);

test('no part is left flat painted: every part that is not a liquid, light or glass has a finish family', () => {
  for (const req of [
    { text: '森の中の湖のほとりの村', mode: 'free', seed: 1012 },
    { text: '丘の上の古いお屋敷', mode: 'free', seed: 1001 },
    { text: 'お菓子の国のアスレチック', mode: 'athletic', seed: 1008 },
    { text: 'おもちゃ工場で跳び回るアスレチック', mode: 'athletic', seed: 1009 },
    { text: '宇宙ステーションで撃ち合う', mode: 'fps', seed: 1010 },
  ]) {
    const parts = partsOf(req);
    const bare = parts.filter(p => !PLAIN.has(p.m) && !natureFamily(p));
    assert.equal(bare.length, 0, `${req.text}: ${bare.slice(0, 3).map(p => JSON.stringify([p.g, p.s, p.c, p.tx])).join(' ')}`);
    for (const p of parts.filter(p => !PLAIN.has(p.m)).slice(0, 400)) assert.match(materialKey(p), /\|n\w+$/);
  }
});

test('natural and town worlds: roofs are tiles, brown parts wood, round plazas paved, leaves and metal their own', () => {
  const at = o => ({ g: 'box', p: [0, 0, 0], s: [1, 1, 1], r: [0, 0, 0], c: '#a8a49c', ...o });
  assert.equal(natureFamily(at({ g: 'gable', s: [6, 2, 5], c: '#914026' })).id, 'roof');
  assert.equal(natureFamily(at({ g: 'pyr', s: [6, 2, 6], c: '#3a3f4a' })).id, 'roof');
  assert.equal(natureFamily(at({ s: [0.9, 0.9, 0.9], c: '#8a6a4a' })).id, 'wood');
  assert.equal(natureFamily(at({ s: [6, 0.5, 3], c: '#8a5a3a' })).id, 'wood');
  // (ch.57) town floors and round plazas are the mottled slab paving (was the plain own stone, 'stone')
  assert.equal(natureFamily(at({ g: 'cyl', s: [7, 0.04, 7], c: '#e8a91c' })).id, 'paving');
  // (ch.58) leafy shapes wear the leaf clumps ('foliage'); ?foliage=0 gives the grass photo ('leaf') as in ch.56
  assert.equal(natureFamily(at({ g: 'sphere', s: [1.6, 0.8, 1.6], c: '#86a548', m: 'leaf' })).id, 'foliage');
  assert.equal(natureFamily(at({ g: 'cyl', s: [0.14, 6, 0.14], c: '#5c6168', m: 'metal' })).id, 'metal');
  assert.equal(natureFamily(at({ s: [3, 0.3, 0.44] })).id, 'fine');
  // wood is brown: not the pale town floors, not grey, not the red roofs or brick
  for (const c of ['#8a6a4a', '#8a5a3a', '#624833']) assert.ok(isWood(c), c);
  for (const c of ['#dac7a7', '#aaa69e', '#914026', '#d9826a', '#5aa0e8', '#7f9a4a']) assert.ok(!isWood(c), c);
});

test('world marks: candy and toy islands, space worlds and the near-future city are told apart', () => {
  const tx = req => new Set(partsOf(req).map(p => p.tx));
  assert.ok(tx({ text: 'お菓子の国のアスレチック', mode: 'athletic', seed: 1008 }).has('candy'));
  assert.ok(!tx({ text: 'お菓子の国のアスレチック', mode: 'athletic', seed: 1008 }).has('toy'));
  assert.ok(tx({ text: 'おもちゃ工場で跳び回るアスレチック', mode: 'athletic', seed: 1009 }).has('toy'));
  const space = tx({ text: '宇宙ステーションで撃ち合う', mode: 'fps', seed: 1010 });
  assert.ok(space.has('tech') && !space.has('panel'));
  assert.ok(tx({ text: '近未来の都会', mode: 'free', themeId: 'neo_city', seed: 2911 }).has('techcity'));
});

test('the options of each world group exist, default to A, and split tops from sides where they should', () => {
  assert.deepEqual(LOOK, { candy: 'A', toy: 'A', tech: 'A' });
  for (const id of ['candyGlaze', 'candySprinkle', 'candyWafer', 'candyCream', 'candyChoc', 'toyPlastic', 'toyStud', 'toyWood', 'techPlate', 'techHull', 'roof', 'wood', 'fine', 'leaf', 'metal']) {
    assert.ok(NATURE[id], id);
    assert.equal(NATURE[id].id, id);
    if (NATURE[id].own) assert.ok(PATTERNS[NATURE[id].own] || ['stone', 'panel'].includes(NATURE[id].own), id);
    if (NATURE[id].side) assert.ok(NATURE[NATURE[id].side], id);
  }
});

test('roof tiles run along the eaves: points of a sloped face at the same height share v', () => {
  const [m] = mergeParts([{ g: 'gable', p: [0, 2, 0], s: [6, 2, 4], r: [0, 0.6, 0], c: '#914026' }]);
  const pos = m.geometry.attributes.position, uv = m.geometry.attributes.uv, nor = m.geometry.attributes.normal;
  const byFace = new Map();
  for (let i = 0; i < pos.count; i++) {
    const ny = nor.getY(i);
    if (ny < 0.1 || ny > 0.98) continue;
    const k = `${nor.getX(i).toFixed(2)},${nor.getZ(i).toFixed(2)}|${pos.getY(i).toFixed(3)}`;
    const v = uv.getY(i);
    if (byFace.has(k)) assert.ok(Math.abs(byFace.get(k) - v) < 1e-4, k); else byFace.set(k, v);
  }
  assert.ok(byFace.size >= 4);
});

test('liquids other than water: pits of water get waves, lava a crust, candy syrup a glaze', () => {
  const goo = (c, tx) => ({ g: 'box', p: [0, 0, 0], s: [4, 0.1, 4], r: [0, 0, 0], c, m: 'goo', ...(tx ? { tx } : {}) });
  assert.equal(gooKind(goo('#2fb6c9')), 'water');
  assert.equal(gooKind(goo('#ff6a1a')), 'lava');
  assert.equal(gooKind(goo('#f07c8f', 'candy')), 'syrup');
  assert.match(materialKey(goo('#ff6a1a')), /\|glava$/);
});

test('own patterns are near white tiles of the given size; only the sprinkles keep their own colour', () => {
  for (const [name, fn] of Object.entries(PATTERNS)) {
    const { col, nrm, size, override } = fn(64);
    assert.equal(col.length, 64 * 64 * 4, name);
    assert.equal(nrm.length, 64 * 64 * 4, name);
    let mean = 0, seen = 0, clear = 0;
    for (let i = 0; i < col.length; i += 4) { if (col[i + 3] === 0) { clear++; continue; } mean += col[i] / 255; seen++; }
    mean /= seen;
    assert.ok(mean > (name === 'lava' ? 0.2 : 0.6) && mean <= 1, `${name} ${mean}`);
    // (ch.57) only the ivy leaves have see-through gaps (an uneven outline)
    assert.equal(clear > 0, name === 'ivy', name);
    assert.equal(!!override, name === 'candySprinkle', name);
  }
});

test('placed models get the contact shadow by default (the user chose option 1); falls are finished like pits', async () => {
  const { MODEL_LOOK } = await import('../src/diorama/render/modelFinish.js');
  assert.equal(MODEL_LOOK.v, 1);
  const falls = c => ({ g: 'box', p: [0, 0, 0], s: [4, 6, 0.6], r: [0, 0, 0], c, m: 'falls' });
  assert.match(materialKey(falls('#2fb6c9')), /\|gwater$/);
  assert.match(materialKey(falls('#ff6a1a')), /\|glava$/);
});

test('the two new photos are shipped with their licence note', () => {
  const lic = fs.readFileSync('public/textures/ambientcg/LICENSE.txt', 'utf8');
  for (const f of ['RoofingTiles014A', 'Planks023A']) {
    assert.match(lic, new RegExp(f));
    for (const k of ['Color', 'NormalGL']) assert.ok(fs.statSync(`public/textures/ambientcg/${f}_${k}.jpg`).size < 80000, `${f}_${k}`);
  }
});
