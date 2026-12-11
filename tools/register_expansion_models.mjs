// Append checked intake models without renumbering or replacing saved assets.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const root = process.cwd();
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const optionalJSON = async file => { try { return await json(file); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } };
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const bounded = (file, directory) => {
  const absolute = path.resolve(root, file), parent = path.resolve(root, directory);
  if (!absolute.startsWith(parent + path.sep)) throw new Error('File outside expected model directory');
  return absolute;
};
const manifests = ['output/model-expansion-intake/manifest.json', 'output/model-expansion-intake/manifest-space.json'];
const library = await json('src/data/model_library.json'), dimensions = await json('src/data/model_dimensions.json');
const calibration = await json('src/data/model_calibration.json'), assets = await json('src/assets.json');
const registry = await optionalJSON('src/data/model_expansion_registry.json'), sources = {}, added = [];
const familyTags = {
  'broadleaf-tree': ['自然', '森', '森林', '林', '公園', '庭'],
  'conifer-tree': ['自然', '森', '森林', '林', '高原'], 'palm-tree': ['自然', '南国', '海辺', '公園'],
  bush: ['自然', '庭', '庭園', '公園', '植栽'], flower: ['庭', '庭園', '花壇', '公園', '花'],
  grass: ['自然', '草地', '草原', '庭', '公園'], crop: ['畑', '農場', '田園', '麦畑'], cactus: ['自然', '砂漠', '乾燥地'],
  house: ['住宅街', '街', '町', '集落', '郊外', '村'],
  tent: ['キャンプ', '野営', '屋外', '自然'], 'campfire-ring': ['キャンプ', '野営', '屋外'], 'log-stack': ['キャンプ', '野営', '薪置き場'],
  sign: ['公園', '案内', '散策路', '庭'], 'stone-column': ['遺跡', '庭園', '広場'], sculpture: ['公園', '庭園', '広場', '展示'],
  canoe: ['湖畔', '川辺', 'キャンプ', '水辺'], fence: ['庭', '公園', '住宅街'], planter: ['庭', '公園', '住宅街'], rock: ['自然', '岩場', '山'],
};
await mkdir('public/licenses/model-expansion', { recursive: true });
for (const file of manifests) {
  const manifest = await json(file);
  for (const [pack, source] of Object.entries(manifest.sources)) {
    assert.equal(source.license, 'CC0-1.0'); assert.equal(source.officialPageIdentifiedCC0, true);
    const license = manifest.licenses[pack], bytes = await readFile(bounded(license.path, 'output/model-expansion-intake/licenses'));
    assert.equal(hash(bytes), license.sha256); assert.match(bytes.toString('utf8'), /CC0|Creative Commons Zero/);
    await writeFile(`public/licenses/model-expansion/${pack}.txt`, bytes); sources[pack] = source;
  }
  for (const model of manifest.models) {
    const role = model.recommendedRole, prefab = assets.SEMANTIC_PREFABS[role];
    assert.ok(prefab?.hasModel && /^[a-z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(model.key));
    const bytes = await readFile(bounded(model.path, 'output/model-expansion-intake/models'));
    assert.equal(hash(bytes), model.sha256);
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    assert.ok((gltf.images || []).every(i => i.bufferView !== undefined || i.uri?.startsWith('data:')));
    assert.ok((gltf.buffers || []).every(b => !b.uri));
    const scene = await loadGLBGeometry(bytes), measured = measureVisibleModel(scene);
    assert.ok(measured && model.factor > 0 && Number.isFinite(model.factor));
    assert.ok(measured.size.every((v, i) => Math.abs(v - model.sourceBounds.size[i]) < 1e-5));
    const previous = registry[model.key];
    if (previous) assert.equal(previous.sha256, model.sha256, 'Changing registered bytes requires a new intake key');
    const variant = previous?.variant ?? (prefab.variants || 1) + 1;
    assert.ok(!previous || previous.role === role);
    const key = `${role}/${variant}`, publicPath = `/${key}.glb`;
    if (!previous) assert.equal(dimensions[publicPath], undefined, 'Never replace an existing model number');
    await mkdir(`public/${role}`, { recursive: true });
    await copyFile(bounded(model.path, 'output/model-expansion-intake/models'), bounded(`public${publicPath}`, `public/${role}`));
    dimensions[publicPath] = measured;
    // Building's existing 1.6 multiplier is already separate from calibration.
    calibration[key] = { factor: model.factor / (prefab.modelScale ?? 1), note: `${model.label}。${model.description}。元の材質はmaterial=0、color省略で保持。${model.note || ''}${role === 'building' ? ' 入口方向未確認。内部は通行不可。' : ''}` };
    library[key] = { label: model.label, description: model.description, category: model.category, family: model.family,
      aliases: model.aliases, pack: model.pack, file: model.file, source: model.source, license: model.license,
      licenseFile: `licenses/model-expansion/${model.pack}.txt`, sha256: model.sha256, sourceSha256: model.sourceSha256,
      imagesEmbedded: model.imagesEmbedded, bytes: bytes.length, nativeMaterials: true, intakeKey: model.key,
      tags: [...new Set([...(familyTags[model.family] || []), ...(model.pack === 'space' ? ['SF', '宇宙', '基地', '観測', '近未来'] : [])])],
      front: model.front, ...(role === 'building' ? { interiorWalkable: false } : {}) };
    prefab.variants = Math.max(prefab.variants || 1, variant);
    registry[model.key] = { role, variant, sha256: model.sha256 };
    scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material?.dispose(); } });
    added.push({ key, label: model.label, size: measured.size.map(v => +(v * model.factor).toFixed(3)) });
  }
}
await save('src/data/model_library.json', library); await save('src/data/model_dimensions.json', dimensions);
await save('src/data/model_calibration.json', calibration); await save('src/assets.json', assets);
await save('src/data/model_expansion_registry.json', registry); await save('public/licenses/model-expansion/sources.json', sources);
await save('output/model-expansion-intake/registered.json', { models: added });
console.log(JSON.stringify({ registered: added.length, totalLibrary: Object.keys(library).length, limits: Object.fromEntries(['prop', 'tree', 'plant', 'rock', 'building', 'vehicle'].map(role => [role, assets.SEMANTIC_PREFABS[role].variants])) }));
