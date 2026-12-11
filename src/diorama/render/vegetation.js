// (2026-11-30, docs chapter 57) Textured trees at draw time. A stage records its trees as light colour-only GLB
// stand-ins (kit.js TREE_MODELS: tree/29 broadleaf, tree/39 pine, tree/35 snowy fir); here each is drawn as one of the
// Quaternius Stylized Nature MegaKit trees (CC0, light copies in public/vegetation-lite, tools/slim_glb.py) instead.
// The stage data, the colliders and the places stay as they are, so old saved stages get the new trees too and
// ?finish=ch56 (or ?trees=0) shows the old ones.
// Fit to the collider (a trunk box 0.6 x 2 x 0.6 m times the tree's scale s, leaves above it are walk-through): each
// model is drawn tall enough that its lowest leaves are at least LEAF_CLEAR above the ground (a walker's head stays out
// of them), and narrowed across (sxz) so its trunk is no wider than the collider. The numbers per model are measured
// from the meshes (tmp/tree_measure57.py, output/finish-detail-2026-11-30/tree-measure.json).
import * as THREE from 'three';
import { finish56, treeFinishTextures } from './geometry.js';

const search = typeof location !== 'undefined' ? location.search : '';
export const TREE_LOOK = { v: finish56 || /[?&]trees=0\b/.test(search) ? 0 : 1 };
export const LEAF_CLEAR = 2.05;
// leaf: lowest leaf / height, trunk: trunk radius above the roots / height, root: root flare radius / height
// (2026-12-01, docs chapter 58) bark: the widest bark (trunk and branches) below the lowest leaf and above the root
// flare (FOOT_FRAC), as a fraction of height; this, not the trunk alone, is fitted inside the collider. The pines' low
// branches reach out 1.3 m past it, so they are cut at draw time (trimLowBranches: every bark triangle that dips below the
// lowest leaf and reaches further than `trim` from the axis), which leaves the trunk. Measured by tmp/bark_profile58.py
// and tmp/bark_trim58.py (output/fix-2026-12-01-detail/bark-profile.json, bark-trim.json).
export const TREE_FIT = {
  'vegetation-lite/tree16': { leaf: 0.356, trunk: 0.071, crown: 0.276, bark: 0.0814, root: 0.102 },
  'vegetation-lite/tree17': { leaf: 0.299, trunk: 0.058, crown: 0.206, bark: 0.065, root: 0.0786 },
  'vegetation-lite/tree18': { leaf: 0.327, trunk: 0.045, crown: 0.277, bark: 0.04, root: 0.0374, trim: 0.04 },
  'vegetation-lite/tree19': { leaf: 0.463, trunk: 0.05, crown: 0.257, bark: 0.04, root: 0.037, trim: 0.04 },
  // (ch.58) MegaKit DeadTree_1 (no leaves): its branches start at 0.344 of its height; the ones below 0.55 are cut like
  // the pines' (so a 3.7 m tree has its crown above a walker), what is kept below is at most `trim` (0.09) from the axis
  'vegetation-lite/deadtree1': { leaf: 0.55, trunk: 0.078, crown: 0.38, bark: 0.09, root: 0.0709, trim: 0.09, bare: true },
};
// below this fraction of height is the root flare, which may spread a little past the collider at the walker's feet
export const FOOT_FRAC = 0.05;
// stand-in path -> the kit's height for scale 1 (kit.js TREE_MODELS) and the trees it becomes
const SWAP = {
  'tree/29': { base: 4.3, pick: ['vegetation-lite/tree16', 'vegetation-lite/tree17'], grow: 1.2 },
  'tree/39': { base: 4.8, pick: ['vegetation-lite/tree18', 'vegetation-lite/tree19'], grow: 1.15 },
  'tree/35': { base: 4.8, pick: ['vegetation-lite/tree18', 'vegetation-lite/tree19'], grow: 1.15, snow: true },
  // (2026-12-01, docs chapter 58) the dead tree (and the snowy one) as the MegaKit dead tree, from the archive the trees
  // above came from (Quaternius Stylized Nature MegaKit, CC0; tools/pack_gltf.py, tools/slim_glb.py)
  'tree/34': { base: 3.6, pick: ['vegetation-lite/deadtree1'], grow: 1.15 },
  'tree/46': { base: 3.6, pick: ['vegetation-lite/deadtree1'], grow: 1.15, snow: true },
};
// (ch.58) the dead trees: ?deadtree=keep keeps the old stylised stumps (with the bark finish), mega the MegaKit dead tree
export const DEAD_TREE = { v: (search.match(/[?&]deadtree=(keep|mega)(&|$)/) || [])[1] || 'mega' };
if (DEAD_TREE.v === 'keep') { delete SWAP['tree/34']; delete SWAP['tree/46']; }
// (ch.58) in the toy and candy worlds (opts.toy) the trees are drawn as the textured trees in glossy toy colours (option
// B, the user's choice on 2026-12-01), or keep their colour-only models (option A, ?toytree=a)
export const TOY_TREE = { v: (search.match(/[?&]toytree=(a|b)\b/) || [])[1] || 'b' };
// (ch.58) the textured trees' leaves were near black from afar (their crowns shade themselves): LEAF_BRIGHT lifts them
// a: as before; b: colour x1.25 and a soft glow from the leaf picture (0.25); c: x1.4 and 0.45 (?leafbright=a|b|c)
const LEAF_OPTS = { a: [1, 0], b: [1.25, 0.25], c: [1.4, 0.45] };
export const LEAF_BRIGHT = { v: (search.match(/[?&]leafbright=(a|b|c)(&|$)/) || [])[1] || 'b' };
// (ch.58) the colour-only tree models that stay (palms, cherry trees, small trees that do not fit, the toy worlds'):
// bark and leaves get the same kind of finish as the textured trees (finishModelMaterial); ?treefinish=0 as before
export const TREE_FINISH = { v: !finish56 && !/[?&]treefinish=0\b/.test(search) ? 1 : 0 };
// (2026-12-01, docs chapter 58) the snow world's tree, options shown to the user with ?snowtree=:
//   old  the colour-only snowy fir as before chapter 57 (tree/35 is not swapped)
//   b    the pine without its low branches, snow on the needles that face up (chapter 57's snow)
//   c    the pine without its low branches, laden: snow also on the sides and a frosted green underneath
// (2026-12-04, docs chapter 61: the user chose the fir with needles down to the ground, 'old', over 'c')
export const SNOW_TREE = { v: (search.match(/[?&]snowtree=(old|b|c)\b/) || [])[1] || 'old' };
if (SNOW_TREE.v === 'old') delete SWAP['tree/35'];
// every textured tree it may draw: src/diorama/vegetationPaths.js (kit.js MODEL_PATHS ships them in the exe)

const hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

// how one recorded model is drawn: { path, h, sxz, ry, tint: [r, g, b], snow } (sxz = 1 and the same path when unchanged)
export function treeLook(m, opts = {}) {
  const toy = !!opts.toy;
  const swap = TREE_LOOK.v && (!toy || TOY_TREE.v === 'b') ? SWAP[m.path] : null;
  if (!swap) return { path: m.path, h: m.h, sxz: 1, ry: m.ry || 0, tint: null, snow: false, fit: false, toy };
  const [x, , z] = m.p;
  const s = m.h / swap.base;
  const first = Math.floor(hash(x, z, 1) * swap.pick.length) % swap.pick.length;
  for (let k = 0; k < swap.pick.length; k++) {
    const path = swap.pick[(first + k) % swap.pick.length], fit = TREE_FIT[path];
    // a little taller than the stand-in (they were small for their trunks), never with leaves below LEAF_CLEAR
    const h = Math.max(m.h * swap.grow * (0.94 + 0.12 * hash(x, z, 2)), LEAF_CLEAR / fit.leaf);
    // a small tree (a course's 0.6-0.8 scale) would have to grow far past its size: try the other tree, else keep it
    if (h > m.h * MAX_GROW) continue;
    // narrow across until the bark below the leaves fits the collider (0.3 s each side), but not thinner than SXZ_MIN
    const sxz = Math.max(SXZ_MIN, Math.min(1, (0.3 * s) / (fit.bark * h)));
    if (fit.bark * h * sxz > 0.3 * s + 0.01) continue;
    const v = hash(x, z, 3);
    const tint = [0.92 + 0.12 * v, 0.95 + 0.08 * hash(x, z, 4), 0.9 + 0.1 * (1 - v)];
    return { path, h, sxz, ry: (m.ry || 0) + hash(x, z, 5) * Math.PI * 2, tint, snow: !!swap.snow, fit: true, toy };
  }
  return { path: m.path, h: m.h, sxz: 1, ry: m.ry || 0, tint: null, snow: false, fit: false, toy };
}
// (ch.57) small trees (a course's 0.6-0.8 scale) may grow up to 2.3 times and narrow to half width (option B, the user's
// choice on 2026-11-30); ?smalltrees=keep shows option A (they keep the old colour-only model)
const GROW_B = !/[?&]smalltrees=keep(&|$)/.test(search);
export const MAX_GROW = GROW_B ? 2.3 : 1.6;
// narrowest across scale (B lets the small trees be thinner so their trunks fit)
export const SXZ_MIN = GROW_B ? 0.5 : 0.62;

// snow on the needles: the faces that look up turn white (world normal), a copy of the leaf material
const snowCache = new Map();
export function snowMaterial(material) {
  if (!material || snowCache.has(material)) return snowCache.get(material) || material;
  const mat = material.clone();
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vSnowUp;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec3 wn = objectNormal;\n#ifdef USE_INSTANCING\n wn = mat3( instanceMatrix ) * wn;\n#endif\n vSnowUp = normalize( mat3( modelMatrix ) * wn ).y; }');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSnowUp;')
      .replace('#include <color_fragment>', SNOW_TREE.v === 'c'
        ? '#include <color_fragment>\n  diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.86, 0.95, 0.98 ) + vec3( 0.05, 0.07, 0.09 ), vec3( 0.93, 0.96, 1.0 ), smoothstep( -0.35, 0.45, vSnowUp ) * 0.9 );'
        : '#include <color_fragment>\n  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.93, 0.96, 1.0 ), smoothstep( 0.15, 0.6, vSnowUp ) * 0.85 );');
  };
  mat.customProgramCacheKey = () => `diorama-tree-snow-${SNOW_TREE.v}`;
  snowCache.set(material, mat);
  return mat;
}

// (ch.58) a copy of a pine's bark geometry without its low branches (see TREE_FIT.trim): `toModel` is the part's matrix in
// the model (sub.matrixWorld), `minY` and `height` the model's bounds (model_dimensions.json); the trunk axis is x = z = 0
const trimCache = new WeakMap();
export function trimLowBranches(geometry, toModel, minY, height, fit) {
  if (!fit?.trim || !geometry?.index) return geometry;
  if (trimCache.has(geometry)) return trimCache.get(geometry);
  const pos = geometry.attributes.position, idx = geometry.index.array, v = new THREE.Vector3();
  const fy = new Float32Array(pos.count), r = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(toModel);
    fy[i] = (v.y - minY) / height; r[i] = Math.hypot(v.x, v.z) / height;
  }
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const low = Math.min(fy[a], fy[b], fy[c]) < fit.leaf, far = Math.max(r[a], r[b], r[c]) > fit.trim;
    if (!(low && far)) keep.push(a, b, c);
  }
  const out = geometry.clone();
  out.setIndex(keep);
  out.clearGroups();
  trimCache.set(geometry, out);
  return out;
}

// (ch.58) a leaf material of a textured tree, a little lighter (LEAF_BRIGHT); in a toy world (option B) glossy toy green
const leafCache = new Map();
export function leafMaterial(material, toy = false) {
  const key = `${toy}`;
  if (!material) return material;
  let per = leafCache.get(material);
  if (!per) leafCache.set(material, per = new Map());
  if (per.has(key)) return per.get(key);
  const mat = material.clone();
  if (toy) { mat.color = new THREE.Color('#62d14a'); mat.roughness = 0.32; mat.vertexColors = false; }
  else {
    const [k, glow] = LEAF_OPTS[LEAF_BRIGHT.v];
    mat.color = mat.color.clone().multiplyScalar(k);
    if (glow && mat.map) { mat.emissive = new THREE.Color(1, 1, 1); mat.emissiveMap = mat.map; mat.emissiveIntensity = glow; }
  }
  per.set(key, mat);
  return mat;
}
// (ch.58) a bark material of a textured tree in a toy world (option B): smooth toy brown, no bark picture
const toyBarkCache = new Map();
export function toyBarkMaterial(material) {
  if (!material) return material;
  if (toyBarkCache.has(material)) return toyBarkCache.get(material);
  const mat = new THREE.MeshStandardMaterial({ color: '#a8683a', roughness: 0.3 });
  toyBarkCache.set(material, mat);
  return mat;
}

// (ch.58) the colour-only tree models: their bark gets the MegaKit bark picture and their leaves the leaf clumps of the
// leafy shapes (render/geometry.js 'foliage'), both projected from three sides in the model's own frame (the models have
// no texture coordinates), multiplied over the material's colour, with the matching bumps. Snow, ice, fruit and blossom
// keep their colour.
const BARKY = /^(bark|bark2|fibre|fibre2|stalk|dark|light|hollow)$/, LEAFY = /^(leaf|leaf2|leaf_b|needle|needle2|green|green2)$/;
const modelFinishCache = new Map();
let modelTextures = null;
const barkWaiting = new Set();
export function finishModelMaterial(material, path = '') {
  if (!TREE_FINISH.v || !material || Array.isArray(material)) return material;
  // (a palm's fronds keep their colour: the leaf clumps made them read as flat dark boards)
  const kind = BARKY.test(material.name || '') ? 'bark' : LEAFY.test(material.name || '') && path !== 'tree/37' ? 'leaf' : null;
  if (!kind) return material;
  if (!modelTextures) {
    // (the bark photo may already be loaded: then the callback runs before treeFinishTextures returns)
    const got = { bark: null };
    const t = treeFinishTextures(tex => { got.bark = tex; for (const u of barkWaiting) { u.uTriMap.value = tex; u.uTriOn.value = 1; } barkWaiting.clear(); });
    if (!t) return material;
    modelTextures = Object.assign(got, { leaf: t.leaf });
  }
  if (modelFinishCache.has(material)) return modelFinishCache.get(material);
  const mat = material.clone();
  // both pictures are near 0.8 on average (the photos are baked to it, render/geometry.js bakeDetail)
  const scale = kind === 'bark' ? 0.9 : 0.75, map = kind === 'bark' ? modelTextures.bark || null : modelTextures.leaf?.map || null;
  const uniforms = { uTriMap: { value: map }, uTriOn: { value: map ? 1 : 0 }, uTriGain: { value: 1.25 }, uTriScale: { value: scale } };
  if (!map) barkWaiting.add(uniforms);
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vTriPos; varying vec3 vTriNrm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 vTriPos = position; vTriNrm = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vTriPos; varying vec3 vTriNrm; uniform sampler2D uTriMap; uniform float uTriOn; uniform float uTriGain; uniform float uTriScale;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if ( uTriOn > 0.5 ) { vec3 w = pow( abs( normalize( vTriNrm ) ), vec3( 4.0 ) ); w /= ( w.x + w.y + w.z );
    vec3 p = vTriPos / uTriScale;
    vec3 c = texture2D( uTriMap, p.zy ).rgb * w.x + texture2D( uTriMap, p.xz ).rgb * w.y + texture2D( uTriMap, p.xy ).rgb * w.z;
    diffuseColor.rgb *= clamp( c * uTriGain, 0.0, 1.6 ); }`);
  };
  mat.customProgramCacheKey = () => `diorama-tree-model-finish-${kind}`;
  modelFinishCache.set(material, mat);
  return mat;
}
