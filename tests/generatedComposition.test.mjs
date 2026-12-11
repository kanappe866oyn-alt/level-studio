import test from 'node:test';
import assert from 'node:assert/strict';
import { describeGeneratedComposition, inspectCompositionReferences, recoverCompositionReferences } from '../src/core/generatedComposition.js';
import { worldXZ } from '../src/core/spatialGeometry.js';
import { buildGenerationPrompt } from '../src/core/generationPrompt.js';
import { getModeSchemas } from '../src/core/generationSchemas.js';
import { validateGenerationBrief } from '../src/core/generationFidelity.js';

const ground = { id: 'g', role: 'ground', type: 'box', pos: [0, -.1, 0], size: [18, .2, 18], rot: [0, 0, 0] };
const box = (id, x, z, width = 2) => ({ id, name: id, role: 'prop', type: 'box', variant: 1, pos: [x, .5, z], size: [width, 1, 2], rot: [0, 0, 0] });

test('copy suffix spelling drift resolves only to one existing object and never substitutes a missing object',()=>{
  const draft={objects:[ground,box('plant_copy1',0,0)],design_rationale:{composition_groups:[{label:'帯',object_ids:['plant__copy1','unknown__copy1']}],key_decisions:[{object_id:'plant__copy1',reason:'同じ実物'}]}};
  const before=structuredClone(draft),fixed=recoverCompositionReferences(draft);
  assert.deepEqual(fixed.draft.design_rationale.composition_groups[0].object_ids,['plant_copy1','unknown__copy1']);
  assert.equal(fixed.draft.design_rationale.key_decisions[0].object_id,'plant_copy1');
  assert.strictEqual(fixed.draft.objects,draft.objects);assert.deepEqual(draft,before);
  const ambiguous={...draft,objects:[...draft.objects,box('plant___copy1',2,0)]};
  assert.strictEqual(recoverCompositionReferences(ambiguous).draft,ambiguous);
  assert.strictEqual(recoverCompositionReferences({objects:[]}).changes.length,0);
});

test('an unquantified backless bench stays a model-specific goal instead of a total prop count or a ban', () => {
  const request = '背なしベンチと噴水を使う。';
  const brief = { imageObservations: [], requirements: [{ kind: 'count', role: 'prop', targetRole: 'prop', comparison: 'atLeast', value: '1', evidence: '背なしベンチ' }], designGoals: [], spatialStrategy: '設備の周囲を歩けるよう配置', unsupported: [] };
  const result = validateGenerationBrief(brief, { request, mode: 'free' });
  assert.equal(result.requirements.filter(r => r.role === 'prop').length, 0);
  assert.ok(result.designGoals.some(g => g.evidence === '背なしベンチ'));
});

test('a mode-default ground count is not misread from a quote containing two ground dimensions', () => {
  const request = '幅14m、奥行12mの平坦な展示面。地面と木材市場の屋台だけで構成する。';
  const brief = { imageObservations: [], requirements: [{ kind: 'count', role: 'ground', targetRole: 'ground', comparison: 'exact', value: '1', evidence: request }], designGoals: [], spatialStrategy: '広い余白を保つ', unsupported: [] };
  const result = validateGenerationBrief(brief, { request, mode: 'free' });
  assert.ok(!result.requirements.some(r => r.kind === 'count'));
  assert.ok(result.requirements.some(r => r.kind === 'groundWidth' && r.value === 14));
  assert.ok(result.requirements.some(r => r.kind === 'groundDepth' && r.value === 12));
  assert.throws(() => validateGenerationBrief({ ...brief, requirements: [{ ...brief.requirements[0], evidence: '地面を2枚', value: '1' }] }, { request: '地面を2枚', mode: 'free' }));
});

test('reports concentrated objects and unused margins without turning intentional empty space into failure', () => {
  const objects = [ground, box('a', -6, -6), box('b', -3, -6)];
  const snapshot = JSON.stringify(objects), r = describeGeneratedComposition(objects);
  assert.deepEqual(r.localExtents, [-7, -2, -7, -5]);
  assert.deepEqual(r.margins, { negativeX: 2, positiveX: 11, negativeZ: 2, positiveZ: 14 });
  assert.ok(r.regions.some(cell => cell.objectIds.includes('a')));
  assert.ok(r.regions.filter(cell => cell.footprintFraction === 0).length >= 6);
  assert.equal(r.nearest.find(item => item.id === 'a').footprintGap, 1);
  assert.equal(r.passed, undefined); assert.equal(r.issues, undefined);
  assert.equal(JSON.stringify(objects), snapshot);
});

test('composition regions and margins remain correct on a translated, rotated ground', () => {
  const objects = [ground, box('a', -5, -4), box('b', 3, 3)];
  const angle = Math.PI / 2, movedGround = { ...ground, pos: [20, -.1, -10], rot: [0, angle, 0] };
  const moved = [movedGround, ...objects.slice(1).map(o => { const [x, z] = worldXZ(movedGround, o.pos[0], o.pos[2]); return { ...o, pos: [x, o.pos[1], z], rot: [0, angle, 0] }; })];
  const a = describeGeneratedComposition(objects), b = describeGeneratedComposition(moved);
  for (const key of ['footprintFraction', 'localExtents', 'spanFraction', 'margins', 'regions']) assert.deepEqual(b[key], a[key], key);
});

test('uses oriented footprints rather than their inflated world boxes and exposes unresolved group references', () => {
  const object = { ...box('thin', 0, 0, 8), size: [8, 1, .5], rot: [0, Math.PI / 4, 0] };
  const r = describeGeneratedComposition([ground, object], { groups: [{ label: '展示', purpose: '細い主役を見せる', object_ids: ['thin', 'missing'] }] });
  assert.ok(r.footprintFraction < .03);
  assert.deepEqual(r.groups[0].ids, ['thin']); assert.deepEqual(r.groups[0].missingIds, ['missing']);
  assert.equal(r.groups[0].purpose, '細い主役を見せる');
  assert.equal(r.nearest[0].nearestId, null);
  assert.equal(describeGeneratedComposition([]).margins, null);
});

test('new generation plans its own purpose groups while the schema leaves the number and location unconstrained', () => {
  const schema = getModeSchemas('free').fullObjectsSchema.properties.design_rationale;
  assert.ok(schema.required.includes('composition_groups'));
  assert.equal(schema.properties.composition_groups.minItems, undefined);
  for (const request of ['豊かな庭園を作る', '制作室を作る', '惑星基地を作る', '余白を埋めない展示']) assert.match(buildGenerationPrompt({ request, mode: 'free' }), /composition_groups/);
});

test('new composition explanations cannot cite invented group objects, while older scenes remain compatible', () => {
  const objects = [ground, box('actual', 0, 0)];
  assert.deepEqual(inspectCompositionReferences(objects, {}), []);
  assert.deepEqual(inspectCompositionReferences(objects, { composition_groups: [{ label: '展示', purpose: '主役を見る', object_ids: ['actual'] }] }), []);
  const wrong = inspectCompositionReferences(objects, { composition_groups: [{ label: '植栽', purpose: 'まとまり', object_ids: ['actual', 'plant_group'] }] });
  assert.equal(wrong.length, 1); assert.match(wrong[0], /plant_group/); assert.match(wrong[0], /保持/);
  assert.ok(inspectCompositionReferences(objects, { composition_groups: [null] }).length);
  assert.ok(inspectCompositionReferences(objects, { composition_groups: [{ label: '空間', purpose: '全体', object_ids: [] }] }).length);
});
