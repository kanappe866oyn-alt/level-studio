// (2026-11-24, docs chapter 48) the findings of the recheck of 0.1.78 (最終チェック_2026-11-23.md, 再チェック), on saved
// AI readings (tests/fixtures/recheck-ai-readings-2026-11-24.json: a4 read on 2026-11-24, sa13 / sp19 from ch.44) and the
// local reading. No AI call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama, fidelityScore, worldFits, sentenceTitle } from '../src/diorama/generate.js';
import { generateJoined, joinAreas } from '../src/diorama/join.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';

const SAVED = JSON.parse(fs.readFileSync(new URL('./fixtures/recheck-ai-readings-2026-11-24.json', import.meta.url), 'utf8'));
const presses = (seed0, n = 5) => { const s = [seed0]; for (let i = 1; i < n; i++) s.push(editorSeed({ variation: true, previousSeed: s[i - 1] })); return s; };
// the first build and four presses, the way the editor asks for them (the first build's fidelity and type kept)
function fiveBuilds(request) {
  const seeds = presses(measuringSeed(0));
  const first = generateDiorama({ ...request, seed: seeds[0] });
  // (`plain`: the presses without the first build's fidelity, as before chapter 48)
  return [first, ...seeds.slice(1).map((seed, i) => generateDiorama({ ...request, seed, vary: i + 1, ...(request.plain ? {} : { keepMet: fidelityScore(first.report), firstLayout: first.report.layout, firstStage: { objects: first.objects, plan: first.plan } }) }))];
}

test('the AI reading of 旗取り says it cannot be built (the AI returned the flag as a thing, not a way of playing)', () => {
  const text = '学校の校舎と校庭で、2チームが旗を取り合う対戦';
  const r = generateDiorama({ text, mode: 'fps', blueprint: SAVED.a4, seed: 5 });
  assert.ok(r.report.aiReading);
  const item = r.report.fidelity.items.find(i => i.cannotBuild);
  assert.ok(item, JSON.stringify(r.report.fidelity.items));
  assert.match(item.quote, /旗を取り合/);
  // 「…対戦」 at the end of the AI's quote is not the mode itself when the play cannot be built
  const quoted = generateDiorama({ text, mode: 'fps', blueprint: { ...SAVED.a4, requirements: [{ kind: 'play', value: 'none', quote: '旗を取り合う対戦', source: 'ai' }] }, seed: 5 });
  assert.equal(quoted.report.fidelity.items.filter(i => i.cannotBuild).length, 1);
});

test('a press keeps what the first build kept: never less with the local reading, and never worse than without the retry with saved AI readings', () => {
  // (the editor gives a press up to 4.5 s for the tries, so a slow build may stop early; here the choice itself is checked)
  const local = fiveBuilds({ text: '港の倉庫街で銃撃戦', mode: 'fps', pressLimitMs: Infinity });
  local.slice(1).forEach((r, i) => assert.ok(fidelityScore(r.report) >= fidelityScore(local[0].report), `local press ${i + 1}`));
  for (const [text, mode, blueprint] of [['お菓子の国のアスレチック', 'athletic', SAVED.sa13], ['港の倉庫街で銃撃戦', 'fps', SAVED.sp19]]) {
    const kept = fiveBuilds({ text, mode, blueprint, pressLimitMs: Infinity });
    const plain = fiveBuilds({ text, mode, blueprint, keepMet: undefined, pressLimitMs: Infinity, plain: true });
    kept.slice(1).forEach((r, i) => assert.ok(fidelityScore(r.report) >= fidelityScore(plain[i + 1].report), `${text} press ${i + 1}: ${fidelityScore(r.report)} < ${fidelityScore(plain[i + 1].report)}`));
    for (const r of kept) assert.ok(r.report.checks.every(c => c.ok) && !r.report.repairs.length);
  }
});

test('「頂上を目指す」 climbs on every seed and every press (the old seed 133276842 was a level side course)', () => {
  const text = '溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック';
  for (const seed0 of [133276842, measuringSeed(0), measuringSeed(3)]) {
    const seeds = presses(seed0);
    const first = generateDiorama({ text, mode: 'athletic', seed: seeds[0] });
    const all = [first, ...seeds.slice(1).map((seed, i) => generateDiorama({ text, mode: 'athletic', seed, vary: i + 1, firstLayout: first.report.layout }))];
    for (const r of all) {
      assert.ok(['tower', 'spiral', 'zigzag', 'sky', 'assembled'].includes(r.report.layout), r.report.layout);
      const rise = r.report.fidelity.items.find(i => i.kind === 'layout' && i.value === 'rise');
      assert.equal(rise?.status, 'met', `${seed0} ${r.report.layout}: ${rise?.reason}`);
    }
    assert.equal(new Set(all.slice(0, 3).map(r => r.report.layout)).size, 3, 'the first build and presses 1-2 are three climbing types');
  }
  // a climb that asks for a place (the sunken temple) keeps the assembled course that carries it, in its rising shape
  const e19 = '海の底に沈んだ神殿を、上へ上へと登っていくアスレチック';
  for (const [v, seed] of presses(measuringSeed(0)).entries()) {
    const r = generateDiorama({ text: e19, mode: 'athletic', seed, vary: v });
    assert.ok(r.objects.some(o => /遺跡|神殿/.test(o.name)), `press ${v}: the ruins`);
    assert.equal(r.report.fidelity.items.find(i => i.kind === 'layout' && i.value === 'rise')?.status, 'met');
  }
});

test('「森を抜けて村に入り…」: the first joined stage is the forest, the two stages are not the same type', () => {
  const text = '森を抜けて村に入り、村から丘の上の城へ向かう冒険';
  for (const i of [0, 1, 2]) {
    const r = generateJoined({ text, mode: 'auto', seed: measuringSeed(i), areas: joinAreas(text, { mode: 'auto' }).areas, blueprints: [] });
    const [a, b] = r.report.joined.stages;
    assert.match(a.layoutName, /森/);
    assert.notEqual(a.layoutName, b.layoutName);
  }
});

test('the headline names a fitting world, or the sentence (not 「空中運河の交易都市」 for a house, a harbour or docks)', () => {
  for (const [text, mode, title] of [['古いお屋敷の中を、部屋をめぐって探索する', 'free', '古いお屋敷の中'] /* (2026-11-26, docs chapter 50) the inside of a house says so */, ['夜の港町で、灯台を目印に一周できる街', 'free', '夜の港町'], ['港の倉庫街で銃撃戦', 'fps', '港の倉庫街']]) {
    const r = generateDiorama({ text, mode, seed: 7 });
    assert.equal(r.report.title, title);
    assert.equal(r.report.themeShown, false);
  }
  const canal = generateDiorama({ text: '運河の街を歩く', mode: 'free', seed: 7 });
  assert.equal(canal.report.title, '空中運河の交易都市');
  assert.notEqual(canal.report.themeShown, false);
  assert.equal(worldFits({ text: '雪原の要塞で撃ち合う', themeId: 'snow_fortress', themeWords: ['雪原'], layoutId: 'threelane' }), true);
  assert.equal(sentenceTitle('港の倉庫街で銃撃戦'), '港の倉庫街');
});

test('the lighthouse sentence has no numbered names and no 「灯台に灯台」', () => {
  for (const text of ['夜の港町で、灯台を目印に一周できる街', '夕暮れの港町をぶらぶらしたい']) {
    for (const [v, seed] of presses(measuringSeed(0), 12).entries()) {
      const story = generateDiorama({ text, mode: 'free', seed, vary: v % 5 }).report.story || '';
      assert.doesNotMatch(story, /灯台に灯台|[^\d０-９][0-9０-９]+に灯台/, story);
    }
  }
});

// (2026-12-01, docs chapter 60) the house walk is laid out from a graph of rooms on every build: a press gives another
// plan and often another outline (a rectangle, an L, a U, a T, a court), not one garden moved round a fixed grid
test('the house walk changes its outline on a press', () => {
  const five = fiveBuilds({ text: '古いお屋敷の中を、部屋をめぐって探索する', mode: 'free' });
  assert.ok(five.every(r => r.report.layout === 'mansion'));
  const plans = five.map(r => `${r.report.skeleton.shape}|${r.report.skeleton.rooms}|${r.report.skeleton.doors}`);
  assert.ok(new Set(plans).size >= 4, plans.join(' / '));
  assert.ok(new Set(five.map(r => r.report.skeleton.shape)).size >= 2, plans.join(' / '));
  for (const r of five) assert.ok(r.report.checks.every(c => c.ok) && !r.report.repairs.length);
});
