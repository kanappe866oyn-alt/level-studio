// Append the second set of project-original props (street lamp, market goods, well) after the earlier IDs.
// Run after `CLAUDE_BATCH=batch2 node tools/check_claude_models.mjs`. Existing IDs and files are never changed.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const json = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const work = 'output/claude-model-expansion/batch2';
const manifest = await json(`${work}/manifest.json`), check = await json(`${work}/geometry-check.json`);
assert.equal(check.geometryChecksPassed, true);
const library = await json('src/data/model_library.json'), dimensions = await json('src/data/model_dimensions.json');
const calibration = await json('src/data/model_calibration.json'), assets = await json('src/assets.json'), registry = await json('src/data/model_author_registry.json');
const provenance = await json('public/licenses/claude-originals/provenance.json');
const expected = ['iron_street_lamp', 'market_barrel_crate_stack', 'stone_wishing_well'];
assert.deepEqual(manifest.models.map(m => m.id), expected);
const notes = {
  iron_street_lamp: '灯具は発光材質の外観で、光源は持たない。台座は小さく、歩行衝突は全体の外接箱による近似。',
  market_barrel_crate_stack: '樽・木箱・麻袋を1つの荷として扱う。外接箱による衝突の近似で、荷の間は通れない。',
  stone_wishing_well: '井筒の内側は実際にくぼみ、底に水面がある。外接箱による衝突の近似で、屋根の下へは入れない。',
};
const staged = [];
for (const model of manifest.models) {
  assert.equal(model.role, 'prop'); assert.equal(model.scale, 1); assert.equal(model.license.type, 'project-original'); assert.equal(model.license.externalAssets, false);
  const bytes = await readFile(`${work}/${model.path}`), sha256 = createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha256, model.sha256); assert.equal(check.reports.find(m => m.id === model.id)?.sha256, sha256);
  const scene = await loadGLBGeometry(bytes), measured = measureVisibleModel(scene);
  measured.size.forEach((v, axis) => assert.ok(Math.abs(v - model.size[axis]) < 1e-5));
  scene.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material.dispose(); } });
  const previous = registry[model.id];
  if (previous) assert.equal(previous.sha256, sha256, 'Already registered with different bytes; revise explicitly');
  staged.push({ model, bytes, sha256, measured });
}
await mkdir('assets/claude-originals/batch2', { recursive: true });
const registered = [];
for (const { model, bytes, sha256, measured } of staged) {
  const previous = registry[model.id], variant = previous?.variant ?? assets.SEMANTIC_PREFABS.prop.variants + 1;
  const key = `prop/${variant}`, path = `/${key}.glb`;
  if (!previous) { assert.equal(library[key], undefined); assert.equal(dimensions[path], undefined); }
  await writeFile(`public${path}`, bytes);
  dimensions[path] = measured;
  calibration[key] = { factor: 1 / (assets.SEMANTIC_PREFABS.prop.modelScale ?? 1), note: `${model.label}。${model.description}。元の複数材質はmaterial=0、surfaceなし、color省略で保持。${notes[model.id]}` };
  library[key] = { label: model.label, description: model.description, aliases: model.aliases, category: model.category, family: model.family,
    pack: 'claude-originals', file: model.id, source: 'Claude Codeセッションでの独自形状制作', license: 'project-original',
    licenseFile: 'licenses/claude-originals/provenance.json', externalAssets: false, sha256, bytes: bytes.length, nativeMaterials: true,
    authoredKey: model.id, front: 'unverified', tags: model.tags };
  assets.SEMANTIC_PREFABS.prop.variants = Math.max(assets.SEMANTIC_PREFABS.prop.variants, variant);
  registry[model.id] = { role: 'prop', variant, sha256 };
  registered.push({ id: model.id, key, label: model.label, size: measured.size, sha256 });
}
for (const file of ['manifest.json', 'geometry-check.json']) await copyFile(`${work}/${file}`, `assets/claude-originals/batch2/${file}`);
provenance.models = [...provenance.models.filter(m => !expected.includes(m.id)), ...registered];
await save('public/licenses/claude-originals/provenance.json', provenance);
await save('src/data/model_library.json', library); await save('src/data/model_dimensions.json', dimensions);
await save('src/data/model_calibration.json', calibration); await save('src/assets.json', assets);
await save('src/data/model_author_registry.json', registry); await save(`${work}/registered.json`, { models: registered });
console.log(JSON.stringify({ registered: registered.length, totalLibrary: Object.keys(library).length, models: registered.map(m => ({ id: m.id, key: m.key })) }));
