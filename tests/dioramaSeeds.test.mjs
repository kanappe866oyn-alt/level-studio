// (2026-11-18, docs chapter 44, stage 1) a first build in the editor gets a fresh seed; a seed that is kept rebuilds
// the same stage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { editorSeed, newSeed, measuringSeed } from '../src/diorama/seeds.js';
import { generateDiorama } from '../src/diorama/generate.js';

test('a first build gets a fresh seed, a given seed is kept, a press steps from the last one', () => {
  const a = editorSeed({}), b = editorSeed({});
  assert.ok(Number.isInteger(a) && a > 0 && a < 2147483647);
  assert.notEqual(a, b);
  assert.equal(editorSeed({ fixedSeed: 1234 }), 1234);
  assert.equal(editorSeed({ variation: true, previousSeed: 1234 }), editorSeed({ variation: true, previousSeed: 1234 }));
  assert.equal(editorSeed({ sentenceSeed: true }), undefined);
  assert.ok(new Set(Array.from({ length: 50 }, newSeed)).size > 45);
  assert.equal(measuringSeed(3), measuringSeed(3));
  assert.notEqual(measuringSeed(3), measuringSeed(4));
});

test('the seed kept in the report rebuilds the same stage; no seed still means the sentence decides', () => {
  const text = '運河のある街並みを歩きたい';
  const first = generateDiorama({ text, mode: 'free', seed: measuringSeed(0) });
  assert.equal(first.report.seed, measuringSeed(0));
  const again = generateDiorama({ text, mode: 'free', seed: first.report.seed, layout: first.report.layout });
  assert.equal(JSON.stringify(again.objects), JSON.stringify(first.objects));
  const plainA = generateDiorama({ text, mode: 'free' }), plainB = generateDiorama({ text, mode: 'free' });
  assert.equal(plainA.report.seed, plainB.report.seed);
});
