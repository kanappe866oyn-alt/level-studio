// The type's numbers (tuning.js): size, length, difficulty and play time from the request turned into knobs, the
// course scale and the free / FPS spread, and the limits the card reports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tuningAsked, readTuning, resolveTuning, COURSE_SCALES, SPREADS } from '../src/diorama/tuning.js';
import { TUNING_TABLE } from '../src/diorama/tuningTable.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { readBlueprint, BLUEPRINT_SCHEMA } from '../src/diorama/ai.js';
import { CATALOG, catalogRequest } from '../src/diorama/catalog.js';

test('what the request asks for: the local reading and the AI field', () => {
  assert.deepEqual(tuningAsked({ text: '長い長いコース。30分くらい遊べるもの。' }), { minutes: 30, length: 'long' });
  assert.deepEqual(tuningAsked({ text: '夜の学校で、5対5で撃ち合いたい' }), { players: 5 });
  assert.deepEqual(tuningAsked({ text: '子どもが迷わないくらいの小さな町' }), { size: 'small' });
  assert.deepEqual(tuningAsked({ text: '静かな雪の村。小さな教会がある' }), {});
  // a course-shape word between the size word and the stage word
  assert.deepEqual(tuningAsked({ text: '長い長い螺旋コースのアスレチック' }), { length: 'long' });
  // the AI's field wins, its requirements fill the rest
  const bp = { tuning: { size: 'large' }, requirements: [{ kind: 'time', value: '20' }, { kind: 'size', value: 'small' }, { kind: 'difficulty', value: 'easy' }] };
  assert.deepEqual(tuningAsked({ text: 'x', blueprint: bp }), { size: 'large', minutes: 20, difficulty: 'easy' });
  assert.deepEqual(readTuning({ size: 'large', length: 'auto', difficulty: 'hard', minutes: 30.4, players: 0 }), { size: 'large', difficulty: 'hard', minutes: 30 });
  assert.equal(readTuning('x'), null);
  assert.deepEqual(readBlueprint({ mode: 'athletic', tuning: { size: 'auto', length: 'long', difficulty: 'auto', minutes: 0, players: 0 } }).tuning, { length: 'long' });
  assert.ok(BLUEPRINT_SCHEMA.required.includes('tuning'));
});

test('nothing asked for: every knob stays at its old value, and no catalog sentence asks for one', () => {
  const t = resolveTuning({ mode: 'athletic', layoutId: 'serpentine', asked: {} });
  assert.deepEqual(t.course, {});
  assert.equal(t.spread, 1);
  assert.deepEqual(t.limits, []);
  for (const e of CATALOG) assert.deepEqual(tuningAsked(catalogRequest(e)), {}, e.id);
});

test('the measured table: every type with a knob, scale 1 / spread 1 always allowed', () => {
  for (const [shape, row] of Object.entries(TUNING_TABLE.course)) {
    assert.ok(row[1]?.ok, shape);
    const ok = COURSE_SCALES.filter(s => row[s]?.ok && s >= 1);
    for (let i = 1; i < ok.length; i++) assert.ok(row[ok[i]].seconds >= row[ok[i - 1]].seconds * 0.95, `${shape} ${ok[i]}`);
  }
  for (const [layout, r] of Object.entries(TUNING_TABLE.spread)) {
    assert.ok(SPREADS.includes(r.min) && SPREADS.includes(r.max) && r.min <= 1 && r.max >= 1, layout);
  }
});

test('courses: time picks the island scale, with the limit reported; short trims sections; difficulty', () => {
  const long = resolveTuning({ mode: 'athletic', layoutId: 'serpentine', asked: { minutes: 30 } });
  const row = TUNING_TABLE.course.serpentine;
  const maxOk = Math.max(...COURSE_SCALES.filter(s => row[s].ok));
  assert.equal(long.course.scale, maxOk);
  assert.ok(long.limits.some(l => l.kind === 'time' && l.text === 'これ以上長くできません'));
  const five = resolveTuning({ mode: 'athletic', layoutId: 'serpentine', asked: { minutes: 5 } });
  assert.ok(row[five.course.scale || 1].seconds >= 300 * 0.9 || five.limits.length);
  assert.equal(resolveTuning({ mode: 'athletic', layoutId: 'loop', asked: { length: 'short' } }).course.count, 5);
  assert.equal(resolveTuning({ mode: 'athletic', layoutId: 'serpentine', asked: { size: 'small' } }).course.scale, 0.75);
  // a value whose checks failed is never chosen: the nearest passing one, and the card says why
  if (!TUNING_TABLE.course.loop[0.75].ok) {
    const t = resolveTuning({ mode: 'athletic', layoutId: 'loop', asked: { size: 'small' } });
    assert.equal(t.course.scale, undefined);
    assert.ok(t.limits.some(l => l.text === 'これ以上小さくできません'));
  }
  assert.deepEqual(resolveTuning({ mode: 'athletic', layoutId: 'loop', asked: { difficulty: 'easy' } }).course, { difficulty: 'easy', checkpointEvery: 2 });
  assert.equal(resolveTuning({ mode: 'athletic', layoutId: 'loop', asked: { difficulty: 'restart' } }).course.checkpointEvery, 999);
  for (const fixed of ['factory', 'sky', 'tiers', 'tower']) {
    const t = resolveTuning({ mode: 'athletic', layoutId: fixed, asked: { minutes: 30 } });
    assert.equal(t.course.scale, undefined, fixed);
    assert.ok(t.limits.some(l => l.text === '大きさや長さを変えられません'), fixed);
  }
});

test('free and FPS: size and head count pick a spread inside the measured range', () => {
  for (const [layout, r] of Object.entries(TUNING_TABLE.spread)) {
    const mode = r.seconds ? 'free' : 'fps';
    const big = resolveTuning({ mode, layoutId: layout, asked: { size: 'large' } });
    assert.ok(big.spread >= 1 && big.spread <= r.max, layout);
    if (r.max < 1.375) assert.ok(big.limits.some(l => l.kind === 'size'), layout);
    const small = resolveTuning({ mode, layoutId: layout, asked: { size: 'small' } });
    assert.ok(small.spread <= 1 && small.spread >= r.min, layout);
  }
  const fps = Object.keys(TUNING_TABLE.spread).find(l => !TUNING_TABLE.spread[l].seconds && TUNING_TABLE.spread[l].max >= 1.25);
  assert.equal(resolveTuning({ mode: 'fps', layoutId: fps, asked: { players: 8 } }).spread, 1.25);
  assert.equal(resolveTuning({ mode: 'fps', layoutId: fps, asked: { players: 5 } }).spread, 1);
});

test('a long course is longer, keeps its checks and says when it hit the limit', () => {
  const base = generateDiorama({ text: '蛇行コースのアスレチック', mode: 'athletic', layout: 'serpentine', seed: 7 });
  const long = generateDiorama({ text: '蛇行コースのアスレチック。30分くらい遊べるもの。', mode: 'athletic', layout: 'serpentine', seed: 7 });
  assert.ok(long.report.course.modules.length > base.report.course.modules.length * 2);
  assert.ok(long.report.metrics.pathLength > base.report.metrics.pathLength * 1.8);
  assert.ok(long.report.checks.every(c => c.ok));
  assert.equal(long.report.repairs.length, 0);
  const time = long.report.fidelity.items.find(i => i.kind === 'time');
  assert.match(time.reason, /^目安 約\d+分（依頼 30分・これ以上長くできません）$/);
  assert.ok(long.report.fidelity.playTime.seconds > base.report.fidelity.playTime.seconds * 2);
});

test('spread: heights stay, horizontal distances grow, a free town gets a taller landmark', () => {
  const e = CATALOG.find(x => x.mode === 'free' && x.layout === 'canal');
  const a = generateDiorama(catalogRequest(e));
  const b = generateDiorama({ ...catalogRequest(e), tuning: { spread: 1.25 } });
  assert.equal(b.report.tuning.applied.spread, 1.25);
  const pick = r => r.objects.find(o => o.name === '入口の門') || r.objects.find(o => o.diorama?.kind === 'building');
  const pa = pick(a), pb = pick(b);
  assert.ok(Math.abs(pb.pos[0] - pa.pos[0] * 1.25) < 0.01 && Math.abs(pb.pos[2] - pa.pos[2] * 1.25) < 0.01);
  assert.equal(pb.size[1], pa.size[1]);
  assert.ok(b.plan.anchors.landmarkTop[1] > a.plan.anchors.landmarkTop[1]);
  assert.ok(b.report.checks.every(c => c.ok));
  // the same request without knobs builds exactly the old stage
  const c = generateDiorama({ ...catalogRequest(e), tuning: {} });
  assert.equal(JSON.stringify(c.objects), JSON.stringify(a.objects));
});
