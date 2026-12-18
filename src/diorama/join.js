// Joining stages (2026-11-18, docs chapter 43): one request that names several areas in order (「まず港町を歩いて、次に
//森の遺跡へ、最後は丘の上のお城」「1面は…2面は…」「遊園地 → 動物園 → 水族館」) is built as one stage per area, and the
// stages are joined into one world: each next stage is turned by quarter turns and moved so that the edge of its floor
// nearest its start meets the edge of the previous stage's floor that its goal reaches, with a bridge between them.
// The joined world is walked as one: from the first start every area of every stage, across every bridge, to the last
// goal (validate.js analyzeStage with the districts of all the stages).
//   - FPS requests are never split (a match map has no way out to the next area).
//   - A request is split only where the parts read as different places (another world, map type or centre piece):
//     「石畳の路地を通って広場へ」 is one old town, not two stages.
// Nothing here changes how one stage is made: each part is generateDiorama of its own words.
import { generateDiorama, overviewCamera } from './generate.js';
import { interpretRequest } from './interpret.js';
import { extractContentsLocal } from './contents.js';
import { analyzeStage, buildNavigation } from './validate.js';
import { createStage, stageToObjects } from './stage.js';
import { createRng, hashString } from './rng.js';
import { resolveTheme } from './themes.js';
import { shade } from './kit.js';

export const MAX_STAGES = 4;
const r2 = v => Math.round(v * 100) / 100;

// ---- reading: where the request goes from one area to the next ----
const STAGE_NO = /(?:^|[、。\s])(?:[0-9０-９一二三四五]+)(?:面|ステージ|エリア)(?:目)?(?:は|で|が)/g;
const SEQUENCE = /(?:、|。|\s)*(?:次に|それから|その先に|その次に|そのあと|その後|最後に|最後は|最後には|続いて)(?:、)?/g;
// (a て-form followed by いく / くる is one movement, 「渡っていく」, not a step to the next area)
// (2026-11-23, docs chapter 47) 「村に入り、村から…へ向かう」: entering a place is a step too
const PASS = /(?:を出て|を抜けて|を抜け|を通って|を通り|を越えて|を渡って|を渡ったあと|たあと|のあと|に入り|に入って|へ入り|へ入って)(?!い[くけきか]|く[るれ]|き[たま])(?:、)?/g;
const LIST_JOIN = /(.+?)(?:を|が)?(?:つなげ|つない|続く|連なる)/;
// split the words into the parts of a journey; the parts before checking that they are different places
export function splitParts(text = '') {
  const t = String(text || '').trim();
  let parts = null, weak = false;
  if (/→|->|⇒/.test(t)) parts = t.split(/→|->|⇒/);
  else if ((t.match(STAGE_NO) || []).length >= 2) parts = t.split(STAGE_NO);
  else if (/(?:まず|最初は|最初に)/.test(t) && SEQUENCE.test(t)) { SEQUENCE.lastIndex = 0; parts = t.replace(/(?:まず|最初は|最初に)(?:、)?/, '').split(SEQUENCE); }
  else if ((t.match(PASS) || []).length >= 1) {
    // 「AからBを抜けて、Cへ」: A, B, C (a weak sign: kept only for three parts, or two that name different worlds)
    // (a later part 「村から丘の上の城へ向かう」 is split at から too; the same place twice in a row is one part)
    parts = t.split(PASS).flatMap((s, i) => (/から/.test(s) && (i === 0 || /から.{2,}(?:へ|に|を目指)/.test(s)) ? s.split(/から/) : [s])).filter((s, i, a) => !i || s.replace(/[、。\s]/g, '') !== a[i - 1].replace(/[、。\s]/g, ''));
    weak = true;
  } else if (LIST_JOIN.test(t)) {
    const list = t.match(LIST_JOIN)[1];
    const items = list.split(/と、|と|、/);
    if (items.length >= 2) parts = items;
  }
  SEQUENCE.lastIndex = 0; PASS.lastIndex = 0; STAGE_NO.lastIndex = 0;
  if (!parts) return [t];
  const out = parts.map(s => s.replace(/^[、。\s]+|[、。\s]+$/g, '').replace(/^(?:の順に回る|の順に)$/, '')).filter(s => s.length >= 2 || /^[一-龥]$/.test(s)); // (a one-kanji place, 「森」「村」, is a place)
  out.weak = weak;
  return out;
}
// what a part reads as: its world, its map type, its centre piece
function placeOf(part, mode) {
  const r = interpretRequest(part, { mode });
  const c = extractContentsLocal(part);
  // (obstacle sections alone are steps of one course, 「最初はベルトコンベア、次に歯車」, not areas)
  const cue = !r.reading?.noCue && ((r.reading?.themeWords || []).length || r.layout || c?.centerpiece || c?.scenery?.length);
  return { theme: r.themeId, world: (r.reading?.themeWords || []).length > 0, layout: r.layout, centre: c?.centerpiece || null, cue: !!cue };
}
// the areas of a request: two or more parts that each name something and are not all the same place; else one
export function joinAreas(text = '', { mode } = {}) {
  const whole = interpretRequest(text, mode ? { mode } : {});
  const m = mode && mode !== 'auto' ? mode : whole.mode;
  if (m === 'fps') return { mode: m, areas: [text] };
  // one setting declared for the whole (「おもちゃの国が舞台。最初は…次に…最後は…」): the order is of the steps in it
  if (/が舞台|を舞台に|舞台は|が舞台の/.test(text)) return { mode: m, areas: [text] };
  const all = splitParts(text), parts = all.slice(0, MAX_STAGES);
  parts.weak = all.weak;
  if (parts.length < 2) return { mode: m, areas: [text] };
  const places = parts.map(p => placeOf(p, m));
  if (!places.every(p => p.cue)) return { mode: m, areas: [text] };
  if (parts.weak && parts.length < 3 && !(places[0].world && places[1].world && places[0].theme !== places[1].theme)) return { mode: m, areas: [text] };
  // neighbours that read as the same place are one area
  const areas = [];
  places.forEach((p, i) => {
    const prev = areas[areas.length - 1];
    if (prev && prev.place.theme === p.theme && prev.place.layout === p.layout && prev.place.centre === p.centre) prev.text += '、' + parts[i];
    else areas.push({ text: parts[i], place: p });
  });
  return { mode: m, areas: areas.length >= 2 ? areas.map(a => a.text) : [text] };
}

// ---- moving and turning a built stage (objects keep their parts relative to the piece's centre) ----
// exact quarter turns (no rounding: the terrain's pieces sit on binary-exact quarter-metre centres the walk relies on)
const QT = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // [cos, sin] of 0, 90, 180, 270 degrees
const rotXZ = (x, z, a) => { const q = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4, [c, s] = QT[q]; return [x * c + z * s + 0, -x * s + z * c + 0]; };
const rotP = (p, a, d = [0, 0, 0]) => { const [x, z] = rotXZ(p[0], p[2], a); return [x + d[0], p[1] + d[1], z + d[2]]; };
const rotV = (p, a) => { const [x, z] = rotXZ(p[0], p[2], a); return [x, p[1], z]; };
export function moveObjects(objects, q, d, prefix) {
  const a = (q % 4) * Math.PI / 2, odd = q % 2 === 1;
  return objects.map(o => {
    const out = { ...o, id: `${prefix}${o.id}`, pos: rotP(o.pos, a, d), size: odd ? [o.size[2], o.size[1], o.size[0]] : [...o.size] };
    if (o.diorama) {
      const g = o.diorama;
      out.diorama = {
        ...g,
        stage: `${prefix}${g.stage}`,
        ...(g.parts ? { parts: g.parts.map(p => ({ ...p, p: rotV(p.p, a), r: [p.r[0], (p.r[1] || 0) + a, p.r[2]] })) } : {}),
        ...(g.colliders ? { colliders: g.colliders.map(c => ({ ...c, p: rotV(c.p, a), ry: (c.ry || 0) + a, ...(c.push ? { push: rotXZ(c.push[0], c.push[1], a) } : {}), ...(c.swimPush ? {swimPush:rotV(c.swimPush,a)} : {}) })) } : {}),
        ...(g.anims ? { anims: g.anims.map(n => ({ ...n, ...(n.center ? { center: rotP(n.center, a, d) } : {}), ...(n.dir ? { dir: rotV(n.dir, a) } : {}), ry: (n.ry || 0) + a })) } : {}),
        ...(g.hazards ? { hazards: g.hazards.map(h => ({ ...h, p: rotV(h.p, a), ry: (h.ry || 0) + a })) } : {}),
        ...(g.models ? { models: g.models.map(m => ({ ...m, p: rotV(m.p, a), ry: (m.ry || 0) + a })) } : {}),
      };
    }
    return out;
  });
}
const movePoint = (p, q, d) => (p ? rotP(p, (q % 4) * Math.PI / 2, d) : p);

// ---- where two stages meet ----
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // east, south, west, north (+z is south: gates.js edgeOf)
const SIDE_OF = { east: 0, south: 1, west: 2, north: 3 };
function footprint(objects) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) if (o.role === 'diorama' && o.diorama?.kind === 'terrain') { x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2); z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2); }
  return Number.isFinite(x0) ? { x0, x1, z0, z1 } : null;
}
const corners = f => [[f.x0, f.z0], [f.x1, f.z0], [f.x0, f.z1], [f.x1, f.z1]];
const projMax = (f, n) => Math.max(...corners(f).map(([x, z]) => x * n[0] + z * n[1]));
const projMin = (f, n) => Math.min(...corners(f).map(([x, z]) => x * n[0] + z * n[1]));
const overlaps = (a, b, m) => a.x0 - m < b.x1 && b.x0 - m < a.x1 && a.z0 - m < b.z1 && b.z0 - m < a.z1;
// the floor reached from `from` that lies farthest toward n (an edge of the island the walk can stand on), with room
// for a 3 m bridge (the floor reached also 1.2 m to each side of it)
function edgeFloor(objects, from, n, mode) {
  const nav = buildNavigation(objects, { athletic: mode === 'athletic' });
  const start = nav.nearest(from[0], from[2], from[1]);
  if (start < 0) return null;
  const s = nav.search(start);
  const reached = nav.nodes.map((nd, i) => (s.reached(i) ? nd : null)).filter(Boolean);
  const key = nd => `${Math.round(nd.x * 2)},${Math.round(nd.z * 2)}`;
  const set = new Set(reached.map(key));
  let best = null;
  for (const nd of reached) {
    const along = nd.x * n[0] + nd.z * n[1];
    const side = [-n[1], n[0]];
    const roomy = [-1.2, 1.2].every(t => [-0.5, 0, 0.5].some(e => set.has(key({ x: nd.x + side[0] * (t + e * 0.5), z: nd.z + side[1] * (t + e * 0.5) }))));
    if (!roomy) continue;
    const lateral = Math.abs((nd.x - from[0]) * -n[1] + (nd.z - from[2]) * n[0]);
    const score = along - lateral * 0.15;
    if (!best || score > best.score) best = { score, p: [nd.x, nd.h, nd.z] };
  }
  return best?.p || null;
}
// open the way onto the bridge: low railings and kerbs (not floors, not walls taller than a railing) in the bridge's
// corridor are taken out, colliders and their parts
// the floors a stage walks on (from its start): raised floor there is a street, not a bank to cut
function walkedTops(objects, from, mode) {
  const nav = buildNavigation(objects, { athletic: mode === 'athletic' });
  const st = nav.nearest(from[0], from[2], from[1]);
  const set = new Set();
  if (st < 0) return set;
  const s = nav.search(st);
  nav.nodes.forEach((n, i) => { if (s.reached(i)) set.add(`${Math.round(n.x)},${Math.round(n.z)},${Math.round(n.h * 2)}`); });
  return set;
}
function clearCorridor(objects, from, to, h, walked = null, bank = false) {
  // in the bridge's own frame: along it from 0.3 m past its start to 0.3 m before its end (nothing behind the two
  // floors it joins is touched), 1.7 m to each side
  const dx = to[0] - from[0], dz = to[2] - from[2], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
  const inside = (x, y, z, sy) => {
    const t = (x - from[0]) * ux + (z - from[2]) * uz, u = Math.abs(-(x - from[0]) * uz + (z - from[2]) * ux);
    return t > 0.3 && t < L - 0.3 && u < 1.7 && y - sy / 2 < h + 1.5 && y + sy / 2 > h + 0.05;
  };
  return objects.map(o => {
    if (o.role !== 'diorama' || !o.diorama?.colliders) return o;
    const g = o.diorama;
    // the island's own rim (terrain: kerbs, parapets, rim rocks) is cut whatever its height; elsewhere only what a
    // railing is (a building stays: a walk blocked by it is a failed join, tried on another side)
    const rim = g.kind === 'terrain';
    // (terrain raised above the bridge at the rim, a step or a bank, is cut down too: the deck is the floor there)
    const walkedTop = c => { const top = o.pos[1] + c.p[1] + c.s[1] / 2, x = o.pos[0] + c.p[0], z = o.pos[2] + c.p[2]; if (!walked) return false; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (walked.has(`${Math.round(x) + dx},${Math.round(z) + dz},${Math.round(top * 2)}`)) return true; return false; };
    const low = c => (rim ? (!c.walk || (bank && o.pos[1] + c.p[1] + c.s[1] / 2 > h + 0.3 && !walkedTop(c))) : !c.walk && c.s[1] <= 1.7) && inside(o.pos[0] + c.p[0], o.pos[1] + c.p[1], o.pos[2] + c.p[2], c.s[1]);
    const cut = g.colliders.filter(low);
    if (!cut.length) return o;
    const parts = (g.parts || []).filter(p => !(rim ? o.pos[1] + p.p[1] + p.s[1] / 2 > h + 0.3 && (bank || p.s[1] <= 6) && !walkedTop(p) && inside(o.pos[0] + p.p[0], o.pos[1] + p.p[1], o.pos[2] + p.p[2], p.s[1]) : p.s[1] <= 1.7 && inside(o.pos[0] + p.p[0], o.pos[1] + p.p[1], o.pos[2] + p.p[2], p.s[1]) && !(p.s[0] > 3 && p.s[2] > 3)));
    return { ...o, diorama: { ...g, colliders: g.colliders.filter(c => !low(c)), parts } };
  });
}
// the bridge: a deck of planks on two beams, a railing each side, posts down to nothing (the islands float)
// the bridge (2026-11-18: built to read from the overview): a deck of planks on beams with coloured fascia boards, a
// railing each side, and at each end a gate in that stage's colours (two tall posts, a lintel above head height, a flag,
// a lantern), with sagging cables from the gates to the middle and hangers down to the railing. The walk is the deck
// between the railings (3.1 m); the gate posts stand outside them.
function bridgePiece(themeA, themeB, from, to, h, id, name) {
  const stage = createStage(themeA, createRng(hashString(id)), { seed: 1 });
  const dx = to[0] - from[0], dz = to[2] - from[2], L = Math.hypot(dx, dz) + 1.2, ry = Math.atan2(-dz, dx);
  const mid = [(from[0] + to[0]) / 2, h, (from[2] + to[2]) / 2];
  const wood = themeA.wood || '#8a6a44', accA = themeA.accent?.[0] || '#d8382a', accB = themeB.accent?.[0] || accA;
  stage.piece(name, 'bridge', k => k.at(mid[0], h, mid[2], ry, kk => {
    kk.floor([0, -0.2, 0], [L, 0.4, 3.2], shade(wood, 1.12));
    for (let x = -L / 2 + 0.3; x < L / 2; x += 0.7) kk.box([x, 0.01, 0], [0.12, 0.02, 3.2], shade(wood, 0.85));
    // a runner down the middle in the two stages' colours (the deck reads from above)
    kk.box([-L / 4, 0.025, 0], [L / 2, 0.03, 1.6], accA);
    kk.box([L / 4, 0.025, 0], [L / 2, 0.03, 1.6], accB);
    for (const s of [-1, 1]) {
      // fascia boards along the deck's edges, half in each stage's colour
      kk.box([-L / 4, -0.25, s * 1.66], [L / 2, 0.5, 0.12], accA);
      kk.box([L / 4, -0.25, s * 1.66], [L / 2, 0.5, 0.12], accB);
      kk.solid([0, 0.55, s * 1.55], [L, 0.1, 0.12], themeA.trim || '#f0e6c8');
      for (let x = -L / 2 + 0.6; x < L / 2; x += 2) kk.box([x, 0.3, s * 1.55], [0.14, 0.6, 0.14], themeA.trim || '#f0e6c8');
      kk.box([0, -0.62, s * 1.2], [L, 0.3, 0.3], shade(wood, 0.7));
    }
    // the gates at both ends, and the cables between them
    const top = 8;
    [[-L / 2 + 0.4, accA, themeA], [L / 2 - 0.4, accB, themeB]].forEach(([x, acc, th]) => {
      for (const s of [-1, 1]) {
        kk.solid([x, top / 2, s * 2.05], [0.42, top, 0.42], acc);
        kk.box([x, top + 0.2, s * 2.05], [0.6, 0.4, 0.6], shade(acc, 0.75));
      }
      kk.box([x, top - 0.3, 0], [0.5, 0.45, 4.7], shade(acc, 0.85));
      kk.box([x, 3.4, 0], [0.4, 0.35, 4.6], shade(acc, 0.85));
      kk.box([x, top + 0.85, 0], [0.06, 1.3, 0.06], '#4a4a4a');
      kk.box([x + 0.45 * Math.sign(-x), top + 1.25, 0], [0.9, 0.55, 0.04], th.accent?.[1] || acc);
      kk.box([x, top - 0.9, 0], [0.04, 0.6, 0.04], '#3a3a3a');
      kk.part('sphere', [x, top - 1.3, 0], [0.45, 0.55, 0.45], th.glow || '#ffd88a', { m: 'glow' });
    });
    const N = 12, x0 = -L / 2 + 0.4, x1 = L / 2 - 0.4, sag = y => top - 0.2 - (top - 1.8) * (1 - Math.pow((2 * y - (x0 + x1)) / (x1 - x0), 2));
    for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
      const a = x0 + (x1 - x0) * i / N, b = x0 + (x1 - x0) * (i + 1) / N, ya = sag(a), yb = sag(b);
      kk.box([(a + b) / 2, (ya + yb) / 2, s * 2.05], [Math.hypot(b - a, yb - ya) + 0.02, 0.09, 0.09], '#3a3a40', { rz: Math.atan2(yb - ya, b - a) });
      if (i > 0) kk.box([a, (ya + 0.6) / 2, s * 1.8], [0.04, ya - 0.6, 0.04], '#3a3a40');
    }
    kk.tags?.add('bridge');
  }), { label: name });
  return stageToObjects(stage, { stageId: id }).filter(o => o.role === 'diorama');
}

// ---- the joined world ----
export function generateJoined(request = {}) {
  const started = Date.now();
  // one mode for the whole request (the editor passes 'auto' or nothing when no mode button is pressed)
  const asked = request.mode && request.mode !== 'auto' ? request.mode : null;
  const { mode, areas } = request.areas ? { mode: asked || joinAreas(request.text).mode, areas: request.areas } : joinAreas(request.text, { mode: asked });
  if (areas.length < 2) return null;
  const seed = Number.isFinite(request.seed) ? request.seed : hashString(`join|${request.text}`);
  // (2026-11-18, docs chapter 44) an area is assembled only when it asks for a layout (assemble: 'asked')
  // (2026-11-24, docs chapter 48) an area that names the forest (「森、村」) is the forest type in the free mode, so the
  // forest shows; two stages in a row are not the same type (a later one is built again with the next seeds, up to 3)
  const areaLayout = (text, i) => (mode === 'free' && !request.blueprints?.[i]?.layout && /森|林/.test(text) && !/森林公園/.test(text) ? 'forest' : null);
  // (2026-11-24, docs chapter 49) a forest area that also names a village (「森、村」) gets the village's houses among the
  // trees (the local reading; an AI reading brings its own things)
  const village = (text, i) => (areaLayout(text, i) && !request.blueprints?.[i] && /村|集落|里/.test(text) ? { contents: { ...(extractContentsLocal(text) || {}), village: true } } : {});
  // (and a press of 「別の配置で作る」, request.vary, presses every area: the forest keeps its type with another layout, an
  // area read by its words takes the press's own build, so a stage's type and its words change)
  const buildArea = (text, i, k = 0) => generateDiorama({ text, mode, seed: (seed + i * 7919 + k * 104729) % 2147483647, assemble: 'asked', ...(request.vary ? { vary: request.vary } : {}), ...(areaLayout(text, i) ? { layout: areaLayout(text, i) } : {}), ...village(text, i), ...(request.blueprints?.[i] ? { blueprint: request.blueprints[i] } : {}) });
  const built = [];
  areas.forEach((text, i) => {
    let r = buildArea(text, i);
    for (let k = 1; k <= 3 && i > 0 && r.report.layout === built[i - 1].report.layout && !areaLayout(text, i); k++) r = buildArea(text, i, k);
    built.push(r);
  });
  let objects = [], placed = [], districts = [], connectors = [];
  let prevDir = 0; // the way the chain goes on (index into SIDES), east first
  for (let i = 0; i < built.length; i++) {
    const r = built[i], prefix = `j${i}_`;
    const entrance = r.report.gates?.entrances?.[0];
    if (i === 0) {
      const objs = moveObjects(r.objects, 0, [0, 0, 0], prefix);
      objects.push(...objs);
      placed.push({ q: 0, d: [0, 0, 0], foot: footprint(objs), r, objs });
      continue;
    }
    // try the way on: straight on, then the previous goal's nearest side, then the rest
    const prev = placed[i - 1];
    const prevExit = prev.r.report.gates?.exits?.[0];
    const goalP = movePoint(prevExit?.p || prev.r.report.playStart, prev.q, prev.d);
    const exitSide = prevExit?.edge?.side ? (SIDE_OF[prevExit.edge.side] + prev.q) % 4 : prevDir;
    const order = [...new Set([prevDir, exitSide, (prevDir + 1) % 4, (prevDir + 3) % 4])];
    let done = null;
    for (const dir of order) {
      const n = SIDES[dir];
      const eA = edgeFloor(objects, goalP, n, mode);
      if (!eA) continue;
      // turn the next stage so the side its start is nearest faces back along n
      const entSide = entrance?.edge?.side ? SIDE_OF[entrance.edge.side] : 2;
      const q = ((dir + 2) - entSide + 8) % 4;
      const turned = moveObjects(r.objects, q, [0, 0, 0], prefix);
      const startP = movePoint(entrance?.p || r.report.playStart, q, [0, 0, 0]);
      const eB0 = edgeFloor(turned, startP, [-n[0], -n[1]], mode);
      if (!eB0) continue;
      // place it so the two edges face each other on one line, at one height, with a gap that clears both islands
      const fA = footprint(objects), fB = footprint(turned);
      const reachA = projMax(fA, n) - (eA[0] * n[0] + eA[2] * n[1]);
      const backB = (eB0[0] * n[0] + eB0[2] * n[1]) - projMin(fB, n);
      // (the islands stand 8 m apart past their rims, so the bridge shows between them in the overview)
      const gap = Math.max(9, reachA + backB + 8);
      const target = [eA[0] + n[0] * gap, eA[1], eA[2] + n[1] * gap];
      const d = [target[0] - eB0[0], eA[1] - eB0[1], target[2] - eB0[2]];
      const objs = moveObjects(r.objects, q, d, prefix);
      const foot = footprint(objs);
      if (placed.some(pl => overlaps(pl.foot, foot, 3))) continue;
      const eB = [eB0[0] + d[0], eB0[1] + d[1], eB0[2] + d[2]];
      // build the join and walk it: from the previous goal across the bridge to this stage's start
      const h = eA[1];
      const bridge = bridgePiece(resolveTheme(prev.r.report.themeId), resolveTheme(r.report.themeId), eA, eB, h, `join${i}`, `つなぎの橋${i}（${prev.r.report.title}→${r.report.title}）`);
      const sB = movePoint(r.plan.anchors.spawn, q, d);
      const wA = walkedTops(objects, goalP, mode), wB = walkedTops(objs, sB, mode);
      // first only the rim's rocks and parapets; then also a bank of the rim's terrain above the bridge (never a
      // floor the stage walks on); each kept only when the walk crosses and every area of both stages is still reached
      for (const bank of [false, true]) {
        const objsA = clearCorridor(objects, eA, eB, h, wA, bank), objsB = clearCorridor(objs, eA, eB, h, wB, bank);
        const all = [...objsA, ...objsB, ...bridge];
        const nav = buildNavigation(all, { athletic: mode === 'athletic' });
        const from = nav.nearest(goalP[0], goalP[2], goalP[1]), toN = nav.nearest(sB[0], sB[2], sB[1]);
        if (from < 0 || toN < 0 || !nav.search(from).reached(toN)) continue;
        if (bank) {
          const plan = { mode, anchors: { spawn: movePoint(placed[0].r.plan.anchors.spawn, 0, [0, 0, 0]), goal: sB }, districts: [...placed.flatMap(pl => (pl.r.plan.districts || []).map(ds => ({ ...ds, p: movePoint(ds.p, pl.q, pl.d) }))), ...(r.plan.districts || []).map(ds => ({ ...ds, p: movePoint(ds.p, q, d) }))] };
          if (!analyzeStage(all, plan).checks.find(c => c.id === 'reach')?.ok) continue;
        }
        done = { dir, q, d, objs: objsB, foot, eA, eB, all };
        break;
      }
      if (done) break;
    }
    if (!done) return { ...built[0], report: { ...built[0].report, joined: { areas, failed: `「${areas[i]}」をつなぐ場所がありませんでした` } } };
    objects = done.all;
    const objsB = done.objs;
    connectors.push({ from: i - 1, to: i, length: r2(Math.hypot(done.eB[0] - done.eA[0], done.eB[2] - done.eA[2])), side: ['east', 'south', 'west', 'north'][done.dir] });
    placed.push({ q: done.q, d: done.d, foot: done.foot, r, objs: objsB });
    prevDir = done.dir;
  }
  // markers: the first start and the last goal stay; the goals and starts between become checkpoints
  const firstStart = placed[0].objs.find(o => o.role === 'spawn')?.id;
  const lastGoal = placed[placed.length - 1].objs.find(o => o.role === 'goal')?.id;
  objects = objects.map(o => ((o.role === 'spawn' && o.id !== firstStart) || (o.role === 'goal' && o.id !== lastGoal) ? { ...o, role: 'checkpoint', name: `チェックポイント（${o.role === 'goal' ? 'ゴール' : 'スタート'}・${o.diorama?.title || ''}）`, color: '#1e90ff' } : o));
  // the joined walk: every stage's areas from the first start
  placed.forEach((pl, i) => {
    const plan = pl.r.plan;
    for (const ds of plan.districts || []) districts.push({ ...ds, id: `j${i}_${ds.id}`, name: `${i + 1}つ目・${ds.name}`, p: movePoint(ds.p, pl.q, pl.d) });
  });
  const last = placed[placed.length - 1];
  const spawn = movePoint(placed[0].r.plan.anchors.spawn, 0, [0, 0, 0]);
  const goal = movePoint(last.r.plan.anchors.goal || last.r.plan.anchors.spawn, last.q, last.d);
  const plan = { mode, anchors: { spawn, goal }, districts };
  const analysis = analyzeStage(objects, plan);
  const reach = analysis.checks.find(c => c.id === 'reach');
  // (2026-11-26, docs chapter 50) each stage's part of the headline follows its type, so a press that builds another
  // type says so (「森の中の遺跡 → 段々の丘の町」 -> 「… → 城塞と城下の丘・下から上へ登る」); it was the worlds' names only
  const head = pl => { const r = pl.r.report, ln = String(r.layoutName || ''); if (r.layout === 'assembled') { const inner = (ln.match(/（([^・）]+)/) || [])[1]; return inner ? `${r.title}・${inner}` : r.title; } return ln.split('（')[0] || r.title; };
  const report = {
    ...placed[0].r.report,
    title: placed.map(head).join(' → '),
    layout: 'joined', layoutName: `${placed.length}つのステージをつないだ世界`,
    joined: {
      areas,
      stages: placed.map((pl, i) => ({ text: areas[i], title: pl.r.report.title, head: head(pl), layout: pl.r.report.layout, layoutName: pl.r.report.layoutName, themeId: pl.r.report.themeId, themeName: pl.r.report.themeName, checks: pl.r.report.checks, turn: pl.q, fidelity: pl.r.report.fidelity })),
      connectors,
      walk: { ok: !!reach?.ok, detail: reach?.detail || '' },
    },
    story: placed.map((pl, i) => `${i + 1}つ目「${areas[i]}」：${pl.r.report.story}`).join(' ') + ` ステージの間は橋でつながり、最初のスタートから最後のゴールまで歩いて行けます。`,
    checks: [{ id: 'joined_walk', ok: !!reach?.ok, label: `つないだ${placed.length}つのステージを、最初のスタートから全エリアへ歩いて行ける`, detail: reach?.detail || '' }, ...placed.flatMap((pl, i) => pl.r.report.checks.map(c => ({ ...c, id: `j${i}_${c.id}`, label: `${i + 1}つ目：${c.label}` })))],
    repairs: placed.flatMap(pl => pl.r.report.repairs),
    metrics: { ...analysis.metrics, stages: placed.length },
    pieceCount: objects.filter(o => o.role === 'diorama').length,
    ms: Date.now() - started,
    camera: overviewCamera(mode, objects),
    playStart: spawn,
    playLookAt: [goal[0], spawn[1] + 3.5, goal[2]],
    gates: { entrances: (placed[0].r.report.gates?.entrances || []), exits: (last.r.report.gates?.exits || []).map(g => ({ ...g, p: movePoint(g.p, last.q, last.d), facing: rotXZ(g.facing[0], g.facing[1], (last.q % 4) * Math.PI / 2).map(r2) })) },
    // (2026-11-23, docs chapter 47) the order of the areas, kept: one item on the card (no item said 「指定なし」 before)
    aiReading: placed.map(pl => pl.r.report.aiReading).find(Boolean) || null,
    ...(request.aiFailed ? { aiFailed: request.aiFailed } : {}),
    fidelity: { source: 'joined', items: [{ kind: 'layout', value: 'order', label: '配置・順番', status: 'met', quote: areas.join(' → '), reason: `${placed.map(head).join(' → ')} の順につないだ` }], total: 1, met: 1, partial: 0, missed: 0, unknown: 0 },
  };
  return { objects, report, plan };
}

// one request: joined when it names several areas in order, else the one stage as always
export function generateWorld(request = {}) {
  if (!request.noJoin && !request.blueprint) {
    const joined = generateJoined(request);
    if (joined && !joined.report.joined?.failed) return joined;
  }
  return generateDiorama(request);
}
