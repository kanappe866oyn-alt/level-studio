// Reviewed vegetation audit, including original geometry/PNG byte comparisons.
// Run from workspace root: node tools/check_vegetation_models.mjs
// Never modifies any file. Exits non-zero on any failure.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { unzipSync } from 'three/addons/libs/fflate.module.js';

const root = process.cwd();
const resolve = (...parts) => path.resolve(root, ...parts);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const close = (actual, wanted, label) =>
  assert.ok(Math.abs(actual - wanted) < 1e-5, `${label}: got ${actual}, expected ${wanted}`);
const jsonChunk = bytes => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));

// ---------------------------------------------------------------------------
// Load registrations
// ---------------------------------------------------------------------------
const REGISTRY_PATH = 'src/data/vegetation_registry.json';
let registry;
try {
  registry = JSON.parse(await readFile(resolve(REGISTRY_PATH), 'utf8'));
} catch (e) {
  if (e.code === 'ENOENT') { console.error('vegetation_registry.json not found — run register-proposal.mjs first'); process.exit(1); }
  throw e;
}

const manifest = JSON.parse(await readFile(resolve('output/vegetation-intake/manifest.json'), 'utf8'));
const registeredResult = JSON.parse(await readFile(resolve('output/vegetation-intake/registered.json'), 'utf8'));

// ---------------------------------------------------------------------------
// 1. Manifest integrity
// ---------------------------------------------------------------------------
assert.equal(manifest.source.author, 'Quaternius');
assert.equal(manifest.source.license, 'CC0-1.0');
assert.ok(manifest.source.archiveSha256);
const archive=await readFile(resolve('output/vegetation-intake/standard.zip'));
assert.equal(hash(archive),manifest.source.archiveSha256);
assert.equal(archive.length,manifest.source.archiveBytes);
const originals=unzipSync(archive,{filter:e=>/^glTF\/|^License_Standard\.txt$/.test(e.name)});

const licenseBytes = await readFile(resolve(manifest.license.path));
assert.equal(hash(licenseBytes), manifest.license.sha256, 'License file hash mismatch');
assert.match(licenseBytes.toString('utf8'), /CC0|Creative Commons Zero/i, 'License text does not contain CC0');
assert.deepEqual(licenseBytes,Buffer.from(originals['License_Standard.txt']));
console.log('  [OK] manifest + license integrity');

// ---------------------------------------------------------------------------
// 2. Public license copy
// ---------------------------------------------------------------------------
const pubLicense = await readFile(resolve('public/licenses/vegetation/LICENSE.txt'));
assert.deepEqual(pubLicense, licenseBytes, 'public/licenses/vegetation/LICENSE.txt does not match intake license');
const pubSources = JSON.parse(await readFile(resolve('public/licenses/vegetation/sources.json'), 'utf8'));
assert.equal(pubSources.source.author, 'Quaternius');
assert.equal(pubSources.source.license, 'CC0-1.0');
console.log('  [OK] public license copy');

// ---------------------------------------------------------------------------
// 3. Registry consistency checks
// ---------------------------------------------------------------------------
const registryKeys = Object.keys(registry);
assert.equal(registryKeys.length, manifest.models.length,
  `Registry has ${registryKeys.length} entries but manifest has ${manifest.models.length} models`);

// No duplicate variant numbers within a role
const variantsByRole = {};
for (const [key, entry] of Object.entries(registry)) {
  variantsByRole[entry.role] ??= new Set();
  assert.ok(!variantsByRole[entry.role].has(entry.variant),
    `Duplicate variant ${entry.variant} for role ${entry.role} (key: ${key})`);
  variantsByRole[entry.role].add(entry.variant);
}
console.log('  [OK] registry: no duplicate variant numbers');

// ---------------------------------------------------------------------------
// 4. Per-model checks
// ---------------------------------------------------------------------------
const library = JSON.parse(await readFile(resolve('src/data/model_library.json'), 'utf8'));
const dimensions = JSON.parse(await readFile(resolve('src/data/model_dimensions.json'), 'utf8'));
const assets = JSON.parse(await readFile(resolve('src/assets.json'), 'utf8'));

for (const model of manifest.models) {
  const entry = registry[model.key];
  assert.ok(entry, `Model ${model.key} not in registry`);
  assert.equal(entry.role, model.role, `Role mismatch for ${model.key}`);
  assert.equal(entry.sha256, model.sha256, `Registry sha256 mismatch for ${model.key}`);

  const libKey = `${entry.role}/${entry.variant}`;
  const publicPath = `/${libKey}.glb`;

  // 4a. Published GLB exists and hash matches
  const pubBytes = await readFile(resolve(`public${publicPath}`));
  assert.equal(hash(pubBytes), model.sha256, `Published GLB hash mismatch: ${libKey}`);

  // 4b. Intake GLB still present and matches
  const intakeBytes = await readFile(resolve(model.path));
  assert.equal(hash(intakeBytes), model.sha256, `Intake GLB hash mismatch: ${model.key}`);
  assert.deepEqual(pubBytes, intakeBytes, `Published and intake bytes differ: ${libKey}`);

  // 4c. All images embedded, no external buffers
  const gltf = jsonChunk(pubBytes);
  const sourceBytes=Buffer.from(originals[model.sourceFile]);
  assert.equal(hash(sourceBytes),model.sourceSha256);
  const sourceGLTF=JSON.parse(sourceBytes);
  assert.deepEqual(gltf.materials,sourceGLTF.materials,`${libKey}: authored materials incl. alpha retained`);
  for(const field of ['meshes','accessors','nodes','scenes','textures','samplers']) assert.deepEqual(gltf[field],sourceGLTF[field],`${libKey}: original ${field}`);
  const packedBin=pubBytes.subarray(28+pubBytes.readUInt32LE(12));
  const sourceBin=Buffer.from(originals[path.posix.join(path.posix.dirname(model.sourceFile),sourceGLTF.buffers[0].uri)]);
  assert.deepEqual(packedBin.subarray(0,sourceBin.length),sourceBin,`${libKey}: unchanged source geometry bytes`);
  for(const dep of model.sourceDependencies) assert.equal(hash(Buffer.from(originals[dep.path])),dep.sha256);
  for(const [i,image] of (sourceGLTF.images||[]).entries()) {
    const view=gltf.bufferViews[gltf.images[i].bufferView],offset=view.byteOffset||0;
    const imageBytes=Buffer.from(originals[path.posix.join(path.posix.dirname(model.sourceFile),image.uri)]);
    assert.deepEqual(packedBin.subarray(offset,offset+view.byteLength),imageBytes,`${libKey}: original texture PNG bytes`);
  }
  const images = gltf.images || [];
  assert.equal(images.length, model.imagesEmbedded, `imagesEmbedded count mismatch: ${libKey}`);
  assert.ok(images.every(i => i.bufferView !== undefined || (typeof i.uri === 'string' && i.uri.startsWith('data:'))),
    `External image URI in published GLB: ${libKey}`);
  assert.ok((gltf.buffers || []).every(b => !b.uri), `External buffer in published GLB: ${libKey}`);

  // 4d. Materials and geometry binary preserved vs intake
  const intakeGltf = jsonChunk(intakeBytes);
  assert.deepEqual(gltf.materials, intakeGltf.materials, `Materials changed in published GLB: ${libKey}`);
  const pubBin = pubBytes.subarray(20 + pubBytes.readUInt32LE(12));
  const intakeBin = intakeBytes.subarray(20 + intakeBytes.readUInt32LE(12));
  assert.deepEqual(pubBin, intakeBin, `Geometry binary changed in published GLB: ${libKey}`);

  // 4e. Geometry measurement matches registered dimensions
  const scene = await loadGLBGeometry(pubBytes);
  const measured = measureVisibleModel(scene);
  assert.ok(measured, `measureVisibleModel returned null: ${libKey}`);
  const dimEntry = dimensions[publicPath];
  assert.ok(dimEntry, `Missing dimensions entry: ${publicPath}`);
  measured.size.forEach((v, i) => close(v, dimEntry.size[i], `${libKey} size[${i}]`));
  close(measured.minY, dimEntry.minY, `${libKey} minY`);
  scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material?.dispose(); } });

  // 4f. World size via getModelDefault (factor / no double prefab multiplier)
  const defaults = getModelDefault(entry.role, entry.variant);
  assert.ok(defaults, `getModelDefault returned null: ${libKey}`);
  close(defaults.scale, model.factor, `${libKey}: scale matches factor (no extra prefab multiplier)`);
  defaults.size.forEach((v, i) => close(v, dimEntry.size[i] * model.factor, `${libKey} world size[${i}]`));

  // 4g. Library metadata
  const info = library[libKey];
  assert.ok(info, `Library entry missing: ${libKey}`);
  assert.equal(info.nativeMaterials, true, `nativeMaterials must be true: ${libKey}`);
  assert.equal(info.front, 'unverified', `front must be 'unverified': ${libKey}`);
  assert.equal(info.license, 'CC0-1.0', `license must be CC0-1.0: ${libKey}`);
  assert.equal(info.sha256, model.sha256, `Library sha256 mismatch: ${libKey}`);
  assert.equal(info.intakeKey, model.key, `intakeKey mismatch: ${libKey}`);
  assert.deepEqual(info.aliases, model.aliases, `aliases mismatch: ${libKey}`);
  assert.ok(Array.isArray(info.tags), `tags must be array: ${libKey}`);

  // 4h. Prefab variant count covers this entry
  const prefab = assets.SEMANTIC_PREFABS[entry.role];
  assert.ok(prefab.variants >= entry.variant,
    `assets.json variants=${prefab.variants} does not cover variant ${entry.variant} for ${entry.role}`);

  console.log(`  [OK] ${libKey} (${model.key}) — ${measured.size.map(v => v.toFixed(3)).join(' x ')}`);
}

// ---------------------------------------------------------------------------
// 5. registered.json matches registry
// ---------------------------------------------------------------------------
assert.equal(registeredResult.models.length, manifest.models.length,
  'registered.json model count does not match manifest');
for (const r of registeredResult.models) {
  assert.ok(registry[r.intakeKey], `registered.json references unknown intakeKey: ${r.intakeKey}`);
}
console.log('  [OK] registered.json consistent with registry');

// ---------------------------------------------------------------------------
// 6. Existing library entries untouched
// ---------------------------------------------------------------------------
// Verify that none of the pre-existing non-vegetation entries disappeared
// (we check count >= what was there, which the register script guarantees by append-only)
const baseline=JSON.parse(await readFile(resolve('output/vegetation-intake/before-registration.json'),'utf8'));
for(const file of ['src/data/model_library.json','src/data/model_dimensions.json','src/data/model_calibration.json']) {
  const current=JSON.parse(await readFile(resolve(file),'utf8'));
  for(const [key,value] of Object.entries(baseline[file])) assert.deepEqual(current[key],value,`${file}: existing ${key} retained`);
}
console.log('  [OK] pre-existing library entries intact');

// ---------------------------------------------------------------------------
// Note: app rendering, generation, and save/restore are the parent session's responsibility.
// ---------------------------------------------------------------------------
console.log('\nPASS: all vegetation registration checks passed.');
console.log(`  ${manifest.models.length} models, roles: ${[...new Set(manifest.models.map(m => m.role))].join(', ')}`);
