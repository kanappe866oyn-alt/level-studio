// Append the reviewed, locally authored models built by build_original_models.mjs to the
// catalogue as new prop variants. Existing variant numbers never change; a model that is
// already registered must keep its bytes unless --revise is passed.
import assert from 'node:assert/strict';
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const root = 'output/original-models', read = async p => JSON.parse(await readFile(p, 'utf8')), save = (p, v) => writeFile(p, JSON.stringify(v, null, 2) + '\n');
const manifest = await read(`${root}/manifest.json`), library = await read('src/data/model_library.json'), dimensions = await read('src/data/model_dimensions.json');
const calibration = await read('src/data/model_calibration.json'), assets = await read('src/assets.json'), registry = await read('src/data/model_author_registry.json'), orientation = await read('src/data/model_orientation.json');
const revise = process.argv.includes('--revise');
const staged = [];
for (const m of manifest.models) {
  const bytes = await readFile(`${root}/${m.id}.glb`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), m.sha256, `${m.id}: manifest hash differs from the file`);
  const scene = await loadGLBGeometry(bytes), measured = measureVisibleModel(scene);
  assert.ok(measured); assert.deepEqual(measured.size, m.size);
  scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(v => v.dispose()); } });
  if (registry[m.id] && !revise) assert.equal(registry[m.id].sha256, m.sha256, `${m.id}: registered bytes differ; review the revision explicitly with --revise`);
  staged.push({ m, bytes, measured });
}
await mkdir('public/licenses/original-models', { recursive: true });
const registered = [], fmt = v => v.toFixed(1).replace(/\.0$/, '');
for (const { m, bytes, measured } of staged) {
  const role = m.role || 'prop', prefab = assets.SEMANTIC_PREFABS[role], variant = registry[m.id]?.variant ?? prefab.variants + 1, key = `${role}/${variant}`, path = `/${key}.glb`;
  if (!registry[m.id]) assert.ok(!library[key] && !dimensions[path], `${key} is already taken`);
  const [w, h, d] = m.size, sizeText = `実寸は幅${fmt(w)}m・高さ${fmt(h)}m・奥行${fmt(d)}m`;
  await mkdir(`public/${role}`, { recursive: true }); await writeFile(`public${path}`, bytes); dimensions[path] = measured;
  calibration[key] = { factor: 1 / (prefab.modelScale ?? 1), note: `${m.label}。${m.description}${sizeText}。元の複数材質はmaterial=0、surfaceなし、color省略で保持。歩行衝突は外接箱による近似で、屋根や庇の下へは入れない。` };
  library[key] = {
    label: m.label, description: `${m.description}${sizeText}。`, aliases: m.aliases, category: m.category, family: m.family, pack: m.pack, file: m.id,
    source: manifest.source, license: 'project-original', licenseFile: 'licenses/original-models/provenance.json', externalAssets: false, sha256: m.sha256, bytes: bytes.length,
    nativeMaterials: true, authoredKey: m.id, front: 'unverified', tags: m.tags, ...(role === 'building' ? { interiorWalkable: false } : {}),
  };
  if (!prefab.hasModel) throw Error(`${role} has no model support`);
  if (/(?:正面|客側|前方|座る向き|鍵盤側|長さ方向)は\+Z/.test(m.description)) orientation[key] = { frontYaw: 0, evidence: `${m.id}を作る形状コードで正面（または客側・前方）をローカル+Zに置いた。`, ...(m.approach ? { approach: true } : {}), ...(m.pair ? { pair: true } : {}) };
  prefab.variants = Math.max(prefab.variants, variant);
  const previous = registry[m.id];
  registry[m.id] = { role, variant, sha256: m.sha256, ...(previous?.sha256 && previous.sha256 !== m.sha256 ? { previousHashes: [...(previous.previousHashes || []), previous.sha256] } : previous?.previousHashes ? { previousHashes: previous.previousHashes } : {}) };
  registered.push({ id: m.id, key, label: m.label, pack: m.pack, size: m.size, triangles: m.triangles, sha256: m.sha256 });
}
await save('public/licenses/original-models/provenance.json', { source: manifest.source, externalAssets: false, license: 'project-original', note: '本プロジェクト内の形状コード（assets/original-models）から生成した独自制作。外部素材なし。CC0等の配布ライセンスを自動付与しない。', models: registered });
await save('src/data/model_library.json', library); await save('src/data/model_dimensions.json', dimensions); await save('src/data/model_calibration.json', calibration);
await save('src/assets.json', assets); await save('src/data/model_author_registry.json', registry); await save('src/data/model_orientation.json', orientation);
await copyFile(`${root}/manifest.json`, 'assets/original-models/manifest.json'); await save(`${root}/registered.json`, { models: registered });
console.log(JSON.stringify({ registered: registered.map(({ key, label, size }) => ({ key, label, size: size.map(v => +v.toFixed(2)) })) }));
