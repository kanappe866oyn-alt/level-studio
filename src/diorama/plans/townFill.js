// Filling a free-mode town the way the canal town is filled (plans/free.js): houses as one piece each, stalls and
// small props on the open floor. Shared by the hill town, the lake town and the old town.
//
// A lot is usable only when every point of the footprint (plus a margin):
//   - stands on dry ground of the expected height, not on a stair/bridge opening (noRail) or next to one,
//   - is away from everything already built (read from the stage's pieces: any part at least 0.3 m tall),
//   - is away from the places the checks and the story need (keep: [x, z, r]),
//   - is out of the kept views (from the entrance to the landmark), and
//   - keeps a 1.5 m alley to every other house placed here, so no district is walled off.
import { building, banner, marketStall, planter, bench, crate, barrel, tree, lamp, coin } from '../kit.js';

const LIQUID = new Set(['water', 'goo', 'falls', 'foam', 'cloud', 'glow']);

export function createTown(stage, map, { keep = [], views = [], allow = null } = {}) {
  // footprints already standing (generated before this call), padded a little
  const built = [];
  for (const piece of stage.pieces) {
    if (piece.kind === 'terrain' || piece.kind === 'backdrop' || piece.kind === 'scenery') continue;
    for (const p of piece.parts) {
      if (LIQUID.has(p.m) || p.s[1] < 0.3) continue;
      const a = p.r?.[1] || 0, hx = (Math.abs(p.s[0] * Math.cos(a)) + Math.abs(p.s[2] * Math.sin(a))) / 2, hz = (Math.abs(p.s[0] * Math.sin(a)) + Math.abs(p.s[2] * Math.cos(a))) / 2;
      built.push({ x: p.p[0], z: p.p[2], hw: hx + 0.6, hd: hz + 0.6 });
    }
    for (const m of piece.markers) keep.push([m.p[0], m.p[2], 4]);
  }
  const inView = (px, pz) => views.some(v => {
    const dx = v.bx - v.ax, dz = v.bz - v.az;
    const t = ((px - v.ax) * dx + (pz - v.az) * dz) / (dx * dx + dz * dz);
    return t > -0.05 && t < (v.t ?? 0.5) && Math.hypot(px - v.ax - t * dx, pz - v.az - t * dz) < (v.r ?? 2.4);
  });
  // a cell next to a stair or bridge opening counts as an opening too (the landing needs room)
  const nearOpening = (px, pz) => {
    const i = map.ci(px), j = map.cj(pz);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const c = map.get(i + di, j + dj); if (c?.noRail) return true; }
    return false;
  };
  const houses = [], taken = [];
  const fits = (x, z, w, d, ry, h, { margin = 0.5, next = null } = {}) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const nu = Math.ceil(w + 2 * margin), nv = Math.ceil(d + 2 * margin);
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
      const u = -w / 2 - margin + a * (w + 2 * margin) / nu, v = -d / 2 - margin + b * (d + 2 * margin) / nv;
      const px = x + u * c + v * s, pz = z - u * s + v * c;
      const cell = map.get(map.ci(px), map.cj(pz));
      if (!cell || Math.abs(cell.h - h) > 0.01 || cell.s === 'water' || cell.s === 'goo' || nearOpening(px, pz)) return false;
      if (allow && !allow(px, pz, cell)) return false;
      if (keep.some(([kx, kz, r]) => Math.hypot(px - kx, pz - kz) < r)) return false;
      if (inView(px, pz)) return false;
      if (built.some(t => Math.abs(px - t.x) < t.hw && Math.abs(pz - t.z) < t.hd)) return false;
      if (taken.some(t => t === next ? Math.abs(u) <= w / 2 && Math.abs(v) <= d / 2 && Math.abs(px - t.x) < t.hw - 1.05 && Math.abs(pz - t.z) < t.hd - 1.05 : Math.abs(px - t.x) < t.hw && Math.abs(pz - t.z) < t.hd)) return false;
    }
    return true;
  };
  const claim = (x, z, w, d, ry, pad = 1) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); const t = { x, z, hw: (w * c + d * s) / 2 + pad, hd: (w * s + d * c) / 2 + pad }; taken.push(t); return t; };
  const rowRng = stage.streamFor('街の家並み');
  const town = {
    houses, fits, claim, rng: rowRng,
    add(x, z, w, d, ry, h, floors, row) { houses.push({ x, z, ry, w, d, h, floors, row }); return claim(x, z, w, d, ry); },
    // houses along a straight line from (ax, az) to (bx, bz), each facing `face` (+1: to the left of the line's
    // direction, -1: to the right), set back `off` m from the line; up to three wall to wall, then an alley
    row(ax, az, bx, bz, { h = 0, off = 3, face = 1, max = 99, floors = [2, 2, 3], depth = [4.4, 5], row = 'row' } = {}) {
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
      const nx = -uz * face, nz = ux * face; // from the line towards where the houses stand
      const ry = Math.atan2(-nx, -nz); // front (+z local) towards the line
      let n = 0;
      for (let t = 0, prev = null, run = 0; t < len && n < max;) {
        const w = rowRng.pick([3.8, 4.4, 5]), d = rowRng.pick(depth);
        if (t + w > len) break;
        const x = ax + ux * (t + w / 2) + nx * (off + d / 2), z = az + uz * (t + w / 2) + nz * (off + d / 2);
        if (fits(x, z, w, d, ry, h, { next: prev })) { prev = town.add(x, z, w, d, ry, h, rowRng.pick(floors), row); n++; run++; if (run % 3 === 0) prev = null; t += w + (prev ? 0.05 : 1.6); } else { prev = null; run = 0; t += 1; }
      }
      return n;
    },
    // houses on a ring round (cx, cz) at radius r (front towards the centre), from angle a0 to a1
    ring(cx, cz, r, { h = 0, a0 = 0, a1 = Math.PI * 2, max = 99, floors = [2, 3], depth = 4.6, row = 'ring' } = {}) {
      let n = 0;
      for (let a = a0; a < a1 && n < max;) {
        const w = rowRng.pick([3.8, 4.4]), rr = r + depth / 2;
        const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, ry = Math.atan2(cx - x, cz - z);
        if (fits(x, z, w, depth, ry, h)) { town.add(x, z, w, depth, ry, h, rowRng.pick(floors), row); n++; a += (w + 1.6) / r; } else a += 0.9 / r;
      }
      return n;
    },
    // fill an area (scanned every metre) with houses facing `face(x, z)` (an angle), up to `max`
    fill(x0, z0, x1, z1, { h = 0, max = 99, face, floors = [2, 3], row = 'fill' } = {}) {
      let n = 0;
      for (let z = z0; z <= z1 && n < max; z += 1) for (let x = x0; x <= x1 && n < max; x += 1) {
        const w = rowRng.pick([3.8, 4.4]), d = 4.4;
        const ry = Math.round(face(x, z) / (Math.PI / 2)) * (Math.PI / 2);
        if (fits(x, z, w, d, ry, h)) { town.add(x, z, w, d, ry, h, rowRng.pick(floors), row); n++; }
      }
      return n;
    },
  };
  return town;
}

// For courses: a spot is safe for props only when nothing within `r` m is higher than it or is a pit, so no crate
// or bench can become a step up onto a section (or a deck) it would skip.
export function safeFloor(map, r = 4) {
  const n = Math.ceil(r / 2);
  return (px, pz, cell) => {
    const i = map.ci(px), j = map.cj(pz);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const c = map.get(i + di, j + dj);
      if (c && (c.h > cell.h + 0.01 || c.s === 'goo' || c.s === 'water')) return false;
    }
    return true;
  };
}

// one piece per house ('街の家1'...), each drawing from its own random stream
export function emitHouses(stage, town, { prefix = '街の家', walls } = {}) {
  const theme = stage.theme, { rng } = stage;
  const cols = walls || town.rng.shuffle(theme.wall);
  town.houses.forEach((h, i) => {
    stage.piece(`${prefix}${i + 1}`, 'building', k => {
      k.at(h.x, h.h, h.z, h.ry, kk => {
        building(kk, theme, rng, { w: h.w, d: h.d, floors: h.floors, awning: rng.chance(0.5), wall: cols[i % cols.length] });
        if (rng.chance(0.5)) kk.at(0, 3.4, h.d / 2 + 0.06, 0, k3 => banner(k3, rng.pick(theme.accent), 1.4));
        if (h.floors >= 2 && rng.chance(0.6)) for (const sx of [-1, 1]) {
          kk.box([sx * h.w * 0.25, 3.55, h.d / 2 + 0.25], [1.1, 0.25, 0.4], theme.wood);
          kk.part('sphere', [sx * h.w * 0.25, 3.75, h.d / 2 + 0.3], [0.9, 0.35, 0.4], rng.pick(theme.flowers), { m: 'leaf' });
        }
      });
    }, { label: `${prefix}${i + 1}` });
  });
}

// Small things on the open floor that is left: stalls, planters, benches, crates and barrels, trees. Spots are
// tried in a shuffled 2 m grid over [x0..x1] x [z0..z1] at height h; each needs `gap` m of clear floor round it.
export function scatterProps(stage, town, name, { x0, z0, x1, z1, h = 0, max = 12, gap = 3.2, kinds = ['stall', 'planter', 'bench', 'crates', 'tree'], face = null } = {}) {
  const theme = stage.theme;
  const spots = [];
  for (let z = z0; z <= z1; z += 2) for (let x = x0; x <= x1; x += 2) spots.push([x, z]);
  const order = town.rng.shuffle(spots);
  const placed = [];
  stage.piece(name, 'dressing', k => {
    const { rng } = stage;
    for (const [x, z] of order) {
      if (placed.length >= max) break;
      const kind = kinds[placed.length % kinds.length];
      const size = kind === 'stall' ? [2.4, 1.9] : kind === 'tree' ? [1.6, 1.6] : kind === 'coins' ? [4.4, 1] : [1.8, 1.2];
      const ry = face ? face(x, z) : 0;
      if (!town.fits(x, z, size[0], size[1], ry, h, { margin: gap / 2 })) continue;
      town.claim(x, z, size[0], size[1], ry, 0.6);
      placed.push([x, z]);
      k.at(x, h, z, ry, kk => {
        if (kind === 'stall') marketStall(kk, theme, rng);
        else if (kind === 'planter') planter(kk, theme, rng, 1.8, 0.9);
        else if (kind === 'bench') { bench(kk, theme); kk.at(1.6, 0, 0, 0, k3 => lamp(k3, theme)); }
        else if (kind === 'crates') { crate(kk, theme, rng, 0.9); kk.at(1.1, 0, -0.3, 0.3, k3 => barrel(k3, theme, rng)); }
        else if (kind === 'blocks') [[-0.35, 0.3], [0.35, 0.3], [0, 0.9]].forEach(([bx, by], b) => kk.solid([bx, by, 0], [0.6, 0.6, 0.6], theme.accent[(placed.length + b) % theme.accent.length]));
        else if (kind === 'coins') for (let c = -1.5; c <= 1.5; c += 1) kk.at(c, 1.1, 0, 0, k3 => coin(k3));
        else tree(kk, theme, rng, theme.tree, 0.9);
      });
    }
  }, { label: name });
  return placed.length;
}
