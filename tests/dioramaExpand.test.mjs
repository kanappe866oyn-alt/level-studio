// Widening what is generated, step 0 and round 1 (2026-11-17, docs chapter 42): judging fixes found by counting why the
// 40 breadth requests fell short, the AI's requirements completing its own contents, tags for the inside of a world's
// building, and the round-1 additions (temple, lighthouse and sweets house centre pieces, ruins / willow / tent /
// campfire / oasis scenery, the Earth and snowy mountains beyond the island, classroom desks and blackboards, moving
// furniture, the harbour warehouse FPS type).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama, contentsFor } from '../src/diorama/generate.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { completeContents, extractContentsLocal } from '../src/diorama/contents.js';
import { judgeFidelity, requirementsFor, isModeItself } from '../src/diorama/fidelity.js';
import { stageTags, TAGS } from '../src/diorama/tags.js';
import { backdropsAsked } from '../src/diorama/backdrops.js';
import { resolveTheme } from '../src/diorama/themes.js';
import { checkGates } from '../tools/diorama_gates_eval.mjs';

const clean = r => r.report.checks.every(c => c.ok) && !r.report.repairs.length;
const why = r => r.report.checks.filter(c => !c.ok).map(c => `${c.id}: ${c.detail}`).join(' / ');
const tagsOf = r => stageTags(r.objects, r.report.layout, r.report.themeId);

test('the AI requirements complete its own contents (a thing listed but not placed is built)', () => {
  const reqs = [{ kind: 'object', value: 'carousel', match: 'same' }, { kind: 'object', value: 'ferris_wheel', match: 'same' }, { kind: 'object', value: 'manor', match: 'similar' }, { kind: 'object', value: 'lantern' }, { kind: 'place', value: 'lake' }, { kind: 'object', value: 'none' }];
  const out = completeContents({ centerpiece: 'ferris_wheel', scenery: [{ item: 'bench', count: 2 }] }, reqs);
  assert.equal(out.centerpiece, 'ferris_wheel');
  assert.deepEqual(out.more, ['carousel', 'manor']);
  assert.deepEqual(out.scenery.map(s => s.item), ['bench', 'lantern']);
  assert.equal(out.scenery[1].count, 0);
  // nothing to add: the same object back
  const same = { centerpiece: 'shrine' };
  assert.equal(completeContents(same, [{ kind: 'object', value: 'shrine' }]), same);
  // only for the AI's blueprint
  assert.equal(contentsFor({ text: '観覧車' }).centerpiece, 'ferris_wheel');
  assert.deepEqual(contentsFor({ text: 'x', blueprint: { contents: null, requirements: [{ kind: 'object', value: 'lighthouse' }] } }), { scenery: [], centerpiece: 'lighthouse' });
  // built: the second and third centre pieces are placed (smaller) beside the first
  const r = generateDiorama({ text: '遊園地を散歩。メリーゴーランドと観覧車とお化け屋敷がある。', blueprint: { mode: 'free', layout: 'oldtown', theme: 'amusement_park', contents: { centerpiece: 'ferris_wheel', scenery: [] }, requirements: reqs.slice(0, 3) } });
  assert.ok(clean(r), why(r));
  const t = tagsOf(r);
  for (const id of ['ferris_wheel', 'carousel', 'manor']) assert.ok(t.has(id), id);
});

test('judging: the asked word is the tag name or a piece name; mode words and other-kind tags', () => {
  const r = generateDiorama({ text: '広大な草原と、遠くに見える古城', mode: 'free', layout: 'meadow', themeId: 'grassland' });
  const items = [
    { kind: 'object', value: 'keep', quote: '古城', match: 'similar' },
    { kind: 'object', value: 'keep', quote: '要塞', match: 'similar' },
    { kind: 'object', value: 'church', quote: '大聖堂', match: 'similar' },
    { kind: 'other', value: 'lava', quote: '溶岩' },
  ];
  const f = judgeFidelity({ requirements: items, source: 'ai', objects: r.objects, report: r.report, analysis: null, plan: null });
  assert.equal(f.items[0].status, 'met', f.items[0].reason);
  assert.equal(f.items[1].status, 'met', f.items[1].reason);
  assert.equal(f.items[2].status, 'missed');
  assert.equal(f.items[3].status, 'missed');
  assert.equal(f.items[3].kind, 'other');
  // the mode's own words in an 「other」 item and the sniper noun are left out
  assert.ok(isModeItself({ kind: 'other', value: 'close_combat', quote: '近距離' }));
  assert.ok(isModeItself({ kind: 'other', value: 'x', quote: 'きびしいジャンプコース' }));
  assert.ok(isModeItself({ kind: 'object', value: 'sniper_nest', quote: 'スナイパー', match: 'similar' }));
  assert.ok(!isModeItself({ kind: 'other', value: 'corridor', quote: '狭い通路' }));
  assert.ok(!isModeItself({ kind: 'object', value: 'sniper_nest', quote: '狙撃台' }));
  const list = requirementsFor({ text:'すぐ敵に出会える雪山', blueprint: { requirements: [{ kind: 'other', value: 'fast', quote: 'すぐ敵に出会える' }, { kind: 'place', value: 'snow', quote: '雪山' }] } });
  assert.deepEqual(list.list.map(x => x.quote), ['雪山']);
  assert.deepEqual(list.modeItself, ['すぐ敵に出会える']);
});

test('the inside of a world\'s building is that building; the room course is a house unless in a school', () => {
  assert.ok(stageTags([], 'indoor', 'school').has('school'));
  assert.ok(stageTags([], 'rooms', 'haunted').has('manor'));
  assert.ok(stageTags([], 'indoor', 'scifi_station').has('spaceship'));
  assert.ok(stageTags([], 'rooms', 'canal_city').has('manor'));
  assert.ok(!stageTags([], 'rooms', 'school').has('manor'));
  assert.ok(!stageTags([], 'threelane', 'school').has('school'));
  for (const id of ['spaceship', 'undersea', 'temple', 'bell_tower', 'candy_house', 'desk', 'blackboard', 'earth_view', 'snow_mountain', 'moving_furniture', 'willow', 'tent', 'campfire', 'oasis', 'alley']) assert.ok(TAGS[id], id);
});

test('new centre pieces and scenery are read from plain words and built', () => {
  assert.equal(extractContentsLocal('山奥のお寺。本堂と鐘つき堂').centerpiece, 'temple');
  assert.equal(extractContentsLocal('お菓子でできた家').centerpiece, 'candy_house');
  assert.equal(extractContentsLocal('岬の灯台').centerpiece, 'lighthouse');
  assert.equal(extractContentsLocal('寺子屋の町'), null);
  assert.deepEqual(extractContentsLocal('湖のほとりのキャンプ場。テントとたき火').scenery.map(s => s.item), ['tent', 'campfire']);
  for (const [text, want] of [['山奥のお寺。本堂と鐘つき堂があって、石段を上っていく', ['temple', 'bell_tower']], ['お菓子でできた家が並ぶ甘い国を散歩', ['candy_house']], ['湖のほとりのキャンプ場。テントとたき火', ['tent', 'campfire']], ['砂漠のオアシスのまわりで3対3の撃ち合い', ['oasis']], ['川沿いに柳の木が並ぶ古い町並みを歩きたい', ['willow']], ['海の底に沈んだ神殿を、上へ上へと登っていくアスレチック', ['ruins', 'undersea']]]) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), `${text}: ${why(r)}`);
    const t = tagsOf(r);
    for (const id of want) assert.ok(t.has(id), `${text}: ${id}`);
  }
});

test('the Earth and the snowy mountains: only when asked, beyond the island, no colliders', () => {
  assert.deepEqual(backdropsAsked({ text: '展望室から青い地球を眺める' }, resolveTheme('scifi_station')), ['earth_view']);
  assert.deepEqual(backdropsAsked({ text: '展望室から青い地球を眺める' }, resolveTheme('canal_city')), []);
  assert.deepEqual(backdropsAsked({ text: '宇宙ステーションの通路' }, resolveTheme('scifi_station')), []);
  assert.deepEqual(backdropsAsked({ text: '雪の要塞', blueprint: { requirements: [{ kind: 'place', value: 'none', quote: '雪山' }] } }, resolveTheme('snow_fortress')), ['snow_mountain']);
  for (const [text, id] of [['宇宙ステーションの展望室から青い地球を眺める', 'earth_view'], ['雪の積もった山のふもとで撃ち合いたい', 'snow_mountain']]) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), why(r));
    const piece = r.objects.find(o => o.diorama?.backdrop === id);
    assert.ok(piece, `${text}: ${id}`);
    assert.equal(piece.diorama.kind, 'scenery');
    assert.equal((piece.diorama.colliders || []).length, 0);
    assert.ok(tagsOf(r).has(id));
    const plain = generateDiorama({ text: text.replace(/青い地球を眺める|雪の積もった山のふもとで/, '') });
    assert.ok(!plain.objects.some(o => o.diorama?.backdrop));
  }
});

test('classrooms have desks and a blackboard; asked moving furniture slides and the course still passes', () => {
  const school = generateDiorama({ text: '教室の机と椅子を足場にして、黒板の前を渡っていく' });
  assert.equal(school.report.layout, 'rooms');
  assert.ok(clean(school), why(school));
  for (const id of ['classroom', 'desk', 'blackboard']) assert.ok(tagsOf(school).has(id), id);
  const moving = generateDiorama({ text: '動くタンスや本棚をよけながら古いお屋敷を進む' });
  assert.equal(moving.report.mode, 'athletic');
  assert.equal(moving.report.layout, 'rooms');
  assert.ok(clean(moving), why(moving));
  assert.ok(moving.report.course.modules.includes('mover'));
  const movers = moving.objects.filter(o => (o.diorama?.tags || []).includes('moving_furniture'));
  assert.ok(movers.length >= 6, String(movers.length));
  assert.ok(movers.every(o => (o.diorama.anims || []).some(a => a.type === 'slide')));
  // not asked: no moving furniture
  const still = generateDiorama({ text: '家具を足場にして部屋を順番に抜けていく' });
  assert.ok(!still.objects.some(o => (o.diorama?.tags || []).includes('moving_furniture')));
});

test('the harbour warehouse type: asked only, passes its checks, gates in the common shape', () => {
  assert.ok(LAYOUTS.fps.docks?.askOnly);
  for (let seed = 1; seed <= 10; seed++) assert.notEqual(generateDiorama({ text: '', mode: 'fps', seed }).report.layout, 'docks');
  for (const seed of [1, 2, 3, 4, 5]) {
    const r = generateDiorama({ text: 'コンテナが積み上がった港の倉庫街で、チームに分かれて撃ち合う', seed });
    assert.equal(r.report.layout, 'docks');
    assert.ok(clean(r), `${seed}: ${why(r)}`);
    assert.deepEqual(checkGates(r), []);
    assert.deepEqual(r.report.gates.entrances.map(x => x.id), ['spawn_a', 'spawn_b']);
    for (const id of ['harbor', 'warehouse', 'container', 'crane', 'sea']) assert.ok(tagsOf(r).has(id), `${seed}: ${id}`);
  }
  // the river type itself is unchanged in name and shape
  const river = generateDiorama({ text: '川を挟んで撃ち合う', seed: 3 });
  assert.equal(river.report.layout, 'river');
  assert.ok(river.objects.some(o => o.name === '浅瀬'));
});

// ---- round 2 (2026-11-17) ----
test('round 2: sky things, plants, animals, a tank, the playground yard, the dungeon and the pirate ship', () => {
  for (const [text, want] of [
    ['雨上がりに虹がかかる、丘の上の風車', ['rainbow', 'windmill']], ['夜空に花火が上がる夏祭りの川べり', ['fireworks', 'river']], ['満月の夜の墓地で撃ち合い', ['moon', 'grave']],
    ['竹林の中の細い道で、隠れながら撃ち合う', ['bamboo']], ['ひまわり畑の中をのんびり歩く夏の田舎', ['sunflower']], ['動物園を散歩。キリンやゾウがいる', ['animal', 'zoo']],
    ['水族館の大きな水槽の前を歩きたい', ['aquarium']], ['お城の地下牢から抜け出すアスレチック', ['dungeon']], ['宝箱を集めながら海賊船のマストを登っていく', ['pirate_ship', 'treasure']],
    ['海の底のドームを、ガラスの通路でつないだ基地で戦う', ['glass_tunnel', 'undersea']],
  ]) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), `${text}: ${why(r)}`);
    for (const id of want) assert.ok(tagsOf(r).has(id), `${text}: ${id}`);
  }
  // the sky things only when asked
  assert.ok(!generateDiorama({ text: '丘の上の風車' }).objects.some(o => o.diorama?.backdrop));
});

test('round 2: the coaster course is asked only and runs on rails; asked rocks make the sky islands rocks', () => {
  assert.ok(LAYOUTS.athletic.coaster?.askOnly);
  for (let seed = 1; seed <= 10; seed++) assert.notEqual(generateDiorama({ text: '', mode: 'athletic', seed }).report.layout, 'coaster');
  const r = generateDiorama({ text: 'ジェットコースターのレールの上を走って一周するアスレチック' });
  assert.equal(r.report.layout, 'coaster');
  assert.ok(clean(r), why(r));
  assert.ok(r.objects.filter(o => /^コースターのレール/.test(o.diorama?.sourceName || o.name)).length >= 5);
  const plainLoop = generateDiorama({ text: '周回コースのアスレチック', seed: 4 });
  assert.ok(!plainLoop.objects.some(o => /^コースターのレール/.test(o.name)));
  const rocks = generateDiorama({ text: '宙に浮かぶ岩から岩へ跳び移って火山を越えていく' });
  assert.equal(rocks.report.layout, 'sky');
  assert.ok(clean(rocks), why(rocks));
  assert.ok(rocks.objects.some(o => /^浮かぶ岩/.test(o.name) && (o.diorama.tags || []).includes('rock')));
});

test('round 2: playground things asked together share one sand yard', () => {
  const r = generateDiorama({ text: 'すべり台とブランコとジャングルジムがある公園', mode: 'free', layout: 'lake', seed: 2 });
  assert.ok(clean(r), why(r));
  const yard = r.report.contents.placed.find(p => p.item === 'playground');
  assert.ok(yard, JSON.stringify(r.report.contents.placed));
  if (yard.placed) assert.ok(!r.report.contents.placed.some(p => p.item === 'slide' && p.placed));
  for (const id of ['slide', 'swing', 'jungle_gym']) assert.ok(tagsOf(r).has(id), id);
});

test('round 2: a way of playing the AI returned as none is read again from its own words', () => {
  const { list } = requirementsFor({ text:'動く家具、レールの上を走るアスレチック、空を飛ぶ、温泉街', blueprint: { requirements: [
    { kind: 'play', value: 'none', quote: '動く家具' },
    { kind: 'play', value: 'none', quote: 'レールの上を走るアスレチック' },
    { kind: 'play', value: 'none', quote: '空を飛ぶ' },
    { kind: 'place', value: 'none', quote: '温泉街' },
  ] } });
  assert.equal(list[0].value, 'mover');
  assert.deepEqual([list[1].kind, list[1].value], ['object', 'coaster']);
  assert.equal(list[2].value, 'none');
  assert.equal(list[3].value, 'none');
  assert.ok(TAGS.onsen);
  assert.ok(stageTags([{ role: 'diorama', diorama: { tags: ['onsen'] } }], 'canal', 'onsen_town').has('onsen'));
});

// ---- round 3 (2026-11-17) ----
test('round 3: the liner type is asked only, passes its checks on ten seeds, four ways through the middle', () => {
  assert.ok(LAYOUTS.fps.liner?.askOnly);
  for (let seed = 1; seed <= 10; seed++) assert.notEqual(generateDiorama({ text: '', mode: 'fps', seed }).report.layout, 'liner');
  for (let seed = 1; seed <= 10; seed++) {
    const r = generateDiorama({ text: '大きな客船の上で、甲板と船室を行き来しながら撃ち合う', seed });
    assert.equal(r.report.layout, 'liner');
    assert.ok(clean(r), `${seed}: ${why(r)}`);
    assert.deepEqual(checkGates(r), []);
    assert.equal(r.report.metrics.routes, 4);
    for (const id of ['liner', 'deck', 'sea']) assert.ok(tagsOf(r).has(id), id);
    // the liner is the map itself: no second liner is placed as a centre piece
    assert.ok(!r.objects.some(o => /客船（依頼/.test(o.name)));
  }
});

test('round 3: rocket, cows, wind turbines, balloons, ski slope, throne room, aquarium rooms, temple before shrine', () => {
  assert.equal(extractContentsLocal('山の上にあるお寺の境内').centerpiece, 'temple');
  assert.equal(extractContentsLocal('神社の境内で夏祭り').centerpiece, 'shrine');
  for (const [text, want] of [
    ['ロケットの発射台がある宇宙基地で撃ち合い', ['rocket', 'spaceport']], ['牛や羊がのんびりしている牧場', ['cow', 'farm']],
    ['風力発電の風車がたくさん並ぶ丘で戦う', ['wind_turbine']], ['気球が浮かぶ空と、花畑の広がる丘', ['hot_air_balloon']],
    ['気球から気球へ飛び移って空を渡る', ['hot_air_balloon']], ['スキー場の斜面を、旗をよけながら下っていくコース', ['ski_slope']],
    ['お城の玉座の間と、長い廊下を見て回る', ['throne_room']], ['大きな水槽がいくつもある水族館の中を歩く', ['aquarium', 'indoor']],
    ['ライオンやキリンのいる動物園をぐるっと回りたい', ['zoo', 'animal']], ['豪華客船のマストや煙突を登っていく', ['liner']],
  ]) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), `${text}: ${why(r)}`);
    for (const id of want) assert.ok(tagsOf(r).has(id), `${text}: ${id}`);
  }
  assert.equal(generateDiorama({ text: '気球から気球へ飛び移って空を渡る' }).report.layout, 'sky');
});

// ---- round 4 (2026-11-17) ----
test('round 4: small things asked without a number become one place on a patch; new things are built', () => {
  for (const [text, want] of [
    ['墓石がずらりと並ぶ墓地での撃ち合い', ['grave']], ['工事現場のクレーンと鉄骨の間で戦う', ['construction', 'crane']],
    ['止まった電車が並ぶ車両基地で撃ち合い', ['train']], ['千本鳥居がずっと続く山道を歩く', ['torii']],
    ['雪だるまがあちこちにある冬の公園', ['snowman']], ['恐竜の骨の化石が展示されている広場', ['dinosaur']],
    ['宝箱を開けながら進む、洞窟のアスレチック', ['cave', 'treasure']], ['お城の玉座の間をめざして、城の中を跳んで進む', ['throne_room', 'keep']],
    ['海に突き出た岬の先端の灯台を、両チームで取り合う', ['cliff', 'lighthouse']],
  ]) {
    const r = generateDiorama({ text });
    assert.ok(clean(r), `${text}: ${why(r)}`);
    for (const id of want) assert.ok(tagsOf(r).has(id), `${text}: ${id}`);
  }
  const torii = generateDiorama({ text: '千本鳥居がずっと続く山道を歩く' });
  assert.ok(torii.report.contents.placed.some(p => p.item === 'torii' && p.how === 'set'), JSON.stringify(torii.report.contents.placed));
  // a number asked keeps the things one by one
  const two = generateDiorama({ text: '墓が2つある村', mode: 'free', layout: 'lake', seed: 3 });
  assert.ok(!two.report.contents.placed.some(p => p.item === 'grave' && p.how === 'set'));
});

// (2026-12-17, final check) a real AI reading gave 「温泉旅館の中」 as the older near id onsen (similar) while the
// stage built the hot-spring inn's own floor plan: the asked building is there, so it is met, not 「代用」
test('an AI near id for a building that is built inside counts as met', () => {
  const blueprint = { mode: 'free', theme: 'onsen_town', mood: 'day', water: true, layout: 'mansion', modules: [], escape: false, onTopic: true, title: '大浴場を目指す温泉旅館', concept: '温泉旅館の中を歩く',
    requirements: [{ kind: 'place', value: 'onsen', quote: '温泉旅館の中', match: 'similar', source: 'ai' }, { kind: 'place', value: 'bathhouse', quote: '大浴場', match: 'similar', source: 'ai' }],
    tuning: {}, contents: { centerpiece: 'bathhouse', scenery: [], rooms: [{ kind: 'onsen_bath', count: 1, name: '大浴場' }], building: 'inn', floors: 2 }, skeleton: { shape: 'line', areas: [] } };
  const r = generateDiorama({ text: '温泉旅館の中を歩いて大浴場まで行く', mode: 'free', seed: 1967967632, blueprint });
  const inn = r.report.fidelity.items.find(q => q.quote === '温泉旅館の中');
  assert.equal(inn.status, 'met', inn.reason);
});
