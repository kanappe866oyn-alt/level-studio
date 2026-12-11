import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAssetKnowledgeText} from '../src/core/assetPrompt.js';
import {getModelInfo} from '../src/core/modelLibrary.js';

test('the compact selected catalogue exposes the actual appearance rather than labels and dimensions alone',()=>{
  const text=buildAssetKnowledgeText(['tree','plant'],{compact:true,modelKeys:new Set(['tree/20','plant/12'])});
  assert.ok(text.includes(getModelInfo('tree',20).description));
  assert.ok(text.includes(getModelInfo('plant',12).description));
  assert.ok(!text.includes(getModelInfo('tree',19).description));
  assert.match(text,/寸法固定/);
});
