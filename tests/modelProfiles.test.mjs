import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_PROFILES, DEFAULT_CLOUD_MODEL, modelProfileKey, modelProfile } from '../src/core/modelProfiles.js';
import { FALLBACK_MODELS } from '../src/core/aiSettings.js';

test('the default model is one that has been measured to complete this app\'s generation', () => {
  assert.equal(DEFAULT_CLOUD_MODEL, 'gemini-3.5-flash-lite');
  assert.ok(FALLBACK_MODELS.includes(DEFAULT_CLOUD_MODEL), 'the measured model list and the default agree');
});

test('every offered model has a label and a note that says what was measured', () => {
  assert.deepEqual(MODEL_PROFILES.map(p => p.key), ['lite', 'flash25', 'flash', 'flash35', 'pro']);
  for (const profile of MODEL_PROFILES) assert.ok(profile.label && profile.note.length > 20, profile.key);
  assert.match(modelProfile('gemini-flash-latest').note, /時間切れ|503/);
  assert.match(modelProfile('gemini-3.5-flash-lite').note, /確認済み.*画像つき/);
  assert.match(modelProfile('gemini-3.5-flash').note,/配置修正.*成功.*503/);
});

test('a model outside the list is reported as custom rather than mislabelled', () => {
  assert.equal(modelProfileKey('gemini-3.5-flash-lite'), 'lite');
  assert.equal(modelProfileKey('gemini-2.5-flash'), 'flash25');
  assert.equal(modelProfileKey('gemini-not-offered'), 'custom');
  assert.equal(modelProfile('gemini-not-offered'), null);
});
