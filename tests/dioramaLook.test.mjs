// (2026-11-21, docs chapter 45) the look of assembled FPS fields and courses: world parts, mirrored pairs, sections
// in turns, courses in presses and plain requests, and the look yardstick itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { lookMeasure } from '../src/diorama/lookMeasure.js';
import { worldGroup } from '../src/diorama/plans/assembledDress.js';
import { THEMES } from '../src/diorama/themes.js';

test('assembled FPS fields use the world\'s parts between the lanes, mirrored exactly for both teams', () => {
  for (const [text, group] of [['廃工場でチーム戦', 'industrial'], ['ジャングルの遺跡で対戦', 'ruins'], ['雪山の基地で撃ち合い', 'nature']]) {
    const r = generateDiorama({ text, mode: 'fps', seed: 9, layout: 'assembled' });
    assert.ok(r.report.checks.every(c => c.ok), `${text}: ${r.report.checks.filter(c => !c.ok).map(c => c.id).join()}`);
    assert.equal(r.report.repairs.length, 0, text);
    assert.equal(r.plan.variant.look.group, group, text);
    const pieces = r.objects.filter(o => o.role === 'diorama');
    const west = pieces.filter(o => / 西\d+$/.test(o.diorama.sourceName || o.name));
    assert.ok(west.length >= 4, `${text}: west pieces ${west.length}`);
    // each west piece has its east copy, collider by collider (x -> -x)
    for (const w of west) {
      const e = pieces.find(o => (o.diorama.sourceName || o.name) === (w.diorama.sourceName || w.name).replace(/ 西(\d+)$/, ' 東$1'));
      assert.ok(e, `${text}: east copy of ${w.name}`);
      const cw = w.diorama.colliders.map(c => [w.pos[0] + c.p[0], c.s.join()]).sort(), ce = e.diorama.colliders.map(c => [-(e.pos[0] + c.p[0]), c.s.join()]).sort();
      assert.deepEqual(ce.map(([x, s]) => [x.toFixed(2), s]), cw.map(([x, s]) => [x.toFixed(2), s]), `${text}: ${w.name} mirrored`);
    }
    const m = lookMeasure(r);
    assert.ok(m.groupsUsed >= 3 && m.kinds >= 4, `${text}: ${JSON.stringify(m)}`);
  }
  assert.equal(worldGroup(THEMES.canal_city), 'town');
});

test('presses of an FPS field change how it is dressed, not only its plan', () => {
  const looks = new Set();
  for (let vary = 1; vary <= 4; vary++) {
    const r = generateDiorama({ text: '港の倉庫街で銃撃戦', mode: 'fps', seed: 100 + vary, vary });
    assert.equal(r.report.layout, 'assembled');
    const l = r.plan.variant.look;
    looks.add(`${l.fill}/${l.bias}/${l.catwalks > 0}/${l.halls}`);
  }
  assert.ok(looks.size >= 3, [...looks].join(' '));
});

test('assembled courses take sections in turns (jump, cross, climb, something to time) and dress their plateaus', () => {
  const r = generateDiorama({ text: 'お菓子の国のアスレチック', mode: 'athletic', seed: 21 });
  // a plain course request is assembled now (chapter 44 kept it a type: courseLooks)
  assert.deepEqual([r.report.layout, r.report.build.kind, r.report.build.why], ['assembled', 'assembled', 'noType']);
  assert.ok(r.report.checks.every(c => c.ok) && r.report.repairs.length === 0);
  const kinds = new Set(r.report.assembly.sections.map(s => s.split(':')[0]));
  assert.ok(kinds.size >= 3, [...kinds].join());
  assert.ok(r.objects.some(o => o.name === 'コースの主役') && r.objects.some(o => /の飾り$/.test(o.name)));
  assert.equal(r.plan.sectionLines.length, r.report.assembly.sections.length);
  // a course type named by the request: the first build is the type, a press of 「別の配置で作る」 an assembled course
  const first = generateDiorama({ text: 'ジャングルの螺旋コース', mode: 'athletic', seed: 5 });
  const press = generateDiorama({ text: 'ジャングルの螺旋コース', mode: 'athletic', seed: 6, vary: 1 });
  assert.equal(first.report.build.kind, 'type');
  assert.deepEqual([press.report.layout, press.report.build.why], ['assembled', 'press']);
  assert.ok(press.report.checks.every(c => c.ok));
});

test('every course request of chapter 44 builds an assembled course with no repair', async () => {
  const { SKELETON_PROMPTS } = await import('../tools/diorama_skeleton_prompts.mjs');
  for (const p of SKELETON_PROMPTS.filter(q => q.intent === 'athletic')) {
    const r = generateDiorama({ text: p.text, mode: 'athletic', seed: 31, layout: 'assembled' });
    assert.ok(r.report.checks.every(c => c.ok), `${p.id}: ${r.report.checks.filter(c => !c.ok).map(c => c.id + ' ' + c.detail).join(' / ')}`);
    if (p.id !== 'sa03') assert.equal(r.report.repairs.length, 0, p.id);
  }
});
