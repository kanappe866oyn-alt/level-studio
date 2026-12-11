// Stage 3 of the finishing work (2026-11-16): parts the yardsticks reported as 「この部品はまだありません」 and the user's
// list (graveyard and horizontal bar came in stage 2): a shrine and its torii, stone lanterns, a station and a train,
// playground equipment, a merry-go-round, a roller-coaster track, more fountains, fish, a treasure chest, parked cars.
// Built from the kit's shapes (no models), each with its tag (tags.js) so the yardsticks can judge them.
import { shade } from './kit.js';

// ---- centre pieces (kit.js landmark kinds) ----
// A shrine: a raised hall with a sweeping roof, steps, offering box and a torii in front (+z).
export function shrine(k, theme, rng, size = 6) {
  // a main hall large enough to be a scene's subject (about 11 m to the ridge at the usual size 6)
  const w = Math.min(size * 1.35, 9.5), d = w * 0.8, H = 4.4;
  const red = '#c8382a', wood = theme.wood || '#7a5034';
  k.solid([0, 0.5, 0], [w + 2.4, 1, d + 2.4], shade(theme.rock?.[0] || '#8a8680', 1));
  k.solid([0, 1 + H / 2, 0], [w, H, d], shade(wood, 1.05));
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) k.cyl([x, 1 + H / 2, z], [0.5, H, 0.5], red, { seg: 8 });
  k.box([0, 1 + H + 0.2, 0], [w + 0.6, 0.4, d + 0.6], red);
  k.part('gable', [0, 1 + H + 0.4 + 2.2, 0], [w + 3, 4.4, d + 3.2], theme.roof?.[0] || '#3a3a40');
  k.box([0, 1 + H + 0.4 + 4.5, 0], [w + 3.4, 0.4, 0.6], shade(theme.roof?.[0] || '#3a3a40', 0.7));
  for (const s of [-1, 1]) k.box([s * (w / 2 + 1.6), 1 + H + 0.4 + 4.6, 0], [0.3, 1.2, 0.3], shade(theme.roof?.[0] || '#3a3a40', 0.7), { rz: s * 0.4 });
  k.box([0, 1 + H / 2, d / 2 + 0.06], [w * 0.6, H * 0.7, 0.08], '#f6efe0');
  k.solid([0, 1.35, d / 2 + 1.0], [1.4, 0.7, 0.7], shade(wood, 0.8));
  for (let i = 0; i < 3; i++) k.floor([0, 0.17 + i * 0.33, d / 2 + 1.7 + (2 - i) * 0.45], [2.4, 0.33, 0.5], shade(theme.rock?.[0] || '#8a8680', 1.1));
  k.at(0, 0, d / 2 + 4.6, 0, kk => torii(kk, theme, 4.2));
  k.tags?.add('shrine');
  return { top: 1 + H + 5.2 };
}
// A torii: two red posts, a black lintel with upturned ends and a tie beam. Walked through (only the posts block).
export function torii(k, theme, w = 3.4) {
  const red = '#c8382a', h = w * 1.15;
  for (const s of [-1, 1]) { k.cyl([s * w / 2, h / 2, 0], [0.34, h, 0.34], red, { seg: 10 }); k.collider([s * w / 2, h / 2, 0], [0.4, h, 0.4], false); k.cyl([s * w / 2, 0.15, 0], [0.5, 0.3, 0.5], '#2a2a2a', { seg: 10 }); }
  k.box([0, h - 0.6, 0], [w + 0.4, 0.26, 0.3], red);
  k.box([0, h + 0.05, 0], [w + 1.4, 0.32, 0.46], '#2a2522');
  for (const s of [-1, 1]) k.box([s * (w / 2 + 0.75), h + 0.18, 0], [0.4, 0.2, 0.46], '#2a2522', { rz: s * 0.25 });
  k.box([0, h - 0.3, 0.02], [0.4, 0.5, 0.32], red);
  k.tags?.add('torii');
}
// A stone lantern (石灯籠): base, post, fire box (lit at night), roof and finial.
export function stoneLantern(k, theme) {
  const c = '#9a968c';
  k.solid([0, 0.15, 0], [0.9, 0.3, 0.9], shade(c, 0.9));
  k.cyl([0, 0.75, 0], [0.32, 0.9, 0.32], c, { seg: 8 });
  k.box([0, 1.25, 0], [0.75, 0.12, 0.75], c);
  k.box([0, 1.55, 0], [0.55, 0.5, 0.55], theme.mood === 'night' || theme.mood === 'sunset' ? '#ffd27a' : '#e8e2d2', theme.mood === 'night' || theme.mood === 'sunset' ? { m: 'glow' } : undefined);
  k.part('pyr', [0, 2.0, 0], [1.0, 0.4, 1.0], shade(c, 0.85), { ry: Math.PI / 4 });
  k.part('sphere', [0, 2.3, 0], [0.22, 0.26, 0.22], c);
  k.collider([0, 1.1, 0], [0.7, 2.2, 0.7], false);
  k.tags?.add('stone_lantern');
}
// A small station: a platform (walkable, with steps), a shelter roof on posts, a waiting bench, a name board and a
// short stretch of track along its front (+z).
export function station(k, theme, rng, size = 6) {
  const L = Math.min(size * 2, 14), w = 3.2;
  k.floor([0, 0.45, 0], [L, 0.9, w], shade(theme.plaza || '#b8b0a0', 0.95));
  k.box([0, 0.92, w / 2 - 0.2], [L, 0.05, 0.3], '#f0d040');
  for (let i = 0; i < 3; i++) k.floor([-L / 2 - 0.35 - i * 0.4, 0.15 + i * 0.3 - 0.15, 0], [0.4, 0.3 + i * 0.3, 2.4], shade(theme.plaza || '#b8b0a0', 1.05));
  for (const x of [-L / 2 + 1.5, 0, L / 2 - 1.5]) k.cyl([x, 2.3, -0.6], [0.2, 2.8, 0.2], theme.metal || '#5a6070', { seg: 8 });
  k.box([0, 3.75, -0.2], [L - 1, 0.18, 2.6], theme.roof?.[0] || '#5a6f80', { rx: -0.08 });
  k.solid([2, 1.15, -1.0], [2.2, 0.5, 0.5], shade(theme.wood || '#8a6a4a', 1));
  k.box([-2.5, 2.5, -0.6], [2.4, 0.6, 0.1], '#ffffff');
  k.box([-2.5, 2.5, -0.54], [2.0, 0.12, 0.04], '#2f5a8a');
  // a train standing at the platform (「電車が止まっている駅」)
  k.at(0, 0, w / 2 + 2.2, 0, kk => { track(kk, theme, L + 6); kk.at(0, 0, 0, 0, k3 => train(k3, theme, rng, L >= 14 ? 2 : 1)); });
  k.tags?.add('station');
  return { top: 4 };
}
// A straight stretch of track: sleepers and two rails (looks only).
export function track(k, theme, L = 12) {
  k.box([0, 0.06, 0], [L, 0.12, 2.6], shade(theme.ground || '#9d9a93', 0.75));
  for (let x = -L / 2 + 0.4; x < L / 2; x += 0.9) k.box([x, 0.16, 0], [0.3, 0.1, 2.2], shade(theme.wood || '#7a5a3a', 0.8));
  for (const z of [-0.7, 0.7]) k.box([0, 0.26, z], [L, 0.1, 0.1], '#8a8e94');
  k.tags?.add('rail');
}
// A train: two cars on a stretch of track (blocks; the roof is walkable for a parkour route).
export function train(k, theme, rng, cars = 2) {
  track(k, theme, cars === 1 ? 8.6 : 16);
  const body = rng.pick(['#e8e4dc', '#2f7a4a', '#c8382a', '#2f5a9a']), band = rng.pick(theme.accent || ['#f0b030']);
  for (const x of cars === 1 ? [0] : [-3.6, 3.6]) {
    k.floor([x, 1.8, 0], [7, 2.6, 2.6], body);
    k.box([x, 1.2, 1.31], [7, 0.3, 0.04], band); k.box([x, 1.2, -1.31], [7, 0.3, 0.04], band);
    for (let i = 0; i < 4; i++) for (const z of [1.32, -1.32]) k.box([x - 2.4 + i * 1.6, 2.3, z], [1.0, 0.7, 0.04], theme.mood === 'night' ? '#ffe6a0' : '#4f6f88', theme.mood === 'night' ? { m: 'glow' } : undefined);
    k.box([x, 3.18, 0], [6.8, 0.16, 2.3], shade(body, 0.85));
    for (const xx of [x - 2.4, x + 2.4]) for (const z of [-0.8, 0.8]) k.cyl([xx, 0.45, z], [0.6, 0.18, 0.6], '#2a2a2a', { rx: Math.PI / 2, seg: 12 });
  }
  k.tags?.add('train');
}

// ---- playground ----
// a sand pad under each piece of equipment: from the overview the playground reads as a patch of sand, not as thin bars
const SAND = '#e3cf98';
const pad = (k, w, d) => { const p = k.box([0, 0.02, 0], [w, 0.04, d], SAND); p.pat = 0; const e = k.box([0, 0.035, 0], [w + 0.3, 0.03, d + 0.3], shade(SAND, 0.82)); e.pat = 0; };
export function slide(k, theme, rng) {
  pad(k, 5, 1.8);
  const c = rng.pick(theme.accent || ['#e8344e']), m = theme.metal || '#9aa0a8';
  k.floor([-1.3, 1.5, 0], [1.2, 0.15, 1.2], c);
  for (const x of [-1.85, -0.75]) for (const z of [-0.55, 0.55]) k.cyl([x, 0.75, z], [0.1, 1.5, 0.1], m, { seg: 6 });
  for (let i = 0; i < 5; i++) k.box([-2.05, 0.3 + i * 0.3, 0], [0.08, 0.06, 1.0], m);
  k.box([0.6, 0.85, 0], [3.2, 0.08, 1.0], shade(c, 1.1), { rz: -0.45 });
  for (const z of [-0.5, 0.5]) k.box([0.6, 1.0, z], [3.2, 0.25, 0.06], shade(c, 0.85), { rz: -0.45 });
  k.collider([-1.3, 0.75, 0], [1.3, 1.5, 1.3], false);
  k.tags?.add('slide'); k.tags?.add('playground');
}
export function swing(k, theme, rng) {
  pad(k, 4.6, 2.4);
  const m = theme.metal || '#9aa0a8';
  for (const x of [-1.8, 1.8]) { k.cyl([x, 1.2, -0.6], [0.12, 2.6, 0.12], m, { rx: 0.25, seg: 6 }); k.cyl([x, 1.2, 0.6], [0.12, 2.6, 0.12], m, { rx: -0.25, seg: 6 }); }
  k.cyl([0, 2.45, 0], [0.12, 3.8, 0.12], m, { rz: Math.PI / 2, seg: 6 });
  for (const x of [-0.8, 0.8]) { for (const z of [-0.2, 0.2]) k.box([x + z, 1.6, 0], [0.03, 1.7, 0.03], '#4a4a4a'); k.box([x, 0.7, 0], [0.7, 0.08, 0.35], rng.pick(theme.accent || ['#2f7fe0'])); }
  k.collider([0, 1.2, 0], [4, 2.4, 0.4], false);
  k.tags?.add('swing'); k.tags?.add('playground');
}
// A jungle gym: a 3x3x2 cube of bars; its top is a walkable grid (climbed from a low side step).
export function jungleGym(k, theme, rng) {
  pad(k, 4.6, 3.8);
  const c = rng.pick(theme.accent || ['#2f7fe0']), s = 1.1;
  for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) k.cyl([(i - 1.5) * s, 1.1, (j - 1.5) * s], [0.09, 2.2, 0.09], c, { seg: 6 });
  for (const y of [0.75, 1.5, 2.2]) for (let i = 0; i <= 3; i++) { k.box([(i - 1.5) * s, y, 0], [0.08, 0.08, 3 * s], shade(c, 1.1)); k.box([0, y, (i - 1.5) * s], [3 * s, 0.08, 0.08], shade(c, 1.1)); }
  k.collider([0, 2.15, 0], [3 * s, 0.1, 3 * s], true);
  k.collider([0, 1.0, 0], [3 * s - 0.2, 2.0, 3 * s - 0.2], false);
  k.floor([-1.5 * s - 0.5, 0.4, 0], [0.8, 0.8, 1.2], shade(c, 0.9));
  k.floor([-1.5 * s - 0.5, 1.2, 0.0], [0.6, 0.12, 0.8], shade(c, 0.9));
  k.tags?.add('jungle_gym'); k.tags?.add('playground');
}
export function seesaw(k, theme, rng) {
  pad(k, 4, 1.2);
  const c = rng.pick(theme.accent || ['#f5b52e']);
  k.solid([0, 0.3, 0], [0.4, 0.6, 0.5], theme.metal || '#9aa0a8');
  k.box([0, 0.62, 0], [3.6, 0.1, 0.4], c, { rz: 0.15 });
  for (const s of [-1, 1]) k.cyl([s * 1.5, 0.62 + s * -0.22 + 0.2, 0], [0.06, 0.4, 0.06], '#4a4a4a', { seg: 6 });
  k.tags?.add('seesaw'); k.tags?.add('playground');
}

// ---- amusement park ----
// A merry-go-round: a turning round platform with horses on poles under a striped cone roof.
export function carousel(k, theme, rng, size = 6) {
  const R = Math.min(size * 0.75, 5.5) + 0.6;
  k.cyl([0, 0.25, 0], [R * 2 + 0.6, 0.5, R * 2 + 0.6], shade(theme.trim || '#ffffff', 0.9), { seg: 24 });
  k.collider([0, 0.25, 0], [R * 1.8, 0.5, R * 1.8], false);
  const a = k.anim({ type: 'spin', axis: 'y', speed: 0.4, center: [0, 0.6, 0] });
  k.cyl([0, 0.6, 0], [R * 2, 0.2, R * 2], theme.accent?.[1] || '#2f7fe0', { seg: 24, a });
  k.cyl([0, 2.6, 0], [1.0, 4.2, 1.0], theme.trim || '#ffffff', { seg: 12, a });
  for (let i = 0; i < 8; i++) {
    const t = i * Math.PI / 4, x = Math.cos(t) * (R - 0.8), z = Math.sin(t) * (R - 0.8), y = 1.5 + (i % 2) * 0.35;
    k.cyl([x, 2.4, z], [0.08, 3.6, 0.08], '#f0d060', { seg: 6, a });
    k.box([x, y, z], [0.35, 0.6, 1.1], i % 2 ? '#ffffff' : '#f0c8a0', { ry: -t, a });
    k.box([x, y + 0.45, z + Math.cos(t) * 0.4], [0.25, 0.5, 0.3], i % 2 ? '#ffffff' : '#f0c8a0', { ry: -t, a });
  }
  k.cyl([0, 4.4, 0], [R * 2 + 0.6, 0.5, R * 2 + 0.6], theme.accent?.[2] || '#f5b52e', { seg: 24 });
  k.part('cone', [0, 6.0, 0], [R * 2 + 0.8, 2.8, R * 2 + 0.8], theme.accent?.[0] || '#e8344e', { seg: 12 });
  k.part('cone', [0, 5.4, 0], [R * 2 + 0.9, 1.0, R * 2 + 0.9], '#ffffff', { seg: 12 });
  k.cyl([0, 7.9, 0], [0.1, 1.2, 0.1], theme.metal || '#c9ced6');
  k.part('sphere', [0, 8.6, 0], [0.5, 0.5, 0.5], '#f0d060');
  k.collider([0, 2.6, 0], [R * 1.6, 5, R * 1.6], false);
  k.tags?.add('carousel');
  return { top: 8.9 };
}
// A roller-coaster track: a loop of rail on posts rising and falling over a long oval, with a train of cars.
export function coaster(k, theme, rng, scale = 1) {
  const c = rng.pick(theme.accent || ['#e8344e']), post = theme.metal || '#c9ced6';
  const A = 5.4 * scale, B = 2.6 * scale, n = 28;
  const pt = i => { const t = (i / n) * Math.PI * 2; return [Math.cos(t) * A, 3.2 + Math.sin(t * 2) * 1.6 + (Math.cos(t) > 0.6 ? 2 : 0), Math.sin(t) * B]; };
  for (let i = 0; i < n; i++) {
    const p = pt(i), q = pt(i + 1);
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], len = Math.hypot(dx, dy, dz);
    const ry = -Math.atan2(dz, dx), rz = Math.atan2(dy, Math.hypot(dx, dz));
    k.box([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [len + 0.05, 0.16, 1.0], c, { ry, rz });
    if (i % 2 === 0) k.cyl([p[0], p[1] / 2, p[2]], [0.18, p[1], 0.18], post, { seg: 6 });
  }
  for (let i = 0; i < 3; i++) { const p = pt(i + 2); k.box([p[0], p[1] + 0.45, p[2]], [1.1, 0.7, 0.9], i ? '#f0d060' : c); }
  k.collider([0, 2.5, 0], [2 * A * 0.85, 5, 2 * B * 0.7], false);
  k.tags?.add('coaster');
}

// ---- fountains ----
// A three-tier fountain (「三段の噴水」).
export function tieredFountain(k, theme) {
  const stone = theme.trim || '#cdb48e', water = theme.water || '#3cc6d0';
  k.cyl([0, 0.3, 0], [5.2, 0.6, 5.2], stone, { seg: 24 });
  k.cyl([0, 0.56, 0], [4.6, 0.06, 4.6], water, { seg: 24, m: 'water' });
  k.cyl([0, 1.4, 0], [0.7, 2.2, 0.7], stone, { seg: 10 });
  for (const [y, r] of [[1.6, 3], [2.8, 1.9], [3.8, 1.0]]) { k.cyl([0, y, 0], [r, 0.24, r], stone, { seg: 18 }); k.cyl([0, y + 0.13, 0], [r - 0.3, 0.04, r - 0.3], water, { seg: 18, m: 'water' }); }
  k.cyl([0, 3.4, 0], [0.4, 1.4, 0.4], stone, { seg: 8 });
  k.part('sphere', [0, 4.4, 0], [0.5, 0.7, 0.5], water, { m: 'water' });
  k.collider([0, 0.5, 0], [4.4, 1.0, 4.4], false);
  k.tags?.add('fountain');
}
// A fountain with a statue on a plinth in a square basin.
export function statueFountain(k, theme) {
  const stone = theme.trim || '#cdb48e', water = theme.water || '#3cc6d0';
  k.solid([0, 0.3, 0], [4.4, 0.6, 4.4], stone);
  k.box([0, 0.57, 0], [3.8, 0.06, 3.8], water, { m: 'water' });
  k.solid([0, 1.2, 0], [1.0, 1.8, 1.0], shade(stone, 0.9));
  k.cyl([0, 2.5, 0], [0.5, 1.0, 0.5], shade(stone, 1.1), { seg: 8 });
  k.part('sphere', [0, 3.2, 0], [0.45, 0.5, 0.45], shade(stone, 1.1));
  k.box([0.35, 2.9, 0], [0.7, 0.15, 0.15], shade(stone, 1.1), { rz: 0.6 });
  for (const [x, z] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) k.part('sphere', [x, 0.75, z], [0.25, 0.35, 0.25], water, { m: 'water' });
  k.tags?.add('fountain');
}

// ---- small things ----
// A school of fish hanging in the water (the sea-floor world; looks only).
export function fishSchool(k, theme, rng) {
  const c = rng.pick(['#ffb040', '#ff7a5a', '#7fd8ff', '#ffe060']);
  for (let i = 0; i < 7; i++) {
    const x = rng.range(-1.6, 1.6), y = rng.range(2.2, 4.2), z = rng.range(-1.2, 1.2);
    k.part('sphere', [x, y, z], [0.6, 0.32, 0.22], c, { shadow: false });
    k.part('cone', [x - 0.4, y, z], [0.3, 0.3, 0.06], shade(c, 0.85), { rz: Math.PI / 2, shadow: false });
  }
  k.tags?.add('fish');
}
export function treasureChest(k, theme) {
  const wood = theme.wood || '#8a5a3a';
  k.solid([0, 0.35, 0], [1.2, 0.7, 0.8], wood);
  k.part('cyl', [0, 0.72, 0], [0.8, 1.2, 0.8], shade(wood, 1.1), { rz: Math.PI / 2, seg: 12 });
  for (const x of [-0.45, 0.45]) k.box([x, 0.55, 0], [0.12, 1.1, 0.84], '#d8b040');
  k.box([0, 0.55, 0.41], [0.2, 0.25, 0.04], '#d8b040');
  for (let i = 0; i < 6; i++) k.part('sphere', [-0.4 + i * 0.16, 0.08, 0.6 + (i % 2) * 0.12], [0.16, 0.06, 0.16], '#f0d040', { m: 'glow' });
  k.tags?.add('treasure');
}
export function parkedCar(k, theme, rng) {
  // a parking bay: dark tarmac and white lines on both long sides
  const bay = k.box([0, 0.02, 0], [4.4, 0.04, 2.2], '#4a4e56'); bay.pat = 0;
  for (const z of [-1.1, 1.1]) k.box([0, 0.045, z], [4.4, 0.02, 0.12], '#f0f0f0');
  const c = rng.pick(['#c8382a', '#2f5a9a', '#e8e4dc', '#3a3a40', '#f0c040', '#4a8a5a']);
  k.solid([0, 0.6, 0], [4.0, 0.8, 1.8], c);
  k.box([-0.2, 1.3, 0], [2.2, 0.6, 1.6], shade(c, 0.95));
  k.box([-0.2, 1.3, 0], [2.24, 0.45, 1.64], theme.mood === 'night' ? '#3a4a5a' : '#4f6f88');
  for (const x of [-1.3, 1.3]) for (const z of [-0.85, 0.85]) k.cyl([x, 0.35, z], [0.7, 0.25, 0.7], '#222222', { rx: Math.PI / 2, seg: 12 });
  for (const z of [-0.6, 0.6]) k.box([2.01, 0.7, z], [0.04, 0.2, 0.35], theme.mood === 'night' ? '#fff6c8' : '#f0f0f0', theme.mood === 'night' ? { m: 'glow' } : undefined);
  k.tags?.add('car');
}
