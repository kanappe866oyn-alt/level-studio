// Stage 6 (2026-11-16): 「別の配置で作る」 steps the layout choices by the press number (request.vary, rng.js pickVary);
// the first build (no vary) is exactly the old one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng, pickVary } from '../src/diorama/rng.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { varietyOf } from '../tools/diorama_variety_eval.mjs';

test('pickVary draws like pick, and steps through the options on a press', () => {
  const a = createRng(7), b = createRng(7);
  assert.equal(pickVary(a, [1, 2, 3]), b.pick([1, 2, 3]));
  assert.equal(a.next(), b.next()); // the same draws after the call
  const seen = new Set([1, 2, 3, 4].map(v => pickVary(createRng(9), ['a', 'b', 'c', 'd'], v)));
  assert.equal(seen.size, 4);
  assert.equal(pickVary(createRng(9), [22, 22, 18], 1, 1), 18); // repeated options count once
});

test('no press: the build is the old one (vary 0 or missing gives the same geometry)', () => {
  for (const text of ['時計塔のある運河の街を散歩する', '3本の道で拠点を取り合う撃ち合い']) {
    const a = generateDiorama({ text, seed: 5 }), b = generateDiorama({ text, seed: 5, vary: 0 });
    assert.equal(JSON.stringify(a.objects), JSON.stringify(b.objects));
  }
});

test('five presses: every build passes and the shapes differ', () => {
  for (const text of ['坂道の多い丘の上の町', '3本の道で拠点を取り合う撃ち合い', '丘の上に建つ大きな洋館のまわりを歩いて、玄関から中に入りたい']) {
    const v = varietyOf(text);
    assert.ok(v.builds.every(b => b.clean), text);
    assert.equal(v.hashes, 5, text);
    assert.ok(v.differentPairs >= 8, `${text}: ${v.differentPairs}`);
  }
});
