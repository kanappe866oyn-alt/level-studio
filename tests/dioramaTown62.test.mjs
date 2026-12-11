// (2026-12-07, docs chapter 62) A whole town or island from one sentence (src/diorama/town.js, plans/town.js,
// plans/townAreas.js, enterable.js) and the main buildings one walks into (buildingRules.js, floorGraph.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { townWanted, readTownLocal, readTown, townTitle, TOWN_SCHEMA } from '../src/diorama/town.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { buildingInsideFps } from '../src/diorama/interpret.js';
import { RULES, askedKind } from '../src/diorama/buildingMeasure.js';
import { BUILDING_RULES, BUILDING_KIND_IDS } from '../src/diorama/buildingRules.js';
import { BUILDINGS } from '../src/diorama/floorGraph.js';
import { blueprintPrompt } from '../src/diorama/ai.js';

test('town: the words that ask for a whole place, and the ones that do not', () => {
  for (const t of ['駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい', '港と砂浜と灯台の岬と裏山がある小さな島をまるごと作って', '田んぼと神社と古い家が並ぶ小さな村をまるごと', '坂の上に教会があって、下に市場と港がある坂の町をまるごと', '温泉街と寺と森のある山あいの町をまるごと散歩'])
    assert.equal(townWanted(t), true, t);
  for (const t of ['中央に噴水の広場、北に市場、東に神社がある桜の城下町を散歩する', 'お城の中を歩く', '城下町の通りを走る', '港の倉庫街で撃ち合い', '森→城→村の順に歩く', '温泉街の路地'])
    assert.equal(townWanted(t), false, t);
});

test('town: the local reading gives areas, heights, the place and its headline (no coordinates)', () => {
  const f = readTownLocal('坂の上に教会があって、下に市場と港がある坂の町をまるごと');
  assert.deepEqual(f.areas.map(a => [a.kind, a.height]), [['church', 'high'], ['market', 'level'], ['harbor', 'low']]);
  assert.equal(townTitle(f), '教会と市場と港の町');
  const v = readTownLocal('田んぼと神社と古い家が並ぶ小さな村をまるごと');
  assert.equal(v.scale, 'village');
  assert.equal(readTownLocal('港と砂浜と灯台の岬と裏山がある小さな島をまるごと作って').island, true);
  // the AI's form: only areas, links, sizes, heights, the place (the schema has no coordinate field)
  assert.ok(!JSON.stringify(TOWN_SCHEMA).match(/"(x|z|pos|position|coord)/));
  const r = readTown({ whole: true, scale: 'city', areas: [{ name: '駅前', kind: 'station', size: 'large', height: 'level' }, { name: 'x', kind: 'nope' }], links: [] });
  assert.equal(r.areas.length, 1);
  assert.ok(blueprintPrompt('町').includes('town'));
});

test('town: a village is built as the town type and passes its walk checks in every mode', () => {
  for (const mode of ['free', 'fps', 'athletic']) {
    const r = generateDiorama({ text: '田んぼと神社と古い家が並ぶ小さな村をまるごと', mode, seed: 11 });
    assert.equal(r.report.layout, 'town', mode);
    const bad = r.report.checks.filter(c => !c.ok);
    assert.deepEqual(bad.map(c => c.label), [], mode);
    assert.ok(r.plan.town.areas.length >= 3 && r.plan.town.enterables >= 2, mode);
    assert.ok(r.plan.town.size.every(v => v <= 500), `${mode} ${r.plan.town.size}`);
    assert.ok(r.report.checks.some(c => c.id === 'allRooms'), mode);
    if (mode === 'fps') assert.ok(r.report.checks.some(c => c.id === 'balance'));
    if (mode === 'athletic') assert.ok(r.report.checks.some(c => c.id === 'checkpoints'));
  }
});

test('town: a press of 「別の配置で作る」 stays a town and changes the layout', () => {
  const text = '港と砂浜と灯台の岬と裏山がある小さな島をまるごと作って';
  const a = generateDiorama({ text, mode: 'free', seed: 21 });
  const b = generateDiorama({ text, mode: 'free', seed: 22, vary: 1, firstLayout: a.report.layout });
  assert.equal(b.report.layout, 'town');
  assert.notEqual(JSON.stringify(a.plan.variant), JSON.stringify(b.plan.variant));
});

test('B: every main building has its rules, its rooms and its yardstick; 「〜の中」 is the inside', () => {
  for (const k of ['station', 'shop', 'bakery', 'cafe', 'diner', 'church', 'shrine', 'temple', 'factory', 'warehouse', 'lighthouse', 'tower', 'spacebase', 'library', 'museum']) {
    assert.ok(BUILDING_RULES[k], k);
    assert.ok(BUILDINGS[k], k);
    assert.ok(BUILDING_KIND_IDS.includes(k), k);
    if (k !== 'diner') assert.ok(RULES[k], k);
  }
  for (const [t, k] of [['古い教会の中を歩く', 'church'], ['神社の中を歩く', 'shrine'], ['パン屋の中を歩く', 'bakery'], ['灯台の中を上る', 'lighthouse']]) {
    assert.equal(buildingInsideFps(t, 'free', 'harbor'), 'mansion', t);
    assert.equal(askedKind(t), k, t);
  }
});

test('B: the inside of a church is a church (its chapel near the door, the vestry beside it)', () => {
  const r = generateDiorama({ text: '古い教会の中を歩く', mode: 'free', seed: 5 });
  assert.equal(r.report.layout, 'mansion');
  assert.equal(r.plan.floorGraph.building, 'church');
  const names = r.plan.floorGraph.rooms.map(m => m.name);
  assert.ok(names.includes('礼拝堂') && names.includes('聖具室'), names.join(' '));
  assert.ok(r.report.checks.every(c => c.ok));
});

test('town: a big city in every mode stays within 500 m and its course reaches every checkpoint', () => {
  for (const mode of ['fps', 'athletic']) {
    const r = generateDiorama({ text: '駅と病院とオフィス街と公園がある都会の街全体', mode, seed: 1235194823 });
    assert.equal(r.report.layout, 'town', mode);
    assert.deepEqual(r.report.checks.filter(c => !c.ok).map(c => c.label), [], mode);
    assert.ok(r.plan.town.size.every(v => v <= 500), `${mode} ${r.plan.town.size}`);
  }
});
