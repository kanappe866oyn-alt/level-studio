import test from 'node:test';
import assert from 'node:assert/strict';
import { publicAssetUrl } from '../src/core/publicAssetUrl.js';

test('Pages loads public assets under the repository without changing saved paths', () => {
  assert.equal(publicAssetUrl('/tree/1.glb', '/level-studio/'), '/level-studio/tree/1.glb');
  assert.equal(publicAssetUrl('/ground/mat_1.jpg', '/level-studio/'), '/level-studio/ground/mat_1.jpg');
  assert.equal(publicAssetUrl('/level-studio/tree/1.glb', '/level-studio/'), '/level-studio/tree/1.glb');
});
test('local, desktop, uploaded and remote resources retain their locations', () => {
  assert.equal(publicAssetUrl('/tree/1.glb', '/'), '/tree/1.glb');
  for (const url of ['blob:https://example.com/id', 'data:model/gltf-binary;base64,AAAA', 'https://example.com/a.glb', '//example.com/a.glb']) {
    assert.equal(publicAssetUrl(url, '/level-studio/'), url);
  }
});
