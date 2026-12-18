// Geometry kit. Every shape is written as data ({g, p, s, r, c, m}) so the same stage can be rendered,
// tested in Node, saved as JSON and walked with the same colliders.
//
// part:     { g: shape, p: [x,y,z] centre, s: [sx,sy,sz], r: [rx,ry,rz] (Euler YXZ), c: '#rrggbb', m: material, a: animation index }
// collider: { p, s, ry, walk: true (stand on top) | false (blocks only), a?: animation index, push?: [vx,vz], spring?: vy }
// shapes:   box cyl cone sphere dome wedge gable pyr torus gear star arch rock hex oct
import { windmill, church, ferrisWheel, school } from './kitMore.js';
import { VEGETATION_PATHS } from './vegetationPaths.js';
import { waterKind } from '../core/water.js';
import { shrine, station, carousel } from './kitParts.js';
import { temple, lighthouseTower, candyHouse, pirateShip, linerShip, rocketPad, dinosaurFossil } from './kitExpand.js';

const rot = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

export class Kit {
  constructor(theme, rng) {
    this.theme = theme;
    this.rng = rng;
    this.parts = [];
    this.colliders = [];
    this.anims = [];
    this.hazards = [];
    this.markers = [];
    this.models = [];
    // what the shapes drawn with this kit are (tags.js); labels only, never geometry
    this.tags = new Set();
    this.stack = [{ x: 0, y: 0, z: 0, ry: 0 }];
  }

  get t() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0) {
    const t = this.t;
    const [wx, wz] = rot(x, z, t.ry);
    this.stack.push({ x: t.x + wx, y: t.y + y, z: t.z + wz, ry: t.ry + ry });
    return this;
  }
  pop() { if (this.stack.length > 1) this.stack.pop(); return this; }
  at(x, y, z, ry, fn) { this.push(x, y, z, ry); try { fn(this); } finally { this.pop(); } return this; }
  world(p) {
    const t = this.t;
    const [wx, wz] = rot(p[0], p[2], t.ry);
    return [t.x + wx, t.y + p[1], t.z + wz];
  }

  part(g, p, s, c, o = {}) {
    const part = { g, p: this.world(p), s: s.map(v => Math.max(0.001, v)), r: [o.rx || 0, this.t.ry + (o.ry || 0), o.rz || 0], c: c || '#cccccc' };
    if (o.m) part.m = o.m;
    if (o.m === 'water' || o.waterKind !== undefined) part.waterKind = waterKind(o.waterKind);
    if (o.shallow) part.shallow = true;
    if (o.a !== undefined) part.a = o.a;
    if (o.seg) part.seg = o.seg;
    if (o.taper !== undefined) part.taper = o.taper;
    if (o.teeth) part.teeth = o.teeth;
    if (o.shadow === false) part.ns = 1;
    // surface texture family for large plain blocks (render/geometry.js): per call, per kit, or the theme's
    const tx = o.tx || this.tx || this.theme?.surface;
    if (tx && tx !== 'stone') part.tx = tx;
    // (2026-11-28, texture finish) rocks wear a rock texture, except on the toy / candy islands
    if (g === 'rock' && !o.tx && this.theme?.base !== 'toy') part.tx = 'rock';
    // the toy / candy islands keep their own-made stone picture (photo paving and masonry read wrong on toys)
    // (2026-11-29, docs chapter 56) the candy island is told apart from the toy factory (each world group has its own
    // finish), and the space worlds from outdoor facilities: 'tech' replaces their 'panel', 'techcity' marks a space
    // world without panels (the near-future city). Marks only: shapes and colliders are the same
    if (!part.tx && this.theme?.base === 'toy') part.tx = this.theme.id === 'candy_land' ? 'candy' : 'toy';
    if (this.theme?.base === 'tech' && (!part.tx || part.tx === 'panel')) part.tx = part.tx === 'panel' ? 'tech' : 'techcity';
    this.parts.push(part);
    return part;
  }
  box(p, s, c, o) { return this.part('box', p, s, c, o); }
  cyl(p, s, c, o) { return this.part('cyl', p, s, c, o); }

  collider(p, s, walk, o = {}) {
    const c = { p: this.world(p), s: [...s], ry: this.t.ry + (o.ry || 0), walk: !!walk };
    if (o.a !== undefined) c.a = o.a;
    if (o.push) { const [vx, vz] = rot(o.push[0], o.push[1], this.t.ry); c.push = [vx, vz]; }
    if (o.swimPush) { const [vx, vz] = rot(o.swimPush[0], o.swimPush[2], this.t.ry); c.swimPush = [vx, o.swimPush[1], vz]; }
    if (o.swimRing) c.swimRing = true;
    if (o.spring) c.spring = o.spring;
    if (o.tag) c.tag = o.tag;
    if (o.shape) c.shape = o.shape;
    if (o.hazard) c.hazard = true;
    // (2026-11-16, mechanics.js) an ice floor; a falling thing's floor height under it (for the dodge check)
    if (o.slip) c.slip = true;
    if (o.under !== undefined) c.under = this.world([p[0], o.under, p[2]])[1] - c.p[1];
    this.colliders.push(c);
    return c;
  }
  // A visible box that can be stood on (top) and blocks from the side when taller than a step.
  floor(p, s, c, o = {}) { this.box(p, s, c, o); this.collider(p, s, true, o); }
  solid(p, s, c, o = {}) { this.box(p, s, c, o); this.collider(p, s, false, o); }
  hazard(p, s, options = {}) { this.hazards.push({ p: this.world(p), s: [...s], ry: this.t.ry,
    ...(Number.isFinite(options.bottomY) ? { bottomY: this.world([0, options.bottomY, 0])[1] } : {}),
    ...(options.liquidType ? { liquidType: options.liquidType, waterKind: waterKind(options.waterKind), surfaceOffset: options.surfaceOffset ?? 0 } : {}) }); }
  marker(role, p, name) { this.markers.push({ role, p: this.world(p), name }); }
  // Build `fn` as kit shapes (used for collisions, tests and as the fallback look) and record a GLB model
  // that the editor shows in their place: base at the current origin, scaled to height h, turned with the
  // current yaw. The kit parts are tagged so the renderer can hide exactly them once the model is loaded.
  swap(path, h, fn) {
    const start = this.parts.length;
    fn(this);
    const id = this.models.length;
    for (let i = start; i < this.parts.length; i++) this.parts[i].sw = id;
    this.models.push({ path, p: this.world([0, 0, 0]), ry: this.t.ry, h });
    return this;
  }
  anim(def) {
    const d = { ...def };
    if (d.center) d.center = this.world(d.center);
    if (d.dir) { const [x, z] = rot(d.dir[0], d.dir[2], this.t.ry); d.dir = [x, d.dir[1] || 0, z]; }
    d.ry = this.t.ry;
    this.anims.push(d);
    return this.anims.length - 1;
  }
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

// Stairs rising along local -z from (0, 0, 0) to (0, rise, -run). Steps are walkable boxes so the walker climbs them.
export function stairs(k, { width = 2.4, rise, run, color, side = null, railColor = null, stepMax = 0.3, nosing = null, guard = false }) {
  const count = Math.max(2, Math.ceil(Math.abs(rise) / stepMax));
  const sh = rise / count, sd = run / count;
  for (let i = 0; i < count; i++) {
    const h = sh * (i + 1);
    const z = -sd * (i + 0.5);
    k.floor([0, h / 2, z], [width, h, sd + 0.02], i % 2 ? color : shade(color, 0.94));
    // (2026-12-08, docs chapter 65) `guard`: the rails stop a body too (from the second step up), so a long flight
    // in the open (a town's 石段) is walked from its foot, not climbed onto from the side at a face over 0.6 m
    if (guard && i > 0) for (const sx of [-1, 1]) k.collider([sx * (width / 2 + 0.1), (h + 1.0) / 2, z], [0.2, h + 1.0, sd + 0.02], false);
    if (nosing) k.box([0, h - 0.02, z + sd / 2 - 0.06], [width + 0.01, 0.05, 0.12], nosing);
  }
  if (side) {
    for (const sx of [-1, 1]) {
      // stringer walls on both sides, sloped like the flight
      const len = Math.hypot(rise, run);
      k.box([sx * (width / 2 + 0.12), rise / 2 + 0.05, -run / 2], [0.24, 0.5, len], side, { rx: Math.atan2(rise, run) });
      k.box([sx * (width / 2 + 0.12), rise / 4, -run / 2 - 0.0], [0.22, rise / 2, run * 0.98], side);
    }
  }
  if (railColor) {
    const len = Math.hypot(rise, run), ang = Math.atan2(rise, run);
    for (const sx of [-1, 1]) {
      k.box([sx * (width / 2 + 0.1), rise / 2 + 0.95, -run / 2], [0.07, 0.07, len], railColor, { rx: ang });
      const posts = Math.max(2, Math.round(run / 1.4));
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        k.box([sx * (width / 2 + 0.1), rise * t + 0.5, -run * t], [0.07, 0.95, 0.07], railColor);
      }
    }
  }
  return { count };
}

// A ramp drawn as a wedge, walked as fine steps (the walker steps up 0.2 m at a time).
export function ramp(k, { width = 3, rise, run, color }) {
  k.box([0, rise / 2, -run / 2], [width, 0.001, 0.001], color); // anchor for bounds
  k.part('wedge', [0, rise / 2, -run / 2], [width, rise, run], color);
  const n = Math.max(2, Math.ceil(rise / 0.2));
  for (let i = 0; i < n; i++) {
    const h = rise * (i + 1) / n, d = run / n;
    k.collider([0, h / 2, -d * (i + 0.5)], [width, h, d + 0.01], true);
  }
}

export function railing(k, { length, height = 1.0, color, posts = 1.6, axis = 'x', solid = false }) {
  const along = axis === 'x';
  if (solid) {
    k.solid([0, height / 2, 0], along ? [length, height, 0.25] : [0.25, height, length], color);
    k.box([0, height + 0.04, 0], along ? [length + 0.06, 0.08, 0.34] : [0.34, 0.08, length + 0.06], shade(color, 1.1));
    return;
  }
  k.box([0, height, 0], along ? [length, 0.08, 0.08] : [0.08, 0.08, length], color);
  k.box([0, height * 0.55, 0], along ? [length, 0.05, 0.05] : [0.05, 0.05, length], color);
  const n = Math.max(1, Math.round(length / posts));
  for (let i = 0; i <= n; i++) {
    const t = -length / 2 + length * i / n;
    k.box(along ? [t, height / 2, 0] : [0, height / 2, t], [0.08, height, 0.08], color);
  }
  k.collider([0, height / 2, 0], along ? [length, height, 0.2] : [0.2, height, length], false);
}

export function lamp(k, theme, style = theme.lamp) {
  k.tags?.add(style === 'lantern' ? 'lantern' : 'lamp');
  const glow = theme.glow;
  if (style === 'lantern') {
    // stone lantern model (prop/78); the light box stays a kit part so it glows at night
    k.swap('prop/78', 2.3, kk => {
      kk.cyl([0, 1.1, 0], [0.14, 2.2, 0.14], theme.wood);
      kk.part('pyr', [0, 2.75, 0], [0.7, 0.3, 0.7], theme.roof[0], { ry: Math.PI / 4 });
    });
    k.box([0, 1.45, 0], [0.32, 0.3, 0.32], glow, { m: 'glow' });
  } else if (style === 'brazier') {
    k.cyl([0, 0.5, 0], [0.3, 1, 0.3], theme.metal);
    k.cyl([0, 1.1, 0], [0.8, 0.25, 0.8], theme.metal, { taper: 1.3 });
    k.part('cone', [0, 1.45, 0], [0.55, 0.6, 0.55], glow, { m: 'glow' });
  } else if (style === 'wall') {
    k.box([0, 0.15, 0], [0.4, 0.25, 0.25], glow, { m: 'glow' });
  } else {
    // gas lamp model (prop/179) for the post; its glass keeps a glowing kit core for night scenes
    k.swap('prop/179', 3.6, kk => {
      kk.cyl([0, 1.6, 0], [0.12, 3.2, 0.12], theme.metal);
      kk.cyl([0, 0.15, 0], [0.32, 0.3, 0.32], theme.metal);
      kk.part('pyr', [0, 3.68, 0], [0.55, 0.26, 0.55], theme.metal, { ry: Math.PI / 4 });
    });
    k.box([0, 3.12, 0], [0.22, 0.3, 0.22], glow, { m: 'glow' });
  }
  k.collider([0, 1, 0], [0.3, 2, 0.3], false);
}

// GLB stand-ins for the kit trees (light, untextured models from public/tree); styles without a fitting
// model (crystal, lollipop, shrub, cypress) stay as kit shapes
const TREE_MODELS = {
  round: { path: 'tree/29', h: 4.3 },
  pine: { path: 'tree/39', h: 4.8, snow: 'tree/35' },
  palm: { path: 'tree/37', h: 5 },
  sakura: { path: 'tree/21', h: 4 },
  dead: { path: 'tree/34', h: 3.6, snow: 'tree/46' },
};
// (2026-11-27) every GLB the diorama may swap in (k.swap below and above). The desktop exe ships only these models
// (tools/desktop_assets.mjs); tests/desktopAssets.test.mjs checks that each k.swap path in src/diorama is listed.
export const MODEL_PATHS = [...new Set([
  ...Object.values(TREE_MODELS).flatMap(m => [m.path, m.snow].filter(Boolean)),
  // (2026-11-30, docs chapter 57) the textured trees drawn in their place and the ground cover (render/vegetation.js)
  ...VEGETATION_PATHS,
  'prop/78', 'prop/179', 'prop/153', 'prop/66',
  // (2026-12-09, docs chapter 67) the model shelf's sample rock (modelShelf.js SHELF_SAMPLES; the sample tree is a
  // vegetation path above)
  'rock/6',
])];
export function tree(k, theme, rng, style = theme.tree, scale = 1) {
  k.tags?.add('tree');
  if (['sakura', 'palm', 'pine', 'maple', 'willow'].includes(style)) k.tags?.add(style);
  const f = theme.foliage;
  const s = scale * rng.range(0.85, 1.2);
  const model = TREE_MODELS[style];
  if (model) { k.swap(theme.base === 'snow' && model.snow ? model.snow : model.path, model.h * s, kk => treeShapes(kk, theme, rng, style, s, f)); return; }
  treeShapes(k, theme, rng, style, s, f);
}
function treeShapes(k, theme, rng, style, s, f) {
  if (style === 'bamboo') {
    k.tags?.add('bamboo');
    for (const [x,z,h] of [[0,0,4],[-.4,.25,3.4],[.35,-.2,3.7]]) {
      k.cyl([x*s,h*s/2,z*s],[.15*s,h*s,.15*s],rng.pick(f),{seg:6});
      for(let y=.6;y<h;y+=.65) k.cyl([x*s,y*s,z*s],[.19*s,.06*s,.19*s],shade(f[0],1.2),{seg:6});
      k.part('sphere',[x*s,(h-.3)*s,z*s],[1.5*s,.65*s,1.1*s],rng.pick(f),{m:'leaf'});
    }
  } else if (style === 'mushroom') {
    k.cyl([0,1.1*s,0],[.6*s,2.2*s,.6*s],'#e3d7b7',{seg:9});
    k.part('dome',[0,2.1*s,0],[3*s,1.5*s,3*s],rng.pick(f));
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;k.part('sphere',[Math.cos(a)*.85*s,2.65*s,Math.sin(a)*.85*s],[.35*s,.1*s,.35*s],'#eee5d1');}
  } else if (style === 'pine') {
    k.cyl([0, 0.8 * s, 0], [0.35 * s, 1.6 * s, 0.35 * s], theme.wood);
    for (let i = 0; i < 3; i++) k.part('cone', [0, (1.6 + i * 1.1) * s, 0], [(3 - i * 0.7) * s, 1.8 * s, (3 - i * 0.7) * s], i === 2 ? theme.rockTop : rng.pick(f), { seg: 7 });
  } else if (style === 'cypress') {
    k.cyl([0, 0.4 * s, 0], [0.25 * s, 0.8 * s, 0.25 * s], theme.wood);
    k.part('sphere', [0, 2.6 * s, 0], [1.3 * s, 4.4 * s, 1.3 * s], shade(rng.pick(f), 0.8), { m: 'leaf' });
  } else if (style === 'palm') {
    const h = 4.5 * s;
    for (let i = 0; i < 5; i++) k.cyl([i * 0.08 * s, (i + 0.5) * h / 5, 0], [0.32 * s, h / 5 + 0.05, 0.32 * s], shade(theme.wood, 1 + (i % 2) * 0.1), { rz: -0.05 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      k.box([Math.cos(a) * 1.1 * s + 0.4 * s, h + 0.1, Math.sin(a) * 1.1 * s], [2.4 * s, 0.1, 0.6 * s], rng.pick(f), { ry: -a, rz: -0.35, m: 'leaf' });
    }
  } else if (style === 'sakura') {
    k.cyl([0, 1.0 * s, 0], [0.35 * s, 2 * s, 0.35 * s], '#5a3a2e');
    for (let i = 0; i < 4; i++) {
      const a = rng.range(0, Math.PI * 2), r = rng.range(0.4, 1.1) * s;
      k.part('sphere', [Math.cos(a) * r, (2.6 + rng.range(0, 0.9)) * s, Math.sin(a) * r], [2.2 * s, 1.7 * s, 2.2 * s], rng.pick(f.slice(0, 2)), { m: 'leaf' });
    }
  } else if (style === 'maple') {
    // autumn leaves: the round crown in reds and oranges, whatever the world's foliage
    k.cyl([0, 1.0 * s, 0], [0.34 * s, 2 * s, 0.34 * s], '#5a3a2e');
    const reds = ['#c8361e', '#e0622a', '#e89a2a', '#b02a24'];
    for (let i = 0; i < 4; i++) {
      const a = rng.range(0, Math.PI * 2), r = i ? rng.range(0.5, 1.1) * s : 0;
      k.part('sphere', [Math.cos(a) * r, (2.8 + rng.range(0, 0.8)) * s, Math.sin(a) * r], [2.3 * s, 1.9 * s, 2.3 * s], reds[i], { m: 'leaf' });
    }
  } else if (style === 'willow') {
    // (2026-11-17) a weeping willow: a leaning trunk, a low round crown and curtains of strands hanging to the ground
    k.cyl([0, 1.3 * s, 0], [0.4 * s, 2.6 * s, 0.4 * s], '#5a4a32', { rz: 0.06 });
    k.part('sphere', [0, 3.1 * s, 0], [3.0 * s, 1.5 * s, 3.0 * s], '#7aa64a', { m: 'leaf' });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + rng.range(-0.1, 0.1), r = 1.25 * s; k.box([Math.cos(a) * r, 2.0 * s, Math.sin(a) * r], [0.5 * s, 2.4 * s, 0.12 * s], i % 2 ? '#8ab656' : '#6e9a42', { ry: -a, m: 'leaf' }); }
  } else if (style === 'crystal') {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7, r = i ? 0.5 * s : 0;
      k.part('cone', [Math.cos(a) * r, (1.1 - i * 0.15) * s, Math.sin(a) * r], [0.7 * s, (2.4 - i * 0.4) * s, 0.7 * s], theme.accent[i % theme.accent.length], { seg: 5, m: 'glow', rz: i ? 0.25 : 0 });
    }
  } else if (style === 'dead') {
    k.cyl([0, 1.4 * s, 0], [0.35 * s, 2.8 * s, 0.35 * s], '#3a2e2a');
    k.cyl([0.5 * s, 2.4 * s, 0], [0.18 * s, 1.4 * s, 0.18 * s], '#3a2e2a', { rz: -0.8 });
    k.cyl([-0.4 * s, 2.7 * s, 0.2 * s], [0.15 * s, 1.1 * s, 0.15 * s], '#3a2e2a', { rz: 0.9 });
  } else if (style === 'lollipop') {
    k.cyl([0, 1.4 * s, 0], [0.2 * s, 2.8 * s, 0.2 * s], '#ffffff');
    k.part('torus', [0, 3.3 * s, 0], [1.8 * s, 1.8 * s, 0.5 * s], rng.pick(theme.accent));
    k.cyl([0, 3.3 * s, 0], [1.5 * s, 0.4 * s, 1.5 * s], rng.pick(theme.wall), { rx: Math.PI / 2 });
  } else if (style === 'kelp') {
    // tall swaying strands (the sea floor's trees)
    k.tags?.add('kelp');
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + rng.range(0, 0.6), r = i ? 0.5 * s : 0, h = rng.range(3.2, 5.2) * s;
      k.part('cyl', [Math.cos(a) * r, h / 2, Math.sin(a) * r], [0.22 * s, h, 0.5 * s], rng.pick(f), { seg: 5, rz: rng.range(-0.15, 0.15), rx: rng.range(-0.15, 0.15), m: 'leaf' });
      k.part('sphere', [Math.cos(a) * r, h, Math.sin(a) * r], [0.5 * s, 0.9 * s, 0.5 * s], shade(rng.pick(f), 1.15), { m: 'leaf' });
    }
  } else if (style === 'coral') {
    // a branching coral in the world's bright colours
    k.tags?.add('coral');
    const c = rng.pick(theme.accent);
    k.part('sphere', [0, 0.4 * s, 0], [1.4 * s, 0.8 * s, 1.4 * s], shade(c, 0.85));
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + rng.range(0, 0.4), h = rng.range(1.2, 2.4) * s;
      k.cyl([Math.cos(a) * 0.45 * s, 0.4 * s + h / 2, Math.sin(a) * 0.45 * s], [0.22 * s, h, 0.22 * s], c, { seg: 6, rz: Math.cos(a) * 0.45, rx: -Math.sin(a) * 0.45 });
      k.part('sphere', [Math.cos(a) * (0.45 + h * 0.4) * s, 0.4 * s + h, Math.sin(a) * (0.45 + h * 0.4) * s], [0.36 * s, 0.36 * s, 0.36 * s], shade(c, 1.2));
    }
  } else if (style === 'shrub') {
    for (let i = 0; i < 3; i++) k.part('sphere', [rng.range(-0.5, 0.5) * s, 0.5 * s, rng.range(-0.5, 0.5) * s], [1.3 * s, 1.0 * s, 1.3 * s], rng.pick(f), { m: 'leaf' });
    return;
  } else {
    k.cyl([0, 1.0 * s, 0], [0.38 * s, 2 * s, 0.38 * s], theme.wood);
    const c = rng.pick(f);
    k.part('sphere', [0, 2.9 * s, 0], [3.0 * s, 2.5 * s, 3.0 * s], c, { m: 'leaf' });
    k.part('sphere', [0.7 * s, 3.4 * s, 0.4 * s], [1.8 * s, 1.6 * s, 1.8 * s], shade(c, 1.12), { m: 'leaf' });
    k.part('sphere', [-0.6 * s, 3.3 * s, -0.5 * s], [1.7 * s, 1.5 * s, 1.7 * s], shade(c, 0.9), { m: 'leaf' });
  }
  k.collider([0, 1, 0], [0.6 * s, 2, 0.6 * s], false);
}

export function bench(k, theme) {
  k.tags?.add('bench');
  k.swap('prop/153', 1.0, kk => benchShapes(kk, theme));
  k.collider([0, 0.45, 0], [1.8, 0.9, 0.6], false);
}
function benchShapes(k, theme) {
  k.box([0, 0.45, 0], [1.8, 0.1, 0.55], theme.wood);
  k.box([0, 0.8, -0.24], [1.8, 0.45, 0.08], theme.wood);
  for (const x of [-0.75, 0.75]) k.box([x, 0.22, 0], [0.1, 0.45, 0.5], theme.metal);
}

export function planter(k, theme, rng, w = 1.6, d = 1.0) {
  k.box([0, 0.3, 0], [w, 0.6, d], theme.trim);
  k.box([0, 0.62, 0], [w - 0.2, 0.08, d - 0.2], '#5a4030');
  const n = Math.max(2, Math.round(w * d * 2.5));
  for (let i = 0; i < n; i++) {
    k.part('sphere', [rng.range(-w / 2 + 0.3, w / 2 - 0.3), 0.78, rng.range(-d / 2 + 0.25, d / 2 - 0.25)], [0.36, 0.3, 0.36], rng.chance(0.55) ? rng.pick(theme.flowers) : rng.pick(theme.foliage), { m: 'leaf' });
  }
  k.collider([0, 0.35, 0], [w, 0.7, d], false);
}

export function crate(k, theme, rng, size = 1) {
  k.tags?.add('crate');
  const c = rng.chance(0.5) ? theme.wood : shade(theme.wood, 1.15);
  k.box([0, size / 2, 0], [size, size, size], c);
  k.box([0, size / 2, size / 2 + 0.01], [size * 0.9, 0.1, 0.02], shade(c, 0.75));
  k.collider([0, size / 2, 0], [size, size, size], false);
}

export function barrel(k, theme, rng) {
  k.tags?.add('barrel');
  const c = rng.pick([theme.accent[0], theme.wood, theme.metal]);
  k.cyl([0, 0.55, 0], [0.8, 1.1, 0.8], c, { seg: 12 });
  k.cyl([0, 0.3, 0], [0.84, 0.08, 0.84], shade(c, 0.6));
  k.cyl([0, 0.8, 0], [0.84, 0.08, 0.84], shade(c, 0.6));
  k.collider([0, 0.55, 0], [0.8, 1.1, 0.8], false);
}

export function banner(k, color, h = 2.4) {
  k.tags?.add('flag');
  k.box([0, 0, 0], [0.9, h, 0.06], color);
  k.box([0, h / 2 + 0.06, 0], [1.1, 0.08, 0.1], '#3a3a3a');
}

export function rockLump(k, theme, rng, w, h, d, o = {}) {
  const c = o.color || rng.pick(theme.rock);
  k.part('rock', [0, h / 2, 0], [w, h, d], c, { ry: rng.range(0, Math.PI), m: 'rock' });
  if (o.collide !== false) k.collider([0, h / 2, 0], [w * 0.85, h, d * 0.85], !!o.walk);
}

// ---------------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------------
// A building occupies x∈[-w/2,w/2], z∈[-d/2,d/2] and faces +z (door side).
export function building(k, theme, rng, { w = 6, d = 5, floors = 2, style = theme.building, wall, roof, accent, door = true, awning = false, sign = null } = {}) {
  k.tags?.add('house');
  // (2026-11-17) the ruined park's tents are low circus tents: two or three floors under a cone read as towers
  if (style === 'tent' && theme.id === 'ruined_park') floors = 1;
  if (style === 'japanese') k.tags?.add('japanese_house');
  const wc = wall || rng.pick(theme.wall);
  const rc = roof || rng.pick(theme.roof);
  const ac = accent || rng.pick(theme.accent);
  const fh = style === 'bunker' || style === 'scifi' ? 3.4 : 2.9;
  const h = floors * fh;
  const trim = shade(wc, 0.82);
  // A framed glasshouse has the same solid footprint as the other exterior
  // buildings. Its glass panels and roof are geometry, with existing materials.
  if (style === 'glasshouse') {
    k.solid([0,h/2,0],[w,h,d],wc,{m:'glass'});
    for(const x of [-w/2,0,w/2])for(const z of [-d/2,d/2])k.box([x,h/2,z],[.16,h,.16],theme.metal);
    for(const z of [-d/2,0,d/2])for(const x of [-w/2,w/2])k.box([x,h/2,z],[.16,h,.16],theme.metal);
    k.part('gable',[0,h+.65,0],[w,1.3,d],rc,{m:'glass'});
    for(const z of [-d/2,0,d/2])k.box([0,h+.65,z],[w,.12,.12],theme.metal);
    k.box([0,.2,0],[w,.4,d],trim);
    return;
  }
  // body (stone/plaster) with a darker plinth
  k.solid([0, h / 2, 0], [w, h, d], wc);
  k.box([0, 0.3, 0], [w + 0.12, 0.6, d + 0.12], trim);
  // floor bands
  for (let f = 1; f < floors; f++) k.box([0, f * fh, 0], [w + 0.1, 0.16, d + 0.1], trim);
  // windows on the front and sides
  const glass = theme.mood === 'night' ? theme.glow : '#3f5a6e';
  const winM = theme.mood === 'night' ? 'glow' : undefined;
  for (let f = 0; f < floors; f++) {
    const y = f * fh + fh * 0.58;
    const nx = Math.max(1, Math.floor((w - 1) / 2.0));
    for (let i = 0; i < nx; i++) {
      const x = -w / 2 + (w / (nx + 1)) * (i + 1);
      if (f === 0 && door && Math.abs(x) < 1.2) continue;
      window_(k, [x, y, d / 2], 0, style, glass, trim, winM, theme);
      if (rng.chance(0.6)) window_(k, [x, y, -d / 2], Math.PI, style, glass, trim, winM, theme);
    }
    const nz = Math.max(1, Math.floor((d - 1) / 2.2));
    for (let i = 0; i < nz; i++) {
      const z = -d / 2 + (d / (nz + 1)) * (i + 1);
      window_(k, [w / 2, y, z], Math.PI / 2, style, glass, trim, winM, theme);
      window_(k, [-w / 2, y, z], -Math.PI / 2, style, glass, trim, winM, theme);
    }
  }
  if (door) {
    const dh = style === 'bunker' || style === 'scifi' ? 2.6 : 2.3;
    k.box([0, dh / 2, d / 2 + 0.02], [1.3, dh, 0.08], style === 'bunker' || style === 'scifi' ? '#3a3e44' : shade(theme.wood, 0.7));
    k.box([0, dh + 0.12, d / 2 + 0.05], [1.7, 0.22, 0.14], trim);
    if (style === 'bunker' || style === 'scifi') k.box([0, dh + 0.35, d / 2 + 0.12], [0.6, 0.18, 0.12], theme.glow, { m: 'glow' });
  }
  if (awning) {
    const stripe = [ac, '#f4efe6'];
    const n = Math.max(3, Math.round(w / 0.7));
    for (let i = 0; i < n; i++) k.box([-w / 2 + (i + 0.5) * w / n, 2.75, d / 2 + 0.75], [w / n, 0.08, 1.6], stripe[i % 2], { rx: 0.32 });
  }
  if (sign) k.box([0, Math.min(h - 0.5, 3.3), d / 2 + 0.08], [Math.min(w * 0.6, 3), 0.55, 0.1], sign);
  roofOn(k, theme, rng, { w, d, y: h, style, color: rc, wall: wc, accent: ac });
  return { h };
}

function window_(k, p, ry, style, glass, trim, m, theme) {
  k.at(p[0], p[1], p[2], ry, kk => {
    if (style === 'bunker' || style === 'scifi') {
      kk.box([0, 0, 0.03], [1.1, 0.35, 0.08], style === 'scifi' ? theme.accent[0] : glass, { m: style === 'scifi' ? 'glow' : m });
      return;
    }
    // stage-2 styles (2026-11-16)
    if (style === 'modern') {
      // a wide window with a thin frame (a school's classrooms, an office tower's bands; lit at night or in a neon city)
      const lit = m === 'glow' || theme.neon;
      kk.box([0, 0, 0.04], [1.7, 1.05, 0.08], lit ? (theme.neon ? '#bfefff' : glass) : '#4f6f88', lit ? { m: 'glow' } : undefined);
      kk.box([0, 0, 0.09], [0.06, 1.05, 0.04], trim);
      kk.box([0, -0.58, 0.1], [1.85, 0.08, 0.2], trim);
      return;
    }
    if (style === 'haunted') {
      // dark panes boarded across (a faint green light in some at night)
      kk.box([0, 0, 0.04], [0.8, 1.15, 0.08], theme.mood === 'night' && Math.abs(p[0] * 7 + p[1] * 3) % 3 < 1 ? theme.glow : '#1c1a24', theme.mood === 'night' && Math.abs(p[0] * 7 + p[1] * 3) % 3 < 1 ? { m: 'glow' } : undefined);
      kk.box([0, 0.15, 0.1], [1.0, 0.14, 0.05], shade(theme.wood, 0.8), { rz: 0.35 });
      kk.box([0, -0.2, 0.1], [1.0, 0.14, 0.05], shade(theme.wood, 0.7), { rz: -0.3 });
      return;
    }
    if (style === 'tent' || style === 'coral') {
      // round windows: a bright ring (tent) or a porthole (coral)
      kk.part('torus', [0, 0, 0.06], [0.8, 0.8, 0.14], style === 'tent' ? '#ffffff' : theme.metal, { rx: Math.PI / 2, seg: 16 });
      kk.cyl([0, 0, 0.04], [0.66, 0.06, 0.66], style === 'coral' ? theme.glow : glass, { rx: Math.PI / 2, m: style === 'coral' ? 'glow' : m, seg: 14 });
      return;
    }
    if (style === 'japanese') {
      kk.box([0, 0, 0.03], [1.2, 0.9, 0.06], '#f6efe0', { m: theme.mood === 'night' ? 'glow' : undefined });
      for (const x of [-0.3, 0, 0.3]) kk.box([x, 0, 0.07], [0.04, 0.9, 0.04], theme.wood);
      return;
    }
    kk.box([0, 0, 0.04], [0.8, 1.15, 0.08], glass, { m });
    kk.box([0, -0.62, 0.12], [1.05, 0.1, 0.24], trim);
    if (style === 'mediterranean' || style === 'timber') {
      kk.box([-0.55, 0, 0.08], [0.28, 1.2, 0.06], theme.accent[2] || shade(theme.wood, 1.2));
      kk.box([0.55, 0, 0.08], [0.28, 1.2, 0.06], theme.accent[2] || shade(theme.wood, 1.2));
    }
    if (style === 'stone' || style === 'adobe') kk.part('cyl', [0, 0.58, 0.04], [0.8, 0.12, 0.8], trim, { rx: Math.PI / 2 });
  });
}

export function roofOn(k, theme, rng, { w, d, y, style, color, wall, accent, low = false }) {
  if (style === 'bunker') {
    k.box([0, y + 0.15, 0], [w + 0.3, 0.3, d + 0.3], shade(wall, 0.85));
    k.box([w * 0.2, y + 0.6, -d * 0.1], [1.6, 0.7, 1.2], theme.metal);
    k.box([w * 0.2, y + 1.0, -d * 0.1], [1.2, 0.12, 0.9], shade(theme.metal, 0.7));
    k.box([-w / 2 - 0.02, y - 0.6, 0], [0.06, 0.5, d * 0.8], accent);
    k.box([0, y - 0.6, d / 2 + 0.02], [w * 0.8, 0.5, 0.06], accent);
    return;
  }
  if (style === 'scifi') {
    k.box([0, y + 0.2, 0], [w + 0.4, 0.4, d + 0.4], shade(wall, 0.8));
    k.part('dome', [w * 0.15, y + 0.4, 0], [Math.min(w, d) * 0.6, Math.min(w, d) * 0.3, Math.min(w, d) * 0.6], theme.accent[0], { m: 'glass' });
    k.box([0, y - 0.3, d / 2 + 0.04], [w, 0.12, 0.06], theme.accent[0], { m: 'glow' });
    return;
  }
  if (style === 'adobe' || style === 'stone') {
    k.box([0, y + 0.25, 0], [w + 0.2, 0.5, d + 0.2], shade(wall, 0.9));
    const n = Math.round(w / 1.2);
    for (let i = 0; i < n; i++) k.box([-w / 2 + (i + 0.5) * w / n, y + 0.75, d / 2], [w / n * 0.55, 0.5, 0.3], shade(wall, 0.9));
    if (style === 'adobe' && rng.chance(0.5)) k.part('dome', [0, y + 0.5, 0], [Math.min(w, d) * 0.7, Math.min(w, d) * 0.45, Math.min(w, d) * 0.7], color);
    return;
  }
  // stage-2 styles (2026-11-16)
  if (style === 'modern') {
    // a flat roof with a parapet and a plant room; a neon city adds a lit band round the top and a sign
    k.box([0, y + 0.15, 0], [w + 0.2, 0.3, d + 0.2], shade(wall, 0.85));
    for (const s of [-1, 1]) { k.box([0, y + 0.55, s * (d / 2 + 0.05)], [w + 0.2, 0.5, 0.12], shade(wall, 0.9)); k.box([s * (w / 2 + 0.05), y + 0.55, 0], [0.12, 0.5, d + 0.2], shade(wall, 0.9)); }
    k.box([w * 0.2, y + 0.75, -d * 0.15], [Math.min(2.2, w * 0.35), 1.0, Math.min(1.8, d * 0.35)], theme.metal);
    if (theme.neon) {
      const c = rng.pick(theme.accent);
      k.box([0, y - 0.25, d / 2 + 0.06], [w + 0.1, 0.14, 0.06], c, { m: 'glow' });
      k.box([w / 2 + 0.06, y - 0.25, 0], [0.06, 0.14, d + 0.1], c, { m: 'glow' });
      k.box([-w * 0.2, y + 1.2, d / 2 - 0.2], [Math.min(3, w * 0.5), 1.0, 0.12], rng.pick(theme.accent), { m: 'glow' });
    }
    return;
  }
  if (style === 'haunted') {
    // a steep dark gable with a leaning chimney
    const rh = Math.min(w, d) * 0.8, alongX = w >= d;
    k.part('gable', [0, y + rh / 2, 0], alongX ? [w + 0.5, rh, d + 0.5] : [d + 0.5, rh, w + 0.5], color, { ry: alongX ? 0 : Math.PI / 2 });
    k.box([w * 0.25, y + rh * 0.8, -d * 0.12], [0.6, rh * 1.0, 0.6], shade(wall, 0.7), { rz: 0.12 });
    k.box([0, y + 0.05, 0], [w + 0.4, 0.12, d + 0.4], shade(color, 0.8));
    return;
  }
  if (style === 'tent') {
    // a striped cone (a ride's or a stall's tent) with a pennant on top
    const r = Math.min(w, d) * 0.62, ch = Math.min(w, d) * 0.7;
    k.part('cone', [0, y + ch / 2, 0], [r * 2 + 0.6, ch, r * 2 + 0.6], color, { seg: 12 });
    k.part('cone', [0, y + ch * 0.32, 0], [r * 1.7 + 0.5, ch * 0.18, r * 1.7 + 0.5], '#ffffff', { seg: 12 });
    k.box([0, y + 0.1, 0], [w + 0.3, 0.2, d + 0.3], accent);
    k.cyl([0, y + ch + 0.6, 0], [0.08, 1.2, 0.08], theme.metal);
    k.box([0.3, y + ch + 1.0, 0], [0.6, 0.35, 0.04], accent);
    return;
  }
  if (style === 'coral') {
    // a shell dome with coral spikes
    k.part('dome', [0, y, 0], [w + 0.2, Math.min(w, d) * 0.55, d + 0.2], color);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; k.part('cone', [Math.cos(a) * w * 0.3, y + Math.min(w, d) * 0.35, Math.sin(a) * d * 0.3], [0.35, 1.4, 0.35], accent, { seg: 6, rz: Math.cos(a) * 0.4, rx: Math.sin(a) * 0.4 }); }
    return;
  }
  if (style === 'toy') {
    k.box([0, y + 0.2, 0], [w + 0.5, 0.4, d + 0.5], accent);
    const n = Math.max(2, Math.round(w / 1.4));
    for (let i = 0; i < n; i++) k.cyl([-w / 2 + (i + 0.5) * w / n, y + 0.55, 0], [0.6, 0.3, 0.6], shade(accent, 1.1));
    if (rng.chance(0.5)) k.part('gear', [w * 0.25, y + 1.6, d / 2 - 0.3], [2.2, 0.4, 2.2], theme.accent[0], { rx: Math.PI / 2, teeth: 10 });
    return;
  }
  if (style === 'japanese') {
    const over = low ? 0.35 : 0.9, gh = low ? 1.3 : 2.0;
    const alongX = w >= d;
    k.part('gable', [0, y + 0.1 + gh / 2, 0], alongX ? [w + over * 2, gh, d + over * 2] : [d + over * 2, gh, w + over * 2], color, { ry: alongX ? 0 : Math.PI / 2 });
    k.box([0, y + 0.15 + gh, 0], alongX ? [w + over * 2 + 0.2, 0.22, 0.3] : [0.3, 0.22, d + over * 2 + 0.2], shade(color, 0.7));
    k.box([0, y + 0.08, 0], [w + 0.4, 0.16, d + 0.4], shade(theme.wood, 0.8));
    return;
  }
  // pitched roofs: hip for wide footprints, gable otherwise
  const over = low ? 0.2 : 0.35, rh = Math.min(low ? 2.2 : Infinity, Math.min(w, d) * (low ? 0.3 : 0.45));
  if (rng.chance(0.45) || style === 'timber') {
    const alongX = w >= d;
    k.part('gable', [0, y + rh / 2, 0], alongX ? [w + over * 2, rh, d + over * 2] : [d + over * 2, rh, w + over * 2], color, { ry: alongX ? 0 : Math.PI / 2 });
    if (style === 'timber') for (let i = -1; i <= 1; i += 2) k.box([i * w / 4, y / 2, d / 2 + 0.03], [0.14, y, 0.04], shade(theme.wood, 0.8));
  } else {
    k.part('pyr', [0, y + rh / 2, 0], [w + over * 2, rh, d + over * 2], color, { ry: Math.PI / 4 });
  }
  if (rng.chance(0.35)) k.box([w * 0.28, y + rh * 0.7, -d * 0.15], [0.6, rh * 0.9, 0.6], shade(wall, 0.8));
  k.box([0, y + 0.05, 0], [w + 0.5, 0.12, d + 0.5], shade(color, 0.8));
}

// A walled block that stands on the floor as its own piece (alleys between houses, midfield buildings): a solid
// body w x d x h whose flat top is walkable like the terrain block it replaces (same footprint and height, so
// reachability and sightlines do not change), windows and doors on the faces that look onto open ground, and a
// roof. `faces` lists the open sides as [dx, dz] unit directions in the block's frame. The collider starts a little
// below the floor so there is no seam at floor level between it and the ground (a view must not slip through).
export function blockBuilding(k, theme, rng, { w, d, h, color, faces = [[0, 1], [0, -1], [1, 0], [-1, 0]], extra = 0, roofColor, low = true, dressing = true, collideFrom = -0.1 }) {
  k.tags?.add('house');
  k.box([0, h / 2, 0], [w, h, d], color);
  k.collider([0, (collideFrom + h) / 2, 0], [w, h - collideFrom, d], true);
  k.box([0, 0.3, 0], [w + 0.12, 0.6, d + 0.12], shade(color, 0.82));
  if (dressing) {
    const glass = theme.mood === 'night' ? theme.glow : '#3a4a5c', winM = theme.mood === 'night' ? { m: 'glow' } : undefined;
    for (const [dx, dz] of faces) {
      const len = dx ? d : w;
      const ry = Math.atan2(dx, dz);
      k.at(dx * (w / 2 + 0.03), 0, dz * (d / 2 + 0.03), ry, kk => {
        const n = Math.max(1, Math.floor(len / 4));
        for (let i = 0; i < n; i++) {
          const x = -len / 2 + (len / n) * (i + 0.5);
          const roll = rng.next();
          if (roll < 0.45) { kk.box([x, Math.min(h - 1, 2.6), 0], [1.4, 1.1, 0.06], glass, winM); kk.box([x, Math.min(h - 1, 2.6) - 0.6, 0.06], [1.7, 0.12, 0.14], shade(theme.wallDark, 0.9)); }
          else if (roll < 0.62) { kk.box([x, 1.15, 0], [1.3, 2.3, 0.06], shade(theme.wood, 0.7)); kk.box([x, 2.45, 0.08], [1.7, 0.18, 0.2], theme.trim); }
          // a wall light drawn without a collider: facade dressing must not block views or walking
          else if (roll < 0.74) { kk.box([x, Math.min(h - 0.6, 2.8), 0.12], [0.4, 0.25, 0.25], theme.glow, { m: 'glow' }); kk.box([x, Math.min(h - 0.6, 2.8) + 0.18, 0.1], [0.5, 0.08, 0.3], theme.metal); }
          else if (roll < 0.84) kk.box([x, 0.9, 0.04], [Math.min(3.6, len / n - 0.4), 0.22, 0.06], theme.trim);
        }
      });
    }
  }
  // cornice, an optional upper storey (looks only) and the roof
  k.box([0, h + 0.08, 0], [w + 0.2, 0.16, d + 0.2], shade(color, 0.78));
  if (extra > 0) k.box([0, h + 0.16 + extra / 2, 0], [w - 0.5, extra, d - 0.5], shade(color, 1.04));
  roofOn(k, theme, rng, { w: w - 0.5, d: d - 0.5, y: h + 0.16 + extra, style: theme.building, color: roofColor || rng.pick(theme.roof), wall: color, accent: rng.pick(theme.accent), low });
}

export function marketStall(k, theme, rng) {
  k.tags?.add('market');
  k.swap('prop/66', 2.8, kk => marketStallShapes(kk, theme, rng));
}
function marketStallShapes(k, theme, rng) {
  const c = rng.pick(theme.accent);
  k.box([0, 0.5, 0], [2.4, 1.0, 1.2], theme.wood);
  for (const x of [-1.1, 1.1]) for (const z of [-0.5, 0.5]) k.cyl([x, 1.25, z], [0.1, 2.5, 0.1], theme.wood);
  for (let i = 0; i < 6; i++) k.box([-1.25 + i * 0.5 + 0.25, 2.55, 0], [0.5, 0.08, 1.9], i % 2 ? c : '#f4efe6', { rx: 0.18 });
  for (let i = 0; i < 6; i++) k.part('sphere', [rng.range(-1, 1), 1.12, rng.range(-0.4, 0.4)], [0.28, 0.22, 0.28], rng.pick(['#e74c3c', '#f39c12', '#27ae60', '#f1c40f', '#8e44ad']));
  k.collider([0, 0.6, 0], [2.4, 1.2, 1.3], false);
}

// ---------------------------------------------------------------------------------------------
// Landmarks: tall, readable from anywhere. Footprint ~ size×size, origin at the base centre.
// ---------------------------------------------------------------------------------------------
// The asked centre piece (contents.js) is built larger: `theme.landmarkScale` ({ h, v }) for the kind
// `theme.landmarkScaleKind` (set by generate.js only when the request names the centre piece) grows every shape the
// landmark adds about its base: across by h, up by v (taller first: the footprint is what the paths need). Shapes
// turned off the vertical (clock faces, wheels) keep their proportions (all sizes by h), turning shapes (sails, a wheel)
// grow by v about their own centre so they stay round. Unset, nothing changes.
export function landmark(k, theme, rng, kind = theme.landmark, size = 8) {
  const sc = theme.landmarkScale && kind === theme.landmarkScaleKind ? theme.landmarkScale : null;
  if (!sc || (sc.h === 1 && sc.v === 1)) return landmarkBody(k, theme, rng, kind, size);
  const n = { parts: k.parts.length, colliders: k.colliders.length, anims: k.anims.length, hazards: k.hazards.length, models: k.models.length };
  const o = k.world([0, 0, 0]);
  const out = landmarkBody(k, theme, rng, kind, size);
  const { h, v } = sc;
  const sp = p => [o[0] + (p[0] - o[0]) * h, o[1] + (p[1] - o[1]) * v, o[2] + (p[2] - o[2]) * h];
  const anims = k.anims.slice(n.anims);
  const moved = new Map();
  anims.forEach((q, i) => { if (q.center) { const c = sp(q.center); moved.set(n.anims + i, { from: q.center, to: c }); q.center = c; } if (q.amp) q.amp *= v; });
  for (const q of k.parts.slice(n.parts)) {
    const m = q.a !== undefined && moved.get(q.a);
    if (m) { q.p = [m.to[0] + (q.p[0] - m.from[0]) * v, m.to[1] + (q.p[1] - m.from[1]) * v, m.to[2] + (q.p[2] - m.from[2]) * v]; q.s = q.s.map(x => x * v); continue; }
    q.p = sp(q.p);
    q.s = q.r[0] || q.r[2] ? q.s.map(x => x * h) : [q.s[0] * h, q.s[1] * v, q.s[2] * h];
  }
  for (const q of k.colliders.slice(n.colliders)) { q.p = sp(q.p); q.s = [q.s[0] * h, q.s[1] * v, q.s[2] * h]; }
  for (const q of k.hazards.slice(n.hazards)) { q.p = sp(q.p); q.s = [q.s[0] * h, q.s[1] * v, q.s[2] * h]; }
  for (const q of k.models.slice(n.models)) { q.p = sp(q.p); if (q.h) q.h *= v; }
  return { ...out, top: out.top * v, scale: sc };
}
function landmarkBody(k, theme, rng, kind, size) {
  k.tags?.add(kind);
  const wall = theme.wall[0], roof = theme.roof[0], acc = theme.accent[0];
  switch (kind) {
    case 'clocktower': {
      const w = Math.min(size, 6);
      k.solid([0, 0.6, 0], [w + 1.6, 1.2, w + 1.6], theme.wallDark);
      k.solid([0, 7, 0], [w, 12, w], wall);
      for (let i = 1; i < 4; i++) k.box([0, 1 + i * 3, 0], [w + 0.2, 0.2, w + 0.2], shade(wall, 0.85));
      k.box([0, 13.4, 0], [w + 0.6, 0.8, w + 0.6], shade(wall, 0.85));
      for (const [x, z, ry] of [[0, w / 2, 0], [0, -w / 2, Math.PI], [w / 2, 0, Math.PI / 2], [-w / 2, 0, -Math.PI / 2]]) {
        k.at(x, 11.2, z, ry, kk => {
          kk.cyl([0, 0, 0.12], [2.6, 0.18, 2.6], '#f8f2e2', { rx: Math.PI / 2, m: theme.mood === 'night' ? 'glow' : undefined });
          kk.cyl([0, 0, 0.05], [2.9, 0.12, 2.9], theme.trim, { rx: Math.PI / 2 });
          kk.box([0, 0.45, 0.24], [0.1, 0.9, 0.05], '#2a2a2a');
          kk.box([0.32, 0, 0.24], [0.65, 0.08, 0.05], '#2a2a2a');
        });
        k.at(x * 1.01, 6, z * 1.01, ry, kk => { kk.box([0, 0, 0.05], [0.9, 1.6, 0.1], '#3f5a6e'); kk.part('cyl', [0, 0.8, 0.05], [0.9, 0.12, 0.9], shade(wall, 0.8), { rx: Math.PI / 2 }); });
      }
      k.box([0, 14.8, 0], [w - 0.6, 2.2, w - 0.6], shade(wall, 1.05));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl([x * (w / 2 - 0.4), 14.8, z * (w / 2 - 0.4)], [0.5, 2.2, 0.5], shade(wall, 0.9));
      k.part('pyr', [0, 17.7, 0], [w + 0.6, 3.6, w + 0.6], roof, { ry: Math.PI / 4 });
      k.cyl([0, 20, 0], [0.12, 1.2, 0.12], theme.metal);
      k.part('sphere', [0, 20.7, 0], [0.4, 0.4, 0.4], theme.trim);
      return { top: 20.9 };
    }
    case 'turbine': {
      const r = size / 2;
      k.solid([0, 1.6, 0], [size + 2, 3.2, size * 0.7], theme.wall[1]);
      for (const x of [-1, 1]) k.box([x * (size / 2 + 0.6), 3.4, 0], [0.4, 0.4, size * 0.7], theme.trim);
      k.at(0, 3.2 + r * 0.55, 0, 0, kk => {
        kk.cyl([0, 0, 0], [size * 1.05, size * 0.62, size * 1.05], theme.metal, { rx: Math.PI / 2, seg: 32 });
        kk.cyl([0, 0, 0], [size * 1.1, size * 0.08, size * 1.1], shade(theme.metal, 0.8), { rx: Math.PI / 2, seg: 32 });
        const a = kk.anim({ type: 'spin', axis: 'z', speed: 0.6, center: [0, 0, size * 0.32] });
        kk.part('gear', [0, 0, size * 0.32], [size * 0.9, 0.3, size * 0.9], acc, { rx: Math.PI / 2, teeth: 12, a });
        for (let i = 0; i < 8; i++) kk.box([0, 0, size * 0.33], [size * 0.85, 0.35, 0.18], acc, { rz: i * Math.PI / 8, rx: 0, a });
        kk.cyl([0, 0, size * 0.36], [1.4, 0.4, 1.4], shade(theme.metal, 0.7), { rx: Math.PI / 2 });
      });
      k.collider([0, 3.2 + r * 0.55, 0], [size * 1.05, size * 1.05, size * 0.62], false);
      for (const x of [-1, 1]) k.solid([x * (size / 2 + 1.2), 2.6, -size * 0.1], [2.2, 5.2, 3], theme.wall[0]);
      k.box([0, 2.2, size * 0.36], [2, 2.6, 0.1], acc);
      return { top: 3.2 + size * 1.1 };
    }
    case 'pagoda': {
      let y = 0, w = Math.min(size, 7);
      k.solid([0, 0.5, 0], [w + 2, 1, w + 2], theme.wallDark);
      y = 1;
      for (let i = 0; i < 5; i++) {
        const fw = w * (1 - i * 0.14);
        k.solid([0, y + 1.1, 0], [fw, 2.2, fw], i % 2 ? theme.wall[0] : shade(theme.wood, 1.0));
        k.part('pyr', [0, y + 2.5, 0], [fw + 2.2, 0.9, fw + 2.2], roof, { ry: Math.PI / 4 });
        k.box([0, y + 2.1, 0], [fw + 0.6, 0.2, fw + 0.6], acc);
        y += 2.9;
      }
      k.cyl([0, y + 1.4, 0], [0.18, 3, 0.18], theme.trim);
      for (let i = 0; i < 5; i++) k.cyl([0, y + 0.3 + i * 0.5, 0], [0.7, 0.1, 0.7], theme.trim);
      return { top: y + 3 };
    }
    case 'reactor': {
      k.solid([0, 1, 0], [size + 2, 2, size + 2], theme.wall[1]);
      k.cyl([0, 7.5, 0], [size * 0.75, 11, size * 0.75], theme.wall[0], { seg: 8 });
      k.collider([0, 7.5, 0], [size * 0.6, 11, size * 0.6], false);
      const a = k.anim({ type: 'spin', axis: 'y', speed: 0.8, center: [0, 0, 0] });
      for (let i = 0; i < 4; i++) k.part('torus', [0, 4 + i * 2.8, 0], [size * 0.95, size * 0.95, 0.35], theme.accent[0], { rx: Math.PI / 2, m: 'glow', a });
      k.part('sphere', [0, 14.5, 0], [size * 0.6, size * 0.6, size * 0.6], theme.accent[1], { m: 'glow' });
      k.cyl([0, 17.5, 0], [0.25, 5, 0.25], theme.metal);
      k.part('sphere', [0, 20.2, 0], [0.7, 0.7, 0.7], theme.accent[0], { m: 'glow' });
      return { top: 20.5 };
    }
    case 'keep': {
      const w = Math.min(size, 7);
      k.solid([0, 5, 0], [w, 10, w], wall);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        k.cyl([x * w / 2, 6, z * w / 2], [2.2, 12, 2.2], shade(wall, 1.05), { seg: 10 });
        k.part('cone', [x * w / 2, 13.6, z * w / 2], [2.8, 3.2, 2.8], roof, { seg: 10 });
      }
      for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) { k.box([i * w / 5, 10.4, s * w / 2], [0.7, 0.8, 0.5], wall); k.box([s * w / 2, 10.4, i * w / 5], [0.5, 0.8, 0.7], wall); }
      k.box([0, 2, w / 2 + 0.03], [2.2, 4, 0.1], shade(theme.wood, 0.6));
      k.box([0, 7, w / 2 + 0.05], [1.4, 2.2, 0.1], acc);
      k.cyl([0, 12.5, 0], [0.12, 4, 0.12], theme.metal);
      k.box([0.7, 13.8, 0], [1.4, 0.9, 0.05], acc);
      return { top: 15.2 };
    }
    case 'pyramid': {
      let y = 0;
      for (let i = 0; i < 5; i++) { const s = size * 1.3 - i * size * 0.22; k.solid([0, y + 0.9, 0], [s, 1.8, s], i % 2 ? theme.wall[0] : theme.wall[1]); y += 1.8; }
      k.solid([0, y + 1.3, 0], [size * 0.35, 2.6, size * 0.35], theme.wall[2] || theme.wall[0]);
      k.box([0, y + 1.0, size * 0.18], [1.2, 1.8, 0.1], '#2a2a22');
      k.part('pyr', [0, y + 3.2, 0], [size * 0.45, 1.2, size * 0.45], acc, { ry: Math.PI / 4 });
      for (let i = 0; i < 5; i++) k.box([0, i * 1.8 + 0.9, size * 0.65 - i * size * 0.11], [2, 1.8, 0.6], shade(theme.wall[0], 0.9));
      return { top: y + 3.8 };
    }
    case 'dome': {
      k.solid([0, 3, 0], [size, 6, size], wall);
      k.part('dome', [0, 6, 0], [size * 0.95, size * 0.75, size * 0.95], acc);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        k.cyl([x * (size / 2 + 0.6), 6, z * (size / 2 + 0.6)], [1.2, 12, 1.2], shade(wall, 1.05), { seg: 8 });
        k.part('dome', [x * (size / 2 + 0.6), 12, z * (size / 2 + 0.6)], [1.4, 1.2, 1.4], acc);
      }
      k.box([0, 2.2, size / 2 + 0.05], [2.2, 4.2, 0.1], shade(theme.wood, 0.6));
      return { top: 6 + size * 0.75 };
    }
    case 'forge': {
      k.solid([0, 2.5, 0], [size + 1, 5, size], theme.wall[1]);
      k.cyl([size * 0.25, 9, -size * 0.2], [2.4, 9, 2.4], theme.wallDark, { seg: 8 });
      k.cyl([size * 0.25, 13.8, -size * 0.2], [2.8, 0.6, 2.8], theme.metal, { seg: 8 });
      k.part('cone', [size * 0.25, 14.8, -size * 0.2], [1.6, 1.4, 1.6], theme.glow, { m: 'glow' });
      k.box([0, 1.6, size / 2 + 0.05], [3, 3, 0.1], theme.glow, { m: 'glow' });
      k.part('cone', [-size * 0.25, 5.8, 0], [size * 0.9, 1.6, size * 0.9], theme.roof[1], { seg: 4, ry: Math.PI / 4 });
      return { top: 15.5 };
    }
    case 'cake': {
      const tiers = [[size * 1.2, 2.4, theme.wall[0]], [size * 0.9, 2.2, theme.wall[1]], [size * 0.6, 2.0, theme.wall[2]]];
      let y = 0;
      for (const [d, h, c] of tiers) {
        k.cyl([0, y + h / 2, 0], [d, h, d], c, { seg: 24 });
        k.collider([0, y + h / 2, 0], [d * 0.8, h, d * 0.8], false);
        k.part('torus', [0, y + h, 0], [d, d, 0.5], '#ffffff', { rx: Math.PI / 2 });
        y += h;
      }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.cyl([Math.cos(a) * size * 0.2, y + 0.9, Math.sin(a) * size * 0.2], [0.25, 1.8, 0.25], theme.accent[i % 3]); k.part('cone', [Math.cos(a) * size * 0.2, y + 2, Math.sin(a) * size * 0.2], [0.25, 0.45, 0.25], theme.glow, { m: 'glow' }); }
      k.part('sphere', [0, y + 1.0, 0], [1.8, 1.8, 1.8], '#e0303a');
      return { top: y + 2.4 };
    }
    case 'giant_tree': {
      k.cyl([0, 6, 0], [3.2, 12, 3.2], theme.wood, { seg: 10, taper: 0.7 });
      k.collider([0, 6, 0], [2.6, 12, 2.6], false);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; k.cyl([Math.cos(a) * 1.8, 0.6, Math.sin(a) * 1.8], [1, 1.6, 2.8], theme.wood, { ry: -a, rx: 0.5 }); }
      const f = theme.foliage;
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, r = i ? 3.4 : 0; k.part('sphere', [Math.cos(a) * r, 13.5 + (i % 2) * 1.5, Math.sin(a) * r], [6.5, 5, 6.5], shade(f[i % f.length], 1 + (i % 3) * 0.05), { m: 'leaf' }); }
      k.box([1.65, 6, 0], [0.1, 1.4, 1], theme.glow, { m: 'glow' });
      return { top: 18 };
    }
    // the room and object work's centre pieces (kitMore.js)
    // stage-2 landmarks (2026-11-16)
    case 'skyscraper': {
      // a stepped glass tower with lit floor bands and a spire (the near-future city)
      const w = Math.min(size, 7);
      let y = 0;
      k.solid([0, 0.5, 0], [w + 2, 1, w + 2], theme.wallDark);
      y = 1;
      for (const [f, hgt] of [[1, 9], [0.8, 7], [0.6, 5]]) {
        const fw = w * f;
        k.solid([0, y + hgt / 2, 0], [fw, hgt, fw], wall, { m: 'glass' });
        for (let yy = y + 1.2; yy < y + hgt - 0.3; yy += 1.4) k.box([0, yy, 0], [fw + 0.08, 0.12, fw + 0.08], theme.neon ? rng.pick(theme.accent) : shade(wall, 0.8), theme.neon ? { m: 'glow' } : undefined);
        k.box([0, y + hgt + 0.1, 0], [fw + 0.3, 0.2, fw + 0.3], shade(wall, 0.75));
        y += hgt + 0.2;
      }
      k.cyl([0, y + 2.5, 0], [0.25, 5, 0.25], theme.metal);
      k.part('sphere', [0, y + 5.2, 0], [0.6, 0.6, 0.6], acc, { m: 'glow' });
      k.tags?.add('skyscraper');
      return { top: y + 5.5 };
    }
    case 'manor': {
      // a gothic manor: a dark hall with a tall tower and a pointed roof (the haunted village)
      const w = Math.min(size, 7), L = w * 1.3;
      k.solid([0, 0.3, 0], [w + 1.4, 0.6, L + 1.4], theme.wallDark);
      k.solid([0, 0.6 + 3.4, 0], [w, 6.8, L], wall);
      k.part('gable', [0, 7.4 + 1.8, 0], [w + 0.6, 3.6, L + 0.6], roof);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const y of [2.2, 5.2]) k.box([s * (w / 2 + 0.04), y, -L / 2 + 1.2 + i * (L - 2.4) / 2], [0.1, 1.5, 0.8], theme.mood === 'night' && (i + (y > 3 ? 1 : 0)) % 2 ? theme.glow : '#1c1a24', theme.mood === 'night' && (i + (y > 3 ? 1 : 0)) % 2 ? { m: 'glow' } : undefined);
      const tz = L / 2 - 1, tw = Math.min(3.2, w * 0.5);
      k.solid([w / 2 - tw / 2, 0.6 + 6.5, tz], [tw, 13, tw], shade(wall, 0.92));
      k.part('cone', [w / 2 - tw / 2, 13.6 + 2.6, tz], [tw + 0.8, 5.2, tw + 0.8], roof, { seg: 8 });
      k.box([0, 1.7, L / 2 + 0.05], [1.6, 2.6, 0.1], shade(theme.wood, 0.6));
      k.tags?.add('manor');
      return { top: 19 };
    }
    case 'bathhouse': {
      // a three-storey wooden bathhouse with a chimney and steam (the hot-spring town)
      const w = Math.min(size + 0.5, 8), d = w * 0.7;
      let y = 0;
      k.solid([0, 0.4, 0], [w + 1.2, 0.8, d + 1.2], theme.wallDark);
      y = 0.8;
      for (let i = 0; i < 3; i++) {
        const fw = w * (1 - i * 0.18), fd = d * (1 - i * 0.18);
        k.solid([0, y + 1.5, 0], [fw, 3, fd], i % 2 ? shade(theme.wood, 1.1) : wall);
        for (let j = -1; j <= 1; j++) k.box([j * fw * 0.3, y + 1.6, fd / 2 + 0.04], [fw * 0.22, 1.4, 0.06], '#f6efe0', theme.mood === 'night' || theme.mood === 'sunset' ? { m: 'glow' } : undefined);
        k.part('gable', [0, y + 3.6, 0], [fw + 1.6, 1.4, fd + 1.6], roof);
        y += 3.6;
      }
      k.box([0, 2.2, d / 2 + 0.6], [2.4, 1.2, 0.06], acc);
      k.cyl([w * 0.35, y + 1.5, -d * 0.2], [0.9, 6, 0.9], shade(wall, 0.7), { seg: 10 });
      for (let i = 0; i < 4; i++) k.part('sphere', [w * 0.35 + i * 0.3, y + 4.8 + i * 1.1, -d * 0.2 - i * 0.2], [1.4 + i * 0.5, 1.0 + i * 0.4, 1.4 + i * 0.5], '#f4f2ee', { shadow: false });
      k.tags?.add('bathhouse');
      return { top: y + 6 };
    }
    // stage-3 centre pieces (kitParts.js)
    case 'shrine': return shrine(k, theme, rng, size);
    case 'station': return station(k, theme, rng, size);
    case 'carousel': return carousel(k, theme, rng, size);
    case 'windmill': return windmill(k, theme, rng, size);
    case 'church': return church(k, theme, rng, size);
    case 'ferris_wheel': return ferrisWheel(k, theme, rng, size);
    case 'school': return school(k, theme, rng, size);
    // round 1 of widening (2026-11-17, kitExpand.js)
    case 'temple': return temple(k, theme, rng, size);
    case 'lighthouse': return lighthouseTower(k, theme, rng, size);
    case 'candy_house': return candyHouse(k, theme, rng, size);
    case 'pirate_ship': return pirateShip(k, theme, rng, size);
    case 'liner': return linerShip(k, theme, rng, size);
    case 'rocket': return rocketPad(k, theme, rng, size);
    case 'dinosaur': return dinosaurFossil(k, theme, rng, size);
    default:
      return landmarkBody(k, theme, rng, 'clocktower', size);
  }
}

// ---------------------------------------------------------------------------------------------
// Bridges
// ---------------------------------------------------------------------------------------------
// Arched stone bridge along local z from (0,0,-len/2) to (0,0,len/2), deck at y = deckY, walls/railings both sides.
export function archBridge(k, theme, { len, width = 3.2, deckY = 0, color, rail }) {
  k.tags?.add('bridge');
  const c = color || theme.trim;
  const rise = 0.9, n = 10;
  // deck: shallow hump walked as small steps
  for (let i = 0; i < n; i++) {
    const z0 = -len / 2 + len * i / n, z1 = z0 + len / n, zm = (z0 + z1) / 2;
    const y = deckY + rise * Math.sin(Math.PI * (i + 0.5) / n);
    k.floor([0, y - 0.2, zm], [width, 0.4, len / n + 0.02], i % 2 ? c : shade(c, 0.95));
    for (const s of [-1, 1]) {
      k.box([s * (width / 2 + 0.15), y + 0.35, zm], [0.3, 0.9, len / n + 0.02], rail || shade(c, 1.05));
      k.collider([s * (width / 2 + 0.15), y + 0.45, zm], [0.3, 1.1, len / n], false);
    }
  }
  k.part('arch', [0, deckY - 0.4, 0], [len * 0.92, 2.4, width + 0.6], shade(c, 0.92), { ry: Math.PI / 2 });
  for (const s of [-1, 1]) k.box([0, deckY - 1.4, s * (len / 2 - 0.4)], [width + 0.8, 2.8, 0.8], shade(c, 0.85));
}

// Steel catwalk along local x, length len, at height h, with posts down to ground.
export function catwalk(k, theme, { len, width = 3, h, color, rail, pillarEvery = 6, base = 0, gaps = [] }) {
  k.floor([0, h - 0.2, 0], [len, 0.4, width], color);
  k.box([0, h - 0.48, 0], [len, 0.16, width - 0.4], shade(color, 0.7));
  for (const s of [-1, 1]) {
    // railing segments, leaving openings where stairs join from the side
    const cuts = gaps.filter(g => g.side === s).map(g => [g.x - g.w / 2, g.x + g.w / 2]).sort((a, b) => a[0] - b[0]);
    let from = -len / 2;
    for (const [c0, c1] of [...cuts, [len / 2, len / 2]]) {
      if (c0 - from > 0.3) k.at((from + c0) / 2, h, s * (width / 2 - 0.05), 0, kk => railing(kk, { length: c0 - from, color: rail || theme.trim }));
      from = Math.max(from, c1);
    }
  }
  const n = Math.max(1, Math.round(len / pillarEvery));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + len * i / n;
    const ph = h - 0.6 - base;
    if (ph > 0.3) k.solid([x, base + ph / 2, 0], [0.9, ph, Math.max(1, width - 1)], theme.wall[1]);
    k.box([x, h - 0.75, 0], [1.4, 0.5, width], theme.wall[0]);
  }
}

// ---------------------------------------------------------------------------------------------
// Athletic mechanics
// ---------------------------------------------------------------------------------------------
export function conveyor(k, theme, { len, width = 2.6, h, speed = 2, color }) {
  k.tags?.add('conveyor');
  const body = color || theme.wallDark;
  k.box([0, h - 0.5, 0], [len, 1.0, width + 0.4], body);
  if (h > 1.3) for (const x of [-len / 2 + 1, 0, len / 2 - 1]) k.box([x, (h - 1) / 2, 0], [0.6, h - 1, width - 0.4], theme.metal);
  k.floor([0, h - 0.06, 0], [len, 0.12, width], '#4a4f5c');
  for (const s of [-1, 1]) { k.cyl([s * len / 2, h - 0.45, 0], [0.9, width + 0.5, 0.9], theme.accent[0], { rx: Math.PI / 2 }); k.box([0, h - 0.5, s * (width / 2 + 0.25)], [len, 0.3, 0.12], theme.trim); }
  const a = k.anim({ type: 'scroll', dir: [Math.sign(speed), 0, 0], speed: Math.abs(speed), period: 1.6 });
  const n = Math.floor(len / 1.6);
  for (let i = 0; i < n; i++) {
    k.part('wedge', [-len / 2 + 0.8 + i * 1.6, h + 0.01, 0], [width * 0.5, 0.03, 0.5], '#f4f4f4', { ry: speed > 0 ? -Math.PI / 2 : Math.PI / 2, a, m: 'glow' });
  }
  // the walkable belt pushes the player
  k.colliders[k.colliders.length - (2 * 0) - 1].push = (() => { const ry = k.t.ry; return [Math.cos(ry) * speed, -Math.sin(ry) * speed]; })();
  // boxes riding the belt: obstacles that move with it
  const blocks = Math.max(1, Math.round(len / 6));
  for (let i = 0; i < blocks; i++) {
    const anim = k.anim({ type: 'slide', dir: [Math.sign(speed), 0, 0], amp: len - 1.6, period: (len - 1.6) / Math.abs(speed), phase: i / blocks, loop: true, center: [-Math.sign(speed) * (len / 2 - 0.8), 0, 0] });
    const c = theme.accent[(i + 1) % theme.accent.length];
    k.box([-Math.sign(speed) * (len / 2 - 0.8), h + 0.6, 0], [1.1, 1.1, 1.1], c, { a: anim });
    k.collider([-Math.sign(speed) * (len / 2 - 0.8), h + 0.6, 0], [1.1, 1.1, 1.1], false, { a: anim, tag: 'pusher' });
  }
}

export function gearPlatform(k, theme, { r, h, speed = 0.35, color, plank }) {
  k.tags?.add('gear');
  const a = k.anim({ type: 'spin', axis: 'y', speed, center: [0, 0, 0] });
  k.cyl([0, h / 2 - 0.3, 0], [1.2, h - 0.6, 1.2], theme.metal);
  k.part('gear', [0, h - 0.25, 0], [r * 2, 0.5, r * 2], color, { teeth: 12, a });
  k.cyl([0, h + 0.05, 0], [1.2, 0.2, 1.2], shade(theme.metal, 1.2), { a });
  k.collider([0, h - 0.25, 0], [(r - 0.15) * 2, 0.5, (r - 0.15) * 2], true, { a, tag: 'disc', shape: 'cyl' });
  for (let i = 0; i < 4; i++) {
    const ang = i * Math.PI / 2 + Math.PI / 4;
    k.box([Math.cos(ang) * (r - 0.9), h + 0.1, Math.sin(ang) * (r - 0.9)], [1.5, 0.22, 1.0], plank || theme.wood, { ry: -ang, a });
  }
}

// Low enough to step onto (0.55 m); standing on it launches the player upward.
export function springPad(k, theme, { power = 17 } = {}) {
  k.tags?.add('spring_pad');
  k.cyl([0, 0.1, 0], [1.9, 0.2, 1.9], theme.metal);
  for (let i = 0; i < 2; i++) k.part('torus', [0, 0.24 + i * 0.1, 0], [1.3, 1.3, 0.1], '#d8dce3', { rx: Math.PI / 2 });
  k.cyl([0, 0.47, 0], [2.0, 0.16, 2.0], '#e0393e');
  k.part('star', [0, 0.56, 0], [1.1, 0.04, 1.1], '#ffffff');
  k.collider([0, 0.275, 0], [1.8, 0.55, 1.8], true, { spring: power, tag: 'spring' });
}

export function liftPlatform(k, theme, { from, to, period = 8, size = 3 }) {
  k.tags?.add('lift');
  const a = k.anim({ type: 'lift', amp: to - from, period, phase: 0 });
  k.box([0, from - 0.2, 0], [size, 0.4, size], theme.accent[0], { a });
  k.box([0, from + 0.02, 0], [size - 0.4, 0.05, size - 0.4], theme.trim, { a });
  k.collider([0, from - 0.2, 0], [size, 0.4, size], true, { a, tag: 'lift' });
  for (const s of [-1, 1]) k.cyl([s * (size / 2 + 0.3), (from + to) / 2, -size / 2], [0.25, to - from + 1, 0.25], theme.metal);
  return a;
}

export function blinkPlatform(k, theme, { w = 2.4, d = 1.6, h, period = 3, phase = 0, color }) {
  k.tags?.add('blink_platform');
  const a = k.anim({ type: 'blink', period, phase, on: 0.62, center: [0, h - 0.15, 0] });
  k.box([0, h - 0.15, 0], [w, 0.3, d], color || '#e04a5a', { a });
  k.box([0, h - 0.02, 0], [w - 0.3, 0.05, d - 0.3], '#ffffff', { a });
  k.box([0, h - 0.35, -d / 2], [0.3, 0.3, 0.3], theme.metal);
  k.collider([0, h - 0.15, 0], [w, 0.3, d], true, { a, tag: 'blink' });
}

export function ring(k, color, d = 2.4) {
  k.tags?.add('ring');
  k.part('torus', [0, 0, 0], [d, d, 0.4], color, { m: 'glow' });
}

export function star(k, color, size = 1.2, spin = true) {
  k.tags?.add('star');
  const a = spin ? k.anim({ type: 'spin', axis: 'y', speed: 1.4, center: [0, 0, 0] }) : undefined;
  k.part('star', [0, 0, 0], [size, size * 0.35, size], color, { rx: Math.PI / 2, m: 'glow', a });
}

export function coin(k) {
  k.tags?.add('coin');
  const a = k.anim({ type: 'spin', axis: 'y', speed: 2.2, center: [0, 0, 0] });
  k.cyl([0, 0, 0], [0.55, 0.1, 0.55], '#ffcf33', { rx: Math.PI / 2, m: 'glow', a });
}

// The athletic overview looks from the front-left ([-50, 46, 58] towards the island). A cloud of the ring round the
// island at angle `a` (x = cos a, z = 0.8 sin a) that is on that side is moved from its height `y` (-6..14) down to
// -15..-10, under the island, so it never covers the island's rim or floor in the overview.
const CAMERA_SIDE = (() => { const l = Math.hypot(50, 58); return [-50 / l, 58 / l]; })();
export function lowOnCameraSide(a, y) {
  // the layout may be mirrored (x -> -x) after it is planned, so a cloud counts as on the camera's side either way
  const d = s => s * Math.cos(a) * CAMERA_SIDE[0] + 0.8 * Math.sin(a) * CAMERA_SIDE[1];
  return d(1) > -0.3 || d(-1) > -0.3 ? -15 + (y + 6) / 20 * 5 : y;
}

