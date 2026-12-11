import test from 'node:test';
import assert from 'node:assert/strict';
import { cases74, problems74, types74 } from '../tools/final_fix74.mjs';
import { evaluate73 } from '../tools/variety_walk73.mjs';

for (const type of [...types74, ...['ai-count', 'ai-default', 'local-sky', 'auto'].map(id => ({ id }))]) {
  test(`chapter 74 checks, all places, sections, headings and descriptions: ${type.layout || type.id}, 10 seeds`, async () => {
    for (const request of cases74().filter(c => type.id ? c.id === type.id : c.layout === type.layout && c.mode === type.mode)) {
      const row = await evaluate73(request);
      assert.deepEqual(problems74(row, request), [], `${type.layout || type.id} seed ${request.seed}`);
    }
  });
}
