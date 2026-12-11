// (2026-11-24, docs chapter 49) the findings of the second recheck of 0.1.79 (最終チェック_2026-11-23.md, 再チェック2回目),
// on saved AI readings (tests/fixtures/fix49-ai-readings-2026-11-24.json: a3 / a6 / a8 read in ch.48's stage 0) and the
// local reading. No AI call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama, fidelityScore } from '../src/diorama/generate.js';
import { interpretRequest, houseView } from '../src/diorama/interpret.js';
import { generateJoined } from '../src/diorama/join.js';
import { walkFromStart } from '../tools/diorama_start_walk.mjs';

const SAVED = JSON.parse(fs.readFileSync(new URL('./fixtures/fix49-ai-readings-2026-11-24.json', import.meta.url), 'utf8'));
const CLIMB = ['tower', 'spiral', 'zigzag', 'sky'];
const rise = r => r.plan.anchors.goal[1] - r.plan.anchors.spawn[1];
function fiveBuilds(request, seed) {
  const first = generateDiorama({ ...request, seed });
  return [first, ...[1, 2, 3, 4].map(vary => generateDiorama({ ...request, seed, vary, keepMet: fidelityScore(first.report), firstLayout: first.report.layout, firstStage: { objects: first.objects, plan: first.plan } }))];
}

test('the AI reading of 「頂上を目指す」 climbs on the first build and every press, and keeps its fidelity', () => {
  const builds = fiveBuilds({ text: '溶岩の火山で頂上を目指す', mode: 'athletic', blueprint: SAVED.a3 }, 133276842);
  for (const r of builds) {
    assert.ok(CLIMB.includes(r.report.layout), r.report.layout);
    assert.ok(fidelityScore(r.report) >= fidelityScore(builds[0].report), `${r.report.layout} ${fidelityScore(r.report)}`);
    assert.ok(r.report.checks.every(c => c.ok));
  }
});

test('a climb asked for ends at least 7 m above the start (spiral and zigzag gain 1 m a side)', () => {
  for (const seed of [133276842, 1168084347, 1184861966]) for (const vary of [0, 1, 2]) {
    const r = generateDiorama({ text: '溶岩の火山で頂上を目指す', mode: 'athletic', seed, vary });
    assert.ok(rise(r) >= 7, `${seed}/${vary} ${r.report.layout} ${rise(r)}`);
  }
});

test('the house walk starts facing an open door and walks on (not into the wall)', () => {
  for (const seed of [1, 2, 3, 2108122301]) {
    const r = generateDiorama({ text: '古いお屋敷の中を、部屋をめぐって探索する', mode: 'free', seed });
    assert.equal(r.report.layout, 'mansion');
    const w = walkFromStart(r);
    // (2026-12-04, docs chapter 61: a house with a floor above often has its hall across a 4 m corridor from the entrance;
    // the first steps still go through the door and on, 5 m or more)
    assert.ok(w.metres >= 5, `${seed} ${JSON.stringify(w)}`);
  }
});

test('the start of the candy course and the snow station faces 5 m of open floor', () => {
  for (const [text, mode] of [['お菓子の国のアスレチック', 'athletic'], ['雪の駅でチーム戦', 'fps']]) for (const seed of [1, 2]) {
    const r = generateDiorama({ text, mode, seed });
    assert.ok(r.report.startView.clear >= 5, `${text} ${seed} ${JSON.stringify(r.report.startView)}`);
  }
});

test('a house sentence: the inside only with words for the inside, otherwise the outside with its roof', () => {
  assert.equal(interpretRequest('古いお屋敷の中を、部屋をめぐって探索する').layout, 'mansion');
  assert.equal(interpretRequest('古いお屋敷を探索').layout, 'mansion');
  assert.equal(interpretRequest('丘の上の古いお屋敷').layout, 'manor');
  assert.equal(interpretRequest('お屋敷の外観と庭を見て、玄関から入る').layout, 'manor');
  assert.equal(houseView('武家屋敷の並ぶ城下町', 'free', 'oldtown'), 'oldtown');
  assert.equal(houseView('遊園地を散歩。メリーゴーランドと観覧車とお化け屋敷がある。', 'free', 'islands'), 'islands');
  // the AI's inside of the house is the outside when the sentence does not say the inside; a8 said 探索 and stays inside
  assert.equal(generateDiorama({ text: '丘の上の古いお屋敷', mode: 'free', blueprint: SAVED.a8, seed: 1 }).report.layout, 'manor');
  assert.equal(generateDiorama({ text: '古いお屋敷を探索', mode: 'free', blueprint: SAVED.a8, seed: 1 }).report.layout, 'mansion');
});

test('the manor: in through the gate and the front door, every press stays the manor, the headline is the sentence', () => {
  const builds = fiveBuilds({ text: '丘の上の古いお屋敷', mode: 'free' }, 3);
  for (const r of builds) {
    assert.equal(r.report.layout, 'manor');
    assert.ok(r.report.checks.every(c => c.ok), JSON.stringify(r.report.checks));
    assert.equal(r.report.title, '丘の上の古いお屋敷');
    assert.match(r.report.hint, /部屋をめぐって/);
  }
  assert.ok(new Set(builds.map(r => JSON.stringify(r.report.skeleton))).size >= 3);
  assert.match(generateDiorama({ text: '古いお屋敷の中を、部屋をめぐって探索する', mode: 'free', seed: 1 }).report.hint, /外観と庭/);
});

test('no cue at all draws a bright world (「楽しいステージ」 was the volcano forge)', () => {
  for (const text of ['楽しいステージ', 'なにか作って', 'すごいやつ', 'おまかせで', 'かっこいいマップ']) {
    const r = generateDiorama({ text, seed: 1 });
    assert.ok(!['volcano_forge', 'scifi_station', 'canyon_dam'].includes(r.report.themeId), `${text} ${r.report.themeId}`);
  }
});

test('the joined forest and village: houses in the forest, and a press changes a stage type', () => {
  const text = '森を抜けて村に入り、村から丘の上の城へ';
  const first = generateJoined({ text, mode: 'free', seed: 1168084347 });
  const pressed = generateJoined({ text, mode: 'free', seed: 1168084347, vary: 1 });
  assert.equal(first.report.joined.stages[0].layout, 'forest');
  assert.match(first.report.story, /村（入口のまわりの土手に\d軒の家並み）/);
  assert.notDeepEqual(first.report.joined.stages.map(s => s.layout), pressed.report.joined.stages.map(s => s.layout));
  assert.ok(pressed.report.checks.every(c => c.ok));
});

test('the lighthouse of a harbour town stands at the sea on every press', () => {
  for (const seed of [977, 1954, 2931]) for (const vary of [1, 2, 3, 4]) {
    const r = generateDiorama({ text: '夜の港町、灯台を目印に一周', mode: 'free', seed, vary });
    const m = (r.report.story || '').match(/([^、。]*)に灯台が立ちます/);
    if (m) assert.match(m[1], /海ぎわ$/, `${seed}/${vary} ${m[0]}`);
  }
});
