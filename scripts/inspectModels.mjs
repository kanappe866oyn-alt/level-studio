import { readdir, writeFile } from 'node:fs/promises';
import { loadGeometry } from '../tests/loadModelGeometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const entries = {};
for (const folder of await readdir(new URL('../public/', import.meta.url), { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  for (const file of await readdir(new URL(`../public/${folder.name}/`, import.meta.url))) {
    if (!file.endsWith('.glb')) continue;
    const path = `/${folder.name}/${file}`;
    const bounds = measureVisibleModel(await loadGeometry(new URL(`../public${path}`, import.meta.url)));
    if (!bounds) throw new Error(`Invalid dimensions: ${path}`);
    entries[path] = bounds;
    console.log(`${path}: ${bounds.size.map(v => v.toFixed(3)).join(' x ')}`);
  }
}
await writeFile(new URL('../src/data/model_dimensions.json', import.meta.url), JSON.stringify(entries, null, 2) + '\n');
console.log(`${Object.keys(entries).length} models measured.`);
