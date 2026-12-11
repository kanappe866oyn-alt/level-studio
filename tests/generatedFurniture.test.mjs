import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGeneratedFurniture } from '../src/core/generatedFurniture.js';
import { validateObjects } from '../src/core/rules.js';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { inspectDirectGenerationDraft } from '../src/core/directGenerationValidation.js';
const request = '木の商品台と木箱を作り、広場には木のベンチを作ってほしい。';
const part = (id, name, pos, size) => ({ id, name, role: 'prop', type: 'box', variant: 1, material: 0, surface: 'wood', pos, size, rot: [0, 0, 0] });
const ground = { id: 'g', role: 'ground', type: 'box', size: [30, 1, 30], pos: [0, -.5, 0], rot: [0, 0, 0] };
const bench = [part('seat', 'ベンチの座面', [0, .375, 0], [1.8, .15, .5]),
  part('leg1', 'ベンチの脚1', [-.65, .15, 0], [.15, .3, .4]), part('leg2', 'ベンチの脚2', [.65, .15, 0], [.15, .3, .4])];
test('named single boxes and floating planks cannot pass as generated bench/table assemblies', () => {
  const objects = validateObjects([ground, part('b', '木のベンチ', [0, .2, 0], [1.8, .4, .6]), part('t', '商品台', [3, .4, 0], [1.5, .8, .8]), part('crate', '木箱', [5, .3, 0], [.6, .6, .6])]);
  const check = inspectGeneratedFurniture(objects, request);
  assert.equal(check.checks.length, 2); assert.equal(check.issues.length, 2);
  assert.equal(inspectGeneratedFurniture(validateObjects([ground, bench[0]]), request).issues.length, 1);
});
test('separate legs meet a thin top and floor in rotated furniture; detached, one-sided or floating legs fail', () => {
  for (const yaw of [0, .4, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const rotated = bench.map(p => ({ ...p, pos: [Math.cos(yaw) * p.pos[0], p.pos[1], -Math.sin(yaw) * p.pos[0]], rot: [0, yaw, 0] }));
    assert.deepEqual(inspectGeneratedFurniture(validateObjects([ground, ...rotated]), request).issues, []);
  }
  for (const move of [p => ({ ...p, pos: [p.pos[0], p.pos[1] - .1, p.pos[2]] }), p => ({ ...p, pos: [-.65, p.pos[1], 0] })]) {
    const broken = bench.map(p => p.id.startsWith('leg') ? move(p) : p);
    assert.equal(inspectGeneratedFurniture(validateObjects([ground, ...broken]), request).issues.length, 1);
  }
  const floating = bench.map(p => ({ ...p, pos: [p.pos[0], p.pos[1] + 3, p.pos[2]] }));
  assert.equal(inspectGeneratedFurniture(validateObjects([ground, ...floating]), request).issues.length, 1);
});
test('unrequested, absent, solid/log designs and custom meshes are outside the box-assembly check', () => {
  const box = validateObjects([ground, part('b', '木のベンチ', [0, .2, 0], [1.8, .4, .6])]);
  for (const words of ['森を作る', 'ベンチは不要', '丸太ベンチを作る', '箱をベンチとして使う']) assert.equal(inspectGeneratedFurniture(box, words).checks.length, 0);
  assert.equal(inspectGeneratedFurniture([{ ...box[1], customModelUrl: 'custom.glb' }], request).checks.length, 0);
});

test('the real generation pipeline repairs a box bench before review without inserting prepared furniture', async () => {
  let drafts = 0, reviews = 0;
  const words = '木のベンチを作ってほしい。';
  const rationale = { overall_intent: 'ベンチを部材で作る', key_decisions: [], tradeoffs: [] };
  const result = await generateFaithfulStage({ request: words, theme: '', mode: 'free', hasImage: false, basePrompt: words, signal: new AbortController().signal,
    normalize: validateObjects, validateStage: (o, raw) => inspectDirectGenerationDraft(o, 'free', raw),
    requestBrief: async () => ({ requirements: [], imageObservations: [], designGoals: [{ description: '木のベンチ', source: 'request', evidence: words }], spatialStrategy: '板と脚を組み立てる', unsupported: [] }),
    requestDraft: async prompt => {
      drafts++;
      if (drafts === 2) assert.match(prompt, /脚の上端を板の下面/);
      return { objects: [ground, ...(drafts === 1 ? [part('b', '木のベンチ', [0, .2, 0], [1.8, .4, .6])] : bench)], terrainDesign: { enabled: false }, design_rationale: rationale };
    },
    requestReview: async () => { reviews++; return { checks: [{ index: 0, passed: true, objectIds: ['seat', 'leg1', 'leg2'], detail: '座面と両脚を確認' }], omissions: [] }; },
  });
  assert.equal(drafts, 2); assert.equal(reviews, 1);
  assert.deepEqual(inspectGeneratedFurniture(result.objects, words).issues, []);
  assert.equal(result.objects.filter(o => o.role === 'prop').length, 3);
});
