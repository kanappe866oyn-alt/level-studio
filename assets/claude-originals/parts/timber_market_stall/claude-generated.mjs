import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Node.js FileReader polyfill required by GLTFExporter binary mode
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(buf => {
        this.result = buf;
        this.onload?.({ target: this }); this.onloadend?.({ target: this });
      }).catch(err => this.onerror?.(err));
    }
  };
}

const MAT = {
  post:  new THREE.MeshStandardMaterial({ name: 'wood_post',  color: 0x6B4226, roughness: 0.88, metalness: 0.0 }),
  plank: new THREE.MeshStandardMaterial({ name: 'wood_plank', color: 0xB8864E, roughness: 0.82, metalness: 0.0 }),
  cloth: new THREE.MeshStandardMaterial({ name: 'cloth_awning', color: 0xD9C27E, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide }),
  crate: new THREE.MeshStandardMaterial({ name: 'wood_crate', color: 0x7A5230, roughness: 0.90, metalness: 0.0 }),
};

const mk = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};

const group = new THREE.Group();
const add = m => { group.add(m); return m; };

// --- 4 corner posts ---
// back posts taller (2.8m), front posts 2.2m: the awning falls toward the customer side so it faces the usual camera
[
  [-1.42, 1.0,  2.2],
  [ 1.42, 1.0,  2.2],
  [-1.42, -1.0, 2.8],
  [ 1.42, -1.0, 2.8],
].forEach(([x, z, h]) => add(mk(0.09, h, 0.09, MAT.post, x, h / 2, z)));

// --- Top frame beams ---
[
  [0,    2.18,  1.0,  2.94, 0.10, 0.10],  // front beam
  [0,    2.78, -1.0,  2.94, 0.10, 0.10],  // back beam
  [-1.42, 2.50, 0.0,  0.10, 0.10, 2.10],  // left side beam
  [ 1.42, 2.50, 0.0,  0.10, 0.10, 2.10],  // right side beam
  [0,    1.90, -1.0,  2.94, 0.10, 0.10],  // mid-back brace
].forEach(([x, y, z, w, h, d]) => add(mk(w, h, d, MAT.post, x, y, z)));

// --- Cloth awning (sloped front-low, back-high) ---
// Two triangular plane halves approximated with a slightly tilted PlaneGeometry
const awningGeo = new THREE.BoxGeometry(3.0, .035, 2.25);
// Closed thin canopy keeps its upper surface at the original measured plane.
// Tilt vertices: back edge stays at y=2.78, front edge drops to y=2.18
const pos = awningGeo.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const localZ = pos.getZ(i); // -1.125 to +1.125 in plane local space
  pos.setY(i, pos.getY(i) - .0175 + -localZ * .3); // slope ~0.6m/2.25m ≈ 0.267 half
}
awningGeo.computeVertexNormals();
const awning = new THREE.Mesh(awningGeo, MAT.cloth);
awning.rotation.x = 0;
awning.position.set(0, 2.50, 0);
group.add(awning);

// --- Counter (front serving surface) ---
add(mk(2.86, 0.07, 0.60, MAT.plank, 0, 0.92, 0.83));  // top slab
add(mk(2.86, 0.92, 0.06, MAT.plank, 0, 0.46, 1.13));  // front fascia
add(mk(2.86, 0.06, 0.60, MAT.plank, 0, 0.06, 0.83));  // bottom shelf
[
  [-1.35, 0.83], [-1.35, 0.53],
  [ 1.35, 0.83], [ 1.35, 0.53],
].forEach(([x, z]) => add(mk(0.07, 0.92, 0.07, MAT.post, x, 0.46, z)));

// --- Back shelving unit ---
[0.45, 1.05, 1.65].forEach(y => {
  add(mk(2.70, 0.05, 0.38, MAT.plank, 0, y, -0.82));
});
[-1.28, -0.01, 1.28].forEach(x => {
  add(mk(0.05, 1.75, 0.38, MAT.post, x, 0.875, -0.82));
});

// --- Product boxes on counter and shelves ---
[
  // counter top
  [-0.95, 1.02, 0.77, 0.24, 0.20, 0.20],
  [-0.50, 1.06, 0.79, 0.19, 0.26, 0.18],
  [ 0.10, 1.02, 0.77, 0.28, 0.20, 0.22],
  [ 0.65, 1.05, 0.78, 0.21, 0.23, 0.19],
  [ 1.10, 1.02, 0.77, 0.20, 0.20, 0.21],
  // shelf y≈1.05
  [-0.85, 1.12, -0.82, 0.20, 0.14, 0.18],
  [-0.30, 1.12, -0.82, 0.18, 0.18, 0.20],
  [ 0.45, 1.12, -0.82, 0.22, 0.14, 0.19],
  [ 0.95, 1.12, -0.82, 0.19, 0.17, 0.18],
  // shelf y≈1.65
  [-0.70, 1.72, -0.83, 0.20, 0.14, 0.18],
  [ 0.15, 1.72, -0.83, 0.18, 0.18, 0.20],
  [ 0.85, 1.72, -0.83, 0.22, 0.15, 0.19],
].forEach(([x, y, z, w, h, d]) => add(mk(w, h, d, MAT.crate, x, (z > 0 ? .955 : y < 1.4 ? 1.075 : 1.675) + h / 2, z)));

// --- Center XZ and set min Y = 0 ---
const scene = new THREE.Scene();
scene.add(group);
const bbox0 = new THREE.Box3().setFromObject(group);
group.position.x -= (bbox0.min.x + bbox0.max.x) / 2;
group.position.z -= (bbox0.min.z + bbox0.max.z) / 2;
group.position.y -= bbox0.min.y;

const finalBbox = new THREE.Box3().setFromObject(group);

// --- Count triangles and unique materials ---
let triCount = 0;
const matSet = new Set();
group.traverse(obj => {
  if (!obj.isMesh) return;
  const g = obj.geometry;
  triCount += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  matSet.add(obj.material);
});

// --- Export GLB ---
const glbBuffer = await new Promise((resolve, reject) => {
  new GLTFExporter().parse(scene, resolve, reject, { binary: true });
});

const glbBytes = Buffer.from(glbBuffer);
const sha256 = createHash('sha256').update(glbBytes).digest('hex');

const glbPath      = new URL('./timber_market_stall.glb', import.meta.url);
const manifestPath = new URL('./manifest.json',           import.meta.url);

await writeFile(glbPath, glbBytes);

const { min, max } = finalBbox;
const fmt = v => v;

await writeFile(manifestPath, JSON.stringify({
  models: [{
    id: 'timber_market_stall',
    label: '木材市場の屋台',
    description: '木の柱・梁・布の日よけ・カウンター・背面棚・商品箱を持つ市場の屋台。幅約3m、奥行2.2m、高さ2.8m。',
    aliases: ['market stall', 'timber stall', '屋台', 'wooden booth'],
    role: 'prop',
    category: 'market',
    family: 'stall',
    path: 'timber_market_stall.glb',
    size: [fmt(max.x - min.x), fmt(max.y - min.y), fmt(max.z - min.z)],
    bounds: {
      min: [fmt(min.x), fmt(min.y), fmt(min.z)],
      max: [fmt(max.x), fmt(max.y), fmt(max.z)],
    },
    triangles: Math.round(triCount),
    materials: matSet.size,
    sha256,
    scale: 1,
    frontYaw: 0,
    source: 'Claude Codeによる独自形状制作',
    license: { type: 'project-original', externalAssets: false },
  }]
}, null, 2));

console.log('完了:', { triangles: Math.round(triCount), materials: matSet.size, sha256: sha256.slice(0, 16) + '...' });
