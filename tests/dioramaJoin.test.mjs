// Joining stages (2026-11-18, docs chapter 43): a request naming several areas in order becomes one stage per area,
// joined by bridges and walked as one (src/diorama/join.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { joinAreas, splitParts, moveObjects, generateJoined, generateWorld } from '../src/diorama/join.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { analyzeStage } from '../src/diorama/validate.js';
import { JOIN_PROMPTS } from '../tools/diorama_join_prompts.mjs';

test('reading the areas: orders of places split, steps of one course and one place do not', () => {
  for (const p of JOIN_PROMPTS) {
    const n = joinAreas(p.text).areas.length;
    if (p.want.single) assert.equal(n, 1, p.id);
    else if (p.id !== 'j10') assert.equal(n, p.want.areas.length, p.id);
  }
  for (const t of ['石畳の路地を通って広場へ', '運河の橋を渡って市場へ行く', '公園の遊具を渡っていくアスレチック。ジャングルジムを登る',
    '子ども向けのやさしいアスレチックで、空に浮かぶおもちゃの国が舞台。最初はベルトコンベアで流れてくるブロックをよけ、次に回る歯車に乗り、最後はリフトで時計塔の上まで行ってスターを取る。']) {
    assert.equal(joinAreas(t).areas.length, 1, t);
  }
  assert.deepEqual([...splitParts('遊園地 → 動物園 → 水族館')], ['遊園地', '動物園', '水族館']);
  assert.equal(joinAreas('まず雪山で戦って、次に砂漠で戦う').mode, 'fps');
  assert.equal(joinAreas('まず雪山で戦って、次に砂漠で戦う').areas.length, 1);
});

test('no request of the earlier sets and the catalog is split', async () => {
  const dir = new URL('../tools/', import.meta.url);
  const files = fs.readdirSync(dir).filter(f => /^diorama_.*prompts\.mjs$/.test(f) && f !== 'diorama_join_prompts.mjs');
  let n = 0;
  for (const f of files) {
    const mod = await import(new URL(f, dir));
    for (const list of Object.values(mod)) if (Array.isArray(list)) for (const p of list) {
      const text = typeof p === 'string' ? p : p.text;
      if (!text) continue;
      n++;
      assert.equal(joinAreas(text, p.mode && p.mode !== 'auto' ? { mode: p.mode } : {}).areas.length, 1, `${f}: ${text}`);
    }
  }
  assert.ok(n > 300, String(n));
});

test('moving and turning a stage keeps it walkable (exact quarter turns)', () => {
  const r = generateDiorama({ text: '運河の街を散歩する', seed: 5 });
  for (const q of [0, 1, 2, 3]) {
    const d = [37.5, 1.25, -12];
    const objs = moveObjects(r.objects, q, d, 'x_');
    const mv = p => { const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][q]; return [p[0] * c + p[2] * s + d[0], p[1] + d[1], -p[0] * s + p[2] * c + d[2]]; };
    const plan = { ...r.plan, anchors: { spawn: mv(r.plan.anchors.spawn), goal: mv(r.plan.anchors.goal) }, districts: r.plan.districts.map(ds => ({ ...ds, p: mv(ds.p) })), routes: undefined, customChecks: undefined };
    const reach = analyzeStage(objs, plan).checks.find(c => c.id === 'reach');
    assert.ok(reach.ok, `${q}: ${reach.detail}`);
  }
  assert.deepEqual(moveObjects(r.objects, 0, [0, 0, 0], '').map(o => o.pos), r.objects.map(o => o.pos));
});

test('joined worlds: every area walked from the first start, islands apart, one start and one goal', () => {
  for (const id of ['j01', 'j04', 'j07']) {
    const p = JOIN_PROMPTS.find(x => x.id === id);
    const r = generateWorld({ text: p.text });
    assert.equal(r.report.layout, 'joined');
    assert.equal(r.report.joined.stages.length, p.want.areas.length);
    assert.ok(r.report.joined.walk.ok, `${id}: ${r.report.joined.walk.detail}`);
    assert.ok(r.report.checks.every(c => c.ok), `${id}: ${r.report.checks.filter(c => !c.ok).map(c => c.id).join(',')}`);
    assert.equal(r.objects.filter(o => o.role === 'spawn').length, 1);
    assert.equal(r.objects.filter(o => o.role === 'goal').length, 1);
    assert.equal(r.objects.filter(o => /^つなぎの橋/.test(o.name)).length, p.want.areas.length - 1);
    assert.equal(new Set(r.objects.map(o => o.id)).size, r.objects.length);
  }
  // the same words build the same world
  const hash = r => createHash('sha1').update(JSON.stringify(r.objects.map(o => [o.id, o.pos, o.size]))).digest('hex');
  const t = JOIN_PROMPTS[1].text;
  assert.equal(hash(generateWorld({ text: t })), hash(generateWorld({ text: t })));
  // a single place, FPS, and noJoin stay one stage
  assert.notEqual(generateWorld({ text: '港町から灯台が見える海辺' }).report.layout, 'joined');
  assert.notEqual(generateWorld({ text: '港の倉庫街から客船へ移って撃ち合う' }).report.layout, 'joined');
  assert.notEqual(generateWorld({ text: JOIN_PROMPTS[0].text, noJoin: true }).report.layout, 'joined');
  assert.equal(generateJoined({ text: '港町から灯台が見える海辺' }), null);
});

test('a joined world keeps each area\'s sky: areas from the stage ids, the area under a point, the sky toward an island', async () => {
  const { joinedAreas, areaAt, skyColorToward, areasCenter } = await import('../src/diorama/areas.js');
  const r = generateWorld({ text: JOIN_PROMPTS[3].text });
  const areas = joinedAreas(r.objects);
  assert.equal(areas.length, 3);
  assert.deepEqual(areas.map(a => a.index), [0, 1, 2]);
  assert.ok(areas.every(a => a.env?.sky?.bg));
  for (const a of areas) assert.equal(areaAt(areas, a.cx, a.cz).index, a.index);
  const c = areasCenter(areas);
  // looking from the middle toward the first island, its sky dominates
  const toward = a => skyColorToward(areas, c, a.cx - c[0], a.cz - c[1]);
  const dist = (h1, h2) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const [x, y] = [p(h1), p(h2)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  assert.ok(dist(toward(areas[0]), areas[0].env.sky.bg) < dist(toward(areas[0]), areas[2].env.sky.bg));
  // one stage: no areas (its sky and light stay as they were)
  assert.deepEqual(joinedAreas(generateDiorama({ text: '運河の街を散歩する', seed: 5 }).objects), []);
  // the bridges carry their gates and cables
  const bridge = r.objects.find(o => /^つなぎの橋/.test(o.name));
  assert.ok(bridge.size[1] > 7, String(bridge.size));
});
