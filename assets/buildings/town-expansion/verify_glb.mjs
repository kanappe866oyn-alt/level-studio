// Loads each GLB with the repo's three.js GLTFLoader (same loader family the app uses) and prints bounds.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const THREE = await import(pathToFileURL(path.join(root, 'node_modules/three/build/three.module.js')).href);
const { GLTFLoader } = await import(pathToFileURL(path.join(root, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js')).href);
for (const f of fs.readdirSync(path.join(here, 'glb')).filter(f => f.endsWith('.glb'))) {
  const buf = fs.readFileSync(path.join(here, 'glb', f));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab, '', res, rej));
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const mats = new Set(); let meshes = 0;
  gltf.scene.traverse(o => { if (o.isMesh) { meshes++; mats.add(o.material.name); } });
  console.log(f, 'size', [s.x, s.y, s.z].map(v => v.toFixed(3)).join('x'), 'min.y', box.min.y.toFixed(3),
    'centre.xz', c.x.toFixed(3), c.z.toFixed(3), 'meshes', meshes, 'materials', [...mats].join(','));
}
