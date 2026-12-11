// (2026-12-09, docs chapter 69) A cave (洞窟) or a passage under ground (地下道), from one sentence: a mountain of rock
// on the back of the stage, its mouth on the ground outside (a path from the start in the trees leads to it), and inside
// 4 m passages that join chambers (the entrance hall, a fork, an underground lake, a crystal hall, the far chamber).
// The floor goes down from the mouth (0 m) to the far chamber (one storey under the ground, -3.75 m; 「地下2階」「地下深く」
// two, -7.5 m) a little at every 4 m, never more than a step. A second way out (a back passage from a deep chamber to a
// second mouth beside the first) is there when it fits: the short way back that the flow of play (flow.js shortcut) can
// close with a door opened from the far side.
// Everything is drawn by the code from the seed: the words only say a cave (or a passage) and how deep. The rock ceiling
// is one piece the editor's 「見る階」 takes off (roof, 岩の天井); in test play it is there.
import { TileMap, emitTerrain, emitSkirt, CELL } from '../terrain.js';
import { tree, rockLump, lamp, shade } from '../kit.js';
import { treasureChest } from '../kitParts.js';
import { TREASURE_WORDS } from '../requirements.js';
import { envOf } from './fps.js';
import { createRng, hashString } from '../rng.js';
import { FLOOR_H } from '../floors.js';

const W = 72, D = 60;
const IG = 4, GC = 16, GR = 10, X0 = -32, Z0 = -28; // the passages' 4 m cells: x -32..32, z -28..12
const FRONT = 14;                                   // the mountain's front face (z); outside is z > 14
const MT = 6, CH = 4.0;                              // the mountain's top, the passages' headroom
const key = (c, r) => `${c},${r}`;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const cx = c => X0 + c * IG + IG / 2, cz = r => Z0 + r * IG + IG / 2;

const CHAMBERS = {
  cave: [['入口の広間', 'entry'], ['分かれ道の広間', 'fork'], ['地底湖', 'lake'], ['水晶の間', 'crystal'], ['奥の間', 'far']],
  tunnel: [['入口の広間', 'entry'], ['地下の広間', 'hall'], ['倉庫の間', 'store'], ['奥の広間', 'far']],
};

// the passages: chambers placed on the cells, joined in a chain from the mouth (nearest next, the far chamber last)
function layout(lr, style) {
  const m1 = lr.int(4, 11);
  const carved = new Map(); // key -> { c, r, room }
  const carve = (c, r, room = null) => { if (c < 0 || r < 0 || c >= GC || r >= GR) return; const k = key(c, r); if (!carved.has(k)) carved.set(k, { c, r, room }); else if (room && !carved.get(k).room) carved.get(k).room = room; };
  const names = CHAMBERS[style];
  const rooms = [];
  const free = (c0, r0, w, h) => rooms.every(o => c0 + w + 1 <= o.c0 || o.c0 + o.w + 1 <= c0 || r0 + h + 1 <= o.r0 || o.r0 + o.h + 1 <= r0);
  // the entrance hall right behind the mouth
  const e0 = Math.max(0, Math.min(GC - 2, m1 - lr.int(0, 1)));
  rooms.push({ name: names[0][0], kind: names[0][1], c0: e0, r0: 7, w: 2, h: 2 });
  for (let i = 1; i < names.length; i++) {
    const far = names[i][1] === 'far';
    for (let t = 0; t < 200; t++) {
      const w = lr.pick([2, 3]), h = 2;
      const c0 = lr.int(0, GC - w), r0 = far ? lr.int(0, 1) : lr.int(0, 5);
      if (!free(c0, r0, w, h)) continue;
      rooms.push({ name: names[i][0], kind: names[i][1], c0, r0, w, h });
      break;
    }
  }
  for (const m of rooms) for (let c = m.c0; c < m.c0 + m.w; c++) for (let r = m.r0; r < m.r0 + m.h; r++) carve(c, r, m.name);
  carve(m1, 9);
  // the chain: from the entrance, always the nearest chamber not joined yet; the far chamber last
  const mid = m => [m.c0 + Math.floor(m.w / 2), m.r0 + Math.floor(m.h / 2)];
  const order = [rooms[0]], left = rooms.slice(1);
  while (left.length) {
    const last = mid(order[order.length - 1]);
    const pool = left.length > 1 ? left.filter(m => m.kind !== 'far') : left;
    pool.sort((a, b) => Math.hypot(mid(a)[0] - last[0], mid(a)[1] - last[1]) - Math.hypot(mid(b)[0] - last[0], mid(b)[1] - last[1]));
    order.push(pool[0]); left.splice(left.indexOf(pool[0]), 1);
  }
  const corridor = (a, b) => {
    const [ac, ar] = mid(a), [bc, br] = mid(b);
    const xFirst = lr.chance(0.5);
    const path = [];
    let c = ac, r = ar;
    const step = (tc, tr) => { while (c !== tc) { c += Math.sign(tc - c); path.push([c, r]); } while (r !== tr) { r += Math.sign(tr - r); path.push([c, r]); } };
    if (xFirst) { step(bc, r); step(bc, br); } else { step(c, br); step(bc, br); }
    for (const [pc, pr] of path) carve(pc, pr);
  };
  for (let i = 1; i < order.length; i++) corridor(order[i - 1], order[i]);
  return { m1, rooms: order, carved };
}

// A requested return passage needs a longer outward route. Random chambers
// sometimes already had the shortest possible way to the mouth, leaving no
// genuine shortcut to add. Keep a separated winding outward route and a clear
// strip for the return, with dimensions and dressing still chosen by the seed.
function returnLayout(lr, style) {
  const m1 = lr.int(4, 6), right = lr.int(11, 12), middle = lr.int(5, 7);
  const positions = [[m1 - 1,7],[right,7],[right,3],...(style === 'cave' ? [[middle,3]] : []),[0,0]];
  const rooms = CHAMBERS[style].map(([name,kind],i) => ({name,kind,c0:positions[i][0],r0:positions[i][1],w:2,h:2}));
  const carved = new Map();
  const carve = (c,r,room=null) => { const k=key(c,r);if(!carved.has(k))carved.set(k,{c,r,room});else if(room)carved.get(k).room=room; };
  for(const m of rooms)for(let c=m.c0;c<m.c0+m.w;c++)for(let r=m.r0;r<m.r0+m.h;r++)carve(c,r,m.name);
  carve(m1,9);
  const mid=m=>[m.c0+1,m.r0+1];
  for(let i=1;i<rooms.length;i++){
    let [c,r]=mid(rooms[i-1]);const [tc,tr]=mid(rooms[i]);
    const alongX=()=>{while(c!==tc){c+=Math.sign(tc-c);carve(c,r);}};
    const alongZ=()=>{while(r!==tr){r+=Math.sign(tr-r);carve(c,r);}};
    if(i===rooms.length-1){alongZ();alongX();}else{alongX();alongZ();}
  }
  return {m1,rooms,carved};
}

// metres down at every cell: by steps from the mouth, the far chamber deepest
function heights(carved, m1, depth) {
  const dist = new Map([[key(m1, 9), 0]]), q = [key(m1, 9)];
  for (let h = 0; h < q.length; h++) { const [c, r] = q[h].split(',').map(Number); for (const [dc, dr] of N4) { const k = key(c + dc, r + dr); if (carved.has(k) && !dist.has(k)) { dist.set(k, dist.get(q[h]) + 1); q.push(k); } } }
  const maxD = Math.max(1, ...dist.values());
  // never more than 0.45 m between two cells (a step is 0.6 m): a short cave is not as deep
  const deep = Math.min(depth, maxD * 0.45);
  const h = new Map();
  for (const [k, d] of dist) h.set(k, -Math.round(deep * d / maxD * 20) / 20);
  return { h, dist, deep };
}

// a back passage from a deep chamber to a second mouth: on cells not yet dug that touch no passage on the way (so the
// slopes do not meet), at most 0.45 m down a cell
function backWay(carved, rooms, h, m1, farOnly = false) {
  // (from a chamber at least half way down: a way back from near the mouth would not be a short way back)
  const deepest = Math.min(...h.values());
  const byDepth = [...rooms].filter(m => m.kind !== 'entry' && (!farOnly || m.kind === 'far') && (h.get(key(m.c0, m.r0)) ?? 0) <= deepest * 0.5).sort((a, b) => (h.get(key(a.c0, a.r0)) ?? 0) - (h.get(key(b.c0, b.r0)) ?? 0));
  for (const room of byDepth) {
    const own = new Set(); for (let c = room.c0; c < room.c0 + room.w; c++) for (let r = room.r0; r < room.r0 + room.h; r++) own.add(key(c, r));
    const hr = h.get(key(room.c0, room.r0)) ?? 0;
    const okCell = (c, r) => c >= 0 && r >= 0 && c < GC && r < GR && !carved.has(key(c, r)) && N4.every(([dc, dr]) => { const k = key(c + dc, r + dr); return !carved.has(k) || own.has(k); });
    for (const m2 of [...Array(GC).keys()].filter(c => Math.abs(c - m1) >= 4).sort((a, b) => Math.abs(a - m1) - Math.abs(b - m1))) {
      if (!okCell(m2, 9)) continue;
      const prev = new Map([[key(m2, 9), null]]), q = [[m2, 9]];
      let end = null;
      for (let i = 0; i < q.length && !end; i++) {
        const [c, r] = q[i];
        for (const [dc, dr] of N4) {
          const nc = c + dc, nr = r + dr, k = key(nc, nr);
          if (prev.has(k)) continue;
          if (own.has(k)) { end = [c, r]; break; }
          if (!okCell(nc, nr)) continue;
          prev.set(k, [c, r]); q.push([nc, nr]);
        }
      }
      if (!end) continue;
      const path = [];
      for (let p = end; p; p = prev.get(key(...p))) path.push(p);
      // path[0] beside the chamber, the last the second mouth
      if (-hr / path.length > 0.45) continue;
      return { m2, room: room.name, cells: path.map(([c, r], i) => ({ c, r, h: -Math.round(-hr * (path.length - 1 - i) / path.length * 20) / 20 })) };
    }
  }
  return null;
}

export function planCave(stage, { rng: layoutRng, vary = 0, text = '', vertical = null } = {}) {
  const { theme, rng } = stage;
  const lr = createRng(hashString(`cave|${(layoutRng || rng).int(0, 1e9)}|${vary}`));
  const kinds = vertical || [];
  const style = kinds.includes('tunnel') && !kinds.includes('cave') ? 'tunnel' : 'cave';
  const depthAsked = kinds.includes('basement2') || /深い|深く|奥深/.test(text) ? 2 * FLOOR_H : FLOOR_H;
  const treasureAsked = TREASURE_WORDS.test(text);
  const needsBack = /近道|ショートカット|抜け道|戻り道/.test(text);
  const nameRooms = (lay, dist) => {
    const minDist = m => Math.min(...Array.from({ length: m.w }, (_, c) => Array.from({ length: m.h }, (_, r) => dist.get(key(m.c0 + c, m.r0 + r)) ?? Infinity)).flat());
    const named = CHAMBERS[style].slice(1);
    lay.rooms.filter(m => m.kind !== 'entry').sort((a, b) => minDist(a) - minDist(b)).forEach((m, i) => { if (named[i]) [m.name, m.kind] = named[i]; });
    for (const cell of lay.carved.values()) if (cell.room) { const m = lay.rooms.find(q => cell.c >= q.c0 && cell.c < q.c0 + q.w && cell.r >= q.r0 && cell.r < q.r0 + q.h); if (m) cell.room = m.name; }
  };
  // (a layout with every chamber and a way back to a second mouth is kept; else the best of 12 tries)
  let lay = null, best = null;
  for (let t = 0; t < (needsBack ? 128 : 12); t++) {
    lay = needsBack ? returnLayout(lr, style) : layout(lr, style);
    const hd = heights(lay.carved, lay.m1, depthAsked);
    if (needsBack) nameRooms(lay, hd.dist);
    const score = lay.rooms.length * 2 + (backWay(lay.carved, lay.rooms, hd.h, lay.m1, needsBack) ? 1 : 0);
    if (!best || score > best.score) best = { lay, score };
    if (score === CHAMBERS[style].length * 2 + 1) break;
  }
  lay = best.lay;
  const { m1, rooms, carved } = lay;
  const { h, deep, dist } = heights(carved, m1, depthAsked);
  // the chambers named by how far in they are: the fork first, the far chamber deepest (the chain's order may wind back)
  {
    const minDist = m => { let d = Infinity; for (let c = m.c0; c < m.c0 + m.w; c++) for (let r = m.r0; r < m.r0 + m.h; r++) d = Math.min(d, dist.get(key(c, r)) ?? Infinity); return d; };
    const named = CHAMBERS[style].slice(1);
    rooms.filter(m => m.kind !== 'entry').sort((a, b) => minDist(a) - minDist(b)).forEach((m, i) => { if (named[i]) { [m.name, m.kind] = named[i]; } });
    for (const cell of carved.values()) if (cell.room) { const m = rooms.find(q => cell.c >= q.c0 && cell.c < q.c0 + q.w && cell.r >= q.r0 && cell.r < q.r0 + q.h); if (m) cell.room = m.name; }
  }
  const back = backWay(carved, rooms, h, m1, needsBack);
  if (back) for (const b of back.cells) { carved.set(key(b.c, b.r), { c: b.c, r: b.r, room: null, back: true }); h.set(key(b.c, b.r), b.h); }
  const mouths = [m1, ...(back ? [back.m2] : [])];

  // ---- the ground: outside (grass, a path to each mouth), the mountain, the passages dug into it ----
  const rockC = theme.rock?.[2] || theme.rock?.[0] || theme.wallDark;
  const floorS = style === 'tunnel' ? 'path' : 'ground';
  const map = new TileMap(W, D);
  map.rect(-36, -30, 36, 30, { h: 0, s: 'grass' });
  map.rect(-36, -30, 36, FRONT, { h: MT, s: 'ground', wall: rockC });
  for (const [k, cell] of carved) map.rect(X0 + cell.c * IG, Z0 + cell.r * IG, X0 + (cell.c + 1) * IG, Z0 + (cell.r + 1) * IG, { h: h.get(k), s: floorS, wall: rockC });
  // the mouths' throats through the front face, and the paths to them from the start
  const spawn = [cx(m1), 0, 25];
  for (const m of mouths) {
    map.rect(X0 + m * IG, 12, X0 + (m + 1) * IG, FRONT, { h: 0, s: floorS, wall: rockC });
    map.band([[cx(m), FRONT], [cx(m), 18], [spawn[0], 22], [spawn[0], 28]], 3, c => c && c.h === 0 && { ...c, s: 'path' });
  }
  const baseY = -deep - 2;
  stage.piece(style === 'tunnel' ? '地下道と山の地形' : '洞窟と山の地形', 'terrain', k => {
    emitTerrain(k, map, theme, { baseY, edgeTrim: false });
    emitSkirt(k, map, theme, rng, { baseY });
  }, { label: style === 'tunnel' ? '地下道と山の地形' : '洞窟と山の地形', env: envOf(theme, 'free') });

  // ---- the rock ceiling over every passage and throat (the editor's 「見る階」 takes it off) ----
  const roofName = '岩の天井';
  stage.piece(style === 'tunnel' ? '地下道の天井' : '洞窟の天井（岩）', 'dressing', k => {
    for (const [k2, cell] of carved) { const y0 = h.get(k2) + CH; k.solid([cx(cell.c), (y0 + MT) / 2, cz(cell.r)], [IG, MT - y0, IG], rockC); }
    for (const m of mouths) k.solid([cx(m), (CH + MT) / 2, 13], [IG, MT - CH, 2], rockC);
    // the mountain's top: rocks and a few trees, so it reads as a hill, not a slab
    const trng = createRng(hashString(`cave-top|${lr.int(0, 1e9)}`));
    for (let i = 0; i < 16; i++) {
      const x = trng.range(-33, 33), z = trng.range(-28, 11);
      k.at(x, MT, z, 0, kk => (i % 3 ? rockLump(kk, theme, trng, trng.range(3, 7), trng.range(1.5, 4), trng.range(3, 6), { collide: false }) : tree(kk, theme, trng, theme.tree, 0.8)));
    }
    k.tags?.add('cave');
  }, { label: style === 'tunnel' ? '地下道の天井' : '洞窟の天井（岩）', roof: true, roofName, cutAt: CH + 0.3 });
  // (2026-12-10, docs chapter 71) the cut face of the mountain at that height, a lighter rock: with the picture cut there
  // (ClipAbove.jsx) the mountain's inside was black. Rows of the mountain's top cells, merged; only to look at.
  stage.piece('山の切り口', 'dressing', k => {
    const y = CH + 0.3 - 0.08;
    for (let j = 0; j < map.D; j++) {
      let i0 = -1;
      for (let i = 0; i <= map.W; i++) {
        const top = i < map.W && map.get(i, j)?.h === MT;
        if (top && i0 < 0) i0 = i;
        if (!top && i0 >= 0) { const x0 = map.cx(i0) - CELL / 2, x1 = map.cx(i - 1) + CELL / 2; k.box([(x0 + x1) / 2, y, map.cz(j)], [x1 - x0, 0.12, CELL], '#b3a48c', { shadow: false }); i0 = -1; }
      }
    }
  }, { label: '山の切り口（中を見る時だけ）', cutCap: true });

  // ---- the mouths: a frame of rock (a cave) or a stone arch with lamps (a passage), lit inside ----
  stage.piece(style === 'tunnel' ? '地下道の入口' : '洞窟の入口', 'entrance', k => {
    mouths.forEach((m, i) => {
      const x = cx(m);
      if (style === 'tunnel') {
        for (const s of [-1, 1]) k.solid([x + s * 2.4, 2.4, FRONT + 0.4], [0.8, 4.8, 0.8], theme.wall[0]);
        k.part('arch', [x, CH - 0.2, FRONT + 0.4], [5.6, 1.2, 0.9], shade(theme.wall[0], 0.95));
        k.box([x, CH + 0.7, FRONT + 0.4], [6, 0.6, 1.0], shade(theme.wall[0], 0.85));
        for (const s of [-1, 1]) k.at(x + s * 3.4, 0, FRONT + 1.4, 0, kk => lamp(kk, theme));
      } else {
        for (const s of [-1, 1]) k.at(x + s * 3.0, 0, FRONT + 0.8, 0, kk => rockLump(kk, theme, rng, 2.2, 3.4, 1.8, { color: shade(rockC, 1.05) }));
        k.at(x + 2.8, 0, FRONT + 2.6, 0, kk => { kk.cyl([0, 0.9, 0], [0.1, 1.8, 0.1], theme.wood); kk.box([0, 1.6, 0], [0.9, 0.5, 0.06], shade(theme.wood, 1.2)); });
      }
      if (i === 0) k.marker('spawn', spawn, style === 'tunnel' ? '地下道の前' : '洞窟の前');
    });
    k.tags?.add(style === 'tunnel' ? 'tunnel' : 'cave');
  }, { label: style === 'tunnel' ? '地下道の入口' : '洞窟の入口' });

  // ---- the outside: trees and rocks along the edge of the clearing ----
  stage.piece('洞窟の前の森', 'dressing', k => {
    const orng = createRng(hashString(`cave-out|${lr.int(0, 1e9)}`));
    for (let i = 0; i < 22; i++) {
      const x = orng.range(-34, 34), z = orng.range(16, 29);
      if (mouths.some(m => Math.abs(x - cx(m)) < 5) || Math.abs(x - spawn[0]) < 4 || Math.hypot(x - spawn[0], z - spawn[2]) < 6) continue;
      k.at(x, 0, z, 0, kk => (i % 4 ? tree(kk, theme, orng, theme.tree, orng.range(0.8, 1.1)) : rockLump(kk, theme, orng, orng.range(1.4, 2.6), orng.range(0.8, 1.6), orng.range(1.2, 2.2))));
    }
  }, { label: '洞窟の前の森' });

  // ---- inside: by each chamber (stalagmites by the walls, a lake, crystals, the treasure); lights along the passages ----
  const cellH = (c, r) => h.get(key(c, r));
  const inRoom = m => { const out = []; for (let c = m.c0; c < m.c0 + m.w; c++) for (let r = m.r0; r < m.r0 + m.h; r++) out.push([c, r]); return out; };
  const wallSide = (c, r) => N4.filter(([dc, dr]) => !carved.has(key(c + dc, r + dr)));
  const roomPoint = new Map();
  for (const m of rooms) {
    const cells = inRoom(m);
    // the point: the cell nearest the middle, its middle (kept clear)
    const mc = cells.slice().sort((p, q) => Math.hypot(p[0] - (m.c0 + (m.w - 1) / 2), p[1] - (m.r0 + (m.h - 1) / 2)) - Math.hypot(q[0] - (m.c0 + (m.w - 1) / 2), q[1] - (m.r0 + (m.h - 1) / 2)))[0];
    roomPoint.set(m.name, [cx(mc[0]), cellH(...mc), cz(mc[1])]);
    stage.piece(m.name, 'district', k => {
      const drng = createRng(hashString(`cave-room|${m.name}|${lr.int(0, 1e9)}`));
      // stalagmites (a cave) or crates and pillars (a passage) against the walls, never on the way through
      for (const [c, r] of cells) for (const [dc, dr] of wallSide(c, r)) {
        if (!drng.chance(0.5)) continue;
        const along = drng.range(-1.2, 1.2), y = cellH(c, r);
        const x = cx(c) + dc * 1.45 + (dr ? along : 0), z = cz(r) + dr * 1.45 + (dc ? along : 0);
        if (style === 'tunnel') k.at(x, y, z, 0, kk => { kk.solid([0, 0.45, 0], [0.9, 0.9, 0.9], theme.wood); });
        else { const hh = drng.range(0.8, 2.2); k.part('cone', [x, y + hh / 2, z], [0.7, hh, 0.7], shade(rockC, drng.range(0.9, 1.15)), { seg: 7, m: 'rock' }); k.collider([x, y + hh / 2, z], [0.5, hh, 0.5], false); }
      }
      const [px, py, pz] = roomPoint.get(m.name);
      const corner = cells.find(([c, r]) => (c !== mc[0] || r !== mc[1]) && wallSide(c, r).length >= 2);
      if (m.kind === 'lake' && corner) {
        // a pool in a corner of the chamber, a ring of rocks round it (only to look at: one does not walk into it)
        const [c, r] = corner, ws = wallSide(c, r), y = cellH(c, r);
        const x = cx(c) + ws.reduce((s, [dc]) => s + dc, 0) * 0.6, z = cz(r) + ws.reduce((s, [, dr]) => s + dr, 0) * 0.6;
        k.box([x, y + 0.05, z], [2.4, 0.06, 2.4], theme.water, { m: 'water', shadow: false });
        for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2; k.at(x + Math.cos(ang) * 1.5, y, z + Math.sin(ang) * 1.5, 0, kk => rockLump(kk, theme, drng, 0.7, 0.5, 0.7, { color: shade(rockC, 0.9) })); }
        k.tags?.add('lake');
      }
      if (m.kind === 'crystal') for (const [c, r] of cells) for (const [dc, dr] of wallSide(c, r)) {
        const x = cx(c) + dc * 1.55, z = cz(r) + dr * 1.55, y = cellH(c, r);
        k.part('cone', [x, y + 0.7, z], [0.5, 1.4, 0.5], drng.pick(['#8fd8ff', '#c79bff', '#9fffe0']), { m: 'glow', seg: 6, rz: drng.range(-0.3, 0.3) });
      }
      if (m.kind === 'far' && !treasureAsked) k.at(px + (corner ? 0 : 1.2), py, pz - 1.2, 0, kk => treasureChest(kk, theme));
      if (m.kind === 'store' || m.kind === 'hall') for (const [c, r] of cells.slice(0, 2)) k.at(cx(c), cellH(c, r), cz(r), 0, kk => { kk.solid([0.9, 0.45, 0.9], [0.9, 0.9, 0.9], theme.wood); });
    }, { label: m.name });
  }
  // a light every few cells along the passages (a cave: glowing mushrooms and crystals by the wall; a passage: wall lamps)
  stage.piece(style === 'tunnel' ? '地下道の明かり' : '洞窟の明かり', 'dressing', k => {
    let i = 0;
    for (const [k2, cell] of carved) {
      if (cell.room || i++ % 2) continue;
      const ws = wallSide(cell.c, cell.r);
      if (!ws.length) continue;
      const [dc, dr] = ws[0], y = h.get(k2);
      const x = cx(cell.c) + dc * 1.75, z = cz(cell.r) + dr * 1.75;
      if (style === 'tunnel') { k.box([x, y + 2.6, z], [dc ? 0.1 : 0.5, 0.5, dr ? 0.1 : 0.5], theme.glow, { m: 'glow' }); k.box([x, y + 2.25, z], [dc ? 0.12 : 0.2, 0.3, dr ? 0.12 : 0.2], '#3a332c'); }
      else for (const [u, hh] of [[-0.3, 0.35], [0.2, 0.25]]) k.part('dome', [x + (dr ? u : 0), y, z + (dc ? u : 0)], [0.45, hh, 0.45], '#a8f0c8', { m: 'glow' });
    }
  }, { label: style === 'tunnel' ? '地下道の明かり' : '洞窟の明かり' });

  const far = rooms.find(m => m.kind === 'far') || rooms[rooms.length - 1];
  // (2026-12-10, docs chapter 71) 「洞窟の奥の宝を探す」: the far chamber's chest is a thing of its own (宝箱, tagged
  // treasure: the card's 依頼の反映 counts it) and the walk's goal is in front of it
  let goal = roomPoint.get(far.name);
  if (treasureAsked) {
    const [px, py, pz] = goal;
    // (look B, the user's choice: a glowing ring and gold coins round it, so it reads as the treasure in the dark)
    stage.piece('宝箱', 'prop', k => {
      k.at(px, py, pz - 1.2, 0, kk => treasureChest(kk, theme));
      k.cyl([px, py + 0.02, pz - 1.2], [3.2, 0.03, 3.2], '#ffd36a', { m: 'glow', seg: 28 });
      const crng = createRng(hashString(`coins|${px}|${pz}`));
      for (let i = 0; i < 14; i++) { const a = crng.range(0, 6.28), r = crng.range(0.9, 1.45); k.cyl([px + Math.cos(a) * r, py + 0.05, pz - 1.2 + Math.sin(a) * r], [0.22, 0.05, 0.22], '#f2c440', { seg: 10, m: 'glow' }); }
      k.tags?.add('treasure');
    }, { label: `宝箱（${far.name}）` });
    goal = [px, py, pz + 0.4];
  }
  const districts = [
    { id: 'mouth', name: style === 'tunnel' ? '地下道の入口' : '洞窟の入口', p: [cx(m1), 0, 12.5] },
    ...rooms.map((m, i) => ({ id: `chamber${i}`, name: m.name, p: roomPoint.get(m.name) })),
    ...(back ? [{ id: 'back', name: style === 'tunnel' ? '地下道の出口' : '裏の出口', p: [cx(back.m2), 0, 12.5] }] : []),
  ];
  const depthWord = deep >= 2 * FLOOR_H - 0.01 ? '地下2階ほど' : deep >= FLOOR_H - 0.01 ? '地下1階ほど' : `${deep.toFixed(1)}m`;
  const what = style === 'tunnel' ? '地下道' : '洞窟';
  return {
    map,
    anchors: { spawn, goal, startLook: [cx(m1), 1.5, FRONT] },
    districts,
    variant: { cave: style, mouth: m1, back: back ? back.m2 : null, chambers: rooms.map(m => `${m.kind}:${m.c0},${m.r0}`).join(' '), depth: deep, cells: carved.size },
    // (2026-12-09, docs chapter 69) the places by height, for the flow of play and the checks
    vertical: { kind: style, depth: deep, mouths: mouths.map(m => [cx(m), 0, 12.5]), back: back ? { from: back.room, mouth: [cx(back.m2), 0, 12.5] } : null },
    ...(back ? { shortcutHints: back.cells.slice(1, -1).flatMap((b, i) => {
      const prev = back.cells[i], next = back.cells[i + 2];
      if (prev.c !== next.c && prev.r !== next.r) return [];
      return [{ p: [cx(b.c), b.h, cz(b.r)], d: [Math.sign(next.c - prev.c), Math.sign(next.r - prev.r)], far: roomPoint.get(back.room) }];
    }) } : {}),
    story: `山のふもとの森から${what}の入口へ。中は幅4mの通り道で、${rooms.map(m => m.name).join('・')}を順にたどりながら、奥の間（${depthWord}の深さ）まで少しずつ下っていきます。` +
      (back ? `${back.room}からは、もう1つの出口へ戻る裏の通り道があります。` : '') + '上から見る時は「見る階」で岩の天井を外せます。',
  };
}
