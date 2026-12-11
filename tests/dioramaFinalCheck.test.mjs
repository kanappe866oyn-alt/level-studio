// docs chapter 47: the findings of the first-time viewer's final check (最終チェック_2026-11-23.md).
import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { joinAreas } from '../src/diorama/join.js';
import { extractLayoutLocal, extractRequirementsLocal } from '../src/diorama/requirements.js';
import { readSkeletonLocal, tsu, plainNames, shapeName } from '../src/diorama/skeleton.js';
import { optimizeGeometryForExport, bytesOf } from '../src/core/glbOptimize.js';
import { mergeParts } from '../src/diorama/render/geometry.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';

const pressSeeds = () => { const s = [measuringSeed(0)]; for (let i = 1; i < 5; i++) s.push(editorSeed({ variation: true, previousSeed: s[i - 1] })); return s; };
const saved = (() => { try { return JSON.parse(fs.readFileSync(fixture('output/skeleton-2026-11-18/stage2-ai/blueprints.json'), 'utf8')); } catch { return null; } })();
// the AI's reading of 「お菓子の国のアスレチック」 (saved 2026-11-19): the factory with belts, gears, springs and lifts
const CANDY_AI = saved?.sa13 || { mode: 'athletic', theme: 'candy_land', layout: 'factory', modules: ['conveyor', 'gears', 'spring', 'lift'], requirements: [] };

test('AI-read obstacles no longer keep every press the same type: the presses are assembled courses carrying them', () => {
  const seeds = pressSeeds();
  const builds = seeds.map((seed, i) => generateDiorama({ text: 'お菓子の国のアスレチック', mode: 'athletic', blueprint: CANDY_AI, seed, ...(i ? { vary: i } : {}) }));
  assert.equal(builds[0].report.layout, 'factory');
  for (const r of builds.slice(1)) {
    assert.equal(r.report.layout, 'assembled');
    assert.ok(r.report.checks.every(c => c.ok));
  }
  // the asked obstacles come first among the sections
  const sections = builds.slice(1).flatMap(r => r.report.assembly.sections || []);
  assert.ok(sections.some(s => /ベルト|歯車|バネ|リフト|昇降/.test(s)), sections.join(','));
});

test('a request for the inside of a building stays inside on every press', () => {
  const seeds = pressSeeds();
  for (let i = 0; i < 5; i++) {
    const r = generateDiorama({ text: '古いお屋敷の中を、部屋をめぐって探索する', mode: 'free', seed: seeds[i], ...(i ? { vary: i } : {}) });
    assert.equal(r.report.layout, 'mansion', `press ${i}`);
  }
});

test('the local reading places areas by compass words, and the card judges them', () => {
  const sk = readSkeletonLocal('中央に噴水の広場、北に市場、東に神社がある桜の城下町を散歩する');
  assert.equal(sk.shape, 'cross');
  assert.deepEqual(sk.areas.filter(a => a.at !== 'any').map(a => `${a.role}@${a.at}`).sort(), ['市場@back', '広場@center', '神社@right']);
  for (const seed of [1, 2, 3]) {
    const r = generateDiorama({ text: '中央に噴水の広場、北に市場、東に神社がある桜の城下町を散歩する', mode: 'free', seed });
    const at = r.report.fidelity.items.filter(i => i.kind === 'layout');
    assert.equal(at.length, 3);
    assert.ok(at.every(i => i.status === 'met'), at.map(i => i.reason).join(' / '));
  }
});

test('climbing words keep a course from going down, and are judged by the heights', () => {
  assert.deepEqual(extractLayoutLocal('溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック').map(q => q.value), ['rise']);
  for (let seed = 1; seed <= 12; seed++) {
    const r = generateDiorama({ text: '溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック', mode: 'athletic', seed: seed * 7919 });
    assert.notEqual(r.report.layout, 'descent');
  }
});

test('compass words that cannot be placed are said to be unread, not 「指定なし」', () => {
  const q = extractLayoutLocal('右側に高い塔がある町');
  assert.deepEqual(q.map(x => x.value), ['unread']);
  const r = generateDiorama({ text: '右側に高い塔がある町', mode: 'free', seed: 3 });
  assert.equal(r.report.fidelity.items[0].status, 'unknown');
});

test('a journey of places read locally becomes joined stages', () => {
  const { areas } = joinAreas('森を抜けて村に入り、村から丘の上の城へ向かう冒険', { mode: 'free' });
  assert.ok(areas.length >= 2, JSON.stringify(areas));
  assert.ok(/城/.test(areas[areas.length - 1]));
  // one place along one street is still one stage
  assert.equal(joinAreas('石畳の路地を通って広場へ', { mode: 'free' }).areas.length, 1);
});

test('a way of playing with no pieces yet is read and reported as not built', () => {
  assert.deepEqual(extractRequirementsLocal('学校の校舎と校庭で、2チームが旗を取り合う対戦').filter(q => q.kind === 'play').map(q => q.value), ['none']);
  const r = generateDiorama({ text: '学校の校舎と校庭で、2チームが旗を取り合う対戦', mode: 'fps', seed: 4 });
  const item = r.report.fidelity.items.find(i => i.kind === 'play');
  assert.equal(item.status, 'missed');
  assert.ok(item.cannotBuild);
});

test('a harbour town with a lighthouse puts it at the sea', () => {
  const seeds = pressSeeds();
  for (let i = 1; i < 5; i++) {
    const r = generateDiorama({ text: '夜の港町で、灯台を目印に一周できる街', mode: 'free', seed: seeds[i], vary: i });
    if (r.report.layout !== 'assembled') continue;
    const lm = r.objects.find(o => o.diorama?.kind === 'landmark');
    // the tile map (2 m cells, centred): water ('~') within 7 m of the lighthouse (an island's middle: within 14 m)
    const rows = r.report.map.split(String.fromCharCode(10)), W = rows[0].length * 2, D = rows.length * 2;
    const c0 = Math.floor((lm.pos[0] + W / 2) / 2), r0 = Math.floor((lm.pos[2] + D / 2) / 2), reach = r.report.assembly.shape === 'islands' ? 7 : 4;
    let near = false;
    for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) if (rows[r0 + dr]?.[c0 + dc] === '~') near = true;
    assert.ok(near, `press ${i}: no water near the lighthouse`);
    assert.ok(r.report.checks.every(c => c.ok));
  }
});

test('card words: no 「10つ」, no numbered names in a town description, FPS shape names match three lanes', () => {
  assert.equal(tsu(3), '3つ');
  assert.equal(tsu(10), '10');
  assert.deepEqual(plainNames([{ role: '広場', name: '広場' }, { role: '広場', name: '広場10' }, { role: '市場', name: '市場' }]), ['広場', '市場']);
  assert.notEqual(shapeName('fps', 'line'), '細長い一本道');
  for (const seed of [1, 2, 3, 4]) {
    const r = generateDiorama({ text: '夜の港町で、灯台を目印に一周できる街', mode: 'free', seed, vary: 4 });
    assert.ok(!/[0-9]+つ/.test(r.report.story.replace(/[1-9]つ/g, '')), r.report.story);
  }
});

test('the GLB copy is smaller and keeps the same positions', () => {
  const r = generateDiorama({ text: '雪に埋もれた山あいの駅で、線路をはさんで撃ち合うチーム戦', mode: 'fps', seed: 5 });
  const piece = r.objects.find(o => o.diorama?.kind === 'terrain');
  const [m] = mergeParts(piece.diorama.parts);
  const g = optimizeGeometryForExport(m.geometry);
  assert.ok(bytesOf(g) < bytesOf(m.geometry) * 0.7, `${bytesOf(g)} vs ${bytesOf(m.geometry)}`);
  m.geometry.computeBoundingBox(); g.computeBoundingBox();
  assert.deepEqual(g.boundingBox.min.toArray().map(v => Math.round(v * 1000)), m.geometry.boundingBox.min.toArray().map(v => Math.round(v * 1000)));
  assert.equal(g.getAttribute('uv'), undefined);
  assert.ok(g.getAttribute('color').array instanceof Uint8Array);
});
