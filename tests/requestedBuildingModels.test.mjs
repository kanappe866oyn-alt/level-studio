import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectRequestedBuildingModels } from '../src/core/requestedBuildingModels.js';
import { getModeSchemas } from '../src/core/generationSchemas.js';
import { validateObjects } from '../src/core/rules.js';

const request = '店舗付き住宅3棟、町家2棟、倉庫1棟、合計6棟。';
const draft = [4, 4, 4, 5, 5, 6].map((variant, i) => ({ id: `b${i}`, role: 'building', variant, name: ['店舗付き住宅', '町家', '倉庫'][i % 3] }));
test('requested building types are checked by real model number, not prose or total building count', () => {
  assert.deepEqual(inspectRequestedBuildingModels(draft, request).issues, []);
  const wrong = draft.map(o => ({ ...o, variant: 1 }));
  assert.equal(inspectRequestedBuildingModels(wrong, request).issues.length, 3);
  assert.equal(inspectRequestedBuildingModels(validateObjects(wrong), request).issues.length, 3);
  assert.deepEqual(inspectRequestedBuildingModels(draft, '三棟の店舗付き住宅と町家２棟、倉庫一棟。').issues, []);
  assert.equal(inspectRequestedBuildingModels(draft, '建物6棟').checked, 0);
  assert.equal(inspectRequestedBuildingModels(draft, '町家2棟以上、倉庫1棟程度。').checked, 0);
  assert.equal(inspectRequestedBuildingModels(draft, '約2棟の町家、倉庫1棟は不要。').checked, 0);
});
test('full AI drafts must select variant and material explicitly; partial updates can preserve them', () => {
  const schemas = getModeSchemas('free');
  assert.ok(schemas.fullObjectsSchema.properties.objects.items.required.includes('variant'));
  assert.ok(schemas.fullObjectsSchema.properties.objects.items.required.includes('material'));
  assert.deepEqual(schemas.diffSchema.properties.update.items.required, ['id']);
});
