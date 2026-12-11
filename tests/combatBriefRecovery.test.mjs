import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGenerationBrief } from '../src/core/generationFidelity.js';

const count = (role, evidence, value) => ({ kind: 'count', role, targetRole: role, comparison: 'atLeast', value, evidence });
const input = requirements => ({ imageObservations: [], requirements, designGoals: [], spatialStrategy: '遮蔽物を配置する', unsupported: [] });

test('combat qualitative cover and mode spawn default do not reject the reading', () => {
  const result = validateGenerationBrief(input([
    count('cover', '遮蔽物が多く', '8'),
    count('spawn', '戦闘用アリーナのスポーン位置', '2'),
  ]), { request: '遮蔽物が多く、中央で撃ち合う市街地アリーナ', mode: 'combat' });
  assert.deepEqual(result.requirements, []);
  assert.ok(result.designGoals.some(g => g.evidence === '遮蔽物が多く'));
});

test('explicit counts and unsupported invented spawn claims still reject', () => {
  assert.throws(() => validateGenerationBrief(input([count('cover', '遮蔽物が5個', '8')]),
    { request: '遮蔽物が5個', mode: 'combat' }), /要求整理/);
  for (const request of ['スポーンは4個', 'スポーンは不要']) {
    assert.throws(() => validateGenerationBrief(input([count('spawn', '戦闘用アリーナのスポーン位置', '2')]),
      { request, mode: 'combat' }), /要求整理/);
  }
  assert.throws(() => validateGenerationBrief(input([count('spawn', '戦闘用アリーナのスポーン位置', '7')]),
    { request: '市街地アリーナ', mode: 'combat' }), /要求整理/);
});
