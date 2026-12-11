import test from 'node:test';
import assert from 'node:assert/strict';
import { describeRequestedModelCoverage } from '../src/core/requestedModelCoverage.js';
const model = (id, role, variant) => ({ id, role, variant });

test('one plant family cannot stand in for every requested flower, grass and fern', () => {
  const r = describeRequestedModelCoverage('花、低木、草やシダを組み合わせる。', [model('flowers','plant',15), model('bush','plant',17)]);
  assert.deepEqual(r.terms.find(t => t.term === 'シダ').matchingObjects, []);
  assert.deepEqual(r.terms.find(t => t.term === '草').matchingObjects, []);
  assert.ok(r.terms.find(t => t.term === '花').matchingObjects.some(o => o.id === 'flowers'));
  const complete = describeRequestedModelCoverage('草やシダを組み合わせる。', [model('grass','plant',23),model('fern','plant',20)]);
  assert.deepEqual(complete.terms.find(t => t.term === 'シダ').matchingObjects.map(o => o.id), ['fern']);
});

test('generic trees can use either family and forbidden terms do not become missing requirements', () => {
  const r = describeRequestedModelCoverage('木を使う。花とSF設備は不要。', [model('pine','tree',18)]);
  assert.ok(r.terms.find(t => t.term === '木').matchingObjects.some(o => o.id === 'pine'));
  assert.ok(!r.terms.some(t => t.term === '花'));
  assert.equal(r.passed, undefined); assert.equal(r.issues, undefined);
});

test('indoor coverage exposes actual desk and monitor without counting generated substitute boxes as those GLBs', () => {
  const r = describeRequestedModelCoverage('デスクとモニターを置く。ソファは不要。', [model('desk','prop',11),{...model('fake','prop',19),surface:'metal',type:'box'}]);
  assert.ok(r.terms.find(t => t.term === 'デスク').matchingObjects.some(o => o.id === 'desk'));
  assert.ok(r.terms.every(t => t.matchingObjects.every(o => o.id !== 'fake')));
  assert.ok(!r.terms.some(t => t.term === 'ソファ'));
});
