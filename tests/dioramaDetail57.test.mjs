// (2026-11-30, docs chapter 57) ground, trees and small details: all drawing-only, so the stage data stays the same
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { groundKind, natureFamily, mergeParts, finish56 } from '../src/diorama/render/geometry.js';
import { groundWear } from '../src/diorama/render/groundWear.js';
import { coverPoints, MARKER_CLEAR, COLLIDER_MARGIN } from '../src/diorama/render/groundCover.js';
import { treeLook, TREE_FIT, LEAF_CLEAR } from '../src/diorama/render/vegetation.js';
import { detailRole, expandDetail, withDetails } from '../src/diorama/render/details.js';
import { MODEL_PATHS } from '../src/diorama/kit.js';
import { VEGETATION_PATHS } from '../src/diorama/vegetationPaths.js';
import { generateDiorama } from '../src/diorama/generate.js';

test('the wide ground gets its finish from its colour', () => {
  assert.equal(finish56, false);
  // forest / grassland green, the manor's cream, desert and sea-floor sand, snow, dark volcanic soil
  for (const [c, k] of [['#7a9a50', 'grass'], ['#86b552', 'grass'], ['#d9c3a3', 'earth'], ['#e8cf9e', 'sand'], ['#e3d3a5', 'sand'], ['#eef3f8', 'snow'], ['#5a5054', 'ground'], ['#9d9a93', 'ground']]) assert.equal(groundKind(c), k, c);
  assert.equal(groundKind('#f4f8fc', 'grass'), 'snow');
  assert.equal(natureFamily({ g: 'box', p: [0, 0, 0], s: [4, 0.3, 4], c: '#e8cf9e', tx: 'ground' }).id, 'sand');
  assert.ok(['grass', 'ground', 'sand', 'snow', 'earth'].every(k => natureFamily({ g: 'box', p: [0, 0, 0], s: [4, 0.3, 4], c: { grass: '#7a9a50', ground: '#5a5054', sand: '#e8cf9e', snow: '#eef3f8', earth: '#d9c3a3' }[k], tx: 'ground' }).ground));
});

const stage = (text, mode, seed) => generateDiorama({ text, mode, seed, useAI: false });
const isPaved = p => ['paving', 'stone'].includes(natureFamily(p)?.id);

test('worn ground along paved paths, damp ground at water', () => {
  const r = stage('森の中の湖のほとりの村', 'free', 1012);
  const w = groundWear(r.objects, { isPaved });
  assert.ok(w && w.W > 50 && w.D > 50);
  let worn = 0, damp = 0, ground = 0;
  for (let k = 0; k < w.W * w.D; k++) { if (w.data[k * 4] > 60) worn++; if (w.data[k * 4 + 1] > 60) damp++; if (w.data[k * 4 + 2]) ground++; }
  assert.ok(worn > 100 && damp > 100 && ground > 1000, JSON.stringify({ worn, damp, ground }));
  // the same stage gives the same map
  assert.deepEqual(groundWear(r.objects, { isPaved }).data, w.data);
});

test('ground cover keeps clear of markers and anything standing, and is the same every time', () => {
  for (const [t, m, s] of [['丘の上の古いお屋敷', 'free', 1001], ['広い草原でかくれんぼ', 'free', 2002]]) {
    const r = stage(t, m, s);
    const wear = groundWear(r.objects, { isPaved });
    const pts = coverPoints(r.objects, { wear });
    assert.ok(pts.length > 100, `${t} ${pts.length}`);
    assert.deepEqual(coverPoints(r.objects, { wear }), pts);
    const markers = r.objects.filter(o => o.role && o.role !== 'diorama').map(o => o.pos);
    for (const p of pts) for (const mk of markers) assert.ok(Math.hypot(p.p[0] - mk[0], p.p[2] - mk[2]) >= MARKER_CLEAR - 1e-6);
    // no cover inside a collider's footprint (with the margin) that stands on its ground
    const cols = [];
    for (const o of r.objects) for (const c of o.diorama?.colliders || []) if (!c.walk && !c.ry) cols.push([o.pos[0] + c.p[0], o.pos[1] + c.p[1], o.pos[2] + c.p[2], ...c.s]);
    for (const p of pts) for (const [x, y, z, sx, sy, sz] of cols) {
      if (y + sy / 2 <= p.p[1] + 0.05 || y - sy / 2 >= p.p[1] + 2.2) continue;
      assert.ok(Math.abs(p.p[0] - x) >= sx / 2 + COLLIDER_MARGIN - 1e-6 || Math.abs(p.p[2] - z) >= sz / 2 + COLLIDER_MARGIN - 1e-6, `${t} ${p.p}`);
    }
  }
});

test('textured trees fit their colliders: trunk inside the box, lowest leaves above a walker', () => {
  const BASE = { 'tree/29': 4.3, 'tree/39': 4.8, 'tree/35': 4.8 };
  let swapped = 0;
  for (const [t, m, s] of [['丘の上の古いお屋敷', 'free', 1001], ['森の中の湖のほとりの村', 'free', 1012], ['広い草原でかくれんぼ', 'free', 2002], ['雪原の要塞', 'free', 733]]) {
    for (const o of stage(t, m, s).objects) for (const md of o.diorama?.models || []) {
      if (!BASE[md.path]) continue;
      const l = treeLook(md);
      if (!l.fit) continue;
      swapped++;
      const f = TREE_FIT[l.path], scale = md.h / BASE[md.path];
      // (ch.58) the bark below the leaves (trunk and branches, after the pines' low branches are cut) is what is fitted
      assert.ok(f.bark * l.h * l.sxz <= 0.3 * scale + 0.011, `${t} bark`);
      assert.ok(f.leaf * l.h >= LEAF_CLEAR - 0.01, `${t} leaves`);
      // the same place gives the same tree
      assert.deepEqual(treeLook(md), l);
    }
  }
  assert.ok(swapped > 20, String(swapped));
  // other models are drawn as recorded
  assert.deepEqual(treeLook({ path: 'prop/153', p: [1, 0, 2], h: 1, ry: 0.5 }).path, 'prop/153');
});

test('details: windows get frames and bars, moss a leaf card, arches, doors and awnings; other parts stay', () => {
  const win = { g: 'box', p: [1, 2, 3], s: [0.8, 1.15, 0.08], r: [0, 0.5, 0], c: '#3f5a6e' };
  assert.equal(detailRole(win), 'window');
  const w = expandDetail(win);
  assert.equal(w[0].m, 'winglass');
  // (ch.58) the frame is one ring ('wframe'), the glazing bars boxes; all in the window's own turn
  assert.ok(w.length >= 4 && w.slice(1).every(p => (p.g === 'box' || p.g === 'wframe') && p.r[1] === 0.5));
  assert.equal(detailRole({ g: 'box', p: [0, 0, 0], s: [0.12, 1.6, 1.2], r: [0, 0, 0], c: '#4a6a32', m: 'leaf' }), 'ivy');
  assert.equal(expandDetail({ g: 'box', p: [0, 0, 0], s: [0.12, 1.6, 1.2], r: [0, 0, 0], c: '#4a6a32', m: 'leaf' })[0].g, 'card');
  assert.equal(detailRole({ g: 'cyl', p: [0, 0, 0], s: [0.8, 0.12, 0.8], r: [Math.PI / 2, 0, 0], c: '#c0a070' }), 'arch');
  assert.equal(expandDetail({ g: 'cyl', p: [0, 0, 0], s: [0.8, 0.12, 0.8], r: [Math.PI / 2, 0, 0], c: '#c0a070' })[0].g, 'halfring');
  assert.equal(detailRole({ g: 'box', p: [0, 0, 0], s: [1.3, 2.3, 0.08], r: [0, 0, 0], c: '#5a3d24' }), 'door');
  assert.equal(detailRole({ g: 'box', p: [0, 0, 0], s: [0.7, 0.08, 1.6], r: [0.32, 0, 0], c: '#c0392b' }), 'awning');
  // a wall, a floor and a hedge stay as they are
  const wall = { g: 'box', p: [0, 0, 0], s: [6, 5, 4], r: [0, 0, 0], c: '#b49a76' };
  const hedge = { g: 'box', p: [0, 0, 0], s: [2, 1, 0.8], r: [0, 0, 0], c: '#4a6a32', m: 'leaf' };
  assert.equal(detailRole(wall), null); assert.equal(detailRole(hedge), null);
  const list = [wall, hedge];
  assert.equal(withDetails(list), list);
  // they draw (merging every kind of geometry works)
  assert.ok(mergeParts([win, wall, { g: 'box', p: [0, 0, 0], s: [0.12, 1.6, 1.2], r: [0, 0, 0], c: '#4a6a32', m: 'leaf' }, { g: 'cyl', p: [0, 0, 0], s: [0.8, 0.12, 0.8], r: [Math.PI / 2, 0, 0], c: '#c0a070' }]).length >= 3);
});

test('the light MegaKit copies are shipped, small, and their source and licence are recorded', () => {
  for (const p of VEGETATION_PATHS) {
    assert.ok(MODEL_PATHS.includes(p), p);
    const size = fs.statSync(`public/${p}.glb`).size;
    assert.ok(size < 1e6, `${p} ${size}`);
  }
  assert.match(fs.readFileSync('public/vegetation-lite/README.txt', 'utf8'), /CC0/);
  const lic = fs.readFileSync('public/textures/ambientcg/LICENSE.txt', 'utf8');
  for (const id of ['Ground093C', 'Snow006', 'Ground039']) { assert.match(lic, new RegExp(id)); assert.ok(fs.existsSync(`public/textures/ambientcg/${id}_Color.jpg`)); }
});
