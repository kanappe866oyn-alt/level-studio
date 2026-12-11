// Stage 4 (2026-11-16): the rooms course (furniture as footholds), the outside of a building with a way in, and room
// counts that follow the request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { extractContentsLocal } from '../src/diorama/contents.js';

const clean = r => r.report.checks.every(c => c.ok) && !r.report.repairs.length;
const rooms = (r, kind) => r.objects.filter(o => o.role === 'diorama' && o.diorama?.kind === 'building' && (o.diorama.tags || []).includes(kind)).length;

test('the new types are only asked for: a request with no type words never lands on them', () => {
  for (const [mode, id] of [['athletic', 'rooms'], ['free', 'manor'], ['free', 'campus']]) assert.ok(LAYOUTS[mode][id]?.askOnly, id);
  for (let seed = 1; seed <= 12; seed++) for (const mode of ['free', 'athletic']) assert.ok(!['rooms', 'manor', 'campus'].includes(generateDiorama({ text: '', mode, seed, themeId: 'canal_city' }).report.layout));
});

test('the rooms course: every room crossed on furniture, the floor out of bounds, in every world', () => {
  const r = generateDiorama({ text: 'お屋敷の部屋を順番に抜けていくアスレチック。家具を足場にして進む' });
  assert.equal(r.report.layout, 'rooms');
  assert.ok(clean(r));
  assert.ok(r.report.checks.find(c => c.id === 'furniture_way').ok);
  for (const themeId of ['canal_city', 'toy_factory', 'haunted', 'school']) for (const seed of [1, 2]) {
    const s = generateDiorama({ text: '', mode: 'athletic', layout: 'rooms', themeId, seed });
    assert.ok(clean(s), `${themeId} ${seed}: ${s.report.checks.filter(c => !c.ok).map(c => c.id + ' ' + c.detail).join(', ')}`);
  }
  // one kind asked in a school: every room that kind
  const school = generateDiorama({ text: '学校の教室を机の上を跳んで次々に抜けていく' });
  assert.equal(rooms(school, 'classroom'), 9);
});

test('the outside of a building: walked round, entered by its front door', () => {
  for (const [text, layout, tag] of [['丘の上に建つ大きな洋館のまわりを歩いて、玄関から中に入りたい', 'manor', 'manor'], ['学校の校舎のまわりと校庭を歩いて、昇降口から入れる', 'campus', 'school']]) {
    const r = generateDiorama({ text });
    assert.equal(r.report.layout, layout, text);
    assert.ok(clean(r), text);
    assert.ok(r.report.checks.find(c => c.id === 'enter').ok, text);
    assert.ok(r.objects.some(o => (o.diorama?.tags || []).includes(tag)), text);
  }
});

test('room counts follow the request', () => {
  assert.equal(extractContentsLocal('教室が12個ある学校の中でチーム戦').rooms[0].count, 12);
  assert.equal(extractContentsLocal('病院の中で撃ち合い。病室がたくさんある').rooms[0].count, 10);
  for (const [text, kind, min] of [['病院の中で撃ち合い。病室がたくさんある', 'ward', 10], ['教室が12個ある学校の中でチーム戦', 'classroom', 12], ['会議室が8つあるオフィスで撃ち合う', 'meeting_room', 8]]) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), text);
    assert.ok(rooms(r, kind) >= min, `${text}: ${rooms(r, kind)}`);
  }
});
