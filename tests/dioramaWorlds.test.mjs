// Stage 2 (2026-11-16): six new worlds (themes.js askOnly), chosen by their words or the AI only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, PICKABLE_THEME_IDS } from '../src/diorama/themes.js';
import { interpretRequest } from '../src/diorama/interpret.js';
import { generateDiorama } from '../src/diorama/generate.js';

const NEW = ['amusement_park', 'school', 'undersea', 'neo_city', 'haunted', 'onsen_town'];
const clean = r => r.report.checks.every(c => c.ok) && !r.report.repairs.length;
const tagged = (objects, tag) => objects.filter(o => o.role === 'diorama' && (o.diorama?.tags || []).includes(tag));

test('the new worlds are never the random pick of a request with no cue', () => {
  for (const id of NEW) { assert.ok(THEMES[id]?.askOnly, id); assert.ok(!PICKABLE_THEME_IDS.includes(id), id); }
  assert.equal(PICKABLE_THEME_IDS.length, 40); // chapters 73 and 75 add 28 ordinary worlds
  for (const t of ['なにか', 'きれいなところ', 'asdf', 'すごいの作って']) assert.ok(!NEW.includes(interpretRequest(t).themeId), t);
});

test('a request about the place lands in its world, and the old words keep their old worlds', () => {
  const cases = [
    ['ジェットコースターと観覧車がある遊園地を歩きたい', 'amusement_park', 'free'],
    ['海底都市。サンゴと魚に囲まれたドームの街。', 'undersea'],
    ['ネオンが光る近未来の都市で撃ち合い', 'neo_city', 'fps'],
    ['湯けむりの立つ温泉街をのんびり歩く', 'onsen_town', 'free'],
    ['幽霊が出そうな不気味な村', 'haunted'],
    ['放課後の学校。校庭と校舎のまわりを散歩する', 'school', 'free'],
    // the old worlds' own words
    ['夜のサイバーな街並みの広場めぐり', 'canal_city'],
    ['桜の城下町を散策できる、五重塔のある町並み', 'japanese_town'],
    ['おもちゃ工場のアスレチック', 'toy_factory'],
  ];
  for (const [text, world, mode] of cases) {
    const r = interpretRequest(text);
    assert.equal(r.themeId, world, text);
    if (mode) assert.equal(r.mode, mode, text);
  }
  // 「お化け屋敷」 in an amusement park is a ride: no walk through a house
  assert.notEqual(generateDiorama({ text: '遊園地を散歩。メリーゴーランドと観覧車とお化け屋敷がある。' }).report.layout, 'mansion');
});

test('each new world builds in each mode on the first try, with its landmark and its own small things', () => {
  const marks = { amusement_park: 'ferris_wheel', school: 'school', undersea: 'dome', neo_city: 'skyscraper', haunted: 'manor', onsen_town: 'bathhouse' };
  const things = { amusement_park: 'balloon', school: 'bars', undersea: 'coral', neo_city: 'neon_sign', haunted: 'grave', onsen_town: 'steam' };
  for (const id of NEW) {
    const r = generateDiorama({ text: '', mode: 'free', themeId: id, seed: 3 });
    assert.ok(clean(r), id);
    assert.ok(tagged(r.objects, marks[id]).length >= 1, `${id} landmark`);
    assert.ok(tagged(r.objects, things[id]).length >= 1, `${id} ${things[id]}`);
    for (const mode of ['fps', 'athletic']) assert.ok(clean(generateDiorama({ text: '', mode, themeId: id, seed: 3 })), `${id} ${mode}`);
  }
});

test('the near-future city is night unless the request names a time', () => {
  assert.equal(interpretRequest('未来の街並みを見て回る').mood, 'night');
  assert.equal(interpretRequest('朝の未来の街並みを見て回る').mood, 'morning');
  assert.equal(interpretRequest('夜のサイバーな街並みの広場めぐり').mood, 'night');
});
