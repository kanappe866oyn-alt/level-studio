// Checks built GLBs (output/original-models) against the production spec: measured size, origin at the bottom
// centre, polygon count, file size, closed (watertight, outward) parts, no textures/animations/extensions, and
// duplicate names or near-identical sizes among registered models of the same role.
// Run: node tools/validate_original_models.mjs [id ...]   (no ids = the newest pack)
import { readFile, writeFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { measureVisibleModel } from '../src/core/modelSizing.js';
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
const LIBRARY = JSON.parse(await readFile('src/data/model_library.json', 'utf8')), DIMENSIONS = JSON.parse(await readFile('src/data/model_dimensions.json', 'utf8'));
const specs = new Map([...WORLD1_MODELS, ...WORLD2_MODELS, ...WORLD3_MODELS, ...WORLD4_MODELS, ...WORLD5_MODELS, ...WORLD6_MODELS, ...WORLD7_MODELS, ...WORLD8_MODELS, ...WORLD9_MODELS, ...WORLD10_MODELS].map(spec => [spec.build().id, spec])), latest = WORLD8_MODELS.map(spec => spec.build().id), pack5 = new Set([...WORLD5_MODELS, ...WORLD6_MODELS, ...WORLD7_MODELS, ...WORLD8_MODELS].map(spec => spec.build().id)), pack7 = new Set([...WORLD7_MODELS, ...WORLD8_MODELS].map(spec => spec.build().id));
const ids = process.argv.slice(2).filter(a => !a.startsWith('--'));
const targets = ids.length ? ids : latest;
const budget = { building: 10000, landmark: 10000, tower: 10000, vehicle: 5000, tree: 4000, plant: 4000, rock: 3000, cover: 3000, barrier: 3000, prop: 3000 };
const normalize = name => name.normalize('NFKC').trim().toLowerCase();
const rows = [];
for (const id of targets) {
  const spec = specs.get(id);
  if (!spec) { console.log(`unknown id ${id}`); continue; }
  const bytes = await readFile(`output/original-models/${id}.glb`), json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  const loaded = (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene, measured = measureVisibleModel(loaded);
  let triangles = 0, degenerate = 0, volume = 0, unbalanced = 0, edges = 0;
  const low = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  const directed = new Map(), q = v => Math.round(v * 1e4), key = (a, b) => `${q(a[0])},${q(a[1])},${q(a[2])}>${q(b[0])},${q(b[1])},${q(b[2])}`;
  loaded.updateMatrixWorld(true);
  loaded.traverse(o => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, tri = (p.count) / 3;
    for (let i = 0; i < p.count; i++) if (p.getY(i) <= .03) { low.x0 = Math.min(low.x0, p.getX(i)); low.x1 = Math.max(low.x1, p.getX(i)); low.z0 = Math.min(low.z0, p.getZ(i)); low.z1 = Math.max(low.z1, p.getZ(i)); }
    for (let t = 0; t < tri; t++) {
      const v = [0, 1, 2].map(k => [p.getX(t * 3 + k), p.getY(t * 3 + k), p.getZ(t * 3 + k)]), [a, b, c] = v;
      const cross = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      if (Math.hypot(...cross) < 1e-10) degenerate++;
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      for (const [s, e] of [[a, b], [b, c], [c, a]]) directed.set(key(s, e), (directed.get(key(s, e)) || 0) + 1);
      triangles++;
    }
  });
  for (const [k, n] of directed) { const [s, e] = k.split('>'); edges++; if ((directed.get(`${e}>${s}`) || 0) !== n) unbalanced++; }
  const [w, h, d] = measured.size, box = w * h * d, problems = [], notes = [];
  const sizeNear = Object.keys(DIMENSIONS).filter(path => path.startsWith(`/${spec.role}/`)).map(path => path.slice(1, -4)).filter(key => {
    const dims = DIMENSIONS[`/${key}.glb`]?.size; if (!dims) return false;
    const a = [...dims].sort((x, y) => x - y), b = [w, h, d].sort((x, y) => x - y);
    return a.every((v, i) => Math.abs(v - b[i]) <= Math.max(.08 * v, .1));
  });
  const nameClash = Object.entries(LIBRARY).filter(([, info]) => [info.label, ...(info.aliases || [])].some(n => [spec.label, ...spec.aliases].map(normalize).includes(normalize(n)))).map(([key]) => key);
  if (Math.abs(measured.minY) > 1e-5 || Math.abs(measured.center[0]) > 1e-5 || Math.abs(measured.center[2]) > 1e-5) problems.push('origin');
  if (triangles > (budget[spec.role] ?? 3000)) problems.push(`polygons>${budget[spec.role] ?? 3000}`);
  if (bytes.length > 1e6 || (bytes.length > 3e5 && triangles <= 4000)) problems.push('file size');
  if (json.images?.length || json.textures?.length || json.animations?.length || json.cameras?.length || json.extensionsUsed?.length || json.buffers.some(b => b.uri)) problems.push('forbidden content');
  if (degenerate > triangles * .05) problems.push(`degenerate=${degenerate}`);
  if (unbalanced) problems.push(`open edges=${unbalanced}/${edges}`);
  if (volume <= 0 || volume > box * 2) problems.push(`volume=${volume.toFixed(2)}`);
  if (pack5.has(id)) {
    const long = Math.max(w, d), flat = (low.x1 - low.x0) * (low.z1 - low.z0) / (w * d);
    if (spec.role === 'building' && long > 25 && !spec.exceeds) problems.push('footprint>25 m without a stated reason');
    if (['cover', 'barrier'].includes(spec.role) && (long < 2 || long > 5)) problems.push('part length not 2-5 m');
    if (spec.role === 'cliff' && (long < 6 || long > 14 || h < 4 || h > 12 || flat < .6)) problems.push('cliff must be 6-14 m long, 4-12 m high with a flat bottom');
    if (!Array.isArray(spec.sampleRequests) || spec.sampleRequests.length !== 2) problems.push('needs 2 sampleRequests');
    if (!/(前方|正面)は\+Z/.test(spec.description) && !spec.noFront && ['building', 'vehicle', 'cliff', 'cover', 'barrier', 'landmark', 'tower'].includes(spec.role)) notes.push('no front statement');
  }
  if (pack7.has(id)) {
    // Walking stops at a core (30% of a tree's width, 60% of a plant's): the trunk must stand in the middle and the crown must not be much wider than it is tall.
    if (spec.role === 'tree' || spec.shrub) {
      const trunk = Math.max(low.x1 - low.x0, low.z1 - low.z0), cx = (low.x0 + low.x1) / 2, cz = (low.z0 + low.z1) / 2, wide = Math.max(w, d);
      if (wide > h * .7 + .02) problems.push(`crown ${wide.toFixed(2)} m wider than 0.7 x height ${h.toFixed(2)} m`);
      if (Math.abs(cx) > wide * .08 || Math.abs(cz) > wide * .08) problems.push(`trunk off centre (${cx.toFixed(2)}, ${cz.toFixed(2)})`);
      if (spec.role === 'tree' && trunk > wide * .36) notes.push(`trunk ${(trunk / wide * 100).toFixed(0)}% of the width`);
    }
    if (spec.limitWidth5 && w > 5.0 + 1e-6) problems.push(`width ${w.toFixed(2)} m over 5 m for a stall or shop set`);
  }
  if (sizeNear.length) notes.push(`similar size, check by eye: ${sizeNear.join(',')}`);
  if (nameClash.length) problems.push(`name clash: ${nameClash.join(',')}`);
  if (spec.aliases.length < 3 || spec.aliases.length > 6) problems.push('alias count');
  if (spec.tags.length < 3 || spec.tags.length > 8) problems.push('tag count');
  rows.push({ id, role: spec.role, size: measured.size.map(v => +v.toFixed(2)), origin: Math.abs(measured.minY) < 1e-5 && Math.abs(measured.center[0]) < 1e-5 && Math.abs(measured.center[2]) < 1e-5 ? 'bottom centre' : 'off', triangles, bytes: bytes.length, materials: json.materials?.length ?? 0, closed: unbalanced === 0, degenerate, volume: +volume.toFixed(2), problems, notes });
}
console.log('id'.padEnd(26), 'role'.padEnd(9), 'size (w x h x d m)'.padEnd(22), 'tris'.padStart(5), 'KB'.padStart(5), 'mats', 'closed', 'volume', 'problems');
for (const r of rows) console.log(r.id.padEnd(26), r.role.padEnd(9), r.size.join(' x ').padEnd(22), String(r.triangles).padStart(5), String(Math.round(r.bytes / 1024)).padStart(5), String(r.materials).padStart(4), String(r.closed).padStart(6), String(r.volume).padStart(6), (r.degenerate ? `[${r.degenerate} zero-area at lathe poles] ` : '') + (r.problems.length ? r.problems.join('; ') : 'none') + (r.notes.length ? `  [note: ${r.notes.join('; ')}]` : ''));
await writeFile('output/original-models/validation.json', JSON.stringify(rows, null, 2) + '\n');
process.exitCode = rows.some(r => r.problems.length) ? 1 : 0;
