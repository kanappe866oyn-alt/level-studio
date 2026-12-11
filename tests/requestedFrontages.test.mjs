import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectRequestedFrontages } from '../src/core/requestedFrontages.js';

const request = '建物を通りの両側に置き、正面を通りまたは広場に向ける。';
const building = (id, x, z, yaw) => ({ id, role: 'building', variant: 4, pos: [x, 4.7, z], size: [9.55, 9.4, 11.51], rot: [0, yaw, 0] });
test('frontage checks reject street-facing claims with side-facing or backwards actual models in four directions', () => {
  for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const rotate = ([x, z]) => [Math.cos(turn) * x + Math.sin(turn) * z, -Math.sin(turn) * x + Math.cos(turn) * z];
    const [x, z] = rotate([-12, 0]);
    const paths = [{ width: 4, points: [[0, -25], [0, 25]].map(p => { const [x, z] = rotate(p); return { x, z, height: 0 }; }) }];
    const compilation = { source: { paths } };
    assert.deepEqual(inspectRequestedFrontages([building('b', x, z, turn + Math.PI / 2)], compilation, request).issues, []);
    assert.equal(inspectRequestedFrontages([building('b', x, z, turn)], compilation, request).issues.length, 1);
    assert.equal(inspectRequestedFrontages([building('b', x, z, turn - Math.PI / 2)], compilation, request).issues.length, 1);
  }
});
test('a plaza is a valid facing target, and a subset or cardinal-only request is not applied to all buildings', () => {
  const objects = [building('b', 0, -12, 0), { id: 'plaza', name: '中央広場', role: 'platform', pos: [0, .03, 0] }];
  assert.deepEqual(inspectRequestedFrontages(objects, null, '正面を広場に向ける。').issues, []);
  assert.equal(inspectRequestedFrontages(objects, null, '一部だけ正面を広場に向ける。').checked, 0);
  assert.equal(inspectRequestedFrontages(objects, null, '正面を広場に向けない。').checked, 0);
  assert.equal(inspectRequestedFrontages(objects, null, '倉庫の正面を通りへ向ける。').checked, 0);
  assert.equal(inspectRequestedFrontages(objects, null, '建物は南向き。').checked, 0);
  assert.equal(inspectRequestedFrontages([{ ...objects[0], customModelUrl: 'data:...' }], null, request).checked, 0);
});
test('the recorded AI-approved town still fails when actual frontages contradict its prose', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/rejectedTownFrontages.json', import.meta.url), 'utf8'));
  const report = inspectRequestedFrontages(fixture.objects, fixture.compilation, request);
  assert.equal(report.checked, 6); assert.ok(report.issues.length >= 4);
});
