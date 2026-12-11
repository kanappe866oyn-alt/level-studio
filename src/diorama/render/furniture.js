// (2026-12-01, docs chapter 59) Indoor furniture drawn with the details furniture has. The indoor types build each piece
// as a solid block (plans/fpsMore.js furnish, kitMore.js); here, when a stage is drawn, the block is replaced by draw-only
// parts inside the same box: a top and legs for tables and desks (and a drawer pedestal for a desk), a frame with sides,
// back, top and plinth for open shelves and bookcases (and a few things on the shelves), panelled doors with knobs for a
// wardrobe, drawer fronts for a chest, vents for a locker, a frame with legs, head- and footboard for a bed, cushions,
// arms and feet for a sofa, cupboard doors for a kitchen counter, legs for a stool. The collider stays the block's box.
// Pieces are recognised by their exact sizes (furnish's numbers) and level placement; anything else is left as it is.
// ?furniture=0 draws them as before. Pure data (no three.js): render/details.js calls expandFurniture.
const search = typeof location !== 'undefined' ? location.search : '';
export const FURNITURE_LOOK = { v: /[?&]furniture=0\b/.test(search) || /[?&]finish=(old|ch55|ch56|ch57|ch58)\b/.test(search) ? 0 : 1 };

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
export const shadeHex = (h, k) => (/^#[0-9a-f]{6}$/i.test(h || '') ? hex(rgb(h).map(v => v * k)) : h);
const near = (a, b, e = 0.012) => Math.abs(a - b) < e;
function woodish(h) {
  if (!/^#[0-9a-f]{6}$/i.test(h || '')) return false;
  const [r, g, b] = rgb(h), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === r && mx - mn > 0.08 && mx < 0.8;
}
const DEPTHS = [0.6, 0.8];
const isD = (v, k = 1) => DEPTHS.some(d => near(v, d * k));

// which furniture piece a part is (null: not one)
export function furnitureRole(part, floor = 0) {
  if (!FURNITURE_LOOK.v || part?.g !== 'box' || !part.s || part.m || part.a !== undefined) return null;
  const r = part.r || [0, 0, 0];
  if (!near(r[0], 0, 0.02) || !near(r[2], 0, 0.02)) return null;
  // stood on the floor: its bottom at the floor of its piece (`floor`: a piece's parts are kept relative to the piece's
  // centre, so the floor is the lowest bottom of the piece's parts, render/details.js withDetails)
  const [sx, sy, sz] = part.s, bottom = part.p[1] - sy / 2;
  if (Math.abs(bottom - floor) > 0.02) return null;
  const wood = woodish(part.c);
  if (near(sx, 1.6) && near(sy, 0.8) && isD(sz)) return 'desk';
  if ((near(sx, 1.8) && near(sy, 0.76) && isD(sz)) || (near(sx, 3.2) && near(sy, 0.76) && near(sz, 1.2)) || (near(sx, 2.4) && near(sy, 0.76) && near(sz, 0.9)) || (near(sx, 2.1) && near(sy, 0.74) && near(sz, 0.95))) return 'table';
  if (near(sx, 1.8) && near(sy, 2.0) && isD(sz, 0.7)) return 'shelf';
  if (near(sx, 1.8) && near(sy, 2.1) && isD(sz, 0.7)) return 'bookcase';
  if (near(sx, 1.3) && near(sy, 2.2) && isD(sz, 0.75)) return 'wardrobe';
  if (near(sx, 1.6) && near(sy, 1.3) && isD(sz, 0.75)) return 'chest';
  if (near(sx, 1.4) && near(sy, 1.9) && isD(sz, 0.7)) return 'locker';
  if (near(sx, 1.9) && near(sy, 0.6) && isD(sz)) return wood ? 'bed' : 'sofa';
  if (near(sx, 1.8) && near(sy, 0.9) && isD(sz) && !wood) return 'counter';
  if (near(sx, 0.45) && near(sy, 0.48) && near(sz, 0.45)) return 'stool';
  return null;
}

// a draw-only box offset by `local` in the piece's own turn (ry only: furniture stands level)
function sub(part, local, s, extra = {}) {
  const ry = part.r?.[1] || 0, c = Math.cos(ry), sn = Math.sin(ry);
  const [lx, ly, lz] = local;
  // (no chamfered edges: on these small pieces they cost 3-4 times the vertices and are not seen)
  const out = { g: 'box', p: [part.p[0] + lx * c + lz * sn, part.p[1] + ly, part.p[2] - lx * sn + lz * c], s, r: [0, ry, 0], c: part.c, bevel: 0, _detail: true };
  if (part.tx) out.tx = part.tx;
  return Object.assign(out, extra);
}
// a small knob on the front (+z): a 4 cm brass box (a round one cost 96 vertices; there are hundreds in a house)
const knob = (part, x, y, z) => sub(part, [x, y, z], [0.045, 0.035, 0.035], { c: '#b89a5a', m: 'metal' });
// a tiny deterministic hash from the part's place (for the things on shelves)
const hash = (p, k) => { const s = Math.sin(p[0] * 12.9898 + p[2] * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
// (three colours: each colour is a material of its own, and a house has hundreds of these)
const ITEMS = ['#b5452e', '#2e6fb5', '#e8e2d4'];

// legs at the four corners (inset), height h, square side w
function legs(part, out, h, w, inset = 0.06) {
  const [sx, , sz] = part.s, y0 = -part.s[1] / 2;
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) out.push(sub(part, [ix * (sx / 2 - inset - w / 2), y0 + h / 2, iz * (sz / 2 - inset - w / 2)], [w, h, w]));
}

// the draw-only parts that stand for a furniture block (all inside its box)
export function expandFurniture(part, role = furnitureRole(part)) {
  if (!role) return null;
  const [sx, sy, sz] = part.s, y0 = -sy / 2, out = [], dark = shadeHex(part.c, 0.72);
  if (role === 'desk' || role === 'table') {
    const top = 0.05;
    out.push(sub(part, [0, sy / 2 - top / 2, 0], [sx, top, sz]));
    // an apron under the top on all four sides, legs to the floor
    out.push(sub(part, [0, sy / 2 - top - 0.05, 0], [sx - 0.14, 0.1, sz - 0.14], { c: dark }));
    legs(part, out, sy - top, 0.07);
    if (role === 'desk') {
      // a drawer pedestal on the right, drawer fronts and knobs on the front (+z)
      const pw = Math.min(0.5, sx * 0.32), px = sx / 2 - pw / 2 - 0.04, ph = sy - top;
      out.push(sub(part, [px, y0 + ph / 2, -0.02], [pw, ph, sz - 0.1]));
      for (let i = 0; i < 3; i++) { const y = y0 + ph * (i + 0.5) / 3; out.push(sub(part, [px, y, sz / 2 - 0.06], [pw - 0.06, ph / 3 - 0.05, 0.02], { c: part.c })); out.push(knob(part, px, y, sz / 2 - 0.04)); }
    }
    return out;
  }
  if (role === 'shelf' || role === 'bookcase') {
    const t = 0.05;
    for (const s of [-1, 1]) out.push(sub(part, [s * (sx / 2 - t / 2), 0, 0], [t, sy, sz]));
    out.push(sub(part, [0, sy / 2 - t / 2, 0], [sx, t, sz]));
    out.push(sub(part, [0, y0 + 0.05, 0.01], [sx - 2 * t, 0.1, sz - 0.02], { c: dark }));
    out.push(sub(part, [0, 0, -sz / 2 + 0.015], [sx - 2 * t, sy - 0.02, 0.03], { c: dark }));
    if (role === 'shelf') {
      // a few things on the bottom and the boards at 0.6 and 1.2 m (under the next board; the top one is too close to the top)
      for (const [k, yb] of [0.1, 0.6, 1.2].entries()) {
        const n = 1 + Math.floor(hash(part.p, k) * 2);
        for (let i = 0; i < n; i++) {
          const w = 0.16 + hash(part.p, k * 7 + i) * 0.2, h = Math.min(0.42, 0.12 + hash(part.p, k * 11 + i) * 0.3);
          const x = -sx / 2 + 0.2 + (i + 0.5) * (sx - 0.4) / n + (hash(part.p, k * 13 + i) - 0.5) * 0.2;
          out.push(sub(part, [x, y0 + yb + 0.025 + h / 2, 0], [w, h, Math.min(0.28, sz * 0.6)], { c: ITEMS[Math.floor(hash(part.p, k * 17 + i) * ITEMS.length)] }));
        }
      }
    }
    return out;
  }
  if (role === 'wardrobe') {
    out.push(sub(part, [0, 0.04, -0.02], [sx, sy - 0.08, sz - 0.04]));
    out.push(sub(part, [0, y0 + 0.04, 0], [sx, 0.08, sz], { c: dark }));
    // two doors with a raised panel each, knobs near the middle
    for (const s of [-1, 1]) {
      const dw = sx / 2 - 0.04, x = s * (sx / 4);
      out.push(sub(part, [x, 0.06, sz / 2 - 0.01], [dw - 0.02, sy - 0.24, 0.02], { c: part.c }));
      out.push(sub(part, [x, 0.06, sz / 2 + 0.005], [dw - 0.22, sy - 0.6, 0.015], { c: dark }));
      out.push(knob(part, s * 0.08, 0.1, sz / 2 + 0.02));
    }
    return out;
  }
  if (role === 'chest') {
    out.push(sub(part, [0, 0.03, -0.02], [sx, sy - 0.06, sz - 0.04]));
    out.push(sub(part, [0, y0 + 0.03, 0], [sx - 0.06, 0.06, sz - 0.06], { c: dark }));
    out.push(sub(part, [0, sy / 2 - 0.02, 0], [sx + 0, 0.04, sz], { c: dark }));
    // three drawer fronts, one per row (the piece's own handles stay on them)
    for (let i = 0; i < 3; i++) out.push(sub(part, [0, -sy / 2 + 0.25 + i * 0.4, sz / 2 - 0.01], [sx - 0.08, 0.34, 0.02], { c: part.c }));
    return out;
  }
  if (role === 'locker') {
    out.push({ ...part, bevel: 0, _detail: true });
    // vents at the top of both doors, a plinth
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) out.push(sub(part, [s * sx / 4, sy / 2 - 0.2 - i * 0.08, sz / 2 + 0.005], [sx / 2 - 0.2, 0.03, 0.012], { c: dark }));
    out.push(sub(part, [0, y0 + 0.04, 0], [sx, 0.08, sz], { c: dark }));
    return out;
  }
  if (role === 'bed') {
    // a frame on legs, a headboard at -x and a lower footboard at +x (the mattress and pillow are the piece's own)
    out.push(sub(part, [0, 0.06, 0], [sx - 0.1, sy - 0.32, sz - 0.04]));
    legs(part, out, 0.16, 0.07, 0.03);
    out.push(sub(part, [-sx / 2 + 0.04, 0.12, 0], [0.08, sy + 0.24, sz], { c: dark }));
    out.push(sub(part, [sx / 2 - 0.04, 0, 0], [0.08, sy, sz], { c: dark }));
    return out;
  }
  if (role === 'sofa') {
    // a base, three seat cushions, an arm at each end, short dark feet
    out.push(sub(part, [0, y0 + 0.08 + 0.13, 0], [sx, 0.26, sz]));
    for (let i = 0; i < 3; i++) out.push(sub(part, [-sx / 2 + 0.18 + (i + 0.5) * (sx - 0.36) / 3, y0 + 0.34 + 0.1, 0.03], [(sx - 0.36) / 3 - 0.03, 0.2, sz - 0.08], { c: part.c }));
    for (const s of [-1, 1]) out.push(sub(part, [s * (sx / 2 - 0.09), 0.04, 0], [0.18, sy - 0.08, sz], { c: dark }));
    legs({ ...part, c: '#3a2c22' }, out, 0.08, 0.06, 0.04);
    for (const q of out.slice(-4)) q.c = '#3a2c22';
    return out;
  }
  if (role === 'counter') {
    out.push(sub(part, [0, 0.05, -0.02], [sx, sy - 0.1, sz - 0.04]));
    out.push(sub(part, [0, y0 + 0.05, -0.04], [sx, 0.1, sz - 0.1], { c: dark }));
    for (let i = 0; i < 3; i++) {
      const x = -sx / 2 + (i + 0.5) * sx / 3;
      out.push(sub(part, [x, 0.05, sz / 2 - 0.01], [sx / 3 - 0.05, sy - 0.22, 0.02], { c: part.c }));
      out.push(sub(part, [x, sy / 2 - 0.14, sz / 2 + 0.01], [0.22, 0.025, 0.02], { c: '#9a9ea4', m: 'metal' }));
    }
    return out;
  }
  if (role === 'stool') {
    out.push(sub(part, [0, sy / 2 - 0.03, 0], [sx, 0.06, sz]));
    legs(part, out, sy - 0.06, 0.05, 0.03);
    return out;
  }
  return null;
}
