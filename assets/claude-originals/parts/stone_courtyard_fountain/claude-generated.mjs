import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Node.js FileReader adapter required by GLTFExporter binary mode
class NodeFileReader {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(buf => { this.result = buf; this.onload?.({ target: this }); this.onloadend?.({ target: this }); });
  }
}
if (typeof FileReader === 'undefined') global.FileReader = NodeFileReader;

const scene = new THREE.Scene();

const mat = {
  dark:   new THREE.MeshStandardMaterial({ color: 0x6b6b5a, roughness: 0.92, metalness: 0.04 }),
  stone:  new THREE.MeshStandardMaterial({ color: 0x9e9e8e, roughness: 0.88, metalness: 0.04 }),
  carved: new THREE.MeshStandardMaterial({ color: 0xb4a48a, roughness: 0.78, metalness: 0.05 }),
  wet:    new THREE.MeshStandardMaterial({ color: 0x5a7070, roughness: 0.38, metalness: 0.08, side: THREE.DoubleSide }),
};

function mesh(geo, m, px = 0, py = 0, pz = 0, rx = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(px, py, pz);
  if (rx) o.rotation.x = rx;
  scene.add(o);
  return o;
}

const S = 24, M = 16, SM = 12;

// 足元2段の基壇
mesh(new THREE.CylinderGeometry(1.65, 1.75, 0.18, S), mat.dark,   0, 0.09,  0);
mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.18, S), mat.dark,   0, 0.27,  0);

// 水盤外壁
mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.55, S, 1, true), mat.stone,  0, 0.635, 0);

// 水盤天端リング面（外壁と内壁の間の水平面）
mesh(new THREE.RingGeometry(0.98, 1.15, S),            mat.stone,  0, 0.915, 0, -Math.PI / 2);

// 水盤縁トーラス（装飾モールディング）
mesh(new THREE.TorusGeometry(1.065, 0.085, 8, S),      mat.carved, 0, 0.91,  0,  Math.PI / 2);

// 水盤内壁（くぼみ側面・DoubleSide）
mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.515, S, 1, true), mat.wet, 0, 0.6575, 0);

// 水盤底面（くぼんだ底）
mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.04, S),  mat.wet,    0, 0.38,  0);

// 中央台柱 ベースカラー
mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.28, M),  mat.carved, 0, 0.52,  0);

// 中央台柱 シャフト（テーパー付き）
mesh(new THREE.CylinderGeometry(0.13, 0.19, 1.05, M),  mat.carved, 0, 1.085, 0);

// 上段皿 支持カラー
mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.15, M),  mat.carved, 0, 1.685, 0);

// 上段皿 外壁（逆すり鉢形）
mesh(new THREE.LatheGeometry([[.22,1.76],[.52,1.90],[.35,1.90],[.18,1.795],[.22,1.76]].map(([r,y])=>new THREE.Vector2(r,y)), M), mat.stone);

// 上段皿 天端リング面
mesh(new THREE.RingGeometry(0.35, 0.52, M),            mat.stone,  0, 1.90,  0, -Math.PI / 2);

// 上段皿 縁トーラス
mesh(new THREE.TorusGeometry(0.475, 0.048, 6, M),      mat.carved, 0, 1.90,  0,  Math.PI / 2);

// 上段皿 内壁（くぼみ）
// Upper basin interior is part of the hollow lathed profile.

// 上段皿 底面
mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, M),  mat.wet,    0, 1.765, 0);

mesh(new THREE.CylinderGeometry(.04,.04,.2,M),mat.carved,0,1.895,0);
// 頂部装飾フィニアル球
mesh(new THREE.SphereGeometry(0.09, SM, 8),            mat.carved, 0, 2.00,  0);

// 全体を最低Y=0へ移動
const box = new THREE.Box3().setFromObject(scene);
scene.children.forEach(c => { c.position.y -= box.min.y; });
const finalBox = new THREE.Box3().setFromObject(scene);

// 三角形数・材質数カウント
let tris = 0;
const mats = new Set();
scene.traverse(o => {
  if (!o.isMesh) return;
  const g = o.geometry;
  tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  mats.add(o.material);
});

// GLB書き出し
const glbBuf = await new Promise((res, rej) =>
  new GLTFExporter().parse(scene, res, rej, { binary: true })
);
const bytes = Buffer.from(glbBuf);
const sha256 = createHash('sha256').update(bytes).digest('hex');

await writeFile(new URL('./stone_courtyard_fountain.glb', import.meta.url), bytes);

const fmt3 = v => v;
const sz = [finalBox.max.x - finalBox.min.x, finalBox.max.y - finalBox.min.y, finalBox.max.z - finalBox.min.z].map(fmt3);
const mn = [finalBox.min.x, finalBox.min.y, finalBox.min.z].map(fmt3);
const mx = [finalBox.max.x, finalBox.max.y, finalBox.max.z].map(fmt3);

await writeFile(new URL('./manifest.json', import.meta.url), JSON.stringify({ models: [{
  id: 'stone_courtyard_fountain',
  label: '石造り中庭噴水',
  description: '中央が実際にくぼんだ水盤、低い縁、中央の彫刻的な台柱と皿、足元の段差を備える石の噴水。直径約3m、高さ約2.2m。',
  aliases: ['stone fountain', 'courtyard fountain', '噴水', 'stone_courtyard_fountain'],
  role: 'prop',
  category: 'architecture',
  family: 'fountain',
  path: 'stone_courtyard_fountain.glb',
  size: sz,
  bounds: { min: mn, max: mx },
  triangles: Math.round(tris),
  materials: mats.size,
  sha256,
  scale: 1,
  frontYaw: 0,
  source: 'Claude Codeによる独自形状制作',
  license: { type: 'project-original', externalAssets: false },
}]}, null, 2));

console.log({ triangles: Math.round(tris), materials: mats.size, size: sz, sha256 });