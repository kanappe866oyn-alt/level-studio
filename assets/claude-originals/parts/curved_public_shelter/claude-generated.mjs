import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      Promise.resolve(blob.arrayBuffer()).then(buf => {
        this.result = buf; this.onload?.({ target: this }); this.onloadend?.({ target: this });
      });
    }
  };
}

const W = 4.0, D = 2.3, pillarH = 2.4, H = 2.8;
const matMetal  = new THREE.MeshStandardMaterial({ color: 0x5a6a78, roughness: 0.25, metalness: 0.90 });
const matRoof   = new THREE.MeshStandardMaterial({ color: 0x7a8fa0, roughness: 0.35, metalness: 0.75, side: THREE.DoubleSide });
const matScreen = new THREE.MeshStandardMaterial({ color: 0xc8d8e8, roughness: 0.60, metalness: 0.05, transparent: true, opacity: 0.65, side: THREE.DoubleSide });

const scene = new THREE.Scene();
const root  = new THREE.Group();
scene.add(root);

function beam(x1,y1,z1, x2,y2,z2, r=0.04, segs=6) {
  const v = new THREE.Vector3(x2-x1, y2-y1, z2-z1);
  const len = v.length();
  const g = new THREE.CylinderGeometry(r, r, len, segs);
  const m = new THREE.Mesh(g, matMetal);
  m.position.set((x1+x2)/2, (y1+y2)/2, (z1+z2)/2);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), v.normalize());
  root.add(m);
}

// 4 support pillars (tapered base)
const pR = 0.055, px = W/2-0.12, pz = D/2-0.12;
const pillarGeo = new THREE.CylinderGeometry(pR, pR*1.15, pillarH, 8);
for (const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
  const m = new THREE.Mesh(pillarGeo, matMetal);
  m.position.set(sx*px, pillarH/2, sz*pz);
  root.add(m);
}

// Rectangular top frame (4 beams)
beam(-px, pillarH, -pz,  px, pillarH, -pz);
beam(-px, pillarH,  pz,  px, pillarH,  pz);
beam(-px, pillarH, -pz, -px, pillarH,  pz);
beam( px, pillarH, -pz,  px, pillarH,  pz);
// Center lateral brace
beam(-px, pillarH, 0,    px, pillarH, 0);
// 2 longitudinal ridge beams
beam(-px, H,       0,    px, H,       0, 0.035);
beam(-px, pillarH+(H-pillarH)*Math.SQRT1_2, -D/4,  px, pillarH+(H-pillarH)*0.5, -D/4, 0.03);

// Curved roof surface (sine-arc, 24x16 quads)
{
  const WS=24, DS=16;
  const pos=[], idx=[], uv=[];
  for (let j=0; j<=DS; j++) {
    const t=j/DS, z=-D/2+t*D;
    const yC = pillarH + (H-pillarH)*Math.sin(Math.PI*t);
    for (let i=0; i<=WS; i++) {
      const s=i/WS;
      pos.push(-W/2+s*W, yC, z);
      uv.push(s, t);
    }
  }
  for (let j=0; j<DS; j++) for (let i=0; i<WS; i++) {
    const a=j*(WS+1)+i, b=a+1, c=a+(WS+1), d=c+1;
    idx.push(a,c,b, b,c,d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',       new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  root.add(new THREE.Mesh(g, matRoof));
}

// Front & back edge trim strips
for (const zSign of [-1,1]) {
  const g = new THREE.BoxGeometry(W, 0.04, 0.07);
  const m = new THREE.Mesh(g, matMetal);
  m.position.set(0, pillarH+0.02, zSign*(D/2-0.035));
  root.add(m);
}

// Curved side ribs and short supports follow the actual roof.
const roofY=z=>pillarH+(H-pillarH)*Math.sin(Math.PI*(z+D/2)/D);
for(const x of [-px,px]) {
  for(let i=0;i<16;i++){const z0=-D/2+i*D/16,z1=z0+D/16;beam(x,roofY(z0),z0,x,roofY(z1),z1,.025);}
  for(const z of [-pz,pz])beam(x,pillarH,z,x,roofY(z),z,.035);
}

// Back partial screen (lower 70% of back wall)
const sH = pillarH*0.70, sY0 = 0.0;
const sg = new THREE.PlaneGeometry(W-0.25, sH, 6, 8);
const sm = new THREE.Mesh(sg, matScreen);
sm.position.set(0, sY0+sH/2, -pz+0.01);
root.add(sm);

// Align bottom to Y=0
root.updateMatrixWorld(true);
const box0 = new THREE.Box3().setFromObject(root);
root.position.y -= box0.min.y;
root.updateMatrixWorld(true);
const finalBox = new THREE.Box3().setFromObject(root);

// Count triangles & materials
let tris = 0;
const mats = new Set();
root.traverse(o => {
  if (!o.isMesh) return;
  const gi = o.geometry.index;
  tris += gi ? gi.count/3 : o.geometry.attributes.position.count/3;
  (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m));
});

// Export GLB
const exporter = new GLTFExporter();
const glb = await new Promise((res, rej) =>
  exporter.parse(scene, res, rej, { binary: true })
);
const buf = Buffer.from(glb);
const sha = createHash('sha256').update(buf).digest('hex');

await writeFile(new URL('./curved_public_shelter.glb', import.meta.url), buf);

const sz = [
  finalBox.max.x-finalBox.min.x,
  finalBox.max.y-finalBox.min.y,
  finalBox.max.z-finalBox.min.z,
];
const manifest = { models: [{
  id: 'curved_public_shelter',
  label: '曲がった屋根の公共シェルター',
  description: '現代的なサイン曲面屋根、4本テーパー支持柱、矩形フレーム横梁、中央縦梁、背面部分スクリーンを持つ公共庇',
  aliases: ['curved shelter','public canopy','bus shelter','庇','シェルター'],
  role: 'prop', category: 'architecture', family: 'shelter',
  path: 'curved_public_shelter.glb',
  size: sz,
  bounds: {
    min: [finalBox.min.x,finalBox.min.y,finalBox.min.z],
    max: [finalBox.max.x,finalBox.max.y,finalBox.max.z],
  },
  triangles: Math.round(tris),
  materials: mats.size,
  sha256: sha,
  scale: 1, frontYaw: 0,
  source: 'Claude Codeによる独自形状制作',
  license: { type: 'project-original', externalAssets: false },
}]};

await writeFile(new URL('./manifest.json', import.meta.url), JSON.stringify(manifest, null, 2));
console.log(`curved_public_shelter: ${Math.round(tris)} tris, ${mats.size} mats, sha256=${sha}`);
