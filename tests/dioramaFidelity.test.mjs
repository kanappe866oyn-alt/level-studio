// Requirements read from the request (requirements.js), tags on pieces (tags.js) and the check of whether the built
// stage kept them (fidelity.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractRequirementsLocal, readRequirements } from '../src/diorama/requirements.js';
import { judgeFidelity, estimatePlayTime, requirementsFor, stageFootprint, PLAY_TIME } from '../src/diorama/fidelity.js';
import { TAGS, tagsForPiece, stageTags, LAYOUT_TAGS } from '../src/diorama/tags.js';
import { SIZE_RANGES } from '../src/diorama/sizeRanges.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { blueprintPrompt, readBlueprint, BLUEPRINT_SCHEMA } from '../src/diorama/ai.js';
import { WALKING } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';

const values = (text, kind) => extractRequirementsLocal(text).filter(r => !kind || r.kind === kind).map(r => r.value);

test('local reading: numbers with a unit', () => {
  assert.deepEqual(values('長い長いコース。30分くらい遊べるもの。', 'time'), ['30']);
  assert.deepEqual(values('三十分で遊べる', 'time'), ['30']);
  assert.deepEqual(values('１時間遊べる', 'time'), ['60']);
  assert.deepEqual(values('夜の学校で、5対5で撃ち合いたい', 'players'), ['5v5']);
  assert.deepEqual(values('すぐ敵に出会える3対3用', 'players'), ['3v3']);
  assert.deepEqual(values('8人で遊べる', 'players'), ['8p']);
  assert.deepEqual(values('人形の家', 'players'), []);
  assert.deepEqual(values('3階建てのビル', 'size'), ['3floors']);
  assert.deepEqual(values('200mのコース', 'size'), ['200m']);
  const r = extractRequirementsLocal('5対5で撃ち合う')[0];
  assert.equal(r.source, 'local');
  assert.equal(r.quote, '5対5');
});

test('local reading: size words only when they describe the whole stage', () => {
  assert.deepEqual(values('小さなマップで、すぐ敵に出会える', 'size'), ['small']);
  assert.deepEqual(values('広大な砂漠で撃ち合う', 'size'), ['large']);
  assert.deepEqual(values('初心者向けの短いアスレチック', 'size'), ['short']);
  assert.deepEqual(values('長い長いコース', 'size'), ['long']);
  assert.deepEqual(values('子どもが迷わないくらいの小さな町', 'size'), ['small']);
  // one thing that is small or long is not the stage's size
  assert.deepEqual(values('静かな雪の村。小さな教会と、凍った池がある。'), []);
  assert.deepEqual(values('秋の紅葉がきれいな山寺。長い石段を登っていく。'), []);
  // no guessing at places or things without the AI
  assert.deepEqual(values('夜の学校。教室と廊下と体育館'), []);
});

test('AI requirements: only well-formed items are kept, unknown tags become none', () => {
  const got = readRequirements([
    { kind: 'place', quote: '競技場', value: 'stadium' },
    { kind: 'object', quote: '時計台', value: 'clocktower' },
    { kind: 'time', quote: '30分くらい', value: '30分' },
    { kind: 'size', quote: '広大な', value: 'LARGE' },
    { kind: 'players', quote: '5対5', value: '5v5' },
    { kind: 'play', quote: 'ベルトコンベア', value: 'conveyor' },
    // (hide became a way of playing on 2026-11-16, mechanics.js)
    { kind: 'play', quote: 'かくれんぼ', value: 'hide' },
    { kind: 'difficulty', quote: '初心者向け', value: 'easy' },
    { kind: 'mood', quote: '夜', value: 'night' },
    { kind: 'teleport', quote: '?', value: 'x' },
    'junk',
  ]);
  assert.deepEqual(got.map(r => `${r.kind}:${r.value}`), ['place:none', 'object:clocktower', 'time:30', 'size:large', 'players:5v5', 'play:conveyor', 'play:hide', 'difficulty:easy', 'mood:night']);
  assert.ok(got.every(r => r.source === 'ai'));
  assert.equal(readRequirements('not a list'), null);
  // the blueprint keeps them; the schema asks for them in the same call
  assert.equal(readBlueprint({ mode: 'free', requirements: [{ kind: 'object', quote: '風車', value: 'none' }] }).requirements.length, 1);
  assert.ok(BLUEPRINT_SCHEMA.required.includes('requirements'));
});

test('the requirements instructions come after every earlier instruction of the blueprint prompt', () => {
  const lines = blueprintPrompt('花畑と風車の村').split('\n');
  const palette = lines.findIndex(l => l.startsWith('palette:')), req = lines.findIndex(l => l.startsWith('requirements:'));
  assert.ok(palette > 0 && req > palette);
  // the tag list offered to the AI is the generator's own list
  assert.ok(lines.some(l => l.includes('clocktower=時計塔') && l.includes('lighthouse=灯台')));
});

test('tags: from the kit builders, the names and the map type, and they survive saving', () => {
  assert.deepEqual(tagsForPiece({ name: '灯台', kind: 'landmark', tags: [] }), ['lighthouse', 'tower']);
  assert.deepEqual(tagsForPiece({ name: '西の会議室', kind: 'building', tags: [] }), ['house', 'indoor', 'meeting_room', 'room']);
  assert.ok(tagsForPiece({ name: 'x', kind: 'terrain', tags: [] }, { base: 'snow' }).includes('snow'));
  assert.ok(Object.values(LAYOUT_TAGS).flat().every(t => TAGS[t]));
  const harbor = generateDiorama({ text: '灯台と桟橋のある海辺の港町を歩く', layout: 'harbor', mode: 'free', seed: 831 });
  const tags = stageTags(harbor.objects, harbor.report.layout);
  for (const t of ['lighthouse', 'pier', 'sea', 'house', 'bridge']) assert.ok(tags.has(t), t);
  assert.ok(harbor.objects.filter(o => o.diorama?.tags).every(o => o.diorama.tags.every(t => TAGS[t])));
  const saved = validateObjects(harbor.objects);
  assert.ok(saved.some(o => o.diorama?.tags?.includes('lighthouse')));
  const indoor = generateDiorama({ text: '屋内の部屋と廊下で撃ち合う', mode: 'fps', layout: 'indoor', seed: 5 });
  const it = stageTags(indoor.objects, 'indoor');
  for (const t of ['room', 'corridor', 'office', 'base']) assert.ok(it.has(t), t);
});

test('play time: athletic course and free stroll are estimated from the stage; FPS has no estimate', () => {
  assert.equal(PLAY_TIME.walk, WALKING.speed);
  const course = generateDiorama({ text: '長い長いコース。いろんな仕掛けが次々に出てくる、30分くらい遊べるもの。', mode: 'athletic', seed: 9 });
  const pt = course.report.fidelity.playTime;
  const m = course.report.metrics;
  const expected = m.pathLength / (WALKING.speed * PLAY_TIME.courseFactor) + m.jumps * PLAY_TIME.perJump + m.springs * PLAY_TIME.perSpring + (course.report.course?.modules?.length || 5) * PLAY_TIME.perSection;
  assert.ok(Math.abs(pt.seconds - expected) <= 2, `${pt.seconds} vs ${expected}`);
  const time = course.report.fidelity.items.find(i => i.kind === 'time');
  assert.equal(time.status, 'missed');
  // (stage 5, 2026-11-16: a course asked for 30 minutes is a type that can grow; it says when it reaches its limit)
  assert.match(time.reason, /^目安 約\d+分（依頼 30分(・この型の上限)?）$/);
  const town = generateDiorama({ text: '旧市街の広場を散策する', mode: 'free', layout: 'oldtown', seed: 3 });
  const st = town.report.fidelity.playTime;
  assert.equal(st.basis, 'free');
  assert.ok(st.seconds > 60 && st.seconds < 1800, String(st.seconds));
  const fps = generateDiorama({ text: '3ルートの撃ち合い', mode: 'fps', seed: 4 });
  assert.equal(fps.report.fidelity.playTime, null);
  assert.equal(estimatePlayTime({ mode: 'fps' }), null);
});

test('judging: tags, play, difficulty, mood, players and size', () => {
  const r = generateDiorama({ text: '夜の時計塔のアスレチック。ベルトコンベアがある、落ちたら最初から', mode: 'athletic', layout: 'serpentine', modules: ['conveyor', 'gears'], mood: 'night', seed: 11 });
  const reqs = [
    { kind: 'object', value: 'clocktower', quote: '時計塔' },
    { kind: 'object', value: 'none', quote: '風車' },
    { kind: 'object', value: 'lighthouse', quote: '灯台' },
    { kind: 'play', value: 'conveyor', quote: 'ベルトコンベア' },
    { kind: 'play', value: 'none', quote: '滑る床' },
    { kind: 'difficulty', value: 'restart', quote: '落ちたら最初から' },
    { kind: 'mood', value: 'night', quote: '夜' },
    { kind: 'mood', value: 'other', quote: 'ホラー' },
    { kind: 'players', value: '5v5', quote: '5対5' },
    { kind: 'other', value: 'x', quote: 'なにか' },
  ];
  const f = judgeFidelity({ requirements: reqs, source: 'ai', objects: r.objects, report: r.report, analysis: { metrics: r.report.metrics }, plan: null });
  const st = Object.fromEntries(f.items.map(i => [i.quote, i.status]));
  assert.equal(st['時計塔'], r.objects.some(o => o.diorama?.tags?.includes('clocktower')) ? 'met' : 'missed');
  assert.equal(st['風車'], 'missed');
  assert.equal(f.items.find(i => i.quote === '風車').reason, 'この部品はまだありません');
  assert.equal(st['灯台'], 'missed');
  assert.match(f.items.find(i => i.quote === '灯台').reason, /置かれていません/);
  assert.equal(st['ベルトコンベア'], 'met');
  // (2026-11-23, docs chapter 47) a way of playing with no pieces is said to be not built, not 「確かめられない」
  assert.equal(st['滑る床'], 'missed');
  assert.match(f.items.find(i => i.quote === '滑る床').reason, /まだ作れません/);
  assert.equal(st['落ちたら最初から'], r.report.metrics.checkpoints ? 'missed' : 'met');
  assert.equal(st['夜'], 'met');
  assert.equal(st['ホラー'], 'unknown');
  assert.equal(st['5対5'], 'unknown');
  assert.equal(st['なにか'], 'unknown');
  assert.equal(f.total, reqs.length);
  assert.equal(f.met + f.partial + f.missed + f.unknown, f.total);
  // FPS players: two teams, the size of the floor sets the head count
  const fps = generateDiorama({ text: '夜の学校で、5対5で撃ち合いたい', mode: 'fps', seed: 4 });
  const p = fps.report.fidelity.items.find(i => i.kind === 'players');
  assert.equal(p.source, 'local');
  assert.match(p.reason, /^2チームの対戦・広さの目安 \d+対\d+（依頼 5対5）$/);
  // size: the type cannot be made smaller (its lower bound): not a miss, said as the smallest of this type
  // (2026-12-10, docs chapter 71; it was 'missed' with 「島の広さ」 for a town)
  const small = generateDiorama({ text: '子どもが迷わないくらいの小さな町。', mode: 'free', layout: 'oldtown', seed: 2 });
  const s = small.report.fidelity.items.find(i => i.kind === 'size');
  assert.ok(Math.abs(stageFootprint(small.objects) - SIZE_RANGES.free.footprint.median) < SIZE_RANGES.free.footprint.median * 0.075);
  assert.equal(s.status, 'met');
  assert.match(s.reason, /^歩ける広さ \d+㎡（この型でいちばん狭い大きさで作りました。自由モードのマップの中では/);
});

test('the report says which reading the requirements came from', () => {
  assert.equal(requirementsFor({ text: '5対5' }).source, 'local');
  assert.equal(requirementsFor({ text: 'x', blueprint: { requirements: [] } }).source, 'ai');
  const local = generateDiorama({ text: '花畑と風車の村', mode: 'free', seed: 7 });
  assert.equal(local.report.fidelity.localOnly, true);
  assert.equal(local.report.fidelity.total, 0);
  const ai = generateDiorama({ text: '花畑と風車の村', blueprint: { mode: 'free', theme: 'forest_village', requirements: [{ kind: 'object', value: 'none', quote: '風車', source: 'ai' }, { kind: 'object', value: 'flower_field', quote: '花畑', source: 'ai' }] }, seed: 7 });
  assert.equal(ai.report.fidelity.source, 'ai');
  assert.equal(ai.report.fidelity.localOnly, false);
  assert.equal(ai.report.fidelity.items[0].status, 'missed');
  // judging changes nothing in the stage: the same request without a blueprint builds the same pieces
  const again = generateDiorama({ text: '花畑と風車の村', blueprint: { mode: 'free', theme: 'forest_village' }, seed: 7 });
  assert.equal(JSON.stringify(again.objects), JSON.stringify(ai.objects));
});

test('size ranges cover every mode and are ordered', () => {
  for (const mode of ['fps', 'free', 'athletic']) for (const [key, r] of Object.entries(SIZE_RANGES[mode])) {
    assert.ok(r.n > 10, `${mode} ${key}`);
    assert.ok(r.min <= r.low && r.low <= r.median && r.median <= r.high && r.high <= r.max, `${mode} ${key}`);
  }
});

// (2026-12-17, after publishing) the AI read 「渓谷」 as nothing and built the toy factory: the place word the local
// reading picked the world from is listed and judged, so the card says the world was not kept
const CANYON = 'ロープの橋と落ちる床を越えて渓谷を進むアスレチック';
const CANYON_AI = [{ kind: 'play', value: 'rope_bridge', quote: 'ロープの橋', source: 'ai' }, { kind: 'play', value: 'falling_floor', quote: '落ちる床', source: 'ai' }];
test('AI reading: a place word the AI dropped is listed and judged against the built world', () => {
  for (const seed of [1, 2, 3, 7, 11]) {
    const toy = generateDiorama({ text: CANYON, blueprint: { mode: 'athletic', theme: 'toy_factory', requirements: CANYON_AI }, seed });
    const item = toy.report.fidelity.items.find(i => i.quote === '渓谷');
    assert.ok(item, `seed ${seed}: 渓谷 is listed`);
    assert.equal(item.status, 'missed', `seed ${seed}: ${item.reason}`);
    assert.match(item.reason, /おもちゃ/);
    const canyon = generateDiorama({ text: CANYON, blueprint: { mode: 'athletic', theme: 'canyon_dam', requirements: CANYON_AI }, seed });
    // the canyon world is the asked one: nothing to add (the world's own word is not an item of its own)
    assert.equal(canyon.report.fidelity.items.some(i => i.quote === '渓谷'), false, `seed ${seed}: canyon world keeps 渓谷`);
  }
  // a word the AI already listed is not listed twice, and words inside the mode's own words are not added
  const listed = requirementsFor({ text: CANYON, blueprint: { theme: 'toy_factory', requirements: [...CANYON_AI, { kind: 'place', value: 'none', quote: '渓谷', source: 'ai' }] } }).list;
  assert.equal(listed.filter(r => String(r.quote).includes('渓谷')).length, 1);
  // the local reading (no AI) builds the world from the same word: nothing is added there
  assert.equal(requirementsFor({ text: CANYON }).list.some(r => r.quote === '渓谷'), false);
});

// (real AI, 2026-12-17) the AI listed 「渓谷」 as the valley tag and chose 紅葉の渓谷の宿場: the world's own name carries the
// word, yet the card said 「谷」 was not placed. A place asked by the world's name is kept by building that world.
test('AI reading: a place item named by the built world counts as kept', () => {
  const req = [...CANYON_AI, { kind: 'place', value: 'valley', quote: '渓谷', match: 'same', source: 'ai' }];
  for (const seed of [1, 3, 8]) {
    const g = generateDiorama({ text: CANYON, blueprint: { mode: 'athletic', theme: 'autumn_valley', requirements: req }, seed });
    const item = g.report.fidelity.items.find(i => i.quote === '渓谷');
    assert.equal(item?.status, 'met', `seed ${seed}: ${item?.reason}`);
  }
  const toy = generateDiorama({ text: CANYON, blueprint: { mode: 'athletic', theme: 'toy_factory', requirements: req }, seed: 1 });
  assert.notEqual(toy.report.fidelity.items.find(i => i.quote === '渓谷')?.status, 'met');
});
