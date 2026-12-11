// (2026-11-18, docs chapter 44, stage 2) skeletons put together for a request: the reading of layout words, the choice
// between a type and an assembled skeleton, every shape in every mode passing its checks, and a saved stage rebuilding.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readSkeletonLocal, readSkeleton, skeletonFor } from '../src/diorama/skeleton.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { readBlueprint } from '../src/diorama/ai.js';
import { stageFloor, judgeLayout } from '../src/diorama/skeletonMeasure.js';

test('layout words are read without the AI', () => {
  assert.equal(readSkeletonLocal('L字に曲がった商店街').shape, 'L');
  assert.deepEqual([readSkeletonLocal('三つの島を橋で行き来できる漁村').shape, readSkeletonLocal('三つの島を橋で行き来できる漁村').count], ['islands', 3]);
  assert.equal(readSkeletonLocal('谷底の村から崖の上の見張り台まで歩いて登れる場所').shape, 'rise');
  assert.equal(readSkeletonLocal('中庭をぐるりと囲む修道院').shape, 'enclose');
  assert.equal(readSkeletonLocal('中庭を囲む屋根の上をぐるっと一周するアスレチック').shape, 'ring');
  assert.equal(readSkeletonLocal('川で二つに分かれた町').shape, 'split');
  assert.equal(readSkeletonLocal('細長い一本道の宿場町').shape, 'line');
  assert.equal(readSkeletonLocal('花畑と市場と森と港の四つのエリアがある町').count, 4);
  assert.equal(readSkeletonLocal('桜の咲く城下町を散歩したい'), null);
  const sides = readSkeletonLocal('片側が港、反対側が森になっている小さな町');
  assert.equal(sides.shape, 'split');
  assert.deepEqual(sides.areas.slice(0, 2).map(a => [a.role, a.at]), [['港', 'left'], ['森', 'right']]);
});

test('the AI field is read without coordinates, and the words fill what it left out', () => {
  const bp = readBlueprint({ mode: 'free', skeleton: { shape: 'L', count: 0, areas: [{ role: '市場', size: 'large', height: 'level', at: 'left', x: 3 }] } });
  assert.deepEqual(bp.skeleton, { shape: 'L', areas: [{ role: '市場', size: 'large', height: 'level', at: 'left' }] });
  assert.equal(readSkeleton({ shape: 'spiral', areas: 'x' }).shape, 'auto');
  const sk = skeletonFor({ text: '三つの島を跳んで渡ってゴールするコース', blueprint: { skeleton: { shape: 'auto', areas: [] } } }, 'athletic');
  assert.deepEqual([sk.shape, sk.count], ['islands', 3]);
});

test('a type when one fits, an assembled skeleton when a layout is asked or none fits', () => {
  const pick = (text, mode, extra = {}) => generateDiorama({ text, mode, ...extra }).report;
  assert.equal(pick('運河のある街並みを歩きたい', 'free').build.kind, 'type');
  assert.equal(pick('運河のある街並みを歩きたい', 'free').build.why, 'words');
  const plain = pick('静かな村を散歩', 'free');
  assert.deepEqual([plain.build.kind, plain.build.why, plain.layout], ['assembled', 'noType', 'assembled']);
  assert.equal(pick('L字に曲がった商店街をのんびり歩きたい', 'free').build.why, 'asked');
  // a type picked on the card stays that type
  assert.equal(pick('L字に曲がった商店街をのんびり歩きたい', 'free', { layout: 'canal' }).layout, 'canal');
  // obstacles named for a course keep the course types
  assert.equal(pick('ベルトコンベアと歯車のアスレチック', 'athletic').build.kind, 'type');
});

test('every shape in every mode passes its checks, with no repair', () => {
  const texts = {
    free: ['L字に曲がった商店街', 'U字の町', '中庭を囲む町', '池をぐるっと一周する広場', '広場を中心に四方へ道がのびる町', '三つの島を行き来する村', '川で二つに分かれた町', '段々に高くなる三つの台地の村', '細長い一本道の町', '静かな村'],
    athletic: ['L字に曲がるジャンプコース', 'Uの字に折り返すアスレチック', '三つの島を跳んで渡るコース', '谷底から崖の上まで登るアスレチック', 'うずまきのように回るアスレチック'],
    fps: ['中庭を囲む校舎で撃ち合い', '池をぐるっと囲む闘技場で撃ち合い', '三つの島で撃ち合い', '川で二つに分かれた町で撃ち合い', '崖の上の高台と谷底で撃ち合い', '十字の広場で撃ち合い', '雪の基地で撃ち合い'],
  };
  for (const [mode, list] of Object.entries(texts)) for (const text of list) {
    const r = generateDiorama({ text, mode, seed: 4242 });
    assert.equal(r.report.layout, 'assembled', `${mode} ${text}`);
    assert.ok(r.report.checks.every(c => c.ok), `${mode} ${text}: ${r.report.checks.filter(c => !c.ok).map(c => c.id + ' ' + c.detail).join(' / ')}`);
    assert.equal(r.report.repairs.length, 0, `${mode} ${text}`);
    assert.ok(r.report.gates?.entrances?.length >= 1 && r.report.gates?.exits?.length >= 1, `${mode} ${text} gates`);
  }
});

test('the asked layout is kept (judged on the built stage)', () => {
  for (const [text, mode, spec] of [['三つの島を橋で行き来できる漁村', 'free', { islands: 3 }], ['L字に曲がった商店街', 'free', { shape: 'L' }], ['谷底から崖の上まで登るアスレチック', 'athletic', { rise: true }], ['川で二つに分かれた町で撃ち合い', 'fps', { split: true }]]) {
    const r = generateDiorama({ text, mode, seed: 99 });
    const j = judgeLayout(spec, stageFloor(r), r.objects);
    assert.ok(j.ok, `${text}: ${JSON.stringify(j.items)}`);
  }
});

test('a saved assembled stage rebuilds exactly; another seed gives another skeleton', () => {
  const first = generateDiorama({ text: '静かな村を散歩', mode: 'free', seed: 777 });
  const again = generateDiorama({ text: '静かな村を散歩', mode: 'free', seed: first.report.seed, layout: first.report.layout });
  assert.equal(JSON.stringify(again.objects), JSON.stringify(first.objects));
  const other = generateDiorama({ text: '静かな村を散歩', mode: 'free', seed: 778 });
  assert.notEqual(other.report.map, first.report.map);
});
