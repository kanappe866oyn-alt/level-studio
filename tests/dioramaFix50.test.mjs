// (2026-11-26, docs chapter 50) the findings of the third recheck of 0.1.80 (最終チェック_2026-11-23.md, 再チェック3回目),
// on saved AI readings (tests/fixtures/fix49-ai-readings-2026-11-24.json: a6) and the local reading. No AI call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama, fidelityScore } from '../src/diorama/generate.js';
import { interpretRequest, houseInside, houseTitle } from '../src/diorama/interpret.js';
import { generateJoined, joinAreas } from '../src/diorama/join.js';
import { requestBlueprint, blueprintFailure, BLUEPRINT_TIMEOUT_MS, BLUEPRINT_FIRST_TRY_MS } from '../src/diorama/ai.js';
import { HOUSE_SET, MODE_SET, groundsMeasure, groundFit } from '../tools/fix50_repro.mjs';
import { createSpatialWorld, WALKING } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { resolvePlayStart } from '../src/core/playStart.js';

const SAVED = JSON.parse(fs.readFileSync(new URL('./fixtures/fix49-ai-readings-2026-11-24.json', import.meta.url), 'utf8'));

test('a house sentence is the inside only with 「中」 right after the house, or an inside word', () => {
  for (const [want, text] of HOUSE_SET) assert.equal(interpretRequest(text, { mode: 'free' }).layout, want === '外観' ? 'manor' : 'mansion', text);
  assert.equal(houseInside('森の中の古い洋館'), false);
  assert.equal(houseInside('湖のほとりの中くらいのお屋敷'), false);
  assert.equal(houseInside('洋館の中庭'), false);
  assert.equal(houseInside('屋敷の中を歩く'), true);
});

test('the house sentence is headed by the house, not by the world', () => {
  const head = text => generateDiorama({ text, mode: 'free', seed: 11 }).report.title;
  assert.equal(head('森の中の古い洋館'), '森の中の古い洋館');
  assert.equal(head('洋館の中を探索するホラー'), '洋館の中');
  assert.equal(head('お屋敷の外観と庭を見て、玄関から入る'), 'お屋敷の外観と庭');
  assert.equal(houseTitle('古いお屋敷を探索', true), '古いお屋敷の中');
});

test('a house in the shooter is rooms and corridors; in a course, the climb or the rooms', () => {
  const want = { '洋館で撃ち合う': 'indoor', '洋館で撃ち合うチーム戦': 'indoor', 'お屋敷の中で銃撃戦': 'indoor', 'お屋敷の屋根に登る': 'tower', 'お屋敷の屋根に登るアスレチック': 'tower', '洋館の中を跳んで進む': 'rooms' };
  for (const [mode, text] of MODE_SET) {
    const r = generateDiorama({ text, mode, seed: 11 }).report;
    assert.equal(r.layout, want[text], text);
    assert.ok(r.checks.every(c => c.ok), text);
  }
});

test('the AI waits 4 s for the first model and 8 s in all; no answer is told apart from busy', async () => {
  assert.equal(BLUEPRINT_FIRST_TRY_MS, 4000);
  assert.equal(BLUEPRINT_TIMEOUT_MS, 8000);
  // a first model answering in 2.9 s (the slowest success recorded) still reads it
  const slow = class { getGenerativeModel() { return { generateContent: () => new Promise(r => setTimeout(() => r({ response: { text: () => JSON.stringify({ mode: 'free' }) } }), 2900)) }; } };
  const bp = await requestBlueprint({ GoogleGenerativeAI: slow, apiKey: 'x', model: 'm', text: 'a', mode: 'auto' });
  assert.equal(bp.readBy, 'm');
  assert.equal(blueprintFailure(Object.assign(new Error('x'), { code: 'AI_TIMEOUT' })), 'timeout');
  assert.equal(blueprintFailure(Object.assign(new Error('[503 Service Unavailable]'), { status: 503 })), 'busy');
});

function walkTo(result, target, seconds = 14) {
  const world = createSpatialWorld(result.objects);
  const [x, y, z] = resolvePlayStart(result.objects, world, result.report.playStart);
  let s = { x, y, z, vy: 0 };
  for (let t = 0; t < seconds; t += 1 / 60) {
    let dx = target[0] - s.x, dz = target[2] - s.z; const n = Math.hypot(dx, dz); if (n < 0.6) break; dx /= n; dz /= n;
    s = advanceWalker(world, s, dx * WALKING.speed / 60, dz * WALKING.speed / 60, 1 / 60);
  }
  return Math.hypot(target[0] - s.x, target[2] - s.z);
}

test('the manor: straight from the gate in through the door to the hall, a full garden, presses change it', () => {
  for (const text of ['お屋敷の外観と庭を見て、玄関から入る', '丘の上の古いお屋敷']) {
    const builds = [0, 1, 2].map(vary => generateDiorama({ text, mode: 'free', seed: 22, vary }));
    for (const r of builds) {
      assert.equal(r.report.layout, 'manor');
      assert.ok(r.report.checks.every(c => c.ok));
      // (chapter 61: the hall is one of the rooms of the floor plan inside; straight on from the gate is the entrance hall
      // behind the front door, 2 m in)
      const door = r.plan.districts.find(d => d.id === 'door').p;
      assert.ok(walkTo(r, [door[0], 0, door[2] - 4]) < 1.5, 'straight in through the door');
      assert.ok(groundsMeasure(r).emptyShare < 0.35, `empty ${groundsMeasure(r).emptyShare}`);
    }
    const looks = builds.map(r => `${r.plan.variant.garden}|${r.plan.variant.fountain}|${r.plan.variant.tower}`);
    assert.notEqual(looks[1], looks[0]);
    assert.notEqual(looks[2], looks[1]);
  }
  const hill = generateDiorama({ text: '丘の上の古いお屋敷', mode: 'free', seed: 22 });
  const flat = generateDiorama({ text: 'お屋敷の外観と庭を見て、玄関から入る', mode: 'free', seed: 22 });
  const base = r => r.objects.find(o => o.diorama?.kind === 'terrain').size[1];
  assert.ok(base(hill) > base(flat) + 6);
  assert.ok(hill.plan.variant.old && !flat.plan.variant.old);
});

test("a6: the world's own name read as a thing is not counted (お菓子の国 -> 「お菓子」)", () => {
  for (const seed of [11, 22]) {
    const first = generateDiorama({ text: 'お菓子の国のアスレチック', mode: 'athletic', blueprint: SAVED.a6, seed });
    assert.equal(first.report.fidelity.total, 0);
    const press = generateDiorama({ text: 'お菓子の国のアスレチック', mode: 'athletic', blueprint: SAVED.a6, seed, vary: 1, keepMet: fidelityScore(first.report), firstLayout: first.report.layout, firstStage: { objects: first.objects, plan: first.plan } });
    assert.equal(press.report.fidelity.total, 0);
  }
  // a thing named apart from the world still counts
  const r = generateDiorama({ text: 'お菓子の国にお菓子の家がある', mode: 'free', seed: 11, blueprint: { ...SAVED.a6, mode: 'free', requirements: [{ kind: 'object', value: 'candy_house', quote: 'お菓子の家', match: 'same', source: 'ai' }] } });
  assert.equal(r.report.fidelity.total, 1);
});

test("l3: the assembled climb's base fits the course", () => {
  const r = generateDiorama({ text: '溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック', mode: 'athletic', seed: 894664304, vary: 3 });
  assert.equal(r.report.layout, 'assembled');
  assert.ok(groundFit(r).ratio < 1.5, `${groundFit(r).ratio}`);
});

test("l11: the joined headline follows the second stage's type on a press", () => {
  const text = '森を抜けて村に入り、村から丘の上の城へ向かう冒険';
  const { areas } = joinAreas(text, { mode: 'free' });
  const titles = [0, 1].map(vary => generateJoined({ text, mode: 'free', seed: 11, areas, blueprints: [], ...(vary ? { vary } : {}) }).report.title);
  assert.notEqual(titles[0], titles[1]);
});
