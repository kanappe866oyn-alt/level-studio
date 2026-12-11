// Stage 1 (2026-11-16): the asked place as the scene's subject (src/diorama/prominence.js, the larger centre piece,
// scenery in patches, each room kind its own floor and furniture, the inside's colours).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { centrePieceProminence, sceneryProminence, roomDistinction, PROMINENT } from '../src/diorama/prominence.js';
import { extractContentsLocal, interiorFor } from '../src/diorama/contents.js';
import { Kit, landmark } from '../src/diorama/kit.js';
import { resolveTheme } from '../src/diorama/themes.js';
import { createRng } from '../src/diorama/rng.js';
import { pond } from '../src/diorama/kitMore.js';

const clean = r => r.report.checks.every(c => c.ok) && !r.report.repairs.length;
const tagged = (objects, tag) => objects.filter(o => o.role === 'diorama' && (o.diorama?.tags || []).includes(tag));

test('a landmark is only scaled for the asked kind, taller first, and turning shapes stay round', () => {
  const theme = resolveTheme('forest_village');
  const plain = new Kit(theme, createRng(1));
  const top0 = landmark(plain, theme, createRng(1), 'windmill', 6).top;
  const big = new Kit(theme, createRng(1));
  const top1 = landmark(big, { ...theme, landmarkScale: { h: 1, v: 1.5 }, landmarkScaleKind: 'windmill' }, createRng(1), 'windmill', 6).top;
  assert.ok(Math.abs(top1 - top0 * 1.5) < 1e-9);
  // the footprint (x, z) of the static base is unchanged when only the height grows
  assert.deepEqual(big.parts[0].s[0], plain.parts[0].s[0]);
  // the sails (animated) grow by the same factor in every direction
  const sail = plain.parts.findIndex(p => p.a !== undefined);
  assert.ok(Math.abs(big.parts[sail].s[0] - plain.parts[sail].s[0] * 1.5) < 1e-9);
  // another kind is left alone
  const other = new Kit(theme, createRng(1));
  assert.equal(landmark(other, { ...theme, landmarkScale: { h: 1.3, v: 1.6 }, landmarkScaleKind: 'church' }, createRng(1), 'windmill', 6).top, top0);
});

test('the asked centre piece reads as the subject in the overview and every check still passes', () => {
  for (const text of ['大きな風車がある花畑の丘を散歩したい', '観覧車が見える港町を歩く', '教会のある村で撃ち合い。墓地もある', '観覧車のまわりを跳んで回るアスレチック']) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), text);
    const kind = r.report.contents.asked.centerpiece;
    const p = centrePieceProminence(r.objects, r.report.camera, kind);
    assert.ok(p.prominent, `${text}: ${JSON.stringify(p)}`);
  }
});

test('climbing the asked tower: the tower course is the windmill itself', () => {
  const r = generateDiorama({ text: '風車の塔を登っていくコース' });
  assert.equal(r.report.layout, 'tower');
  assert.ok(clean(r));
  const towers = tagged(r.objects, 'windmill');
  assert.equal(towers.length, 1);
  assert.match(towers[0].name, /中央の塔/);
});

test('scenery is placed in patches that cover a share of the island', () => {
  const r = generateDiorama({ text: '紅葉の森を散歩する' });
  const s = sceneryProminence(r.objects, 'maple');
  assert.ok(s.groups <= PROMINENT.sceneryGroups && s.share >= PROMINENT.sceneryShare, JSON.stringify(s));
});

test('「たくさん」「並ぶ」 count for the thing they follow, not for every thing in the request', () => {
  const park = extractContentsLocal('桜並木と池のある公園');
  assert.equal(park.scenery.find(s => s.item === 'sakura').count, 8);
  assert.equal(park.scenery.find(s => s.item === 'pond').count, 0);
  const market = extractContentsLocal('木箱と樽が積まれた市場の通りを歩く');
  assert.equal(market.scenery.find(s => s.item === 'crate').count, 8);
});

test('the pond shows its water above the rim', () => {
  const k = new Kit(resolveTheme('canal_city'), createRng(2));
  pond(k, k.theme, createRng(2));
  const top = p => p.p[1] + p.s[1] / 2;
  const rim = k.parts[0], water = k.parts.find(p => p.m === 'water');
  assert.ok(top(water) > top(rim));
});

test('each asked room kind has its own floor and a piece of furniture no other kind has; the inside takes the place\'s colours', () => {
  const cases = [
    ['古いお屋敷の中を探検したい。寝室と台所と書斎がある', ['bedroom', 'kitchen', 'study'], 'mansion'],
    ['オフィスビルの中で戦うマップ。会議室が3つと社長室がある', ['meeting_room', 'office'], 'office'],
    ['病院の中で5対5。病室がたくさんあって、真ん中に広い待合室がある', ['ward'], 'hospital'],
  ];
  for (const [text, kinds, interior] of cases) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), text);
    assert.equal(r.report.contents.interior, interior);
    const d = roomDistinction(r.objects, kinds);
    for (const k of kinds) assert.ok(d[k].distinct, `${text} ${k}: ${JSON.stringify(d[k])}`);
  }
  // no rooms asked: no inside colours (the catalog's indoor maps keep the world's)
  assert.equal(interiorFor(null, '和風の屋敷の部屋と廊下で戦う屋内戦'), null);
});
