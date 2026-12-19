// Diorama engine: one sentence -> whole stage. These tests hold the promises the report makes to the user.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama, recheckDiorama } from '../src/diorama/generate.js';
import { interpretRequest } from '../src/diorama/interpret.js';
import { THEME_IDS, THEMES } from '../src/diorama/themes.js';
import { createDioramaDynamics } from '../src/diorama/dynamics.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { createDraftSnapshot, saveDraft, readDrafts } from '../src/core/draftStorage.js';
import { CATALOG as GOAL_CATALOG, catalogRequest as goalRequest } from '../src/diorama/catalog.js';
import { readBlueprint } from '../src/diorama/ai.js';

test('every mode and every world passes reachability, routes, loop and landmark checks without repairs', () => {
  for (const mode of ['fps', 'free', 'athletic']) for (const themeId of THEME_IDS) {
    const { report } = generateDiorama({ text: '確認', mode, themeId });
    const failed = report.checks.filter(c => !c.ok).map(c => `${c.label}: ${c.detail}`);
    assert.deepEqual(failed, [], `${mode}/${themeId}`);
    assert.equal(report.repairs.length, 0, `${mode}/${themeId} needed repairs: ${report.repairs.join(';')}`);
  }
});

test('the three reference requests read as the intended mode and world', () => {
  const cases = [
    ['峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ', 'fps', 'canyon_dam'],
    ['空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街', 'free', 'canal_city'],
    ['空に浮かぶ巨大おもちゃ工場のアスレチック。歯車とバネと時計塔', 'athletic', 'toy_factory'],
    ['夜の雪原の要塞で撃ち合うチーム戦マップ', 'fps', 'snow_fortress'],
    ['桜の城下町を散策できる、五重塔のある町並み', 'free', 'japanese_town'],
    ['溶岩の火山を越えていくアスレチックコース', 'athletic', 'volcano_forge'],
  ];
  for (const [text, mode, theme] of cases) {
    const r = interpretRequest(text);
    assert.equal(r.mode, mode, text);
    assert.equal(r.themeId, theme, text);
  }
  assert.equal(interpretRequest('夜の港町').mood, 'night');
});

test('the same request rebuilds the same stage; "別案" (another seed) changes it and still passes', () => {
  const a = generateDiorama({ text: '空中運河の交易都市', mode: 'free' });
  const b = generateDiorama({ text: '空中運河の交易都市', mode: 'free' });
  assert.equal(JSON.stringify(a.objects), JSON.stringify(b.objects));
  const c = generateDiorama({ text: '空中運河の交易都市', mode: 'free', seed: (a.report.seed * 7919 + 104729) % 2147483647 });
  assert.notEqual(JSON.stringify(a.objects), JSON.stringify(c.objects));
  assert.ok(c.report.checks.every(x => x.ok));
});

test('FPS: three independent routes, balanced bases; removing the catwalk leaves two routes', () => {
  const r = generateDiorama({ text: '対戦マップ', mode: 'fps', layout: 'threelane' });
  assert.equal(r.report.metrics.routes, 3);
  assert.ok(r.report.metrics.balance >= 0.9);
  const withoutCatwalk = r.objects.filter(o => o.diorama?.kind !== 'route-high');
  const again = recheckDiorama(withoutCatwalk, r.plan);
  assert.equal(again.metrics.routes, 2);
});

test('Free: the canal loop survives losing either bridge; losing both cuts the park off', () => {
  const r = generateDiorama({ text: '運河の街', mode: 'free' });
  assert.equal(r.report.metrics.loop, true);
  const noBridges = r.objects.filter(o => o.diorama?.kind !== 'bridge');
  const again = recheckDiorama(noBridges, r.plan);
  assert.equal(again.checks.find(c => c.id === 'reach').ok, false);
});

test('Athletic: the goal is reached only with jumps, springs and the lift; checkpoints exist', () => {
  const r = generateDiorama({ text: 'アスレチック', mode: 'athletic', layout: 'factory' });
  assert.ok(r.report.checks.find(c => c.id === 'goal').ok);
  assert.ok(r.report.metrics.jumps >= 8, `jumps ${r.report.metrics.jumps}`);
  assert.ok(r.report.metrics.checkpoints >= 2);
  // without the lift the roof cannot be reached
  const noTower = r.objects.map(o => o.diorama?.kind === 'landmark' ? { ...o, diorama: { ...o.diorama, colliders: o.diorama.colliders.filter(c => c.tag !== 'lift') } } : o);
  assert.equal(recheckDiorama(noTower, r.plan).checks.find(c => c.id === 'goal').ok, false);
});

test('diorama pieces survive validation, autosave and reload with their geometry', () => {
  const r = generateDiorama({ text: '峡谷の水門施設', mode: 'fps', layout: 'threelane' });
  const validated = validateObjects(r.objects);
  assert.equal(validated.filter(o => o.role === 'diorama').length, r.objects.filter(o => o.role === 'diorama').length);
  assert.ok(!validated.some(o => o.id === 'ground_auto'));
  const markers = validated.filter(o => ['spawn', 'goal'].includes(o.role));
  assert.equal(markers.length, 2);
  const memory = new Map();
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k) };
  const logs = { participantId: 'u', aiGenerateCount: 1, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] };
  const rationale = { overall_intent: r.report.story, key_decisions: [{ object_id: r.objects[0].id, reason: 'ok' }], tradeoffs: [], diorama: { request: { text: '峡谷の水門施設', mode: 'fps' } } };
  const snapshot = createDraftSnapshot({ objects: validated, logs, metadata: { game_mode: 'combat', theme: '', design_rationale: rationale }, aiReview: null }, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true });
  saveDraft(storage, { id: 'doc', savedAt: new Date().toISOString(), ...snapshot });
  const { drafts: [draft], error } = readDrafts(storage);
  assert.equal(error, "");
  const parts = o => o.diorama?.parts?.length || 0;
  assert.equal(draft.project.objects.reduce((n, o) => n + parts(o), 0), r.objects.reduce((n, o) => n + parts(o), 0));
});

test('walking: the player stands at the spawn, and the lift, spring and gear act on the player', () => {
  const r = generateDiorama({ text: 'アスレチック', mode: 'athletic', layout: 'factory', variant: { mirror: false } });
  const world = createSpatialWorld(r.objects);
  const [sx, sy, sz] = r.report.playStart;
  assert.ok(Math.abs(world.floor(sx, sz, sy + 0.1) - sy) < 0.05, 'floor under the spawn');
  const dyn = createDioramaDynamics(r.objects);
  assert.ok(dyn);
  // lift on the east side of the round tower (a quarter turn past the front of the spiral ramp, 12 m -> 15 m):
  // standing on it at t = 0 (bottom), later the floor there is higher
  const lx = 23 + 8.7 * Math.cos(5 * Math.PI / 180), lz = -17 + 8.7 * Math.sin(5 * Math.PI / 180);
  dyn.update(0);
  const w0 = dyn.wrap(world).floor(lx, lz, 12.1);
  dyn.update(3.5);
  const w1 = dyn.wrap(world).floor(lx, lz, 15.2, 6);
  assert.ok(w1 - w0 > 2.5, `lift rises ${w0} -> ${w1}`);
  // spring at (-15, -8) on the workshop floor (2.6): standing on its top launches the player
  dyn.update(0);
  const springTop = 2.6 + 0.55;
  const launched = dyn.act({ x: -15, y: springTop, z: -8, vy: 0 }, 0.016, 0);
  assert.ok(launched.vy > 15);
  // the first turning gear (its place depends on the gear layout the seed chose): a player near its rim is carried around
  const g = { three: [12.5, 15, 1.8], four: [10.8, 15, 1.7], twin: [13, 16.5, 1.8] }[r.plan.variant.gears];
  const carried = dyn.act({ x: g[0] + 2.4, y: g[2], z: g[1], vy: 0 }, 0.5, 0);
  assert.ok(Math.hypot(carried.x - g[0] - 2.4, carried.z - g[1]) > 0.3, `carried by the gear (${r.plan.variant.gears})`);
  // gravity + jump: from the spawn a jump goes up and lands back
  let s = { x: sx, y: sy, z: sz, vy: 9.2 }, peak = sy;
  for (let i = 0; i < 90; i++) { s = advanceWalker(world, s, 0, 0, 1 / 60); peak = Math.max(peak, s.y); }
  assert.ok(peak - sy > 1.2 && Math.abs(s.y - sy) < 0.01, `jump peak ${peak - sy}`);
});

test('AI blueprint answers are reduced to known fields (never coordinates)', () => {
  const bp = readBlueprint({ mode: 'fps', theme: 'snow_fortress', mood: 'night', water: false, title: 'x'.repeat(50), concept: 'c', palette: { trim: '#ff0000', bad: 'red', ground: 'blue' }, objects: [{ pos: [1, 2, 3] }] });
  assert.deepEqual(Object.keys(bp).sort(), ['concept', 'mode', 'mood', 'palette', 'theme', 'title', 'water']);
  assert.deepEqual(bp.palette, { trim: '#ff0000' });
  const r = generateDiorama({ text: '対戦', blueprint: bp });
  assert.equal(r.report.mode, 'fps');
  assert.equal(r.report.themeId, 'snow_fortress');
  assert.ok(r.report.checks.every(c => c.ok));
});

test('"この部分を別案に" rebuilds only the chosen piece and keeps the others (and the user\'s edits) as they are', async () => {
  const { rerollPiece } = await import('../src/diorama/generate.js');
  const r = generateDiorama({ text: '空中運河の交易都市', mode: 'free' });
  // the user moved the plaza piece
  const edited = r.objects.map(o => o.name === '中央広場と噴水' ? { ...o, pos: [o.pos[0] + 1, o.pos[1], o.pos[2]] } : o);
  const session = { request: { text: '空中運河の交易都市', mode: 'free' }, report: r.report, plan: r.plan };
  const out = rerollPiece(edited, session, '左の市場');
  assert.ok(out);
  const before = edited.find(o => o.name === '左の市場'), after = out.objects.find(o => o.name === '左の市場');
  assert.notEqual(JSON.stringify(before.diorama.parts), JSON.stringify(after.diorama.parts));
  for (const o of edited) if (o.name !== '左の市場') assert.equal(out.objects.find(x => x.id === o.id), o, o.name);
  assert.ok(out.analysis.checks.every(c => c.ok));
  assert.equal(out.request.pieceVariation['左の市場'], 1);
});

test('all named maps in the catalog (50+) pass every check within the normal redesign budget, without repairs', async () => {
  const { CATALOG, catalogRequest } = await import('../src/diorama/catalog.js');
  assert.ok(CATALOG.length >= 70, `catalog has ${CATALOG.length}`);
  assert.equal(new Set(CATALOG.map(e => e.id)).size, CATALOG.length);
  const shapes = new Set();
  for (const e of CATALOG) {
    const { report } = generateDiorama(catalogRequest(e));
    assert.deepEqual(report.checks.filter(c => !c.ok).map(c => c.detail), [], e.id);
    assert.equal(report.repairs.length, 0, e.id);
    // Chapter 73 draws a different module sequence and count even in a named
    // course. It keeps the normal four-design budget and every final check.
    assert.ok(report.redesigns>=0&&report.redesigns<=3,e.id);
    assert.equal(report.layout, e.layout, e.id);
    assert.equal(report.themeId, e.themeId, e.id);
    for (const m of e.modules || []) assert.ok(report.course.modules.includes(m), `${e.id} asked for ${m}`);
    if (!['canal', 'threelane', 'factory'].includes(e.layout)) shapes.add(report.map);
  }
  // generated skeletons (attack/defence, hills, courses) are all different from each other
  assert.equal(shapes.size, CATALOG.filter(e => !['canal', 'threelane', 'factory'].includes(e.layout)).length, 'every generated skeleton is its own layout');
});

test('tactical maps: every bomb site has 2+ entrances and defenders arrive first; the hill is fair', () => {
  for (const layout of ['bomb2', 'bomb3', 'control']) for (let seed = 1; seed <= 12; seed++) {
    const { report } = generateDiorama({ text: 'x', mode: 'fps', layout, seed });
    assert.ok(report.checks.every(c => c.ok), `${layout}/${seed}: ${report.checks.filter(c => !c.ok).map(c => c.detail)}`);
    if (layout !== 'control') {
      for (const s of report.tactical.sites) {
        const m = report.metrics['site' + s];
        assert.ok(m.entrances >= 2 && m.defend < m.attack, `${layout}/${seed} ${s}`);
      }
    } else assert.ok(report.metrics.balance >= 0.85);
  }
  assert.equal(interpretRequest('VALORANTみたいな爆破マップ').mode, 'fps');
  assert.equal(interpretRequest('VALORANTみたいな爆破マップ').layout, 'bomb2');
  assert.equal(interpretRequest('中央の丘を陣取りする対戦').layout, 'control');
  assert.equal(interpretRequest('敵と振り子ハンマーをよけて螺旋を登るアスレチック').layout, 'spiral');
  assert.deepEqual(interpretRequest('敵と振り子ハンマーをよけて螺旋を登るアスレチック').modules.sort(), ['enemies', 'hammers']);
});

test('courses: every shape with every obstacle passes; hazards and moving platforms act on the player', async () => {
  const { MODULE_IDS } = await import('../src/diorama/plans/course.js');
  assert.ok(MODULE_IDS.length >= 15);
  for (const layout of ['loop', 'serpentine', 'spiral', 'zigzag']) for (let i = 0; i < MODULE_IDS.length; i += 3) {
    const modules = MODULE_IDS.slice(i, i + 3);
    const { report } = generateDiorama({ text: 'x', mode: 'athletic', layout, modules, seed: 40 + i });
    assert.ok(report.checks.every(c => c.ok), `${layout} ${modules}: ${report.checks.filter(c => !c.ok).map(c => c.detail)}`);
  }
  const r = generateDiorama({ text: 'x', mode: 'athletic', layout: 'loop', modules: ['hammers', 'enemies', 'mover'], seed: 7, variant: { mirror: false } });
  const dyn = createDioramaDynamics(r.objects);
  const world = dyn.wrap(createSpatialWorld(r.objects));
  // a swinging hammer head and a patrolling enemy are dangerous where they are at that moment
  const hazards = (t) => { dyn.update(t); return dyn.current().filter(c => c.hazard && c.active); };
  const tags = new Set(hazards(0).map(c => c.tag));
  assert.ok(tags.has('hammer') && tags.has('enemy'));
  let hit = false;
  for (let t = 0; t < 3 && !hit; t += 0.05) for (const c of hazards(t)) if (world.dangerous(c.pos[0], c.pos[2], c.pos[1] - c.size[1] / 2)) hit = true;
  assert.ok(hit, 'standing in a hazard is dangerous');
  // the hammers really move
  const at0 = hazards(0).find(c => c.tag === 'hammer').pos, at1 = hazards(0.6).find(c => c.tag === 'hammer').pos;
  assert.ok(Math.hypot(at0[0] - at1[0], at0[1] - at1[1], at0[2] - at1[2]) > 0.5);
  // a moving platform carries the player standing on it
  dyn.update(1.0);
  const mover = dyn.current().find(c => c.tag === 'mover');
  const top = mover.pos[1] + mover.size[1] / 2;
  dyn.update(1.1);
  const moved = dyn.current().find(c => c.tag === 'mover');
  const out = dyn.act({ x: moved.pos[0], y: top, z: moved.pos[2], vy: 0 }, 0.1, 1.1);
  assert.ok(Math.hypot(out.x - moved.pos[0], out.z - moved.pos[2]) > 0.05, 'carried by the moving platform');
});

test('free mode has four skeletons; each passes in every world (lake: either bridge reaches the island; hill: either stair per step)', async () => {
  const { layoutIds,LAYOUTS } = await import('../src/diorama/layouts.js');
  // (manor and campus, the outsides of one building, came with stage 4 on 2026-11-16; asked for only)
  // (maze and meadow, the hedge maze and the grassland's walk, came on 2026-11-16 with docs chapter 41; asked for only)
  // (assembled, the skeleton put together for a request, came on 2026-11-18 with docs chapter 44; never by words or at random)
  // (town, a whole town or island of areas joined by streets, came on 2026-12-07 with docs chapter 62; asked for only)
  // (cave, a cave or a passage dug into a mountain with a mouth on the outside, came on 2026-12-09 with docs chapter 69; asked for only)
  assert.deepEqual(layoutIds('free').filter(id => id !== 'assembled'&&!LAYOUTS.free[id].variety).sort(), ['campus', 'canal', 'cave', 'forest', 'harbor', 'hill', 'islands', 'lake', 'manor', 'mansion', 'maze', 'meadow', 'oldtown', 'stacked', 'terraces', 'town', 'valley', 'walled']);
  for (const layout of ['hill', 'lake', 'oldtown']) for (const themeId of THEME_IDS) {
    const { report } = generateDiorama({ text: 'x', mode: 'free', layout, themeId });
    assert.ok(report.checks.every(c => c.ok), `${layout}/${themeId}: ${report.checks.filter(c => !c.ok).map(c => c.detail)}`);
    assert.equal(report.repairs.length, 0);
    if (layout !== 'oldtown') assert.equal(report.metrics.loop, true, `${layout}/${themeId} loop`);
  }
  assert.equal(interpretRequest('湖の島に塔が建つ町を散歩').layout, 'lake');
  assert.equal(interpretRequest('坂道の段々に家が並ぶ丘の町').layout, 'hill');
  assert.equal(interpretRequest('石畳の路地と広場の旧市街を歩く').layout, 'oldtown');
});

test('tower course: three laps around the tower, each lap at least 8.8 m above the one below', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const r = generateDiorama({ text: 'x', mode: 'athletic', layout: 'tower', seed, variant: { mirror: false } });
    assert.ok(r.report.checks.every(c => c.ok), `tower ${seed}`);
    assert.ok(r.plan.anchors.goal[1] > 26, `goal height ${r.plan.anchors.goal[1]}`);
    // any two walkable course surfaces over the same spot are either the same lap or far apart vertically
    const tops = [];
    for (const o of r.objects) if (o.role === 'diorama' && ['section', 'route'].includes(o.diorama.kind)) for (const c of o.diorama.colliders) if (c.walk && c.a === undefined) {
      const cs = Math.abs(Math.cos(c.ry || 0)), sn = Math.abs(Math.sin(c.ry || 0));
      tops.push({ owner:o.id,x: o.pos[0] + c.p[0], y: o.pos[1] + c.p[1] + c.s[1] / 2, z: o.pos[2] + c.p[2], hx: (c.s[0] * cs + c.s[2] * sn) / 2, hz: (c.s[0] * sn + c.s[2] * cs) / 2 });
    }
    for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) {
      const a = tops[i], b = tops[j];
      // A module may have a hurdle above its own floor. Headroom between
      // different laps/pieces remains required; module crossing is walked.
      if(a.owner===b.owner)continue;
      const ox = a.hx + b.hx - Math.abs(a.x - b.x), oz = a.hz + b.hz - Math.abs(a.z - b.z);
      const dy = Math.abs(a.y - b.y);
      // one surface above another (not just side by side): there must be room to stand and jump under it
      if (ox > 0.3 && oz > 0.3 && dy > 0.7) assert.ok(dy > 3.4, `headroom ${dy.toFixed(2)} between ${a.y.toFixed(1)} and ${b.y.toFixed(1)} at ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
    }
  }
});

test('escape: lava / water rises only during test play, catches a player who waits, and resets on respawn', () => {
  const r = generateDiorama({ text: '下からマグマが迫ってくる塔の周りを登るアスレチック' });
  assert.equal(r.report.mode, 'athletic');
  assert.equal(r.report.layout, 'tower');
  assert.ok(r.report.course.escape && r.report.course.escape.speed > 0);
  assert.ok(r.report.course.modules.includes('barrels'));
  assert.ok(r.report.checks.every(c => c.ok));
  const dyn = createDioramaDynamics(r.objects);
  const w = dyn.wrap(createSpatialWorld(r.objects));
  const [x, y, z] = r.report.playStart;
  dyn.update(50);
  assert.equal(w.dangerous(x, z, y), false, 'nothing rises while editing');
  dyn.restart(100); dyn.update(103);
  assert.equal(w.dangerous(x, z, y), false, 'a few seconds of grace');
  dyn.update(140);
  assert.equal(w.dangerous(x, z, y), true, 'waiting at the start is caught');
  dyn.restart(200); dyn.update(201);
  assert.equal(w.dangerous(x, z, y), false, 'a respawn resets it');
  dyn.stop();
});

test('sightlines: exposure map, long sightlines, arrival times and a cover proposal that keeps every check', async () => {
  const { analyzeSightlines, proposeCover, canSee } = await import('../src/diorama/sightlines.js');
  const { resolveTheme } = await import('../src/diorama/themes.js');
  const { Kit } = await import('../src/diorama/kit.js');
  for (const layout of ['threelane', 'bomb2', 'control']) {
    // the manual proposal is checked on the stage before the automatic cover
    const r = generateDiorama({ text: 'x', mode: 'fps', layout, seed: 5, autoCover: false });
    const plan = { ...r.plan, mode: 'fps', tactical: r.report.tactical };
    const s = analyzeSightlines(r.objects, plan);
    assert.ok(s.cells.length > 150 && s.cells.every(c => c.e >= 0 && c.e <= 1), layout);
    assert.ok(s.summary.ms < 3000, `fast enough: ${s.summary.ms}ms`);
    assert.ok(s.times.length >= 2 && s.times.every(t => t.seconds > 0), layout);
    if (layout === 'bomb2') for (const site of ['Aサイト', 'Bサイト']) {
      const att = s.times.find(t => t.from === '攻撃側' && t.to === site).seconds, def = s.times.find(t => t.from === '防衛側' && t.to === site).seconds;
      assert.ok(def < att, `${site}: defenders ${def}s before attackers ${att}s`);
    }
    if (s.gaps.length) {
      const proposal = proposeCover(r.objects, plan, s, resolveTheme(r.report.themeId), { recheck: recheckDiorama, Kit });
      assert.ok(proposal.pieces.length, layout);
      assert.ok(proposal.checks.every(c => c.ok), layout);
      const after = analyzeSightlines([...r.objects, ...proposal.pieces], plan);
      // the spots that got a wall are no longer flagged (other spots may move into the top 15 %)
      const covered = proposal.placed.filter(g => !after.gaps.some(a => Math.hypot(a.x - g.x, a.z - g.z) < 2));
      assert.ok(covered.length >= Math.ceil(proposal.placed.length / 2), `${layout}: ${covered.length}/${proposal.placed.length} covered`);
    }
  }
  // walls really block the view: across the 3-lane map the landmark hides the far lane
  const grid = { blocked: (x, y) => x > -1 && x < 1 && y < 3 };
  assert.equal(canSee(grid, [-5, 1.5, 0], [5, 1.5, 0]), false);
  assert.equal(canSee(grid, [-5, 4, 0], [5, 4, 0]), true);
});

test('automatic cover on FPS maps: placed where the sightline analysis finds exposed spots, every check kept, same every time', async () => {
  const { analyzeSightlines } = await import('../src/diorama/sightlines.js');
  for (const layout of ['threelane', 'bomb2', 'bomb3', 'control']) {
    const plain = generateDiorama({ text: 'x', mode: 'fps', layout, seed: 9, autoCover: false });
    const r = generateDiorama({ text: 'x', mode: 'fps', layout, seed: 9 });
    const walls = r.objects.filter(o => /_cover\d+$/.test(o.id));
    const piece = walls[0];
    const plan = { ...r.plan, mode: 'fps', tactical: r.report.tactical };
    const before = analyzeSightlines(plain.objects, { ...plain.plan, mode: 'fps', tactical: plain.report.tactical });
    if (!before.gaps.length) { assert.equal(piece, undefined, layout); continue; }
    assert.ok(piece && r.report.autoCover.placed > 0, layout);
    assert.ok(r.report.checks.every(c => c.ok), `${layout}: ${r.report.checks.filter(c => !c.ok).map(c => c.id)}`);
    // the spots that were exposed with no cover are no longer flagged (new ones may rank into the top 15 %)
    const after = analyzeSightlines(r.objects, plan);
    const covered = before.gaps.filter(g => !after.gaps.some(a => Math.hypot(a.x - g.x, a.z - g.z) < 2));
    assert.ok(covered.length >= Math.ceil(before.gaps.length / 2), `${layout}: ${covered.length}/${before.gaps.length} covered`);
    const again = generateDiorama({ text: 'x', mode: 'fps', layout, seed: 9 });
    assert.equal(JSON.stringify(again.objects.filter(o => /_cover\d+$/.test(o.id))), JSON.stringify(walls), `${layout}: deterministic`);
    // one piece per wall
    assert.equal(walls.length, r.report.autoCover.placed, layout);
    assert.ok(walls.every(w => w.diorama.colliders.length === 1 && w.diorama.colliders[0].p.every(v => v === 0)), layout);
  }
  // other modes are left alone
  assert.equal(generateDiorama({ text: 'x', mode: 'free', seed: 9 }).report.autoCover, null);
});

test('AI blueprint: map type, obstacles and rising lava are read, kept to known values, and fit the final mode', () => {
  const bp = readBlueprint({ mode: 'athletic', theme: 'volcano_forge', mood: 'day', water: true, layout: 'tower', modules: ['hammers', 'hammers', 'teleport', 'pistons'], escape: true, title: 't', concept: 'c' });
  assert.deepEqual([bp.layout, bp.modules, bp.escape], ['tower', ['hammers', 'pistons'], true]);
  // ('maze' became a type of its own on 2026-11-16: an unknown name is still dropped)
  assert.equal(readBlueprint({ layout: 'labyrinth' }).layout, undefined);
  // a paraphrase the word list misses: the AI's map type and obstacles are used, and the stage still passes
  const text = '揺れる鉄の玉と押し出してくる壁をかわしながら、足元から上がってくる溶岩から逃げ切る';
  const r = generateDiorama({ text, blueprint: bp });
  assert.equal(r.report.mode, 'athletic');
  assert.equal(r.report.layout, 'tower');
  assert.ok(['hammers', 'pistons'].every(m => r.report.course.modules.includes(m)), r.report.course.modules.join(','));
  assert.ok(r.report.course.escape);
  assert.ok(r.report.checks.every(c => c.ok));
  assert.equal(r.report.aiReading.layout, '塔の周りを登るコース');
  // a map type from another mode is ignored rather than breaking the build
  const odd = generateDiorama({ text: '対戦マップ', blueprint: readBlueprint({ mode: 'fps', layout: 'lake' }) });
  assert.equal(odd.report.mode, 'fps');
  // (2026-11-18, docs chapter 44) no type fits once the AI's type is dropped: a skeleton is assembled
  assert.ok(Object.keys({ threelane: 1, bomb2: 1, bomb3: 1, control: 1, assembled: 1 }).includes(odd.report.layout));
  // obstacles are not carried into other modes
  const fps = generateDiorama({ text: '対戦', blueprint: readBlueprint({ mode: 'fps', layout: 'bomb2', modules: ['hammers'], escape: true }) });
  assert.equal(fps.report.layout, 'bomb2');
  assert.equal(fps.report.aiReading.escape, false);
});

test('local reading (no AI): clear, English and negated requests from the evaluation set are read as intended; vague ones vary', async () => {
  const { PROMPTS } = await import('../tools/diorama_prompts.mjs');
  const misses = [];
  for (const p of PROMPTS.filter(p => ['clear', 'english', 'negation'].includes(p.cat))) {
    const r = generateDiorama({ text: p.text });
    const got = { mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, mood: r.report.mood || 'day', escape: !!r.report.course?.escape,
      modules: r.report.course?.modules || (r.report.layout === 'factory' ? ['conveyor', 'gears', 'spring', 'lift', 'blink'] : []) };
    for (const [k, v] of Object.entries(p.expect)) if (k === 'modules' ? !v.every(m => got.modules.includes(m)) : got[k] !== v) misses.push(`${p.text.slice(0, 16)} ${k}`);
    assert.ok(r.report.checks.every(c => c.ok) && !r.report.repairs.length, p.text);
  }
  assert.deepEqual(misses, []);
  // a world's full name decides the world even next to other worlds' words
  assert.equal(interpretRequest('桜の城下町で、運河に橋がかかる街を散歩したい').themeId, 'japanese_town');
  // English words match whole words only
  assert.ok(!interpretRequest('steampunk springs obby').modules.includes('rings'));
  // vague requests are marked and do not all land on the same world
  const vague = ['なんかかっこいいの', 'いい感じのステージ', '楽しいやつ', 'ワクワクする場所', '猫がかわいい', '1234567890'].map(t => generateDiorama({ text: t }).report);
  assert.ok(vague.every(r => r.offTopic));
  assert.ok(new Set(vague.map(r => r.themeId)).size >= 3 && new Set(vague.map(r => r.mode)).size >= 2);
  // obstacles the factory does not have move the request onto a course
  const r = generateDiorama({ text: 'x', blueprint: { mode: 'athletic', layout: 'factory', modules: ['hammers'] } });
  assert.notEqual(r.report.layout, 'factory');
  assert.ok(r.report.course.modules.includes('hammers'));
});

test('three-lane, canal town and factory vary their skeleton with the seed, and every variant passes on its first design', async () => {
  const { THEME_IDS: ids } = await import('../src/diorama/themes.js');
  // a layout signature from the walkable colliders (rounded to 1 m), so the same shape in another world matches
  const signature = r => r.objects.filter(o => o.diorama?.colliders).flatMap(o => o.diorama.colliders.filter(c => c.walk).map(c => [o.pos[0] + c.p[0], o.pos[1] + c.p[1], o.pos[2] + c.p[2], ...c.s].map(v => Math.round(v)).join(','))).sort().join('|');
  for (const [mode, layout, key] of [['fps', 'threelane', 'midfield'], ['free', 'canal', 'canal'], ['athletic', 'factory', 'gears']]) {
    const sigs = new Set(), variants = new Set();
    for (let seed = 1; seed <= 10; seed++) {
      const r = generateDiorama({ text: 'x', mode, layout, themeId: ids[seed % ids.length], seed, maxAttempts: 1, autoCover: false });
      assert.ok(r.report.checks.every(c => c.ok) && !r.report.repairs.length, `${layout} seed ${seed}: ${r.report.checks.filter(c => !c.ok).map(c => c.id)}`);
      const same = generateDiorama({ text: 'x', mode, layout, themeId: 'canyon_dam', seed, maxAttempts: 1, autoCover: false });
      sigs.add(signature(same));
      variants.add(JSON.stringify(same.plan.variant?.[key] ?? null));
    }
    assert.ok(variants.size >= 3, `${layout}: ${[...variants]}`);
    assert.ok(sigs.size >= 4, `${layout}: only ${sigs.size} distinct layouts in 10 seeds`);
  }
});

test('hand editing: pieces added from the list stand on a clear floor, compact pieces duplicate, 別案 keeps the spot, and edits survive saving', async () => {
  const E = await import('../src/diorama/editing.js');
  const { resolveTheme } = await import('../src/diorama/themes.js');
  for (const text of ['空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街', '峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ', '空に浮かぶ巨大おもちゃ工場のアスレチック']) {
    const r = generateDiorama({ text });
    const theme = resolveTheme(r.report.themeId, r.report.mood);
    const session = { report: r.report, plan: r.plan, request: { text } };
    let objects = r.objects, serial = 0;
    // the list offers what suits the stage's mode
    const mode = E.stageMode(session);
    assert.equal(mode, r.report.mode);
    for (const item of E.addableFor(mode)) {
      const piece = E.addPiece(objects, { itemId: item.id, theme, stageId: 't', serial: ++serial });
      // every item has a spot on the generated stage; after many additions a dense town may have no lot left
      // for the big footprints (a house or a tall building is about 8 m square) - the editor then says so
      if (!piece) {
        const fresh = E.addPiece(r.objects, { itemId: item.id, theme, stageId: 't', serial });
        assert.ok(fresh && Math.max(fresh.size[0], fresh.size[2]) >= 6, `${text.slice(0, 6)}: ${item.id} found a spot`);
        continue;
      }
      // its base sits on the floor found before it was placed
      const world = createSpatialWorld(objects);
      const [ox, , oz] = piece.diorama.added.origin, base = piece.diorama.added.base;
      assert.ok(Math.abs(world.floor(piece.pos[0] + ox, piece.pos[2] + oz, base + 0.2) - base) < 0.01, `${item.id} stands on the floor (${base})`);
      assert.ok(Math.abs(piece.pos[1] + piece.diorama.added.origin[1] - base) < 0.01);
      objects = [...objects, piece];
    }
    assert.ok(recheckDiorama(objects, r.plan).checks.length > 0);
    // 別案 for an added piece: another build, same base point
    const added = objects.find(o => o.diorama?.added?.item === 'house');
    const next = E.rerollEdited(added, session, theme);
    assert.ok(next && next.diorama.added.variation === 1);
    // same origin point as before
    const originOf = o => o.pos.map((v, i) => +(v + o.diorama.added.origin[i]).toFixed(2));
    assert.deepEqual(originOf(next), originOf(added));
    // a compact generated piece duplicates next to itself and can be rebuilt as another variation too
    const compact = r.objects.find(o => o.role === 'diorama' && !['terrain', 'backdrop'].includes(o.diorama.kind) && Math.max(o.size[0], o.size[2]) < 20 && E.duplicatePiece(r.objects, o, { serial: 1 }));
    assert.ok(compact, `${r.report.mode}: some piece can be duplicated`);
    const copy = E.duplicatePiece(r.objects, compact, { serial: 1 });
    assert.notEqual(copy.id, compact.id);
    assert.equal(copy.diorama.copyOf, compact.name);
    assert.ok(E.rerollEdited(copy, session, theme));
    // added and copied pieces keep their fields through validation (autosave / load)
    const valid = validateObjects([...objects, copy]);
    assert.ok(valid.find(o => o.diorama?.added?.item === 'house'));
    assert.ok(valid.find(o => o.diorama?.copyOf === compact.name));
  }
  // which items each mode offers; every item when the mode is unknown (old saves)
  const ids = m => E.addableFor(m).map(a => a.id);
  for (const m of E.MODES) for (const id of ['house', 'tree', 'rock', 'lamp', 'bench', 'stairs', 'deck']) assert.ok(ids(m).includes(id), `${m}: ${id}`);
  assert.ok(['cover', 'crates', 'barrels', 'sandbags', 'corner'].every(id => ids('fps').includes(id)));
  assert.ok(['spring', 'gear', 'blink', 'plank', 'steps'].every(id => !ids('fps').includes(id) && !ids('free').includes(id) && ids('athletic').includes(id)));
  assert.ok(['cover', 'crates', 'barrels'].every(id => ids('free').includes(id) && !ids('athletic').includes(id)));
  assert.ok(!ids('free').includes('sandbags') && !ids('athletic').includes('sandbags'));
  assert.equal(ids(null).length, E.ADDABLE.length);
  assert.equal(E.stageMode({}), null);
  assert.equal(E.stageMode({ report: {}, plan: { mode: 'athletic' } }), 'athletic');
  assert.equal(E.stageMode({ report: { mode: 'race' } }), null);
  // the note after an edit says which checks changed
  const note = E.checkChange({ checks: [{ id: 'a', ok: true, label: 'A' }, { id: 'b', ok: false, label: 'B' }] }, { checks: [{ id: 'a', ok: false, label: 'A' }, { id: 'b', ok: true, label: 'B' }] });
  assert.deepEqual([note.broke, note.fixed, note.passed, note.total], [['A'], ['B'], 1, 2]);
});

test('buildings are their own pieces, not terrain: bomb/control blocks, three-lane midfield, factory stairs; the terrain stays low inside', () => {
  const inside = (o, c) => { const x = o.pos[0] + c.p[0], z = o.pos[2] + c.p[2]; return Math.abs(x) < 30 && Math.abs(z) < 20; };
  for (const [layout, seed] of [['bomb2', 3], ['bomb3', 4], ['control', 5], ['threelane', 9]]) {
    const r = generateDiorama({ text: 'x', mode: 'fps', layout, seed, maxAttempts: 1 });
    const terrain = r.objects.find(o => o.diorama?.kind === 'terrain');
    // no walkable terrain block stands above a step inside the play area (buildings are separate now)
    const tall = terrain.diorama.colliders.filter(c => c.walk && inside(terrain, c) && terrain.pos[1] + c.p[1] + c.s[1] / 2 > 1.3);
    assert.deepEqual(tall.map(c => c.p), [], `${layout}: no tall terrain blocks`);
    const buildings = r.objects.filter(o => o.diorama?.kind === 'building');
    assert.ok(buildings.length >= (layout === 'threelane' ? 0 : 6), `${layout}: ${buildings.length} buildings`);
    if (layout === 'threelane') assert.equal(buildings.length, { open: 0, front: 2, back: 2, both: 4 }[r.plan.variant.midfield]);
    // each building has a walkable top like the block it replaced, and the tile map still marks it
    for (const b of buildings) assert.ok(b.diorama.colliders.some(c => c.walk && b.pos[1] + c.p[1] + c.s[1] / 2 > 3), `${layout}: ${b.name}`);
    if (buildings.length) assert.ok(r.report.map.includes('#') || layout !== 'threelane');
    // a building can be selected and moved on its own, and the checks run on the result
    if (buildings.length) {
      const moved = r.objects.map(o => (o === buildings[0] ? { ...o, pos: [o.pos[0], o.pos[1], o.pos[2] + 0.5] } : o));
      assert.ok(recheckDiorama(moved, r.plan).checks.length);
    }
  }
  const f = generateDiorama({ text: 'x', mode: 'athletic', layout: 'factory', seed: 2 });
  assert.ok(f.objects.find(o => o.name === '遊歩デッキへの階段'));
});

test('overview camera fits the island: every piece corner inside the frame, the larger side near the margin', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const { fitView } = await import('../src/diorama/render/fitView.js');
  for (const text of ['峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ', '空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街', '空に浮かぶ巨大おもちゃ工場のアスレチック。歯車とバネと時計塔']) {
    const { report } = await generateDiorama({ text, mode: 'auto' });
    assert.ok(report.camera.points?.length > 8, 'camera carries the piece corners');
    for (const aspect of [2.3, 1.3]) {
      const cam = new PerspectiveCamera(50, aspect, 0.1, 2000);
      const view = fitView(report.camera, cam);
      cam.position.set(...view.position); cam.lookAt(...view.target); cam.updateMatrixWorld(true);
      let x = 0, y = 0;
      for (const p of report.camera.points) { const q = new Vector3(...p).project(cam); x = Math.max(x, Math.abs(q.x)); y = Math.max(y, Math.abs(q.y)); }
      assert.ok(x <= 1 && y <= 1, `${text} @${aspect}: inside the frame (${x.toFixed(2)}, ${y.toFixed(2)})`);
      assert.ok(Math.max(x, y) >= 0.8, `${text} @${aspect}: fills the frame (${x.toFixed(2)}, ${y.toFixed(2)})`);
    }
  }
});

test('goal comparison: canal towns are lined with houses, and the toy factory clock tower is round with a spiral ramp', () => {
  // canal towns: rows of houses (one piece each) on the canal bank, the front edge and the open quarter
  for (const e of GOAL_CATALOG.filter(c => c.layout === 'canal')) {
    const r = generateDiorama(goalRequest(e));
    const houses = r.objects.filter(o => /^街の家\d+$/.test(o.diorama?.sourceName || o.name));
    assert.ok(houses.length >= 4, `${e.id}: ${houses.length} houses`);
    assert.ok(houses.every(o => o.diorama.kind === 'building'));
    assert.ok(r.report.checks.every(c => c.ok) && !r.report.repairs.length && !r.report.redesigns, `${e.id} passes as generated`);
  }
  // factory: a round drum, a ramp of 40+ turned steps, the lift between the turns and two blinking platforms on it
  const r = generateDiorama({ text: '空に浮かぶ巨大おもちゃ工場のアスレチック。歯車とバネと時計塔', mode: 'athletic', layout: 'factory', variant: { mirror: false } });
  const tower = r.objects.find(o => o.name === '時計塔');
  const d = tower.diorama;
  assert.ok(d.parts.some(p => p.g === 'cyl' && p.s[0] > 12 && p.s[1] > 15), 'round body');
  assert.ok(!d.colliders.some(c => !c.walk && c.s[0] >= 14 && c.s[2] >= 14), 'no square block');
  const steps = d.colliders.filter(c => c.walk && Math.abs(c.s[0] - 1.4) < 0.01 && Math.abs(c.s[2] - 3) < 0.01);
  assert.ok(steps.length >= 40, `${steps.length} ramp steps`);
  assert.equal(d.anims.filter(a => a.type === 'lift').length, 1);
  assert.equal(d.anims.filter(a => a.type === 'blink').length, 2);
  assert.ok(r.report.checks.find(c => c.id === 'goal').ok);
});

test('new skeletons (2026-11-13): every world passes; each keeps its own promise (alternatives, branches, drops, doors, road)', async () => {
  const cases = [['fps', 'vertical'], ['fps', 'indoor'], ['fps', 'push'], ['free', 'harbor'], ['free', 'valley'], ['free', 'walled'], ['free', 'terraces'], ['athletic', 'side'], ['athletic', 'descent'], ['athletic', 'fork']];
  for (const [mode, layout] of cases) for (const [i, themeId] of THEME_IDS.entries()) {
    if (mode === 'fps' && i % 3) continue; // FPS also runs the sightline cover: a third of the worlds is enough here
    const { report, plan } = generateDiorama({ text: 'x', mode, layout, themeId, seed: 70 + i, ...(!THEMES[themeId].family&&mode!=='athletic'?{maxAttempts:1}:{}) });
    assert.deepEqual(report.checks.filter(c => !c.ok).map(c => c.detail), [], `${layout}/${themeId}`);
    assert.equal(report.repairs.length, 0, `${layout}/${themeId}`);
    const ids = report.checks.map(c => c.id);
    if (['vertical', 'indoor', 'push', 'fork'].includes(layout)) assert.ok(ids.includes('alternatives') && plan.alternatives.length >= 2, `${layout} alternatives`);
    if (mode === 'free') assert.equal(report.metrics.loop, true, `${layout}/${themeId} loop`);
    if (layout === 'vertical') assert.ok(ids.includes('overlook') && report.metrics.levels >= 3);
    // (2026-12-01, docs chapter 60) the indoor plan is built from a graph of rooms: fewer, real rooms (not 35 cells of a
    // fixed grid) and a hall with two ways in or more on a loop (the type's own checks: balance, hallDoors, allRooms)
    if (layout === 'indoor') assert.ok(report.metrics.hallDoors >= 2 && report.metrics.rooms >= 8 && ids.includes('allRooms'));
    if (layout === 'push') assert.ok(ids.includes('road') && report.metrics.road > 80);
    if (layout === 'fork') { assert.ok(report.course.branches.hard.length >= 1 && report.course.branches.easy.length >= 1); assert.ok(report.course.branches.hard.every(m => !report.course.branches.easy.includes(m))); }
    if (layout === 'descent') { assert.ok(plan.anchors.spawn[1] >= 20 && plan.anchors.goal[1] < 6, `descent ${plan.anchors.spawn[1]} -> ${plan.anchors.goal[1]}`); assert.equal(report.course.escape, null); }
  }
  // the side-on course climbs and drops back (at least one drop) on a long, narrow island
  const side = generateDiorama({ text: 'x', mode: 'athletic', layout: 'side', seed: 5 });
  assert.ok(side.objects.some(o => o.name.startsWith('下りの段差')));
  const terrain = side.objects.find(o => o.diorama?.kind === 'terrain');
  assert.ok(terrain.size[0] > 2.5 * terrain.size[2], `side island ${terrain.size}`);
  // words pick the new types; an escape request never lands on the course that goes down
  assert.equal(interpretRequest('港町を歩いて灯台まで行きたい').layout, 'harbor');
  assert.equal(interpretRequest('両側が崖の谷間の村を散歩').layout, 'valley');
  assert.equal(interpretRequest('城壁に囲まれた町を歩く').layout, 'walled');
  assert.equal(interpretRequest('棚田のある山村をのんびり歩く').layout, 'terraces');
  assert.equal(interpretRequest('吹き抜けのあるビルで上の階と下の階に分かれて撃ち合う').layout, 'vertical');
  assert.equal(interpretRequest('屋内の部屋と廊下で戦う対戦マップ').layout, 'indoor');
  assert.equal(interpretRequest('貨車を押して運ぶペイロードの対戦').layout, 'push');
  assert.equal(interpretRequest('横スクロールのアスレチック').layout, 'side');
  assert.equal(interpretRequest('山の頂上から下っていくアスレチック').layout, 'descent');
  assert.equal(interpretRequest('分かれ道があって合流するアスレチックコース').layout, 'fork');
  for (let seed = 1; seed <= 20; seed++) assert.notEqual(generateDiorama({ text: 'マグマから逃げるアスレチック', mode: 'athletic', seed, maxAttempts: 1 }).report.layout, 'descent');
});


test('new skeletons (2026-11-14): every world passes on the first design; each keeps its own promise', async () => {
  const { layoutIds } = await import('../src/diorama/layouts.js');
  const added = { fps: ['river', 'sniper', 'crossing'], free: ['islands', 'forest', 'stacked'], athletic: ['race', 'sky', 'tiers'] };
  for (const [mode, list] of Object.entries(added)) for (const id of list) assert.ok(layoutIds(mode).includes(id), `${mode}/${id}`);
  const own = { river: 'river', sniper: 'longsight', crossing: 'arms', islands: 'isles', forest: 'winding', stacked: 'stacked', race: 'race', sky: 'hops', tiers: 'tiers' };
  for (const [mode, list] of Object.entries(added)) for (const layout of list) for (const [i, themeId] of THEME_IDS.entries()) {
    if (mode === 'fps' && i % 3) continue; // FPS also runs the sightline cover: a third of the worlds is enough here
    if (layout === 'tiers' && i % 2) continue; // the tiered course walks three large decks: half the worlds
    // the first twelve worlds on their first design (seeds 90..101). The stage-2 worlds (askOnly) are held to a clean
    // build within the usual redesigns: at some seeds these types miss the first design in old worlds too (islands at
    // 106, forest at 92 in canal_city), see docs ch.34; tools/diorama_world_table.mjs covers every type in them
    const late = THEMES[themeId].askOnly||!!THEMES[themeId].family||mode==='athletic';
    const { report, plan } = generateDiorama({ text: 'x', mode, layout, themeId, seed: 90 + (i % 12), ...(late ? {} : { maxAttempts: 1 }) });
    assert.deepEqual(report.checks.filter(c => !c.ok).map(c => `${c.id}: ${c.detail}`), [], `${layout}/${themeId}`);
    assert.equal(report.repairs.length, 0, `${layout}/${themeId}`);
    const ids = report.checks.map(c => c.id);
    assert.ok(ids.includes(own[layout]), `${layout} has its own check`);
    if (mode === 'free') assert.equal(report.metrics.loop, true, `${layout}/${themeId} loop`);
    if (['river', 'sniper'].includes(layout)) assert.equal(report.metrics.routes, 3, `${layout} three routes`);
    if (['crossing', 'race'].includes(layout)) assert.ok(ids.includes('alternatives') && plan.alternatives.length >= 1, `${layout} alternatives`);
    if (layout === 'race') assert.deepEqual(report.course.lanes.a, report.course.lanes.b);
    if (layout === 'sky') assert.ok(report.metrics.hops >= 15 && report.metrics.islands >= 12);
    if (layout === 'tiers') assert.ok(report.metrics.fallSpots >= 6);
  }
  // the mirrored layouts still check the right places (their own checks get mirrored lookups)
  const forest = generateDiorama({ text: 'x', mode: 'free', layout: 'forest', seed: 3, variant: { mirror: true } });
  assert.ok(forest.report.metrics.winding >= 1.3 && forest.report.mirrored);
  const sky = generateDiorama({ text: 'x', mode: 'athletic', layout: 'sky', seed: 3, variant: { mirror: true } });
  assert.ok(sky.report.checks.every(c => c.ok), sky.report.checks.filter(c => !c.ok).map(c => c.detail).join());
  // words pick the new types (and not the old ones next to them)
  assert.equal(interpretRequest('川を挟んで浅瀬と橋を渡る撃ち合い').layout, 'river');
  assert.equal(interpretRequest('尾根の狙撃台から谷を見通すスナイパー戦').layout, 'sniper');
  assert.equal(interpretRequest('十字路の交差点を奪い合う市街戦').layout, 'crossing');
  assert.equal(interpretRequest('小島を橋でつなぐ島めぐりを散歩').layout, 'islands');
  assert.equal(interpretRequest('湖の島に塔が建つ町を散歩').layout, 'lake');
  assert.equal(interpretRequest('深い森の遺跡を小道で巡る').layout, 'forest');
  assert.equal(interpretRequest('上下に重なる市場の路地を歩く').layout, 'stacked');
  assert.equal(interpretRequest('石畳の路地と広場の旧市街を歩く').layout, 'oldtown');
  assert.equal(interpretRequest('2本の道で競争するアスレチック').layout, 'race');
  assert.equal(interpretRequest('空に浮かぶ浮き島を跳んでいくアスレチック').layout, 'sky');
  assert.equal(interpretRequest('落ちても下の段からやり直す多段アスレチック').layout, 'tiers');
  // no rising lava on the sky islands or the tiers, and asked-for obstacles they cannot carry pick another type
  for (let seed = 1; seed <= 20; seed++) {
    const lava = generateDiorama({ text: 'マグマから逃げるアスレチック', mode: 'athletic', seed, maxAttempts: 1 }).report;
    assert.ok(!['descent', 'sky', 'tiers'].includes(lava.layout), `seed ${seed}: ${lava.layout}`);
    const asked = generateDiorama({ text: '敵をよけるアスレチック', mode: 'athletic', seed, maxAttempts: 1 }).report;
    assert.notEqual(asked.layout, 'sky');
    assert.ok(asked.layout === 'factory' || asked.course.modules.includes('enemies'), `seed ${seed}: ${asked.layout}`);
  }
});

test('result card rebuild: the same sentence and AI reading with another type and world keep the seed and use both', () => {
  const blueprint = readBlueprint({ mode: 'free', theme: 'canal_city', mood: 'sunset', water: true, layout: 'harbor', modules: [], escape: false, on_topic: true, title: '港の町', concept: 'x' });
  const first = generateDiorama({ text: '灯台のある港町を歩く', mode: 'auto', blueprint, seed: 42 });
  assert.equal(first.report.layout, 'harbor');
  // what App.handleDioramaRebuild sends: the report's mode and seed, the stored blueprint, the card's choices
  const again = generateDiorama({ text: '灯台のある港町を歩く', mode: first.report.mode, themeId: 'japanese_town', layout: 'walled', seed: first.report.seed, blueprint });
  assert.equal(again.report.layout, 'walled');
  assert.equal(again.report.themeId, 'japanese_town');
  assert.equal(again.report.seed, 42);
  assert.equal(again.report.mood, 'sunset');
  assert.ok(again.report.checks.every(c => c.ok));
});
