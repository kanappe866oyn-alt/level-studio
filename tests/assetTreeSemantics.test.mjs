import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { buildAssetKnowledgeText } from '../src/core/assetPrompt.js';

test('tree-folder mushrooms are described by their real model kind in AI asset knowledge', () => {
  const knowledge = buildAssetKnowledgeText(['tree']);
  for (const variant of [11, 12]) {
    const data = fs.readFileSync(`public/tree/${variant}.glb`);
    const gltf = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
    assert.ok(gltf.nodes.some(n => n.name === 'mashroom'));
    assert.match(getModelDefault('tree', variant).note, /キノコ/);
    assert.match(knowledge, new RegExp(`variant ${variant}の用途: .*樹木・街路樹として選ばず`));
  }
  assert.match(knowledge, /variant 2の用途: .*広葉樹/);
  assert.match(knowledge, /variant 4の用途: .*針葉樹/);
  assert.match(knowledge, /variant 12の基準寸法/);
  assert.equal(buildAssetKnowledgeText(['wall']).includes('キノコ'), false);
});
