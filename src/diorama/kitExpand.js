// Round 1 of widening what is generated (2026-11-17, docs chapter 42): parts the step-0 count and the round-1 requests
// found missing or impossible to place — a temple with its bell tower, a lighthouse as a centre piece, a house made of
// sweets, broken columns of a ruin (scenery that fits any world: the sea floor, a desert), and two things seen beyond the
// island: the Earth outside a space station's windows and a range of snowy mountains. Built from the kit's shapes (no
// models), each with its tag (tags.js) so the yardsticks can judge them. None of them has a collider outside the island.
import { shade } from './kit.js';

// ---- centre pieces (kit.js landmark kinds) ----
// A temple (寺): a main hall on a stone podium with a deep hipped-and-gabled roof, and a bell tower beside it (+x).
export function temple(k, theme, rng, size = 6) {
  const w = Math.min(size * 1.4, 10), d = w * 0.75, H = 4.2;
  const wood = '#6a3e26', post = '#8a3a22', roofC = '#3c3c42', stone = shade(theme.rock?.[0] || '#8a8680', 1.05);
  k.solid([0, 0.55, 0], [w + 2.6, 1.1, d + 2.6], stone);
  k.solid([0, 1.1 + H / 2, 0], [w, H, d], shade(wood, 1.1));
  for (let i = 0; i <= 4; i++) k.cyl([-w / 2 + (w * i) / 4, 1.1 + H / 2, d / 2 + 0.25], [0.42, H, 0.42], post, { seg: 8 });
  k.box([0, 1.1 + H - 0.3, d / 2 + 0.3], [w + 0.4, 0.5, 0.5], post);
  // the lattice doors and the white plaster band over them
  for (let i = 0; i < 4; i++) k.box([-w / 2 + w / 8 + (w * i) / 4, 1.1 + H * 0.42, d / 2 + 0.06], [w / 4 - 0.5, H * 0.62, 0.06], shade(wood, 0.8));
  k.box([0, 1.1 + H * 0.86, d / 2 + 0.07], [w - 0.4, 0.5, 0.05], '#f2ece0');
  // the roof: a broad hipped skirt and a gable on top (irimoya), with ridge ends
  k.part('pyr', [0, 1.1 + H + 1.3, 0], [w + 4.2, 2.6, d + 4.2], roofC);
  k.part('gable', [0, 1.1 + H + 3.2, 0], [w * 0.62, 2.4, d * 0.9 + 1.6], roofC, { ry: Math.PI / 2 });
  k.box([0, 1.1 + H + 4.45, 0], [0.5, 0.35, d * 0.9 + 1.8], shade(roofC, 0.7));
  for (const s of [-1, 1]) k.box([0, 1.1 + H + 4.7, s * (d * 0.45 + 0.9)], [0.4, 0.9, 0.4], shade(roofC, 0.6));
  // steps up to the hall, an incense burner in front
  for (let i = 0; i < 3; i++) k.floor([0, 0.18 + i * 0.36, d / 2 + 1.5 + (2 - i) * 0.5], [3.2, 0.36, 0.5], shade(stone, 1.08));
  k.cyl([0, 0.6, d / 2 + 4.2], [1.0, 1.2, 1.0], '#5a5048', { seg: 10 });
  k.part('cone', [0, 1.5, d / 2 + 4.2], [1.3, 0.6, 1.3], '#4a4038', { seg: 10 });
  // the bell tower (鐘つき堂): four posts on a stone base, a small roof, the bronze bell and its striker beam
  k.at(w / 2 + 3.6, 0, d / 2 - 0.4, 0, kk => {
    kk.solid([0, 0.4, 0], [3.2, 0.8, 3.2], stone);
    for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) kk.solid([x, 0.8 + 1.9, z], [0.3, 3.8, 0.3], post);
    kk.part('pyr', [0, 0.8 + 3.8 + 0.9, 0], [4.4, 1.8, 4.4], roofC);
    kk.cyl([0, 0.8 + 2.4, 0], [1.1, 1.5, 1.1], '#6a5a3a', { seg: 14, taper: 0.8 });
    kk.part('sphere', [0, 0.8 + 3.2, 0], [0.9, 0.5, 0.9], '#6a5a3a');
    kk.box([1.0, 0.8 + 2.2, 0], [1.6, 0.18, 0.18], shade(wood, 1.2));
    kk.tags?.add('bell_tower');
  });
  k.tags?.add('temple');
  return { top: 1.1 + H + 5.1 };
}
export const templeFoot = size => { const w = Math.min(size * 1.4, 10), d = w * 0.75; return [w + 2.6 + 7.2, d + 2.6 + 4.4]; };

// A lighthouse (灯台) as a centre piece: a red and white tower on a round stone base with a lantern room and gallery.
export function lighthouseTower(k, theme, rng, size = 6) {
  const s = Math.max(0.8, Math.min(size / 6, 1.3)), red = theme.accent?.[0] || '#c8382a', white = '#f4f1ea';
  k.cyl([0, 0.6, 0], [6 * s, 1.2, 6 * s], shade(theme.rock?.[0] || '#8a8680', 1), { seg: 20 });
  for (let i = 0; i < 7; i++) k.cyl([0, 1.2 + i * 2.2 * s + 1.1 * s, 0], [(3.8 - i * 0.16) * s, 2.2 * s, (3.8 - i * 0.16) * s], i % 2 ? red : white, { seg: 18 });
  const top = 1.2 + 7 * 2.2 * s;
  k.collider([0, top / 2, 0], [3.6 * s, top, 3.6 * s], false);
  k.cyl([0, top + 0.15, 0], [4.6 * s, 0.3, 4.6 * s], theme.metal || '#5a5a60', { seg: 18 });
  k.cyl([0, top + 1.2, 0], [2.4 * s, 1.8, 2.4 * s], theme.glow || '#fff0a0', { m: 'glow', seg: 14 });
  k.part('cone', [0, top + 2.8, 0], [3 * s, 1.5, 3 * s], red);
  k.cyl([0, top + 3.9, 0], [0.12, 1, 0.12], theme.metal || '#5a5a60');
  k.tags?.add('lighthouse'); k.tags?.add('tower');
  return { top: top + 4.4 };
}
export const lighthouseFoot = size => { const s = Math.max(0.8, Math.min(size / 6, 1.3)); return [6 * s + 1.2, 6 * s + 1.2]; };

// A house made of sweets (お菓子の家): gingerbread walls with icing, a chocolate roof with icing drips and gumdrops,
// candy-cane door posts, sugar-glass windows and two lollipops at the door.
export function candyHouse(k, theme, rng, size = 6) {
  const w = Math.min(size * 1.25, 8.5), d = w * 0.8, H = 3.8;
  const ginger = '#b8743a', icing = '#fffaf4', choco = '#5a3420';
  const candy = theme.accent?.length ? theme.accent : ['#ff6fa8', '#6fc8ff', '#ffe066'];
  k.solid([0, 0.25, 0], [w + 1.2, 0.5, d + 1.2], '#f7d9e6');
  k.solid([0, 0.5 + H / 2, 0], [w, H, d], ginger);
  for (const y of [0.6, 0.5 + H]) k.box([0, y, 0], [w + 0.12, 0.18, d + 0.12], icing);
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) k.box([x, 0.5 + H / 2, z], [0.22, H, 0.22], icing);
  k.part('gable', [0, 0.5 + H + 1.8, 0], [w + 1.2, 3.6, d + 1], choco);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.part('sphere', [-w / 2 - 0.3 + ((w + 0.6) * i) / 8, 0.5 + H - 0.05, s * (d / 2 + 0.45)], [0.42, 0.5, 0.3], icing);
  for (let i = 0; i < 5; i++) k.part('sphere', [-w / 2 + 0.8 + ((w - 1.6) * i) / 4, 0.5 + H + 3.6, 0], [0.6, 0.55, 0.6], candy[i % candy.length]);
  // windows of sugar glass, a door of chocolate, candy-cane posts
  for (const x of [-w * 0.3, w * 0.3]) { k.box([x, 0.5 + H * 0.55, d / 2 + 0.05], [1.2, 1.1, 0.06], '#bfe8ff', { m: 'glow' }); k.box([x, 0.5 + H * 0.55, d / 2 + 0.08], [1.4, 0.12, 0.04], icing); }
  k.box([0, 0.5 + 1.1, d / 2 + 0.05], [1.3, 2.2, 0.08], choco);
  for (const x of [-1.0, 1.0]) for (let i = 0; i < 5; i++) k.cyl([x, 0.5 + 0.25 + i * 0.5, d / 2 + 0.25], [0.26, 0.5, 0.26], i % 2 ? '#ff3a5a' : icing, { seg: 10 });
  for (const x of [-w / 2 - 1.0, w / 2 + 1.0]) {
    k.cyl([x, 1.1, d / 2 + 0.2], [0.14, 2.2, 0.14], icing, { seg: 6 });
    k.cyl([x, 2.5, d / 2 + 0.2], [1.3, 0.25, 1.3], candy[x < 0 ? 0 : 1], { rx: Math.PI / 2, seg: 18 });
  }
  k.tags?.add('candy_house'); k.tags?.add('house');
  return { top: 0.5 + H + 4.2 };
}
export const candyHouseFoot = size => { const w = Math.min(size * 1.25, 8.5); return [w + 3.4, w * 0.8 + 1.8]; };

// ---- scenery ----
// The broken columns of a ruin: three columns of different heights (one snapped), a fallen drum and a block of steps.
export function ruinColumns(k, theme, rng) {
  const stone = rng.pick(theme.rock || ['#9a948a']), light = shade(stone, 1.18);
  k.solid([0, 0.2, 0], [4.0, 0.4, 3.0], shade(stone, 0.92));
  const hs = [rng.range(3.4, 4.2), rng.range(1.6, 2.4), rng.range(2.6, 3.4)];
  [[-1.3, -0.7], [0.1, -0.8], [1.4, -0.6]].forEach(([x, z], i) => {
    k.solid([x, 0.4 + hs[i] / 2, z], [0.7, hs[i], 0.7], light);
    k.cyl([x, 0.4 + hs[i] / 2, z], [0.82, hs[i], 0.82], light, { seg: 10 });
    k.box([x, 0.4 + hs[i] + 0.12, z], [0.95, 0.24, 0.95], stone);
  });
  k.box([0.4, 0.75, 0.75], [2.2, 0.7, 0.7], light, { ry: rng.range(-0.4, 0.4) });
  k.box([-1.2, 0.55, 0.9], [1.0, 0.3, 0.8], shade(stone, 0.8), { ry: 0.3 });
  k.tags?.add('ruins');
}

// ---- beyond the island (no colliders) ----
// bounds: the island's { x0, x1, z0, z1 }. The overview looks from the front-left (-x, +z), so the far side (+x, -z)
// is where a backdrop shows above the stage.
// The Earth outside a space station: a blue sphere with land and cloud patches, a thin glow of air, a few stars, and
// on the island's far edge a long window strip (the station's glass).
export function earthBackdrop(k, bounds) {
  const w = bounds.x1 - bounds.x0, d = bounds.z1 - bounds.z0, R = Math.max(9, Math.min(14, Math.max(w, d) * 0.17));
  // low over the far edge, so the overview shows the whole globe above the stage (higher, it left the frame)
  const cx = (bounds.x0 + bounds.x1) / 2 + w * 0.22, cz = bounds.z0 - R - 2, cy = -1;
  k.part('sphere', [cx, cy, cz], [2 * R, 2 * R, 2 * R], '#2f6fd0', { shadow: false });
  const land = [[0.35, 0.3, 0.55], [-0.4, 0.1, 0.5], [0.05, -0.45, 0.45], [-0.15, 0.55, 0.3]];
  for (const [u, v, s] of land) k.part('sphere', [cx + u * R * 0.9, cy + v * R * 0.9, cz + R * 0.55], [R * s, R * s * 0.7, R * 0.5], '#4f9a4a', { shadow: false });
  for (const [u, v] of [[-0.2, 0.25], [0.45, -0.1], [0.0, 0.7]]) k.part('sphere', [cx + u * R, cy + v * R * 0.85, cz + R * 0.78], [R * 0.5, R * 0.16, R * 0.3], '#ffffff', { shadow: false });
  k.part('torus', [cx, cy, cz + R * 0.05], [2 * R + 1.6, 0.6, 2 * R + 1.6], '#9fd8ff', { rx: Math.PI / 2, seg: 32, m: 'glow', shadow: false });
  for (let i = 0; i < 14; i++) { const a = i * 2.39996, r = R * (1.3 + (i % 5) * 0.22); k.part('sphere', [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8 + 4, cz - 4], [0.5, 0.5, 0.5], '#ffffff', { m: 'glow', shadow: false }); }
  // the window strip along the far edge (glass blue with a frame), outside the walls
  const wx = Math.min(w - 4, 40);
  k.box([(bounds.x0 + bounds.x1) / 2, 2.4, bounds.z0 - 0.2], [wx, 2.2, 0.12], '#9fd0ff', { m: 'glow', shadow: false });
  for (let i = 0; i <= 8; i++) k.box([(bounds.x0 + bounds.x1) / 2 - wx / 2 + (wx * i) / 8, 2.4, bounds.z0 - 0.26], [0.25, 2.4, 0.1], '#8a96a8', { shadow: false });
  k.tags?.add('earth_view');
}
// A range of snowy mountains behind the island: rock cones with white caps, tallest at the far corner.
export function snowMountains(k, bounds, rng) {
  const w = bounds.x1 - bounds.x0, d = bounds.z1 - bounds.z0, L = Math.max(w, d);
  const peaks = [
    [0.1, -1, 1.0], [0.45, -1.05, 0.85], [-0.25, -1.02, 0.7], [0.8, -0.85, 0.9], [1.05, -0.45, 0.75], [-0.6, -0.98, 0.55], [1.1, -0.05, 0.6],
  ];
  for (const [u, v, s] of peaks) {
    const H = L * 0.42 * s + rng.range(-2, 2), R = H * 0.9;
    const x = (bounds.x0 + bounds.x1) / 2 + u * w * 0.55, z = (bounds.z0 + bounds.z1) / 2 + v * (d * 0.5 + R * 0.6 + 6);
    k.part('cone', [x, H / 2 - 1, z], [2 * R, H, 2 * R], '#6a7080', { seg: 9, shadow: false });
    k.part('cone', [x, H - 1 - H * 0.2, z], [2 * R * 0.42, H * 0.42, 2 * R * 0.42], '#f6f8fc', { seg: 9, shadow: false });
  }
  k.tags?.add('snow_mountain');
}

// ---- camping and the desert (round 1, 2026-11-17) ----
// A tent: a ridge tent of canvas on a groundsheet, its door flap open toward +z, guy ropes and pegs.
export function tent(k, theme, rng) {
  const c = rng.pick(['#e0703a', '#3a8ac8', '#5aa04a', '#e0b030']);
  k.box([0, 0.02, 0], [3.0, 0.04, 2.8], '#5a5a50');
  k.part('gable', [0, 0.95, 0], [2.6, 1.9, 2.6], c, { ry: Math.PI / 2 });
  k.collider([0, 0.8, 0], [2.4, 1.6, 2.4], false);
  k.part('gable', [0, 0.62, 1.32], [1.0, 1.2, 0.04], shade(c, 0.6), { ry: Math.PI / 2 });
  for (const [x, z] of [[-1.6, -1.5], [1.6, -1.5], [-1.6, 1.5], [1.6, 1.5]]) k.cyl([x, 0.12, z], [0.06, 0.24, 0.06], '#d8d0c0');
  k.tags?.add('tent'); k.tags?.add('campsite');
}
// A campfire: a ring of stones, crossed logs and a flame, with log seats round it.
export function campfire(k, theme) {
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; k.part('rock', [Math.cos(a) * 0.75, 0.12, Math.sin(a) * 0.75], [0.32, 0.24, 0.28], '#7a7a72', { m: 'rock' }); }
  for (let i = 0; i < 3; i++) k.cyl([0, 0.18, 0], [0.16, 1.1, 0.16], '#6a4a2a', { rx: Math.PI / 2, ry: i * Math.PI / 3 });
  k.part('cone', [0, 0.65, 0], [0.7, 1.0, 0.7], '#ff8a2a', { m: 'glow', seg: 8 });
  k.part('cone', [0, 0.75, 0], [0.38, 0.8, 0.38], '#ffe066', { m: 'glow', seg: 8 });
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; k.solid([Math.cos(a) * 1.6, 0.25, Math.sin(a) * 1.6], [1.2, 0.5, 0.45], shade(theme.wood || '#7a5034', 0.9), { ry: -a + Math.PI / 2 }); }
  k.tags?.add('campfire');
}
// An oasis: a pool of clear water ringed with sand, palms and reeds (the water is walked round, not into).
export function oasis(k, theme, rng, scale = 1) {
  const R = 4.2 * scale;
  k.cyl([0, 0.03, 0], [2 * R + 2.6, 0.06, 2 * R + 2.6], shade(theme.ground || '#e0c890', 0.92), { seg: 24 });
  k.cyl([0, 0.06, 0], [2 * R, 0.08, 2 * R], '#3aa8c8', { seg: 24, m: 'water' });
  k.collider([0, 0.4, 0], [R * 1.5, 0.8, R * 1.5], false);
  const n = Math.round(7 * scale);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rng.range(-0.2, 0.2), r = R + 0.9; k.at(Math.cos(a) * r, 0, Math.sin(a) * r, 0, kk => {
    const h = 4.2 * rng.range(0.85, 1.15) * Math.max(0.8, scale);
    for (let j = 0; j < 5; j++) kk.cyl([j * 0.08, (j + 0.5) * h / 5, 0], [0.3, h / 5 + 0.05, 0.3], shade('#8a6a44', 1 + (j % 2) * 0.1), { rz: -0.05 });
    for (let j = 0; j < 6; j++) { const b = j / 6 * Math.PI * 2; kk.box([Math.cos(b) * 1.1 + 0.4, h + 0.1, Math.sin(b) * 1.1], [2.4, 0.1, 0.6], j % 2 ? '#4f9a3a' : '#3f8a30', { ry: -b, rz: -0.35, m: 'leaf' }); }
    kk.collider([0.2, h / 2, 0], [0.5, h, 0.5], false);
  }); }
  for (let i = 0; i < 6; i++) { const a = i * 1.1; k.part('cone', [Math.cos(a) * (R - 0.3), 0.45, Math.sin(a) * (R - 0.3)], [0.5, 0.9, 0.5], '#6a9a3a', { seg: 6 }); }
  k.tags?.add('oasis'); k.tags?.add('palm'); k.tags?.add('pond');
}

// ---- round 2 (2026-11-17): the sky beyond the island ----
// A full moon low over the far corner, with its halo (it shows at any hour; the words ask for it).
export function moonBackdrop(k, bounds) {
  const w = bounds.x1 - bounds.x0, R = Math.max(5, Math.min(8, w * 0.08));
  const cx = bounds.x1 - w * 0.15, cz = bounds.z0 - R - 6, cy = R * 1.6 + 6;
  k.part('sphere', [cx, cy, cz], [2 * R, 2 * R, 2 * R], '#fff6d8', { m: 'glow', shadow: false });
  for (const [u, v, s] of [[0.3, 0.2, 0.35], [-0.25, -0.15, 0.25], [0.05, -0.4, 0.2]]) k.part('sphere', [cx + u * R, cy + v * R, cz + R * 0.86], [R * s, R * s, R * 0.2], '#e8dcb8', { shadow: false });
  k.part('torus', [cx, cy, cz - 0.5], [2 * R + 3, 0.5, 2 * R + 3], '#fff2c0', { rx: Math.PI / 2, seg: 32, m: 'glow', shadow: false });
  k.tags?.add('moon');
}
// Fireworks over the far side: bursts of glowing sparks in three colours on thin trails.
export function fireworksBackdrop(k, bounds, rng) {
  const w = bounds.x1 - bounds.x0;
  const colors = ['#ff5a7a', '#ffd84a', '#6ad0ff', '#9aff7a', '#ff9a3a'];
  for (let b = 0; b < 4; b++) {
    const cx = bounds.x0 + w * (0.3 + b * 0.15), cz = bounds.z0 - 6 - (b % 2) * 5, cy = 16 + (b % 3) * 4, c = colors[b % colors.length], R = 4 + (b % 2) * 1.5;
    k.box([cx, cy / 2, cz], [0.12, cy, 0.12], '#ffe8b0', { m: 'glow', shadow: false });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, e = rng.range(-0.6, 0.6);
      const x = Math.cos(a) * Math.cos(e) * R, y = Math.sin(e) * R, z = Math.sin(a) * Math.cos(e) * R * 0.5;
      k.box([cx + x / 2, cy + y / 2, cz + z / 2], [0.1, 0.1, Math.hypot(x, y, z)], c, { m: 'glow', shadow: false, ry: -Math.atan2(z, x) + Math.PI / 2, rx: -Math.atan2(y, Math.hypot(x, z)) });
      k.part('sphere', [cx + x, cy + y, cz + z], [0.5, 0.5, 0.5], c, { m: 'glow', shadow: false });
    }
  }
  k.tags?.add('fireworks');
}
// A rainbow arching over the far side of the island.
export function rainbowBackdrop(k, bounds) {
  const w = bounds.x1 - bounds.x0, R = Math.max(18, w * 0.42);
  const cx = (bounds.x0 + bounds.x1) / 2 + w * 0.1, cz = bounds.z0 - 6;
  const bands = ['#ff4a4a', '#ff9a3a', '#ffe04a', '#5ad05a', '#4a9aff', '#7a5aff'];
  // the upper half only, as short segments along each band (a whole ring would hang below the island)
  const N = 36;
  bands.forEach((c, i) => {
    const r = R - i * 0.9;
    for (let j = 0; j < N; j++) {
      const a0 = (j / N) * Math.PI, a1 = ((j + 1) / N) * Math.PI, am = (a0 + a1) / 2;
      const len = 2 * r * Math.sin((a1 - a0) / 2) + 0.05;
      k.box([cx + Math.cos(am) * r, -1 + Math.sin(am) * r, cz - i * 0.05], [len, 0.9, 0.2], c, { rz: am + Math.PI / 2, shadow: false, m: 'glow' });
    }
  });
  k.tags?.add('rainbow');
}

// ---- round 2 (2026-11-17): plants, animals, a fish tank, a playground ----
// A clump of bamboo: a dozen green culms with nodes and leaf tufts at the top.
export function bambooClump(k, theme, rng) {
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, Math.PI * 2), r = rng.range(0, 1.1), x = Math.cos(a) * r, z = Math.sin(a) * r, h = rng.range(5.5, 8);
    const c = rng.pick(['#5a9a3a', '#6aaa44', '#4f8a32']);
    k.cyl([x, h / 2, z], [0.18, h, 0.18], c, { seg: 7, rz: rng.range(-0.05, 0.05) });
    for (let y = 1; y < h; y += 1.1) k.cyl([x, y, z], [0.22, 0.06, 0.22], shade(c, 0.8), { seg: 7 });
    k.part('sphere', [x, h - 0.3, z], [1.4, 1.6, 1.4], rng.pick(['#7ab84a', '#8ac85a']), { m: 'leaf' });
  }
  k.collider([0, 2, 0], [1.6, 4, 1.6], false);
  k.tags?.add('bamboo'); k.tags?.add('tree');
}
// A patch of sunflowers: tall green stalks with big yellow heads facing +z.
export function sunflowerPatch(k, theme, rng) {
  k.box([0, 0.02, 0], [5.0, 0.04, 3.6], '#6a8a3a');
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const x = -2 + i + rng.range(-0.15, 0.15), z = -1.35 + j * 0.9 + rng.range(-0.1, 0.1), h = rng.range(1.6, 2.2);
    k.cyl([x, h / 2, z], [0.08, h, 0.08], '#4f8a32', { seg: 5 });
    k.box([x + 0.15, h * 0.55, z], [0.4, 0.04, 0.22], '#5a9a3a', { rz: 0.4 });
    k.cyl([x, h, z + 0.05], [0.7, 0.08, 0.7], '#ffcc1a', { rx: Math.PI / 2, seg: 12 });
    k.cyl([x, h, z + 0.1], [0.32, 0.08, 0.32], '#6a3a1a', { rx: Math.PI / 2, seg: 10 });
  }
  k.tags?.add('sunflower'); k.tags?.add('flower_field');
}
// A zoo enclosure: a low fence round a patch of ground with a giraffe or an elephant, a feeding trough and a sign.
export function animalPen(k, theme, rng, scale = 1) {
  const kind = rng.pick(['giraffe', 'elephant', 'giraffe', 'elephant', 'zebra']);
  const PW = 7.4 * scale, PD = 6.4 * scale;
  k.box([0, 0.03, 0], [PW, 0.06, PD], '#b8a070');
  for (const [x, z, len, ax] of [[0, -PD / 2, PW, 'x'], [0, PD / 2, PW, 'x'], [-PW / 2, 0, PD, 'z'], [PW / 2, 0, PD, 'z']]) {
    k.solid([x, 0.5, z], ax === 'x' ? [len, 1.0, 0.12] : [0.12, 1.0, len], '#8a6a44');
  }
  k.box([PW / 2 - 1.1, 0.35, -PD / 2 + 0.8], [1.4, 0.5, 0.6], '#6a5038');
  k.at(-0.4 * scale, 0, 0.3 * scale, rng.range(-0.6, 0.6), kk => {
    if (kind === 'giraffe') {
      const y = '#e8b04a', spot = '#9a5a2a';
      for (const [x, z] of [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]]) kk.cyl([x, 0.9, z], [0.16, 1.8, 0.16], y, { seg: 6 });
      kk.box([0, 2.1, 0], [1.8, 0.8, 0.9], y);
      kk.box([0.85, 3.3, 0], [0.32, 2.4, 0.32], y, { rz: -0.25 });
      kk.box([1.25, 4.5, 0], [0.8, 0.4, 0.4], y);
      for (let i = 0; i < 6; i++) kk.box([-0.6 + i * 0.25, 2.3 + (i % 2) * 0.2, 0.46], [0.18, 0.18, 0.02], spot);
    } else if (kind === 'elephant') {
      const g = '#8a8a92';
      for (const [x, z] of [[-0.7, -0.45], [0.7, -0.45], [-0.7, 0.45], [0.7, 0.45]]) kk.cyl([x, 0.6, z], [0.45, 1.2, 0.45], g, { seg: 8 });
      kk.part('sphere', [0, 1.9, 0], [2.4, 1.7, 1.6], g);
      kk.part('sphere', [1.3, 2.3, 0], [1.1, 1.1, 1.0], g);
      for (const s2 of [-1, 1]) kk.box([1.15, 2.4, s2 * 0.6], [0.7, 0.9, 0.06], shade(g, 0.9));
      kk.cyl([1.8, 1.4, 0], [0.22, 1.4, 0.22], g, { rz: 0.2 });
    } else {
      for (const [x, z] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) kk.cyl([x, 0.55, z], [0.14, 1.1, 0.14], '#f4f4f4', { seg: 6 });
      kk.box([0, 1.35, 0], [1.5, 0.7, 0.6], '#f4f4f4');
      for (let i = 0; i < 5; i++) kk.box([-0.6 + i * 0.3, 1.35, 0.31], [0.1, 0.68, 0.02], '#2a2a2a');
      kk.box([0.85, 1.75, 0], [0.5, 0.6, 0.35], '#f4f4f4', { rz: -0.4 });
    }
  });
  k.collider([-0.4 * scale, 1.4, 0.3 * scale], [2.4, 2.8, 1.6], false);
  k.solid([-PW / 2 + 0.5, 0.9, PD / 2 + 0.2], [0.1, 1.8, 0.1], '#5a4a3a');
  k.box([-PW / 2 + 0.5, 1.7, PD / 2 + 0.25], [1.2, 0.6, 0.06], '#f4efe2');
  k.tags?.add('animal'); k.tags?.add('zoo');
}
// A big aquarium tank: glass walls round blue water, rocks and weed on the sand, fish, a frame and a viewing rail.
export function aquariumTank(k, theme, rng, scale = 1) {
  const W = 7.6 * scale, D = 3.2 * Math.max(0.8, scale), H = 3.4;
  k.solid([0, 0.3, 0], [W + 0.4, 0.6, D + 0.4], '#3a4a5a');
  k.collider([0, 0.6 + H / 2, 0], [W, H, D], false);
  k.box([0, 0.6 + H / 2, 0], [W, H, D], '#3a9ad8', { m: 'water', shadow: false });
  k.box([0, 0.75, 0], [W - 0.2, 0.3, D - 0.2], '#e8d8a8');
  for (let i = 0; i < 4; i++) k.part('rock', [(-2.8 + i * 1.8) * scale, 1.1, rng.range(-0.8, 0.8)], [0.9, 0.7, 0.8], '#6a6a72', { m: 'rock' });
  for (let i = 0; i < 6; i++) k.cyl([(-3.2 + i * 1.3) * scale, 1.6, rng.range(-1, 1)], [0.12, 1.6, 0.12], '#3a8a4a', { seg: 5 });
  const fish = ['#ff8a3a', '#ffd84a', '#5ad0ff', '#ff5a8a'];
  for (let i = 0; i < 10; i++) k.part('sphere', [rng.range(-3.2, 3.2) * scale, rng.range(1.6, 3.6), rng.range(-1.1, 1.1)], [0.5, 0.28, 0.18], fish[i % 4], { m: 'glow' });
  k.box([0, 0.6 + H + 0.1, 0], [W + 0.3, 0.2, D + 0.3], '#2a3440');
  k.box([0, 0.5, D / 2 + 1.0], [W, 0.08, 0.08], theme.metal || '#8a96a8');
  for (const x of [-W / 2, 0, W / 2]) k.box([x, 0.25, D / 2 + 1.0], [0.08, 0.5, 0.08], theme.metal || '#8a96a8');
  k.tags?.add('aquarium'); k.tags?.add('fish');
}
// A playground: a sand yard with a slide, swings, a climbing frame and a seesaw (the things asked are always in it).
export function playgroundYard(k, theme, rng, parts, small = false) {
  // the small yard (where 13 m of clear floor is not found) keeps three of them close together
  const tiny = small === 'tiny';
  const W = tiny ? 10 : small ? 10 : 12.6, D = tiny ? 5 : small ? 8.2 : 9.6;
  k.box([0, 0.03, 0], [W, 0.06, D], '#e6d2a0');
  for (const [x, z, len, ax] of [[0, -D / 2, W, 'x'], [-W / 2, 0, D, 'z'], [W / 2, 0, D, 'z']]) k.box([x, 0.2, z], ax === 'x' ? [len, 0.4, 0.2] : [0.2, 0.4, len], shade(theme.wood || '#7a5034', 1.1));
  const spots = tiny ? [[-2.5, -0.2], [2.5, -0.2]] : small ? [[-2.5, -1.7], [2.5, -1.7], [-2.5, 2.1]] : [[-3.6, -1.8], [3.4, -1.8], [-3.6, 2.4], [3.4, 2.6]];
  parts = parts.slice(0, spots.length);
  parts.slice(0, 4).forEach((build, i) => k.at(spots[i][0], 0, spots[i][1], 0, kk => build(kk, theme, rng)));
  if (!tiny) k.at(small ? 2.5 : 0, 0, small ? 2.3 : 4.2, 0, kk => { kk.box([0, 0.12, 0], [2.6, 0.24, 1.6], '#d8c08a'); kk.box([0, 0.25, 0], [2.8, 0.1, 0.12], '#c8a060'); });
  k.tags?.add('playground');
}

// A pirate ship (海賊船) as a centre piece: a wooden hull on its keel blocks, a deck with a cabin at the stern, three
// masts with square sails, rigging, a skull flag, and a treasure chest on deck.
export function pirateShip(k, theme, rng, size = 6) {
  const L = Math.min(size * 2.4, 17), B = L * 0.3, wood = '#6a4228', dark = '#4a2c1a', sail = '#efe6d0';
  for (const x of [-L * 0.3, 0, L * 0.3]) k.solid([x, 0.4, 0], [1.2, 0.8, B * 0.5], '#5a5a5a');
  k.solid([0, 2.0, 0], [L, 2.4, B], wood);
  k.part('wedge', [L / 2 + 1.4, 2.0, 0], [B, 2.4, 2.8], wood, { ry: -Math.PI / 2 });
  k.box([0, 3.25, 0], [L + 0.2, 0.15, B + 0.2], dark);
  for (const z of [-B / 2, B / 2]) k.box([0, 3.6, z], [L, 0.6, 0.15], dark);
  for (let i = 0; i < 6; i++) for (const z of [-B / 2 - 0.05, B / 2 + 0.05]) k.box([-L / 2 + 1.6 + i * (L - 3) / 5, 2.2, z], [0.5, 0.5, 0.06], '#222222');
  k.solid([-L / 2 + 1.8, 4.4, 0], [3.2, 2.2, B - 0.4], shade(wood, 1.1));
  k.box([-L / 2 + 1.8, 5.6, 0], [3.4, 0.2, B - 0.2], dark);
  [[-L * 0.12, 10], [L * 0.18, 12], [L * 0.38, 8]].forEach(([x, h], i) => {
    k.cyl([x, 3.3 + h / 2, 0], [0.32, h, 0.32], dark, { seg: 8 });
    for (const [y, w] of [[3.3 + h * 0.42, B * 1.5], [3.3 + h * 0.75, B * 1.2]]) { k.box([x, y + h * 0.13, 0], [0.12, h * 0.26, w], sail); k.box([x, y + h * 0.26, 0], [0.18, 0.18, w + 0.4], dark); }
    if (i === 1) k.box([x + 0.7, 3.3 + h + 0.4, 0], [1.4, 0.8, 0.04], '#1a1a1a');
    k.box([x + 2.4, 3.3 + h * 0.55, 0], [0.05, h * 0.9, 0.05], '#3a3a3a', { rz: 0.45 });
  });
  k.at(L * 0.05, 3.3, B * 0.2, 0, kk => { kk.box([0, 0.3, 0], [1.1, 0.6, 0.7], '#8a5a2a'); kk.box([0, 0.66, 0], [1.15, 0.12, 0.75], '#d8b04a'); });
  k.tags?.add('pirate_ship'); k.tags?.add('ship'); k.tags?.add('deck');
  return { top: 16 };
}
export const pirateShipFoot = size => { const L = Math.min(size * 2.4, 17); return [L + 4.6, L * 0.3 + 1.6]; };

// ---- round 3 (2026-11-17) ----
// A liner (客船) as a centre piece: a navy hull with a white band, three tiers of white decks with windows, two red
// funnels with black tops, a mast at the bow.
export function linerShip(k, theme, rng, size = 6) {
  const L = Math.min(size * 2.6, 18), B = L * 0.26, white = '#f4f4f0', navy = '#1f3a5e', red = '#c8382a';
  for (const x of [-L * 0.3, 0, L * 0.3]) k.solid([x, 0.4, 0], [1.2, 0.8, B * 0.5], '#5a5a5a');
  k.solid([0, 1.9, 0], [L, 2.2, B], navy);
  k.part('wedge', [L / 2 + 1.3, 1.9, 0], [B, 2.2, 2.6], navy, { ry: -Math.PI / 2 });
  k.box([0, 2.9, 0], [L + 0.1, 0.3, B + 0.1], white);
  [[L * 0.8, 1.6], [L * 0.6, 1.4], [L * 0.38, 1.3]].forEach(([len, h], i) => {
    const y = 3.05 + i * 1.5;
    k.solid([-L * 0.05, y + h / 2, 0], [len, h, B * (0.86 - i * 0.12)], white);
    for (let j = 0; j < Math.floor(len / 1.1); j++) for (const s of [-1, 1]) k.box([-L * 0.05 - len / 2 + 0.6 + j * 1.1, y + h * 0.55, s * (B * (0.43 - i * 0.06) + 0.02)], [0.6, 0.45, 0.04], theme.mood === 'night' ? '#ffe9a0' : '#2f4a6a', theme.mood === 'night' ? { m: 'glow' } : undefined);
  });
  for (const x of [-L * 0.12, L * 0.08]) { k.cyl([x, 9.6, 0], [1.3, 3.2, 1.3], red, { seg: 12 }); k.cyl([x, 11.3, 0], [1.35, 0.4, 1.35], '#1a1a1a', { seg: 12 }); }
  k.cyl([L * 0.4, 5.6, 0], [0.18, 5, 0.18], white, { seg: 6 });
  k.tags?.add('liner'); k.tags?.add('ship'); k.tags?.add('deck');
  return { top: 11.6 };
}
export const linerShipFoot = size => { const L = Math.min(size * 2.6, 18); return [L + 4.2, L * 0.26 + 1.6]; };
// A rocket on its launch pad (宇宙基地): a concrete pad, a white rocket with fins and a red nose, the gantry tower beside it.
export function rocketPad(k, theme, rng, size = 6) {
  const s = Math.max(0.9, Math.min(size / 6, 1.3)), H = 14 * s;
  k.solid([0, 0.3, 0], [9 * s, 0.6, 9 * s], '#9a9a9e');
  k.box([0, 0.62, 0], [3 * s, 0.04, 3 * s], '#2a2a2a');
  k.cyl([0, 0.6 + H / 2, 0], [2 * s, H, 2 * s], '#f4f4f0', { seg: 16 });
  k.collider([0, 0.6 + H / 2, 0], [2 * s, H, 2 * s], false);
  k.part('cone', [0, 0.6 + H + 1.5 * s, 0], [2 * s, 3 * s, 2 * s], '#c8382a', { seg: 16 });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box([Math.cos(a) * 1.2 * s, 0.6 + 1.4 * s, Math.sin(a) * 1.2 * s], [0.12, 2.6 * s, 1.4 * s], '#c8382a', { ry: -a }); }
  k.box([0, 0.6 + H * 0.6, 1.02 * s], [0.9 * s, 1.6 * s, 0.04], '#2a4a8a');
  k.solid([3.2 * s, 0.6 + (H + 2) / 2, 0], [1.4 * s, H + 2, 1.4 * s], theme.accent?.[1] || '#e0a030');
  for (let y = 2; y < H; y += 3) k.box([2.2 * s, 0.6 + y, 0], [1.4 * s, 0.25, 0.4], theme.accent?.[1] || '#e0a030');
  k.tags?.add('rocket'); k.tags?.add('spaceport');
  return { top: 0.6 + H + 3 * s };
}
export const rocketPadFoot = size => { const s = Math.max(0.9, Math.min(size / 6, 1.3)); return [9 * s + 1, 9 * s + 1]; };
// A cow paddock (牧場): a wooden fence round grass, three cows, a hay bale and a little red barn.
export function cowPaddock(k) {
  k.box([0, 0.03, 0], [8.4, 0.06, 6.4], '#7aa84a');
  for (const [x, z, len, ax] of [[0, -3.2, 8.4, 'x'], [0, 3.2, 8.4, 'x'], [-4.2, 0, 6.4, 'z'], [4.2, 0, 6.4, 'z']]) {
    k.solid([x, 0.5, z], ax === 'x' ? [len, 1.0, 0.1] : [0.1, 1.0, len], '#f0e8d8');
  }
  k.solid([2.6, 1.2, -1.6], [2.4, 2.4, 2.2], '#b8382a');
  k.part('gable', [2.6, 2.9, -1.6], [2.8, 1.0, 2.6], '#4a3a30');
  k.box([2.6, 1.0, -0.48], [1.0, 1.6, 0.04], '#f0e8d8');
  k.cyl([-2.6, 0.5, -2.0], [1.0, 1.0, 1.0], '#e0c060', { rx: Math.PI / 2, seg: 12 });
  for (const [x, z, ry] of [[-1.6, 0.8, 0.3], [0.6, 1.6, -0.5], [-2.8, 1.8, 1.2]]) k.at(x, 0, z, ry, kk => {
    for (const [lx, lz] of [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]]) kk.cyl([lx, 0.35, lz], [0.14, 0.7, 0.14], '#f4f4f0', { seg: 6 });
    kk.box([0, 0.95, 0], [1.4, 0.65, 0.7], '#f4f4f0');
    for (const [px, pz] of [[-0.3, 0.36], [0.35, -0.36], [0.1, 0.36]]) kk.box([px, 1.0, pz], [0.4, 0.35, 0.02], '#2a2a2a');
    kk.box([0.85, 1.15, 0], [0.45, 0.45, 0.45], '#f4f4f0');
    kk.box([1.1, 1.05, 0], [0.12, 0.25, 0.35], '#e8a8a0');
  });
  k.collider([-1.3, 0.6, 1.4], [4, 1.2, 2], false);
  k.tags?.add('cow'); k.tags?.add('farm');
}
// A wind turbine (風力発電): a tall white tower, the nacelle and three long blades (they turn), on a small concrete pad.
export function windTurbine(k, theme, rng) {
  const H = 16 + rng.range(-1, 2);
  k.cyl([0, 0.2, 0], [2, 0.4, 2], '#b0b0b0', { seg: 12 });
  k.cyl([0, H / 2, 0], [0.7, H, 0.7], '#f4f4f0', { seg: 10, taper: 0.6 });
  k.collider([0, H / 2, 0], [0.7, H, 0.7], false);
  k.box([0, H + 0.4, 0.2], [0.9, 0.9, 2.2], '#f4f4f0');
  const a = k.anim({ type: 'spin', axis: 'z', speed: 0.5 + rng.range(0, 0.3), center: [0, H + 0.4, 1.4] });
  for (let i = 0; i < 3; i++) k.box([0, H + 0.4, 1.4], [0.35, 13, 0.12], '#f4f4f0', { rz: i * Math.PI * 2 / 3, a });
  k.part('sphere', [0, H + 0.4, 1.45], [0.6, 0.6, 0.6], '#f4f4f0', { a });
  k.tags?.add('turbine'); k.tags?.add('wind_turbine');
}
// Hot-air balloons floating over the island (backdrop: no colliders): striped envelopes with baskets.
export function balloonsBackdrop(k, bounds) {
  const w = bounds.x1 - bounds.x0, d = bounds.z1 - bounds.z0;
  const stripes = [['#e8483a', '#ffd84a'], ['#3a8ae8', '#f4f4f0'], ['#5ac05a', '#ff9a3a'], ['#c85ac8', '#ffd84a'], ['#ff7a3a', '#3ac0c0']];
  for (let i = 0; i < 5; i++) {
    const x = bounds.x0 + w * (0.15 + i * 0.18), z = bounds.z0 + d * (0.2 + (i % 3) * 0.25), y = 16 + (i % 3) * 5, [c1, c2] = stripes[i];
    k.part('sphere', [x, y, z], [5.2, 6, 5.2], c1, { shadow: false });
    for (const r of [-0.6, 0.6]) k.part('sphere', [x, y, z], [5.3 * Math.abs(Math.cos(r)), 6.05, 2], c2, { ry: r, shadow: false });
    k.part('cone', [x, y - 3.6, z], [2.4, 1.6, 2.4], c1, { rx: Math.PI, shadow: false });
    k.box([x, y - 5.3, z], [1.1, 0.9, 1.1], '#8a5a2a', { shadow: false });
  }
  k.tags?.add('hot_air_balloon');
}

// ---- round 4 (2026-11-17): small things asked for become a place you can see ----
// Each builds the asked things on a ground patch that reads from the overview (prominence.js counts the patch).
// A graveyard: dark soil inside a low stone wall (open at +z), graves in rows, a bare tree.
export function graveyard(k, theme, rng, graveBuild, small = false) {
  const W = small ? 7 : 10, D = small ? 6 : 8, cols = small ? 3 : 4, rows = small ? 2 : 3;
  k.box([0, 0.03, 0], [W, 0.06, D], '#4f463e');
  for (const [x, z, len, ax] of [[0, -D / 2, W, 'x'], [-W / 2, 0, D, 'z'], [W / 2, 0, D, 'z'], [-(W / 2 + 1.25) / 2, D / 2, W / 2 - 1.25, 'x'], [(W / 2 + 1.25) / 2, D / 2, W / 2 - 1.25, 'x']]) k.solid([x, 0.4, z], ax === 'x' ? [len, 0.8, 0.4] : [0.4, 0.8, len], '#8a8680');
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) k.at(-(cols - 1) * 1.1 + i * 2.2, 0, -(rows - 1) + j * 2.0 - 0.4, 0, kk => graveBuild(kk, theme, rng));
  if (!small) { k.cyl([4, 1.6, -3], [0.3, 3.2, 0.3], '#3a2e2a'); k.cyl([4.4, 2.8, -3], [0.15, 1.2, 0.15], '#3a2e2a', { rz: -0.8 }); }
  k.tags?.add('grave');
}
// An approach lined with stone lanterns: a gravel path with a row of lanterns on each side.
export function lanternWalk(k, theme, rng, lanternBuild, n = 6) {
  k.box([0, 0.03, 0], [n * 2.5 - 1, 0.06, 3.0], '#c8c0b0');
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.at(-(n - 1) * 1.25 + i * 2.5, 0, s * 2.0, 0, kk => lanternBuild(kk, theme, rng));
  k.tags?.add('stone_lantern');
}
// A row of torii one after another over a path (a thousand torii): walked through along z.
export function toriiRow(k, theme, rng, toriiBuild, n = 8) {
  k.box([0, 0.03, 0], [3.6, 0.06, n * 2 - 0.4], '#b8a890');
  for (let i = 0; i < n; i++) k.at(0, 0, -(n - 1) + i * 2.0, 0, kk => toriiBuild(kk, theme, rng));
  k.tags?.add('torii');
}
// A fountain plaza: a round paved square with the fountain in the middle and benches round it.
export function fountainPlaza(k, theme, rng, fountainBuild, sc = 1) {
  k.cyl([0, 0.03, 0], [10.4 * sc, 0.06, 10.4 * sc], shade(theme.plaza || '#c8b89a', 1.05), { seg: 28 });
  k.cyl([0, 0.05, 0], [10.6 * sc, 0.04, 10.6 * sc], shade(theme.plaza || '#c8b89a', 0.85), { seg: 28 });
  fountainBuild(k, theme, rng);
  if (sc >= 1) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.at(Math.cos(a) * 4.2, 0, Math.sin(a) * 4.2, -a + Math.PI / 2, kk => { kk.solid([0, 0.25, 0], [1.8, 0.5, 0.6], shade(theme.wood || '#7a5034', 1)); }); }
  k.tags?.add('fountain'); k.tags?.add('plaza');
}
// A hoard of treasure: an open chest on a heap of gold coins, smaller chests on the sand.
export function treasureHoard(k, theme, rng, chestBuild, sc = 1) {
  k.box([0, 0.03, 0], [8.4 * sc, 0.06, 6.4 * sc], '#e0c890');
  for (let i = 0; i < 22; i++) { const a = rng.range(0, Math.PI * 2), r = rng.range(0, 2.6 * sc); k.part('sphere', [Math.cos(a) * r, 0.15 + (1.8 - r) * 0.25, Math.sin(a) * r], [0.9, 0.5, 0.9], '#e8c23a'); }
  k.at(0, 0.6, 0, 0, kk => chestBuild(kk, theme, rng));
  for (const [x, z, ry] of [[-2.8, 1.8, 0.4], [2.9, -2.0, -0.6], [3.0, 1.9, 0.9], [-3.0, -1.9, -0.3]]) k.at(x * sc, 0, z * sc, ry, kk => chestBuild(kk, theme, rng));
  k.collider([0, 0.5, 0], [3, 1.0, 3], false);
  k.tags?.add('treasure');
}

// ---- round 4: new things ----
// A snowman: three snowballs, a bucket hat, a carrot nose, stick arms and a scarf.
export function snowman(k, theme, rng) {
  k.part('sphere', [0, 0.6, 0], [1.3, 1.2, 1.3], '#fbfcff');
  k.part('sphere', [0, 1.45, 0], [0.95, 0.9, 0.95], '#fbfcff');
  k.part('sphere', [0, 2.1, 0], [0.7, 0.68, 0.7], '#fbfcff');
  k.collider([0, 1.1, 0], [1.2, 2.2, 1.2], false);
  k.cyl([0, 2.55, 0], [0.5, 0.4, 0.5], rng.pick(['#c8382a', '#2a5ac8', '#3a3a3a']), { seg: 10 });
  k.part('cone', [0, 2.1, 0.42], [0.12, 0.35, 0.12], '#ff8a2a', { rx: Math.PI / 2 });
  k.cyl([0, 1.8, 0], [0.98, 0.16, 0.98], rng.pick(['#e83a5a', '#3ac05a', '#ffd84a']), { seg: 12 });
  for (const s of [-1, 1]) k.box([s * 0.75, 1.6, 0], [0.7, 0.06, 0.06], '#5a3a2a', { rz: s * 0.5 });
  k.tags?.add('snowman');
}
// A dinosaur skeleton on a museum plinth (centre piece): long neck and tail, ribs, four legs.
export function dinosaurFossil(k, theme, rng, size = 6) {
  const s = Math.max(0.9, Math.min(size / 6, 1.3)), bone = '#efe6cc', stone = '#8a8680';
  k.solid([0, 0.4, 0], [13 * s, 0.8, 5.4 * s], stone);
  k.box([0, 0.85, 2.75 * s], [3, 0.4, 0.06], '#3a3a3a');
  const spine = [[-6, 2.6], [-4.5, 3.6], [-3, 4.4], [-1.5, 4.8], [0, 4.9], [1.5, 4.8], [2.8, 5.6], [3.8, 6.8], [4.6, 8.0], [5.3, 8.8]];
  for (let i = 0; i + 1 < spine.length; i++) {
    const [x0, y0] = spine[i], [x1, y1] = spine[i + 1];
    k.box([(x0 + x1) / 2 * s, (y0 + y1) / 2 * s + 0.8, 0], [Math.hypot(x1 - x0, y1 - y0) * s, 0.35 * s, 0.35 * s], bone, { rz: Math.atan2(y1 - y0, x1 - x0) });
  }
  k.box([6.0 * s, 9.0 * s + 0.8, 0], [1.4 * s, 0.7 * s, 0.6 * s], bone);
  for (let i = 0; i < 6; i++) { const x = (-2.4 + i * 0.9) * s; k.box([x, 3.6 * s + 0.8, 0], [0.16 * s, 2.2 * s, 2.2 * s], bone); }
  for (const [x, z] of [[-2.4, -0.9], [-2.4, 0.9], [2.0, -0.9], [2.0, 0.9]]) k.cyl([x * s, 2.6 * s / 2 + 0.8, z * s], [0.35 * s, 2.6 * s, 0.35 * s], bone, { seg: 8 });
  k.collider([0, 3.5 * s, 0], [12 * s, 5.4 * s, 2.6 * s], false);
  k.tags?.add('dinosaur');
  return { top: 10 * s + 0.8 };
}
export const dinosaurFoot = size => { const s = Math.max(0.9, Math.min(size / 6, 1.3)); return [13 * s + 1, 5.4 * s + 1]; };
// A castle gate with a drawbridge: two round towers, the gate arch, the lowered bridge over a strip of moat water.
export function drawbridgeGate(k, theme) {
  const stone = shade(theme.wall?.[0] || '#9a948a', 0.95);
  for (const s of [-1, 1]) { k.cyl([s * 2.6, 3.2, -1.2], [2.4, 6.4, 2.4], stone, { seg: 12 }); k.part('cone', [s * 2.6, 7.4, -1.2], [2.8, 2.0, 2.8], theme.roof?.[0] || '#4a4a6a', { seg: 12 }); }
  k.solid([0, 4.6, -1.2], [2.8, 2.2, 2.0], stone);
  k.box([0, 2.0, -0.18], [2.4, 3.0, 0.06], '#2a2420');
  k.box([0, -0.2, 2.4], [7.4, 0.3, 3.4], theme.water || '#4a7aa8', { m: 'water', shadow: false });
  k.box([0, 0.1, 2.4], [2.4, 0.2, 3.6], shade(theme.wood || '#7a5034', 0.9));
  for (const s of [-1, 1]) k.box([s * 1.1, 2.6, 1.0], [0.06, 0.06, 3.4], '#3a3a3a', { rx: 0.75 });
  k.collider([-2.6, 3.2, -1.2], [2.4, 6.4, 2.4], false); k.collider([2.6, 3.2, -1.2], [2.4, 6.4, 2.4], false);
  k.tags?.add('drawbridge'); k.tags?.add('gate');
}
// A construction site: a steel frame of three floors, a small tower crane, a pile of girders and traffic cones.
export function constructionSite(k) {
  const steel = '#d88a2a', grey = '#8a8a90';
  k.box([0, 0.03, 0], [9.6, 0.06, 7.6], '#9a8a70');
  for (const x of [-3, 0, 3]) for (const z of [-1.6, 0]) k.solid([x, 4.5, z], [0.3, 9, 0.3], steel);
  for (let f = 1; f <= 3; f++) { for (const z of [-1.6, 0]) k.box([0, f * 3, z], [6.4, 0.25, 0.25], steel); for (const x of [-3, 0, 3]) k.box([x, f * 3, -0.8], [0.25, 0.25, 1.8], steel); }
  k.solid([4.2, 6, 2.6], [0.6, 12, 0.6], '#e0c030');
  k.box([2.2, 12.2, 2.6], [8, 0.5, 0.5], '#e0c030');
  k.box([-1.4, 9.6, 2.6], [0.05, 5, 0.05], '#333333');
  for (let i = 0; i < 4; i++) k.solid([-2.6 + i * 0.2, 0.2 + i * 0.3, 3.0], [3.6, 0.28, 0.4], grey);
  for (const [x, z] of [[3.8, -3.2], [2.6, -3.4], [-4.2, 3.2]]) k.part('cone', [x, 0.35, z], [0.45, 0.7, 0.45], '#ff6a1a');
  k.tags?.add('construction'); k.tags?.add('crane');
}
// A cave mouth: a great arch of rock with hanging stalactites, walked under (only its two feet block).
export function caveMouth(k, theme, rng, scale=1) {
  const first=k.parts.length,collision=k.colliders.length,origin=k.world([0,0,0]);
  const rock = rng.pick(theme.rock || ['#6a6458']), dark = shade(rock, 0.6);
  for (const s of [-1, 1]) { k.part('rock', [s * 3.6, 2.6, 0], [2.6, 5.2, 4.2], rock, { m: 'rock' }); k.collider([s * 3.6, 2.6, 0], [2.2, 5.2, 3.8], false); }
  k.part('rock', [0, 5.8, 0], [10, 2.4, 4.6], rock, { m: 'rock' });
  k.part('rock', [0, 7.0, -0.6], [8, 1.6, 3.6], dark, { m: 'rock' });
  for (let i = 0; i < 6; i++) k.part('cone', [-2 + i * 0.8, 4.3, rng.range(-1.2, 1.2)], [0.35, 1.2 + (i % 3) * 0.3, 0.35], shade(rock, 1.15), { rx: Math.PI });
  k.box([0, 0.03, 0], [5, 0.06, 4.4], dark);
  k.tags?.add('cave');
  if(scale!==1)for(const part of [...k.parts.slice(first),...k.colliders.slice(collision)]){
    part.p=part.p.map((v,i)=>origin[i]+(v-origin[i])*scale);part.s=part.s.map(v=>v*scale);
  }
}

// A short row of paper lanterns on posts along a path, strung together (提灯の並ぶ小道).
export function lanternLane(k, theme, rng, lanternBuild) {
  k.box([0, 0.03, 0], [12, 0.06, 2.8], shade(theme.path || '#c8b89a', 0.95));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.at(-5 + i * 2, 0, s * 1.8, 0, kk => lanternBuild(kk, theme, rng));
  for (const s of [-1, 1]) k.box([0, 2.6, s * 1.8], [10.4, 0.04, 0.04], '#3a2a20');
  k.tags?.add('lantern');
}
// A little snowy square with snowmen (雪だるまの広場).
export function snowmanSquare(k, theme, rng, snowmanBuild) {
  k.box([0, 0.03, 0], [8, 0.06, 6.4], '#f4f8fc');
  for (const [x, z] of [[-2.6, -1.6], [0, -2], [2.6, -1.4], [-1.4, 1.6], [1.6, 1.8]]) k.at(x, 0, z, rng.range(-0.6, 0.6), kk => snowmanBuild(kk, theme, rng));
  k.tags?.add('snowman');
}

// A rail yard (the train asked for, standing on its ballast with a platform edge and a signal): reads as a railway.
export function railYard(k, theme, rng, trainBuild) {
  k.box([0, 0.03, 0], [17.6, 0.06, 5.2], '#8f8a80');
  trainBuild(k, theme, rng);
  k.solid([0, 0.45, 2.1], [14, 0.9, 1.0], shade(theme.plaza || '#c8b89a', 0.95));
  k.cyl([-8, 1.6, -1.8], [0.15, 3.2, 0.15], '#3a3a3a'); k.box([-8, 3.1, -1.8], [0.5, 0.9, 0.3], '#2a2a2a'); k.part('sphere', [-8, 3.3, -1.62], [0.22, 0.22, 0.1], '#e83a3a', { m: 'glow' });
  k.tags?.add('train'); k.tags?.add('rail');
}
// A coral garden on the sea floor with schools of fish over it.
export function fishGarden(k, theme, rng, fishBuild) {
  k.box([0, 0.03, 0], [8.4, 0.06, 6.4], '#d8c89a');
  for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 2.4 + (i % 2); k.part('sphere', [Math.cos(a) * r, 0.5, Math.sin(a) * r * 0.7], [0.9, 1.0, 0.9], ['#ff7a8a', '#ffb04a', '#c85ac8'][i % 3]); }
  for (const [x, z] of [[-1.8, -1], [1.6, 0.8], [0, -0.2]]) k.at(x, 0, z, rng.range(0, 6), kk => fishBuild(kk, theme, rng));
  k.tags?.add('fish');
}
