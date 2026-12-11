// Original public-square props authored in a Claude Code session (no external assets).
// Units m, Y-up, front +Z. Usage: node build.mjs <output folder>
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(buf => { this.result = buf; this.onload?.({ target: this }); this.onloadend?.({ target: this }); }).catch(err => this.onerror?.(err));
    }
  };
}
const out = resolve(process.argv[2] || 'out');
await mkdir(out, { recursive: true });

const M = (name, color, roughness = .85, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ name, color, roughness, metalness, ...extra });
const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const cyl = (rt, rb, h, mat, x, y, z, seg = 16, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const sphere = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
const torus = (R, t, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.TorusGeometry(R, t, 6, 24), mat); m.position.set(x, y, z); m.rotation.x = Math.PI / 2; return m; };
const lathe = (pts, mat, x = 0, y = 0, z = 0, seg = 24) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg), mat); m.position.set(x, y, z); return m; };

// ---------- 1. Cast-iron double street lamp ----------
function streetLamp() {
  const iron = M('lamp_iron', 0x23262b, .55, .6), stone = M('lamp_base_stone', 0x8d897f, .92),
    glass = M('lamp_glass', 0xffe2a0, .3, 0, { emissive: new THREE.Color(0xffc060), emissiveIntensity: .9 }), brass = M('lamp_brass', 0xb08a3c, .45, .7);
  const g = new THREE.Group();
  g.add(box(.56, .18, .56, stone, 0, .09, 0), box(.4, .14, .4, stone, 0, .25, 0));
  g.add(cyl(.055, .075, 2.66, iron, 0, 1.65, 0, 18), cyl(.1, .1, .08, brass, 0, .36, 0, 18), cyl(.09, .09, .06, brass, 0, 1.3, 0, 18), cyl(.1, .1, .08, brass, 0, 2.95, 0, 18));
  g.add(box(1.0, .06, .06, iron, 0, 2.95, 0), box(.07, .3, .07, iron, 0, 2.8, 0));
  for (const s of [-1, 1]) {
    const x = s * .5;
    g.add(cyl(.11, .13, .05, iron, x, 3.005, 0, 14), box(.2, .3, .2, glass, x, 3.18, 0));
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) g.add(box(.025, .32, .025, iron, x + cx * .1, 3.18, cz * .1));
    g.add(cyl(.02, .17, .16, iron, x, 3.41, 0, 4, 0, Math.PI / 4), sphere(.032, brass, x, 3.5, 0));
    g.add(box(.05, .12, .05, iron, x - s * .06, 2.99, 0, 0, 0, s * .6));
  }
  return g;
}

// ---------- 2. Market barrels, crates and sacks ----------
function marketStack() {
  const wood = M('barrel_wood', 0x7b5230, .88), hoop = M('barrel_iron_hoop', 0x2d2f33, .5, .6), crate = M('crate_wood', 0xa7783f, .9),
    trim = M('crate_trim', 0x5d3f22, .9), fruit = M('produce_apple', 0xb7312a, .6), sack = M('sack_cloth', 0xc8b588, 1);
  const g = new THREE.Group();
  const profile = [[.001, 0], [.22, 0], [.27, .15], [.3, .45], [.27, .75], [.22, .9], [.001, .9]];
  const barrel = (x, z) => { g.add(lathe(profile, wood, x, 0, z, 18)); for (const [r, y] of [[.27, .15], [.3, .45], [.27, .75]]) g.add(torus(r + .006, .014, hoop, x, y, z)); };
  barrel(-.65, .2); barrel(-.65, -.45);
  const open = (x, y, z, w, h, d) => {
    g.add(box(w, .03, d, crate, x, y + .015, z), box(w, h, .03, crate, x, y + h / 2, z + d / 2 - .015), box(w, h, .03, crate, x, y + h / 2, z - d / 2 + .015),
      box(.03, h, d - .06, crate, x - w / 2 + .015, y + h / 2, z), box(.03, h, d - .06, crate, x + w / 2 - .015, y + h / 2, z));
    g.add(box(w - .08, .17, d - .08, trim, x, y + .115, z));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.add(sphere(.055, fruit, x - w / 2 + .1 + i * (w - .2) / 3, y + .24, z - d / 2 + .1 + j * (d - .2) / 2));
  };
  const closed = (x, y, z, w, h, d) => {
    g.add(box(w, h, d, crate, x, y + h / 2, z));
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) g.add(box(.045, h + .01, .045, trim, x + cx * (w / 2 - .02), y + h / 2, z + cz * (d / 2 - .02)));
    g.add(box(w + .01, .04, d + .01, trim, x, y + h - .02, z));
  };
  open(.35, 0, .1, .6, .3, .45); closed(.95, 0, -.4, .45, .45, .45); closed(.95, .45, -.4, .4, .28, .4);
  g.add(sphere(.25, sack, .95, .88, -.4, 1, .6, .8));
  return g;
}

// ---------- 3. Stone well with a gabled timber roof ----------
function stoneWell() {
  const stone = M('well_stone', 0x8b867a, .95, 0, { side: THREE.DoubleSide }), mortar = M('well_mortar', 0x5f5b53, 1), water = M('well_water', 0x1c3b53, .12, .1),
    wood = M('well_timber', 0x6a4527, .88), roof = M('well_roof', 0x4d3220, .9), rope = M('well_rope', 0xb59a6a, 1);
  const g = new THREE.Group();
  g.add(lathe([[.58, 0], [.8, 0], [.8, .82], [.76, .88], [.62, .88], [.58, .82], [.58, 0]], stone, 0, 0, 0, 28));
  for (const y of [.28, .56]) g.add(torus(.8, .012, mortar, 0, y, 0));
  g.add(cyl(.575, .575, .03, water, 0, .45, 0, 28));
  for (const s of [-1, 1]) g.add(box(.12, 1.85, .12, wood, s * .7, 1.725, 0));
  g.add(box(2.0, .1, .1, wood, 0, 2.65, 0));
  const rise = Math.sin(.56) * 1.1;
  for (const s of [-1, 1]) g.add(box(2.0, .06, 1.1, roof, 0, 2.7 - rise / 2, s * .465, s * .56, 0, 0));
  g.add(box(2.05, .08, .14, mortar, 0, 2.72, 0));
  g.add(cyl(.05, .05, 1.9, wood, 0, 1.55, 0, 12, 0, 0, Math.PI / 2), box(.06, .4, .06, wood, .95, 1.35, 0));
  g.add(cyl(.012, .012, .67, rope, 0, 1.215, 0, 6), cyl(.13, .1, .2, wood, 0, .78, 0, 14));
  return g;
}

const defs = [
  { id: 'iron_street_lamp', label: '鋳鉄の二灯式街灯', build: streetLamp, category: 'lighting', family: 'street_lamp',
    description: '石の台座、鋳鉄の支柱、真鍮の飾り輪、腕の両端に灯具を持つ高さ約3.5mの街灯。灯具は発光材質で、光源そのものは持たない。',
    aliases: ['street lamp', 'lamp post', 'iron lamp', 'lantern post', '街灯', '街路灯', '外灯'], tags: ['街灯', '街路', '広場', '公園', '夜', '照明', '商店街', '通り'] },
  { id: 'market_barrel_crate_stack', label: '市場の樽と木箱と荷', build: marketStack, category: 'market', family: 'goods',
    description: '鉄のたがが付いた木樽2個、りんごを盛った木箱、積んだ木箱、麻袋を並べた市場の荷。屋台の脇や倉庫前に置ける。',
    aliases: ['barrels and crates', 'market goods', 'apple crate', 'barrel', '樽', '木箱', '荷物', '積み荷', 'りんご箱'], tags: ['樽', '木箱', '市場', '屋台', '倉庫', '荷物', '商店', '港', '村'] },
  { id: 'stone_wishing_well', label: '屋根付きの石井戸', build: stoneWell, category: 'architecture', family: 'well',
    description: '実際にくぼんだ石積みの井筒、底の水面、2本の木柱と切妻屋根、巻き上げ棒、縄と桶を持つ井戸。直径約1.6m、高さ約2.8m。',
    aliases: ['well', 'stone well', 'wishing well', '井戸', '石井戸', '水汲み場'], tags: ['井戸', '村', '広場', '中庭', '庭園', '公園', '水', '農村'] },
];

const models = [];
for (const def of defs) {
  const scene = new THREE.Scene(), group = def.build();
  scene.add(group);
  const b0 = new THREE.Box3().setFromObject(group, true);
  group.position.x -= (b0.min.x + b0.max.x) / 2; group.position.z -= (b0.min.z + b0.max.z) / 2; group.position.y -= b0.min.y;
  const bb = new THREE.Box3().setFromObject(group, true);
  let tris = 0; const mats = new Set();
  group.traverse(o => { if (o.isMesh) { const g = o.geometry; tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3; mats.add(o.material); } });
  const bytes = Buffer.from(await new Promise((res, rej) => new GLTFExporter().parse(scene, res, rej, { binary: true })));
  await writeFile(join(out, `${def.id}.glb`), bytes);
  models.push({ id: def.id, label: def.label, description: def.description, aliases: def.aliases, tags: def.tags, role: 'prop', category: def.category, family: def.family,
    path: `${def.id}.glb`, size: bb.getSize(new THREE.Vector3()).toArray(), bounds: { min: bb.min.toArray(), max: bb.max.toArray() },
    triangles: Math.round(tris), materials: mats.size, sha256: createHash('sha256').update(bytes).digest('hex'), scale: 1, frontYaw: 0,
    source: 'Claude Codeセッションでの独自形状制作', license: { type: 'project-original', externalAssets: false } });
}
await writeFile(join(out, 'manifest.json'), JSON.stringify({ models }, null, 2));
console.log(JSON.stringify(models.map(m => ({ id: m.id, size: m.size.map(v => +v.toFixed(3)), tris: m.triangles, mats: m.materials }))));
