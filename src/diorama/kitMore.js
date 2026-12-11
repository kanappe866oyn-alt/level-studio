// More kit pieces for the room and object work (2026-11-15): four centre pieces (windmill, church, ferris wheel,
// school) and the scenery things a request names (flower field, pond, containers, furniture). Same contract as kit.js:
// built around the piece's origin with the base at y = 0; a centre piece returns { top } and keeps its base within
// about `size` x `size` (the ferris wheel is wide and thin: its wheel stands across x).
import { shade, mix } from './kit.js';

// ---- centre pieces ----
// A windmill: a tapering tower with a cap and four sails turning on the front.
export function windmill(k, theme, rng, size = 6) {
  const r = Math.min(size, 6) / 2, H = 11;
  const wall = theme.base === 'snow' ? '#e8e4dc' : theme.wall[0];
  k.solid([0, 0.4, 0], [r * 2 + 1.6, 0.8, r * 2 + 1.6], theme.wallDark);
  k.cyl([0, 0.8 + H / 2, 0], [r * 2, H, r * 2], wall, { seg: 12, taper: 0.62 });
  k.collider([0, 0.8 + H / 2, 0], [r * 1.6, H, r * 1.6], false);
  for (const y of [3.4, 7]) k.box([0, y, r * (1 - y / H * 0.38) + 0.02], [0.9, 1.3, 0.1], '#3f5a6e');
  k.box([0, 1.9, r + 0.04], [1.4, 2.2, 0.12], shade(theme.wood, 0.6));
  k.part('dome', [0, 0.8 + H, 0], [r * 1.5, r * 1.1, r * 1.8], theme.roof[0]);
  const hub = [0, 0.8 + H - 0.4, r * 0.9 + 0.5];
  k.cyl(hub, [0.7, 0.9, 0.7], theme.wood, { rx: Math.PI / 2 });
  const a = k.anim({ type: 'spin', axis: 'z', speed: 0.5, center: hub });
  for (let i = 0; i < 4; i++) {
    const t = i * Math.PI / 2;
    // a lattice sail: spar plus a cloth panel to one side, turned round the hub
    k.at(hub[0], hub[1], hub[2] + 0.2, 0, kk => {
      kk.box([Math.cos(t) * 3.4, Math.sin(t) * 3.4, 0], [6.6, 0.22, 0.14], shade(theme.wood, 0.8), { rz: t, a });
      kk.box([Math.cos(t) * 3.9 - Math.sin(t) * 0.75, Math.sin(t) * 3.9 + Math.cos(t) * 0.75, 0.02], [5.2, 1.3, 0.05], i % 2 ? '#f2ece0' : shade('#f2ece0', 0.92), { rz: t, a });
    });
  }
  k.tags?.add('windmill');
  return { top: 0.8 + H + r * 1.1 + 3.5 };
}

// A church: a gabled nave with a bell tower and spire at the front.
export function church(k, theme, rng, size = 6) {
  const w = Math.min(size, 7), L = w * 1.5, wall = theme.base === 'snow' ? '#ece6da' : theme.wall[0];
  k.solid([0, 0.3, 0], [w + 1.2, 0.6, L + 1.2], theme.wallDark);
  k.solid([0, 0.6 + 2.8, -0.6], [w, 5.6, L - 1.2], wall);
  k.part('gable', [0, 6.2 + 1.5, -0.6], [w + 0.8, 3, L - 0.8], theme.roof[0]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    k.box([s * (w / 2 + 0.03), 3.2, -L / 2 + 2 + i * (L - 3.6) / 2], [0.1, 2.4, 0.9], mix('#5a7fa8', theme.glow, theme.mood === 'night' ? 0.6 : 0.1), theme.mood === 'night' ? { m: 'glow' } : undefined);
  }
  // the tower stands at the front (+z), over the door
  const tz = L / 2 - 1.2, tw = Math.min(3.4, w * 0.55);
  k.solid([0, 0.6 + 5, tz], [tw, 10, tw], shade(wall, 1.04));
  k.box([0, 2.0, tz + tw / 2 + 0.04], [1.6, 2.8, 0.1], shade(theme.wood, 0.6));
  k.part('arch', [0, 3.3, tz + tw / 2 + 0.06], [1.6, 0.8, 0.12], shade(theme.wood, 0.6));
  for (const [x, z, ry] of [[0, tw / 2, 0], [0, -tw / 2, Math.PI], [tw / 2, 0, Math.PI / 2], [-tw / 2, 0, -Math.PI / 2]]) k.at(x * 1.01, 9, tz + z * 1.01, ry, kk => kk.box([0, 0, 0.05], [0.9, 1.6, 0.1], '#2f3a46'));
  k.part('pyr', [0, 10.6 + 2.6, tz], [tw + 0.4, 5.2, tw + 0.4], theme.roof[0], { ry: Math.PI / 4 });
  k.box([0, 16.4, tz], [0.18, 1.6, 0.18], theme.trim);
  k.box([0, 16.6, tz], [0.9, 0.18, 0.18], theme.trim);
  k.tags?.add('church');
  return { top: 17.2 };
}

// A ferris wheel: two A-frame legs and a turning wheel with cabins; the wheel stands across x.
export function ferrisWheel(k, theme, rng, size = 6) {
  const R = Math.max(4, Math.min(size * 1.2, 8)), hubY = R + 1.4, steel = theme.metal;
  k.solid([0, 0.3, 0], [R * 1.3, 0.6, 4.4], theme.wallDark);
  for (const z of [-1.3, 1.3]) for (const s of [-1, 1]) {
    // a leg from the base out to the hub
    const len = Math.hypot(R * 0.55, hubY), ang = Math.atan2(R * 0.55, hubY);
    k.box([s * R * 0.275, hubY / 2 + 0.3, z], [0.35, len, 0.35], steel, { rz: s * ang });
  }
  k.collider([0, hubY / 2, 0], [R * 1.1, hubY, 3], false);
  k.cyl([0, hubY, 0], [1, 3, 1], steel, { rx: Math.PI / 2 });
  // (2026-11-16) a ruined park's wheel stands still, a third of its cabins gone and the rest hanging askew
  const ruined = !!theme.ruined;
  const a = ruined ? undefined : k.anim({ type: 'spin', axis: 'z', speed: 0.18, center: [0, hubY, 0] });
  for (const z of [-0.9, 0.9]) k.part('torus', [0, hubY, z], [R * 2, R * 2, 0.22], theme.accent[0], { a, seg: 40 });
  const n = 10;
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2, x = Math.cos(t) * R, y = hubY + Math.sin(t) * R;
    k.box([x / 2, (hubY + y) / 2, 0], [R, 0.1, 0.1], shade(steel, 1.1), { rz: t, a });
    if (ruined && i % 3 === 1) continue;
    const tilt = ruined ? (i % 2 ? 0.35 : -0.25) : 0;
    k.box([x, y - 0.8, 0], [1.4, 1.2, 1.4], ruined ? shade(theme.accent[i % theme.accent.length], 0.8) : theme.accent[i % theme.accent.length], { a, ...(tilt ? { rz: tilt } : {}) });
    k.box([x, y - 0.05, 0], [1.6, 0.12, 1.6], theme.trim, { a, ...(tilt ? { rz: tilt } : {}) });
  }
  if (ruined) for (let i = 0; i < 6; i++) k.part('sphere', [rng.range(-R, R) * 0.9, rng.range(0.4, 1.2), rng.range(-1.6, 1.6)], [1.1, 0.8, 1.1], theme.foliage[i % theme.foliage.length], { m: 'leaf' });
  if (theme.mood === 'night' || theme.mood === 'sunset') k.part('torus', [0, hubY, 1.0], [R * 2.05, R * 2.05, 0.1], theme.glow, { a, m: 'glow', seg: 40 });
  k.solid([0, 1.4, 2.6], [3.2, 2.2, 1.4], theme.wall[0]);
  k.tags?.add('ferris_wheel');
  return { top: hubY + R + 0.5 };
}

// A school: a long building of three floors with rows of windows and a clock on its central tower.
export function school(k, theme, rng, size = 6) {
  const L = Math.min(size * 1.6, 12), D = Math.min(size * 0.75, 5.4), F = 3.2, wall = theme.base === 'snow' ? '#ece8e0' : mix(theme.wall[0], '#efe6d6', 0.4);
  k.solid([0, 0.2, 0], [L + 1, 0.4, D + 1], theme.wallDark);
  k.solid([0, 0.4 + F * 1.5, 0], [L, F * 3, D], wall);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 6; i++) {
    const x = -L / 2 + 1 + i * (L - 2) / 5;
    if (Math.abs(x) < 1.2) continue;
    k.box([x, 0.4 + f * F + 1.7, D / 2 + 0.03], [1.1, 1.3, 0.08], theme.mood === 'night' && rng.chance(0.4) ? theme.glow : '#5f7f98', theme.mood === 'night' ? { m: 'glow' } : undefined);
  }
  for (let f = 1; f < 3; f++) k.box([0, 0.4 + f * F, D / 2 + 0.06], [L + 0.1, 0.16, 0.14], shade(wall, 0.85));
  k.box([0, 0.4 + F * 3 + 0.15, 0], [L + 0.4, 0.3, D + 0.4], shade(wall, 0.8));
  // the central tower with the clock
  k.solid([0, 0.4 + F * 3 + 1.6, 0], [2.6, 3.2, 2.6], wall);
  k.cyl([0, 0.4 + F * 3 + 1.9, 1.33], [1.7, 0.1, 1.7], '#f8f2e2', { rx: Math.PI / 2, m: theme.mood === 'night' ? 'glow' : undefined });
  k.box([0, 0.4 + F * 3 + 2.15, 1.4], [0.08, 0.6, 0.04], '#2a2a2a');
  k.box([0.2, 0.4 + F * 3 + 1.9, 1.4], [0.45, 0.07, 0.04], '#2a2a2a');
  k.part('pyr', [0, 0.4 + F * 3 + 3.8, 0], [3.2, 1.4, 3.2], theme.roof[0], { ry: Math.PI / 4 });
  k.box([0, 1.4, D / 2 + 0.05], [2, 2.2, 0.1], shade(theme.wood, 0.7));
  k.tags?.add('school');
  return { top: 0.4 + F * 3 + 4.6 };
}

// ---- scenery things (景色の物): each builds one cluster around the origin, base at y = 0 ----
const FLOWERS = ['#e8506a', '#f4c430', '#f08fb0', '#ffffff', '#9a6fd6', '#ff8a3d'];
// A flower field: a low bed of rows of flowers, walkable round (it has no collider: people walk through flowers).
export function flowerField(k, theme, rng, w = 5, d = 3.5) {
  // the bed itself carries the flowers' colour (from the overview a field reads as a block of colour, not as dots)
  const tint = rng.pick(FLOWERS), other = rng.pick(FLOWERS);
  k.box([0, 0.03, 0], [w, 0.06, d], mix(shade(theme.grass, 0.85), tint, 0.45));
  k.box([0, 0.1, 0], [w - 0.4, 0.1, d - 0.4], mix(shade(theme.grass, 0.8), tint, 0.65));
  const cols = Math.floor(w / 0.5), rows = Math.floor(d / 0.6);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + 0.3 + i * 0.5 + rng.range(-0.08, 0.08), z = -d / 2 + 0.3 + j * 0.6;
    k.box([x, 0.2, z], [0.06, 0.3, 0.06], '#4c8a3a');
    k.part('sphere', [x, 0.4, z], [0.36, 0.26, 0.36], (i + j) % 3 ? tint : other);
  }
  k.tags?.add('flower_field');
}
// A small pond: a stone rim and still water; walked round.
export function pond(k, theme, rng, r = 2.6) {
  // the rim is lower than the water's surface (a rim above it hid the water: the pond read as a green disc)
  k.cyl([0, 0.1, 0], [r * 2 + 0.6, 0.2, r * 2 + 0.6], theme.rockTop || theme.trim, { seg: 20 });
  k.cyl([0, 0.215, 0], [r * 2, 0.05, r * 2], theme.water, { seg: 20, m: 'water' });
  for (let i = 0; i < 3; i++) { const a = rng.range(0, Math.PI * 2); k.cyl([Math.cos(a) * r * 0.5, 0.245, Math.sin(a) * r * 0.5], [0.6, 0.02, 0.6], '#5aa04a'); }
  k.collider([0, 0.25, 0], [r * 2 * 0.8, 0.5, r * 2 * 0.8], false);
  k.tags?.add('pond');
}
// Shipping containers: two on the ground and one across them.
export function containers(k, theme, rng) {
  const colors = ['#b5452e', '#2e6fb5', '#3d8a4a', '#c99a2e', '#6a6f78'];
  const box = (x, y, z, ry) => k.at(x, y, z, ry, kk => {
    const c = rng.pick(colors);
    kk.solid([0, 1.3, 0], [6, 2.6, 2.4], c);
    for (let i = 0; i < 9; i++) kk.box([-2.6 + i * 0.65, 1.3, 1.21], [0.12, 2.3, 0.04], shade(c, 0.82));
    kk.box([2.99, 1.3, 0], [0.04, 2.4, 2.2], shade(c, 0.7));
  });
  box(0, 0, -1.4, 0); box(0, 0, 1.4, 0); box(0.5, 2.6, 0, Math.PI / 2 * 0.06);
  k.tags?.add('container');
}
// Furniture: a bookshelf (tall, against a wall), a desk with a chair, a bed.
export function bookshelf(k, theme) {
  k.solid([0, 1.1, 0], [2.0, 2.2, 0.6], shade(theme.wood, 0.75));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) k.box([-0.75 + j * 0.3, 0.35 + i * 0.52, 0.18], [0.22, 0.4, 0.28], FLOWERS[(i + j) % FLOWERS.length]);
  k.tags?.add('bookshelf'); k.tags?.add('furniture');
}
export function deskSet(k, theme) {
  k.solid([0, 0.38, 0], [1.4, 0.76, 0.7], theme.wood);
  k.box([0, 0.24, -0.75], [0.5, 0.48, 0.5], shade(theme.wood, 0.8));
  k.box([0, 0.75, -0.98], [0.5, 0.6, 0.06], shade(theme.wood, 0.8));
  k.tags?.add('furniture'); k.tags?.add('desk');
}
export function bed(k, theme) {
  k.solid([0, 0.3, 0], [1.2, 0.6, 2.1], shade(theme.wood, 0.85));
  k.box([0, 0.65, 0.1], [1.1, 0.12, 1.8], '#ece6dc');
  k.box([0, 0.75, -0.8], [0.8, 0.14, 0.4], '#ffffff');
  k.box([0, 0.9, -1.02], [1.2, 1.2, 0.1], shade(theme.wood, 0.7));
  k.tags?.add('bed'); k.tags?.add('furniture');
}
