// (2026-12-09, docs chapter 68) The flow of play: the reading names kinds only, the code puts keys, doors, switches
// and bridges on the graph of the stage's places, and the checks and the test play's own walk prove each state:
// the key before its door, the goal without any shortcut, nobody stuck; a press of 「別の配置で作る」 changes the flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { readFlowWords, flowAsked, FLOW_IDS, flowStateObjects } from '../src/diorama/flow.js';
import { readBlueprint, blueprintPrompt } from '../src/diorama/ai.js';
import { createFlowPlay } from '../src/diorama/flowPlay.js';
import { createDioramaDynamics } from '../src/diorama/dynamics.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { playClock, playFlow } from '../src/diorama/render/geometry.js';
import { walkFlow } from '../tools/flow_walk.mjs';

test('flow words: kinds only, each from words that can only mean it', () => {
  assert.deepEqual(readFlowWords('お屋敷の中で鍵を探して扉を開ける'), ['key']);
  assert.deepEqual(readFlowWords('奥まで行くとスタートへの近道が開く'), ['shortcut']);
  assert.deepEqual(readFlowWords('スイッチを押すと橋が出る'), ['bridge']);
  assert.deepEqual(readFlowWords('レバーで扉が開く'), ['gate']);
  assert.deepEqual(readFlowWords('塔の上から下へ降りて戻る'), ['topdown']);
  assert.deepEqual(readFlowWords('鍵盤のある音楽室'), []);
  assert.deepEqual(readFlowWords('海辺の町を散歩する'), []);
  // 「遊びの流れ」 alone: each mode's own flow
  assert.deepEqual(readFlowWords('遊びの流れがある島', 'free'), ['key', 'shortcut']);
  assert.deepEqual(readFlowWords('遊びの流れがあるコース', 'athletic'), ['shortcut']);
  assert.deepEqual(readFlowWords('遊びの流れがある撃ち合い', 'fps'), ['gate']);
});

test('the AI names flow kinds only (no places, no numbers); unknown kinds are dropped', () => {
  assert.deepEqual(readBlueprint({ flow: ['key', 'teleport', 'shortcut', 'key'] }).flow, ['key', 'shortcut']);
  assert.equal(readBlueprint({ flow: [] }).flow, undefined);
  const prompt = blueprintPrompt('鍵を探す屋敷');
  assert.match(prompt, /flow: /);
  assert.match(prompt, /座標や距離は書かない/);
  for (const id of FLOW_IDS) assert.ok(prompt.includes(`${id}=`));
  // an AI reading's flow is used even when the sentence has no flow words
  assert.deepEqual(flowAsked({ text: '古いお屋敷', blueprint: { flow: ['key'] } }, 'free'), ['key']);
});

const CASES = [
  // [sentence, mode, seed, what the flow must have]
  ['お屋敷の中を探検して、鍵を探して扉を開ける', 'free', 2101, ['key']],
  ['森の島で鍵を探して扉を開け、奥まで行くと近道がある', 'free', 5, ['key', 'shortcut']],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと、鍵を探して扉を開ける', 'free', 2201, ['key']],
  ['らせんのコースで、奥まで行くとスタートへの近道が開く', 'athletic', 3, ['shortcut']],
  ['学校の中で撃ち合い、スイッチで扉が開く', 'fps', 2107, ['gate']],
];
for (const [text, mode, seed, kinds] of CASES) {
  test(`flow (ch.68): placed on the graph of places, every state checked and walked — ${text} (${seed})`, async () => {
    const r = generateDiorama({ text, mode, seed });
    assert.ok(r.report.flow?.line, `a flow line: ${JSON.stringify(r.report.flow)}`);
    assert.deepEqual(r.plan.flow.steps.map(s => s.kind).filter(k => kinds.includes(k)).sort(), [...kinds].sort());
    const ids = ['flow_order', 'flow_trap', ...(kinds.some(k => k !== 'key' && k !== 'gate') || mode === 'fps' ? ['flow_shortcut'] : [])];
    for (const id of ids) { const c = r.report.checks.find(x => x.id === id); assert.ok(c?.ok, `${id}: ${c?.detail}`); }
    assert.ok(r.report.checks.every(c => c.ok), r.report.checks.filter(c => !c.ok).map(c => c.id + ':' + c.detail).join(' / '));
    // the AI never gave a place: every piece's spot is on the stage's own walk grid
    for (const o of r.objects.filter(x => x.diorama?.flow)) assert.ok(Number.isFinite(o.pos[0]) && Number.isFinite(o.pos[2]));
    const w = await walkFlow(r);
    assert.ok(w.ok, JSON.stringify({ legs: w.legs.filter(l => !l.ok), holds: w.holds.filter(h => !h.held) }));
  });
}

test('a press of 「別の配置で作る」 changes the flow too', () => {
  const text = 'お屋敷の中を探検して、鍵を探して扉を開ける';
  const spots = vary => { const r = generateDiorama({ text, mode: 'free', seed: 2101, vary }); return r.objects.filter(o => o.diorama?.flow).map(o => `${o.diorama.flow.role}@${o.pos.map(Math.round).join(',')}`).join(' '); };
  const a = spots(0), b = spots(1), c = spots(2);
  assert.ok(a && b && c);
  assert.ok(a !== b || b !== c, `${a} | ${b} | ${c}`);
});

test('a sentence with no flow words gets no flow pieces and no flow checks', () => {
  const r = generateDiorama({ text: 'お屋敷の中を探検する', mode: 'free', seed: 2101 });
  assert.equal(r.report.flow, undefined);
  assert.ok(!r.objects.some(o => o.diorama?.flow));
  assert.ok(!r.report.checks.some(c => c.id.startsWith('flow')));
});

test('a tool may ask for the stage without the flow (before pictures): same sentence and seed, no flow pieces', () => {
  const text = 'お屋敷の中を探検して、鍵を探して扉を開ける';
  const off = generateDiorama({ text, mode: 'free', seed: 2101, noFlow: true });
  const on = generateDiorama({ text, mode: 'free', seed: 2101 });
  assert.equal(off.report.flow, undefined);
  assert.ok(!off.objects.some(o => o.diorama?.flow));
  assert.ok(on.objects.some(o => o.diorama?.flow));
  assert.equal(off.report.layout, on.report.layout);
});

test('test play: a key is taken, its door opens, a switch brings its bridge out (and the walking world follows)', () => {
  const r = generateDiorama({ text: 'お屋敷の中を探検して、鍵を探して扉を開ける', mode: 'free', seed: 2101 });
  const flow = createFlowPlay(r.objects);
  const dyn = createDioramaDynamics(r.objects);
  const world = dyn.wrap(createSpatialWorld(r.objects));
  const key = r.objects.find(o => o.diorama?.flow?.role === 'key').diorama.flow;
  const door = r.objects.find(o => o.diorama?.flow?.role === 'door').diorama.flow;
  playClock.start = 0; flow.reset();
  dyn.update(1);
  assert.ok(world.blocked(door.p[0], door.p[2], door.p[1]), 'the shut door stops the body');
  assert.match(flow.update(door.p, 1), /鍵がかかっている/);
  assert.match(flow.update(key.p, 2), /鍵を手に入れた/);
  assert.equal(flow.snapshot().keys, 1);
  assert.match(flow.update(door.p, 3), /鍵で扉を開けた/);
  dyn.update(4);
  assert.ok(!world.blocked(door.p[0], door.p[2], door.p[1]), 'the opened door lets the body through');
  // the switch's bridge on a course
  const c = generateDiorama({ text: 'らせんのコースで、奥まで行くとスタートへの近道が開く', mode: 'athletic', seed: 3 });
  const f2 = createFlowPlay(c.objects), d2 = createDioramaDynamics(c.objects), w2 = d2.wrap(createSpatialWorld(c.objects.filter(o => !o.diorama?.flow)));
  const sw = c.objects.find(o => o.diorama?.flow?.role === 'switch').diorama.flow;
  const br = c.objects.find(o => o.diorama?.flow?.role === 'bridge').diorama.flow;
  const mid = br.p;
  f2.reset(); d2.update(1);
  assert.ok(!(w2.floor(mid[0], mid[2], mid[1] + 0.3) > mid[1] - 0.4), 'no bridge before the switch');
  assert.match(f2.update(sw.p, 2), /近道の橋が出た/);
  d2.update(3);
  assert.ok(w2.floor(mid[0], mid[2], mid[1] + 0.3) > mid[1] - 0.4, 'the bridge holds the body once out');
  playClock.start = null; playFlow.at.clear();
});

test('state objects: shut doors and bridges become plain colliders for the walk check', () => {
  const r = generateDiorama({ text: 'らせんのコースで、奥まで行くとスタートへの近道が開く', mode: 'athletic', seed: 3 });
  const bridge = r.objects.find(o => o.diorama?.flow?.role === 'bridge');
  const out = flowStateObjects(r.objects, { bridges: true }).find(o => o.id === bridge.id);
  assert.ok(out.diorama.colliders.length > 0 && out.diorama.colliders.every(c => c.a === undefined));
  assert.equal(flowStateObjects(r.objects, { bridges: false }).find(o => o.id === bridge.id).diorama.colliders.length, 0);
});
