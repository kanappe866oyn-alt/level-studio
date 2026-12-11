// Optional intake audit: unlike the regular tests, this needs the original
// downloaded archives in output/model-expansion-intake. It never downloads or
// changes assets. Run from any working directory with node <absolute tool path>.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import REGISTRY from '../src/data/model_expansion_registry.json' with { type: 'json' };
import LIBRARY from '../src/data/model_library.json' with { type: 'json' };
import { getModelDefault } from '../src/core/modelCatalog.js';

const file = relative => new URL(`../${relative}`, import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const jsonChunk = bytes => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
const close = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-6, `${label}: ${actual} != ${wanted}`);
const manifest = JSON.parse(await readFile(file('output/model-expansion-intake/manifest-all.json'), 'utf8'));
assert.equal(manifest.models.length, 32); assert.equal(Object.keys(REGISTRY).length, 32);
assert.equal(new Set(manifest.models.map(model => model.sha256)).size, 32, 'Duplicate model bytes');
const archives = {};
for (const [pack, source] of Object.entries(manifest.sources)) {
  const bytes = await readFile(file(`output/model-expansion-intake/${pack}.zip`));
  assert.equal(hash(bytes), source.sha256, `${pack}: original ZIP hash`);
  assert.equal(bytes.length, source.bytes); assert.equal(source.license, 'CC0-1.0'); assert.equal(source.officialPageIdentifiedCC0, true);
  assert.match(source.source, /^https:\/\/kenney\.nl\/assets\//);
  archives[pack] = unzipSync(bytes, { filter: entry => /\.glb$|\.png$|License\.txt$/.test(entry.name) });
  const license = Buffer.from(archives[pack]['License.txt']);
  assert.equal(hash(license), manifest.licenses[pack].sha256); assert.match(license.toString(), /CC0/); assert.match(license.toString(), /Kenney/);
  assert.deepEqual(await readFile(file(manifest.licenses[pack].path)), license);
  assert.deepEqual(await readFile(file(`public/licenses/model-expansion/${pack}.txt`)), license);
}
for (const model of manifest.models) {
  const registered = REGISTRY[model.key]; assert.ok(registered, model.key); assert.equal(registered.role, model.recommendedRole);
  const key = `${registered.role}/${registered.variant}`, info = LIBRARY[key], actual = await readFile(file(`public/${key}.glb`));
  assert.equal(hash(actual), model.sha256, `${key}: published GLB`); assert.equal(registered.sha256, model.sha256);
  assert.deepEqual(actual, await readFile(file(model.path)), `${key}: intake/public bytes`);
  for (const field of ['source', 'sourceSha256', 'label', 'family', 'nativeMaterials', 'license', 'front']) assert.equal(info[field], model[field], `${key}.${field}`);
  assert.deepEqual(info.aliases, model.aliases); assert.equal(info.front, 'unverified', `${key}: do not invent a front`);
  const defaults = getModelDefault(registered.role, registered.variant);
  close(defaults.scale, model.factor, `${key}: scale (no second prefab multiplier)`);
  defaults.size.forEach((value, axis) => close(value, model.size[axis], `${key}: world dimensions axis ${axis}`));
  defaults.bounds.size.forEach((value, axis) => close(value, model.sourceBounds.size[axis], `${key}: source bounds axis ${axis}`));
  if (registered.role === 'building') assert.equal(info.interiorWalkable, false);
  const archive = archives[model.pack], originalPath = Object.keys(archive).find(p => p.endsWith(`/${model.file}.glb`)); assert.ok(originalPath);
  const original = Buffer.from(archive[originalPath]); assert.equal(hash(original), model.sourceSha256);
  const sourceJSON = jsonChunk(original), actualJSON = jsonChunk(actual);
  assert.deepEqual(actualJSON.materials, sourceJSON.materials, `${key}: original materials`);
  const originalBin = original.subarray(20 + original.readUInt32LE(12)), actualBin = actual.subarray(20 + actual.readUInt32LE(12));
  assert.deepEqual(actualBin, originalBin, `${key}: unchanged geometry binary`);
  for (const [index, image] of (sourceJSON.images || []).entries()) {
    if (!image.uri || image.uri.startsWith('data:')) continue;
    const imagePath = path.posix.normalize(path.posix.join(path.posix.dirname(originalPath), image.uri));
    const embedded = actualJSON.images[index].uri; assert.match(embedded, /^data:image\/png;base64,/);
    assert.deepEqual(Buffer.from(embedded.split(',')[1], 'base64'), Buffer.from(archive[imagePath]), `${key}: original image pixels embedded`);
  }
}
console.log('PASS: 3 original CC0 archives and licences; all 32 registered GLBs, original materials/binary geometry, embedded PNG bytes and world scales match intake records. Fronts remain unverified; 5 buildings are exterior-only.');
