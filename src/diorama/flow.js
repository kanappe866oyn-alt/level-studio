// (2026-12-09, docs chapter 68) 遊びの流れ: the order a stage is played in, not only its shape. Two stages that look
// alike can still be played differently: find the key and open its door, reach the far end and open a shortcut back
// to the start, climb to the top and come back down, press a switch and a bridge comes out.
//   words  the reading (the AI's `flow` field, or the plain words below) names only kinds of flow, never places
//   graph  the code divides the stage's own walk grid (validate.js buildNavigation) into its places (the plan's
//          districts: rooms, areas, course sections) and finds the passages between them: 部屋や場所のつながりの図
//   build  on that graph the code chooses where each step goes (a door on a passage the way to the goal must cross,
//          the key in a side place reached before it, a bridge across a gap from the far end back toward the start)
//          and builds the pieces there: keys, doors, switches and bridges are dynamic pieces (dynamics.js, flowPlay.js)
//   check  the same walk grid in each state of play (doors shut, then opened one by one, bridges out, then in): every
//          key and switch is reached before its door, the goal is reached without any shortcut, and no state leaves a
//          player somewhere they cannot go on from (Unexplored's lock-and-key cycles, on the graph of places)
// A sentence with no flow words builds exactly as before (nothing here runs).
import { buildNavigation } from './validate.js';
import { createStage, stageToObjects } from './stage.js';
import { createRng, hashString } from './rng.js';
import { WALKING, createSpatialWorld } from '../core/spatialGeometry.js';

export const FLOW_KINDS = {
  key: { name: '鍵を取って扉を開ける', word: '鍵と扉' },
  gate: { name: 'スイッチで扉を開ける', word: 'スイッチで開く道' },
  shortcut: { name: '奥まで行くと、スタートへの近道が開く', word: '近道' },
  bridge: { name: 'スイッチで橋を出す', word: 'スイッチで橋' },
  topdown: { name: '上から下へ降りて戻る', word: '上から下へ' },
  sequence: { name: '番号順に三つのスイッチを押す', word: '順番スイッチ' },
  timed: { name: '周期的に開く扉を通る', word: '時間で開く扉' },
  pressure: { name: '圧力板を踏んでいる間と猶予時間だけ扉が開く', word: '圧力板の扉' },
};
export const FLOW_IDS = Object.keys(FLOW_KINDS);
// each mode's own flow when only 「遊びの流れ」「謎解き」 is said: exploring (free), a course's shortcut back (athletic),
// a way between the bases that opens (FPS)
export const MODE_FLOWS = { free: ['key', 'shortcut'], athletic: ['shortcut'], fps: ['gate'] };

// plain words (no AI): only phrases that can only mean a flow
const SWITCH = '(スイッチ|レバー|ボタン|仕掛け)';
const WORDS = {
  key: /鍵(?!盤|穴)|カギ|キーを(探|取|拾|見つけ|集め)|錠前/,
  gate: new RegExp(`${SWITCH}[^。]{0,14}(開く|開け|ひらく|ひらけ|開いて)|(扉|門|ドア|シャッター|通路)が開く|開く(扉|門|ドア|通路)`),
  shortcut: /近道|ショートカット|抜け道|近回り|戻り道/,
  bridge: new RegExp(`${SWITCH}[^。]{0,14}橋|橋[^。]{0,8}(出る|出す|出て|出現|現れ|かか|架か|伸び)`),
  topdown: /上から下[へにまで]|上の階から|上(の方)?から(降|下)り|(降|下)りて(戻|帰)|(登|上|のぼ)って(から)?(降|下)り|(てっぺん|頂上|屋上|最上階)から(降|下)り/,
  sequence: /順番に押す|順番に.{0,8}スイッチ|番号順|順序スイッチ/,
  timed: /時間で開|一定時間ごと|周期的に開|時限扉/,
  pressure: /圧力板|感圧板|踏むと開/,
};
const GENERIC = /遊びの流れ|遊び方の流れ|謎解き|仕掛けを解|ギミックを解/;

export function readFlowWords(text = '', mode = null) {
  const t = String(text || '');
  const out = new Set(FLOW_IDS.filter(id => WORDS[id].test(t)));
  if(['sequence','timed','pressure'].some(id=>out.has(id)))out.delete('gate');
  // 「鍵で扉を開ける」 is the key's door, not a switch's: the switch door needs the switch itself named
  if (out.has('gate') && out.has('key') && !new RegExp(SWITCH).test(t)) out.delete('gate');
  // a switch that brings out a bridge is the bridge, not a door
  if (out.has('gate') && out.has('bridge') && !/(扉|門|ドア|シャッター|通路)/.test(t)) out.delete('gate');
  if (!out.size && GENERIC.test(t) && MODE_FLOWS[mode]) for (const id of MODE_FLOWS[mode]) out.add(id);
  return FLOW_IDS.filter(id => out.has(id));
}

// the flows a request asks for: the plain words and the AI's `flow` field (ids only)
export function flowAsked(request = {}, mode = null) {
  const out = new Set(readFlowWords(request.text, mode));
  for (const id of request.blueprint?.flow || []) if (FLOW_KINDS[id] && (id !== 'topdown' || out.has('topdown'))) out.add(id);
  return FLOW_IDS.filter(id => out.has(id));
}

export const FLOW_SCHEMA = { type: 'array', items: { type: 'string' } };
export function flowPrompt() {
  return 'flow: 依頼が遊びの流れ（順番に解いて進む遊び方）を言っているときだけ、次から選ぶ（なければ空配列）: '
    + FLOW_IDS.map(id => `${id}=${FLOW_KINDS[id].name}`).join(' / ')
    + '。「遊びの流れ」「謎解き」だけなら、free は key と shortcut、athletic は shortcut、fps は gate。どの部屋・どこに置くか、座標や距離は書かない（置き場所はプログラムが部屋や場所のつながりの図から決める）。';
}
export function readFlow(raw) {
  return Array.isArray(raw) ? [...new Set(raw.filter(id => FLOW_KINDS[id]))] : [];
}

// ---- the graph of places ------------------------------------------------------------------------------------
const r2 = v => Math.round(v * 100) / 100;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// breadth-first over the walk grid from some nodes, with metres walked (`skip`: nodes that cannot be entered)
function walkFrom(nav, sources, skip = null) {
  const n = nav.nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const queue = [];
  for (const s of sources) if (s >= 0 && dist[s] === Infinity && !(skip && skip(nav.nodes[s]))) { dist[s] = 0; queue.push(s); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], a = nav.nodes[i];
    for (const j of nav.neighbours(i)) {
      if (dist[j] !== Infinity) continue;
      const b = nav.nodes[j];
      if (skip && skip(b)) continue;
      // A jump edge must not tunnel through a closed door. Checking only its
      // destination accepted hops from one side of a thin leaf to the other.
      if(skip&&Math.hypot(b.x-a.x,b.z-a.z)>.75){let blocked=false;const steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*4);for(let k=1;k<steps;k++){const u=k/steps;if(skip({x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,h:a.h+(b.h-a.h)*u})){blocked=true;break;}}if(blocked)continue;}
      dist[j] = dist[i] + Math.hypot(a.x - b.x, a.z - b.z, a.h - b.h);
      prev[j] = i;
      queue.push(j);
    }
  }
  return { dist, prev, reached: j => j >= 0 && dist[j] !== Infinity, order: queue };
}
// the nodes that lead to one of `targets` (steps walked backwards), among `within`
function leadsTo(nav, targets, within, skip = null) {
  const n = nav.nodes.length;
  const into = new Map();
  for (let i = 0; i < n; i++) {
    if (!within(i)) continue;
    for (const j of nav.neighbours(i)) { if (!within(j) || (skip && skip(nav.nodes[j]))) continue; if (!into.has(j)) into.set(j, []); into.get(j).push(i); }
  }
  const ok = new Uint8Array(n);
  const queue = targets.filter(t => t >= 0 && within(t));
  for (const t of queue) ok[t] = 1;
  for (let q = 0; q < queue.length; q++) for (const i of into.get(queue[q]) || []) if (!ok[i]) { ok[i] = 1; queue.push(i); }
  return ok;
}
const pathOf = (nav, prev, j) => { const out = []; for (let i = j; i >= 0; i = prev[i]) out.push(i); return out.reverse(); };

// the places of a stage: the start, the plan's districts (rooms, areas, course sections), the goal
export function stagePlaces(plan) {
  const out = [];
  const add = (name, p, id) => { if (!p || out.some(q => Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) < 2 && Math.abs((q.p[1] ?? 0) - (p[1] ?? 0)) < 1.5)) return; out.push({ id, name, p: [p[0], p[1] ?? 0, p[2]] }); };
  add('スタート', plan.anchors?.spawn, 'start');
  for (const d of plan.districts || []) add(d.name, d.p, d.id || d.name);
  add(plan.mode === 'fps' ? '相手の陣地' : 'ゴール', plan.anchors?.goal, 'goal');
  return out;
}

// the graph of places on the walk grid: every node reached from the start belongs to the place it reaches first
// (walking, not straight lines, so a wall between two rooms is a border), and two places are joined where their nodes
// meet: one link per passage (a door, a bridge, a stair foot, the mouth of a lane)
export function placeGraph(nav, plan, reach) {
  const places = stagePlaces(plan);
  const at = p => nav.nearest(p[0], p[2], p[1], 2.5, 0.35);
  const nodeOf = places.map(q => at(q.p));
  const n = nav.nodes.length;
  const region = new Int32Array(n).fill(-1);
  // first each place's own storey (within 1.6 m of its height: a room does not run up the stairs into the floor above),
  // then what is left (stairs, slopes) from wherever it meets
  const queue = [];
  nodeOf.forEach((j, k) => { if (j >= 0 && reach.reached(j) && region[j] < 0) { region[j] = k; queue.push(j); } });
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    for (const j of nav.neighbours(i)) if (region[j] < 0 && reach.reached(j) && Math.abs(nav.nodes[j].h - places[region[i]].p[1]) <= 1.6) { region[j] = region[i]; queue.push(j); }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    for (const j of nav.neighbours(i)) if (region[j] < 0 && reach.reached(j)) { region[j] = region[i]; queue.push(j); }
  }
  // passages: neighbouring nodes of two places, at walking height (not a drop), grouped where they touch
  const pairs = new Map();
  for (let i = 0; i < n; i++) {
    const a = region[i];
    if (a < 0) continue;
    for (const j of nav.neighbours(i)) {
      const b = region[j];
      if (b < 0 || b === a || Math.abs(nav.nodes[j].h - nav.nodes[i].h) > WALKING.stepHeight + 0.01) continue;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push([i, j]);
    }
  }
  const passages = [];
  for (const [key, list] of pairs) {
    const [a, b] = key.split(',').map(Number);
    const groups = [];
    for (const e of list) {
      const m = nav.nodes[e[0]];
      const g = groups.find(g => g.some(f => flat(nav.nodes[f[0]], m) < 1.6 && Math.abs(nav.nodes[f[0]].h - m.h) < 1));
      if (g) g.push(e); else groups.push([e]);
    }
    for (const g of groups) {
      // the walking way through it (from place a's side to place b's), and the middle node of the a side
      let dx = 0, dz = 0;
      for (const [i, j] of g) { const s = region[i] === a ? 1 : -1; dx += (nav.nodes[j].x - nav.nodes[i].x) * s; dz += (nav.nodes[j].z - nav.nodes[i].z) * s; }
      const d = Math.hypot(dx, dz) || 1;
      const side = g.map(([i, j]) => (region[i] === a ? i : j));
      const cx = side.reduce((s, i) => s + nav.nodes[i].x, 0) / side.length, cz = side.reduce((s, i) => s + nav.nodes[i].z, 0) / side.length;
      const mid = side.reduce((m, i) => (Math.hypot(nav.nodes[i].x - cx, nav.nodes[i].z - cz) < Math.hypot(nav.nodes[m].x - cx, nav.nodes[m].z - cz) ? i : m), side[0]);
      // (walls and streets run along the axes: a way within 25° of one is taken along it, so the door is square to
      // its doorway)
      let dir = [dx / d, dz / d];
      const ax = Math.abs(dir[0]) >= Math.abs(dir[1]) ? [Math.sign(dir[0]), 0] : [0, Math.sign(dir[1])];
      if (dir[0] * ax[0] + dir[1] * ax[1] > Math.cos(25 * Math.PI / 180)) dir = ax;
      passages.push({ a, b, node: mid, dir, size: g.length });
    }
  }
  return { places, nodeOf, region, passages };
}

// ---- where pieces can go --------------------------------------------------------------------------------------
// the opening across a passage at node n (walking way d): how far a body can stand to either side at the same
// height. Unbounded (an open field) gives null: a door there would stand alone in the open.
const SIDE_MAX = 4.25;
function openingAt(world, n, d) {
  const px = -d[1], pz = d[0];
  const ext = [0, 0];
  for (const [k, s] of [[0, -1], [1, 1]]) {
    let e = 0;
    for (let t = 0.25; t <= SIDE_MAX + 0.01; t += 0.25) {
      const x = n.x + px * t * s, z = n.z + pz * t * s;
      const f = world.floor(x, z, n.h + 0.6);
      if (!Number.isFinite(f) || Math.abs(f - n.h) > 0.35 || world.blocked(x, z, f) || world.dangerous(x, z, f)) break;
      e = t;
    }
    if (e >= SIDE_MAX - 0.25) return null;
    ext[k] = e;
  }
  const shift = (ext[1] - ext[0]) / 2;
  return { span: ext[0] + ext[1], cx: n.x + px * shift, cz: n.z + pz * shift, h: n.h, d };
}
// the nodes a shut door stops (a body touching the leaf): the door's own rectangle, widened by the body
function doorStops(door) {
  const [dx, dz] = door.d, px = -dz, pz = dx;
  const halfW = door.width / 2, halfT = DOOR_T / 2;
  return m => {
    if (m.h + WALKING.height <= door.h || m.h >= door.h + DOOR_H) return false;
    const ox = m.x - door.cx, oz = m.z - door.cz;
    // The game has a circular body. Inflating a rectangle also filled its
    // corners, falsely claiming that a door stopped a route around its end.
    const a=Math.max(Math.abs(ox*dx+oz*dz)-halfT,0),b=Math.max(Math.abs(ox*px+oz*pz)-halfW,0);
    return a*a+b*b<WALKING.radius*WALKING.radius-1e-6;
  };
}
// an open spot for a key or a switch: the floor round it is level and free (not against a wall, not on a stair)
function openSpot(nav, i) {
  const n = nav.nodes[i];
  for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const j = nav.nodeAt(n.x + dx, n.z + dz, n.h, 0.08);
    if (j < 0) return false;
  }
  return true;
}

const DOOR_T = 0.3;
const DOOR_MAX = 8.2;
const DOOR_H = 2.5;

// ---- building the flow ------------------------------------------------------------------------------------------
// `kinds`: the flows asked for (flowAsked). Returns the pieces added, the plan's flow (steps with where each piece is,
// the graph of places for the picture) and the kinds that found no place.
export function buildFlow({ objects, plan, analysis, kinds, theme, stageId, seed = 0, vary = 0 }) {
  const nav = analysis.nav;
  const stableWorld=objects?createSpatialWorld(objects):nav.world;
  const mode = plan.mode;
  const fps = mode === 'fps';
  const rng = createRng(hashString(`${seed}|flow|${vary}|${kinds.join(',')}`));
  const at = p => nav.nearest(p[0], p[2], p[1], 2.5, 1.2);
  const spawn = at(plan.anchors.spawn), goal = at(plan.anchors.goal);
  const base = walkFrom(nav, [spawn]);
  if (spawn < 0 || goal < 0 || !base.reached(goal)) return { objects: [], flow: null, missing: kinds.map(kind => ({ kind, why: 'ゴールまでの道が見つかりません' })) };
  const graph = placeGraph(nav, plan, base);
  const { places, region } = graph;
  const route = pathOf(nav, base.prev, goal);
  const onRoute = new Uint8Array(nav.nodes.length); for (const i of route) onRoute[i] = 1;
  const goalDist = base.dist[goal];
  const fromRoute = walkFrom(nav, route);
  const used = [nav.nodes[spawn], nav.nodes[goal]];
  const free = (m, r = 3) => used.every(u => flat(u, m) >= r || Math.abs(u.h - m.h) > 2.2);
  const placeName = i => places[region[i]]?.name || '';
  const top = (list, k = 4) => list.slice(0, Math.max(1, Math.min(k, list.length)));
  const pickOf = list => (list.length ? list[Math.floor(rng.next() * list.length)] : null);
  const steps = [], missing = [];
  let doors = [];
  // each place's own spot: the open standing spot of its region nearest its point (within 8 m)
  const placeSpot = places.map(() => -1);
  { const bd = places.map(() => 8); for (const i of base.order) { const r = region[i]; if (r < 0) continue; const q = places[r].p, m = nav.nodes[i]; const d = Math.hypot(m.x - q[0], m.z - q[2]) + Math.abs(m.h - q[1]); if (d < bd[r] && openSpot(nav, i)) { bd[r] = d; placeSpot[r] = i; } } }
  const stopsAll = m => doors.some(s => s(m));

  // where a door can stand: on a passage between two places, in a doorway (not an open field), tested on the grid.
  //   'route' a door the way to the goal must cross (a course: the goal is behind it)
  //   'lock'  a door that shuts a place away (free: the deepest such place is what the key opens; a chest is put there)
  //   'loop'  a door on one of two ways (FPS, a way back): shutting it sends the way round, cuts nothing off
  const depthRef = mode === 'athletic' || fps ? goalDist : base.order.reduce((m, i) => Math.max(m, base.dist[i]), goalDist);
  const doorSpots = ({ kind, minFrac = 0.3, maxFrac = 0.97, deepSide = false }) => {
    const out = [];
    const crossing = new Map();
    for (let k = 1; k < route.length; k++) if (region[route[k]] !== region[route[k - 1]]) crossing.set(`${Math.min(region[route[k]], region[route[k - 1]])},${Math.max(region[route[k]], region[route[k - 1]])}`, base.dist[route[k]] / goalDist);
    const near = [];
    // Room-region boundaries can run beside the real doorway in a small house.
    // Also try the builder's authored door centres; closing and walking still
    // decide whether each actually locks a room with space for the chest.
    const authored=kind==='route'?(plan.sectionLines||[]).filter(l=>l.id==='walkway'&&Math.hypot(l.p1[0]-l.p0[0],l.p1[1]-l.p0[1])>4).flatMap(l=>{
      const L=Math.hypot(l.p1[0]-l.p0[0],l.p1[1]-l.p0[1]);
      return [.3,.6].map(u=>{const x=l.p0[0]+(l.p1[0]-l.p0[0])*u,z=l.p0[1]+(l.p1[1]-l.p0[1])*u,node=nav.nearest(x,z,l.h0,1,.2);return node<0?null:{a:region[node],b:region[node],node,dir:[(l.p1[0]-l.p0[0])/L,(l.p1[1]-l.p0[1])/L],authored:true};}).filter(Boolean);
    }).concat(route.flatMap((node,k)=>{
      if(k%8||!k||k>=route.length-1)return [];
      const a=nav.nodes[route[k-1]],b=nav.nodes[route[k+1]],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);
      return L?[{a:region[node],b:region[node],node,dir:[dx/L,dz/L],authored:true}]:[];
    })):kind==='lock'?(plan.floorGraph?.doors||[]).flatMap(([x,z])=>{
      const node=nav.nearest(x,z,0,1,.35);if(node<0)return [];
      return [[1,0],[0,1]].map(dir=>({a:region[node],b:region[node],node,dir}));
    }):[];
    for (const p of [...authored,...graph.passages]) {
      const key = `${Math.min(p.a, p.b)},${Math.max(p.a, p.b)}`;
      const frac = kind === 'lock' ? base.dist[p.node] / depthRef : crossing.get(key) ?? base.dist[p.node] / goalDist;
      if (kind === 'route' && !crossing.has(key)&&!p.authored) continue;
      // (FPS: not in a team's own start area: the door is on a way between them)
      if (fps && [p.a, p.b].some(r => places[r]?.id === 'start' || places[r]?.id === 'goal')) continue;
      if (frac < minFrac || frac > maxFrac) continue;
      const n = nav.nodes[p.node];
      if (!free(n, fps && kind === 'loop' ? 7 : 2.5)) continue;
      const o = openingAt(nav.world, n, p.dir);
      if (!o || o.span + 2 * WALKING.radius > DOOR_MAX) continue;
      // The navigation grid freezes moving platforms at usable poses. A door
      // needs a permanent landing on both sides, never a frozen lift or gear.
      if(['sequence','timed','pressure'].some(k=>kinds.includes(k))&&[-1.25,0,1.25].some(d=>Math.abs(stableWorld.floor(o.cx+p.dir[0]*d,o.cz+p.dir[1]*d,n.h+.05,.05)-n.h)>.2))continue;
      near.push({ p, n, o, frac, on: p.authored||crossing.has(key) });
    }
    // (a town has hundreds of passages: the ones on the way first, then a draw, and at most 24 walked on the grid)
    const tried = [...near.filter(c => c.on), ...rng.shuffle(near.filter(c => !c.on))].slice(0, 24);
    for (const { p, n, o, frac } of tried) {
      const door = { cx: o.cx, cz: o.cz, h: n.h, d: p.dir, width: o.span + 2 * WALKING.radius + 0.5, a: p.a, b: p.b, node: p.node };
      const stop = doorStops(door);
      if (stop(nav.nodes[spawn]) || (kind !== 'lock' && stop(nav.nodes[goal]))) continue;
      const shut = walkFrom(nav, [spawn], m => stop(m) || stopsAll(m));
      if (kind === 'route' && shut.reached(goal)) continue;
      // (FPS: a door that sends the way round comes first; one beside a parallel lane is kept last)
      if (kind === 'loop' && (!shut.reached(goal) || (shut.dist[goal] < goalDist * (fps ? 1.0 : 1.04) && !deepSide))) continue;
      let target = -1, lost = 0;
      if (kind === 'lock') {
        // An optional locked room in FPS must leave both bases and the
        // objective connected. It is a reward room, never a closed team exit.
        if (fps && (!shut.reached(goal) || (plan.anchors.defender && !shut.reached(nav.nearest(plan.anchors.defender[0],plan.anchors.defender[2],plan.anchors.defender[1],2.5,1.2))))) continue;
        // the place shut away: at least 40 standing spots (10 m²), none of them the start; the chest at its deepest open spot
        let deepest = -1;
        for (const i of base.order) if (!shut.reached(i) && !stop(nav.nodes[i])) { lost++; if (openSpot(nav, i) && (deepest < 0 || base.dist[i] > base.dist[deepest])) deepest = i; }
        if (lost < 40 || deepest < 0) continue;
        // (the chest at a place's own point when a place lies behind the door: the deepest such place)
        const placed = placeSpot.filter(i => i >= 0 && !shut.reached(i) && !stop(nav.nodes[i])).sort((x, y) => base.dist[y] - base.dist[x]);
        target = placed[0] ?? deepest;
      }
      out.push({ door, shut, frac, stop, target, lost, holdsGoal: !shut.reached(goal) });
    }
    return out;
  };
  // the key's (or the switch's) spot before a door: a place off the way to the goal, far into the stage (the highest
  // one for 上から下へ), one node per place, then a draw among the best
  const keySpot = (shut, { high = false, way = null, away = null, avoidDoor = null } = {}) => {
    const best = new Map();
    const off = way ? walkFrom(nav, way) : fromRoute;
    const wayOf = way ? new Set(way) : null;
    const score = i => (high ? (nav.nodes[i].h - nav.nodes[spawn].h) * 6 : 0) + Math.min(off.dist[i], 30) * 1.2 + shut.dist[i] * 0.4;
    const clearDoor = i => {
      if(!avoidDoor)return true;
      const n=nav.nodes[i],ox=n.x-avoidDoor.cx,oz=n.z-avoidDoor.cz,[dx,dz]=avoidDoor.d;
      // Flow pieces may shift the final navigation grid's origin by a few cm.
      // Keep the opener well off the closed door, including its long side.
      return Math.abs(ox*dx+oz*dz)>1.5 || Math.abs(-ox*dz+oz*dx)>avoidDoor.width/2+1.5;
    };
    const fits = i => shut.reached(i) && clearDoor(i) && !(wayOf ? wayOf.has(i) : onRoute[i]) && free(nav.nodes[i], 4);
    // each place's own point first (the spots the walk checks already reach), then any open spot of the place
    for (const i of placeSpot) if (i >= 0 && fits(i)) best.set(region[i], { i, score: score(i) });
    if (best.size < 2) for (const i of shut.order) {
      if (!fits(i) || !openSpot(nav, i)) continue;
      const r = region[i], s = score(i);
      if (!best.has(r) || best.get(r).score < s) best.set(r, { i, score: s });
    }
    // (not in the place the door or the chest is in, when there is another)
    let list = [...best.values()].sort((a, b) => b.score - a.score);
    if (away !== null && away >= 0) {
      const other = list.filter(c => region[c.i] !== region[away]);
      const far = other.filter(c => flat(nav.nodes[c.i], nav.nodes[away]) > 10);
      list = far.length ? far : other.length ? other : list;
    }
    return pickOf(top(list, high ? 2 : 4))?.i ?? -1;
  };
  const switchNear = (door, side, shut) => {
    // a spot 2-5 m from the door on the given side (+1 along its walking way, -1 against), reached with it shut
    let best = -1, bd = Infinity;
    for (const i of shut.order) {
      const m = nav.nodes[i];
      const ox = m.x - door.cx, oz = m.z - door.cz, along = (ox * door.d[0] + oz * door.d[1]) * side;
      const d = Math.hypot(ox, oz);
      if (along < 1.2 || d < 2 || d > 6 || Math.abs(m.h - door.h) > 0.4 || !roomy(i) || !free(m, 2.5)) continue;
      if (Math.abs(d - 3) < bd) { bd = Math.abs(d - 3); best = i; }
    }
    return best;
  };

  // a bridge across a gap: from a node on the far side back toward the start, walking far but close in a straight
  // line; the deck stays clear of walls and roofs, and is level or a gentle stair
  const bridgeSpots = ({ deep, minSave = 18 }) => {
    const nodes = nav.nodes;
    const ends = [];
    for (const i of base.order) if (deep(i) && openSpot(nav, i) === false && free(nodes[i], 3)) ends.push(i);
    const step = Math.max(1, Math.floor(ends.length / 500));
    const out = [];
    const near = [];
    for (let k = 0; k < base.order.length; k += 2) near.push(base.order[k]);
    // (2026-12-22, docs chapter 92) the far ends are looked up in cells of the longest deck, in the same order as the
    // whole list (the same answer; a 300 m island had 500 ends x 10 000 nodes: 8 s)
    const maxG = mode === 'athletic' ? 17 : 26;
    const cellOf = n => `${Math.floor(n.x / maxG)},${Math.floor(n.z / maxG)}`;
    const cells = new Map();
    near.forEach((j, k) => { const c = cellOf(nodes[j]); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(k); });
    const aroundOf = new Map();
    const around = a => {
      const cx = Math.floor(a.x / maxG), cz = Math.floor(a.z / maxG), key = `${cx},${cz}`;
      if (aroundOf.has(key)) return aroundOf.get(key);
      const ks = [];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = cells.get(`${cx + dx},${cz + dz}`); if (l) ks.push(...l); }
      const list = ks.sort((x, y) => x - y).map(k => near[k]);
      aroundOf.set(key, list);
      return list;
    };
    for (let e = 0; e < ends.length; e += step) {
      const a = nodes[ends[e]];
      const da = base.dist[ends[e]];
      for (const j of around(a)) {
        const b = nodes[j];
        const g = flat(a, b);
        if (g < 2.5 || g > maxG) continue;
        const rise = b.h - a.h;
        if (Math.abs(rise) > Math.max(1, g * 0.45)) continue;
        const save = da - base.dist[j] - g;
        if (save < minSave || (mode !== 'athletic' && base.dist[j] > da * 0.6) || !free(b, 3)) continue;
        out.push({ a: ends[e], b: j, g, rise, save });
      }
    }
    out.sort((x, y) => y.save - x.save);
    const ok = [];
    for (const c of out) {
      if (ok.length >= 6) break;
      if (ok.some(o => flat(nodes[o.a], nodes[c.a]) < 6)) continue;
      if (deckClear(nav, nodes[c.a], nodes[c.b])) ok.push(c);
    }
    return ok;
  };

  // an open, level square of 7 m deep in the stage (away from the places' own points) for a fenced yard; its gate faces
  // the way one comes from
  const YARD = 2.5;
  const yardSpot = () => {
    const best = new Map();
    for (const i of base.order) {
      const m = nav.nodes[i];
      if (base.dist[i] < depthRef * 0.35 || !free(m, 7) || places.some(q => Math.hypot(q.p[0] - m.x, q.p[2] - m.z) < 3.5 && Math.abs(q.p[1] - m.h) < 2)) continue;
      let ok = true;
      for (let dx = -3; dx <= 3 && ok; dx += 0.5) for (let dz = -3; dz <= 3 && ok; dz += 0.5) if (nav.nodeAt(m.x + dx, m.z + dz, m.h, 0.3) < 0) ok = false;
      if (!ok) continue;
      const r = region[i];
      if (!best.has(r) || base.dist[best.get(r)] < base.dist[i]) best.set(r, i);
    }
    const list = [...best.values()].sort((a, b) => base.dist[b] - base.dist[a]);
    const i = pickOf(top(list, 3));
    if (i === null || i === undefined) return null;
    const m = nav.nodes[i];
    // the way one comes: from a node 6 m back along the walk
    let j = i;
    for (let k = 0; k < 14 && base.prev[j] >= 0; k++) j = base.prev[j];
    let vx = nav.nodes[j].x - m.x, vz = nav.nodes[j].z - m.z;
    // (to one of the four sides: the fence is square to the gate)
    const v = Math.hypot(vx, vz) || 1; vx /= v; vz /= v;
    const door = { cx: m.x + vx * YARD, cz: m.z + vz * YARD, h: m.h, d: [-vx, -vz], width: 2.4, node: i };
    return { node: i, door, fence: { c: [r2(m.x), r2(m.h), r2(m.z)], ry: Math.atan2(vx, vz), half: YARD, gap: 2.0 } };
  };

  // (a course's platforms are narrow: the highest spot needs only its four neighbours)
  const roomy = i => { const n = nav.nodes[i]; return [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([dx, dz]) => nav.nodeAt(n.x + dx, n.z + dz, n.h, 0.08) >= 0); };
  const highest = () => { let best = spawn; for (const i of base.order) if (nav.nodes[i].h > nav.nodes[best].h + 0.01 && roomy(i)) best = i; return best; };
  const topNode = highest();
  const topRise = nav.nodes[topNode].h - nav.nodes[spawn].h;
  const wantTop = kinds.includes('topdown');
  // a stage that already goes down from a high start (a descent course): 上から下へ is its own shape; what is added is
  // the way back up from the far end toward the start
  const lowest = base.order.reduce((m, i) => Math.min(m, nav.nodes[i].h), Infinity);
  const descends = wantTop && topRise < 2.5 && nav.nodes[spawn].h - lowest >= 2.5;
  if (wantTop && topRise < 2.5 && !descends) missing.push({ kind: 'topdown', why: '上へ登る高い所がありません（スタートより2.5m以上高い所）' });
  const topOk = wantTop && topRise >= 2.5;

  // 1. the required doors: a key (key) or a switch (gate) before a door the way to the goal must cross
  //    (FPS: no door may cut the bases apart; the door shuts one way between them and the key lies in the middle)
  for (const kind of ['key', 'gate', 'sequence', 'timed', 'pressure']) {
    if (!kinds.includes(kind)) continue;
    const athletic = mode === 'athletic';
    const list = fps ? doorSpots({ kind: 'loop', minFrac: 0.2, maxFrac: 0.8 }) : doorSpots({ kind: athletic ? 'route' : 'lock', minFrac: athletic ? 0.35 : kind === 'key' ? 0.05 : 0.2, maxFrac: 1.01 });
    // (FPS: the longest way round first; a course: about two thirds along; free: the deepest place shut away; then a
    // draw among the best few)
    list.sort((x, y) => (fps ? (y.shut.dist[goal] - x.shut.dist[goal]) : athletic ? Math.abs(x.frac - 0.7) - Math.abs(y.frac - 0.7) : base.dist[y.target] - base.dist[x.target]));
    // A building can have several stairs to the roof but single-entry side
    // rooms. Put the chest in such a room when there is no suitable route gate.
    if (fps || plan.course?.shape === 'indoor_stairs') list.push(...doorSpots({kind:'lock',minFrac:.03,maxFrac:1.01}).sort((a,b)=>base.dist[b.target]-base.dist[a.target]));
    let done = false;
    if(globalThis.process?.env?.DIO_DEBUG)console.log('flow doors',kind,list.length);
    for (const c of top(list, 3).concat(list.slice(3, 8))) {
      if (done) break;
      let opener = -1;
      if (kind === 'key' && fps) {
        // the key in the middle: as far from one base as from the other
        const back = walkFrom(nav, [goal], m => c.stop(m) || stopsAll(m));
        let bd = Infinity;
        for (const i of c.shut.order) { const m = nav.nodes[i]; if (!back.reached(i) || !openSpot(nav, i) || !free(m, 5)) continue; const s = Math.abs(c.shut.dist[i] - back.dist[i]) + (onRoute[i] ? 4 : 0); if (s < bd) { bd = s; opener = i; } }
      } else {
        // (off the way to the door: the key is looked for, not passed on the way)
        const way = c.target >= 0 ? pathOf(nav, base.prev, c.door.node) : null;
        opener = fps ? (switchNear(c.door, -1, c.shut) >= 0 ? switchNear(c.door, -1, c.shut) : switchNear(c.door, 1, c.shut)) : keySpot(c.shut, { high: topOk, way, away: c.door.node, avoidDoor:c.door });
      }
      if(kind==='pressure'){const near=switchNear(c.door,-1,c.shut);if(near>=0)opener=near;}
      if (opener < 0) {if(globalThis.process?.env?.DIO_DEBUG)console.log('no opener',kind,c.frac);continue;}
      const step = { id: `f${steps.length + 1}`, kind, door: c.door, opener: { role: kind === 'key' ? 'key' : 'switch', p: nodeP(nav, opener), node: opener, place: placeName(opener) } };
      if(kind==='sequence'){
        const chosen=[opener];
        const choices=c.shut.order.filter(i=>openSpot(nav,i)&&free(nav.nodes[i],2.5)&&flat(nav.nodes[i],nav.nodes[opener])<=12).sort((a,b)=>flat(nav.nodes[a],nav.nodes[opener])-flat(nav.nodes[b],nav.nodes[opener]));
        for(const i of choices)if(chosen.every(j=>flat(nav.nodes[i],nav.nodes[j])>=3)){chosen.push(i);if(chosen.length===3)break;}
        if(chosen.length<3)continue;
        step.controls=chosen.map((i,n)=>({role:'switch',id:`${step.id}:switch${n||''}`,order:n,p:nodeP(nav,i),node:i,place:placeName(i)}));
      }
      if(kind==='pressure')step.holdSeconds=Math.max(12,Math.ceil((c.shut.dist[opener]+base.dist[c.door.node])/WALKING.speed)+8);
      step.door.place = placeName(c.door.node);
      if (fps && kind === 'gate') { const other = switchNear(c.door, 1, c.shut); if (other >= 0) step.opener2 = { role: 'switch', p: nodeP(nav, other), place: placeName(other) }; }
      if (topOk && kind === 'key') step.top = r2(nav.nodes[opener].h - nav.nodes[spawn].h);
      // free: what the door keeps is a chest in the place shut away (the flow's own goal)
      if (c.target >= 0) { step.target = { p: nodeP(nav, c.target), place: placeName(c.target) }; used.push(nav.nodes[c.target]); }
      steps.push(step);
      doors.push(c.stop);
      used.push(nav.nodes[opener], { x: c.door.cx, z: c.door.cz, h: c.door.h });
      done = true;
    }
    // free with no place to shut away (an open island): a small yard with a fence and a locked gate, the chest inside
    if (!done && mode === 'free') {
      const yard = yardSpot();
      if (yard) {
        const opener = keySpot(base, { high: topOk, way: pathOf(nav, base.prev, yard.node), away: yard.node });
        if (opener >= 0) {
          const step = { id: `f${steps.length + 1}`, kind, door: yard.door, fence: yard.fence, opener: { role: kind === 'key' ? 'key' : 'switch', p: nodeP(nav, opener), node: opener, place: placeName(opener) }, target: { p: nodeP(nav, yard.node), place: placeName(yard.node) } };
          if(kind==='sequence'){
            const choices=base.order.filter(i=>openSpot(nav,i)&&free(nav.nodes[i],2.5)&&flat(nav.nodes[i],nav.nodes[opener])<=12).sort((a,b)=>flat(nav.nodes[a],nav.nodes[opener])-flat(nav.nodes[b],nav.nodes[opener]));
            const chosen=[opener];for(const i of choices)if(chosen.every(j=>flat(nav.nodes[i],nav.nodes[j])>=3)){chosen.push(i);if(chosen.length===3)break;}
            if(chosen.length<3)continue;
            step.controls=chosen.map((i,n)=>({role:'switch',id:`${step.id}:switch${n||''}`,order:n,p:nodeP(nav,i),node:i,place:placeName(i)}));
          }
          if(kind==='pressure')step.holdSeconds=Math.max(12,Math.ceil(base.dist[opener]/WALKING.speed*2)+8);
          step.door.place = placeName(yard.node);
          if (topOk && kind === 'key') step.top = r2(nav.nodes[opener].h - nav.nodes[spawn].h);
          steps.push(step);
          doors.push(doorStops(yard.door));
          used.push(nav.nodes[opener], nav.nodes[yard.node]);
          done = true;
        }
      }
    }
    if (!done) missing.push({ kind, why: fps ? '陣地どうしの道のうち、扉で閉じても回り道が残る通り道が見つかりません' : 'ゴールへの道で、扉を置ける細い通り道（幅5m以下で、ほかに回り道がない所）が見つかりません' });
  }

  // 2. a way back from the far end (shortcut), a switch's bridge (bridge), or the way down from the top (topdown alone)
  const keyTop = steps.some(s => s.top);
  const preferReturn = kinds.includes('topdown') && !kinds.includes('shortcut') && !!plan.returnPaths?.length;
  const wantsBack = !preferReturn && (kinds.includes('shortcut') || (topOk && !keyTop) || descends);
  if (wantsBack || kinds.includes('bridge')) {
    const lastDoorFrac = steps.length ? Math.max(...steps.map(s => base.dist[s.door.node] / depthRef)) : 0;
    const deepFrom = topOk && !keyTop && !kinds.includes('shortcut') ? null : Math.max(0.5, lastDoorFrac);
    const deep = deepFrom === null ? (i => nav.nodes[i].h >= nav.nodes[topNode].h - 1.2) : (i => base.dist[i] >= depthRef * deepFrom);
    const authoredBack = wantsBack ? (plan.bridgeHints||[]).map(h=>{
      let a=at(h.a),b=at(h.b);if(!base.reached(a)||!base.reached(b))return null;
      if(base.dist[a]<base.dist[b])[a,b]=[b,a];
      const p=nav.nodes[a],q=nav.nodes[b],save=base.dist[a]-base.dist[b]-flat(p,q);
      return deep(a)&&save>=4&&free(p,3)&&free(q,3)&&deckClear(nav,p,q)?{a,b,g:flat(p,q),rise:q.h-p.h,save}:null;
    }).filter(Boolean).sort((a,b)=>b.save-a.save)[0]:null;
    const longBack = wantsBack&&!authoredBack ? bridgeSpots({ deep, minSave: mode === 'athletic' ? 10 : fps ? 12 : 18 }) : [];
    // Compact maps can still have a useful return route of 4–17 m. Keep the
    // same deep endpoint, wall clearance and physical deck requirements.
    const back = authoredBack||(wantsBack ? pickOf(top(longBack.length ? longBack : bridgeSpots({ deep, minSave: 4 }), 3)) : null);
    const any = !back && kinds.includes('bridge') ? pickOf(top(bridgeSpots({ deep: i => base.dist[i] >= depthRef * 0.3, minSave: 4 }), 3)) : null;
    const reserved = !back && !any && kinds.includes('bridge') ? (plan.bridgeHints || []).map(h => {
      let a = at(h.a), b = at(h.b);
      if (!base.reached(a) || !base.reached(b)) return null;
      if (base.dist[a] < base.dist[b]) [a, b] = [b, a];
      const p = nav.nodes[a], q = nav.nodes[b];
      return deckClear(nav, p, q) ? { a, b, g: flat(p, q), rise: q.h - p.h, save: Math.max(0, base.dist[a] - base.dist[b] - flat(p, q)) } : null;
    }).filter(Boolean).sort((x, y) => base.dist[y.a] - base.dist[x.a])[0] : null;
    const c = back || any || reserved;
    if (c) {
      const kind = back ? (kinds.includes('shortcut') ? 'shortcut' : 'topdown') : 'bridge';
      const a = nav.nodes[c.a];
      // the switch: at the far end of the bridge (a way back opened from the far side), or for a switch's bridge alone
      // a place off the way reached before the bridge's far end
      let sw = -1;
      if (kind !== 'bridge') {
        let bd = Infinity;
        // A bridge may start on a stair. Its switch belongs on the nearby
        // level landing, reached on the existing route before the bridge opens.
        for (const i of base.order) { const m = nav.nodes[i]; const d = flat(m, a); if (d < 1.5 || d > 5 || Math.abs(m.h - a.h) > 1.5 || !openSpot(nav, i) || !free(m, 2.5) || base.dist[i] > base.dist[c.a] + 6) continue; if (Math.abs(d - 2.5) < bd) { bd = Math.abs(d - 2.5); sw = i; } }
      } else {
        const list = [];
        for (const i of base.order) { const m = nav.nodes[i]; if (onRoute[i] || base.dist[i] > base.dist[c.a] || !openSpot(nav, i) || !free(m, 4) || flat(m, a) < 8 || flat(m, nav.nodes[c.b]) < 8) continue; list.push({ i, s: Math.min(fromRoute.dist[i], 25) + base.dist[i] * 0.3 }); }
        list.sort((x, y) => y.s - x.s);
        sw = pickOf(top(list, 4))?.i ?? -1;
        if (sw < 0) {
          const near = base.order.filter(i => openSpot(nav, i) && free(nav.nodes[i], 2.5) && flat(nav.nodes[i], a) >= 2 && flat(nav.nodes[i], a) <= 6).sort((i, j) => base.dist[j] - base.dist[i]);
          sw = near[0] ?? -1;
        }
      }
      if (globalThis.process?.env?.DIO_DEBUG) console.log('flow bridge',kind,a,nav.nodes[c.b],sw);
      if (sw >= 0) {
        steps.push({ id: `f${steps.length + 1}`, kind, bridge: { a: nodeP(nav, c.a), b: nodeP(nav, c.b), from: placeName(c.a), to: placeName(c.b), save: Math.round(c.save) }, opener: { role: 'switch', p: nodeP(nav, sw), node: sw, place: placeName(sw) }, ...(kind !== 'bridge' && topOk && !keyTop ? { top: r2(a.h - nav.nodes[spawn].h) } : {}), ...(kind === 'topdown' && descends ? { up: true } : {}) });
        used.push(nav.nodes[sw], a, nav.nodes[c.b]);
      }
    }
    // no gap to bridge: a door on a loop near the way back, opened only from its far side (the deep side)
    if (!steps.some(s => s.kind !== 'key' && s.kind !== 'gate') && wantsBack) {
      const list = doorSpots({ kind: 'loop', minFrac: 0.05, maxFrac: 0.9, deepSide: true })
        .map(c => {
          // the side of the door farther from the start with the door shut: the switch goes there
          const ahead = { x: c.door.cx + c.door.d[0] * 1.2, z: c.door.cz + c.door.d[1] * 1.2 };
          const behind = { x: c.door.cx - c.door.d[0] * 1.2, z: c.door.cz - c.door.d[1] * 1.2 };
          const ja = nav.nearest(ahead.x, ahead.z, c.door.h, 1.2, 0.4), jb = nav.nearest(behind.x, behind.z, c.door.h, 1.2, 0.4);
          if (ja < 0 || jb < 0) return null;
          const far = c.shut.dist[ja] > c.shut.dist[jb] ? 1 : -1;
          const farNode = far > 0 ? ja : jb, nearNode = far > 0 ? jb : ja;
          const gain = c.shut.dist[farNode] - base.dist[farNode];
          return gain >= 15 && c.shut.dist[farNode] >= depthRef * 0.35 && base.dist[nearNode] < base.dist[farNode] ? { ...c, far, gain } : null;
        }).filter(Boolean).sort((x, y) => y.gain - x.gain);
      for (const c of top(list, 3)) {
        let sw = switchNear(c.door, c.far, c.shut);
        if (sw < 0) continue;
        // (2026-12-10, docs chapter 72) 「奥まで行くと近道が開く」: the switch in the stage's far end (a place named 奥…, else
        // the place farthest from the start on the open ways), reached with the door shut (recheck 11: the cave's switch
        // was by the door, in the fork's hall or the entrance hall)
        if (kinds.includes('shortcut') && places.some(p => /^奥/.test(p.name || ''))) {
          const ok = r => placeSpot[r] >= 0 && c.shut.reached(placeSpot[r]) && base.dist[placeSpot[r]] > 0;
          let far = places.findIndex((p, r) => /^奥/.test(p.name || '') && ok(r));
          if (far < 0) for (let r = 0; r < places.length; r++) if (ok(r) && (far < 0 || base.dist[placeSpot[r]] > base.dist[placeSpot[far]])) far = r;
          if (far >= 0 && base.dist[placeSpot[far]] >= depthRef * 0.5) {
            const q = nav.nodes[placeSpot[far]];
            let best = -1, bd = Infinity;
            for (const i of c.shut.order) {
              if (region[i] !== far) continue;
              const m = nav.nodes[i], d = flat(m, q);
              if (d < 2 || d > 6 || Math.abs(m.h - q.h) > 0.4 || !roomy(i) || !free(m, 2.5)) continue;
              if (Math.abs(d - 3) < bd) { bd = Math.abs(d - 3); best = i; }
            }
            if (best >= 0) sw = best;
            else continue;
          }
        }
        c.door.place = placeName(c.door.node);
        steps.push({ id: `f${steps.length + 1}`, kind: kinds.includes('shortcut') ? 'shortcut' : 'topdown', ...(descends && !kinds.includes('shortcut') ? { up: true } : {}), door: c.door, oneWay: true, opener: { role: 'switch', p: nodeP(nav, sw), node: sw, place: placeName(sw) }, save: Math.round(c.gain) });
        doors.push(c.stop);
        used.push(nav.nodes[sw]);
        break;
      }
    }
    // A cave's carved return passage knows its own straight stretches. They may
    // lie inside one region, so the graph's region boundaries cannot find them.
    if (kinds.includes('shortcut') && !steps.some(s => s.kind === 'shortcut')) for (const hint of plan.shortcutHints || []) {
      const ni = at(hint.p), n = nav.nodes[ni];
      if (!n) continue;
      const o = openingAt(nav.world, n, hint.d);
      if (!o || o.span < 0.8 || o.span > 6) continue;
      const door = { ...o, width: o.span + 2 * WALKING.radius + 0.5, node: ni, place: '裏の通り道' };
      const stop = doorStops(door), shut = walkFrom(nav, [spawn], m => stop(m) || stopsAll(m));
      if (!shut.reached(goal)) continue;
      const q = { x: hint.far[0], h: hint.far[1], z: hint.far[2] };
      const candidates = shut.order.filter(i => {
        const m = nav.nodes[i], d = flat(m, q);
        return d >= 2 && d <= 5 && Math.abs(m.h - q.h) <= 0.4 && roomy(i) && free(m, 2.5);
      }).sort((i, j) => Math.abs(flat(nav.nodes[i], q) - 3) - Math.abs(flat(nav.nodes[j], q) - 3));
      const sw = candidates[0];
      if (sw === undefined) continue;
      const far = at(hint.far), save = shut.dist[far] - base.dist[far];
      if (!Number.isFinite(save) || save < 1) continue;
      steps.push({ id: `f${steps.length + 1}`, kind: 'shortcut', door, oneWay: true, opener: { role: 'switch', p: nodeP(nav, sw), node: sw, place: placeName(far) }, save: Math.round(save) });
      doors.push(stop); used.push(nav.nodes[sw]); break;
    }
    if (kinds.includes('shortcut') && !steps.some(s => s.kind === 'shortcut')) missing.push({ kind: 'shortcut', why: '奥から戻る安全な近道を設置できませんでした' });
    if (kinds.includes('bridge') && !steps.some(s => s.kind === 'bridge' || (s.bridge && s.kind === 'shortcut'))) missing.push({ kind: 'bridge', why: '橋をかけられるすき間（14m以内で、渡ると近くなる所）が見つかりません' });
    if ((topOk || descends) && !keyTop && !kinds.includes('shortcut') && !steps.some(s => s.kind === 'topdown')) missing.push({ kind: 'topdown', why: '高い所からスタート側へ降りる道を置ける所が見つかりません' });
  }
  // A tall wrapped course may have no straight gap from its summit to ground.
  // Its code-owned perimeter paths provide a stair bridge with several bends.
  if (kinds.includes('topdown') && !steps.some(s => s.kind === 'topdown' || s.top)) for (const path of plan.returnPaths || []) {
    const p = path.map(([x,h,z])=>({x,h,z}));
    if (p.slice(1).some((b,i) => !deckClear(nav,p[i],b))) continue;
    const candidates = base.order.filter(i => nav.nodes[i].h >= p[0].h-.3 && openSpot(nav,i) && free(nav.nodes[i],1.5)).sort((a,b)=>flat(nav.nodes[a],p[0])-flat(nav.nodes[b],p[0]));
    const sw=candidates[0];if(sw===undefined)continue;
    const step={id:`f${steps.length+1}`,kind:'topdown',bridge:{a:path[0],b:path.at(-1),path,from:placeName(sw),to:'スタート',save:0},opener:{role:'switch',p:nodeP(nav,sw),node:sw,place:placeName(sw)},top:r2(p[0].h-p.at(-1).h)};
    // Test the built treads too: linear clearance alone misses a lower course
    // or a landing in the last part of a tall, diagonal return stair.
    const bounds=nav.bounds;
    const terrainBounds={role:'diorama',pos:[(bounds.minX+bounds.maxX)/2,0,(bounds.minZ+bounds.maxZ)/2],size:[bounds.maxX-bounds.minX,0,bounds.maxZ-bounds.minZ],diorama:{kind:'terrain',parts:[],colliders:[]}};
    const trial=buildNavigation([terrainBounds,...nav.world.parts,...flowStateObjects(flowPieces([step],theme,stageId,seed),{bridges:true})]);
    const a=trial.nearest(...[path[0][0],path[0][2],path[0][1]]),b=trial.nearest(...[path.at(-1)[0],path.at(-1)[2],path.at(-1)[1]]);
    if(a<0||b<0||!trial.search(a,{athletic:false}).reached(b))continue;
    steps.push(step);
    for(let i=missing.length-1;i>=0;i--)if(missing[i].kind==='topdown')missing.splice(i,1);
    break;
  }
  if(preferReturn&&!steps.some(s=>s.kind==='topdown')&&!missing.some(m=>m.kind==='topdown'))missing.push({kind:'topdown',why:'頂上から安全に戻る道を設置できませんでした'});
  // The label of a Voronoi region can extend a long way down a corridor. Test
  // the real chamber's point, even when the old switch had the right label.
  for (const step of steps.filter(s => s.kind === 'shortcut')) {
    const far = places.find(p => /^奥/.test(p.name || ''));
    if (!far || Math.hypot(step.opener.p[0] - far.p[0], step.opener.p[2] - far.p[2]) <= 6) continue;
    const shut = walkFrom(nav, [spawn], m => doors.some(stop => stop(m)));
    const candidates = shut.order.filter(i => {
      const m = nav.nodes[i], d = Math.hypot(m.x - far.p[0], m.z - far.p[2]);
      return d >= 2.5 && d <= 5 && Math.abs(m.h - far.p[1]) <= .4 && roomy(i);
    }).sort((i, j) => Math.abs(Math.hypot(nav.nodes[i].x - far.p[0], nav.nodes[i].z - far.p[2]) - 3) - Math.abs(Math.hypot(nav.nodes[j].x - far.p[0], nav.nodes[j].z - far.p[2]) - 3));
    if (candidates.length) step.opener = { ...step.opener, p: nodeP(nav, candidates[0]), node: candidates[0], place: far.name };
  }
  if (!steps.length) return { objects: [], flow: null, missing };
  const pieces = flowPieces(steps, theme, stageId, seed);
  const flow = {
    kinds, steps, missing,
    // the flow's own goal: free has no finish to lock away, so the chest in the place the key's door shuts away
    target: fps ? null : steps.find(s => s.target)?.target.p || null,
    line: flowLine(steps, mode),
    graph: {
      places: places.map(q => ({ name: q.name, p: q.p.map(r2) })),
      links: [...new Set(graph.passages.map(p => `${Math.min(p.a, p.b)},${Math.max(p.a, p.b)}`))].map(k => k.split(',').map(Number)),
      route: [...new Set(route.map(i => region[i]).filter(r => r >= 0))],
    },
  };
  return { objects: pieces, flow, missing };
}

const nodeP = (nav, i) => { const n = nav.nodes[i]; return [r2(n.x), r2(n.h), r2(n.z)]; };

// a bridge deck from a to b: free for a body all along (no wall, no roof) and over a real gap somewhere in the middle
function deckClear(nav, a, b) {
  const w = nav.world;
  const g = flat(a, b);
  let gap = false;
  for (let t = 0.5; t < g - 0.4; t += 0.5) {
    const f = t / g, x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, y = a.h + (b.h - a.h) * f;
    for (const s of [-0.6, 0, 0.6]) {
      const ux = -(b.z - a.z) / g * s, uz = (b.x - a.x) / g * s;
      if (w.blocked(x + ux, z + uz, y) || w.dangerous(x + ux, z + uz, y)) return false;
    }
    // (a floor just above the deck would be a step up out of it; one below is what the bridge passes over)
    const under = w.floor(x, z, y + 0.3, 0.3);
    if (Number.isFinite(under) && under > y + 0.25) return false;
    if (!Number.isFinite(under) || under < y - 0.8) gap = true;
  }
  return gap;
}

// ---- the pieces -------------------------------------------------------------------------------------------------
const GOLD = '#f2c14e';
function flowPieces(steps, theme, stageId, seed) {
  const stage = createStage(theme, createRng(hashString(`${seed}|flowpieces`)), { seed });
  const meta = [];
  const yawAcross = d => Math.atan2(-d[0], -d[1]);
  for (const s of steps) {
    const keyed = s.kind === 'key';
    if (s.door) {
      const d = s.door;
      const name = keyed ? '鍵の扉' : s.kind==='timed'?'時間で開く扉':s.kind==='sequence'?'順番スイッチの扉':s.kind==='pressure'?'圧力板の扉':s.oneWay ? '近道の扉' : 'スイッチの扉';
      stage.piece(name, 'flow', k => k.at(d.cx, d.h, d.cz, yawAcross(d.d), k => {
        const a = k.anim({ type: 'flow', role: 'door', id: `${s.id}:door` });
        const w = d.width;
        const wood = keyed ? '#6b4528' : s.oneWay ? '#4f5a66' : '#5d6b4a';
        k.box([0, DOOR_H / 2, 0], [w, DOOR_H, DOOR_T], wood, { a });
        for (const y of [0.55, DOOR_H - 0.45]) k.box([0, y, 0], [w + 0.02, 0.12, DOOR_T + 0.04], '#2f2a26', { a });
        if (keyed) { k.box([0, 1.25, 0], [0.42, 0.55, DOOR_T + 0.08], GOLD, { a, m: 'glow' }); k.box([0, 1.2, 0], [0.1, 0.24, DOOR_T + 0.1], '#2a1c10', { a }); }
        else k.box([0, DOOR_H - 0.2, 0], [0.5, 0.14, DOOR_T + 0.08], s.oneWay ? '#7fd1ff' : '#9be37a', { a, m: 'glow' });
        k.collider([0, DOOR_H / 2, 0], [w, DOOR_H, DOOR_T], false, { a });
        // the frame (no collider: it stands in the doorway's own sides)
        for (const sx of [-1, 1]) k.box([sx * (w / 2 + 0.1), (DOOR_H + 0.3) / 2, 0], [0.2, DOOR_H + 0.3, DOOR_T + 0.16], '#3a3029');
        k.box([0, DOOR_H + 0.22, 0], [w + 0.4, 0.2, DOOR_T + 0.16], '#3a3029');
      }));
      meta.push({ name, flow: { step: s.id, kind: s.kind, role: 'door', id: `${s.id}:door`, p: [d.cx, d.h, d.cz], needs: keyed ? `${s.id}:key` : `${s.id}:switch`, oneWay: !!s.oneWay, ...(s.kind==='timed'?{period:10,openSeconds:6}:{}),...(s.kind==='pressure'?{holdSeconds:s.holdSeconds,direction:d.d}:{}),...(s.controls?{controls:s.controls.map(c=>c.id)}:{}) } });
    }
    if (s.bridge) {
      const { a, b } = s.bridge;
      const name = s.kind === 'bridge' ? 'スイッチの橋' : s.kind === 'topdown' ? '下への戻り道' : '近道の橋';
      stage.piece(name, 'flow', k => {
       const points=s.bridge.path || [a,b];
       for(let si=1;si<points.length;si++){
        const a=points[si-1],b=points[si],g=Math.hypot(b[0]-a[0],b[2]-a[2]),ry=Math.atan2(b[0]-a[0],b[2]-a[2]);
        k.at(a[0], a[1], a[2], ry, k => {
        const an = k.anim({ type: 'flow', role: 'bridge', id: `${s.id}:bridge` });
        // level or a gentle stair: segments of at most 0.25 m rise, the deck overlapping both ends by 0.6 m
        const rise = b[1] - a[1];
        const n = Math.max(1, Math.ceil(Math.abs(rise) / (s.bridge.path ? 0.18 : 0.25)), Math.ceil((g + 1.2) / 2));
        const len = (g + 1.2) / n;
        for (let i = 0; i < n; i++) {
          const z = -0.6 + len * (i + 0.5);
          const y = rise * Math.min(1, Math.max(0, s.bridge.path ? (z - 1.5) / Math.max(1,g-3) : z / g));
          k.box([0, y - 0.12, z], [1.8, 0.24, len + 0.02], i % 2 ? '#8a6a44' : '#7c5f3c', { a: an });
          k.collider([0, y - 0.12, z], [1.8, 0.24, len + 0.02], true, { a: an });
        }
        if(s.bridge.path)for(const [z,y] of [[0,0],[g,rise]]){
          k.box([0,y-.12,z],[2.8,.24,2.8],'#8a6a44',{a:an});
          k.collider([0,y-.12,z],[2.8,.24,2.8],true,{a:an});
        }
        for (const sx of [-1, 1]) {
          const h = rise / 2;
          k.box([sx * 0.95, h + 0.55, g / 2], [0.08, 0.08, g + 1.0], '#c9a86a', { a: an, rx: -Math.atan2(rise, g) });
        }
        });
       }
      });
      meta.push({ name, flow: { step: s.id, kind: s.kind, role: 'bridge', id: `${s.id}:bridge`, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], a, b, ...(s.bridge.path?{path:s.bridge.path}:{}) } });
    }
    if (s.fence) {
      const f = s.fence;
      stage.piece('宝の囲い', 'flow', k => k.at(f.c[0], f.c[1], f.c[2], f.ry, k => {
        const L = f.half * 2, side = (L - f.gap) / 2;
        const wall = (p, sz) => { k.box([p[0], 0.25, p[2]], [sz[0], 0.5, sz[2]], '#8b8478'); k.box([p[0], 1.15, p[2]], [sz[0], 1.3, sz[2] * 0.5], '#6a4a2e'); k.collider([p[0], 0.9, p[2]], [sz[0], 1.8, sz[2]], false); };
        wall([0, 0, -f.half], [L + 0.25, 0, 0.25]);
        wall([-f.half, 0, 0], [0.25, 0, L + 0.25]);
        wall([f.half, 0, 0], [0.25, 0, L + 0.25]);
        for (const sx of [-1, 1]) wall([sx * (f.half - side / 2), 0, f.half], [side, 0, 0.25]);
        for (const [x, z] of [[-f.half, -f.half], [f.half, -f.half], [-f.half, f.half], [f.half, f.half]]) k.box([x, 1.0, z], [0.36, 2.0, 0.36], '#4b3a2a');
      }));
      meta.push({ name: '宝の囲い', flow: { step: s.id, kind: s.kind, role: 'fence', id: `${s.id}:fence`, p: f.c } });
    }
    if (s.target) {
      const [x, y, z] = s.target.p;
      stage.piece('宝箱', 'flow', k => k.at(x, y, z, 0, k => {
        k.box([0, 0.3, 0], [1.0, 0.6, 0.66], '#7a4a22');
        k.box([0, 0.68, 0], [1.04, 0.2, 0.7], '#8d5a2b');
        for (const sx of [-0.42, 0.42]) k.box([sx, 0.42, 0], [0.08, 0.86, 0.72], GOLD);
        k.box([0, 0.5, 0.35], [0.16, 0.2, 0.04], GOLD, { m: 'glow' });
      }));
      meta.push({ name: '宝箱', flow: { step: s.id, kind: s.kind, role: 'chest', id: `${s.id}:chest`, p: [x, y, z] } });
    }
    for (const op of s.controls || [s.opener, s.opener2].filter(Boolean)) {
      const [x, y, z] = op.p;
      const opens = s.door ? `${s.id}:door` : `${s.id}:bridge`;
      const controlId=op.id||`${s.id}:switch`;
      if (op.role === 'key') {
        stage.piece('鍵', 'flow', k => k.at(x, y, z, 0, k => {
          k.cyl([0, 0.35, 0], [0.55, 0.7, 0.55], '#8d8577');
          k.cyl([0, 0.73, 0], [0.7, 0.06, 0.7], '#6f685d');
          const an = k.anim({ type: 'flow', role: 'key', id: `${s.id}:key`, center: [0, 1.35, 0] });
          k.part('torus', [0, 1.62, 0], [0.38, 0.38, 0.09], GOLD, { a: an, m: 'glow', rx: Math.PI / 2 });
          k.box([0, 1.25, 0], [0.09, 0.62, 0.09], GOLD, { a: an, m: 'glow' });
          k.box([0.1, 1.04, 0], [0.16, 0.08, 0.08], GOLD, { a: an, m: 'glow' });
          k.box([0.08, 1.18, 0], [0.12, 0.07, 0.08], GOLD, { a: an, m: 'glow' });
        }));
        meta.push({ name: '鍵', flow: { step: s.id, kind: s.kind, role: 'key', id: `${s.id}:key`, p: [x, y, z], opens } });
      } else {
        stage.piece('スイッチ', 'flow', k => k.at(x, y, z, 0, k => {
          const off = k.anim({ type: 'flow', role: 'switch', id: controlId, show: 'off' });
          const on = k.anim({ type: 'flow', role: 'switch', id: controlId, show: 'on' });
          k.box([0, 0.03, 0], [1.5, 0.06, 1.5], '#3b3f46');
          if(s.controls)for(let n=0;n<=op.order;n++)k.box([-.35+n*.35,.17,0],[.16,.05,.4],GOLD);
          if(s.kind==='timed')for(let n=0;n<8;n++){const a=n/8*Math.PI*2;k.box([Math.cos(a)*.55,.18,Math.sin(a)*.55],[.1,.12,.1],GOLD);}
          k.box([0, 0.1, 0], [1.1, 0.1, 1.1], '#d8573f', { a: off });
          k.box([0, 0.05, 0], [1.1, 0.05, 1.1], '#5fc46a', { a: on });
          k.cyl([0.95, 0.6, 0.95], [0.14, 1.2, 0.14], '#4b4f57');
          k.part('sphere', [0.95, 1.3, 0.95], [0.3, 0.3, 0.3], '#ff5a3c', { a: off, m: 'glow' });
          k.part('sphere', [0.95, 1.3, 0.95], [0.3, 0.3, 0.3], '#6dff7a', { a: on, m: 'glow' });
        }));
        meta.push({ name: s.kind==='sequence'?`${op.order+1}番スイッチ`:s.kind==='pressure'?'圧力板':s.kind==='timed'?'扉の時計':'スイッチ', flow: { step: s.id, kind: s.kind, role: 'switch', id: controlId, p: [x, y, z], opens, ...(s.controls?{order:op.order,controls:s.controls.map(c=>c.id)}:{}) } });
      }
    }
  }
  const objects = stageToObjects(stage, { stageId: `${stageId}fl`, title: '' });
  // pieces and their flow records are made in the same order (one object per piece: none has markers)
  objects.forEach((o, i) => { const m = meta[i]; if (m) { o.diorama.flow = m.flow; o.diorama.title = m.name; } });
  return objects;
}

// one line for the card: the steps in the order they are played, the optional ways back after a slash
export function flowLine(steps, mode) {
  const where = s => (s ? `（${s}）` : '');
  const main = [], extra = [];
  for (const s of steps) {
    const chest = s.target && s.target.place !== s.door?.place ? `（宝箱：${s.target.place}）` : s.target ? '（宝箱）' : '';
    if (s.kind === 'key' && mode === 'fps') main.push(`中央の鍵${where(s.opener.place)} → 鍵の扉${where(s.door.place)}が開く`);
    else if (s.kind === 'key') main.push(`${s.top ? '上の' : ''}鍵${where(s.opener.place)} → 鍵の扉${where(s.door.place)}${chest}`);
    else if (s.kind === 'gate' && mode === 'fps') main.push(`スイッチで扉${where(s.door.place)}が開く`);
    else if (s.kind === 'gate') main.push(`スイッチ${where(s.opener.place)} → 扉${where(s.door.place)}${chest}`);
    else if(s.kind==='sequence')main.push(`1→2→3の順にスイッチ → 扉${where(s.door.place)}${chest}`);
    else if(s.kind==='timed')main.push(`時計を見て待つ → 10秒ごとに6秒開く扉${where(s.door.place)}${chest}`);
    else if(s.kind==='pressure')main.push(`圧力板 → ${s.holdSeconds}秒以内に扉${where(s.door.place)}${chest}（内側からは戻れます）`);
    else if (s.kind === 'bridge') extra.push(`スイッチ${where(s.opener.place)}で橋が出る`);
    else if (s.kind === 'topdown' && s.up) extra.push(`下りきった所${where(s.opener.place)}のスイッチで、上のスタートへの戻り道${s.bridge ? '（橋）' : '（扉）'}`);
    else if (s.kind === 'topdown') extra.push(`上${where(s.opener.place)}のスイッチで、下への戻り道${s.bridge ? '（橋）' : '（扉）'}`);
    // (2026-12-10, docs chapter 71) the switch's own place, not 「奥」: it may be the fork's hall, not the far end
    else extra.push(`${s.opener.place || '奥'}のスイッチで、スタートへの近道${s.bridge ? '（橋）' : '（扉）'}`);
  }
  const goal = mode === 'fps' || steps.some(s => s.target) ? '' : main.length ? ' → ゴール' : '';
  return `${main.join(' → ')}${goal}${main.length && extra.length ? '／' : ''}${extra.join('／')}`;
}

// ---- the checks ---------------------------------------------------------------------------------------------------
// The stage's flow pieces in one state of play: doors shut or open, bridges in or out (as plain static colliders, the
// way the test play's dynamic world has them then). Other objects are unchanged.
export function flowStateObjects(objects, { open = new Set(), doors = true, bridges = false } = {}) {
  return objects.map(o => {
    const f = o.diorama?.flow;
    if (!f || (f.role !== 'door' && f.role !== 'bridge')) return o;
    const there = f.role === 'door' ? doors && !open.has(f.id) : bridges || open.has(f.id);
    const colliders = o.diorama.colliders.flatMap(c => (c.a === undefined ? [c] : there ? [Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'a'))] : []));
    return { ...o, diorama: { ...o.diorama, colliders } };
  });
}

// the steps of play, as the game does them: from the start, every key and switch reached opens what it opens, until
// nothing more opens. Each state is walked on the grid: shut doors stop the nodes against their leaves, bridges not
// yet out are not there. Returns the states in order (what was reached, what opened).
export function playThrough(objects, plan, nav, { navWithBridges = null } = {}) {
  const flow = plan.flow;
  const pieces = objects.filter(o => o.diorama?.flow);
  const doors = pieces.filter(o => o.diorama.flow.role === 'door').map(o => ({ id: o.diorama.flow.id, stop: doorStops(doorOf(o)) }));
  const bridges = pieces.filter(o => o.diorama.flow.role === 'bridge').map(o => o.diorama.flow);
  const openers = pieces.filter(o => o.diorama.flow.role === 'key' || o.diorama.flow.role === 'switch').map(o => o.diorama.flow);
  const open = new Set();
  const states = [];
  const navFor = () => (bridges.some(b => open.has(b.id)) && navWithBridges ? navWithBridges : nav);
  // a bridge not out: the nodes on its deck (only in the grid that has the bridges)
  const onDeck = (b, m) => { const points=b.path||[b.a,b.b];return points.slice(1).some((_,j)=>{const i=j+1; const a = points[i-1], c = points[i], g = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1; const ux = (c[0] - a[0]) / g, uz = (c[2] - a[2]) / g; const ox = m.x - a[0], oz = m.z - a[2]; const t = ox * ux + oz * uz, s = -ox * uz + oz * ux; if (t < 0.4 || t > g - 0.4 || Math.abs(s) > 1.1) return false; const y = a[1] + (c[1] - a[1]) * t / g; return Math.abs(m.h - y) < 0.4; }); };
  for (let round = 0; round < 8; round++) {
    const n = navFor();
    const skip = m => doors.some(d => !open.has(d.id) && d.stop(m)) || (n === navWithBridges && bridges.some(b => !open.has(b.id) && onDeck(b, m)));
    const at = p => n.nearest(p[0], p[2], p[1], 2.5, 1.2);
    const reach = walkFrom(n, [at(plan.anchors.spawn)], skip);
    const got = openers.filter(o => !open.has(o.id) && reach.reached(at(o.p))&&(!o.controls||o.controls.slice(0,o.order).every(id=>open.has(id))));
    states.push({ open: new Set(open), nav: n, reach, skip, got: got.map(o => o.id) });
    if (!got.length) break;
    for (const o of got) { open.add(o.id); if(!o.controls||o.controls.every(id=>open.has(id)))open.add(o.opens); }
  }
  return { states, open, doors, bridges, openers, flow };
}
const doorOf = o => { const f = o.diorama.flow; const c = o.diorama.colliders.find(c => c.a !== undefined); const ry = (o.rot?.[1] || 0) + (c?.ry || 0); const w = c ? c.s[0] : 2; return { cx: f.p[0], cz: f.p[2], h: f.p[1], width: w, d: [-Math.sin(ry), -Math.cos(ry)] }; };

// the three checks of a stage with a flow (validate.js runs them with the others)
export function flowChecks(objects, plan, nav) {
  const athletic = plan.mode === 'athletic' && plan.course?.shape !== 'indoor_stairs';
  const fps = plan.mode === 'fps';
  const hasBridge = objects.some(o => o.diorama?.flow?.role === 'bridge');
  const navWithBridges = hasBridge ? buildNavigation(flowStateObjects(objects, { doors: false, bridges: true }), { athletic, jumpZone: plan.jumpZone || null }) : null;
  const run = playThrough(objects, plan, nav, { navWithBridges });
  const { states, open, doors, openers } = run;
  const steps = plan.flow.steps || [];
  const checks = [], metrics = {};
  const goalP = plan.flow.target || plan.anchors.goal;
  const goalIn = s => s.reach.reached(s.nav.nearest(goalP[0], goalP[2], goalP[1], 2.5, 1.2));
  // 1. every key and switch is reached before the door or bridge it opens (with them all still shut), and every one
  //    is reached in the end; a key's door (not FPS) is needed: with it shut the goal is out of reach
  const needed = steps.filter(s => !fps && ['key','gate','sequence','timed','pressure'].includes(s.kind));
  const reachedAll = openers.every(o => open.has(o.id));
  const doorMatters = needed.every(s => { const st = states.find(x => !x.open.has(`${s.id}:door`)); return st && !goalIn({ ...st, reach: walkFrom(st.nav, [st.nav.nearest(plan.anchors.spawn[0], plan.anchors.spawn[2], plan.anchors.spawn[1], 2.5, 1.2)], m => doors.some(d => d.id === `${s.id}:door` && d.stop(m))) }); });
  const order = steps.map(s => { const k = states.findIndex(x => x.got.includes(`${s.id}:${s.opener.role}`)); return { s, k }; });
  checks.push({ id: 'flow_order', ok: reachedAll && doorMatters, label: fps ? '扉を開ける鍵やスイッチに、閉じたままでも行ける' : '鍵やスイッチは、それで開く扉や橋より先に取れる（鍵の扉を開けないとゴールへ行けない）',
    detail: `${openers.filter(o => open.has(o.id)).length}/${openers.length}個に届く・${order.map(({ s, k }) => `${FLOW_KINDS[s.kind].word}: ${k >= 0 ? `${k + 1}番目` : '届かない'}`).join(' / ')}${needed.length && !doorMatters ? '・扉を閉じてもゴールへ行けてしまう' : ''}` });
  // 2. the goal (FPS: the other base) is reached before any shortcut or bridge is opened, with the doors that are
  //    needed opened: a shortcut only shortens the way
  const backSteps = steps.filter(s => s.kind === 'shortcut' || s.kind === 'bridge' || s.kind === 'topdown');
  let withoutOk = true, detail2 = '';
  if (backSteps.length || fps) {
    const keep = new Set(steps.filter(s => !backSteps.includes(s) && !(fps && s.door)).flatMap(s => [`${s.id}:door`]));
    const skip = m => doors.some(d => !keep.has(d.id) && d.stop(m));
    const reach = walkFrom(nav, [nav.nearest(plan.anchors.spawn[0], plan.anchors.spawn[2], plan.anchors.spawn[1], 2.5, 1.2)], skip);
    withoutOk = reach.reached(nav.nearest(goalP[0], goalP[2], goalP[1], 2.5, 1.2));
    const saves = backSteps.map(s => s.bridge?.save ?? s.save).filter(Number.isFinite);
    detail2 = `${withoutOk ? (fps ? '扉が閉じていても両方の陣地がつながる' : '近道を開けなくてもゴールへ行ける') : (fps ? '扉が閉じると陣地どうしが切れる' : '近道を開けないとゴールへ行けない')}${saves.length ? `・開けると約${Math.max(...saves)}m近くなる` : ''}`;
    checks.push({ id: 'flow_shortcut', ok: withoutOk, label: fps ? '扉が閉じていても、両方の陣地はつながっている' : '近道や橋を開ける前も、ゴールへ行ける', detail: detail2 });
  }
  // 3. no state of play leaves anyone where they cannot go on: in every state, from every spot reached, the next key
  //    or switch, or the goal, can still be reached (spots that cannot reach the goal even with everything open, such
  //    as a pit one only falls into, are the stage's own and not counted)
  const final = states[states.length - 1];
  const goalNode = n => n.nearest(goalP[0], goalP[2], goalP[1], 2.5, 1.2);
  const finalOk = leadsTo(final.nav, [goalNode(final.nav)], i => final.reach.reached(i), final.skip);
  const keyOf = m => `${Math.round(m.x * 2)},${Math.round(m.z * 2)},${Math.round(m.h * 4)}`;
  const fine = new Set();
  final.nav.nodes.forEach((m, i) => { if (finalOk[i]) fine.add(keyOf(m)); });
  let trapped = 0, where = '';
  for (const st of states) {
    const targets = [goalNode(st.nav), ...openers.filter(o => !st.open.has(o.id)).map(o => st.nav.nearest(o.p[0], o.p[2], o.p[1], 2.5, 1.2))];
    const ok = leadsTo(st.nav, targets, i => st.reach.reached(i), st.skip);
    let here = 0;
    for (const i of st.reach.order) if (!ok[i] && fine.has(keyOf(st.nav.nodes[i]))) here++;
    if (here && !where) { const i = st.reach.order.find(i => !ok[i] && fine.has(keyOf(st.nav.nodes[i]))); const m = st.nav.nodes[i]; where = `（${st.open.size ? '開けた後' : '最初'}の状態で x${Math.round(m.x)} z${Math.round(m.z)} 付近）`; }
    trapped += here;
  }
  checks.push({ id: 'flow_trap', ok: trapped === 0, label: '閉じ込められる所がない（どの段階でも、次の鍵・スイッチかゴールへ行ける）', detail: trapped ? `次へ進めない立ち位置 ${trapped}か所${where}` : `${states.length < 10 ? `${states.length}つ` : states.length}の段階を確認` });
  metrics.flowSteps = steps.length;
  metrics.flowStates = states.length;
  return { checks, metrics };
}
