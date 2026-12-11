// (2026-11-26, docs chapter 51) the fourth recheck of 0.1.81: the house's inside words (〜内, rooms after the house word),
// the AI's two models asked side by side after 4 s, the AI-read school's yard, the house walk's upper floor said on the
// card, the manor's own roof colour, the start's view, and a house kept in a course on every press. AI 0 calls.
import { fixture, hasFixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { houseInside } from '../src/diorama/interpret.js';
import { requestBlueprint, blueprintFailure } from '../src/diorama/ai.js';
import { HOUSE_SET, houseGot, presses, startAhead } from '../tools/fix51_repro.mjs';

test('the house sentences: 〜内 and a room after the house word are the inside, an outside place is the outside', () => {
  for (const [want, text] of HOUSE_SET) {
    const r = generateDiorama({ text, mode: 'free', seed: 11 }).report;
    assert.equal(houseGot(r), want, text);
  }
  for (const t of ['お屋敷内を歩き回る', '洋館の大広間でパーティー', '夜の洋館の廊下を歩く', '洋館の2階の寝室を調べる', '邸内を歩く']) assert.ok(houseInside(t), t);
  for (const t of ['森の中の洋館', '庭のあるお屋敷', '洋館の前の広場で待ち合わせ', 'お屋敷の門から庭を眺める', '洋館の屋根と塔が見える丘', '案内所のある洋館']) assert.ok(!houseInside(t), t);
});

// a stand-in AI: each model answers ok / 503 after the given ms, or never
function timedAI(plan) {
  const used = [];
  return { used, AI: class { getGenerativeModel({ model }) { return { generateContent: (_, { signal }) => new Promise((resolve, reject) => {
    const [kind, ms] = plan[used.length] || ['hang', 0]; used.push(model);
    signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
    if (kind === 'hang') return;
    setTimeout(() => (kind === 'ok' ? resolve({ response: { text: () => JSON.stringify({ mode: 'free', title: model }) } }) : reject(Object.assign(new Error('[503 Service Unavailable]'), { status: 503 }))), ms);
  }) }; } } };
}
test('after the first try time the other model is asked too, and a late first answer is still taken', async () => {
  // the first model answers at 0.9 s with the other asked at 0.6 s (it would answer at 1.5 s): the first one is read
  let f = timedAI([['ok', 900], ['ok', 900]]);
  let bp = await requestBlueprint({ GoogleGenerativeAI: f.AI, apiKey: 'x', model: 'm1', fallbackModel: 'm2', text: 'a', mode: 'auto', timeoutMs: 2000, firstTryMs: 600 });
  assert.equal(bp.readBy, 'm1');
  assert.deepEqual(f.used, ['m1', 'm2']);
  // a first model that never answers: the other one's answer is read
  f = timedAI([['hang', 0], ['ok', 300]]);
  bp = await requestBlueprint({ GoogleGenerativeAI: f.AI, apiKey: 'x', model: 'm1', fallbackModel: 'm2', text: 'a', mode: 'auto', timeoutMs: 2000, firstTryMs: 600 });
  assert.equal(bp.readBy, 'm2');
  // the other model busy while the first is slow: the first is still waited for, within the limit
  f = timedAI([['ok', 1200], ['503', 100]]);
  bp = await requestBlueprint({ GoogleGenerativeAI: f.AI, apiKey: 'x', model: 'm1', fallbackModel: 'm2', text: 'a', mode: 'auto', timeoutMs: 2000, firstTryMs: 600 });
  assert.equal(bp.readBy, 'm1');
  // a 503 asks the other model at once; both busy is busy, a hang is no answer, both within the limit
  f = timedAI([['503', 100], ['503', 100]]);
  let t = Date.now();
  await assert.rejects(requestBlueprint({ GoogleGenerativeAI: f.AI, apiKey: 'x', model: 'm1', fallbackModel: 'm2', text: 'a', mode: 'auto', timeoutMs: 2000, firstTryMs: 600 }), e => blueprintFailure(e) === 'busy');
  assert.ok(Date.now() - t < 600);
  f = timedAI([['503', 100], ['hang', 0]]);
  t = Date.now();
  await assert.rejects(requestBlueprint({ GoogleGenerativeAI: f.AI, apiKey: 'x', model: 'm1', fallbackModel: 'm2', text: 'a', mode: 'auto', timeoutMs: 2000, firstTryMs: 600 }), e => blueprintFailure(e) === 'timeout');
  assert.ok(Date.now() - t <= 2200, `waited ${Date.now() - t} ms`);
});

// (2026-12-10, docs chapter 71) skipped when the saved AI answers are missing
test('the AI-read school with its yard: open squares and a yard (校庭), the yard counted on the card', { skip: hasFixture('output/recheck-2026-11-24/ai-wait/blueprints.json') ? false : 'output/recheck-2026-11-24/ai-wait/blueprints.json is missing: the real AI answers (Gemini) were lost with output/ on 2026-12-09 and cannot be read again without calling the AI' }, () => {
  const bp = JSON.parse(fs.readFileSync(fixture('output/recheck-2026-11-24/ai-wait/blueprints.json'), 'utf8'))['a4@gemini-3.5-flash-lite'];
  const r = generateDiorama({ text: '学校の校舎と校庭で、2チームが旗を取り合う対戦', mode: 'fps', seed: 11, blueprint: bp });
  assert.ok(r.objects.some(o => /^校庭/.test(o.name)));
  assert.ok(!r.objects.some(o => /吹き抜けの屋根/.test(o.name)));
  assert.equal(r.report.fidelity.items.find(i => i.quote === '校庭').status, 'met');
  assert.ok(r.report.checks.every(c => c.ok));
});

test('the house walk: the asked rooms are named, an upper floor asked is built (chapter 61: it was said on the card before)', () => {
  const r = generateDiorama({ text: '洋館の2階の寝室を調べる', mode: 'free', seed: 11 });
  assert.equal(r.report.layout, 'mansion');
  assert.ok(r.objects.some(o => /寝室[0-9]*$/.test(o.name)));
  const floor = r.report.fidelity.items.find(i => i.kind === 'size');
  assert.equal(floor.status, 'met');
  assert.equal(r.plan.floorGraph.floors, 2);
  assert.ok(r.objects.some(o => o.diorama?.floor === 1 && /^2階の寝室/.test(o.name)), 'a bedroom upstairs');
  assert.ok(generateDiorama({ text: '洋館の食堂で晩餐会', mode: 'free', seed: 11 }).objects.some(o => o.name === '食堂'));
});

test('the manor has a roof-coloured roof in the forest (not the world\'s green)', () => {
  const green = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return g > r + 12 && g > b + 12; };
  for (const text of ['森の中の古い洋館', '森の中の洋館']) {
    // (chapter 61: the roof is its own piece, 屋根)
    const house = generateDiorama({ text, mode: 'free', seed: 11 }).objects.find(o => o.name === '屋根');
    const roofs = house.diorama.parts.filter(p => p.g === 'gable' || p.g === 'cone');
    assert.ok(roofs.length && roofs.every(p => !green(p.c)), text);
  }
});

test('the snow station starts with its way and its view clear (seed 66 had a cover wall on the start)', () => {
  for (const seed of [1, 5, 66, 77]) {
    const a = startAhead(generateDiorama({ text: '雪に埋もれた山あいの駅で、線路をはさんで撃ち合うチーム戦', mode: 'fps', seed }));
    assert.ok(a.walk >= 3 && a.sight >= 3, `seed ${seed}: ${JSON.stringify(a)}`);
  }
});

test('a house in a course keeps the house (its manor piece and headline) on every press', () => {
  for (const text of ['お屋敷の屋根に登る', '洋館の庭を駆け抜けるアスレチック']) {
    const list = presses({ text, mode: 'athletic', seed: 11, n: 2 });
    for (const r of list) {
      assert.match(r.report.title, /屋敷|洋館/, text);
      assert.ok(r.report.contents.placed.some(p => p.item === 'manor' && p.placed), `${text} ${r.report.layout}`);
    }
  }
});
