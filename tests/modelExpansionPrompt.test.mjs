import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGenerationPrompt } from '../src/core/generationPrompt.js';
import { explicitGenerationRequirements, validateGenerationBrief } from '../src/core/generationFidelity.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';

test('a generic boundary cannot pretend to be an explicitly named native fence', () => {
  const fence = { id: 'f', role: 'boundary', variant: 1, name: '木製の直線フェンス' };
  assert.equal(inspectNativeModelSelection([fence]).issues.length, 1);
  assert.equal(inspectNativeModelSelection([{ ...fence, role: 'prop', variant: 58 }]).issues.length, 0);
  assert.equal(inspectNativeModelSelection([{ id: 'house', role: 'building', variant: 7, name: '切妻の平屋住宅' }]).issues.length, 0);
});

test('generation receives specifically named expansion models and retains an existing model during a different edit', () => {
  const prompt = buildGenerationPrompt({ request: '入口の開いたテントと積まれた薪を置く。', mode: 'free' });
  assert.match(prompt, /variant=51 入口の開いたテント/);
  assert.match(prompt, /variant=53 積まれた薪/);
  const edit = buildGenerationPrompt({ request: '赤い花の株を追加する。', mode: 'free', isDiffMode: true,
    objects: [{ id: 'existing', role: 'prop', variant: 61, pos: [0, 1.25, 0], size: [3, 2.5, 3], rot: [0, 0, 0] }] });
  assert.match(edit, /variant=61 SF観測用パラボラアンテナ/);
  assert.match(edit, /variant=8 赤い花の株/);
});

test('a quoted total after individually named houses is a total building condition, not each house count', () => {
  const request = '切妻の平屋住宅、切妻の二階建て住宅、張り出しのある低層住宅を各1棟、合計3棟使う。';
  const counts = explicitGenerationRequirements(request, 'free').filter(r => r.kind === 'count');
  assert.deepEqual(counts.map(r => [r.role, r.value, r.comparison]), [['building', 3, 'exact']]);
  const brief = { imageObservations: [], requirements: [{ kind: 'count', role: 'building', targetRole: 'building', comparison: 'exact', value: '3', evidence: request }], designGoals: [], spatialStrategy: '両側に配置', unsupported: [] };
  assert.doesNotThrow(() => validateGenerationBrief(brief, { request, mode: 'free' }));
  assert.throws(() => validateGenerationBrief({ ...brief, requirements: [{ ...brief.requirements[0], value: '1' }] }, { request, mode: 'free' }));
  assert.deepEqual(explicitGenerationRequirements('木を3本、合計5本使う。', 'free').filter(r => r.role === 'building'), []);
  assert.deepEqual(explicitGenerationRequirements('住宅は合計3棟以下。', 'free').filter(r => r.role === 'building').map(r => [r.value, r.comparison]), [[3, 'atMost']]);
});
