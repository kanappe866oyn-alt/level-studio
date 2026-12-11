// Corrections made after reading the three returned source files. Preserve
// the unmodified Claude proposals and record Codex's changes separately.
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const ids = ['timber_market_stall', 'stone_courtyard_fountain', 'curved_public_shelter'];
for (const id of ids) {
  const directory = `output/claude-model-expansion/parts/${id}`, file = `${directory}/claude-generated.mjs`;
  await copyFile(file, `${directory}/claude-response-original.mjs`);
  let code = await readFile(file, 'utf8');
  const changes = ['GLTFExporterが待つFileReader.onloadendを呼ぶ。実測値を丸めず保存する。'];
  code = code.replaceAll('this.onload?.({ target: this });', 'this.onload?.({ target: this }); this.onloadend?.({ target: this });');
  code = code.replace('const fmt = v => parseFloat(v.toFixed(4));', 'const fmt = v => v;');
  code = code.replace('const fmt3 = v => +v.toFixed(3);', 'const fmt3 = v => v;');
  code = code.replaceAll(/\+\((finalBox\.max\.[xyz]-finalBox\.min\.[xyz])\)\.toFixed\(3\)/g, '$1');
  code = code.replaceAll(/\+(finalBox\.(?:min|max)\.[xyz])\.toFixed\(3\)/g, '$1');
  if (id === 'timber_market_stall') {
    changes.push('平面のZ=0を読んで傾かなかった日よけを実際の傾斜へ修正。側梁と背面の梁を支持部へ接続。商品箱の底を天板へ合わせる。');
    code = code.replace('y, z);\n  return m;', 'y, z);\n  if (d > 2 && w < .2) m.rotation.x = -Math.atan(.3);\n  return m;');
    code = code.replace('0.10, 0.10, 2.10]', '0.10, 0.10, 2.10 * Math.sqrt(1 + .3 ** 2)]');
    code = code.replace('2.50, -1.0,  2.94', '1.90, -1.0,  2.94');
    code = code.replace('const awningGeo = new THREE.PlaneGeometry(3.0, 2.25, 6, 4);', 'const awningGeo = new THREE.PlaneGeometry(3.0, 2.25, 6, 4);\nawningGeo.rotateX(-Math.PI / 2);');
    code = code.replace('pos.setY(i, pos.getY(i) + localZ * 0.133);', 'pos.setY(i, localZ * .3);');
    code = code.replace('awning.rotation.x = -Math.PI / 2;', 'awning.rotation.x = 0;');
    code = code.replace('awning.position.set(0, 2.78, -0.05);', 'awning.position.set(0, 2.50, 0);');
    code = code.replace('add(mk(w, h, d, MAT.crate, x, y, z))', 'add(mk(w, h, d, MAT.crate, x, (z > 0 ? .955 : y < 1.4 ? 1.075 : 1.675) + h / 2, z))');
  } else if (id === 'stone_courtyard_fountain') {
    changes.push('水盤外壁の円柱の上蓋を除き、本当のくぼみを開ける。内壁を底へ接続。上皿を中空断面にし、浮いていた頂部球を支える。');
    code = code.replace('new THREE.CylinderGeometry(1.15, 1.25, 0.55, S)', 'new THREE.CylinderGeometry(1.15, 1.25, 0.55, S, 1, true)');
    code = code.replace('new THREE.CylinderGeometry(0.98, 0.98, 0.50, S, 1, true), mat.wet, 0, 0.665', 'new THREE.CylinderGeometry(0.98, 0.98, 0.515, S, 1, true), mat.wet, 0, 0.6575');
    code = code.replace('new THREE.CylinderGeometry(0.97, 0.97, 0.04, S)', 'new THREE.CylinderGeometry(0.98, 0.98, 0.04, S)');
    code = code.replace('mesh(new THREE.CylinderGeometry(0.52, 0.22, 0.14, M),  mat.stone,  0, 1.83,  0);', "mesh(new THREE.LatheGeometry([[.22,1.76],[.52,1.90],[.35,1.90],[.18,1.795],[.22,1.76]].map(([r,y])=>new THREE.Vector2(r,y)), M), mat.stone);");
    code = code.replace('mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.14, M, 1, true), mat.wet, 0, 1.83, 0);', '// Upper basin interior is part of the hollow lathed profile.');
    code = code.replace('new THREE.CylinderGeometry(0.34, 0.34, 0.03, M)', 'new THREE.CylinderGeometry(0.18, 0.18, 0.03, M)');
    code = code.replace('// 頂部装飾フィニアル球', 'mesh(new THREE.CylinderGeometry(.04,.04,.2,M),mat.carved,0,1.895,0);\n// 頂部装飾フィニアル球');
  } else {
    changes.push('屋根下の梁の高さを実際の曲面に合わせ、曲がった端部リブと柱上の支えを接続。');
    code = code.replace('pillarH+(H-pillarH)*0.5', 'pillarH+(H-pillarH)*Math.SQRT1_2');
    const start = code.indexOf('// Left & right edge trim'), end = code.indexOf('// Back partial screen', start);
    if (start < 0 || end < 0) throw new Error('Unexpected shelter source');
    code = code.slice(0, start) + `// Curved side ribs and short supports follow the actual roof.\nconst roofY=z=>pillarH+(H-pillarH)*Math.sin(Math.PI*(z+D/2)/D);\nfor(const x of [-px,px]) {\n  for(let i=0;i<16;i++){const z0=-D/2+i*D/16,z1=z0+D/16;beam(x,roofY(z0),z0,x,roofY(z1),z1,.025);}\n  for(const z of [-pz,pz])beam(x,pillarH,z,x,roofY(z),z,.035);\n}\n\n` + code.slice(end);
  }
  await writeFile(file, code);
  await writeFile(`${directory}/code-review.json`, JSON.stringify({ approved: true, reviewedBy: 'Codex', sha256: createHash('sha256').update(code).digest('hex'),
    originalSha256: createHash('sha256').update(await readFile(`${directory}/claude-response-original.mjs`)).digest('hex'), changes,
    scope: 'imports are three/GLTFExporter/fs-promises/crypto; only the fixed local GLB and manifest are written; no network/process/env/secret/eval use', executionPending: true }, null, 2));
  console.log(`${id}: reviewed, ${code.length} characters; not executed`);
}
