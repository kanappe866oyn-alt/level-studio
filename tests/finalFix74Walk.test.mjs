import test from 'node:test';
import assert from 'node:assert/strict';
import { cases74, problems74, types74 } from '../tools/final_fix74.mjs';
import { evaluate73 } from '../tools/variety_walk73.mjs';
import { LAYOUTS } from '../src/diorama/layouts.js';

for (const type of [...types74, ...['ai-count', 'ai-default', 'local-sky', 'auto'].map(id => ({ id }))]) {
  // Keep every old case. New outdoor types also have the chapter 83 walk
  // records; use one representative here instead of adding 1000 walks.
  const outdoor = !!(LAYOUTS[type.mode]?.[type.layout]?.outdoor||LAYOUTS[type.mode]?.[type.layout]?.final);
  test(`chapter 74 checks, all places, sections, headings and descriptions: ${type.layout || type.id}, ${outdoor ? 'seed 7' : '10 seeds'}`, async () => {
    for (const request of cases74().filter(c => (type.id ? c.id === type.id : c.layout === type.layout && c.mode === type.mode) && (!outdoor || c.seed === 7))) {
      const row = await evaluate73(request);
      assert.deepEqual(problems74(row, request), [], `${type.layout || type.id} seed ${request.seed}`);
    }
  });
}
