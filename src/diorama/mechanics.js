// Ways of playing (2026-11-16, docs chapter 41): the play values the 40-request breadth set still answered with
// 「この部品はまだありません」 — driving vehicles, attacking and defending a treasure, hiding (while shooting, or
// hide-and-seek), dodging falling things, many different obstacles one after another, and a sliding floor.
// Each one is built by deterministic code (a map type, a course section or pieces added to a type) and checked by the
// walker here, with the same standing-spot graph the playability check uses (validate.js buildNavigation).
//   - reading: which ways of playing a request asks for (the AI's requirements of kind play, and a few plain words)
//   - layout:  which map type carries the way of playing in each mode (askOnly types, so random picks never change)
//   - checks:  drive (vehicles can go round), vault (the treasure room has ways in and out), hide (spots out of sight),
//              dodge (falling things leave time to pass), slide_safe (sliding on ice does not throw a player off),
//              variety (many different sections)
// The AI never gives coordinates: it names the way of playing, the code places and checks it.
import { WALKING } from '../core/spatialGeometry.js';
import { dioramaDynamicColliders, dioramaCollisionParts } from './collision.js';
import { animState } from './render/geometry.js';
import { EXTRA_COURSE_SHAPES } from './plans/courseShapesVariety.js';

// ways of playing that are not one course section (course sections are the modules, plans/course.js)
export const PLAY_MECHANICS = {
  vehicle: { name: '乗り物で走り回る', layouts: { fps: 'rally' } },
  defend: { name: '宝を守る側と奪う側', layouts: { fps: 'heist' } },
  hide: { name: '隠れる・かくれんぼ', layouts: { fps: 'indoor', free: 'maze' }, keep: { fps: ['indoor', 'vertical'], free: ['mansion', 'maze'] } },
  // (a type of fixed sections, the factory, the tower, the sky islands, the tiers, the rooms, cannot vary: a course instead)
  variety: { name: 'いろんな仕掛けが次々に', layouts: { athletic: 'loop' }, keep: { athletic: ['loop', 'serpentine', 'spiral', 'zigzag', 'side', 'descent', 'fork', 'race', ...Object.keys(EXTRA_COURSE_SHAPES)] } },
};
export const MECHANIC_IDS = Object.keys(PLAY_MECHANICS);

// plain words (no AI): only phrases that can only mean the way of playing
const WORDS = {
  vehicle: /車で(走|移動|駆け)|車に乗|乗り物で|乗り物に|バギー|ジープ|装甲車|戦車に乗|ドライブ|運転して|(車|乗り物)を運転|乗って(走|移動)/,
  defend: /(宝|秘宝|お宝|財宝|金庫|宝物|宝箱|旗)[^。、]{0,14}(守る側|奪う側|盗む側|奪い合|奪って|盗んで|持ち帰)|(守る側と(奪|盗)う側|(奪|盗)う側と守る側)/,
  hide: /かくれんぼ|隠れんぼ|かくれ鬼|隠れ鬼|隠れながら|隠れる場所|隠れ場所|隠れられる|物陰に隠れ|待ち伏せ/,
  variety: /(いろんな|いろいろな|色々な|様々な|さまざまな|たくさんの種類の|あらゆる|毎回ちがう|毎回違う|全部の)(種類の)?(仕掛け|ギミック|障害物|トラップ)|仕掛けが次々|ギミックが次々|全部詰め込|飽きない/,
};
export function readPlayWords(text = '') {
  const t = String(text || '');
  return MECHANIC_IDS.filter(id => WORDS[id].test(t));
}

// the ways of playing a request asks for: the AI's requirements (kind play) and the plain words
export function playAsked(request = {}) {
  const out = new Set(readPlayWords(request.text));
  for (const r of request.blueprint?.requirements || []) if (r.kind === 'play' && PLAY_MECHANICS[r.value]) {
    if (r.value === 'defend' && /爆弾|爆破|目標地点/.test(request.text || '') && !WORDS.defend.test(request.text || '')) continue;
    out.add(r.value);
  }
  return [...out];
}

// the map type that carries the ways of playing asked for (null: the type already chosen is fine)
// (hiding in a shooter moves to the rooms-and-corridors type only when the request is about the inside of a building;
// 「観覧車の陰に隠れながら」 keeps an outdoor type and is judged by the hiding check there)
const INSIDE = /屋敷|洋館|館|建物|部屋|倉庫|屋内|室内|校舎|病院|ビルの中|家の中|城の中/;
export function playLayout(mode, asked, layoutId, { forced = false, text = '' } = {}) {
  if (forced) return null;
  for (const id of ['vehicle', 'defend', 'hide', 'variety']) {
    if (!asked.includes(id)) continue;
    if (id === 'hide' && mode === 'fps' && !INSIDE.test(String(text || ''))) continue;
    const m = PLAY_MECHANICS[id], want = m.layouts[mode];
    if (!want) continue;
    if (want === layoutId || m.keep?.[mode]?.includes(layoutId)) return null;
    return want;
  }
  return null;
}

// ---- the walker's checks ----------------------------------------------------------------------------------
const eye = 1.6;

// spots out of sight: a standing spot is hidden when fewer than 1 in 8 of the standing spots within 10 m see a
// person standing there (eye to chest, solid walls, hedges, screens and buildings block the view)
// (the type's own nooks, `points`, are tested as well as an even sample of the whole floor)
export function hidingSpots(nav, see, { maxCandidates = 900, radius = 10, points = [] } = {}) {
  const { nodes } = nav;
  const step = Math.max(1, Math.floor(nodes.length / maxCandidates));
  const cand = [];
  for (let i = 0; i < nodes.length; i += step) cand.push(nodes[i]);
  for (const p of points) { const j = nav.nearest(p[0], p[2], p[1], 1.2, 0.5); if (j >= 0 && !cand.includes(nodes[j])) cand.push(nodes[j]); }
  const obs = [];
  const oStep = Math.max(1, Math.floor(nodes.length / 900));
  for (let i = 0; i < nodes.length; i += oStep) obs.push(nodes[i]);
  const hidden = [];
  for (const n of cand) {
    let seen = 0, total = 0;
    for (const o of obs) {
      const d = Math.hypot(o.x - n.x, o.z - n.z);
      if (d < 1.2 || d > radius || Math.abs(o.h - n.h) > 3) continue;
      total++;
      if (see([o.x, o.h + eye, o.z], [n.x, n.h + 1.1, n.z])) seen++;
    }
    if (total >= 8 && seen / total < 0.125) hidden.push({ x: n.x, z: n.z, h: n.h, seen, total });
  }
  // spread: clusters on a 6 m grid
  const clusters = new Set(hidden.map(s => `${Math.floor(s.x / 6)},${Math.floor(s.z / 6)}`));
  return { hidden, clusters: clusters.size, sampled: cand.length };
}

// falling things (tag 'falling'): the share of their cycle in which they hang high enough to pass under
export function fallingWindows(objects) {
  const out = [];
  for (const d of dioramaDynamicColliders(objects)) {
    if (d.tag !== 'falling' || d.anim.type !== 'slide') continue;
    const floorY = d.floorY ?? null;
    let open = 0, longest = 0, run = 0;
    const N = 240;
    for (let i = 0; i < N * 2; i++) {
      const s = animState(d.anim, (i % N) / N * d.anim.period);
      const bottom = d.pos[1] + (d.anim.dir?.[1] || 0) * s.offset - d.size[1] / 2;
      const clear = bottom > (d.clearFrom ?? 0) + WALKING.height + 1.3;
      if (i < N && clear) open++;
      run = clear ? run + 1 : 0;
      longest = Math.max(longest, Math.min(run, N));
    }
    out.push({ id: d.id, open: open / N, window: longest / N * d.anim.period, period: d.anim.period, floorY });
  }
  return out;
}

// a team spot -> spot path in the wide-floor graph: every node used has floor at the same height within 1.5 m all
// round (a 3 m wide car fits) and no wall within it
function wideGraph(nav) {
  const { nodes, nodeAt } = nav;
  const wide = new Uint8Array(nodes.length);
  nodes.forEach((n, i) => {
    let ok = true;
    for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const j = nodeAt(n.x + dx, n.z + dz, n.h, 0.35);
      if (j < 0) { ok = false; break; }
    }
    wide[i] = ok ? 1 : 0;
  });
  return wide;
}

export function mechanicChecks(objects, plan, { nav, search, at, see }) {
  const want = plan.mechanics || {};
  const checks = [], metrics = {};
  if (want.vehicle) {
    const wide = wideGraph(nav);
    const pads = plan.vehiclePads || [];
    const idx = new Map(nav.nodes.map((n, i) => [n, i]));
    const notWide = n => !wide[idx.get(n)];
    // the wide spot nearest a place (a parked car or a spawn's crates stand on the place itself)
    const wideNear = p => {
      let best = -1, bd = 4.5;
      nav.nodes.forEach((n, i) => { if (!wide[i] || Math.abs(n.h - p[1]) > 0.6) return; const d = Math.hypot(n.x - p[0], n.z - p[2]); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    const targets = plan.driveTargets || [];
    const rows = pads.map(p => {
      const s = search(wideNear(p.p), { athletic: false, blockedNodes: notWide });
      const reached = targets.filter(t => s.reached(wideNear(t.p)));
      return { name: p.name, ok: reached.length === targets.length, reached: reached.length };
    });
    // with any one road closed the cars still get across (a ring, not a single road)
    const roads = (plan.roads || []).map(r => {
      const s = search(wideNear(pads[0]?.p || plan.anchors.spawn), { athletic: false, blockedNodes: n => notWide(n) || r.test(n.x, n.h, n.z) });
      return { name: r.name, ok: s.reached(wideNear(targets[1]?.p || plan.anchors.goal)) };
    });
    metrics.drive = { pads: pads.length, wideShare: +(wide.reduce((s, v) => s + v, 0) / Math.max(1, wide.length)).toFixed(2), roads: roads.filter(r => r.ok).length };
    const ok = pads.length >= 2 && rows.every(r => r.ok) && roads.length >= 2 && roads.every(r => r.ok);
    checks.push({ id: 'drive', ok, label: '乗り物で両方の陣地と中央を回れる（幅3mの道、どの道を1本閉じても向こうへ行ける）', detail: `${rows.map(r => `${r.name}: ${r.reached}/${targets.length}か所`).join(' / ')}${roads.length ? ' / ' + roads.map(r => `${r.name}なし: ${r.ok ? '行ける' : '行けない'}`).join('・') : ''}` });
  }
  if (want.vault && plan.vault) {
    const v = plan.vault;
    // carried out: from the treasure to the attackers' spawn, with each way into the vault closed in turn
    const ways = v.doors.map((d, i) => {
      const s = search(at(v.p), { athletic: false, blockedNodes: n => Math.abs(n.x - d[0]) < 2.2 && Math.abs(n.z - d[1]) < 2.2 });
      return { name: `入口${i + 1}`, ok: s.reached(at(plan.anchors.spawn)) };
    });
    metrics.vault = { doors: v.doors.length, outWays: ways.filter(w => w.ok).length };
    const ok = v.doors.length >= 3 && ways.every(w => w.ok);
    checks.push({ id: 'vault', ok, label: '宝の部屋に入口が3か所以上あり、どの入口をふさがれても宝を持って自陣へ戻れる', detail: `入口${v.doors.length}か所・${ways.map(w => `${w.name}なし: ${w.ok ? '戻れる' : '戻れない'}`).join(' / ')}` });
  }
  if (want.hide) {
    // the type's own nooks, and both sides of every head-high board, screen or fence of a piece built as a hiding place
    const pts = [...(plan.hidePoints || [])];
    for (const o of objects) {
      if (!(o.diorama?.tags || []).includes('hiding_spot')) continue;
      for (const p of dioramaCollisionParts(o)) {
        if (p.role !== 'wall' || p.size[1] < 2) continue;
        const a = p.rot?.[1] || 0, thinX = p.size[0] < p.size[2], off = (thinX ? p.size[0] : p.size[2]) / 2 + 0.6;
        const [ux, uz] = thinX ? [Math.cos(a), -Math.sin(a)] : [Math.sin(a), Math.cos(a)];
        for (const s2 of [1, -1]) pts.push([p.pos[0] + ux * off * s2, p.pos[1] - p.size[1] / 2, p.pos[2] + uz * off * s2]);
      }
    }
    const h = hidingSpots(nav, see, { points: pts });
    const need = plan.mode === 'free' ? 12 : 8, needClusters = plan.mode === 'free' ? 6 : 4;
    metrics.hide = { spots: h.hidden.length, clusters: h.clusters, sampled: h.sampled };
    checks.push({ id: 'hide', ok: h.hidden.length >= need && h.clusters >= needClusters, label: `隠れられる場所（まわり10mのほとんどから見えない所）が${need}か所以上、${needClusters}つ以上の場所に散らばる`, detail: `${h.hidden.length}か所・${h.clusters < 10 ? `${h.clusters}つ` : h.clusters}のまとまり（${h.sampled}か所を調べた）` });
  }
  if (want.dodge) {
    const w = fallingWindows(objects);
    // a player under it for its own width (and the body) at walking speed, with room to spare
    const cross = 2.6 / WALKING.speed;
    metrics.dodge = { falling: w.length, minWindow: w.length ? +Math.min(...w.map(x => x.window)).toFixed(2) : 0 };
    const ok = w.length >= 2 && w.every(x => x.window >= cross * 3 && x.open >= 0.5);
    checks.push({ id: 'dodge', ok, label: '落ちてくる物の下を、上がっている間に歩いて通り抜けられる', detail: w.length ? `${w.length}個・上がっている時間 ${Math.round(Math.min(...w.map(x => x.open)) * 100)}%以上・通れる時間 ${metrics.dodge.minWindow}秒（通り抜けに${cross.toFixed(2)}秒）` : '落ちてくる物がありません' });
  }
  if (want.slide) {
    const ice = [];
    for (const o of objects) for (const p of dioramaCollisionParts(o)) if (p.slip) ice.push(p);
    const inside = (p, x, z) => {
      const a = -(p.rot?.[1] || 0), dx = x - p.pos[0], dz = z - p.pos[2];
      const lx = dx * Math.cos(a) + dz * Math.sin(a), lz = -dx * Math.sin(a) + dz * Math.cos(a);
      return Math.abs(lx) <= p.size[0] / 2 && Math.abs(lz) <= p.size[2] / 2;
    };
    const iceOf = n => ice.find(p => inside(p, n.x, n.z) && Math.abs(n.h - (p.pos[1] + p.size[1] / 2)) < 0.08);
    // from every spot on the ice: sliding on at walking speed along the slab (either way, and drifting half a metre
    // sideways) stays on something to stand on, or meets a wall, for the whole stopping distance
    const stop = SLIP.stopDistance;
    let iceSteps = 0, unsafe = 0;
    for (const n of nav.nodes) {
      const p = iceOf(n);
      if (!p) continue;
      iceSteps++;
      const a = p.rot?.[1] || 0, long = p.size[0] >= p.size[2];
      const ux = long ? Math.cos(a) : Math.sin(a), uz = long ? -Math.sin(a) : Math.cos(a);
      let bad = false;
      for (const dir of [1, -1]) for (const side of [0, 0.5, -0.5]) {
        if (bad) break;
        for (let s = 0.5; s <= stop; s += 0.5) {
          const x = n.x + dir * ux * s - uz * side, z = n.z + dir * uz * s + ux * side;
          if (nav.world.blocked(x, z, n.h)) break;
          const f = nav.world.floor(x, z, n.h + 0.05, 0.6);
          if (!Number.isFinite(f) || n.h - f > 1.2) { bad = true; break; }
        }
      }
      if (bad) unsafe++;
    }
    metrics.slide = { iceFloors: ice.length, iceSteps, unsafe };
    checks.push({ id: 'slide_safe', ok: ice.length >= 2 && iceSteps >= 20 && unsafe === 0, label: `氷の床を滑っても（止まるまで${stop}m）落ちずに進める`, detail: `氷の床${ice.length}枚・氷の上の立ち位置${iceSteps}・滑り落ちる所${unsafe}` });
  }
  if (want.variety) {
    const mods = plan.course?.modules || [];
    const kinds = new Set(mods).size;
    let repeatsInRow = 0;
    for (let i = 1; i < mods.length; i++) if (mods[i] === mods[i - 1]) repeatsInRow++;
    // a long course has more sections than there are kinds: then most of the kinds there are
    // A race repeats the same lane for fairness. Count that sequence once,
    // rather than demanding extra kinds because a second player has a copy.
    const lanes=plan.course?.lanes;
    const sections=lanes ? mods.length-Math.min(lanes.a.length,lanes.b.length) : mods.length;
    const room = Math.min(sections, plan.course?.kindsAvailable || sections);
    metrics.variety = { sections: mods.length, kinds };
    checks.push({ id: 'variety', ok: kinds >= 10 && kinds >= 0.6 * room && repeatsInRow === 0, label: '仕掛けの種類が10以上で（区間が多ければ仕掛けの種類の6割以上）、同じ仕掛けが続かない', detail: `${mods.length}区間・${kinds}種類${plan.course?.kindsAvailable ? `（全${plan.course.kindsAvailable}種類）` : ''}` });
  }
  return { checks, metrics };
}

// ice: how far a player at walking speed slides before stopping (dynamics.js uses the same numbers)
export const SLIP = { grip: 1.6, stopDistance: 4.5 };

// what the stage carries for each way of playing, for the report and the fidelity judge
export function mechanicsReport(analysis, plan) {
  const want = plan.mechanics || {};
  const out = {};
  const byId = Object.fromEntries((analysis.checks || []).map(c => [c.id, c]));
  if (want.vehicle) out.vehicle = { ok: !!byId.drive?.ok, detail: byId.drive?.detail || '', check: 'drive' };
  if (want.vault) out.defend = { ok: !!byId.vault?.ok, detail: byId.vault?.detail || '', check: 'vault' };
  if (want.hide) out.hide = { ok: !!byId.hide?.ok, detail: byId.hide?.detail || '', check: 'hide' };
  if (want.dodge) out.chandelier = { ok: !!byId.dodge?.ok, detail: byId.dodge?.detail || '', check: 'dodge' };
  if (want.slide) out.ice = { ok: !!byId.slide_safe?.ok, detail: byId.slide_safe?.detail || '', check: 'slide_safe' };
  if (want.variety) out.variety = { ok: !!byId.variety?.ok, detail: byId.variety?.detail || '', check: 'variety' };
  return out;
}

