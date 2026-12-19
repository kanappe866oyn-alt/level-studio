// Three.js geometry for diorama parts. Parts that share a colour and material are merged into one mesh,
// so a stage of a few thousand parts draws in a few hundred calls.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { publicAssetUrl } from '../../core/publicAssetUrl.js';
import { PATTERNS } from './finishPatterns.js';
import { groundWear } from './groundWear.js';
import { withDetails } from './details.js';
import { waterKind, liquidType } from '../../core/water.js';

const cache = new Map();
const clean = g => {
  const geo = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return geo;
};
const flat = g => { const geo = clean(g); geo.computeVertexNormals(); return geo; }; // non-indexed -> faceted normals

function prism(points) {
  // triangle cross-section in the YZ plane, extruded along x from -0.5 to 0.5
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  // shape x -> world z, shape y -> world y, extrusion -> world x (a rotation, so faces keep their winding)
  g.rotateY(-Math.PI / 2);
  return g;
}

function gearShape(teeth) {
  const shape = new THREE.Shape();
  const ro = 0.5, ri = 0.42, n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2;
    const r = (i % 4 === 1 || i % 4 === 2) ? ro : ri;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.12, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

function starShape() {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + i / 10 * Math.PI * 2;
    const r = i % 2 ? 0.2 : 0.5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  return shape;
}

// flat extrusion lying in XZ, thickness along Y, centred
function flatExtrude(shape, bevel = false) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: bevel, bevelThickness: 0.08, bevelSize: 0.03, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -0.5);
  g.rotateX(-Math.PI / 2);
  return g;
}

function archGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.5); shape.lineTo(-0.32, -0.5); shape.lineTo(-0.32, 0.0);
  shape.absarc(0, 0, 0.32, Math.PI, 0, true);
  shape.lineTo(0.32, -0.5); shape.lineTo(0.5, -0.5); shape.lineTo(0.5, 0.5); shape.lineTo(-0.5, 0.5); shape.lineTo(-0.5, -0.5);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -0.5);
  return g;
}

// (2026-12-01, docs chapter 59) a leafy clump inside the unit sphere's box: an icosphere pushed out into 7-9 rounded lobes
// (leaf balls bunched together) with a little small-scale lumpiness, never past the box (|x|, |y|, |z| <= 0.5).
// Five shapes, picked from the part's place like the rocks.
function blobGeometry(variant) {
  let g = new THREE.IcosahedronGeometry(0.5, 3);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  let seed = 1234567 + variant * 7919031;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 6; i++) rnd();
  const lobes = Array.from({ length: 9 + (variant % 3) }, () => { const z = rnd() * 1.6 - 0.6, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - Math.min(1, z * z)); return [r * Math.cos(a), z, r * Math.sin(a), 0.55 + rnd() * 0.45]; });
  const pos = g.attributes.position, v = new THREE.Vector3();
  const raw = [];
  let max = 0;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let bulge = 0;
    for (const [lx, ly, lz, w] of lobes) bulge = Math.max(bulge, Math.pow(Math.max(0, v.x * lx + v.y * ly + v.z * lz), 6) * w);
    const small = 0.05 * Math.sin(v.x * 23 + variant) * Math.sin(v.y * 19) * Math.sin(v.z * 21 + variant * 2);
    const r = 0.6 + 0.4 * bulge + small;
    raw.push([v.x * r, v.y * r * (v.y < -0.4 ? 0.92 : 1), v.z * r]);
    max = Math.max(max, Math.abs(v.x * r), Math.abs(v.y * r), Math.abs(v.z * r));
  }
  const k = 0.5 / max;
  raw.forEach(([x, y, z], i) => pos.setXYZ(i, x * k, y * k, z * k));
  g.computeVertexNormals();
  return g;
}
function rockGeometry(variant) {
  const g = new THREE.DodecahedronGeometry(0.5, 0);
  const pos = g.attributes.position;
  let seed = variant * 9973 + 17;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const moved = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!moved.has(key)) moved.set(key, [0.82 + rnd() * 0.3, 0.85 + rnd() * 0.25, 0.82 + rnd() * 0.3]);
    const f = moved.get(key);
    pos.setXYZ(i, pos.getX(i) * f[0] * 1.15, Math.max(-0.5, Math.min(0.5, pos.getY(i) * f[1] * 1.2)), pos.getZ(i) * f[2] * 1.15);
  }
  return g;
}

export function baseGeometry(part) {
  const g = part.g;
  let key = g;
  if (g === 'cyl' || g === 'cone') key += `|${part.seg || 16}|${part.taper ?? 1}`;
  if (g === 'gear') key += `|${part.teeth || 12}`;
  if (g === 'torus') key += `|${Math.round(Math.min(0.45, (part.s[2] || 0.1) / Math.max(part.s[0], 0.01)) * 40)}`;
  if (g === 'rock') key += `|${Math.abs(Math.round(part.p[0] * 7 + part.p[2] * 13)) % 5}`;
  if (g === 'blob') key += `|${Math.abs(Math.round(part.p[0] * 7.3 + part.p[2] * 11.7 + part.p[1] * 3.1)) % 5}`;
  if (g === 'wframe') key += `|${(part.fr?.[0] ?? 0.8).toFixed(3)}|${(part.fr?.[1] ?? 0.8).toFixed(3)}`;
  if (cache.has(key)) return cache.get(key);
  let geo;
  switch (g) {
    case 'cyl': geo = new THREE.CylinderGeometry(0.5 * (part.taper ?? 1), 0.5, 1, part.seg || 16); break;
    case 'cone': geo = new THREE.CylinderGeometry(0, 0.5, 1, part.seg || 16); break;
    case 'sphere': geo = new THREE.SphereGeometry(0.5, 14, 10); break;
    case 'dome': geo = new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2); geo.scale(1, 2, 1); break;
    case 'wedge': geo = prism([[0.5, -0.5], [-0.5, -0.5], [-0.5, 0.5]]); break;
    case 'gable': geo = prism([[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]); break;
    // faces turned to the axes so a non-square footprint stays a proper hip roof (parts carry ry = pi/4 by
    // convention; partMatrix takes that quarter turn back out)
    case 'pyr': geo = new THREE.CylinderGeometry(0, 0.5 * Math.SQRT2, 1, 4); geo.rotateY(Math.PI / 4); break;
    case 'torus': {
      const ratio = Number(key.split('|')[1]) / 40;
      const tube = Math.max(0.02, ratio / 2);
      geo = new THREE.TorusGeometry(0.5 - tube, tube, 8, 28);
      break;
    }
    case 'gear': geo = flatExtrude(gearShape(part.teeth || 12)); break;
    case 'star': geo = flatExtrude(starShape(), true); break;
    case 'arch': geo = archGeometry(); break;
    case 'rock': geo = rockGeometry(Number(key.split('|')[1])); break;
    case 'blob': geo = blobGeometry(Number(key.split('|')[1])); break;
    // (ch.57) a half ring standing in the XY plane (an arch over a window), depth along z
    case 'halfring': {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, 0.5, 0, Math.PI, false); sh.lineTo(-0.38, 0); sh.absarc(0, 0, 0.38, Math.PI, 0, true); sh.lineTo(0.5, 0);
      geo = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 8 }); geo.translate(0, 0, -0.5); // (ch.58) 8, was 12
      break;
    }
    // (ch.57) a flat card in the XY plane (leaves on a wall), both sides drawn by its material
    case 'card': geo = new THREE.PlaneGeometry(1, 1); break;
    // (2026-12-01, docs chapter 58) a window frame in one piece: a 1 x 1 rectangle with a hole of fr[0] x fr[1] (the
    // glass), 1 deep along z; the same outline as the four boxes it replaces, with half their vertices
    case 'wframe': {
      const [hx, hy] = key.split('|').slice(1).map(v => Number(v) / 2);
      const sh = new THREE.Shape([new THREE.Vector2(-0.5, -0.5), new THREE.Vector2(0.5, -0.5), new THREE.Vector2(0.5, 0.5), new THREE.Vector2(-0.5, 0.5)]);
      sh.holes.push(new THREE.Path([new THREE.Vector2(-hx, -hy), new THREE.Vector2(-hx, hy), new THREE.Vector2(hx, hy), new THREE.Vector2(hx, -hy)]));
      geo = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); geo.translate(0, 0, -0.5);
      break;
    }
    default: geo = new THREE.BoxGeometry(1, 1, 1);
  }
  const out = g === 'rock' || g === 'gear' || g === 'star' ? flat(geo) : clean(geo);
  cache.set(key, out);
  return out;
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();

export function partMatrix(part, out = new THREE.Matrix4(), unitScale = false) {
  tmpE.set(part.r?.[0] || 0, (part.r?.[1] || 0) - (part.g === 'pyr' ? Math.PI / 4 : 0), part.r?.[2] || 0, 'YXZ');
  tmpQ.setFromEuler(tmpE);
  // torus: the ring is in XY; s = [diameter, diameter, thickness]
  if (unitScale) tmpS.set(1, 1, 1);
  else if (part.g === 'torus') tmpS.set(part.s[0], part.s[1], part.s[0]);
  // (ch.57) a card lies across its zero-size axis: turned a quarter when that axis is x
  else if (part.g === 'card') { if (!part.s[0]) { tmpE.y += Math.PI / 2; tmpQ.setFromEuler(tmpE); tmpS.set(part.s[2], part.s[1], 1); } else tmpS.set(part.s[0], part.s[1], 1); }
  else tmpS.set(part.s[0], part.s[1], part.s[2]);
  return out.compose(tmpP.set(part.p[0], part.p[1], part.p[2]), tmpQ, tmpS);
}

// ---------------------------------------------------------------------------------------------
// Surface finish: chamfered block edges, per-part tone variation, contact darkening at the foot of
// each part, and a world-aligned paving / masonry pattern on large surfaces. Everything is baked into
// vertex attributes, so it is the same for every stage and survives merging and GLB export.
// ---------------------------------------------------------------------------------------------
const PLAIN = new Set(['water', 'goo', 'falls', 'foam', 'cloud', 'glass', 'glow', 'ivy', 'winglass', 'roomglow']);
const chamferCache = new Map();

// Box of size sx*sy*sz (metres) whose 12 edges are cut at 45 degrees by b. Flat-shaded, so the cut
// faces catch the light and read as bevelled edges.
export function chamferBox(sx, sy, sz, b) {
  const key = `${sx.toFixed(2)}|${sy.toFixed(2)}|${sz.toFixed(2)}|${b.toFixed(3)}`;
  if (chamferCache.has(key)) return chamferCache.get(key);
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const v = (x, y, z) => [x, y, z];
  const tris = [];
  const quad = (a, b2, c, d) => { tris.push(a, b2, c, a, c, d); };
  // corner point of the face-inset rectangles: for face along axis k with sign s
  const P = (sxn, syn, szn, ox, oy, oz) => v(sxn * (hx - ox), syn * (hy - oy), szn * (hz - oz));
  // six main faces (inset by b on the two in-plane axes)
  for (const s of [1, -1]) {
    // +-X
    quad(P(s, -1, -s, 0, b, b), P(s, -1, s, 0, b, b), P(s, 1, s, 0, b, b), P(s, 1, -s, 0, b, b));
    // +-Y
    quad(P(-1, s, -s, b, 0, b), P(-1, s, s, b, 0, b), P(1, s, s, b, 0, b), P(1, s, -s, b, 0, b));
    // +-Z
    quad(P(s, -1, s, b, b, 0), P(-s, -1, s, b, b, 0), P(-s, 1, s, b, b, 0), P(s, 1, s, b, b, 0));
  }
  // twelve edge strips and eight corner triangles: build from the hull of the 24 inset points is
  // overkill, so write them explicitly. Edge along X at (y=sy, z=sz):
  for (const sy2 of [1, -1]) for (const sz2 of [1, -1]) {
    const a = P(-1, sy2, sz2, b, 0, b), b1 = P(1, sy2, sz2, b, 0, b), c = P(1, sy2, sz2, b, b, 0), d = P(-1, sy2, sz2, b, b, 0);
    tris.push(...orient([a, b1, c, d], [0, sy2, sz2]));
  }
  for (const sx2 of [1, -1]) for (const sz2 of [1, -1]) {
    const a = P(sx2, -1, sz2, 0, b, b), b1 = P(sx2, 1, sz2, 0, b, b), c = P(sx2, 1, sz2, b, b, 0), d = P(sx2, -1, sz2, b, b, 0);
    tris.push(...orient([a, b1, c, d], [sx2, 0, sz2]));
  }
  for (const sx2 of [1, -1]) for (const sy2 of [1, -1]) {
    const a = P(sx2, sy2, -1, 0, b, b), b1 = P(sx2, sy2, 1, 0, b, b), c = P(sx2, sy2, 1, b, 0, b), d = P(sx2, sy2, -1, b, 0, b);
    tris.push(...orient([a, b1, c, d], [sx2, sy2, 0]));
  }
  for (const sx2 of [1, -1]) for (const sy2 of [1, -1]) for (const sz2 of [1, -1]) {
    const t = orient([P(sx2, sy2, sz2, 0, b, b), P(sx2, sy2, sz2, b, 0, b), P(sx2, sy2, sz2, b, b, 0)], [sx2, sy2, sz2]);
    tris.push(...t);
  }
  // fix winding of the main faces too (orient each triangle so its normal points away from the centre)
  const pos = new Float32Array(tris.length * 3);
  for (let i = 0; i < tris.length; i += 3) {
    let [a, b1, c] = [tris[i], tris[i + 1], tris[i + 2]];
    const n = cross(sub(b1, a), sub(c, a));
    const m = [(a[0] + b1[0] + c[0]) / 3, (a[1] + b1[1] + c[1]) / 3, (a[2] + b1[2] + c[2]) / 3];
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) [b1, c] = [c, b1];
    pos.set(a, i * 3); pos.set(b1, i * 3 + 3); pos.set(c, i * 3 + 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  if (chamferCache.size > 4000) chamferCache.clear();
  chamferCache.set(key, geo);
  return geo;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// a quad or triangle as triangles; winding is corrected later
function orient(pts) {
  return pts.length === 3 ? pts : [pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]];
}

function bevelFor(part) {
  if (part.g !== 'box' || PLAIN.has(part.m) || part.bevel === 0) return 0;
  // (2026-11-28) natural floors run on from block to block: a bevel drew a line at every block edge
  if (part.tx === 'grass' || part.tx === 'ground') { if (natureFamily(part)) return 0; }
  const min = Math.min(part.s[0], part.s[1], part.s[2]);
  if (min < 0.1) return 0;
  return Math.min(0.14, Math.max(0.018, min * 0.12));
}

// deterministic 0..1 from a position, so the same stage always gets the same tones
function hash3(x, y, z) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

// Paving on tops / masonry on sides only for big plain blocks (floors, terraces, walls, cliffs).
function patternWeight(part) {
  if (part.pat !== undefined) return part.pat;
  if (part.g !== 'box' || PLAIN.has(part.m) || part.m === 'metal' || part.m === 'leaf') return 0;
  const [sx, sy, sz] = part.s;
  if (Math.max(sx, sz) >= 1.6 && Math.min(sx, sz) >= 0.7) return 1;
  if (sy >= 1.6 && Math.max(sx, sz) >= 1.2) return 1;
  return 0;
}

function finish(g, part, frameYaw) {
  const pos = g.attributes.position, nor = g.attributes.normal;
  const n = pos.count;
  const color = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const plain = PLAIN.has(part.m);
  const tone = plain ? 1 : 1 + (hash3(part.p[0], part.p[1], part.p[2]) - 0.5) * (part.m === 'leaf' ? 0.16 : 0.09);
  g.computeBoundingBox();
  const foot = g.boundingBox.min.y;
  const h = g.boundingBox.max.y - foot;
  // contact darkening: up to 26 % at the foot of tall parts, fading over the first 1.6 m
  const depth = plain || h < 0.25 ? 0 : Math.min(0.26, 0.1 + h * 0.05);
  const fade = Math.max(0.6, Math.min(1.6, h * 0.8));
  const nature = natureFamily(part);
  const textured = patternWeight(part) > 0;
  const yaw = (part.r?.[1] || 0) + frameYaw;
  const c = Math.cos(-yaw), s = Math.sin(-yaw);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = depth ? 1 - depth * Math.max(0, 1 - (y - foot) / fade) : 1;
    color[i * 3] = color[i * 3 + 1] = color[i * 3 + 2] = tone * k;
    if (part.m === 'water' || part.m === 'goo' || part.m === 'falls') {
      // (2026-11-27) water: unrotated world coordinates, so the waves of neighbouring pools line up and flow one way
      const top = Math.abs(nor.getY(i)) > 0.7;
      uv[i * 2] = (top || Math.abs(nor.getX(i)) < Math.abs(nor.getZ(i)) ? x : z) / WAVE_TILE;
      uv[i * 2 + 1] = (top ? z : y) / WAVE_TILE;
      continue;
    }
    if (nature) {
      // (2026-11-28) photo families: world coordinates projected on the face's main axis, so a texture runs on
      // across neighbouring blocks and round a rock. Natural ground and rock use unrotated coordinates (seams
      // never follow the parts); built surfaces (paving, masonry, panels) turn with the block so joints stay square.
      const [qx, qz, mx, mz] = nature.yaw ? [x * c + z * s, -x * s + z * c, nor.getX(i) * c + nor.getZ(i) * s, -nor.getX(i) * s + nor.getZ(i) * c] : [x, z, nor.getX(i), nor.getZ(i)];
      const ax = Math.abs(mx), ay = Math.abs(nor.getY(i)), az = Math.abs(mz);
      // (2026-11-29, docs chapter 56) roof tiles run along the eaves on every sloped face (hip roofs too): u along the
      // face's level edge, v down the slope (the horizontal distance stretched by the slope)
      if (nature.roof && ay < 0.985 && ay > 0.05) {
        const hl = Math.hypot(mx, mz) || 1, hx = mx / hl, hz = mz / hl;
        uv[i * 2] = (-qx * hz + qz * hx) / nature.tile; uv[i * 2 + 1] = (qx * hx + qz * hz) / Math.max(0.25, ay) / nature.tile;
        continue;
      }
      const top = ay >= ax && ay >= az && ay > 0.7;
      // (ch.56) wood grain runs along the length of a board, a beam or a post
      if (nature.wood) {
        const [sx, sy, sz] = part.s, along = ax >= az ? qz : qx;
        const [u, v] = top ? (sz > sx ? [qz, qx] : [qx, qz]) : sy > Math.max(sx, sz) * 1.5 ? [y, along] : [along, y];
        uv[i * 2] = u / nature.tile; uv[i * 2 + 1] = v / nature.tile;
        continue;
      }
      if (top) { uv[i * 2] = qx / nature.tile; uv[i * 2 + 1] = qz / nature.tile; continue; }
      const side = nature.side ? NATURE[nature.side] : nature;
      const tw = side.sideW || side.tile, th = side.sideH || side.tile;
      uv[i * 2] = (ax >= az ? qz : qx) / tw; uv[i * 2 + 1] = y / th;
      continue;
    }
    if (!textured) continue;
    // world-aligned texture coordinates in the part's own yaw frame (joints line up across neighbouring
    // blocks): tops get 1 m staggered slabs, sides get 1.2 m x 0.5 m staggered stones
    const px = x * c + z * s, pz = -x * s + z * c;
    const nx = nor.getX(i) * c + nor.getZ(i) * s, ny = nor.getY(i), nz = -nor.getX(i) * s + nor.getZ(i) * c;
    const tile = TILES[oldTx(part.tx)] || TILES.stone;
    if (Math.abs(ny) > 0.7) { uv[i * 2] = px / tile.top; uv[i * 2 + 1] = pz / tile.top; }
    else { uv[i * 2] = (Math.abs(nx) > Math.abs(nz) ? pz : px) / tile.sideW; uv[i * 2 + 1] = y / tile.sideH; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  if (!localUv(part)) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// (ch.57) parts whose picture covers the part itself once (u across, v up): leaf cards, window glass, doors
const localUv = part => part.m === 'ivy' || part.m === 'winglass' || part.tx === 'door' || part.tx === 'rug';
function setLocalUv(g, part) {
  const pos = g.attributes.position, n = pos.count, uv = new Float32Array(n * 2);
  const acrossZ = part.g === 'box' && part.s[2] > part.s[0];
  // (ch.58) a rug lies flat: across x and z
  if (part.tx === 'rug') for (let i = 0; i < n; i++) { uv[i * 2] = pos.getX(i) + 0.5; uv[i * 2 + 1] = pos.getZ(i) + 0.5; }
  else for (let i = 0; i < n; i++) { uv[i * 2] = (acrossZ ? pos.getZ(i) : pos.getX(i)) + 0.5; uv[i * 2 + 1] = pos.getY(i) + 0.5; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// one texture tile = 2 x 2 cells (so the stagger repeats). stone: 1 m slabs on tops, 1.2 m x 0.5 m stones on
// sides. panel: 2 m cast-concrete slabs and 2 m x 1.5 m wall panels (tech facilities). strata: layered rock
// bands for canyon bases.
const TILES = { stone: { top: 2, sideW: 2.4, sideH: 1 }, panel: { top: 4, sideW: 4, sideH: 3 }, strata: { top: 6, sideW: 9, sideH: 6 } };

// Group parts by material key and merge. `frame` (optional Matrix4) is applied before each part's matrix,
// used to express animated parts relative to their pivot.
export function mergeParts(parts, frame = null) {
  // (2026-11-30, docs chapter 57) windows, moss, awnings, doors and window arches drawn with more detail (render/details.js)
  parts = withDetails(parts);
  const groups = new Map();
  const frameYaw = frame ? new THREE.Euler().setFromRotationMatrix(frame, 'YXZ').y : 0;
  for (const part of parts) {
    const key = materialKey(part);
    if (!groups.has(key)) groups.set(key, []);
    const bevel = bevelFor(part);
    const g = bevel ? chamferBox(part.s[0], part.s[1], part.s[2], bevel).clone() : baseGeometry(part).clone();
    if (localUv(part)) setLocalUv(g, part);
    partMatrix(part, tmpM, !!bevel);
    if (frame) tmpM.premultiply(frame);
    g.applyMatrix4(tmpM);
    finish(g, part, frameYaw);
    // (2026-11-28) paving on top and masonry on the sides are two photos: the block's side faces go to their own
    // material, so each material carries one picture (and a GLB copy shows the right one on each face)
    const side = natureFamily(part)?.side;
    if (side) {
      const [top, rest] = splitFacing(g);
      g.dispose();
      if (top) groups.get(key).push(top);
      if (rest) { const k2 = `${key.slice(0, key.lastIndexOf('|'))}|n${side}`; if (!groups.has(k2)) groups.set(k2, []); groups.get(k2).push(rest); }
      continue;
    }
    groups.get(key).push(g);
  }
  const out = [];
  for (const [key, list] of groups) {
    if (!list.length) continue;
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    for (const g of list) if (g !== merged) g.dispose();
    if (merged) { merged.computeBoundingSphere(); out.push({ key, geometry: merged }); }
  }
  return out;
}

// the up-facing triangles (|ny| > 0.7) and the rest of a non-indexed geometry, as two geometries (null when empty)
export function splitFacing(g) {
  const names = Object.keys(g.attributes), n = g.attributes.position.count, nor = g.attributes.normal;
  const pick = [[], []];
  for (let t = 0; t < n; t += 3) {
    const ny = (nor.getY(t) + nor.getY(t + 1) + nor.getY(t + 2)) / 3;
    pick[Math.abs(ny) > 0.7 ? 0 : 1].push(t);
  }
  return pick.map(list => {
    if (!list.length) return null;
    const out = new THREE.BufferGeometry();
    for (const name of names) {
      const a = g.attributes[name], size = a.itemSize, arr = new a.array.constructor(list.length * 3 * size);
      list.forEach((t, j) => arr.set(a.array.subarray(t * size, (t + 3) * size), j * 3 * size));
      out.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    return out;
  });
}

export function materialKey(part) {
  const m = part.m || 'std';
  const ns = part.ns || m === 'water' || m === 'goo' || m === 'falls' || m === 'foam' || m === 'cloud' ? 1 : 0;
  // 't' = stone (also what saved stages carry), 'tpanel' / 'tstrata' for the other families
  const nat = natureFamily(part);
  if ((m === 'water' || m === 'goo' && !finishOld && !finish55) && liquidType(part) === 'water') {
    const kind = waterKind(part.waterKind);
    return `${part.c}|water|${ns}|w${kind}${part.shallow && kind !== 'fall' ? 'Shallow' : ''}`;
  }
  if (m === 'foam' && part.waterKind) return `${part.c}|${m}|${ns}|shore`;
  if (nat) return `${part.c}|${m}|${ns}|n${nat.id}`;
  // (ch.56) liquids that are not water: a pit's water gets the slow waves, lava its crust, candy syrup its glaze
  if (m === 'goo' && !finishOld && !finish55) return `${part.c}|${m}|${ns}|g${gooKind(part)}`;
  // falls: water falls take the waves, lava falls the crust (candy falls the glaze)
  if (m === 'falls' && !finishOld && !finish55) return `${part.c}|${m}|${ns}|g${gooKind(part)}`;
  const tx = oldTx(part.tx);
  return `${part.c}|${m}|${ns}|${patternWeight(part) > 0 ? (TILES[tx] && tx !== 'stone' ? `t${tx}` : 't') : ''}`;
}
// the space worlds' marks (ch.56) drawn the way they were before: panels, or the town stone for the near-future city
const oldTx = tx => tx === 'tech' ? 'panel' : tx === 'techcity' ? undefined : tx;
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
export const gooKind = part => { const [r, , b] = rgbOf(part.c); return b >= r ? 'water' : part.tx === 'candy' || part.tx === 'toy' ? 'syrup' : 'lava'; };
// (ch.56) wood: brown, not too pale nor too grey (crates, barrels, beams, docks, stalls, benches, shutters)
export function isWood(hex) {
  const [r, g, b] = rgbOf(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-3 || mx !== r) return false;
  const s = d / (1 - Math.abs(2 * l - 1)), h = 60 * (((g - b) / d) % 6);
  return h >= 18 && h <= 45 && s >= 0.2 && s <= 0.7 && l >= 0.12 && l <= 0.48;
}
// a flat round floor (plazas, start circles): paved like the town floor
const isDisc = part => part.g === 'cyl' && part.s[1] < 0.15 && Math.min(part.s[0], part.s[2]) >= 3;
export const castsShadow = key => key.split('|')[2] !== '1';

const materials = new Map();
export const debugMaterials = () => materials; // (ch.57) for checks in the browser
export const animatedMaterials = new Set();
export function materialFor(key, boost = 1) {
  const cacheKey = `${key}|${boost}`;
  if (materials.has(cacheKey)) return materials.get(cacheKey);
  const [color, m, , tex] = key.split('|');
  const c = new THREE.Color(color);
  let mat;
  // vertex colours carry tone variation and contact darkening (see finish())
  switch (m) {
    case 'rock': mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }); break;
    case 'leaf': mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, flatShading: true }); break;
    case 'metal': mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, metalness: 0.45 }); break;
    case 'glow': mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.85 * boost, roughness: 0.5 }); break;
    // (ch.59) a room light of the indoor types: lit like 'glow', its own material key so it can be hidden under the ceiling
    case 'roomglow': mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.85 * boost, roughness: 0.5 }); break;
    case 'water': mat = waterMaterial(c, tex?.startsWith('w') ? tex.slice(1) : 'legacy'); break;
    case 'goo': mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: 0, transparent: true, opacity: 0.93, emissive: c, emissiveIntensity: 0.3 }); animatedMaterials.add(mat); break;
    case 'falls': mat = new THREE.MeshStandardMaterial({ color: c.clone().lerp(new THREE.Color('#ffffff'), 0.35), roughness: 0.2, transparent: true, opacity: 0.78, emissive: c, emissiveIntensity: 0.35 }); animatedMaterials.add(mat); nightMaterials.add(mat); break;
    case 'foam': mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, transparent: true, opacity: 0.82, emissive: c, emissiveIntensity: 0.3 }); nightMaterials.add(mat); break;
    case 'cloud': mat = new THREE.MeshStandardMaterial({ color: c, roughness: 1, emissive: c, emissiveIntensity: 0.28, flatShading: false }); break;
    case 'glass': mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, emissive: c, emissiveIntensity: 0.15 }); break;
    // (ch.57) window glass: the sky in its upper part and a sheen (own picture), glossy, faintly lit by the sky
    case 'winglass': { const t = stoneTextures('glass'); mat = new THREE.MeshStandardMaterial({ color: c.clone().lerp(new THREE.Color('#a9c2d6'), 0.45), roughness: 0.12, metalness: 0.15, map: t?.map || null, emissive: new THREE.Color('#40566a'), emissiveIntensity: 0.45 }); break; }
    // (ch.57) moss and ivy: leaves with transparency on a card, both sides
    case 'ivy': { const t = stoneTextures('ivy'); mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, map: t?.map || null, normalMap: t?.normal || null, alphaTest: 0.5, side: THREE.DoubleSide }); break; }
    default: mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0.02 });
  }
  mat.userData.dioramaKind = m;
  mat.vertexColors = true;
  if (m === 'foam' && tex === 'shore') {
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTime = liquidUniforms.uTime;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vShore;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = (modelMatrix * vec4(position, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vShore; uniform float uTime;')
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= 0.45 + 0.55 * smoothstep(-0.5, 0.7, sin(vShore.x * 7.0 + sin(vShore.y * 5.0) + uTime * 1.1));');
    };
    mat.customProgramCacheKey = () => 'shore-foam-85';
  }
  if (tex && tex[0] === 'n') natureFinish(mat, NATURE[tex.slice(1)]);
  if (tex && tex[0] === 'g') gooFinish(mat, tex.slice(1));
  if (tex && tex[0] === 't') {
    const t = stoneTextures(tex.slice(1) || 'stone');
    if (t) { mat.map = t.map; mat.normalMap = t.normal; mat.normalScale = new THREE.Vector2(0.7, 0.7); mat.roughnessMap = null; }
  }
  materials.set(cacheKey, mat);
  return mat;
}

// Own-made stone texture (no downloaded files): a 256 px tile of 2 x 2 staggered stones, near-white so the
// part colour tints it, with darker recessed joints, per-stone tone, speckle, and a matching normal map from
// the same height field. As image textures they are kept in GLB export (unlike a shader pattern).
export function stonePixels(size = 256) {
  const hgt = new Float32Array(size * size), col = new Uint8ClampedArray(size * size * 4);
  let seed = 1234567;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tones = Array.from({ length: 8 }, () => 0.9 + rnd() * 0.1);
  const joint = 0.022; // fraction of a tile
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = y / size, row = Math.floor(v * 2), u = (x / size + (row % 2) * 0.25) % 1;
    const col2 = Math.floor(u * 2);
    const du = Math.min(u * 2 - col2, col2 + 1 - u * 2) / 2, dv = Math.min(v * 2 - row, row + 1 - v * 2) / 2;
    const e = Math.min(du, dv);
    const hh = e < joint ? 0 : Math.min(1, (e - joint) / 0.025);
    const i = y * size + x;
    hgt[i] = hh + (rnd() - 0.5) * 0.06;
    const speck = 1 + (rnd() - 0.5) * 0.06;
    const t = e < joint ? 0.68 : tones[(row * 2 + col2) % 8] * (0.93 + 0.07 * hh) * speck;
    col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = Math.round(Math.min(1, t) * 255);
    col[i * 4 + 3] = 255;
  }
  const nrm = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const h = (xx, yy) => hgt[((yy + size) % size) * size + ((xx + size) % size)];
    const dx = (h(x + 1, y) - h(x - 1, y)) * 1.6, dy = (h(x, y + 1) - h(x, y - 1)) * 1.6;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    nrm[i] = Math.round((-dx / l * 0.5 + 0.5) * 255); nrm[i + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); nrm[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); nrm[i + 3] = 255;
  }
  return { col, nrm, size };
}
// Cast-concrete panels: 2 x 2 large slabs with thin dark seams, a soft per-panel tone, faint vertical
// weathering streaks and four tie-holes per panel.
export function panelPixels(size = 256) {
  const hgt = new Float32Array(size * size), col = new Uint8ClampedArray(size * size * 4);
  let seed = 7654321;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tones = Array.from({ length: 4 }, () => 0.93 + rnd() * 0.07);
  const streak = Array.from({ length: size }, () => (rnd() - 0.5) * 0.035);
  const seam = 0.012;
  const holes = [[0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, cu = Math.floor(u * 2), cv = Math.floor(v * 2);
    const lu = u * 2 - cu, lv = v * 2 - cv;
    const e = Math.min(lu, 1 - lu, lv, 1 - lv) / 2;
    const hole = holes.some(([hu, hv]) => Math.hypot(lu - hu, lv - hv) < 0.022);
    const hh = e < seam ? 0 : Math.min(1, (e - seam) / 0.012) - (hole ? 0.6 : 0);
    const i = y * size + x;
    hgt[i] = hh + (rnd() - 0.5) * 0.02;
    const t = e < seam ? 0.62 : hole ? 0.7 : tones[cv * 2 + cu] * (1 + streak[x] * (0.4 + lv)) * (1 + (rnd() - 0.5) * 0.025);
    col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = Math.round(Math.min(1, t) * 255);
    col[i * 4 + 3] = 255;
  }
  return { col, nrm: normalFrom(hgt, size, 1.2), size };
}

// Layered rock: horizontal beds of uneven thickness with wavy partings, per-bed tone and a few vertical joints.
export function strataPixels(size = 256) {
  // Sandstone beds: a few thick, uneven layers with soft partings that undercut the bed above, short cracks that
  // stop at each parting, and grain. (Even thin bands with dark seams and straight joints read as brickwork.)
  const hgt = new Float32Array(size * size), col = new Uint8ClampedArray(size * size * 4);
  let seed = 2468013;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // tileable value noise on a wrapping grid
  const noise = (g) => {
    const v = Array.from({ length: g * g }, () => rnd());
    return (u, w) => {
      const x = u * g, y = w * g, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      const at = (i, j) => v[((j % g + g) % g) * g + ((i % g + g) % g)];
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
    };
  };
  const n4 = noise(4), n16 = noise(16), n48 = noise(48);
  const beds = [];
  for (let v = 0; v < 1;) { const t = 0.15 + rnd() * 0.2; beds.push({ v0: v, v1: Math.min(1, v + t), tone: 0.74 + rnd() * 0.26, ph: rnd() * 6.283 }); v += t; }
  beds[beds.length - 1].v1 = 1;
  // a few cracks per bed, each a jagged line that runs from the bed's top to its bottom
  for (const b of beds) b.cracks = Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => ({ u: rnd(), lean: (rnd() - 0.5) * 0.06 }));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size;
    // partings wander up and down (whole periods across the tile, so the seams line up)
    const wave = Math.sin(u * Math.PI * 2 * 2) * 0.018 + Math.sin(u * Math.PI * 2 * 5 + 1.3) * 0.008 + (n16(u, 0.37) - 0.5) * 0.02;
    const v = ((y / size + wave) % 1 + 1) % 1;
    const bed = beds.find(b => v >= b.v0 && v < b.v1) || beds[0];
    const fromTop = bed.v1 - v, fromBottom = v - bed.v0, span = bed.v1 - bed.v0;
    // the bed bulges out in its middle and is undercut just under the parting above
    let hh = Math.min(1, fromBottom / 0.035) * Math.min(1, fromTop / 0.02) * (0.75 + 0.25 * Math.sin(Math.PI * fromBottom / span));
    let t = bed.tone * (0.86 + 0.14 * hh);
    for (const c of bed.cracks) {
      const cu = c.u + c.lean * (fromBottom / span) + (n48(c.u, v) - 0.5) * 0.012;
      const d = Math.abs(((u - cu + 1.5) % 1) - 0.5);
      if (d < 0.004) { t *= 0.82; hh *= 0.5; }
    }
    const grain = (n4(u, v) - 0.5) * 0.16 + (n16(u, v) - 0.5) * 0.1 + (n48(u, v) - 0.5) * 0.08;
    t *= 1 + grain;
    hh = hh * 0.8 + (n48(u, v) + n16(u, v)) * 0.1;
    const i = y * size + x;
    hgt[i] = hh;
    col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, t)) * 255);
    col[i * 4 + 3] = 255;
  }
  return { col, nrm: normalFrom(hgt, size, 2.4), size };
}

function normalFrom(hgt, size, strength) {
  const nrm = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const h = (xx, yy) => hgt[((yy + size) % size) * size + ((xx + size) % size)];
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    nrm[i] = Math.round((-dx / l * 0.5 + 0.5) * 255); nrm[i + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); nrm[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); nrm[i + 3] = 255;
  }
  return nrm;
}

const PIXELS = { stone: stonePixels, panel: panelPixels, strata: strataPixels, ...PATTERNS };
const textureCache = new Map();
function stoneTextures(family = 'stone') {
  if (textureCache.has(family)) return textureCache.get(family);
  if (typeof document === 'undefined') { textureCache.set(family, null); return null; }
  const { col, nrm, size } = (PIXELS[family] || stonePixels)();
  const make = (data, srgb) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.name = `diorama-${family}${srgb ? '' : '-normal'}`;
    t.userData.mimeType = 'image/jpeg';
    return t;
  };
  const out = { map: make(col, true), normal: make(nrm, false) };
  textureCache.set(family, out);
  return out;
}

// ---------------------------------------------------------------------------------------------
// (2026-11-28, docs chapter 54) Texture finish: photo-scanned CC0 textures from ambientCG (public/textures/ambientcg,
// see LICENSE.txt, 512 px), used the way a level artist finishes a blocked-out level:
//   - the material is chosen by what the surface is and which way it faces: floors of soil or grass, cut-stone
//     retaining walls, rock on rocks (their up-facing facets dusted with soil), layered rock under a plateau; built
//     blocks get flagstone paving on top and sandstone masonry on the sides (two materials, split by face), panelled
//     facilities keep their own panel seams with a concrete grain over them
//   - the photo only gives detail: when it loads it is baked to "detail" (divided by its own mean colour, mostly
//     grey, average brightness DETAIL_MEAN) and multiplied by the part's colour, so every world keeps its palette;
//     a GLB copy carries the baked picture and so matches the screen, a little darker
//   - repetition is hidden by a second sample of the same photo, 3.7x larger and turned, blended by a slow noise
//     (natural surfaces only: it would break the joints of paving), and by a wide colour drift (24 m and 80 m)
//   - grass thins to soil on high ground and in worn patches; the plateau base gets beds of uneven thickness
//     whose partings wander (no repeating stripe)
// Shapes, sizes and colliders are not touched. ?finish=old in the address shows the look before this.
// ---------------------------------------------------------------------------------------------
export const DETAIL_MEAN = 0.8;
// [chroma, contrast]: how much of the photo's own hue is kept (0 = grey detail only), and how strong its light and
// dark are kept (the paving photo's slabs differ a lot in tone and read as patches from above)
const PHOTOS = { Grass004: [0.35, 1], Ground054: [0.25, 1], Rock030: [0.25, 1], Rock022: [0.2, 1], Bricks113A: [0.3, 1], Concrete034: [0, 1], RoofingTiles014A: [0.2, 1], Planks023A: [0.3, 1],
  // (ch.57) sand, snow and packed earth: their own light and dark are faint, so they are kept stronger
  Ground093C: [0.25, 2.4], Snow006: [0.1, 2.2], Ground039: [0.3, 2.0] };
export const NATURE = {
  grass: { id: 'grass', file: 'Grass004', tile: 3, normal: 0.6, rough: 0.95, cover: 'Ground054', ground: true },
  ground: { id: 'ground', file: 'Ground054', tile: 3.5, normal: 0.7, rough: 0.95, ground: true },
  rock: { id: 'rock', file: 'Rock030', tile: 3, normal: 1.0, rough: 0.92, cover: 'Ground054' },
  wall: { id: 'wall', file: 'Bricks113A', tile: 2.4, normal: 0.8, rough: 0.9, noBlend: true },
  layered: { id: 'layered', file: 'Rock022', tile: 4, normal: 0.9, rough: 0.95, beds: true },
  // (2026-11-28, docs chapter 55) town floors and buildings: the photo paving (PavingStones128) lost its joints and read
  // as cream or wood grain, the sandstone (Tiles143) had a flat normal map and its courses blurred. Tops are the own
  // 1 m slabs again (clear dark joints, as in 0.1.83) with a concrete photo grain over them; sides are the cut-stone
  // photo with deep joints (Bricks113A, also the natural worlds' retaining walls: one picture in a GLB for both)
  stone: { id: 'stone', own: 'stone', grain: 'Concrete034', grainScale: 0.9, grainMix: 0.55, tile: 2, normal: 0.8, rough: 0.85, noBlend: true, yaw: true, side: 'stoneSide' },
  stoneSide: { id: 'stoneSide', file: 'Bricks113A', tile: 2.4, normal: 1.0, rough: 0.9, noBlend: true, yaw: true },
  // (ch.55) narrow trims of natural worlds (the parapets and coping stones on every drop, e.g. round a village lake):
  // too thin for the pattern rule, so they stayed flat painted colour next to the photos
  trim: { id: 'trim', file: 'Bricks113A', tile: 1.6, normal: 0.9, rough: 0.9, noBlend: true, yaw: true },
  panel: { id: 'panel', own: 'panel', grain: 'Concrete034', tile: 4, sideW: 4, sideH: 3, normal: 0.7, rough: 0.8, noBlend: true, yaw: true },
  // (2026-11-29, docs chapter 56) every other surface of a natural or town world. Photos: RoofingTiles014A (clay tiles,
  // tinted by the roof colour) and Planks023A (weathered planks), ambientCG CC0 like the others
  roof: { id: 'roof', file: 'RoofingTiles014A', tile: 2.2, normal: 1.0, rough: 0.8, noBlend: true, roof: true },
  wood: { id: 'wood', file: 'Planks023A', tile: 1.8, normal: 0.8, rough: 0.8, noBlend: true, yaw: true, wood: true },
  // small parts that are neither wood nor metal (stair treads, sills, frames, signs, pots): the concrete grain alone
  fine: { id: 'fine', file: 'Concrete034', tile: 1.6, normal: 0.6, rough: 0.85, yaw: true },
  leaf: { id: 'leaf', file: 'Grass004', tile: 1.4, normal: 0.7, rough: 0.9 },
  metal: { id: 'metal', own: 'metal', tile: 1.2, normal: 0.5, noBlend: true, yaw: true, keepRough: true },
  // candy (stage 2 options A / B / C), toys, space
  // (2026-11-30, docs chapter 57) the wide ground by its colour (groundKind): green floors are grass, sand-coloured ones
  // wind-rippled sand, white ones snow, cream and beige ones packed earth with small stones (ambientCG CC0). All of
  // them (and grass / soil) carry the stronger wide variation and the worn / damp map (`ground`)
  sand: { id: 'sand', file: 'Ground093C', tile: 4, normal: 1.4, rough: 0.95, ground: true },
  snow: { id: 'snow', file: 'Snow006', tile: 5, normal: 0.9, rough: 0.72, ground: true },
  earth: { id: 'earth', file: 'Ground039', tile: 3.2, normal: 1.0, rough: 0.93, ground: true },
  // (ch.57) town floors: the own 4 m tile of mottled slabs (render/finishPatterns.js slabPixels) with a light concrete grain
  paving: { id: 'paving', own: 'slab', grain: 'Concrete034', grainScale: 2.6, grainMix: 0.35, tile: 4, normal: 0.9, rough: 0.85, noBlend: true, yaw: true, side: 'stoneSide' },
  // (ch.57) awning cloth and doors (render/details.js marks them)
  cloth: { id: 'cloth', own: 'cloth', tile: 1.2, normal: 0.6, rough: 0.9, noBlend: true, yaw: true },
  door: { id: 'door', own: 'door', tile: 1, normal: 0.9, rough: 0.75, noBlend: true, yaw: true },
  // (2026-12-01, docs chapter 58) solid leafy shapes (hedges, round bushes, the crowns of the trees built from shapes):
  // clumps of leaves (render/finishPatterns.js foliagePixels); tree trunks built from shapes: the MegaKit bark photo
  // (Quaternius, CC0, public/textures/megakit); a room's own floor: a woven rug with a border (once across the part)
  foliage: { id: 'foliage', own: 'foliage', tile: 1.3, normal: 1.1, rough: 0.9, noBlend: true },
  bark: { id: 'bark', file: 'MK_BarkNormalTree', tile: 1.6, normal: 1.0, rough: 0.92, noBlend: true },
  rug: { id: 'rug', own: 'rug', tile: 1, normal: 0.5, rough: 0.95, noBlend: true, yaw: true },
  candyGlaze: { id: 'candyGlaze', own: 'candyGlaze', tile: 2.4, normal: 0.6, rough: 0.3, noBlend: true, yaw: true },
  candySprinkle: { id: 'candySprinkle', own: 'candySprinkle', tile: 2.5, normal: 0.6, rough: 0.45, noBlend: true, yaw: true, override: true, side: 'candyWafer' },
  candyWafer: { id: 'candyWafer', own: 'candyWafer', tile: 1.2, normal: 0.9, rough: 0.8, noBlend: true, yaw: true },
  candyCream: { id: 'candyCream', own: 'candyCream', tile: 1.6, normal: 0.8, rough: 0.6, noBlend: true, yaw: true, side: 'candyChoc' },
  candyChoc: { id: 'candyChoc', own: 'candyChocolate', tile: 1.2, normal: 1.0, rough: 0.38, noBlend: true, yaw: true },
  toyPlastic: { id: 'toyPlastic', own: 'toyPlastic', tile: 2, normal: 0.5, rough: 0.28, noBlend: true, yaw: true },
  toyStud: { id: 'toyStud', own: 'toyStud', tile: 1, normal: 1.0, rough: 0.3, noBlend: true, yaw: true, side: 'toyPlastic' },
  toyWood: { id: 'toyWood', own: 'toyPlastic', grain: 'Planks023A', grainMix: 0.5, grainScale: 0.6, tile: 2, normal: 0.4, rough: 0.35, noBlend: true, yaw: true },
  techPlate: { id: 'techPlate', own: 'techPlate', tile: 3, normal: 0.9, rough: 0.5, metal: 0.35, noBlend: true, yaw: true },
  techHull: { id: 'techHull', own: 'techHull', tile: 4, normal: 0.8, rough: 0.4, noBlend: true, yaw: true },
};
const search = typeof location !== 'undefined' ? location.search : '';
const finishOld = /[?&]finish=old\b/.test(search);
// (ch.56) ?finish=ch55 shows the look before this chapter (only the large blocks finished)
const finish55 = /[?&]finish=ch55\b/.test(search);
// (2026-11-30, docs chapter 57) ?finish=ch56 shows the look before this chapter (ground, slabs, trees, details)
export const finish56 = finishOld || finish55 || /[?&]finish=ch56\b/.test(search);
// (ch.56) the finish of each world group; ?look=candy:B,toy:C,tech:B shows another option (for the comparison pictures)
export const LOOK = { candy: 'A', toy: 'A', tech: 'A' };
for (const m of search.matchAll(/[?&]look=([a-z:,ABC]+)/g)) for (const kv of m[1].split(',')) { const [k, v] = kv.split(':'); if (k in LOOK && /^[ABC]$/.test(v)) LOOK[k] = v; }
const GROUP = {
  candy: { A: ['candyGlaze'], B: ['candySprinkle'], C: ['candyCream'] },
  toy: { A: ['toyPlastic'], B: ['toyStud'], C: ['toyWood'] },
  tech: { B: ['techPlate'], C: ['techHull'] },
};
export function natureFamily(part) {
  if (finishOld || PLAIN.has(part.m)) return null;
  const tx = part.tx;
  if ((tx === 'grass' || tx === 'ground') && !finish56) return NATURE[groundKind(part.c, tx)];
  if (tx && NATURE[tx] && tx !== 'stone' && tx !== 'panel') return NATURE[tx];
  const big = patternWeight(part) > 0;
  if (finish55) {
    // the large plain blocks that wore the own-made stone or panel picture
    if (big) { const t = oldTx(tx); return t === 'panel' ? NATURE.panel : !t || t === 'stone' ? NATURE.stone : null; }
    return null;
  }
  // (2026-11-29, docs chapter 56) every surface of a stage gets its world's finish, not only the large blocks
  if (tx === 'candy' || tx === 'toy') return NATURE[GROUP[tx][LOOK[tx]][0]];
  if ((tx === 'tech' || tx === 'techcity') && LOOK.tech !== 'A') return NATURE[GROUP.tech[LOOK.tech][0]];
  const town = finish56 ? NATURE.stone : NATURE.paving;
  if (tx === 'panel' || tx === 'tech' || tx === 'techcity') return big ? (tx === 'techcity' ? town : NATURE.panel) : part.m === 'metal' ? NATURE.metal : NATURE.fine;
  // natural and town worlds
  if (part.g === 'gable' || part.g === 'pyr') return NATURE.roof;
  if (part.m === 'leaf') return LOOK58.foliage ? NATURE.foliage : NATURE.leaf;
  if (part.m === 'metal') return NATURE.metal;
  if (LOOK58.bark && isTrunk(part)) return NATURE.bark;
  if (isWood(part.c)) return NATURE.wood;
  if (big || isDisc(part)) return town;
  return NATURE.fine;
}
// (2026-12-01, docs chapter 58) the new finishes of this chapter, each with an address switch for the comparison
// pictures: ?foliage=0 (leafy shapes as before), ?bark=0 (trunks as boards), ?rugs=0 (room floors plain)
// (2026-12-04, docs chapter 61 stage 6) more options for the user: d big dunes 40 m apart with dark troughs and stronger
// ripples over c; e as d and patches of darker coarse sand and gravel 6-15 m across
// (the user chose d, 2026-12-04)
export const SAND_LOOK = { v: finish56 ? 'a' : (search.match(/[?&]sand=(a|b|c|d|e)(&|$)/) || [])[1] || 'd' };
export const LOOK58 = { foliage: !finish56 && !/[?&]foliage=0\b/.test(search), bark: !finish56 && !/[?&]bark=0\b/.test(search), rugs: !finish56 && !/[?&]rugs=0\b/.test(search) };
// a tree trunk built from shapes: an upright brown cylinder, tall for its width (posts are thinner than 0.25 m)
export function isTrunk(part) {
  if (part.g !== 'cyl' || !part.s) return false;
  const r = part.r || [0, 0, 0], [sx, sy, sz] = part.s;
  if (Math.abs(r[0]) > 0.05 || Math.abs(r[2]) > 0.05) return false;
  return sy >= 1.2 && Math.min(sx, sz) >= 0.25 && sy >= 1.5 * Math.max(sx, sz) && isWood(part.c);
}
// (ch.57) which ground finish a natural floor top gets, from its colour: grass where it is green, sand where it is a
// saturated light yellow, snow where it is near white, packed earth for light beige and cream, the soil photo otherwise
export function groundKind(hex, tx = 'ground') {
  const [r, g, b] = rgbOf(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const sat = d < 1e-3 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d > 1e-3) h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;
  if (tx === 'grass' || (h >= 65 && h <= 170 && sat >= 0.2)) return l > 0.88 ? 'snow' : 'grass';
  if (l >= 0.88 && sat < 0.6) return 'snow';
  if (h >= 28 && h <= 55 && sat >= 0.5 && l >= 0.66) return 'sand';
  if (h >= 15 && h <= 60 && l >= 0.6) return 'earth';
  return 'ground';
}
// with ?finish=old the plateau base falls back to the old strata picture
if (finishOld) { TILES.layered = TILES.strata; PIXELS.layered = strataPixels; }

const photoCache = new Map();
// Bake a photo to detail: in linear light, mix(luminance / mean luminance, rgb / mean rgb, chroma), pulled toward 1 by
// (1 - contrast), times DETAIL_MEAN, clamped, back to sRGB. Exported for tests (a plain array in, a plain array out).
export function bakeDetail(data, chroma, contrast = 1) {
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const srgb = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  const n = data.length / 4, m = [0, 0, 0];
  const L = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) { L[i + k] = lin(data[i + k]); m[k] += L[i + k]; }
  for (let k = 0; k < 3; k++) m[k] = Math.max(1e-4, m[k] / n);
  const ml = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const l = (0.2126 * L[i] + 0.7152 * L[i + 1] + 0.0722 * L[i + 2]) / ml;
    for (let k = 0; k < 3; k++) out[i + k] = srgb(Math.min(1, (1 - contrast + contrast * ((1 - chroma) * l + chroma * L[i + k] / m[k])) * DETAIL_MEAN));
    out[i + 3] = 255;
  }
  return out;
}
// a photo texture (the colour one baked to detail), loaded once
function photoTexture(file, kind) {
  const key = `${file}_${kind}`;
  if (photoCache.has(key)) return photoCache.get(key);
  const entry = { texture: null, waiting: [] };
  photoCache.set(key, entry);
  if (typeof document === 'undefined') return entry;
  // (ch.58) MK_ files are MegaKit pictures (public/textures/megakit), the rest ambientCG
  new THREE.ImageLoader().load(publicAssetUrl(`/textures/${file.startsWith('MK_') ? 'megakit' : 'ambientcg'}/${key}.jpg`), image => {
    let source = image;
    if (kind === 'Color') {
      const c = document.createElement('canvas');
      c.width = image.width; c.height = image.height;
      const g = c.getContext('2d');
      g.drawImage(image, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height);
      g.putImageData(new ImageData(bakeDetail(d.data, ...(PHOTOS[file] || [0.2, 1])), c.width, c.height), 0, 0);
      source = c;
    }
    const t = kind === 'Color' ? new THREE.CanvasTexture(source) : new THREE.Texture(source);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = kind === 'Color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.name = `ambientcg-${key}`;
    // (ch.55) a GLB copy carries these as JPEG (GLTFExporter's default is PNG: 4-6.7 MB of pictures per stage)
    t.userData.mimeType = 'image/jpeg';
    t.needsUpdate = true;
    entry.texture = t;
    for (const fn of entry.waiting) fn();
    entry.waiting.length = 0;
  });
  return entry;
}
const whenLoaded = (entry, fn) => { if (entry.texture) fn(); else entry.waiting.push(fn); };
// (2026-12-01, docs chapter 58) the pictures render/vegetation.js lays over the colour-only tree models: the bark photo
// (baked like the other photos) when it has loaded, and the leaf clumps (own picture)
export function treeFinishTextures(onBark) {
  if (typeof document === 'undefined') return null;
  const bark = photoTexture('MK_BarkNormalTree', 'Color');
  whenLoaded(bark, () => onBark(bark.texture));
  return { leaf: stoneTextures('foliage') };
}
// (2026-11-28, docs chapter 55) the photos load (and the colour ones are baked) shortly after start-up, not when the first
// natural stage is drawn: that drawing waited for them (exe 0.1.85, the manor as the first stage: 1.9 s -> 3.1 s)
export function preloadPhotos() {
  const files = new Set();
  for (const fam of Object.values(NATURE)) { if (fam.file) files.add(fam.file); for (const e of [fam.cover, fam.grain]) if (e) files.add(`${e}|c`); }
  for (const f of files) { if (f.endsWith('|c')) photoTexture(f.slice(0, -2), 'Color'); else { photoTexture(f, 'Color'); photoTexture(f, 'NormalGL'); } }
  // (ch.58) and the details' own pictures (render/details.js), so the first stage does not wait for them
  for (const own of ['stone', 'panel', 'metal', 'slab', 'cloth', 'door', 'glass', 'ivy', 'foliage', 'rug']) stoneTextures(own);
  return files.size;
}
if (typeof document !== 'undefined' && typeof window !== 'undefined' && !finishOld) setTimeout(() => { try { preloadPhotos(); } catch { /* drawn later on demand */ } }, 300);

// (2026-11-30, docs chapter 57) the worn / damp map of the stage on screen (render/groundWear.js), shared by every ground
// material: set by setGroundWear when the stage changes. Drawing only (a GLB copy has the ground without it)
export const groundUniforms = { uWear: { value: null }, uWearBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uWearOn: { value: 0 } };
export function setGroundWear(map) {
  const old = groundUniforms.uWear.value;
  if (!map || finish56 || typeof document === 'undefined') { groundUniforms.uWearOn.value = 0; return false; }
  const t = new THREE.DataTexture(map.data, map.W, map.D, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  groundUniforms.uWear.value = t;
  groundUniforms.uWearBox.value.set(...map.box);
  groundUniforms.uWearOn.value = 1;
  if (old) old.dispose();
  return true;
}

function natureFinish(mat, fam) {
  if (!fam || typeof document === 'undefined') return;
  if (!fam.keepRough) mat.roughness = fam.rough;
  if (fam.metal !== undefined) mat.metalness = fam.metal;
  const uniforms = { uK: { value: fam.own ? 1 : DETAIL_MEAN }, uCover: { value: null }, uCoverOn: { value: 0 } };
  if (fam.own) {
    // own-made picture (panel seams) as before, with a photo grain multiplied over it
    const t = stoneTextures(fam.own);
    if (t) { mat.map = t.map; mat.normalMap = t.normal; mat.normalScale = new THREE.Vector2(fam.normal, fam.normal); }
  } else {
    const col = photoTexture(fam.file, 'Color'), nrm = photoTexture(fam.file, 'NormalGL');
    whenLoaded(col, () => { mat.map = col.texture; mat.needsUpdate = true; });
    whenLoaded(nrm, () => { mat.normalMap = nrm.texture; mat.normalScale = new THREE.Vector2(fam.normal, fam.normal); mat.needsUpdate = true; });
  }
  const extra = fam.cover || fam.grain;
  if (extra) { const e = photoTexture(extra, 'Color'); whenLoaded(e, () => { uniforms.uCover.value = e.texture; uniforms.uCoverOn.value = 1; }); }
  if (fam.ground) Object.assign(uniforms, groundUniforms);
  mat.onBeforeCompile = shader => natureShader(shader, fam, uniforms);
  mat.customProgramCacheKey = () => `diorama-nature-3-${fam.id}${fam.ground && !finish56 ? '-g' : ''}${fam.id === 'sand' ? SAND_LOOK.v : ''}`;
}

// value noise from a hash, for the wide colour drift and the blend of the two samples
const NOISE = `
float nHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float nNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( nHash( i ), nHash( i + vec2( 1, 0 ) ), f.x ), mix( nHash( i + vec2( 0, 1 ) ), nHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec2 nTurn( vec2 uv ) { return mat2( 0.8, -0.6, 0.6, 0.8 ) * uv * 0.27 + vec2( 0.31, 0.57 ); }`;
// (2026-11-30, docs chapter 57) the wide ground seen from above: patches 4-30 m across (dry and lush grass, darker and
// lighter bands of sand, blue hollows in snow, damp and dry earth), worn soil along paths and at the foot of buildings,
// darker ground at the water's edge (the worn / damp map). Only on up-facing ground; the photo detail stays as it is.
function groundGlsl(fam) {
  const patch = {
    grass: `detail = mix( detail, detail * vec3( 1.2, 1.08, 0.66 ), dry * 0.75 ); detail *= mix( 1.0, 0.8, lush ) * mix( vec3( 1.0 ), vec3( 0.94, 1.04, 0.92 ), lush );`,
    // (2026-12-01, docs chapter 58) sand as seen from the overview: ?sand=a as chapter 57; b adds wavy dune bands about
    // 20 m apart (darker troughs, lighter crests); c adds wind ripples about 1.6 m apart on top of b
    sand: `detail *= 0.86 + 0.26 * pv; detail = mix( detail, detail * vec3( 1.06, 0.97, 0.88 ), dry * 0.6 );${SAND_LOOK.v === 'a' ? '' : `
    { vec2 dq = mat2( 0.8, 0.6, -0.6, 0.8 ) * vNatPos.xz;
      float band = sin( dq.x / 3.2 + nNoise( dq / 9.0 ) * 5.0 ) * 0.5 + 0.5;
      detail *= mix( vec3( 0.86, 0.85, 0.86 ), vec3( 1.08, 1.06, 1.0 ), smoothstep( 0.15, 0.85, band ) );${SAND_LOOK.v !== 'b' ? `
      float rip = sin( dq.x * 3.9 + dq.y * 0.6 + nNoise( dq * 0.35 ) * 4.0 ) * 0.5 + 0.5;
      detail *= 0.95 + 0.08 * rip;` : ''}${SAND_LOOK.v === 'd' || SAND_LOOK.v === 'e' ? `
      float band2 = sin( dq.x / 7.0 + dq.y / 23.0 + nNoise( dq / 17.0 ) * 6.0 ) * 0.5 + 0.5;
      detail *= mix( vec3( 0.74, 0.72, 0.74 ), vec3( 1.14, 1.1, 1.02 ), smoothstep( 0.1, 0.9, band2 ) ) * ( 0.9 + 0.16 * rip );` : ''}${SAND_LOOK.v === 'e' ? `
      float gp = smoothstep( 0.58, 0.7, nNoise( vNatPos.xz / 7.5 + 11.3 ) );
      detail = mix( detail, detail * vec3( 0.62, 0.56, 0.5 ) * ( 0.8 + 0.4 * nNoise( vNatPos.xz * 2.1 ) ), gp );` : ''} }`}`,
    snow: `detail *= 0.95 + 0.08 * pv; detail = mix( detail, detail * vec3( 0.88, 0.94, 1.06 ), lush * 0.8 );`,
    earth: `detail *= 0.78 + 0.42 * pv; detail = mix( detail, detail * vec3( 0.9, 0.94, 0.86 ), lush * 0.5 );`,
    ground: `detail *= 0.84 + 0.3 * pv;`,
  }[fam.id] || '';
  // worn: grass gives way to soil (the cover photo), other ground gets darker and flatter; damp: darker, a little cooler
  const worn = fam.id === 'grass'
    // (the part colour is green: the soil is a fixed brown divided by it, so worn grass is brown in every world)
    ? 'vec3 soilK = vec3( 0.3, 0.22, 0.14 ) / max( diffuseColor.rgb, vec3( 0.04 ) ); if ( uCoverOn > 0.5 ) detail = mix( detail, texture2D( uCover, vNatPos.xz / 3.5 ).rgb / 0.8 * soilK, wn ); else detail = mix( detail, soilK, wn );'
    : fam.id === 'snow' ? 'detail *= mix( vec3( 1.0 ), vec3( 0.86, 0.85, 0.84 ), wn );' : 'detail *= mix( 1.0, 0.82, wn );';
  return `
  if ( vNatNormal.y > 0.7 ) {
    float g1 = nNoise( vNatPos.xz / 11.0 + 3.1 ), g2 = nNoise( vNatPos.xz / 31.0 + 7.7 ), g3 = nNoise( vNatPos.xz / 4.3 + 1.3 );
    float pv = g1 * 0.6 + g2 * 0.4 + ( g3 - 0.5 ) * 0.25;
    float dry = smoothstep( 0.55, 0.78, pv ), lush = smoothstep( 0.42, 0.2, pv );
    ${patch}
    if ( uWearOn > 0.5 ) {
      vec2 wuv = ( vNatPos.xz - uWearBox.xy ) / uWearBox.zw;
      vec4 wm = ( wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0 ) ? texture2D( uWear, wuv ) : vec4( 0.0 );
      float wn = 0.85 * smoothstep( 0.4, 0.95, wm.r * ( 0.35 + 0.95 * nNoise( vNatPos.xz / 1.3 + 9.0 ) + 0.4 * nNoise( vNatPos.xz / 0.41 ) ) );
      float dp = smoothstep( 0.15, 0.8, wm.g * ( 0.75 + 0.5 * nNoise( vNatPos.xz / 1.7 ) ) );
      ${worn}
      detail *= mix( vec3( 1.0 ), vec3( 0.7, 0.74, 0.76 ), dp );${/[?&]weardebug\b/.test(search) ? ' detail = vec3( wm.r * 3.0, wm.g * 3.0, 0.3 + wm.b * 0.5 );' : ''}
    }
  }`;
}
function natureShader(shader, fam, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vNatPos; varying vec3 vNatNormal;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvNatPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vNatNormal = normalize( mat3( modelMatrix ) * objectNormal );');
  const blend = fam.noBlend ? 'vec4 t = ta;' : `
  vec4 tb = texture2D( map, nTurn( vMapUv ) );
  float k = smoothstep( 0.3, 0.7, nNoise( vNatPos.xz / 9.0 + vNatPos.y / 13.0 ) );
  vec4 t = mix( ta, tb, k * 0.6 );`;
  // beds of uneven thickness: the height is warped by a slow 1-D noise (always rising, so beds never fold), the
  // partings wander with x and z, each bed has its own tone and a darker parting under it
  const beds = fam.beds ? `
  float by = vNatPos.y + ( nNoise( vNatPos.xz / 7.0 ) - 0.5 ) * 0.9 + ( nNoise( vNatPos.xz / 2.3 ) - 0.5 ) * 0.25;
  by += nNoise( vec2( by * 0.45, 1.7 ) ) * 1.4;
  float bed = floor( by / 0.9 ), bf = fract( by / 0.9 );
  detail *= ( 0.8 + 0.3 * nHash( vec2( bed, 7.0 ) ) ) * ( 1.0 - 0.22 * smoothstep( 0.1, 0.0, bf ) );` : '';
  let cover = '';
  if (fam.cover) cover = `
  if ( uCoverOn > 0.5 ) {
    vec3 c = texture2D( uCover, vNatPos.xz / 3.5 ).rgb / ${DETAIL_MEAN.toFixed(2)};
    ${fam.id === 'grass'
      // grass: worn soil patches, more of them on high ground
      ? 'float w = smoothstep( 0.55, 0.72, nNoise( vNatPos.xz / 5.0 ) * 0.8 + nNoise( vNatPos.xz / 1.7 ) * 0.25 + clamp( ( vNatPos.y - 4.0 ) / 12.0, 0.0, 0.3 ) ); detail = mix( detail, c * vec3( 1.25, 1.05, 0.8 ), w );'
      // rock: up-facing facets carry dust and soil
      : 'float w = smoothstep( 0.55, 0.85, vNatNormal.y ) * ( 0.55 + 0.45 * nNoise( vNatPos.xz / 2.0 ) ); detail = mix( detail, c * 1.15, w * 0.7 );'}
  }`;
  // grain: a concrete photo multiplied over the own panel picture, softened
  if (fam.grain) cover = `
  if ( uCoverOn > 0.5 ) detail *= mix( vec3( 1.0 ), texture2D( uCover, vMapUv * ${(fam.grainScale || 1.7).toFixed(2)} ).rgb / ${DETAIL_MEAN.toFixed(2)}, ${(fam.grainMix || 0.6).toFixed(2)} );`;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vNatPos; varying vec3 vNatNormal;
uniform float uK; uniform sampler2D uCover; uniform float uCoverOn;${fam.ground && !finish56 ? '\nuniform sampler2D uWear; uniform vec4 uWearBox; uniform float uWearOn;' : ''}${NOISE}`)
    .replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec4 ta = texture2D( map, vMapUv );${blend}
  vec3 detail = t.rgb / uK;
#else
  vec3 detail = vec3( 1.0 );
#endif${beds}${cover}
  // wide colour drift: brightness and a slight warm / cool shift over 24 m and 80 m
  float m1 = nNoise( vNatPos.xz / 24.0 ), m2 = nNoise( vNatPos.xz / 80.0 + 5.3 );
  detail *= ( 0.88 + 0.16 * m1 + 0.1 * m2 ) * mix( vec3( 1.03, 1.0, 0.95 ), vec3( 0.96, 1.0, 1.04 ), m2 );${fam.ground && !finish56 ? groundGlsl(fam) : ''}
  ${fam.override ? '// (ch.56) half-alpha pixels (sprinkles) keep their own colour\n  if ( ta.a < 0.75 ) diffuseColor.rgb = ta.rgb; else' : ''} diffuseColor.rgb *= detail;`);
}

// (2026-11-29, docs chapter 56) liquids that are not water: a pit's water (a 'goo' part in a cool colour) gets the slow
// waves of the water, calmer and duller (a mirror showed the sun as a white blob in the factory pits); lava gets dark
// crust plates with glowing cracks (its own picture as colour and as glow); candy and toy syrup a sugar glaze
function gooFinish(mat, kind) {
  if (typeof document === 'undefined') return;
  if (kind === 'water') {
    const normal = waterNormalTexture();
    if (!normal) return;
    mat.normalMap = normal; mat.normalScale = new THREE.Vector2(0.3, 0.3); mat.roughness = 0.45;
    mat.onBeforeCompile = waterShader; mat.customProgramCacheKey = () => 'diorama-goo-water-1';
    return;
  }
  const t = stoneTextures(kind === 'lava' ? 'lava' : 'candyGlaze');
  if (!t) return;
  mat.map = t.map; mat.normalMap = t.normal; mat.normalScale = new THREE.Vector2(0.8, 0.8);
  if (kind === 'lava') { mat.emissiveMap = t.map; mat.roughness = 0.75; } else mat.roughness = 0.25;
}

// ---------------------------------------------------------------------------------------------
// (2026-11-27) Water that looks like water without reflections (no extra render pass, nothing downloaded):
//   - an own-made wave normal map (tileable sine swell, 256 px), sampled twice at two sizes drifting different
//     ways, so the ripples move and do not repeat visibly
//   - seen at a low angle the surface takes the sky colour (the fog colour, which follows the sky), seen from
//     above it keeps its own colour; at a low angle it is also less see-through
//   - at night the water, its foam and waterfalls dim (their own glow and colour), so a night lake is dark
//     with moonlit ripples instead of bright cyan with a white sun spot
// GLB export keeps the colour and the wave map (one still sample); the drift and the sky tint are renderer-only.
// ---------------------------------------------------------------------------------------------
export const WAVE_TILE = 5; // metres one wave tile covers
export const liquidUniforms = { uTime: { value: 0 }, uSky: { value: new THREE.Color('#9fb4c8') }, uFresnel: { value: 0.6 }, uWaterDay: { value: 1 } };
export const nightMaterials = new Set();

// tileable height field from waves with whole-number frequencies (so the edges meet), and its normal map
export function waterNormalPixels(size = 256) {
  const waves = [[1, 2, 1, 0.3], [3, -1, 0.7, 1.9], [2, 3, 0.5, 4.1], [-4, 1, 0.35, 2.6], [5, 2, 0.22, 0.8], [1, -6, 0.18, 5.3], [7, -3, 0.12, 3.7], [-2, 8, 0.1, 1.2]];
  const hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let h = 0;
    // sharpened crests (1 - |sin|) read as water swell, not as a soft egg-crate
    for (const [kx, ky, a, ph] of waves) h += a * (1 - Math.abs(Math.sin(Math.PI * (kx * u + ky * v) + ph)));
    hgt[y * size + x] = h;
  }
  const nrm = new Uint8ClampedArray(size * size * 4);
  const at = (x, y) => hgt[((y + size) % size) * size + ((x + size) % size)];
  const strength = size / 64;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    nrm[i] = Math.round((-dx / len * 0.5 + 0.5) * 255);
    nrm[i + 1] = Math.round((-dy / len * 0.5 + 0.5) * 255);
    nrm[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
    nrm[i + 3] = 255;
  }
  return { nrm, size };
}

let waterNormal;
function waterNormalTexture() {
  if (waterNormal !== undefined) return waterNormal;
  if (typeof document === 'undefined') return (waterNormal = null);
  const { nrm, size } = waterNormalPixels();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d').putImageData(new ImageData(nrm, size, size), 0, 0);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  t.name = 'diorama-water-normal';
  t.userData.mimeType = 'image/jpeg';
  return (waterNormal = t);
}

// the second, larger and slower sample of the wave map, blended with the first (whiteout blend)
const WAVE_SAMPLE = 'texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0';
const WAVE_BLEND = 'waveNormal()';
function waterShader(shader, kind = 'legacy', shallow = false, editor = { value: 1 }) {
  shader.uniforms.uWaterEditor = editor;
  shader.uniforms.uTime = liquidUniforms.uTime;
  shader.uniforms.uSky = liquidUniforms.uSky;
  shader.uniforms.uFresnel = liquidUniforms.uFresnel;
  shader.uniforms.uWaterDay = liquidUniforms.uWaterDay;
  const fall = kind === 'fall';
  const clear = kind === 'wade' || kind === 'dive';
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWaterUp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaterUp = normal.y;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform float uTime; uniform vec3 uSky; uniform float uFresnel; uniform float uWaterDay; uniform float uWaterEditor; varying float vWaterUp;`)
    .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll(WAVE_SAMPLE, WAVE_BLEND))
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float waterFres = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 3.0 ) * uFresnel;
totalEmissiveRadiance = mix( totalEmissiveRadiance, uSky, waterFres );
diffuseColor.rgb *= 1.0 - waterFres * 0.7;
diffuseColor.a = mix( diffuseColor.a, 1.0, waterFres * 0.8 ) * uWaterEditor;
${fall ? `
// Broken white crests; world-aligned wave UVs avoid seams between merged tiles.
float crest = sin(vNormalMapUv.x * 33.0 + sin(vNormalMapUv.y * 21.0 + uTime * 0.7) * 1.8 - uTime * 1.4);
float breaks = smoothstep(0.55, 0.9, sin(vNormalMapUv.y * 57.0 + vNormalMapUv.x * 9.0 + uTime * 0.4));
float foam = smoothstep(0.94, 0.995, crest) * breaks * 0.48 * uWaterDay;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.89, 0.92), foam);
` : ''}
${clear ? `
float lightWave = pow(0.5 + 0.5 * sin(vNormalMapUv.x * 28.0 + uTime + sin(vNormalMapUv.y * 32.0 - uTime)), 12.0);
if (!gl_FrontFacing || vWaterUp < -0.5) totalEmissiveRadiance += vec3(0.08, 0.32, 0.48) * lightWave * uWaterDay;
${shallow ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.60, 0.55), 0.28);' : ''}
` : ''}`);
  // the blend needs normalMap declared, so it goes in after the map uniforms
  shader.fragmentShader = shader.fragmentShader.replace('#include <normalmap_pars_fragment>', `#include <normalmap_pars_fragment>
#ifdef USE_NORMALMAP
vec3 waveNormal() {
  vec2 uv = vNormalMapUv + vec2( uTime * 0.021, uTime * 0.013 );
  vec3 a = texture2D( normalMap, uv ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( normalMap, vNormalMapUv * 0.43 + vec2( - uTime * 0.008, uTime * 0.017 ) ).xyz * 2.0 - 1.0;
  return normalize( vec3( a.xy + b.xy, a.z * b.z ) );
}
#endif`);
}

function waterMaterial(c, style = 'legacy') {
  const shallow = style.endsWith('Shallow'), kind = style === 'legacy' ? 'legacy' : waterKind(style.replace('Shallow', ''));
  const tint = c.clone();
  if (kind === 'fall') tint.multiplyScalar(0.48);
  else if (kind !== 'legacy') tint.lerp(new THREE.Color(kind === 'dive' ? '#127bd2' : '#3bbcae'), 0.38);
  const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: kind === 'fall' ? 0.32 : 0.2, metalness: 0, transparent: true,
    opacity: kind === 'legacy' ? 0.84 : kind === 'fall' ? 0.98 : shallow ? 0.38 : kind === 'dive' ? 0.52 : 0.62,
    emissive: tint, emissiveIntensity: 0.22, side: kind === 'legacy' ? THREE.FrontSide : THREE.DoubleSide, depthWrite: kind === 'fall' || kind === 'legacy' });
  mat.userData.waterKind = kind;
  mat.userData.playOpacity = mat.opacity;
  mat.userData.editorAlpha = { value: kind === 'dive' && playClock.start === null ? 0.25 : 1 };
  if (kind === 'dive' && playClock.start === null) mat.opacity = 0.12;
  // Thin sheets need both faces, but no second transparency pass or reflection render target.
  mat.forceSinglePass = true;
  const normal = waterNormalTexture();
  if (normal) {
    mat.normalMap = normal;
    mat.normalScale = new THREE.Vector2(0.45, 0.45);
    mat.onBeforeCompile = shader => waterShader(shader, kind, shallow, mat.userData.editorAlpha);
    mat.customProgramCacheKey = () => `diorama-water-90-${kind}-${shallow}`;
  }
  animatedMaterials.add(mat);
  nightMaterials.add(mat);
  return mat;
}

// 0 (day) .. 1 (night) from a stage's light: the night mood's sun is 1.0, every day theme's is 2.0 or more
export function liquidNight(light = {}) {
  const sunI = light.sunI ?? 2.6;
  return Math.min(1, Math.max(0, (2 - sunI) / 0.9));
}

// how much a liquid's own colour and glow dim at night: cool liquids (water, ice, foam on water) dim, warm
// ones (lava, candy syrup and the bubbles on them) keep glowing
export function nightDim(color, night) {
  return color.b >= color.r ? 1 - 0.75 * night : 1;
}

// every frame: the wave drift, the sky tint, the gentle glow pulse, and the night dimming (eased by the caller)
export function updateLiquids(t, night, sky) {
  liquidUniforms.uTime.value = t;
  liquidUniforms.uWaterDay.value = 1 - night * 0.85;
  if (sky) liquidUniforms.uSky.value.copy(sky);
  for (const m of nightMaterials) {
    if (m.userData.waterKind === 'dive') {
      const editing = playClock.start === null;
      m.opacity = editing ? 0.12 : m.userData.playOpacity;
      // Cap the view-angle sheen too; changing opacity alone leaves a blue lid.
      m.userData.editorAlpha.value = editing ? 0.25 : 1;
    }
    if (!m.userData.baseColor) m.userData.baseColor = m.color.clone();
    const dim = nightDim(m.userData.baseColor, night);
    // (2026-11-28, docs chapter 55) foam on water dims further at night (it stayed as bright as by day)
    const foam = m.userData.dioramaKind === 'foam' && dim < 1;
    m.color.copy(m.userData.baseColor).multiplyScalar(foam ? 0.2 + 0.8 * dim : 0.45 + 0.55 * dim);
    if (foam) { if (m.userData.baseOpacity === undefined) m.userData.baseOpacity = m.opacity; m.opacity = m.userData.baseOpacity * (0.55 + 0.45 * dim); }
    // (ch.55) water at night: rougher and calmer, so the lamps and the moon make soft glints instead of bands of
    // hard white points (the day keeps its sharp sun sparkle)
    if (m.userData.dioramaKind === 'water' && m.normalMap) {
      if (!m.userData.baseNormal) m.userData.baseNormal = m.normalScale.x;
      const nightness = (1 - dim) / 0.75;
      m.roughness = (m.userData.waterKind === 'fall' ? 0.32 : 0.2) + 0.32 * nightness;
      m.normalScale.setScalar(m.userData.baseNormal * (1 - 0.4 * nightness));
    }
    m.userData.nightDim = dim;
  }
  for (const m of animatedMaterials) {
    const base = m.userData.dioramaKind === 'falls' ? 0.35 : m.userData.dioramaKind === 'goo' ? 0.3 : 0.22;
    m.emissiveIntensity = (base + Math.sin(t * 1.7) * 0.05) * (m.userData.nightDim ?? 1);
  }
  for (const m of nightMaterials) if (!animatedMaterials.has(m)) m.emissiveIntensity = 0.3 * (m.userData.nightDim ?? 1);
}

// When test play started (rising lava counts from here); null while editing.
export const playClock = { start: null };
// (2026-12-09, docs chapter 68) the flow of play during a test play (flowPlay.js): when each key was taken, each switch
// pressed, each door or bridge opened (clock time, by the flow piece's id). Empty while editing.
export const playFlow = { at: new Map() };
export const touchedFloors = new Map();

const DOOR_SINK = 2.6;
// Animation state at time t (seconds). Shared by the renderer and the walking physics.
export function animState(anim, t) {
  const frac = v => v - Math.floor(v);
  switch (anim.type) {
    case 'collapse': {
      const at = touchedFloors.get(anim.contactId);
      const elapsed = at === undefined ? -1 : t - at;
      const falling = elapsed >= anim.delay && elapsed < anim.recover;
      return { dy: falling ? -Math.min(3, (elapsed - anim.delay) * 8) : 0, visible: true, active: !falling };
    }
    case 'spin': return { angle: anim.speed * t };
    case 'rise': {
      if (playClock.start === null) return { dy: 0 };
      const tr = t - playClock.start - (anim.delay || 0);
      return { dy: Math.max(0, Math.min(anim.amp, tr * anim.speed)) };
    }
    case 'swing': return { angle: anim.amp * Math.sin(2 * Math.PI * (t / anim.period + (anim.phase || 0))) };
    case 'lift': return { dy: anim.amp * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t / anim.period + (anim.phase || 0)))) };
    case 'blink': {
      const f = frac(t / anim.period + (anim.phase || 0));
      // fold away in the last 15 % of the cycle, come back in the first 8 %
      const on = anim.on ?? 0.6;
      const visible = f < on;
      const scale = f < 0.08 ? f / 0.08 : f < on - 0.1 ? 1 : f < on ? (on - f) / 0.1 : 0;
      return { visible, scale: Math.max(0.02, scale), warn: visible && f > on - 0.35 };
    }
    case 'slide': {
      // (2026-11-16) a falling thing: hangs, shakes, drops fast, rests on the floor, then is pulled up slowly
      if (anim.ease === 'drop') {
        const g = frac(t / anim.period + (anim.phase || 0));
        const f = g < 0.5 ? 0 : g < 0.62 ? 0.03 * Math.abs(Math.sin(g * 160)) : g < 0.7 ? ((g - 0.62) / 0.08) ** 2 : g < 0.8 ? 1 : 1 - (g - 0.8) / 0.2;
        return { offset: anim.amp * f, warn: g >= 0.5 && g < 0.7 };
      }
      const f = anim.loop ? frac(t / anim.period + (anim.phase || 0)) : 0.5 - 0.5 * Math.cos(2 * Math.PI * (t / anim.period + (anim.phase || 0)));
      return { offset: anim.amp * f };
    }
    case 'scroll': return { offset: anim.period * frac(t * anim.speed / anim.period) };
    case 'flow': {
      // a door sinks into the floor once opened, a bridge rises into place once its switch is pressed (and is drawn
      // while editing so the stage shows where it goes), a key turns until taken, a switch's lamp turns green
      const playing = playClock.start !== null;
      const at = playFlow.at.get(anim.id);
      const done = playing && at !== undefined;
      const k = done ? Math.min(1, Math.max(0, (t - at) / 0.7)) : 0;
      if (anim.role === 'door') return { visible: k < 1, dy: -(DOOR_SINK * k), active: !done };
      if (anim.role === 'bridge') return playing ? { visible: done, dy: -1.6 * (1 - k), active: done } : { visible: true, dy: 0, active: false };
      if (anim.role === 'key') return { visible: !done, angle: t * 1.8, dy: 0.08 * Math.sin(t * 2.4) };
      if (anim.role === 'switch') return { visible: anim.show === 'on' ? done : !done };
      return {};
    }
    default: return {};
  }
}

// (2026-11-30, docs chapter 57) the worn / damp ground map for the stage on screen (called when its objects change)
export function updateStageGround(objects) {
  if (finish56) return false;
  const isPaved = p => { const f = natureFamily(p)?.id; return f === 'paving' || f === 'stone'; };
  const map = groundWear((objects || []).filter(o => o?.role === 'diorama'), { isPaved });
  groundUniforms.last = { objects: objects?.length || 0, cells: map ? map.W * map.D : 0 };
  return setGroundWear(map);
}
