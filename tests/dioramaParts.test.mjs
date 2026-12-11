// Stage 3 (2026-11-16): parts that were 「まだありません」 (src/diorama/kitParts.js), their words, tags and the add list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { extractContentsLocal, SCENERY } from '../src/diorama/contents.js';
import { stageTags, TAGS } from '../src/diorama/tags.js';
import { addableFor } from '../src/diorama/editing.js';
import { Kit, landmark } from '../src/diorama/kit.js';
import { resolveTheme } from '../src/diorama/themes.js';
import { createRng } from '../src/diorama/rng.js';

const clean = r => r.report.checks.every(c => c.ok) && !r.report.repairs.length;

test('every new part builds with shapes and its own tag', () => {
  const theme = resolveTheme('canal_city');
  for (const kind of ['shrine', 'station', 'carousel']) {
    const k = new Kit(theme, createRng(1));
    landmark(k, theme, createRng(1), kind, 6);
    assert.ok(k.parts.length > 10 && k.tags.has(kind), kind);
    assert.ok(TAGS[kind], kind);
  }
  for (const item of ['torii', 'stone_lantern', 'train', 'slide', 'swing', 'jungle_gym', 'seesaw', 'coaster', 'tiered_fountain', 'statue_fountain', 'fish', 'treasure', 'car']) {
    const k = new Kit(theme, createRng(2));
    SCENERY[item].build(k, theme, createRng(2));
    assert.ok(k.parts.length > 2, item);
    assert.ok([...k.tags].some(t => TAGS[t]), item);
  }
});

test('the words find the parts, and the look-alikes do not', () => {
  const items = t => (extractContentsLocal(t)?.scenery || []).map(s => s.item);
  assert.deepEqual(items('すべり台とブランコとジャングルジムがある公園'), ['slide', 'swing', 'jungle_gym']);
  assert.ok(items('三段の大きな噴水がある広場').includes('tiered_fountain'));
  assert.ok(!items('三段の大きな噴水がある広場').includes('fountain'));
  assert.equal(extractContentsLocal('鳥居をくぐって山の上の神社へお参りする').centerpiece, 'shrine');
  assert.equal(extractContentsLocal('小さな駅があって、電車が止まっている田舎町').centerpiece, 'station');
  // 歯車・貨車・電車 are not parked cars
  for (const t of ['歯車とバネのアスレチック', '貨車を押し合う対戦', '電車が止まっている駅']) assert.ok(!items(t).includes('car'), t);
  assert.ok(items('車がたくさん止まっている駐車場で撃ち合う').includes('car'));
});

test('a request naming them builds them, every check still passing', () => {
  for (const [text, want] of [
    ['すべり台とブランコとジャングルジムがある公園', ['slide', 'swing', 'jungle_gym']],
    ['小さな駅があって、電車が止まっている田舎町', ['station', 'train']],
    ['メリーゴーランドとジェットコースターのある遊園地', ['carousel', 'coaster']],
    ['神社の境内で夏祭り。提灯と屋台が並ぶ', ['shrine', 'torii']],
  ]) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), text);
    const tags = stageTags(r.objects, r.report.layout);
    for (const w of want) assert.ok(tags.has(w), `${text}: ${w}`);
  }
});

test('the add list offers the new parts by mode', () => {
  const ids = m => addableFor(m).map(a => a.id);
  for (const id of ['torii', 'stone_lantern', 'grave', 'treasure']) for (const m of ['fps', 'free', 'athletic']) assert.ok(ids(m).includes(id), `${m} ${id}`);
  for (const id of ['slide', 'swing', 'jungle_gym', 'bars']) { assert.ok(ids('free').includes(id)); assert.ok(ids('athletic').includes(id)); assert.ok(!ids('fps').includes(id)); }
  assert.ok(ids('fps').includes('car') && !ids('athletic').includes('car'));
});
