// Reviewed Claude proposal, corrected for unique allocation and shared-data checks.
// Run from workspace root: node tools/register_vegetation_models.mjs
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const root = process.cwd();
const resolve = (...parts) => path.resolve(root, ...parts);
const json = async file => JSON.parse(await readFile(resolve(file), 'utf8'));
const save = async (file, value) => writeFile(resolve(file), JSON.stringify(value, null, 2) + '\n');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const exists = async file => { try { await access(resolve(file)); return true; } catch { return false; } };

const bounded = (file, directory) => {
  const abs = path.resolve(root, file), par = path.resolve(root, directory);
  if (!abs.startsWith(par + path.sep)) throw new Error(`File outside allowed directory: ${file}`);
  return abs;
};

// ---------------------------------------------------------------------------
// 1. Load shared data — MUST be re-read immediately before writing
// ---------------------------------------------------------------------------
const MANIFEST_PATH = 'output/vegetation-intake/manifest.json';
const REGISTRY_PATH = 'src/data/vegetation_registry.json';

const manifest = await json(MANIFEST_PATH);
const manifestBytes = await readFile(resolve(MANIFEST_PATH));
const manifestHash = hash(manifestBytes);

// Validate manifest contract
assert.ok(manifest.source, 'manifest.source missing');
assert.equal(manifest.source.author, 'Quaternius', 'Expected Quaternius author');
assert.equal(manifest.source.license, 'CC0-1.0', 'Expected CC0-1.0');
assert.ok(manifest.source.archiveSha256, 'archiveSha256 missing');
assert.ok(manifest.source.archiveBytes > 0, 'archiveBytes missing');
assert.ok(Array.isArray(manifest.models) && manifest.models.length > 0, 'No models in manifest');

// Validate top-level license entry
assert.ok(manifest.license?.path, 'manifest.license.path missing');
assert.ok(manifest.license?.sha256, 'manifest.license.sha256 missing');
const licenseBytes = await readFile(bounded(manifest.license.path, 'output/vegetation-intake'));
assert.equal(hash(licenseBytes), manifest.license.sha256, 'License file hash mismatch');
assert.match(licenseBytes.toString('utf8'), /CC0|Creative Commons Zero/i, 'License text does not mention CC0');

// ---------------------------------------------------------------------------
// 2. Validate each model entry before touching any shared state
// ---------------------------------------------------------------------------
const ALLOWED_ROLES = new Set(['plant', 'tree']);

const staged = [];
for (const model of manifest.models) {
  // Key format
  assert.match(model.key, /^[a-z0-9_-]+\/[a-zA-Z0-9_._-]+$/, `Invalid key: ${model.key}`);
  // Role
  assert.ok(ALLOWED_ROLES.has(model.role), `Disallowed role "${model.role}" for ${model.key}`);
  // Path stays within intake directory
  const glbAbs = bounded(model.path, 'output/vegetation-intake/models');
  // GLB bytes & hash
  const bytes = await readFile(glbAbs);
  assert.equal(hash(bytes), model.sha256, `GLB hash mismatch: ${model.key}`);
  // GLB magic
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, `Not a valid GLB: ${model.key}`);
  // JSON chunk
  const jsonLen = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLen));
  // All images must be embedded (no external URI)
  const images = gltf.images || [];
  assert.equal(images.length, model.imagesEmbedded, `imagesEmbedded mismatch: ${model.key} (got ${images.length})`);
  assert.ok(images.every(i => i.bufferView !== undefined || (typeof i.uri === 'string' && i.uri.startsWith('data:'))),
    `External image URI in ${model.key}`);
  // All buffers self-contained (no external URI)
  assert.ok((gltf.buffers || []).every(b => !b.uri), `External buffer in ${model.key}`);
  // Geometry measurement
  const scene = await loadGLBGeometry(bytes);
  const measured = measureVisibleModel(scene);
  assert.ok(measured, `measureVisibleModel returned null: ${model.key}`);
  assert.ok(measured.size.every(v => Number.isFinite(v) && v > 0), `Non-finite/zero size: ${model.key}`);
  // factor
  assert.ok(model.factor > 0 && Number.isFinite(model.factor), `Invalid factor: ${model.key}`);
  // Required string fields
  for (const f of ['label', 'description', 'category', 'family', 'sourceFile', 'sourceSha256']) {
    assert.ok(model[f] && typeof model[f] === 'string', `Missing field ${f} in ${model.key}`);
  }
  // aliases / tags arrays
  assert.ok(Array.isArray(model.aliases), `aliases must be array: ${model.key}`);
  assert.ok(Array.isArray(model.tags), `tags must be array: ${model.key}`);
  // Clean up geometry scene
  scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material?.dispose(); } });

  staged.push({ model, bytes, measured });
}

// ---------------------------------------------------------------------------
// 3. Load shared data fresh (verify no concurrent change so far)
// ---------------------------------------------------------------------------
const sharedPaths=['src/data/model_library.json','src/data/model_dimensions.json','src/data/model_calibration.json','src/assets.json',REGISTRY_PATH];
const snapshots=new Map(await Promise.all(sharedPaths.map(async file=>[file,await readFile(resolve(file)).catch(e=>{if(e.code==='ENOENT'&&file===REGISTRY_PATH)return null;throw e;})])));
const parse=file=>snapshots.get(file)?JSON.parse(snapshots.get(file)):{};
const library=parse(sharedPaths[0]),dimensions=parse(sharedPaths[1]),calibration=parse(sharedPaths[2]),assets=parse(sharedPaths[3]),registry=parse(REGISTRY_PATH);
const baseline=Object.fromEntries(sharedPaths.map(file=>[file,parse(file)]));

// ---------------------------------------------------------------------------
// 4. Assign variant numbers (stage only — no writes yet)
// ---------------------------------------------------------------------------
const writes = []; // { intakeKey, role, variant, publicPath, glbDest, bytes, measured, model }
assert.equal(new Set(staged.map(m=>m.model.key)).size,staged.length,'Duplicate intake keys');
const nextVariants = Object.fromEntries(['plant','tree'].map(role=>[role,Math.max(assets.SEMANTIC_PREFABS[role].variants||1,...Object.keys(library).filter(k=>k.startsWith(`${role}/`)).map(k=>Number(k.split('/')[1])),...Object.keys(dimensions).filter(k=>k.startsWith(`/${role}/`)).map(k=>Number(path.basename(k,'.glb'))))]));

for (const { model, bytes, measured } of staged) {
  const prefab = assets.SEMANTIC_PREFABS[model.role];
  assert.ok(prefab?.hasModel, `No model-capable prefab for role: ${model.role}`);

  const previous = registry[model.key];
  if (previous) {
    assert.equal(previous.sha256, model.sha256,
      `Key "${model.key}" already registered with a different hash — use a new key for this revision`);
    assert.equal(previous.role, model.role, `Role mismatch for existing key ${model.key}`);
  }

  const variant = previous?.variant ?? ++nextVariants[model.role];
  const publicPath = `/${model.role}/${variant}.glb`;
  const glbDest = `public/${model.role}/${variant}.glb`;

  if (!previous) {
    assert.equal(dimensions[publicPath], undefined, `Would overwrite existing model number at ${publicPath}`);
    assert.equal(library[`${model.role}/${variant}`], undefined, `Library slot already occupied: ${model.role}/${variant}`);
    assert.equal(await exists(glbDest), false, `Destination file already exists: ${glbDest}`);
  } else {
    assert.equal(hash(await readFile(resolve(glbDest))),model.sha256,'Existing registered bytes changed');
  }

  writes.push({ intakeKey: model.key, role: model.role, variant, publicPath, glbDest, bytes, measured, model });
}

// ---------------------------------------------------------------------------
// 5. Final concurrency guard — re-hash shared JSON right before writing
// ---------------------------------------------------------------------------
const manifestBytesNow = await readFile(resolve(MANIFEST_PATH));
assert.equal(hash(manifestBytesNow), manifestHash,
  'manifest.json changed between read and write — aborting to avoid a race condition');

for(const [file,before] of snapshots) {
  const now=await readFile(resolve(file)).catch(e=>{if(e.code==='ENOENT'&&file===REGISTRY_PATH)return null;throw e;});
  assert.equal(before?hash(before):null,now?hash(now):null,`${file} changed during registration; retry with fresh shared data`);
}

// ---------------------------------------------------------------------------
// 6. Write
// ---------------------------------------------------------------------------
await mkdir('public/licenses/vegetation', { recursive: true });
if(!await exists('output/vegetation-intake/before-registration.json')) await save('output/vegetation-intake/before-registration.json',baseline);
await writeFile(resolve('public/licenses/vegetation/LICENSE.txt'), licenseBytes);
await writeFile(resolve('public/licenses/vegetation/sources.json'), JSON.stringify({
  source: manifest.source,
  license: { path: 'public/licenses/vegetation/LICENSE.txt', sha256: manifest.license.sha256 },
}, null, 2) + '\n');

const registered = [];
for (const { intakeKey, role, variant, publicPath, glbDest, bytes, measured, model } of writes) {
  const key = `${role}/${variant}`;
  const prefab = assets.SEMANTIC_PREFABS[role];

  await mkdir(resolve(`public/${role}`), { recursive: true });
  await writeFile(resolve(glbDest), bytes);

  dimensions[publicPath] = measured;

  // factor stored in calibration is intake factor / prefab.modelScale to avoid double application
  calibration[key] = {
    factor: model.factor / (prefab.modelScale ?? 1),
    note: `${model.label}。${model.description}。元の材質はmaterial=0、color省略で保持。Quaternius CC0 stylized nature pack。`,
  };

  library[key] = {
    label: model.label,
    description: model.description,
    category: model.category,
    family: model.family,
    aliases: model.aliases,
    tags: model.tags,
    source: manifest.source.page,
    sourceFile: model.sourceFile,
    sourceSha256: model.sourceSha256,
    license: manifest.source.license,
    licenseFile: 'licenses/vegetation/LICENSE.txt',
    sha256: model.sha256,
    imagesEmbedded: model.imagesEmbedded,
    bytes: bytes.length,
    nativeMaterials: true,
    intakeKey,
    front: 'unverified',
    pack:'quaternius-stylized-nature',
    file:path.basename(model.sourceFile,'.gltf'),
    placementForm:model.placementForm,
    triangles:model.triangles,
  };

  prefab.variants = Math.max(prefab.variants || 1, variant);
  registry[intakeKey] = { role, variant, sha256: model.sha256 };

  registered.push({
    key,
    intakeKey,
    label: model.label,
    size: measured.size.map(v => +(v * model.factor).toFixed(3)),
    sha256: model.sha256,
  });
}

// ---------------------------------------------------------------------------
// 7. Save shared JSON (library, dimensions, calibration, assets, registry)
// ---------------------------------------------------------------------------
await save('src/data/model_library.json', library);
await save('src/data/model_dimensions.json', dimensions);
await save('src/data/model_calibration.json', calibration);
await save('src/assets.json', assets);
await save(REGISTRY_PATH, registry);
await save('output/vegetation-intake/registered.json', { models: registered });

console.log(JSON.stringify({
  registered: registered.length,
  totalLibrary: Object.keys(library).length,
  plantVariants: assets.SEMANTIC_PREFABS.plant.variants,
  treeVariants: assets.SEMANTIC_PREFABS.tree.variants,
  models: registered.map(r => ({ key: r.key, intakeKey: r.intakeKey, size: r.size })),
}));
