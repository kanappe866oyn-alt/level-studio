// (2026-12-09, docs chapter 67) More model files for 「自分のモデル」: every file a person chooses is made into one .glb
// before it is read (userModels.js readGlb), so the stage, the shelf and the GLB export keep a single form:
//   .glb            as it is
//   .gltf           with its .bin and pictures as separate files (chosen together, or the folder): packed into a .glb
//                   here without three.js (packGltf), so nothing in it is changed
//   .obj (+ .mtl)   read by three.js OBJLoader / MTLLoader, written by GLTFExporter
//   .fbx            read by three.js FBXLoader, written by GLTFExporter
// Anything else, or a file whose companions are missing, is refused with the reason in words for the person.
export const MODEL_EXTS = ['glb', 'gltf', 'obj', 'fbx'];
export const ACCEPT = '.glb,.gltf,.bin,.obj,.mtl,.fbx,.png,.jpg,.jpeg,.webp,.tga,.bmp';
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const ext = name => (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1]?.toLowerCase() || '';
const base = path => String(path || '').split(/[\\/]/).pop();
const stem = name => base(name).replace(/\.[^.]+$/, '');

// files: [{ name, path?, bytes: Uint8Array }] (path: the place in a chosen folder). The file with the model in it, or a
// reason when there is none or more than one.
export function mainFile(files) {
  const models = files.filter(f => MODEL_EXTS.includes(ext(f.name)));
  if (!models.length) {
    const kinds = [...new Set(files.map(f => ext(f.name)).filter(Boolean))].map(e => `.${e}`).join('・');
    return { reason: `読めるモデルのファイル（.glb・.gltf・.obj・.fbx）がありません${kinds ? `（選んだのは ${kinds}）` : ''}。.blend・.max・.3ds などは、.glb に書き出してから選んでください。` };
  }
  if (models.length > 1) return { reason: `モデルのファイルが${models.length}つあります（${models.map(f => base(f.name)).join('・')}）。1つずつ選んでください。` };
  return { file: models[0], kind: ext(models[0].name) };
}

// a companion file named by a model (a .gltf's buffer or picture, an .obj's .mtl, a texture): by its path next to the
// model, else by its name alone (case ignored)
export function findFile(files, uri, from = '') {
  let want;
  try { want = decodeURIComponent(String(uri).split(/[?#]/)[0]); } catch { want = String(uri); }
  want = want.replace(/\\/g, '/').replace(/^\.\//, '');
  const dir = String(from || '').replace(/\\/g, '/').replace(/[^/]*$/, '');
  const full = (dir + want).split('/').reduce((a, s) => (s === '..' ? a.slice(0, -1) : s && s !== '.' ? [...a, s] : a), []).join('/').toLowerCase();
  const byPath = files.find(f => String(f.path || f.name).replace(/\\/g, '/').toLowerCase() === full);
  if (byPath) return byPath;
  const name = base(want).toLowerCase();
  return files.find(f => base(f.name).toLowerCase() === name) || null;
}

const dataUri = uri => {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(uri || '');
  if (!m) return null;
  if (m[2]) { const bin = atob(m[3]); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  return new TextEncoder().encode(decodeURIComponent(m[3]));
};

// A .gltf (its JSON as text or bytes) and the files chosen with it, as the bytes of one .glb: every buffer and every
// picture given by a file name (or a data: URI) goes into the binary chunk. Returns { ok: true, bytes } or { ok: false,
// reason }.
export function packGltf(text, files = [], from = '') {
  let gltf;
  try { gltf = JSON.parse(typeof text === 'string' ? text : new TextDecoder().decode(text)); } catch { return { ok: false, reason: '.gltf ファイルの中身（JSON）が読めません。' }; }
  if (!gltf?.asset || String(gltf.asset.version || '').split('.')[0] !== '2') return { ok: false, reason: 'glTF 2.0 ではない古い形式のファイルです。' };
  const missing = [];
  const load = uri => { const d = dataUri(uri); if (d) return d; const f = findFile(files, uri, from); if (!f) { missing.push(base(uri)); return null; } return f.bytes; };
  const chunks = [];
  let length = 0;
  const add = bytes => { const at = length; chunks.push(bytes); length += bytes.length; const pad = (4 - (length % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); length += pad; } return at; };
  const buffers = gltf.buffers || [];
  const offsets = buffers.map(b => { if (b.uri === undefined) return null; const bytes = load(b.uri); return bytes ? add(bytes.subarray(0, b.byteLength ?? bytes.length)) : null; });
  const views = (gltf.bufferViews || []).map(v => ({ ...v, buffer: 0, byteOffset: (v.byteOffset || 0) + (offsets[v.buffer] || 0) }));
  const images = (gltf.images || []).map(img => {
    if (img.uri === undefined) return img;
    const bytes = load(img.uri);
    if (!bytes) return img;
    const at = add(bytes);
    views.push({ buffer: 0, byteOffset: at, byteLength: bytes.length });
    const { uri, ...rest } = img;
    return { ...rest, bufferView: views.length - 1, mimeType: img.mimeType || (/^data:([^;,]+)/.exec(uri)?.[1]) || IMAGE_TYPES[ext(uri)] || 'image/png' };
  });
  if (missing.length) return { ok: false, reason: `.gltf が使うファイル（${[...new Set(missing)].join('・')}）が見つかりません。.gltf と同じフォルダーのファイルも一緒に選ぶか、フォルダーごと選んでください。` };
  const json = { ...gltf, bufferViews: views.length ? views : undefined, images: images.length ? images : undefined, buffers: length ? [{ byteLength: length }] : undefined };
  if (!json.bufferViews) delete json.bufferViews;
  if (!json.images) delete json.images;
  if (!json.buffers) delete json.buffers;
  return { ok: true, bytes: glbFrom(json, chunks, length) };
}
// the .glb container: a JSON chunk (padded with spaces) and the binary chunk (padded with zeros)
export function glbFrom(json, chunks = [], length = 0) {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jpad = (4 - (text.length % 4)) % 4;
  const jlen = text.length + jpad;
  const total = 12 + 8 + jlen + (length ? 8 + length : 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jlen, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20); out.fill(0x20, 20 + text.length, 20 + jlen);
  if (length) {
    const at = 20 + jlen;
    dv.setUint32(at, length, true); dv.setUint32(at + 4, 0x004e4942, true);
    let o = at + 8;
    for (const c of chunks) { out.set(c, o); o += c.length; }
  }
  return out;
}

// ---- .obj and .fbx through three.js ----
// the files as URLs the loaders can fetch (pictures and the .mtl by their names), closed again by `done`
function fileUrls() {
  const made = [];
  const urlOf = f => { const u = URL.createObjectURL(new Blob([f.bytes])); made.push(u); return u; };
  return { urlOf, done: () => made.forEach(u => URL.revokeObjectURL(u)) };
}
// a loaded three.js object as the bytes of a .glb (GLTFExporter, binary)
export async function exportGlb(object) {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const out = await new GLTFExporter().parseAsync(object, { binary: true, onlyVisible: true });
  return new Uint8Array(out);
}
// three.js loaders report pictures they could not find only in the console: count them so the person is told
function managerFor(THREE, files, urls, from, lost) {
  const m = new THREE.LoadingManager();
  m.setURLModifier(url => {
    if (/^(data|blob):/.test(url)) return url;
    const f = findFile(files, url.replace(/^.*?:\/\/[^/]*\//, ''), from);
    if (!f) { lost.add(base(url)); return 'data:,'; }
    return urls.urlOf(f);
  });
  return m;
}
export async function objToGlb(file, files, three = null) {
  const THREE = three || await import('three');
  const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
  const text = new TextDecoder().decode(file.bytes);
  const urls = fileUrls(), lost = new Set();
  try {
    const loader = new OBJLoader(managerFor(THREE, files, urls, file.path || file.name, lost));
    const lib = /^\s*mtllib\s+(.+?)\s*$/m.exec(text)?.[1];
    const mtl = lib ? findFile(files, lib, file.path || file.name) : files.find(f => ext(f.name) === 'mtl') || null;
    if (mtl) {
      const { MTLLoader } = await import('three/examples/jsm/loaders/MTLLoader.js');
      const materials = new MTLLoader(managerFor(THREE, files, urls, mtl.path || mtl.name, lost)).parse(new TextDecoder().decode(mtl.bytes), '');
      materials.preload();
      loader.setMaterials(materials);
    }
    const object = loader.parse(text);
    standardize(THREE, object);
    await settle(object);
    return { ok: true, bytes: await exportGlb(object), note: notes(lib && !mtl ? [`${base(lib)}（色）`] : [], lost) };
  } finally { urls.done(); }
}
export async function fbxToGlb(file, files, three = null) {
  const THREE = three || await import('three');
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
  const urls = fileUrls(), lost = new Set();
  try {
    const bytes = file.bytes;
    const object = new FBXLoader(managerFor(THREE, files, urls, file.path || file.name, lost)).parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    standardize(THREE, object);
    await settle(object);
    return { ok: true, bytes: await exportGlb(object), note: notes([], lost) };
  } finally { urls.done(); }
}
// the loaders' shiny or matte materials (Phong, Lambert) as the standard material the stage and GLB use
function standardize(THREE, object) {
  const swap = m => {
    if (!m || m.isMeshStandardMaterial || m.isMeshBasicMaterial) return m;
    const s = new THREE.MeshStandardMaterial({ name: m.name, color: m.color?.clone?.() || new THREE.Color(0xcccccc), map: m.map || null, normalMap: m.normalMap || null, emissive: m.emissive?.clone?.() || new THREE.Color(0), emissiveMap: m.emissiveMap || null, alphaMap: m.alphaMap || null, transparent: !!m.transparent, opacity: m.opacity ?? 1, side: m.side, vertexColors: !!m.vertexColors, roughness: 0.8, metalness: 0 });
    return s;
  };
  object.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material); });
}
// the pictures a loader started are in before the model is written
async function settle(object) {
  const waits = [];
  object.traverse(o => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'emissiveMap', 'alphaMap', 'specularMap', 'bumpMap']) { const img = m?.[k]?.image; if (img && 'complete' in img && !img.complete) waits.push(new Promise(r => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); })); } });
  await Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, 4000))]);
}
const notes = (missing, lost) => { const all = [...missing, ...lost]; return all.length ? `見つからないファイル（${[...new Set(all)].join('・')}）は使わずに読み込みました。` : ''; };

// The files a person chose, as { ok: true, bytes (.glb), name, note } or { ok: false, reason }.
export async function filesToGlb(files) {
  const pick = mainFile(files);
  if (!pick.file) return { ok: false, reason: pick.reason };
  const { file, kind } = pick;
  const name = stem(file.name) || '自分のモデル';
  try {
    if (kind === 'glb') return { ok: true, bytes: file.bytes, name, note: '' };
    if (kind === 'gltf') { const r = packGltf(file.bytes, files, file.path || file.name); return r.ok ? { ...r, name, note: '' } : r; }
    if (kind === 'obj') return { ...(await objToGlb(file, files)), name };
    if (kind === 'fbx') return { ...(await fbxToGlb(file, files)), name };
  } catch (e) {
    const why = String(e?.message || e || '');
    const version = /FileVersion:\s*(\d+)/.exec(why)?.[1];
    if (kind === 'fbx') return { ok: false, reason: version ? `古い FBX（${version}）は読めません。FBX 7.0（2011）以降で書き出すか、.glb に書き出してから選んでください。` : 'この .fbx は読めませんでした（壊れているか、読めない書き出し方です）。.glb に書き出してから選んでください。' };
    return { ok: false, reason: `この .${kind} は読めませんでした（壊れているか、読めない書き出し方です）。.glb に書き出してから選んでください。` };
  }
  return { ok: false, reason: '読めない形のファイルです。' };
}
