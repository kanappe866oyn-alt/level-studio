// Build the project's own authored models (assets/original-models/*.mjs) into GLB files.
// Nothing is fetched; the geometry comes only from the shape code in this workspace.
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { measureVisibleModel } from '../src/core/modelSizing.js';
import { finish } from '../assets/original-models/lib.mjs';
import { SHRINE_MODELS } from '../assets/original-models/shrine.mjs';
import { SCENE_MODELS } from '../assets/original-models/scenes.mjs';
import { TOWN_MODELS } from '../assets/original-models/town.mjs';
import { WORLD1_MODELS } from '../assets/original-models/world1.mjs';
import { WORLD2_MODELS } from '../assets/original-models/world2.mjs';
import { WORLD3_MODELS } from '../assets/original-models/world3.mjs';
import { WORLD4_MODELS } from '../assets/original-models/world4.mjs';
import { WORLD5_MODELS } from '../assets/original-models/world5.mjs';
import { WORLD6_MODELS } from '../assets/original-models/world6.mjs';
import { WORLD7_MODELS } from '../assets/original-models/world7.mjs';
import { WORLD8_MODELS } from '../assets/original-models/world8.mjs';
import { WORLD9_MODELS } from '../assets/original-models/world9.mjs';
import { WORLD10_MODELS } from '../assets/original-models/world10.mjs';

if (!globalThis.FileReader) globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); }
};

export const PACKS = [
  { pack: 'shrine-set', title: '神社セット', models: SHRINE_MODELS },
  { pack: 'scene-set', title: '実験室・店・展示のセット', models: SCENE_MODELS },
  { pack: 'town-set', title: '街・港・野営・室内のセット', models: TOWN_MODELS },
  { pack: 'world-set-1', title: '町家・桜・バス・バリア・風車の試作バッチ', models: WORLD1_MODELS },
  { pack: 'world-set-2', title: '建物・木・岩のセット', models: WORLD2_MODELS },
  { pack: 'world-set-3', title: '乗り物・遮蔽物・ランドマークのセット', models: WORLD3_MODELS },
  { pack: 'world-set-4', title: '城・高層ビル・植物・崖・乗り物・観覧車のセット', models: WORLD4_MODELS },
  { pack: 'world-set-5', title: '工場・発電所・木・花畑・崖・乗り物・遮蔽物・ランドマークのセット', models: WORLD5_MODELS },
  { pack: 'world-set-6', title: '台所・店・工房・病院・学校・農具・楽器・祭り・ファンタジー・SF・屋外設備・掲示物のセット', models: WORLD6_MODELS },
  { pack: 'world-set-7', title: '高台・植物・建物・遮蔽物・崖と岩・木・小道具のセット', models: WORLD7_MODELS },
  { pack: 'world-set-8', title: '楽器・厨房・工房・病院・学校・店・農具・祭り・ファンタジー・SF・屋外設備・照明・建物・植物・岩・遮蔽物のセット', models: WORLD8_MODELS },
  { pack: 'world-set-9', title: '自転車修理店・魚市場の設備のセット', models: WORLD9_MODELS },
  { pack: 'world-set-10', title: '本屋の設備のセット', models: WORLD10_MODELS },
];

const root = 'output/original-models';
await mkdir(root, { recursive: true });
const manifest = { source: 'Claude Codeによる独自形状制作（本プロジェクト内のコードから生成）', externalAssets: false, license: 'project-original', models: [] };
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
for (const { pack, models } of PACKS) for (const spec of models) {
  const model = spec.build();
  if (only.length && !only.includes(model.id)) continue;
  const group = finish(model);
  const glb = Buffer.from(await new GLTFExporter().parseAsync(group, { binary: true }));
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  assert.ok(!json.images?.length && !json.buffers.some(b => b.uri), `${model.id}: external data`);
  const loaded = (await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')).scene;
  const measured = measureVisibleModel(loaded);
  assert.ok(measured && measured.size.every(v => Number.isFinite(v) && v > .05), `${model.id}: bad bounds`);
  assert.ok(Math.abs(measured.minY) < 1e-5 && Math.abs(measured.center[0]) < 1e-5 && Math.abs(measured.center[2]) < 1e-5, `${model.id}: origin is not bottom centre`);
  let triangles = 0, meshes = 0;
  loaded.traverse(o => {
    if (!o.isMesh) return; meshes++;
    for (const a of Object.values(o.geometry.attributes)) assert.ok(a.array.every(Number.isFinite), `${model.id}: non-finite value`);
    triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3;
  });
  assert.ok(triangles < 30000 && glb.length < 1.5e6, `${model.id}: too heavy (${triangles} triangles, ${glb.length} bytes)`);
  const sha256 = createHash('sha256').update(glb).digest('hex');
  await writeFile(`${root}/${model.id}.glb`, glb);
  const { build, ...meta } = spec;
  manifest.models.push({ id: model.id, pack, role: 'prop', ...meta, size: measured.size, measured, triangles, meshes, materials: Object.keys(model.materials).length, bytes: glb.length, sha256 });
  console.log(model.id.padEnd(26), measured.size.map(v => v.toFixed(2)).join(' x '), `${triangles} tris`, `${glb.length} bytes`);
}
if (!only.length) await writeFile(`${root}/manifest.json`, JSON.stringify(manifest, null, 2));
