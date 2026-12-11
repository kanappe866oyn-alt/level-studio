// (2026-12-10, docs chapter 72) The fixes of recheck 11: the walker that stood past an unrailed edge (its body still on
// the higher floor) fell through every floor to under the island — the walker now stands on that edge (spatialGeometry
// ledge), the island's road over shallow water has a parapet, the high block's edge beside the stairs is closed, a start
// next to a post is moved off it, and a new check steps off every edge; E builds the lakeside village another way round
// the lake; a stone tower; the type line and headlines follow the sentence; one king's bedchamber and one chest; the
// cave's switch 「奥まで」 in its far end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama, sentenceTitle } from '../src/diorama/generate.js';
import { generateNovel } from '../src/diorama/novelBuild.js';
import { addPrint } from '../src/core/stageMemory.js';
import { stageFingerprint, stageSimilarity } from '../src/diorama/novelty.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { resolvePlayStart } from '../src/core/playStart.js';
import { buildNavigation, edgeFallSpots } from '../src/diorama/validate.js';
import { oneOf } from '../src/diorama/floorGraph.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';

const ISLAND = '港と砂浜と灯台の岬と裏山がある小さな島をまるごと';
const box = (id, p, s) => ({ id, type: 'box', role: 'platform', pos: p, size: s, rot: [0, 0, 0] });
// a 0.6 m road (z 0..10) beside a 0.25 m-deep shallow bed (z -10..0), as on island seed 19
const SEAM = [box('road', [0, -1.7, 5], [20, 4.6, 10]), box('bed', [0, -2.125, -5], [20, 3.75, 10])];

test('a walker whose middle is past an unrailed 0.85 m edge stands on it, and walks off it on to the floor below', () => {
  const w = createSpatialWorld(SEAM);
  let s = { x: 0.5, y: 0.6, z: -0.15, vy: 0 };
  for (let i = 0; i < 180; i++) s = advanceWalker(w, s, 0, 0, 1 / 60);
  assert.ok(Math.abs(s.y - 0.6) < 1e-6, `stood at ${s.y}`);
  for (let i = 0; i < 60; i++) s = advanceWalker(w, s, 0, -0.05, 1 / 60);
  assert.ok(Math.abs(s.y + 0.25) < 1e-6, `landed at ${s.y}`);
  // without the ledge (the old walker) it fell through
  const old = { ...w, ledge: undefined, support: undefined };
  let o = { x: 0.5, y: 0.6, z: -0.15, vy: 0 };
  for (let i = 0; i < 180; i++) o = advanceWalker(old, o, 0, 0, 1 / 60);
  assert.ok(o.y < -20);
});

test('the edges check steps off every edge with the game\'s walker, and finds the fall when the ledge is not there', () => {
  const nav = buildNavigation(SEAM);
  const s = nav.search(nav.nearest(0, 5, 0.6));
  assert.equal(edgeFallSpots(nav.world, nav, k => s.reached(k)).fell.length, 0);
  assert.equal(edgeFallSpots({ ...nav.world, ledge: undefined, support: undefined }, nav, k => s.reached(k)).fell.length, 1);
});

test('the island seeds that fell on the way to the back hill (17, 18, 19, 22, 34, 37): no seam, the edges check passes', () => {
  for (const seed of [17, 18, 19, 22, 34, 37]) {
    const r = generateDiorama({ text: ISLAND, seed });
    const e = r.report.checks.find(c => c.id === 'edges');
    assert.ok(e?.ok, `seed ${seed}: ${e?.detail}`);
    // and with the old walker too: the road over the shallow water has its parapet, the hill's edge by the stairs is closed
    const nav = buildNavigation(r.objects);
    const sp = r.plan.anchors.spawn;
    const from = nav.search(nav.nearest(sp[0], sp[2], sp[1]));
    const fell = edgeFallSpots({ ...nav.world, ledge: undefined }, nav, k => from.reached(k)).fell;
    assert.ok(fell.every(f => f.top < 0.7), `seed ${seed}: ${JSON.stringify(fell)}`);
  }
});

test('island seeds 17 and 19 are walked to every area the way the test play walks', () => {
  for (const seed of [17, 19]) {
    const rows = walkRooms(generateDiorama({ text: ISLAND, seed }));
    assert.deepEqual(rows.filter(x => !x.ok), [], `seed ${seed}`);
  }
});

test('a start that falls on a post is moved off it (「島をまるごと歩きたい」 seed 12)', () => {
  const r = generateDiorama({ text: '島をまるごと歩きたい', seed: 12 });
  const w = createSpatialWorld(r.objects);
  const st = resolvePlayStart(r.objects, w, r.report.playStart);
  assert.ok(!w.blocked(st[0], st[2], st[1]));
  let s = { x: st[0], y: st[1], z: st[2], vy: 0 };
  for (let i = 0; i < 60; i++) s = advanceWalker(w, s, 0, 0, 1 / 60);
  assert.ok(Math.abs(s.y - st[1]) < 0.01);
});

test('the lakeside village has three ways round its lake, built on a press and taken by E', () => {
  const a = generateDiorama({ text: '湖のほとりの小さな村を散歩する', seed: 1 });
  const b = generateDiorama({ text: '湖のほとりの小さな村を散歩する', seed: 1, vary: 1 });
  assert.ok(a.report.checks.every(c => c.ok) && b.report.checks.every(c => c.ok));
  // (a mirror is no other way round: the prints read the floor turned and mirrored)
  assert.ok(stageSimilarity(stageFingerprint(a), stageFingerprint(b)) < 0.75);
  // three ways round the lake (east lookout / west hill / north terrace), and E takes another one at least once
  const wayOf = r => { const j = JSON.stringify(r.objects); return j.includes('北の高台') ? 'north' : j.includes('西の見晴らしの丘') ? 'corner' : j.includes('東の見晴らし台') ? 'middle' : '?'; };
  let archive = [];
  let changed = 0;
  const ways = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const n = generateNovel({ text: '湖のほとりの小さな村を散歩する', seed }, archive);
    archive = addPrint(archive, { fp: n.fp, cell: n.cell });
    if (n.result.report.novelty?.changed) changed++;
    ways.add(wayOf(n.result));
  }
  assert.ok(changed >= 1, `changed ${changed}`);
  assert.deepEqual([...ways].sort(), ['corner', 'middle', 'north']);
});

test('one king\'s bedchamber in a castle and one chest in the cave, over many seeds and presses', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const r = generateDiorama({ text: 'お城の中を探検する', seed });
    const names = (r.plan.floorGraph?.rooms || []).filter(m => !/の(物置|奥)$/.test(m.name)).map(m => m.name.replace(/^(西|東)の/, ''));
    for (const n of new Set(names)) if (oneOf({ name: n })) assert.equal(names.filter(x => x === n).length, 1, `seed ${seed}: ${n}`);
  }
  for (const seed of [3, 7, 11]) for (const vary of [0, 1, 2, 3]) {
    const r = generateDiorama({ text: '洞窟の奥の宝を探して、鍵で扉を開ける', seed, vary });
    assert.equal(r.objects.filter(o => o.name === '宝箱').length, 1, `seed ${seed} press ${vary}`);
  }
});

test('「奥まで行くと近道が開く」 puts the switch in the cave\'s far chamber', () => {
  for (const seed of [1, 2, 5, 10]) {
    const r = generateDiorama({ text: '洞窟を探検して、奥まで行くと近道が開く', seed });
    const s = r.report.flow.steps.find(x => x.kind === 'shortcut');
    assert.equal(s?.opener, '奥の間', `seed ${seed}`);
  }
});

test('headlines and the type line follow the sentence', () => {
  assert.equal(sentenceTitle('氷の床を滑りながら進む、雪山のコース'), '雪山のコース');
  assert.equal(sentenceTitle('まず港町を歩いて、次に森の遺跡へ、最後は丘の上のお城'), '港町');
  assert.equal(sentenceTitle('川を挟んで撃ち合う'), '川を挟んで撃ち合い');
  assert.equal(sentenceTitle('右側に高い塔がある町'), '右側に高い塔がある町');
  assert.equal(sentenceTitle('峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ'), '峡谷の水門施設');
  const lake = generateDiorama({ text: '湖のほとりの小さな村を散歩する', seed: 1 });
  assert.equal(lake.report.themeShown, false);
  const f = generateDiorama({ text: '廃工場で撃ち合う', seed: 1 });
  assert.equal(f.report.themeShown, false);
  assert.notEqual(f.plan.variant?.look?.edge, 'water');
  assert.equal(generateDiorama({ text: '塔の中を上って屋上へ', seed: 2 }).report.layoutName, '建物の中を巡る（塔の部屋）');
});

test('a tower is built of stone with crenels on its roof (looks only: its walls are where they were)', () => {
  const r = generateDiorama({ text: '塔の中を上って屋上へ', seed: 2 });
  const roof = r.objects.find(o => o.name === '屋上');
  const parts = roof.diorama.parts;
  assert.ok(parts.filter(p => p.tx === 'wall').length > 10);
  // crenels stand over the parapet's top (1.1 m over the deck)
  const deck = Math.min(...roof.diorama.colliders.map(c => c.p[1] + c.s[1] / 2));
  assert.ok(parts.some(p => p.p[1] - p.s[1] / 2 >= deck + 1.05));
});
