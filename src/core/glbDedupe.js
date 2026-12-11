// (2026-12-01, docs chapter 58) A GLB written by GLTFExporter carries the same picture and the same model data once per
// stage piece that uses it (each piece has its own copy of a tree's InstancedMesh, so its leaves picture is written
// again for every piece). This keeps one copy of every byte-identical buffer view and points every image, accessor and
// texture at it, then writes the binary chunk again without the copies. Nothing is re-encoded: what remains is
// byte-for-byte what the exporter wrote, so the stage looks the same in any viewer.
// Pure (no three.js): takes and returns an ArrayBuffer.
const GLB_MAGIC = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;

// FNV-1a over the bytes, plus the length: a quick key; equal keys are compared byte by byte before merging
function fnv(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return `${bytes.length}:${h >>> 0}`;
}
const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

export function dedupeGlb(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  if (view.getUint32(0, true) !== GLB_MAGIC) return { glb: arrayBuffer, saved: 0 };
  const jsonLen = view.getUint32(12, true);
  if (view.getUint32(16, true) !== JSON_CHUNK) return { glb: arrayBuffer, saved: 0 };
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(arrayBuffer, 20, jsonLen)));
  const binStart = 20 + jsonLen;
  if (binStart + 8 > arrayBuffer.byteLength || view.getUint32(binStart + 4, true) !== BIN_CHUNK) return { glb: arrayBuffer, saved: 0 };
  const binLen = view.getUint32(binStart, true);
  const bin = new Uint8Array(arrayBuffer, binStart + 8, binLen);
  const views = json.bufferViews || [];
  if (!views.length || (json.buffers || []).length !== 1) return { glb: arrayBuffer, saved: 0 };

  // 1. one buffer view per distinct content (same bytes, stride and target)
  const bytesOf = v => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  const byKey = new Map(), canon = views.map((v, i) => {
    const b = bytesOf(v), key = `${fnv(b)}|${v.byteStride || 0}|${v.target || 0}`;
    for (const j of byKey.get(key) || []) if (same(bytesOf(views[j]), b)) return j;
    byKey.set(key, [...(byKey.get(key) || []), i]);
    return i;
  });
  // sparse accessors keep their own views (rare in exporter output; left alone)
  for (const a of json.accessors || []) if (a.bufferView !== undefined) a.bufferView = canon[a.bufferView];
  for (const im of json.images || []) if (im.bufferView !== undefined) im.bufferView = canon[im.bufferView];
  // 2. images that now share a view are one image; textures with the same image and sampler are one texture
  const imgKey = new Map(), imgCanon = (json.images || []).map((im, i) => {
    const k = `${im.bufferView}|${im.mimeType}|${im.uri || ''}`;
    if (!imgKey.has(k)) imgKey.set(k, i);
    return imgKey.get(k);
  });
  for (const t of json.textures || []) if (t.source !== undefined) t.source = imgCanon[t.source];
  const texKey = new Map(), texCanon = (json.textures || []).map((t, i) => {
    const k = JSON.stringify(t);
    if (!texKey.has(k)) texKey.set(k, i);
    return texKey.get(k);
  });
  const fixTex = o => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === 'object') {
        if (/Texture$/.test(k) && typeof v.index === 'number') v.index = texCanon[v.index];
        fixTex(v);
      }
    }
  };
  for (const m of json.materials || []) fixTex(m);

  // 3. drop what is no longer used (images, textures, views) and renumber
  const usedTex = new Set(); const markTex = o => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') { if (/Texture$/.test(k) && typeof v.index === 'number') usedTex.add(v.index); markTex(v); } };
  for (const m of json.materials || []) markTex(m);
  const keepTex = (json.textures || []).map((_, i) => usedTex.has(i));
  const texNew = []; let n = 0; keepTex.forEach((k, i) => { texNew[i] = k ? n++ : -1; });
  const renumTex = o => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') { if (/Texture$/.test(k) && typeof v.index === 'number') v.index = texNew[v.index]; renumTex(v); } };
  for (const m of json.materials || []) renumTex(m);
  if (json.textures) json.textures = json.textures.filter((_, i) => keepTex[i]);
  const usedImg = new Set((json.textures || []).map(t => t.source).filter(s => s !== undefined));
  const imgNew = []; n = 0; (json.images || []).forEach((_, i) => { imgNew[i] = usedImg.has(i) ? n++ : -1; });
  for (const t of json.textures || []) if (t.source !== undefined) t.source = imgNew[t.source];
  if (json.images) json.images = json.images.filter((_, i) => usedImg.has(i));

  const usedView = new Set();
  for (const a of json.accessors || []) { if (a.bufferView !== undefined) usedView.add(a.bufferView); if (a.sparse) { usedView.add(a.sparse.indices.bufferView); usedView.add(a.sparse.values.bufferView); } }
  for (const im of json.images || []) if (im.bufferView !== undefined) usedView.add(im.bufferView);
  const viewNew = []; const parts = []; let offset = 0;
  views.forEach((v, i) => {
    if (!usedView.has(i)) { viewNew[i] = -1; return; }
    const b = bytesOf(v);
    const pad = (4 - (offset % 4)) % 4; offset += pad; if (pad) parts.push(new Uint8Array(pad));
    viewNew[i] = parts.length ? viewNew.filter(x => x >= 0).length : 0;
    v.byteOffset = offset; offset += b.length; parts.push(b);
  });
  // (renumber in order)
  let k = 0; views.forEach((_, i) => { if (viewNew[i] >= 0) viewNew[i] = k++; });
  for (const a of json.accessors || []) { if (a.bufferView !== undefined) a.bufferView = viewNew[a.bufferView]; if (a.sparse) { a.sparse.indices.bufferView = viewNew[a.sparse.indices.bufferView]; a.sparse.values.bufferView = viewNew[a.sparse.values.bufferView]; } }
  for (const im of json.images || []) if (im.bufferView !== undefined) im.bufferView = viewNew[im.bufferView];
  json.bufferViews = views.filter((_, i) => usedView.has(i));
  const binOut = offset + ((4 - (offset % 4)) % 4);
  json.buffers[0].byteLength = binOut;

  // 4. write the GLB again
  let jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const total = 12 + 8 + jsonBytes.length + jsonPad + 8 + binOut;
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, GLB_MAGIC, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsonBytes.length + jsonPad, true); dv.setUint32(16, JSON_CHUNK, true);
  out.set(jsonBytes, 20); out.fill(0x20, 20 + jsonBytes.length, 20 + jsonBytes.length + jsonPad);
  let p = 20 + jsonBytes.length + jsonPad;
  dv.setUint32(p, binOut, true); dv.setUint32(p + 4, BIN_CHUNK, true); p += 8;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return { glb: out.buffer, saved: arrayBuffer.byteLength - total };
}
