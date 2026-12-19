// Tile map: the intermediate representation (one character per 2 m cell, like a VGLC level) that the
// plan writes and the builder turns into terraces, retaining walls, water and the island's rock skirt.
import { shade, mix, rockLump } from './kit.js';
import { waterKind, liquidType } from '../core/water.js';

export const CELL = 2;

export class TileMap {
  constructor(width, depth) {
    this.W = Math.round(width / CELL);
    this.D = Math.round(depth / CELL);
    this.cells = Array.from({ length: this.W * this.D }, () => null);
    this.ox = -this.W * CELL / 2;
    this.oz = -this.D * CELL / 2;
  }
  idx(i, j) { return i >= 0 && j >= 0 && i < this.W && j < this.D ? j * this.W + i : -1; }
  get(i, j) { const k = this.idx(i, j); return k < 0 ? null : this.cells[k]; }
  set(i, j, cell) { const k = this.idx(i, j); if (k >= 0) this.cells[k] = cell ? { ...cell } : null; }
  cx(i) { return this.ox + (i + 0.5) * CELL; }
  cz(j) { return this.oz + (j + 0.5) * CELL; }
  ci(x) { return Math.floor((x - this.ox) / CELL); }
  cj(z) { return Math.floor((z - this.oz) / CELL); }
  // fill an axis-aligned rectangle given in metres
  rect(x0, z0, x1, z1, cell, keep) {
    for (let j = this.cj(Math.min(z0, z1) + 0.01); j <= this.cj(Math.max(z0, z1) - 0.01); j++)
      for (let i = this.ci(Math.min(x0, x1) + 0.01); i <= this.ci(Math.max(x0, x1) - 0.01); i++) {
        if (keep && !keep(this.get(i, j))) continue;
        this.set(i, j, typeof cell === 'function' ? cell(this.get(i, j), i, j) : cell);
      }
  }
  // the area rect() actually covers (whole 2 m cells), so a piece standing on those cells has their exact footprint
  cellBounds(x0, z0, x1, z1) {
    const i0 = this.ci(Math.min(x0, x1) + 0.01), i1 = this.ci(Math.max(x0, x1) - 0.01);
    const j0 = this.cj(Math.min(z0, z1) + 0.01), j1 = this.cj(Math.max(z0, z1) - 0.01);
    return { x0: this.cx(i0) - CELL / 2, x1: this.cx(i1) + CELL / 2, z0: this.cz(j0) - CELL / 2, z1: this.cz(j1) + CELL / 2 };
  }
  circle(x, z, r, cell, keep) {
    for (let j = this.cj(z - r); j <= this.cj(z + r); j++)
      for (let i = this.ci(x - r); i <= this.ci(x + r); i++) {
        if (Math.hypot(this.cx(i) - x, this.cz(j) - z) > r) continue;
        if (keep && !keep(this.get(i, j))) continue;
        this.set(i, j, typeof cell === 'function' ? cell(this.get(i, j), i, j) : cell);
      }
  }
  // a band of the given width along a polyline
  band(points, width, cell, keep) {
    for (let j = 0; j < this.D; j++) for (let i = 0; i < this.W; i++) {
      const x = this.cx(i), z = this.cz(j);
      let best = Infinity;
      for (let s = 0; s < points.length - 1; s++) best = Math.min(best, segDist(x, z, points[s], points[s + 1]));
      if (best > width / 2) continue;
      if (keep && !keep(this.get(i, j))) continue;
      this.set(i, j, typeof cell === 'function' ? cell(this.get(i, j), i, j) : cell);
    }
  }
  heightAt(x, z) { const c = this.get(this.ci(x), this.cj(z)); return c ? c.h : null; }
  // ASCII view for the design report and tests
  ascii() {
    const rows = [];
    for (let j = 0; j < this.D; j++) {
      let row = '';
      for (let i = 0; i < this.W; i++) {
        const c = this.get(i, j);
        if (!c) row += ' ';
        else if (c.bld) row += '#'; // floor with a building standing on it (the building is its own piece)
        else if (c.s === 'water' || c.s === 'goo') row += '~';
        else if (c.h < -0.3) row += '_';
        else if (c.h < 0.3) row += c.s === 'grass' ? '"' : c.s === 'path' ? ':' : '.';
        else row += String(Math.min(9, Math.round(c.h / 1.2)));
      }
      rows.push(row);
    }
    return rows.join('\n');
  }
}

function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}

// (2026-11-28) worlds whose bare ground is natural: not the toy / candy islands, not the space station or the
// panelled facilities (a theme `surface` family means built floors)
export const naturalSurfaces = theme => !!theme && theme.base !== 'toy' && theme.base !== 'tech' && !theme.surface;
// (2026-11-28, docs chapter 55) the panelled facilities in the open (a canyon dam): their walls and built floors stay
// panels, but grass and bare soil on top are grass and soil like the rocks round them (they were the only painted,
// gridded floors left next to the photo rock)
export const naturalTops = theme => naturalSurfaces(theme) || (!!theme && theme.surface === 'panel' && theme.base !== 'toy' && theme.base !== 'tech');

// Surface key -> colour
function surfaceColor(theme, s, i, j) {
  const chk = (i + j) % 2 === 0;
  switch (s) {
    case 'path': return chk ? theme.path : shade(theme.path, 0.96);
    case 'plaza': return chk ? theme.plaza : shade(theme.plaza, 0.95);
    case 'grass': return chk ? theme.grass : shade(theme.grass, 1.05);
    case 'team_a': return mix(theme.plaza, theme.teamA, 0.18);
    case 'team_b': return mix(theme.plaza, theme.teamB, 0.18);
    case 'metal': return chk ? shade(theme.metal, 1.35) : shade(theme.metal, 1.28);
    case 'water': return theme.waterDeep;
    case 'goo': return theme.waterDeep;
    case 'wall': return chk ? shade(theme.roof[0], 0.95) : shade(theme.roof[0], 0.9);
    // (2026-12-09, docs chapter 66) an island's shore
    case 'sand': return theme.sand || '#dcc796';
    default: return chk ? theme.ground : shade(theme.ground, 0.97);
  }
}

// Greedy merge of equal cells into rectangles: fewer boxes to draw and to collide with.
function mergeRects(map, keyOf) {
  const used = new Uint8Array(map.W * map.D);
  const rects = [];
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const k0 = map.idx(i, j);
    if (used[k0]) continue;
    const c = map.get(i, j);
    const key = keyOf(c, i, j);
    if (key === null) { used[k0] = 1; continue; }
    let w = 1;
    while (i + w < map.W && !used[map.idx(i + w, j)] && keyOf(map.get(i + w, j), i + w, j) === key) w++;
    let d = 1;
    outer: while (j + d < map.D) {
      for (let a = 0; a < w; a++) if (used[map.idx(i + a, j + d)] || keyOf(map.get(i + a, j + d), i + a, j + d) !== key) break outer;
      d++;
    }
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used[map.idx(i + a, j + b)] = 1;
    rects.push({ i, j, w, d, cell: c });
  }
  return rects;
}

// Terraces, water and walls from the tile map. baseY is the bottom of the island slab.
// (2026-12-07, docs chapter 62) `checker: false` (a town): no two-tone cells, so whole stretches of one height and surface
// are one box (a 300-500 m town had 27 000 ground boxes)
// (2026-12-10, docs chapter 71) `bedDrop` (a town or island): the drop to deep water is measured to its bed, not its
// surface: a 0.6 m road over the sea (surface 0, bed -1.6) had no parapet and the walker fell in (island seed 8)
export function emitTerrain(k, map, theme, { baseY = -3, capThickness = 0.3, wallColor, edgeTrim = true, checker = true, bedDrop = false } = {}) {
  const wallC = wallColor || theme.wallDark;
  const freeWater = k.mode === 'free' && !k.hazardousWater && !theme.hazardLiquid && liquidType({m:'water', c:theme.water, tx:theme.base === 'toy' ? 'toy' : theme.surface}) === 'water';
  const access = [];
  // A shallower swimming bed does not remove a road's existing fall protection.
  const bankDepths = new Map();
  if(freeWater) for(const c of map.cells) if(c?.s === 'water') bankDepths.set(c,c.depth || 0.8);
  const bankDrop = (land,water) => {
    const depth=bankDepths.get(water) ?? (water.depth || 0.8);
    const deep=bedDrop && ['water','goo'].includes(water.s) && !water.shallow;
    let drop=land.h-(deep ? water.h-depth : water.h);
    if(bedDrop && water.shallow && land.h-(water.h-depth)>0.6+1e-6 && drop<0.9) drop=0.9;
    return drop;
  };
  if (freeWater) {
    for (let j=0;j<map.D;j++) for(let i=0;i<map.W;i++) {
      const c=map.get(i,j);
      if(c?.s !== 'water') continue;
      c.waterKind='wade';
      const shore=[[1,0],[-1,0],[0,1],[0,-1]].filter(([di,dj])=>{const n=map.get(i+di,j+dj);return n && !['water','goo'].includes(n.s);});
      c.depth=c.shallow ? Math.min(c.depth || 0.55,0.55) : shore.length ? 0.7 : Math.max(1.6,c.depth || 0);
      // Access steps occupy water only; established roads and bridges stay in place.
      for(const [di,dj] of shore) {
        const n=map.get(i+di,j+dj);
        if(n.bld || n.h < c.h || n.h > c.h+2.5) continue;
        const curbSide=n.curb && (n.curb === 'x' ? di !== 0 : dj !== 0);
        if(bedDrop && edgeTrim && !n.noRail && !c.noRail && bankDrop(n,c)>=(curbSide ? 0.3 : 0.9)) continue;
        if((i+j)%3 && shore.length===1) continue;
        access.push({i,j,di,dj,water:c,bank:n});
      }
    }
  }
  const accessEdges = new Set(access.map(a=>`${a.i+a.di},${a.j+a.dj},${-a.di},${-a.dj}`));
  // checkerboard keys keep two-tone paving while still merging rows
  const rects = mergeRects(map, (c, i, j) => {
    if (!c) return null;
    const tone = !checker || c.s === 'water' || c.s === 'goo' || c.s === 'team_a' || c.s === 'team_b' ? 0 : ((Math.floor(i / 2) + Math.floor(j / 2)) % 2);
    // (2026-12-09, docs chapter 66: an island's shallow water off the sand is its own stretch, else it took the sea's depth)
    return `${c.h.toFixed(2)}|${c.s}|${tone}|${c.wall || ''}${c.shallow ? '|shallow' : ''}${c.waterKind ? `|${waterKind(c.waterKind)}|${c.depth || 0.8}` : ''}`;
  });
  for (const r of rects) {
    const x = map.ox + (r.i + r.w / 2) * CELL, z = map.oz + (r.j + r.d / 2) * CELL;
    const sx = r.w * CELL, sz = r.d * CELL;
    const { h, s } = r.cell;
    const tone = checker ? ((Math.floor(r.i / 2) + Math.floor(r.j / 2)) % 2) : 0;
    if (s === 'water' || s === 'goo') {
      const bed = h - (r.cell.depth || 0.8);
      const bottom = r.cell.waterKind === 'wade' ? Math.min(baseY,bed-0.3) : baseY;
      k.floor([x, (bottom + bed) / 2, z], [sx, bed - bottom, sz], shade(theme.waterDeep, 0.7));
      // goo is a duller liquid: a mirror-like surface showed the sun as a white blob in the factory pits
      const m = k.courseWater ? 'water' : s === 'goo' ? 'goo' : 'water', kind = k.courseWater ? 'fall' : waterKind(r.cell.waterKind);
      const color = k.courseWater ? '#36788b' : theme.water;
      const surface = k.box([x, h - 0.05, z], [sx, 0.1, sz], color, { m, shadow: false, waterKind: kind, shallow: r.cell.shallow || kind === 'wade' && r.cell.depth <= 0.95 });
      if (k.courseWater) surface.liquidType = 'water';
      k.hazard([x, h - 0.4, z], [sx, 1.2, sz], { liquidType: k.courseWater ? 'water' : liquidType({ m, c: theme.water, tx: theme.id === 'candy_land' ? 'candy' : theme.base === 'toy' ? 'toy' : theme.surface }), waterKind: kind, surfaceOffset:0.4 });
      if(kind === 'wade') k.hazards[k.hazards.length-1].bottomY = bed;
      continue;
    }
    const bodyTop = h - capThickness;
    // (2026-11-28, texture finish) in natural worlds the retaining walls are cut stone and bare floors are soil or
    // grass (render/geometry.js NATURE); paths, plazas and built floors keep their paving
    const nat = naturalSurfaces(theme);
    if (bodyTop - baseY > 0.05) k.box([x, (baseY + bodyTop) / 2, z], [sx, bodyTop - baseY, sz], r.cell.wall || wallC, nat ? { tx: 'wall' } : undefined);
    const top = surfaceColor(theme, s, r.i, r.j);
    const topTx = naturalTops(theme) && (s === 'grass' ? 'grass' : !s || s === 'ground' ? 'ground' : null);
    // natural floors drop the two-tone cell checker (it read as a grid); the texture's own drift varies them
    const plainTop = topTx ? surfaceColor(theme, s, 0, 0) : tone ? shade(top, 0.97) : top;
    k.box([x, h - capThickness / 2, z], [sx, capThickness, sz], plainTop, topTx ? { tx: topTx } : undefined);
    k.collider([x, (baseY + h) / 2, z], [sx, h - baseY, sz], true);
  }
  // shoreline: a broken foam line where water meets a bank, and slow bubbles on goo / lava
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (!c || (c.s !== 'water' && c.s !== 'goo')) continue;
    const x0 = map.cx(i), z0 = map.cz(j);
    const hsh = ((i * 73856093) ^ (j * 19349663)) >>> 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = map.get(i + di, j + dj);
      if (n && (n.s === 'water' || n.s === 'goo')) continue;
      const along = di === 0;
      const len = CELL * (0.55 + ((hsh >> (di + 2 * dj + 3)) & 3) * 0.12);
      k.box([x0 + di * (CELL / 2 - 0.22), c.h + 0.01, z0 + dj * (CELL / 2 - 0.22)], along ? [len, 0.05, 0.32] : [0.32, 0.05, len], c.s === 'goo' && !k.courseWater ? shade(theme.water, 1.35) : '#f2fbff', { m: 'foam', shadow: false, ...(k.courseWater ? {waterKind:'fall'} : c.s === 'water' ? {waterKind:waterKind(c.waterKind)} : {}) });
    }
    if (c.s === 'goo' && hsh % 5 === 0) {
      const r = 0.25 + (hsh % 7) * 0.06;
      k.part('dome', [x0 + ((hsh >> 4) % 10) / 10 - 0.5, c.h - 0.02, z0 + ((hsh >> 8) % 10) / 10 - 0.5], [r * 2, r, r * 2], shade(theme.water, 1.25), { m: 'foam', shadow: false });
    }
  }
  // coping stones on the top edge of every drop, and low parapets where the drop is deep
  if (edgeTrim) {
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
      const c = map.get(i, j);
      if (!c || c.s === 'water' || c.s === 'goo') continue;
      // (ch.55) in natural worlds the trims are cut stone (render/geometry.js NATURE.trim), not flat painted colour
      const trim = naturalSurfaces(theme) ? { tx: 'trim' } : undefined;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = map.get(i + di, j + dj);
        if (!n) continue; // island rim is dressed by the skirt
        if(accessEdges.has(`${i},${j},${di},${dj}`)) continue;
        // (2026-12-10, docs chapter 72) shallow water too: a 0.6 m road over 0.25 m water is 0.85 m down to its bed,
        // more than a step: it gets the parapet (recheck 11: walkers fell there on island seeds 17, 18, 19, 22, 34, 37)
        const drop = bankDrop(c,n);
        // (2026-12-08, docs chapter 65) a town's slope (low steps up a street) has a curb on its two sides from 0.3 m:
        // else its side was a face too high to step (0.77 m) beside one low enough (0.51 m), and walkers caught on it
        const curbSide = c.curb && (c.curb === 'x' ? di !== 0 : dj !== 0);
        if (drop < (curbSide ? 0.3 : 0.9)) continue;
        const ex = map.cx(i) + di * (CELL / 2 - 0.15), ez = map.cz(j) + dj * (CELL / 2 - 0.15);
        const along = di === 0;
        if (c.noRail || n.noRail) {
          k.box([ex, c.h + 0.05, ez], along ? [CELL, 0.12, 0.34] : [0.34, 0.12, CELL], theme.trim, trim);
          continue;
        }
        const ph = c.rail === 'high' ? 1.0 : 0.55;
        k.box([ex, c.h + ph / 2, ez], along ? [CELL + 0.02, ph, 0.3] : [0.3, ph, CELL + 0.02], c.railColor || shade(theme.trim, 0.95), trim);
        k.box([ex, c.h + ph + 0.04, ez], along ? [CELL + 0.06, 0.08, 0.4] : [0.4, 0.08, CELL + 0.06], shade(c.railColor || theme.trim, 1.1), trim);
        k.collider([ex, c.h + 0.6, ez], along ? [CELL, 1.2, 0.3] : [0.3, 1.2, CELL], false);
      }
    }
  }
  for(const a of access) {
    const {i,j,di,dj,water,bank}=a;
    const count=Math.max(1,Math.ceil((bank.h-(water.h-water.depth+0.5))/0.5));
    for(let s=0;s<count;s++) {
      const top=bank.h-0.45-s*0.5;
      const d=0.4+s*0.7;
      const x=map.cx(i)+di*(CELL/2-d),z=map.cz(j)+dj*(CELL/2-d);
      const bottom=water.h-water.depth;
      k.floor([x,(top+bottom)/2,z],di ? [0.76,Math.max(0.1,top-bottom),1.5] : [1.5,Math.max(0.1,top-bottom),0.76],theme.trim);
    }
  }
}

// The island's outer edge: rock cliffs (canyon), stacked stone with a tapering underside (floating),
// candy-striped blocks over clouds (toy) and so on.
// openRim (2026-11-18, assembled skeletons): no rim parapet on cells marked noRail (where jump stones leave an island)
// (2026-12-07, docs chapter 62) `lite` (a town): no mortar lines on the rim and the rock underside only near the rim (a
// 300-500 m town had 4 000 mortar lines and 1 100 rocks under ground nobody sees)
export function emitSkirt(k, map, theme, rng, { baseY = -3, style = theme.base, openRim = false, under = null, fitFloor = false, lite = false } = {}) {
  const edges = [];
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (!c) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!map.get(i + di, j + dj)) edges.push({ i, j, di, dj, h: c.h, cell: c });
  }
  const rockFor = () => rng.pick(theme.rock);
  for (const e of edges) {
    const x = map.cx(e.i) + e.di * CELL / 2, z = map.cz(e.j) + e.dj * CELL / 2;
    const along = e.di === 0;
    // a building standing on an edge cell: the island's rim is built to the building's height, as it was when the
    // building was a terrain block
    const top = e.cell.bldTop ?? (e.cell.s === 'water' ? e.h - 0.2 : e.h);
    if (style === 'toy') {
      const c = theme.rock[(e.i + e.j) % theme.rock.length];
      k.box([x + e.di * 0.4, (baseY + top) / 2, z + e.dj * 0.4], along ? [CELL, top - baseY, 0.8] : [0.8, top - baseY, CELL], c);
      if (!(openRim && e.cell.noRail)) {
        k.box([x + e.di * 0.5, top + 0.35, z + e.dj * 0.5], along ? [CELL - 0.3, 0.7, 0.6] : [0.6, 0.7, CELL - 0.3], shade(c, 1.12));
        k.collider([x + e.di * 0.5, top + 0.35, z + e.dj * 0.5], along ? [CELL, 0.7, 0.6] : [0.6, 0.7, CELL], false);
      }
      if ((e.i + e.j) % 3 === 0 && !(openRim && e.cell.noRail)) k.cyl([x + e.di * 0.55, top + 0.95, z + e.dj * 0.55], [0.35, 0.5, 0.35], theme.trim);
      // truss band below
      k.box([x + e.di * 0.85, baseY + 1.2, z + e.dj * 0.85], along ? [CELL, 0.25, 0.1] : [0.1, 0.25, CELL], shade(c, 0.7));
      continue;
    }
    if (style === 'canyon' || style === 'desert' || style === 'volcanic' || style === 'snow') {
      // the far sides (back and right, away from the overview camera) rise into canyon walls that frame
      // the stage; the near sides stay low so the play space is seen
      const far = e.dj < 0 || e.di > 0;
      const tall = rng.chance(far ? 0.85 : style === 'canyon' ? 0.45 : 0.3);
      const lift = far ? (style === 'canyon' ? rng.range(3.5, 8) : rng.range(2, 5)) : rng.range(0.6, 2.6);
      let rh = (top - baseY) + (tall ? lift : rng.range(-0.2, 0.6));
      // (openRim) where jump stones leave the island the rock stays below the floor (the draws above are kept, so
      // nothing after this edge changes)
      if (openRim && e.cell.noRail) rh = Math.min(rh, top - baseY - 0.3);
      const w = rng.range(2.2, 3.4), d = rng.range(1.6, 2.6);
      const high = tall && far && rh - (top - baseY) > 2.4;
      if (!high) k.at(x + e.di * 0.7, baseY, z + e.dj * 0.7, 0, kk => rockLump(kk, theme, rng, along ? w : d, rh, along ? d : w, { color: rockFor(), walk: false }));
      else {
        // a cliff: a wide base up to the floor, then two or three stepped strata that lean back outward
        const base = top - baseY + 0.4;
        k.at(x + e.di * 0.7, baseY, z + e.dj * 0.7, 0, kk => rockLump(kk, theme, rng, along ? w + 0.6 : d, base, along ? d : w + 0.6, { color: rockFor(), walk: false }));
        let y = baseY + base - 0.3, rest = rh - base + 0.3, out = 1.2, n = 0;
        while (rest > 0.8 && n < 3) {
          const hh = n === 2 ? rest : Math.min(rest, rng.range(1.6, 3.2));
          const ww = (along ? w : d) * rng.range(0.9, 1.25), dd = (along ? d : w) * rng.range(0.8, 1.05);
          k.at(x + e.di * out, y, z + e.dj * out, 0, kk => rockLump(kk, theme, rng, along ? ww : dd, hh, along ? dd : ww, { color: rockFor(), walk: false }));
          y += hh - 0.25; rest -= hh - 0.25; out += rng.range(0.25, 0.6); n++;
        }
      }
      if (tall && rng.chance(0.5)) k.at(x + e.di * 0.7 + rng.range(-0.5, 0.5), baseY + rh - 0.2, z + e.dj * 0.7, 0, kk => {
        kk.part('sphere', [0, 0.3, 0], [1.6, 0.8, 1.6], style === 'snow' ? '#f4f8fc' : rng.pick(theme.foliage), { m: 'leaf' });
      });
      continue;
    }
    // floating / jungle / tech: dressed stone wall on top, rough underside that tapers away
    const c = rockFor();
    k.box([x + e.di * 0.35, (baseY + top) / 2, z + e.dj * 0.35], along ? [CELL + 0.02, top - baseY, 0.7] : [0.7, top - baseY, CELL + 0.02], style === 'tech' ? theme.wall[1] : c);
    // coursed stone: darker mortar lines and a capstone lip read as built masonry from a distance
    if (!lite) for (let y = top - 0.9; y > baseY + 0.3; y -= 0.9) k.box([x + e.di * 0.71, y, z + e.dj * 0.71], along ? [CELL + 0.02, 0.07, 0.04] : [0.04, 0.07, CELL + 0.02], shade(style === 'tech' ? theme.wall[1] : c, 0.72), { shadow: false });
    // a low parapet along the rim keeps walkers on the island (and reads as a balustrade)
    if (e.cell.s !== 'water' && e.cell.s !== 'goo' && !(openRim && e.cell.noRail)) {
      k.box([x + e.di * 0.5, top + 0.25, z + e.dj * 0.5], along ? [CELL + 0.04, 0.5, 0.5] : [0.5, 0.5, CELL + 0.04], shade(style === 'tech' ? theme.wall[1] : c, 1.12));
      k.box([x + e.di * 0.5, top + 0.53, z + e.dj * 0.5], along ? [CELL + 0.08, 0.08, 0.62] : [0.62, 0.08, CELL + 0.08], shade(style === 'tech' ? theme.accent[0] : c, 1.25), style === 'tech' ? { m: 'glow' } : undefined);
      k.collider([x + e.di * 0.5, top + 0.6, z + e.dj * 0.5], along ? [CELL, 1.2, 0.5] : [0.5, 1.2, CELL], false);
    }
    if (style === 'tech') k.box([x + e.di * 0.72, top - 0.4, z + e.dj * 0.72], along ? [CELL, 0.12, 0.05] : [0.05, 0.12, CELL], theme.accent[0], { m: 'glow' });
    if (rng.chance(0.28) && style !== 'tech') k.box([x + e.di * 0.72, top - rng.range(0.5, 2), z + e.dj * 0.72], along ? [rng.range(0.6, 1.6), rng.range(0.8, 2.2), 0.12] : [0.12, rng.range(0.8, 2.2), rng.range(0.6, 1.6)], rng.pick(theme.foliage), { m: 'leaf' });
  }
  // (2026-11-22, docs chapter 46) `under`: the underside drawn below a rim of another style (an assembled field's walled
  // lot keeps its world's rock base); unset, the style's own as before
  const us = under || style;
  if (us === 'floating' || us === 'jungle' || us === 'tech' || us === 'toy') underside(k, map, theme, rng, baseY, us, lite);
  else canyonFloor(k, map, theme, baseY, fitFloor);
}

function underside(k, map, theme, rng, baseY, style, lite = false) {
  // rings of rock that shrink with depth give the "floating island" silhouette
  const cells = [];
  // (lite: only the cells within 8 m of the rim, the ones seen from outside)
  const nearRim = (i, j) => { for (let d = -4; d <= 4; d++) if (!map.get(i + d, j) || !map.get(i, j + d)) return true; return false; };
  for (let j = 0; j < map.D; j += 2) for (let i = 0; i < map.W; i += 2) if (map.get(i, j) && (!lite || nearRim(i, j))) cells.push([i, j]);
  const cx = map.ox + map.W * CELL / 2, cz = map.oz + map.D * CELL / 2;
  const maxR = Math.hypot(map.W, map.D) * CELL / 2;
  for (const [i, j] of cells) {
    const x = map.cx(i) + CELL / 2, z = map.cz(j) + CELL / 2;
    const r = Math.hypot(x - cx, z - cz) / maxR;
    const depth = (1 - r) * (style === 'toy' ? 3 : 9) + rng.range(0.5, 2.5);
    const c = style === 'toy' ? theme.rock[(i + j) % theme.rock.length] : rng.pick(theme.rock);
    if (style === 'toy') {
      k.box([x, baseY - depth / 2, z], [CELL * 2, depth, CELL * 2], shade(c, 0.85), { shadow: false });
      continue;
    }
    k.part('rock', [x, baseY - depth / 2 + 0.3, z], [CELL * 2.3, depth, CELL * 2.3], shade(c, 0.88), { m: 'rock', ry: rng.range(0, 3), shadow: false });
  }
  if (style === 'toy') {
    for (let n = 0; n < 9; n++) {
      const a = n / 9 * Math.PI * 2;
      const rx = Math.cos(a) * (map.W * CELL / 2 + rng.range(-2, 6)), rz = Math.sin(a) * (map.D * CELL / 2 + rng.range(-2, 6));
      for (let p = 0; p < 4; p++) k.part('sphere', [cx + rx + rng.range(-3, 3), baseY - 4 + rng.range(-1, 1.5), cz + rz + rng.range(-3, 3)], [rng.range(4, 7), rng.range(2, 3.4), rng.range(4, 7)], '#ffffff', { m: 'cloud', shadow: false });
    }
  }
}

function canyonFloor(k, map, theme, baseY, fit = false) {
  let x0 = map.ox, z0 = map.oz, x1 = map.ox + map.W * CELL, z1 = map.oz + map.D * CELL;
  // (2026-11-26, docs chapter 50) `fit`: the base only under the cells in use and 4 m round them (an assembled course
  // uses a part of its lattice: the whole rectangle drew a large dark empty base beside a climb)
  if (fit) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) if (map.get(i, j)) { a = Math.min(a, map.cx(i)); b = Math.min(b, map.cz(j)); c = Math.max(c, map.cx(i) + CELL); d = Math.max(d, map.cz(j) + CELL); }
    if (Number.isFinite(a)) { x0 = Math.max(x0, a - 4); z0 = Math.max(z0, b - 4); x1 = Math.min(x1, c + 4); z1 = Math.min(z1, d + 4); }
  }
  const w = x1 - x0, d = z1 - z0;
  // a thick layered-rock base, so the island reads as a cut block of canyon rather than a thin slab
  k.box([x0 + w / 2, baseY - 3, z0 + d / 2], [w + 2, 6, d + 2], shade(theme.rock[1] || theme.rock[0], 0.95), { shadow: false, tx: 'layered' });
}
