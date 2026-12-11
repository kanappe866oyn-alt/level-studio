// (2026-12-01, docs chapter 59) round bushes, the giant tree, indoor furniture, the indoor ceiling: all drawing-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { TREE_FIT, LEAF_CLEAR } from '../src/diorama/render/vegetation.js';
import { GIANT_FIT, GIANT_MODEL, GIANT_TRUNK, foliageSwaps, giantTree, crownSet, isBush, greenLeaf, BUSH_MODEL } from '../src/diorama/render/foliage.js';
import { furnitureRole, expandFurniture } from '../src/diorama/render/furniture.js';
import { withDetails, isRoomLight } from '../src/diorama/render/details.js';
import { planCeiling, ceilingParts, ceilingRects, EYE_TOP, HEAD_TOP, CEIL_GAP } from '../src/diorama/render/ceiling.js';
import { baseGeometry, mergeParts } from '../src/diorama/render/geometry.js';
import { MODEL_PATHS } from '../src/diorama/kit.js';

const stage = (text, mode, seed, extra = {}) => generateDiorama({ text, mode, seed, useAI: false, ...extra });

test('the giant tree is drawn as the big MegaKit tree, fitted like the other trees', () => {
  assert.equal(LEAF_CLEAR, 2.05);
  // GIANT_FIT from the model itself: lowest leaf, and the widest bark below it (above the 5 % root flare), round x = z = 0
  {
    const b = fs.readFileSync(`public/${GIANT_MODEL}.glb`), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl);
    const pts = { bark: [], leaf: [] };
    for (const m of j.meshes) for (const p of m.primitives) {
      const a = j.accessors[p.attributes.POSITION], v = j.bufferViews[a.bufferView], o = (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride || 12;
      const kind = /lea/i.test(j.materials[p.material].name) ? 'leaf' : 'bark';
      for (let i = 0; i < a.count; i++) pts[kind].push([bin.readFloatLE(o + i * st), bin.readFloatLE(o + i * st + 4), bin.readFloatLE(o + i * st + 8)]);
    }
    const all = [...pts.bark, ...pts.leaf], y0 = Math.min(...all.map(q => q[1])), H = Math.max(...all.map(q => q[1])) - y0;
    const leaf = Math.min(...pts.leaf.map(q => (q[1] - y0) / H));
    const bark = Math.max(...pts.bark.filter(q => (q[1] - y0) / H >= 0.05 && (q[1] - y0) / H < leaf).map(q => Math.hypot(q[0], q[2]) / H));
    assert.ok(Math.abs(leaf - GIANT_FIT.leaf) < 0.002 && bark <= GIANT_FIT.bark + 0.001, `${leaf} ${bark}`);
  }
  assert.ok(TREE_FIT && MODEL_PATHS.includes(GIANT_MODEL));
  for (const [t, s] of [['深い森の中を探検する', 1014], ['森の中の湖のほとりの村', 1012]]) {
    const piece = stage(t, 'free', s).objects.find(o => giantTree(o.diorama?.parts || []));
    assert.ok(piece, t);
    const parts = piece.diorama.parts, g = giantTree(parts), { hide, models } = foliageSwaps(parts);
    const m = models.find(x => x.giant);
    assert.ok(m && hide.has(g.trunk) && g.crown.every(i => hide.has(i)));
    // the trunk collider is 2.6 m across and the shape-made trunk was 3.2 m; the lowest leaves are far above a walker
    const col = piece.diorama.colliders.find(c => Math.abs(c.s[0] - 2.6) < 0.01 && Math.abs(c.s[1] - 12) < 0.01);
    assert.ok(col);
    // (the user asked for a thicker trunk than the old 3.2 m one: about 5 m, recorded in GIANT_TRUNK)
    assert.ok(Math.abs(GIANT_FIT.bark * m.h * m.sxz - GIANT_TRUNK / 2) < 0.01 && GIANT_TRUNK > parts[g.trunk].s[0] && GIANT_TRUNK < 5.5);
    assert.ok(GIANT_FIT.bark * m.h * m.sxz > col.s[0] / 2);
    assert.ok(GIANT_FIT.leaf * m.h >= LEAF_CLEAR);
  }
});

test('round bushes: green ones become the MegaKit bush in their box, crowns and white or toy balls do not', () => {
  assert.ok(MODEL_PATHS.includes(BUSH_MODEL));
  assert.ok(greenLeaf('#5f9a3e') && !greenLeaf('#f4f8fc') && !greenLeaf('#ba68c8'));
  let bushes = 0;
  for (const [t, m, s] of [['丘の上の古いお屋敷', 'free', 1001], ['砂漠のオアシスの町を探検する', 'free', 1011], ['雪原の要塞', 'free', 733], ['広い草原でかくれんぼ', 'free', 2002]]) {
    for (const o of stage(t, m, s).objects) {
      const parts = o.diorama?.parts || [], crowns = crownSet(parts), { models } = foliageSwaps(parts);
      for (const md of models.filter(x => x.bush)) {
        bushes++;
        assert.ok(md.h > 0.25 && md.sxz >= 0.6 && md.sxz <= 1.6);
      }
      for (const i of crowns) assert.ok(!isBush(parts[i], crowns, i));
    }
  }
  assert.ok(bushes > 50, String(bushes));
  // a lumpy clump stays inside its sphere's box
  for (let v = 0; v < 5; v++) {
    const g = baseGeometry({ g: 'blob', p: [v * 0.2, 0, v * 0.1], s: [1, 1, 1] });
    g.computeBoundingBox();
    for (const k of ['x', 'y', 'z']) assert.ok(g.boundingBox.min[k] >= -0.5001 && g.boundingBox.max[k] <= 0.5001);
  }
});

test('indoor furniture: recognised by its sizes, drawn with legs, frames, doors and drawers inside its box', () => {
  // (2026-12-01, docs chapter 60) a house's rooms now come from its own set by chance (one build may have no kitchen):
  // the kinds are counted over three builds
  const kinds = {};
  for (const seed of [1002, 1003, 1004]) for (const o of stage('古いお屋敷の中を、部屋をめぐって探索する', 'free', seed).objects) {
    const parts = o.diorama?.parts || [];
    let floor = Infinity;
    for (const p of parts) floor = Math.min(floor, p.p[1] - p.s[1] / 2);
    for (const p of parts) {
      const k = furnitureRole(p, floor);
      if (!k) continue;
      kinds[k] = (kinds[k] || 0) + 1;
      const out = expandFurniture(p, k);
      assert.ok(out.length >= 2, k);
      // every draw-only part in the piece's turn, inside the block's box (a bed's headboard may stand 0.3 m higher,
      // knobs and drawer fronts 6 cm proud of the front)
      const ry = p.r?.[1] || 0, c = Math.cos(ry), s = Math.sin(ry);
      for (const q of out) {
        const dx = q.p[0] - p.p[0], dz = q.p[2] - p.p[2], lx = dx * c - dz * s, lz = dx * s + dz * c, ly = q.p[1] - p.p[1];
        const half = q.g === 'cyl' && Math.abs(q.r?.[0] || 0) > 1 ? [q.s[0] / 2, q.s[2] / 2, q.s[1] / 2] : [q.s[0] / 2, q.s[1] / 2, q.s[2] / 2];
        assert.ok(Math.abs(lx) + half[0] <= p.s[0] / 2 + 0.06, `${k} x`);
        assert.ok(Math.abs(lz) + half[2] <= p.s[2] / 2 + 0.06, `${k} z`);
        assert.ok(ly - half[1] >= -p.s[1] / 2 - 0.001 && ly + half[1] <= p.s[1] / 2 + (k === 'bed' ? 0.3 : 0.001), `${k} y`);
      }
    }
  }
  for (const k of ['shelf', 'desk', 'table', 'wardrobe', 'counter', 'bookcase']) assert.ok(kinds[k] > 0, `${k} ${JSON.stringify(kinds)}`);
  // a bed is told from a sofa by its mattress
  const bed = [{ g: 'box', p: [0, 0.3, 0], s: [1.9, 0.6, 0.8], r: [0, 0, 0], c: '#8a2f3a' }, { g: 'box', p: [0.1, 0.64, 0], s: [1.6, 0.1, 0.7], r: [0, 0, 0], c: '#ece6dc' }];
  assert.ok(withDetails(bed).some(q => q._detail && q.s[1] > 0.7));
  const sofa = [{ g: 'box', p: [0, 0.3, 0], s: [1.9, 0.6, 0.8], r: [0, 0, 0], c: '#8a2f3a' }];
  assert.ok(withDetails(sofa).filter(q => q._detail).length >= 6);
  // the same furniture-sized block outside (not on its piece's floor) is left alone
  assert.equal(furnitureRole({ g: 'box', p: [0, 2, 0], s: [1.6, 0.8, 0.8], r: [0, 0, 0], c: '#8a5a3a' }, 0), null);
});

test('the indoor ceiling: found from the parts of the indoor types only, above a jumping head, one pendant per light', () => {
  for (const [t, m, s] of [['古いお屋敷の中を、部屋をめぐって探索する', 'free', 1002], ['病院の中を歩いて病室をめぐる', 'free', 2104], ['オフィスの部屋と廊下で近距離戦', 'fps', 2103]]) {
    const r = stage(t, m, s), plan = planCeiling(r.objects);
    assert.ok(plan, t);
    assert.equal(plan.h, plan.top + CEIL_GAP);
    const parts = ceilingParts(plan);
    // nothing of it reaches down to the eye at the top of a jump; slab, beams and seams stay above the head
    for (const p of parts) assert.ok(p.p[1] - (p.g === 'torus' ? p.s[2] : p.s[1]) / 2 >= EYE_TOP + 0.05, `${t} ${JSON.stringify(p)}`);
    for (const p of parts.filter(q => (q.s[0] > 3 || q.s[2] > 3) && q.s[1] <= 0.2)) assert.ok(p.p[1] - p.s[1] / 2 >= HEAD_TOP + 0.05);
    // every room light of the stage is a pendant (and is the light the drawing hides while the ceiling shows)
    let lights = 0;
    for (const o of r.objects) { const ps = o.diorama?.parts || []; if (ps.length) lights += withDetails(ps).filter(q => q.m === 'roomglow').length; }
    assert.equal(lights, plan.lamps.length);
    assert.ok(mergeParts(parts).length >= 3);
  }
  // a courtyard (another press of the house walk) is left open
  const yard = stage('古いお屋敷の中を、部屋をめぐって探索する', 'free', 1002, { vary: 1 });
  const p2 = planCeiling(yard.objects);
  if (yard.objects.some(o => /中庭$/.test(o.diorama?.title || ''))) { assert.ok(p2.holes.length >= 1); assert.ok(ceilingRects(p2).length > 1); }
  // outdoors, the manor's outside, the athletic rooms (they jump on furniture higher than a ceiling would allow): none
  for (const [t, m, s] of [['丘の上の古いお屋敷', 'free', 1001], ['森の中の湖のほとりの村', 'free', 1012], ['城の中を跳んで玉座の間を目指す', 'athletic', 3]]) assert.equal(planCeiling(stage(t, m, s).objects), null, t);
  assert.ok(isRoomLight({ g: 'box', p: [0, 3, 0], s: [0.9, 0.08, 0.9], m: 'glow', c: '#ffd27a' }, 0));
});

test('a GLB copy carries the ceiling as one node named 天井 and leaves the lit squares out', () => {
  const app = fs.readFileSync('src/App.jsx', 'utf8');
  assert.match(app, /userData\?\.indoorCeiling\) o\.visible = true/);
  assert.match(app, /userData\?\.roomLight\) drop\.push/);
  assert.match(fs.readFileSync('src/components/IndoorCeiling.jsx', 'utf8'), /name="天井"/);
});

// (2026-12-04, docs chapter 61 stage 6) the lights 10 cm higher: their lowest point above a jump's head, not only its eyes
test('the hanging lights stay above the head at the top of a jump', async () => {
  const { generateDiorama } = await import('../src/diorama/generate.js');
  const r = generateDiorama({ text: 'お城の中を探検する', mode: 'free', seed: 2104 });
  const plan = planCeiling(r.objects);
  assert.ok(plan);
  const { pendantParts } = await import('../src/diorama/render/ceiling.js');
  const low = Math.min(...plan.lamps.flatMap(l => pendantParts(plan, l)).map(p => p.p[1] - p.s[1] / 2));
  assert.ok(low >= HEAD_TOP + 0.02, `lowest ${low}`);
});
