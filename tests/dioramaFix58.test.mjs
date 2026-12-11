// (2026-12-01, docs chapter 58) fixes of recheck 7: branches inside the colliders, lighter GLB copies, lighter details,
// finishes for leafy shapes / trunks / rugs / banners, dead trees, toy worlds' trees. All drawing-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { treeLook, TREE_FIT, LEAF_CLEAR, FOOT_FRAC, SXZ_MIN } from '../src/diorama/render/vegetation.js';
import { natureFamily, isTrunk, baseGeometry, mergeParts } from '../src/diorama/render/geometry.js';
import { detailRole, expandDetail } from '../src/diorama/render/details.js';
import { dedupeGlb } from '../src/core/glbDedupe.js';
import { COVER_ON, FADE_NEAR, FADE_FAR } from '../src/diorama/render/groundCover.js';
import { MODEL_PATHS } from '../src/diorama/kit.js';
import { shipInDesktop } from '../tools/desktop_assets.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { PATTERNS } from '../src/diorama/render/finishPatterns.js';

// --- a small GLB reader: JSON, binary, an accessor's numbers, every mesh's vertices in the model frame ---
function readGlb(file) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12);
  return { json: JSON.parse(b.subarray(20, 20 + jl).toString('utf8')), bin: b.subarray(28 + jl), size: b.length };
}
function accessor({ json, bin }, i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const read = { 5126: (o) => bin.readFloatLE(o), 5123: (o) => bin.readUInt16LE(o), 5125: (o) => bin.readUInt32LE(o), 5121: (o) => bin.readUInt8(o) }[a.componentType];
  const step = { 5126: 4, 5123: 2, 5125: 4, 5121: 1 }[a.componentType], stride = v.byteStride || step * n, base = (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = [];
  for (let k = 0; k < a.count; k++) { const row = []; for (let c = 0; c < n; c++) row.push(read(base + k * stride + c * step)); out.push(row); }
  return out;
}
const mul = (m, p) => [0, 1, 2].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
function nodeMatrix(nd) {
  if (nd.matrix) return nd.matrix;
  const [x, y, z, w] = nd.rotation || [0, 0, 0, 1], [sx, sy, sz] = nd.scale || [1, 1, 1], t = nd.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, ...t, 1];
}
// bark triangles (not the leaf / needle material) in the model frame, and the model's bounds
function barkTriangles(file) {
  const g = readGlb(file), tris = []; let y0 = Infinity, y1 = -Infinity;
  const walk = (ni, parent) => {
    const nd = g.json.nodes[ni], m = nodeMatrix(nd);
    const M = parent ? Array.from({ length: 16 }, (_, k) => { const c = Math.floor(k / 4), r = k % 4; let s = 0; for (let i = 0; i < 4; i++) s += parent[i * 4 + r] * m[c * 4 + i]; return s; }) : m;
    if (nd.mesh !== undefined) for (const p of g.json.meshes[nd.mesh].primitives) {
      const pos = accessor(g, p.attributes.POSITION).map(q => mul(M, q));
      for (const q of pos) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      if (/lea|pine/i.test(g.json.materials[p.material].name || '')) continue;
      const idx = accessor(g, p.indices).map(r => r[0]);
      for (let t = 0; t < idx.length; t += 3) tris.push([pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]]]);
    }
    for (const c of nd.children || []) walk(c, M);
  };
  for (const n of g.json.scenes[g.json.scene || 0].nodes) walk(n, null);
  return { tris, y0, H: y1 - y0 };
}

test('every textured tree: bark below the lowest leaf stays inside TREE_FIT.bark (after cutting the low branches)', () => {
  for (const [path, fit] of Object.entries(TREE_FIT)) {
    const { tris, y0, H } = barkTriangles(`public/${path}.glb`);
    let widest = 0;
    for (const t of tris) {
      const fy = t.map(q => (q[1] - y0) / H), r = t.map(q => Math.hypot(q[0], q[2]) / H);
      // the draw-time cut (render/vegetation.js trimLowBranches)
      if (fit.trim && Math.min(...fy) < fit.leaf && Math.max(...r) > fit.trim) continue;
      for (let k = 0; k < 3; k++) if (fy[k] < fit.leaf && fy[k] >= FOOT_FRAC) widest = Math.max(widest, r[k]);
    }
    assert.ok(widest <= fit.bark + 0.002, `${path} bark ${widest.toFixed(4)} > ${fit.bark}`);
  }
});

test('placed trees: bark inside the collider below LEAF_CLEAR, never thinner than SXZ_MIN; the same place gives the same tree', () => {
  const BASE = { 'tree/29': 4.3, 'tree/39': 4.8, 'tree/35': 4.8, 'tree/34': 3.6, 'tree/46': 3.6 };
  let fitted = 0, dead = 0;
  for (const [t, m, s] of [['丘の上の古いお屋敷', 'free', 1001], ['雪原の要塞', 'free', 733], ['広い草原でかくれんぼ', 'free', 2002], ['溶岩が流れる火山の中を、動く足場を跳び移って頂上を目指すアスレチック', 'athletic', 435573165]]) {
    for (const o of generateDiorama({ text: t, mode: m, seed: s, useAI: false }).objects) for (const md of o.diorama?.models || []) {
      if (!BASE[md.path]) continue;
      const l = treeLook(md);
      if (!l.fit) continue;
      fitted++; if (l.path.endsWith('deadtree1')) dead++;
      const f = TREE_FIT[l.path], scale = md.h / BASE[md.path];
      assert.ok(f.bark * l.h * l.sxz <= 0.3 * scale + 0.011, `${t} bark`);
      assert.ok(f.leaf * l.h >= LEAF_CLEAR - 0.01, `${t} lowest leaf / branch`);
      assert.ok(l.sxz >= SXZ_MIN - 1e-9);
      assert.deepEqual(treeLook(md), l);
    }
  }
  assert.ok(fitted > 40 && dead > 10, `${fitted} ${dead}`);
});

test('toy and candy worlds: the textured trees in toy colours (option B, chosen 2026-12-01)', () => {
  const md = { path: 'tree/29', p: [3, 0, 4], h: 4.3, ry: 0 };
  const toy = treeLook(md, { toy: true }), plain = treeLook(md);
  assert.equal(toy.fit, true); assert.equal(toy.toy, true);
  // the same tree, size and place as outside a toy world; only the materials differ (DioramaObject.jsx)
  assert.equal(toy.path, plain.path); assert.equal(toy.h, plain.h); assert.equal(toy.sxz, plain.sxz);
});

test('details: one ring per window frame, round door knobs with few vertices, rugs and banners as cloth', () => {
  const win = { g: 'box', p: [1, 2, 3], s: [0.8, 1.15, 0.08], r: [0, 0.5, 0], c: '#3f5a6e' };
  const w = expandDetail(win);
  assert.equal(w.filter(p => p.g === 'wframe').length, 1);
  assert.ok(w.length <= 5);
  // the ring has the outline of the four boxes it replaced: outer = glass + 2 frame widths
  const ring = w.find(p => p.g === 'wframe');
  assert.ok(Math.abs(ring.s[0] * ring.fr[0] - 0.8) < 1e-9 && Math.abs(ring.s[1] * ring.fr[1] - 1.15) < 1e-9);
  // across the thin x axis the ring turns a quarter
  const side = expandDetail({ ...win, s: [0.08, 1.15, 0.8], r: [0, 0, 0] }).find(p => p.g === 'wframe');
  assert.ok(Math.abs(side.r[1] - Math.PI / 2) < 1e-9);
  const door = expandDetail({ g: 'box', p: [0, 0, 0], s: [1.3, 2.3, 0.08], r: [0, 0, 0], c: '#5a3d24' });
  const knobs = door.filter(p => p.m === 'metal');
  assert.equal(knobs.length, 2);
  for (const k of knobs) { assert.equal(k.g, 'cyl'); assert.ok(baseGeometry(k).attributes.position.count <= 120); }
  assert.equal(detailRole({ g: 'box', p: [0, 0.01, 0], s: [7.5, 0.02, 11.5], r: [0, 0, 0], c: '#6f8f6a' }), 'rug');
  assert.equal(expandDetail({ g: 'box', p: [0, 0.01, 0], s: [7.5, 0.02, 11.5], r: [0, 0, 0], c: '#6f8f6a' })[0].tx, 'rug');
  // a pale athletic pad or a street paving strip is not a rug
  assert.equal(detailRole({ g: 'box', p: [0, 0, 0], s: [1.7, 0.05, 2.1], r: [0, 0, 0], c: '#ffffff' }), null);
  assert.equal(detailRole({ g: 'box', p: [0, 1.2, 0], s: [0.9, 2.4, 0.06], r: [0, 0, 0], c: '#c0392b' }), 'banner');
  assert.equal(expandDetail({ g: 'box', p: [0, 1.2, 0], s: [0.9, 2.4, 0.06], r: [0, 0, 0], c: '#c0392b' })[0].tx, 'cloth');
  assert.ok(mergeParts([...w, ...door]).length >= 2);
});

test('leafy shapes, trunks and rugs get their own finishes', () => {
  assert.equal(natureFamily({ g: 'sphere', p: [0, 0, 0], s: [6.5, 5, 6.5], c: '#3f7a2f', m: 'leaf' }).id, 'foliage');
  assert.equal(natureFamily({ g: 'box', p: [0, 0, 0], s: [4, 1.6, 0.8], c: '#4a6a32', m: 'leaf' }).id, 'foliage');
  const trunk = { g: 'cyl', p: [0, 0, 0], s: [3.2, 12, 3.2], c: '#6a4a2e', seg: 10, taper: 0.7 };
  assert.ok(isTrunk(trunk)); assert.equal(natureFamily(trunk).id, 'bark');
  // a thin post, a barrel and a lying log stay wood
  assert.ok(!isTrunk({ g: 'cyl', s: [0.15, 1.6, 0.15], c: '#6a4a2e' }));
  assert.ok(!isTrunk({ g: 'cyl', s: [0.8, 1, 0.8], c: '#6a4a2e' }));
  assert.ok(!isTrunk({ g: 'cyl', s: [0.5, 3, 0.5], r: [Math.PI / 2, 0, 0], c: '#6a4a2e' }));
  assert.equal(natureFamily({ g: 'box', p: [0, 0, 0], s: [7.5, 0.02, 11.5], c: '#6f8f6a', tx: 'rug' }).id, 'rug');
  for (const k of ['foliage', 'rug', 'ivy']) {
    const { col, size } = PATTERNS[k]();
    assert.equal(col.length, size * size * 4);
  }
  // moss and ivy: no leaf touches the bottom row of the card (it was cut straight across)
  const ivy = PATTERNS.ivy(), last = (ivy.size - 1) * ivy.size * 4;
  for (let x = 0; x < ivy.size; x++) assert.equal(ivy.col[last + x * 4 + 3], 0);
  assert.ok(fs.existsSync('public/textures/megakit/MK_BarkNormalTree_Color.jpg') && fs.existsSync('public/textures/megakit/MK_BarkNormalTree_NormalGL.jpg'));
  assert.match(fs.readFileSync('public/textures/megakit/LICENSE.txt', 'utf8'), /CC0/);
});

test('the light vegetation copies: no all-white vertex colours, 8-bit ones otherwise; the dead tree is shipped', () => {
  for (const f of fs.readdirSync('public/vegetation-lite').filter(f => /^(tree|deadtree)\d+\.glb$/.test(f))) {
    const g = readGlb(`public/vegetation-lite/${f}`);
    for (const m of g.json.meshes) for (const p of m.primitives) {
      const c = p.attributes.COLOR_0, leafy = /lea|pine/i.test(g.json.materials[p.material].name || '');
      if (leafy) assert.equal(c, undefined, `${f} leaves`);
      if (c !== undefined) { assert.equal(g.json.accessors[c].componentType, 5121, f); assert.equal(g.json.accessors[c].normalized, true, f); }
    }
  }
  assert.ok(MODEL_PATHS.includes('vegetation-lite/deadtree1'));
  assert.match(fs.readFileSync('public/vegetation-lite/README.txt', 'utf8'), /DeadTree_1/);
  assert.equal(shipInDesktop('textures/megakit/MK_BarkNormalTree_Color.jpg'), true);
});

test('GLB dedupe keeps one copy of byte-identical pictures and data, and every reference stays valid', () => {
  // a GLB with the same picture twice, two textures on it, two materials, and one accessor written twice
  const img = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8]), pos = Buffer.alloc(36);
  [0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((v, i) => pos.writeFloatLE(v, i * 4));
  const bin = Buffer.concat([img, img, pos, pos]);
  const json = {
    asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 12 }, { buffer: 0, byteOffset: 12, byteLength: 12 }, { buffer: 0, byteOffset: 24, byteLength: 36, target: 34962 }, { buffer: 0, byteOffset: 60, byteLength: 36, target: 34962 }],
    accessors: [{ bufferView: 2, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }, { bufferView: 3, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    images: [{ bufferView: 0, mimeType: 'image/png' }, { bufferView: 1, mimeType: 'image/png' }],
    samplers: [{}], textures: [{ sampler: 0, source: 0 }, { sampler: 0, source: 1 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }, { pbrMetallicRoughness: { baseColorTexture: { index: 1 } }, normalTexture: { index: 1 } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }, { primitives: [{ attributes: { POSITION: 1 }, material: 1 }] }],
    nodes: [{ mesh: 0 }, { mesh: 1 }], scenes: [{ nodes: [0, 1] }], scene: 0,
  };
  let jb = Buffer.from(JSON.stringify(json)); jb = Buffer.concat([jb, Buffer.alloc((4 - (jb.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + jb.length + 8 + bin.length, 8); head.writeUInt32LE(jb.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const whole = Buffer.concat([head, jb, bh, bin]);
  const { glb, saved } = dedupeGlb(whole.buffer.slice(whole.byteOffset, whole.byteOffset + whole.length));
  const out = Buffer.from(glb), jl = out.readUInt32LE(12), j = JSON.parse(out.subarray(20, 20 + jl).toString());
  // the binary chunk loses the second picture and the second copy of the vertices (12 + 36 bytes); the JSON shrinks too
  assert.equal(out.readUInt32LE(20 + jl), bin.length - 48);
  assert.ok(saved >= 48);
  assert.equal(out.readUInt32LE(8), out.length);
  assert.equal(j.images.length, 1); assert.equal(j.textures.length, 1); assert.equal(j.bufferViews.length, 2);
  assert.equal(j.materials[0].pbrMetallicRoughness.baseColorTexture.index, 0);
  assert.equal(j.materials[1].normalTexture.index, 0);
  assert.equal(j.accessors[0].bufferView, j.accessors[1].bufferView);
  const g = { json: j, bin: out.subarray(28 + jl) };
  assert.deepEqual(accessor(g, 1), [[0, 0, 0], [1, 0, 0], [0, 1, 0]]);
  const iv = j.bufferViews[j.images[0].bufferView];
  assert.deepEqual([...g.bin.subarray(iv.byteOffset, iv.byteOffset + iv.byteLength)], [...img]);
  // a real model: nothing to merge, nothing lost
  const tree = fs.readFileSync('public/vegetation-lite/tree16.glb');
  const r = dedupeGlb(tree.buffer.slice(tree.byteOffset, tree.byteOffset + tree.length));
  assert.ok(r.glb.byteLength <= tree.length);
});

test('ground cover switches live in the pure module (GroundCover.jsx exports only its component)', () => {
  assert.equal(COVER_ON, true);
  assert.ok(FADE_NEAR < FADE_FAR);
  const src = fs.readFileSync('src/components/GroundCover.jsx', 'utf8');
  assert.deepEqual([...src.matchAll(/^export\s+(?:default\s+)?(?:const|function|class)\s+(\w+)/gm)].map(m => m[1]), ['GroundCover']);
  // a GLB copy leaves the cover out unless asked (App.jsx)
  assert.match(fs.readFileSync('src/App.jsx', 'utf8'), /if \(!glbCover\)[^\n]*groundCover/);
});
