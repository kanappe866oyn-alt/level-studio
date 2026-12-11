// (2026-12-01, docs chapter 58) Lighter vertex colours in the light vegetation copies (public/vegetation-lite/*.glb):
// a COLOR_0 that is white everywhere (the tree leaves) is dropped (it multiplies by 1), the others (bark shading, grass
// tips) are stored as 8-bit normalised RGBA instead of 32-bit floats. Nothing else changes: meshes, materials and
// pictures stay byte for byte. Unused data is dropped by core/glbDedupe.js's rewrite.
//   node tools/vegetation_colors.mjs [files...]   (default: every public/vegetation-lite/*.glb)
import fs from 'node:fs';
import path from 'node:path';
import { dedupeGlb } from '../src/core/glbDedupe.js';

const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync('public/vegetation-lite').filter(f => f.endsWith('.glb')).map(f => path.join('public/vegetation-lite', f));
for (const file of files) {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binLen = buf.readUInt32LE(20 + jsonLen);
  let bin = Buffer.from(buf.subarray(28 + jsonLen, 28 + jsonLen + binLen));
  let dropped = 0, packed = 0;
  for (const mesh of json.meshes) for (const prim of mesh.primitives) {
    const ai = prim.attributes.COLOR_0;
    if (ai === undefined) continue;
    const acc = json.accessors[ai];
    if (acc.componentType !== 5126) continue;
    const n = acc.type === 'VEC4' ? 4 : 3, bv = json.bufferViews[acc.bufferView];
    const stride = bv.byteStride || n * 4, base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const vals = [];
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < n; k++) vals.push(bin.readFloatLE(base + i * stride + k * 4));
    if (vals.every(v => v >= 0.999)) { delete prim.attributes.COLOR_0; dropped++; continue; }
    const out = Buffer.alloc(acc.count * 4);
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = k < n ? Math.round(Math.max(0, Math.min(1, vals[i * n + k])) * 255) : 255;
    const pad = (4 - (bin.length % 4)) % 4;
    const offset = bin.length + pad;
    bin = Buffer.concat([bin, Buffer.alloc(pad), out]);
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: out.length, target: 34962 });
    prim.attributes.COLOR_0 = json.accessors.length;
    json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5121, normalized: true, count: acc.count, type: 'VEC4' });
    packed++;
  }
  if (!dropped && !packed) { console.log(file, 'unchanged'); continue; }
  json.buffers[0].byteLength = bin.length;
  // drop accessors nothing points at any more (the old float colours), then let the rewrite drop their data
  const used = new Set();
  const mark = i => { if (i !== undefined) used.add(i); };
  for (const m of json.meshes) for (const p of m.primitives) { Object.values(p.attributes).forEach(mark); mark(p.indices); for (const t of p.targets || []) Object.values(t).forEach(mark); }
  for (const s of json.skins || []) mark(s.inverseBindMatrices);
  for (const a of json.animations || []) for (const s of a.samplers) { mark(s.input); mark(s.output); }
  const renum = []; let k = 0; json.accessors.forEach((_, i) => { renum[i] = used.has(i) ? k++ : -1; });
  const fix = i => renum[i];
  for (const m of json.meshes) for (const p of m.primitives) { for (const key of Object.keys(p.attributes)) p.attributes[key] = fix(p.attributes[key]); if (p.indices !== undefined) p.indices = fix(p.indices); for (const t of p.targets || []) for (const key of Object.keys(t)) t[key] = fix(t[key]); }
  for (const s of json.skins || []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = fix(s.inverseBindMatrices);
  for (const a of json.animations || []) for (const s of a.samplers) { s.input = fix(s.input); s.output = fix(s.output); }
  json.accessors = json.accessors.filter((_, i) => used.has(i));
  // write, then rewrite without unused views
  let jb = Buffer.from(JSON.stringify(json), 'utf8'); jb = Buffer.concat([jb, Buffer.alloc((4 - (jb.length % 4)) % 4, 0x20)]);
  const bpad = Buffer.alloc((4 - (bin.length % 4)) % 4);
  const total = 12 + 8 + jb.length + 8 + bin.length + bpad.length;
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8); head.writeUInt32LE(jb.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length + bpad.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const whole = Buffer.concat([head, jb, bh, bin, bpad]);
  const { glb } = dedupeGlb(whole.buffer.slice(whole.byteOffset, whole.byteOffset + whole.length));
  fs.writeFileSync(file, Buffer.from(glb));
  console.log(file, `${buf.length} -> ${glb.byteLength} bytes`, { dropped, packed });
}
