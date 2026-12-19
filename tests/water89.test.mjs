import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { wantsCourseWater, waterNamedCourse } from '../src/diorama/courseWaterIntent.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { dioramaHazards } from '../src/diorama/collision.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { liquidType } from '../src/core/water.js';
import { requirementsFor, judgeFidelity } from '../src/diorama/fidelity.js';
import { WATER89_TEXTS } from '../tools/water89_cases.mjs';
import { BLUEPRINT_SCHEMA, readBlueprint } from '../src/diorama/ai.js';

test('水上の言い換えと否定を読み、潜水だけの依頼とは分ける', () => {
  for (const t of WATER89_TEXTS) assert.ok(wantsCourseWater(t), t);
  for (const t of ['水なしの飛び石コース','水のないコース','水は不要な足場','水を使わないコース','without water','途中で潜るアスレチック','水中トンネルを抜ける','水族館の部屋','宇宙港の足場','枯れ川の前哨基地']) assert.equal(wantsCourseWater(t), false, t);
  assert.ok(wantsCourseWater('水なしの部屋を出て、川を渡るコース'));
  for (const t of ['海の底を進む','氷の下の海の水中ステージ','湖底の古い村の水中ステージ']) {
    assert.equal(wantsCourseWater(t),false,t);
    assert.ok(!requirementsFor({text:t},'athletic').list.some(q=>q.value==='course_water'),t);
  }
});

test('水上を頼むと本物の落ちる水と、短い反映表示を作る', () => {
  for (const text of WATER89_TEXTS.slice(0,28)) {
    const r = generateDiorama({text,mode:'athletic',seed:3});
    const hs = dioramaHazards(r.objects).filter(h=>liquidType(h)==='water' && h.waterKind==='fall');
    assert.ok(hs.length, text);
    assert.ok(r.objects.some(o=>o.diorama?.parts?.some(p=>p.m==='water'&&p.waterKind==='fall'&&liquidType(p)==='water')), text);
    assert.equal(r.report.fidelity.items.find(q=>q.value==='course_water')?.status,'met',text);
    assert.match(r.report.layoutName,/水上/,text);
    assert.ok(r.report.checks.every(c=>c.ok),text);
  }
});

test('水の名前の型には文で水を重ねて指定しなくても水がある', () => {
  assert.ok(waterNamedCourse(LAYOUTS.athletic.out_aqueduct_bend));
  assert.equal(waterNamedCourse(LAYOUTS.athletic.sky),false);
  for (const [layout,def] of Object.entries(LAYOUTS.athletic).filter(([,d])=>waterNamedCourse(d))) {
    const r=generateDiorama({text:'アスレチック',mode:'athletic',layout,seed:2});
    assert.ok(dioramaHazards(r.objects).some(h=>h.liquidType==='water'&&h.waterKind==='fall'),layout);
    assert.ok(r.report.checks.every(c=>c.ok),layout);
  }
});

test('他の世界の指定を保ち、工場・お菓子・火山でも水の材質を使う', () => {
  for (const [word,theme] of [['お菓子の国','candy_land'],['おもちゃ工場','toy_factory'],['火山','volcano_forge'],['宇宙ステーション','scifi_station']]) {
    const text=`${word}の水の上を跳んで渡るコース`;
    for (const blueprint of [undefined,{mode:'athletic',theme:'toy_factory',layout:'factory',requirements:[]}]) {
      const r=generateDiorama({text,mode:'athletic',seed:1,blueprint});
      assert.equal(r.report.themeId,theme,text);
      const water=r.objects.flatMap(o=>o.diorama?.parts||[]).filter(p=>p.m==='water'&&p.waterKind==='fall');
      assert.ok(water.length);assert.ok(water.every(p=>liquidType(p)==='water'));
    }
  }
});

test('途中で潜る時は両方、全水中だけの時は従来の水中ステージを保つ', () => {
  const r=generateDiorama({text:WATER89_TEXTS[28],mode:'athletic',seed:7});
  const hs=dioramaHazards(r.objects);
  assert.ok(hs.some(h=>h.waterKind==='fall'&&h.liquidType==='water'));
  assert.ok(hs.some(h=>h.waterKind==='dive'));
  assert.ok(r.report.checks.find(c=>c.id==='dive')?.ok);
  const u=generateDiorama({text:'さんご礁の水中ステージ',mode:'athletic',seed:7});
  assert.ok(u.plan.underwater);assert.ok(!u.plan.courseWater);
});

test('反映は実物の水面と危険の箱で判定し、削除後に成功と言わない', () => {
  const text=WATER89_TEXTS[0],r=generateDiorama({text,mode:'athletic',seed:1});
  const requirements=requirementsFor({text},'athletic').list;
  for (const strip of ['parts','hazards']) {
    const objects=r.objects.map(o=>({...o,diorama:o.diorama?{...o.diorama,[strip]:[]}:undefined}));
    const f=judgeFidelity({requirements,objects,report:r.report,plan:r.plan});
    assert.equal(f.items.find(q=>q.value==='course_water').status,'missed');
  }
});

test('自由とFPSの水はこの追加で水上コースへ切り替えない', () => {
  for (const mode of ['free','fps']) {
    const r=generateDiorama({text:'川と橋のある町',mode,seed:7});
    assert.ok(!r.plan.courseWater);
    assert.ok(!r.report.fidelity.items.some(q=>q.value==='course_water'));
    const w=createSpatialWorld(r.objects,{swimming:mode==='free'});
    assert.ok(w);
  }
});

test('AIは普通の文字列で受け取り、水上を全水中へ取り違えない', () => {
  assert.deepEqual(BLUEPRINT_SCHEMA.properties.layout,{type:'string'});
  const text='水の上を跳んで渡るコース';
  const blueprint=readBlueprint({mode:'athletic',theme:'toy_factory',layout:'水中ステージ',requirements:[]});
  const r=generateDiorama({text,mode:'athletic',seed:4,blueprint});
  assert.ok(!r.plan.underwater);
  assert.ok(dioramaHazards(r.objects).some(h=>h.liquidType==='water'&&h.waterKind==='fall'));
  assert.equal(r.report.themeId,'forest_village');
  assert.equal(r.report.fidelity.items.find(q=>q.value==='course_water').status,'met');
});
