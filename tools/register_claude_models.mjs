// Register reviewed and accepted original models without replacing earlier IDs.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const json = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const work = 'output/claude-model-expansion';
const manifest = await json(`${work}/manifest.json`), check = await json(`${work}/geometry-check.json`), review = await json(`${work}/code-review.json`);
assert.equal(check.geometryChecksPassed, true); assert.equal(review.approved, true);
const generator = await readFile(`${work}/claude-generated.mjs`);
assert.equal(createHash('sha256').update(generator).digest('hex'), review.sha256);
const library = await json('src/data/model_library.json'), dimensions = await json('src/data/model_dimensions.json');
const calibration = await json('src/data/model_calibration.json'), assets = await json('src/assets.json');
let registry = {};
try { registry = await json('src/data/model_author_registry.json'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const expected = ['timber_market_stall', 'stone_courtyard_fountain', 'curved_public_shelter'];
assert.deepEqual(manifest.models.map(m => m.id).sort(), [...expected].sort());
const staged = [];
for (const model of manifest.models) {
  assert.equal(model.path, `${model.id}.glb`); assert.equal(model.role, 'prop'); assert.equal(model.scale, 1);
  assert.equal(model.license.type, 'project-original'); assert.equal(model.license.externalAssets, false);
  const bytes = await readFile(`${work}/${model.path}`), sha256 = createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha256, model.sha256); assert.equal(check.reports.find(m => m.id === model.id)?.sha256, sha256);
  const previous = registry[model.id];
  if (previous && previous.sha256 !== sha256) {
    const revision = review.parts?.find(part => part.id === model.id);
    assert.ok(process.argv.includes('--revise-reviewed') && revision?.previousModelSha256 === previous.sha256,
      'Changing a model requires an explicitly reviewed revision of its current bytes');
    assert.equal(library[`prop/${previous.variant}`]?.authoredKey, model.id);
  }
  const scene = await loadGLBGeometry(bytes), measured = measureVisibleModel(scene);
  measured.size.forEach((v, axis) => assert.ok(Math.abs(v - model.size[axis]) < 1e-5));
  scene.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material.dispose(); } });
  staged.push({ model, bytes, sha256, measured });
}
// All input checks finish before any existing catalogue is changed.
await mkdir('public/licenses/claude-originals', { recursive: true });
await mkdir('assets/claude-originals', { recursive: true });
const registered = [];
for (const { model, bytes, sha256, measured } of staged) {
  const previous = registry[model.id], variant = previous?.variant ?? assets.SEMANTIC_PREFABS.prop.variants + 1;
  const key = `prop/${variant}`, path = `/${key}.glb`;
  if (!previous) { assert.equal(library[key], undefined); assert.equal(dimensions[path], undefined); }
  await writeFile(`public${path}`, bytes);
  dimensions[path] = measured;
  calibration[key] = { factor: 1 / (assets.SEMANTIC_PREFABS.prop.modelScale ?? 1), note: `${model.label}。${model.description}。元の複数材質はmaterial=0、surfaceなし、color省略で保持。歩行衝突は全体の外接箱による近似で、庇の下・屋台の内部への通行は保証しない。` };
  library[key] = { label: model.label, description: model.description, aliases: model.aliases, category: model.category,
    family: model.family, pack: 'claude-originals', file: model.id, source: 'Claude Codeによる独自形状制作、Codexによる受入修正',
    license: 'project-original', licenseFile: 'licenses/claude-originals/provenance.json', externalAssets: false,
    sha256, bytes: bytes.length, nativeMaterials: true, authoredKey: model.id, front: 'unverified',
    tags: model.id === 'timber_market_stall' ? ['屋台', '市場', '商店', '村', 'イベント', '公園'] : model.id === 'stone_courtyard_fountain' ? ['噴水', '広場', '中庭', '庭園', '公園'] : ['庇', '待合', '散策路', '公園', '休憩', '現代'] };
  assets.SEMANTIC_PREFABS.prop.variants = Math.max(assets.SEMANTIC_PREFABS.prop.variants, variant);
  registry[model.id] = { role: 'prop', variant, sha256,
    ...(previous?.sha256 && previous.sha256 !== sha256 ? { previousHashes: [...(previous.previousHashes || []), previous.sha256] } : previous?.previousHashes ? { previousHashes: previous.previousHashes } : {}) };
  registered.push({ id: model.id, key, label: model.label, size: measured.size });
}
for (const file of ['claude-generated.mjs', 'manifest.json', 'claude-notes.txt', 'code-review.json', 'geometry-check.json']) await copyFile(`${work}/${file}`, `assets/claude-originals/${file}`);
if (review.parts) for (const { id } of review.parts) {
  assert.ok(expected.includes(id));
  const directory = `assets/claude-originals/parts/${id}`;
  await mkdir(directory, { recursive: true });
  for (const file of ['claude-generated.mjs', 'claude-response-original.mjs', 'claude-notes.txt', 'code-review.json']) await copyFile(`${work}/parts/${id}/${file}`, `${directory}/${file}`);
}
await save('public/licenses/claude-originals/provenance.json', { source: 'Claude Codeによる独自形状制作、Codexによる受入修正', externalAssets: false,
  license: 'project-original', note: '外部素材を使わない本プロジェクト向けの独自制作という出自区分。CC0等の配布ライセンスを自動付与しない。',
  models: registered.map(m => ({ ...m, sha256: registry[m.id].sha256 })) });
await save('src/data/model_library.json', library); await save('src/data/model_dimensions.json', dimensions);
await save('src/data/model_calibration.json', calibration); await save('src/assets.json', assets);
await save('src/data/model_author_registry.json', registry); await save(`${work}/registered.json`, { models: registered });
console.log(JSON.stringify({ registered: registered.length, totalLibrary: Object.keys(library).length, models: registered }));
