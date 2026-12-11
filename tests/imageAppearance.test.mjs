import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colourFromImageReading } from '../src/core/imageAppearance.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const box = (id, role, color) => ({ id, role, color, pos: [0, 0, 0], size: [1, 1, 1], rot: [0, 0, 0] });
const brief = imageObservations => ({ imageObservations });

test('objects left at the catalogue colour take the colour the image reading gives for their kind', () => {
  const objects = [box('s', 'climb', ASSETS.SEMANTIC_PREFABS.climb.color), box('d', 'platform', ASSETS.SEMANTIC_PREFABS.platform.color), box('b', 'bridge', ASSETS.SEMANTIC_PREFABS.bridge.color)];
  const { objects: out, changes } = colourFromImageReading(objects, brief(['中央奥に灰色の石の階段が3段あり、上に灰色の石の高台がある', '川に木の橋が1本かかる']));
  assert.equal(out.find(o => o.id === 's').color, '#8e8d87');
  assert.equal(out.find(o => o.id === 'd').color, '#8e8d87');
  assert.equal(out.find(o => o.id === 'b').color, '#8a6a47');
  assert.equal(changes.length, 3);
});

test('a colour the model chose, or a reading with no colour, is left as it is', () => {
  const chosen = [box('s', 'climb', '#aa3322')];
  assert.equal(colourFromImageReading(chosen, brief(['灰色の石の階段'])).objects[0].color, '#aa3322');
  const plain = [box('s', 'climb', ASSETS.SEMANTIC_PREFABS.climb.color)];
  assert.equal(colourFromImageReading(plain, brief(['中央奥に高台へ続く中央階段'])).changes.length, 0);
  assert.equal(colourFromImageReading(plain, brief([])).changes.length, 0);
});

test('a building takes wall and roof colours from the reading separately', () => {
  const house = { ...box('h', 'building', ASSETS.SEMANTIC_PREFABS.building.color) };
  const { objects } = colourFromImageReading([house], brief(['右奥に白い建物が2棟あり、赤い屋根']));
  assert.equal(objects[0].color, '#e3dfd4');
  assert.equal(objects[0].color2, '#a6452f');
});

test('the colour a whole-scene reading gives its built parts is used for decks the reading does not name', () => {
  const deck = box('d', 'platform', ASSETS.SEMANTIC_PREFABS.platform.color), wall = box('w', 'wall', ASSETS.SEMANTIC_PREFABS.wall.color), tree = box('t', 'tree', ASSETS.SEMANTIC_PREFABS.tree?.color || '#228b22');
  const reading = brief(['中央手前に灰色の石の階段が配置されている', '全体的に緑の地面と灰色の階段や岩で構成された自然ステージである']);
  const { objects, changes } = colourFromImageReading([deck, wall, tree], reading);
  assert.equal(objects[0].color, '#8e8d87');
  assert.equal(objects[1].color, '#8e8d87');
  assert.equal(objects[2].color, tree.color);
  assert.equal(changes.length, 2);
  // a colour named for the deck itself wins over the whole-scene colour; a chosen colour is kept; no whole-scene sentence, no change
  assert.equal(colourFromImageReading([deck], brief(['奥に白い石の高台がある', '全体的に灰色の岩で構成'])).objects[0].color, '#e3dfd4');
  assert.equal(colourFromImageReading([box('d', 'platform', '#123456')], reading).objects[0].color, '#123456');
  assert.equal(colourFromImageReading([deck], brief(['緑の地面が広がる'])).changes.length, 0);
  // only ground and plants coloured: nothing to give a deck
  assert.equal(colourFromImageReading([deck], brief(['全体的に緑の地面と緑の木で構成'])).changes.length, 0);
});

test('mixed colours and materials keep each structure its own colour', () => {
  const house = { ...box('h', 'building', ASSETS.SEMANTIC_PREFABS.building.color) };
  assert.equal(colourFromImageReading([house], brief(['白い建物に赤い屋根'])).objects[0].color2, '#a6452f');
  assert.equal(colourFromImageReading([box('s', 'climb', ASSETS.SEMANTIC_PREFABS.climb.color)], brief(['白い石段が続く'])).objects[0].color, '#e3dfd4');
  // the wooden bridge mentioned first does not become the colour of every deck and wall
  const parts = [box('b', 'bridge', ASSETS.SEMANTIC_PREFABS.bridge.color), box('d', 'platform', ASSETS.SEMANTIC_PREFABS.platform.color), box('w', 'wall', ASSETS.SEMANTIC_PREFABS.wall.color)];
  const out = colourFromImageReading(parts, brief(['全体的に木の橋と灰色の岩、緑の草地で構成'])).objects;
  assert.deepEqual(out.map(o => o.color), ['#8a6a47', '#8e8d87', '#8e8d87']);
  // a whole-scene sentence that colours only ground, water and a named structure gives decks nothing
  assert.equal(colourFromImageReading([parts[1]], brief(['全体的に緑の地面と青い川と木の橋で構成'])).changes.length, 0);
});

test('one kind of structure in several materials: colour only where the object says which, otherwise its own colour is kept', () => {
  const deck = (id, name) => ({ ...box(id, 'platform', ASSETS.SEMANTIC_PREFABS.platform.color), name });
  const reading = brief(['奥に灰色の石の高台', '右に木のテラス', '全体的に灰色の岩で構成']);
  const { objects, changes } = colourFromImageReading([deck('a', '高台'), deck('b', '木のテラス'), deck('c', 'upper_platform')], reading);
  assert.deepEqual(objects.map(o => o.color), ['#8e8d87', '#8a6a47', ASSETS.SEMANTIC_PREFABS.platform.color]);
  assert.ok(changes.some(c => c.id === 'c' && /分からない/.test(c.reason)));
  // one material for the kind still colours every unnamed deck
  assert.equal(colourFromImageReading([deck('c', 'upper_platform')], brief(['奥に灰色の石の高台'])).objects[0].color, '#8e8d87');
});
