// (2026-11-29, docs chapter 56) Own-made surface pictures for the finish of every surface: plain functions that return
// RGBA pixels (a tile that repeats without seams) and a matching normal map, so they can be tested in Node and drawn
// to a canvas in the browser. Nothing is downloaded. The colour pictures are near white (about 0.9): the part's own
// colour is multiplied over them, so every world keeps its palette.
//   metal   brushed / painted metal grain for posts, rails and machine parts (natural and town worlds)
//   lava    dark crust plates with glowing cracks (warm liquids outside the candy and toy worlds)
//   candy*  glaze with sugar sparkle, icing with sprinkles, wafer grid, chocolate segments, piped cream
//   toy*    glossy plastic with moulding marks, studded block tops, painted wood (the wood is a photo grain over it)
//   tech*   painted metal plates with rivets and worn edges, clean hull panels with seams and vents
const TAU = Math.PI * 2;
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
// tileable value noise on a g x g wrapping grid
function noise(rnd, g) {
  const v = Array.from({ length: g * g }, () => rnd());
  return (u, w) => {
    const x = u * g, y = w * g, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const at = (i, j) => v[((j % g + g) % g) * g + ((i % g + g) % g)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
}
export function normalFromHeight(hgt, size, strength) {
  const nrm = new Uint8ClampedArray(size * size * 4);
  const h = (x, y) => hgt[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    nrm[i] = Math.round((-dx / l * 0.5 + 0.5) * 255); nrm[i + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); nrm[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); nrm[i + 3] = 255;
  }
  return nrm;
}
// a picture from a function (u, v) -> [tone 0..1, height 0..1, optional [r, g, b] 0..1 that replaces the part colour]
function paint(size, seed, fn, strength = 1.5) {
  const rnd = rand(seed);
  const ctx = { rnd, n4: noise(rnd, 4), n8: noise(rnd, 8), n16: noise(rnd, 16), n32: noise(rnd, 32), n64: noise(rnd, 64) };
  const prep = fn.prep ? fn.prep(ctx) : null;
  const col = new Uint8ClampedArray(size * size * 4), hgt = new Float32Array(size * size);
  let override = false;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [t, hh, rgb] = fn((x + 0.5) / size, (y + 0.5) / size, ctx, prep);
    const i = y * size + x;
    hgt[i] = hh;
    const c = rgb || [t, t, t];
    for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round(Math.max(0, Math.min(1, c[k])) * 255);
    // half alpha marks a pixel whose colour replaces the part colour (a canvas keeps colours premultiplied, so a zero
    // alpha would lose them)
    col[i * 4 + 3] = rgb ? 128 : 255;
    if (rgb) override = true;
  }
  return { col, nrm: normalFromHeight(hgt, size, strength), size, override };
}
// wrapped distance on the unit tile
const wrapD = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };
// nearest and second nearest of tileable random points (cellular pattern)
function cells(pts, u, v) {
  let f1 = 9, f2 = 9, id = 0;
  for (let k = 0; k < pts.length; k++) {
    const d = Math.hypot(wrapD(u, pts[k][0]), wrapD(v, pts[k][1]));
    if (d < f1) { f2 = f1; f1 = d; id = k; } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- natural and town worlds -------------------------------------------------------------------------------------
export const metalPixels = (size = 256) => paint(size, 31337, (u, v, c) => {
  // brushing along u: each row has its own slight tone, plus a few short scratches
  const row = c.n64(0.37, v) * 0.6 + c.n16(u * 0.1, v * 8) * 0.4;
  let t = 0.9 + (row - 0.5) * 0.09 + (c.n32(u, v) - 0.5) * 0.04;
  const sc = c.n64(u * 3 % 1, v) > 0.83 && Math.abs(Math.sin((u * 7 + v * 13) * TAU)) < 0.04;
  if (sc) t += 0.06;
  return [t, row * 0.2 + (sc ? -0.15 : 0)];
}, 0.8);

export const lavaPixels = (size = 256) => paint(size, 4242, Object.assign((u, v, c, pts) => {
  // crust plates (dark, slightly raised) split by bright glowing cracks that widen where plates meet three ways
  const wu = u + (c.n8(u, v) - 0.5) * 0.04, wv = v + (c.n8(v, u) - 0.5) * 0.04;
  const [f1, f2] = cells(pts, ((wu % 1) + 1) % 1, ((wv % 1) + 1) % 1);
  const edge = f2 - f1;
  const crack = 1 - smooth(0.003, 0.012 + c.n16(u, v) * 0.012, edge);
  const crust = 0.22 + c.n32(u, v) * 0.12 + c.n64(u, v) * 0.06;
  const t = crust * (1 - crack) + crack * 1.0;
  return [t, (1 - crack) * (0.6 + c.n16(u, v) * 0.4)];
}, { prep: c => Array.from({ length: 22 }, () => [c.rnd(), c.rnd()]) }), 2.4);

// ---- candy -------------------------------------------------------------------------------------------------------
export const candyGlazePixels = (size = 256) => paint(size, 777, (u, v, c) => {
  // poured sugar glaze over 2 x 2 rounded candy tiles (soft grooves keep the scale on big floors), soft swells, a few
  // sparkling sugar crystals
  const fu = (u * 2) % 1, fv = (v * 2) % 1, e = Math.min(fu, 1 - fu, fv, 1 - fv);
  const pillow = smooth(0.0, 0.07, e);
  const swell = c.n4(u, v) * 0.6 + c.n8(u, v) * 0.4;
  let t = (0.8 + 0.15 * pillow) + (swell - 0.5) * 0.05;
  const sparkle = c.n64(u, v) > 0.8 && c.n32(v, u) > 0.72;
  if (sparkle) t = 1;
  return [t, pillow * 0.8 + swell * 0.2 + (sparkle ? 0.12 : 0)];
}, 1.6);

const SPRINKLES = [[1, 0.45, 0.62], [1, 0.86, 0.3], [0.52, 0.86, 0.72], [0.45, 0.68, 1], [1, 1, 1], [0.45, 0.28, 0.18]];
export const candySprinklePixels = (size = 256) => paint(size, 9191, Object.assign((u, v, c, sp) => {
  // white-ish icing (tinted by the part) with coloured sprinkles that keep their own colours
  let t = 0.95 + (c.n8(u, v) - 0.5) * 0.05, h = c.n8(u, v) * 0.3;
  for (const s of sp) {
    const du = ((u - s.u + 1.5) % 1) - 0.5, dv = ((v - s.v + 1.5) % 1) - 0.5;
    const a = du * s.cos + dv * s.sin, b = -du * s.sin + dv * s.cos;
    const d = Math.hypot(Math.max(0, Math.abs(a) - 0.016), b);
    if (d < 0.007) { const k = 1 - d / 0.007 * 0.35; return [t, h + 0.5, s.c.map(x => x * k)]; }
  }
  return [t, h];
}, { prep: c => Array.from({ length: 150 }, () => { const a = c.rnd() * Math.PI; return { u: c.rnd(), v: c.rnd(), cos: Math.cos(a), sin: Math.sin(a), c: SPRINKLES[Math.floor(c.rnd() * SPRINKLES.length)] }; }) }), 2);

export const candyWaferPixels = (size = 256) => paint(size, 5151, (u, v, c) => {
  // wafer: a grid of raised squares with sunken lines, light toasted grain
  const n = 8, fu = (u * n) % 1, fv = (v * n) % 1;
  const e = Math.min(fu, 1 - fu, fv, 1 - fv);
  const hh = smooth(0.04, 0.16, e);
  const t = (0.8 + 0.16 * hh) * (1 + (c.n64(u, v) - 0.5) * 0.08);
  return [t, hh * 0.8 + c.n64(u, v) * 0.1];
}, 2.2);

export const candyChocolatePixels = (size = 256) => paint(size, 2626, (u, v, c) => {
  // chocolate bar: 2 x 2 segments with bevelled edges and a soft sheen
  const fu = (u * 2) % 1, fv = (v * 2) % 1;
  const e = Math.min(fu, 1 - fu, fv, 1 - fv);
  const bevel = smooth(0.02, 0.1, e);
  const t = e < 0.02 ? 0.6 : 0.78 + 0.2 * bevel + (c.n16(u, v) - 0.5) * 0.03;
  return [t, bevel];
}, 2.6);

export const candyCreamPixels = (size = 256) => paint(size, 8484, (u, v, c) => {
  // piped cream: rows of rounded ridges that wander a little
  const w = v * 6 + (c.n4(u, v) - 0.5) * 0.8 + Math.sin(u * TAU * 3) * 0.08;
  const ridge = 0.5 + 0.5 * Math.cos(w * TAU);
  const t = 0.88 + ridge * 0.1;
  return [t, ridge];
}, 1.8);

// ---- toys --------------------------------------------------------------------------------------------------------
export const toyPlasticPixels = (size = 256) => paint(size, 6060, Object.assign((u, v, c, pins) => {
  // moulded plastic plates (a fine seam at the tile edge keeps the scale on big floors), faint flow swirls, hairline
  // scratches, a few round ejector-pin marks
  const e = Math.min(u, 1 - u, v, 1 - v);
  let t = (e < 0.006 ? 0.72 : 0.95) + (c.n8(u, v) - 0.5) * 0.025, h = e < 0.006 ? -0.4 : 0;
  const sc = c.n64(u, v * 0.2 % 1) > 0.86 && Math.abs(Math.sin((u * 11 - v * 5) * TAU)) < 0.03;
  if (sc) { t += 0.04; h -= 0.1; }
  for (const [pu, pv] of pins) { const d = Math.hypot(wrapD(u, pu), wrapD(v, pv)); if (d < 0.022) { t -= d > 0.017 ? 0.07 : 0.025; h -= d > 0.017 ? 0.25 : 0.08; } }
  return [t, h];
}, { prep: c => Array.from({ length: 3 }, () => [c.rnd(), c.rnd()]) }), 2);

export const toyStudPixels = (size = 256) => paint(size, 1717, (u, v, c) => {
  // block tops: 2 x 2 round studs per tile, each with a lit rim and a soft shadow
  const fu = (u * 2) % 1 - 0.5, fv = (v * 2) % 1 - 0.5;
  const d = Math.hypot(fu, fv);
  const r = 0.3;
  let t = 0.93, hh = 0;
  if (d < r) { hh = 1; t = 0.97 - (fu - fv) * 0.08; }
  else if (d < r + 0.05) { hh = 1 - (d - r) / 0.05; t = 0.85; }
  t += (c.n16(u, v) - 0.5) * 0.02;
  return [t, hh];
}, 3);

// ---- facilities and space ----------------------------------------------------------------------------------------
export const techPlatePixels = (size = 256) => paint(size, 4545, (u, v, c) => {
  // painted steel plates (2 x 4 per tile) with rivets at the corners, lighter worn edges and a few scratches
  const fu = (u * 2) % 1, fv = (v * 4) % 1;
  const ex = Math.min(fu, 1 - fu) / 2, ey = Math.min(fv, 1 - fv) / 4;
  const e = Math.min(ex, ey);
  const seam = e < 0.004;
  const wear = smooth(0.03, 0.0, e) * (0.5 + c.n32(u, v) * 0.8);
  let t = seam ? 0.55 : 0.86 + (c.n16(u, v) - 0.5) * 0.06 + wear * 0.12;
  let hh = seam ? 0 : 0.6 + c.n64(u, v) * 0.05;
  for (const [ru, rv] of [[0.04, 0.04], [0.96, 0.04], [0.04, 0.96], [0.96, 0.96]]) {
    const d = Math.hypot((fu - ru) / 2, (fv - rv) / 4);
    if (d < 0.006) { hh = 1; t = 0.95; }
  }
  const sc = c.n64(u, v) > 0.85 && Math.abs(Math.sin((u * 9 + v * 4) * TAU)) < 0.025;
  if (sc && !seam) t += 0.06;
  return [t, hh];
}, 2.4);

export const techHullPixels = (size = 256) => paint(size, 2323, (u, v, c) => {
  // clean hull panels: an uneven grid of fine grooves, small vent slots and hatch outlines
  const cols = [0, 0.32, 0.58, 1], rows = [0, 0.45, 0.7, 1];
  const near = (x, list) => Math.min(...list.map(a => wrapD(x, a)));
  const g = Math.min(near(u, cols), near(v, rows));
  let t = 0.94 + (c.n8(u, v) - 0.5) * 0.03, hh = 0.6;
  if (g < 0.0035) { t = 0.66; hh = 0; }
  // vent slots in one panel
  if (u > 0.36 && u < 0.54 && v > 0.08 && v < 0.3) { const s = (v * 40) % 1; if (s < 0.35) { t = 0.55; hh = 0.1; } }
  // a hatch outline
  const hx = Math.abs(u - 0.8), hy = Math.abs(v - 0.57);
  if (Math.abs(Math.max(hx / 0.12, hy / 0.08) - 1) < 0.04) { t = 0.7; hh = 0.2; }
  return [t, hh];
}, 2);

// (2026-11-30, docs chapter 57) town floor slabs that do not read as flat painted squares: a 4 m tile of 1 m slabs in
// four staggered rows (some slabs 2 m long), each slab its own tone (0.74..1.02) and a slight warm / cool cast, mottled
// stone inside it, worn bevelled edges, chipped corners and a few pits. Coloured, but near white on average, so it is
// multiplied over the part colour like the others (alpha 255: it does not replace the colour).
export function slabPixels(size = 512) {
  const rnd = rand(97531), n8 = noise(rnd, 8), n24 = noise(rnd, 24), n64 = noise(rnd, 64), n128 = noise(rnd, 128);
  const ROWS = 4, rows = Array.from({ length: ROWS }, (_, r) => ({ off: (r % 2) * 0.5 + rnd() * 0.3, long: Array.from({ length: 4 }, () => rnd() < 0.4) }));
  const slab = Array.from({ length: 32 }, () => ({ t: 0.74 + rnd() * 0.28, h: (rnd() - 0.5) * 2, chips: Array.from({ length: 4 }, () => rnd() < 0.45 ? 0.04 + rnd() * 0.1 : 0) }));
  const col = new Uint8ClampedArray(size * size * 4), hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + 0.5) / size, v = (y + 0.5) / size;
    const r = Math.min(ROWS - 1, Math.floor(v * ROWS)), row = rows[r];
    const uu = ((u * 4 + row.off) % 4 + 4) % 4; // slab units along the row
    let c0 = Math.floor(uu), len = 1;
    // a long slab joins this cell with the next one (or the previous one's long slab covers this one)
    if (row.long[(c0 + 3) % 4] && c0 % 2 === 1) { c0 = (c0 + 3) % 4; len = 2; } else if (row.long[c0] && c0 % 2 === 0) len = 2;
    let lu = (uu - c0 + 4) % 4 / len; const lv = v * ROWS - r;
    const id = (r * 4 + c0) % 32, s = slab[id];
    const ex = Math.min(lu, 1 - lu) * len, ey = Math.min(lv, 1 - lv), e = Math.min(ex, ey);
    // chipped corners: a rounded bite out of some corners
    let chip = 0;
    for (let k = 0; k < 4; k++) if (s.chips[k]) { const cx = k & 1 ? len : 0, cy = k & 2 ? 1 : 0; const d = Math.hypot(lu * len - cx, lv - cy) - s.chips[k] * (0.8 + 0.4 * n64(u, v)); if (d < 0) chip = Math.max(chip, 1); }
    const joint = 0.016 + 0.008 * n24(u, v);
    const i = y * size + x;
    if (e < joint || chip) {
      const t = 0.5 + 0.08 * n64(u, v);
      hgt[i] = 0.02 * n128(u, v);
      col[i * 4] = Math.round(t * 255 * 0.98); col[i * 4 + 1] = Math.round(t * 255 * 0.96); col[i * 4 + 2] = Math.round(t * 255 * 0.93); col[i * 4 + 3] = 255;
      continue;
    }
    const bevel = Math.min(1, (e - joint) / 0.05);
    const mott = 0.88 + 0.12 * n8(u + id * 0.37, v) + 0.1 * n24(u, v) + 0.07 * n64(u, v) + 0.04 * n128(u, v);
    const pit = n128(u * 1.7 + 0.3, v * 1.3) > 0.9 ? 0.86 : 1;
    const t = s.t * mott * pit * (0.9 + 0.1 * bevel);
    hgt[i] = 0.55 + 0.45 * bevel + 0.12 * (n64(u, v) - 0.5) + (pit < 1 ? -0.2 : 0);
    const warm = s.h * 0.03;
    col[i * 4] = Math.round(Math.min(1, t * (1 + warm)) * 255); col[i * 4 + 1] = Math.round(Math.min(1, t) * 255); col[i * 4 + 2] = Math.round(Math.min(1, t * (1 - warm * 1.2)) * 255); col[i * 4 + 3] = 255;
  }
  return { col, nrm: normalFromHeight(hgt, size, 3.2), size };
}

// (ch.57) awning cloth: a canvas weave (threads both ways), soft folds along the length, a little wear
export const clothPixels = (size = 256) => paint(size, 1357, (u, v, c) => {
  const wu = Math.sin(u * TAU * 64), wv = Math.sin(v * TAU * 64);
  const weave = 0.5 + 0.25 * (wu > 0 ? wv : -wv);
  const fold = 0.5 + 0.5 * Math.sin(v * TAU * 3 + c.n8(u, v) * 2);
  const t = (0.86 + 0.06 * weave + 0.06 * fold) * (0.95 + 0.07 * c.n32(u, v));
  return [t, 0.4 + 0.25 * weave + 0.35 * fold];
}, 1.2);
// (ch.57) a door seen from the front (u across, v up, 0..1 over the whole door): vertical boards, two raised panels
// above and two below, a darker gap round the edge
export const doorPixels = (size = 256) => paint(size, 2468, (u, v, c) => {
  const board = Math.floor(u * 5), bu = u * 5 - board;
  let t = (0.82 + 0.08 * Math.sin(board * 2.1)) * (0.92 + 0.1 * c.n64(u * 0.3, v * 3) + 0.05 * c.n16(u, v));
  let hh = 0.6;
  if (bu < 0.04 || bu > 0.96) { t *= 0.75; hh = 0.3; }
  const panels = [[0.12, 0.88, 0.56, 0.9], [0.12, 0.88, 0.1, 0.48]];
  for (const [u0, u1, v0, v1] of panels) {
    const e = Math.min(u - u0, u1 - u, v - v0, v1 - v);
    if (e > 0) { if (e < 0.025) { t *= 0.78; hh = 0.35; } else { t *= 1.04; hh = 0.85; } }
  }
  const edge = Math.min(u, 1 - u, v, 1 - v);
  if (edge < 0.03) { t *= 0.7; hh = 0.2; }
  return [t, hh];
}, 2);
// (ch.57) leaves for moss and ivy, with transparency: dense at the top, thinning to hanging strands at the bottom and a
// ragged outline at the sides (u across, v up)
export function ivyPixels(size = 256) {
  const rnd = rand(8642), n8 = noise(rnd, 8), col = new Uint8ClampedArray(size * size * 4), hgt = new Float32Array(size * size);
  const strands = Array.from({ length: 9 }, () => ({ u: rnd(), len: 0.35 + rnd() * 0.5, w: 0.04 + rnd() * 0.05 }));
  const leaves = [];
  for (let i = 0; i < 900; i++) {
    const u = rnd(), v = rnd();
    // keep a leaf where the cover is: the upper part, the strands below, and not past a ragged side edge
    const cover = 0.42 + 0.3 * n8(u, 0.3) + 0.15 * n8(u * 3, 0.7);
    const st = strands.some(s => Math.abs(u - s.u) < s.w && v > 1 - cover - s.len);
    const side = Math.min(u, 1 - u) > 0.04 + 0.08 * n8(0.2, v * 2);
    if (!side || (v < 1 - cover && !st)) continue;
    // (2026-12-01, docs chapter 58) strands end in smaller leaves above the bottom edge (a strand that ran to the edge was
    // cut straight across), and no leaf crosses the bottom or top edge of the card
    const r = (0.022 + rnd() * 0.02) * Math.min(1, 0.45 + v * 3);
    if (v - r * 1.3 < 0.015 || v + r * 1.3 > 0.995) continue;
    leaves.push({ u, v, r, a: rnd() * TAU, t: 0.6 + rnd() * 0.5, h: rnd() });
  }
  for (const L of leaves) {
    const R = Math.ceil(L.r * size * 1.3), cx = L.u * size, cy = (1 - L.v) * size, ca = Math.cos(L.a), sa = Math.sin(L.a);
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(size, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(size, cx + R); x++) {
      const dx = (x - cx) / size, dy = (y - cy) / size, lx = (dx * ca + dy * sa) / L.r, ly = (-dx * sa + dy * ca) / (L.r * 0.62);
      const d = lx * lx + ly * ly;
      if (d > 1) continue;
      const i = y * size + x, vein = Math.abs(ly) < 0.08 ? 0.85 : 1;
      const t = L.t * (1 - 0.25 * d) * vein;
      col[i * 4] = Math.round(Math.min(1, t * (0.95 + 0.1 * L.h)) * 255); col[i * 4 + 1] = Math.round(Math.min(1, t) * 255); col[i * 4 + 2] = Math.round(Math.min(1, t * (0.85 + 0.1 * L.h)) * 255);
      col[i * 4 + 3] = 255; hgt[i] = 1 - d;
    }
  }
  return { col, nrm: normalFromHeight(hgt, size, 2.5), size };
}
// (2026-12-01, docs chapter 58) leaves for solid leafy shapes (hedges, round bushes, a big tree's crown): overlapping
// leaves in clumps, darker in the gaps between clumps, a light edge on the leaves that face up. Opaque; the part colour
// is multiplied over it (u, v across the surface; tiles without seams). Near 0.95 on average, like the leaf photo it
// replaces once that is evened out (an own picture is not evened out)
export function foliagePixels(size = 256) {
  const rnd = rand(5150), n4 = noise(rnd, 4), n8 = noise(rnd, 8);
  const col = new Uint8ClampedArray(size * size * 4), hgt = new Float32Array(size * size);
  // the gaps: dark
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = y * size + x, t = 0.72 + 0.12 * n8(u, v) + 0.06 * n4(u, v);
    col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = Math.round(t * 255); col[i * 4 + 3] = 255; hgt[i] = 0;
  }
  // clumps of leaves (lighter at a clump's top), drawn back to front so later leaves overlap earlier ones; wrapped
  const clumps = Array.from({ length: 34 }, () => ({ u: rnd(), v: rnd(), r: 0.07 + rnd() * 0.06, t: 0.85 + rnd() * 0.25 }));
  for (const c of clumps) for (let k = 0; k < 40; k++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * c.r;
    const L = { u: c.u + Math.cos(a) * d, v: c.v + Math.sin(a) * d * 0.8, r: 0.016 + rnd() * 0.014, a: rnd() * TAU, top: 0.5 - Math.sin(a) * d / c.r * 0.5 };
    const R = Math.ceil(L.r * size * 1.2), cx = L.u * size, cy = L.v * size, ca = Math.cos(L.a), sa = Math.sin(L.a);
    for (let yy = Math.floor(cy - R); yy < cy + R; yy++) for (let xx = Math.floor(cx - R); xx < cx + R; xx++) {
      const dx = (xx - cx) / size, dy = (yy - cy) / size, lx = (dx * ca + dy * sa) / L.r, ly = (-dx * sa + dy * ca) / (L.r * 0.55);
      const dd = lx * lx + ly * ly;
      if (dd > 1) continue;
      const x = ((xx % size) + size) % size, y = ((yy % size) + size) % size, i = y * size + x;
      const h = 0.4 + 0.6 * (1 - dd) + 0.3 * (1 - L.top);
      if (h < hgt[i]) continue;
      const vein = Math.abs(ly) < 0.1 ? 0.9 : 1;
      const t = Math.min(1.15, c.t * (0.98 + 0.26 * (1 - L.top)) * (0.92 + 0.08 * (1 - dd)) * vein);
      col[i * 4] = Math.round(Math.min(1, t * 0.97) * 255); col[i * 4 + 1] = Math.round(Math.min(1, t) * 255); col[i * 4 + 2] = Math.round(Math.min(1, t * 0.9) * 255);
      hgt[i] = h;
    }
  }
  return { col, nrm: normalFromHeight(hgt, size, 3), size };
}
// (ch.58) a woven rug or carpet: a border band, a field of small diamonds, and the weave's fine grain (u, v across it)
export const rugPixels = (size = 256) => paint(size, 7310, (u, v, { n16, n64 }) => {
  const e = Math.min(u, 1 - u, v, 1 - v);
  const weave = ((Math.floor(u * 128) + Math.floor(v * 128)) % 2 ? 0.96 : 1.0) * (0.95 + 0.05 * n64(u, v));
  let t = 0.9;
  if (e < 0.06) t = 0.62;
  else if (e < 0.075) t = 1.05;
  else if (e < 0.1) t = 0.78;
  else { const du = Math.abs(((u * 6) % 1) - 0.5), dv = Math.abs(((v * 6) % 1) - 0.5); t = du + dv < 0.22 ? 1.05 : du + dv < 0.3 ? 0.72 : 0.9; }
  return [t * weave * (0.96 + 0.04 * n16(u, v)), 0.5 + 0.1 * weave];
}, 0.8);
// (ch.57) window glass: the sky's light in the top part, darker below, one soft diagonal sheen (u across, v up)
export const glassPixels = (size = 128) => paint(size, 1111, (u, v) => {
  const sky = 0.55 + 0.45 * Math.pow(v, 1.6);
  const sheen = Math.exp(-(((u - v * 0.6) - 0.15) ** 2) / 0.004) * 0.35 + Math.exp(-(((u - v * 0.6) - 0.28) ** 2) / 0.0008) * 0.2;
  return [Math.min(1, sky + sheen), 0.5];
}, 0.1);

export const PATTERNS = {
  metal: metalPixels, lava: lavaPixels, slab: slabPixels, cloth: clothPixels, door: doorPixels, ivy: ivyPixels, glass: glassPixels, foliage: foliagePixels, rug: rugPixels,
  candyGlaze: candyGlazePixels, candySprinkle: candySprinklePixels, candyWafer: candyWaferPixels, candyChocolate: candyChocolatePixels, candyCream: candyCreamPixels,
  toyPlastic: toyPlasticPixels, toyStud: toyStudPixels,
  techPlate: techPlatePixels, techHull: techHullPixels,
};
