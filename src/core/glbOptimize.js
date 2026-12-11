// (2026-11-23, docs chapter 47) A smaller GLB from the same stage, before textures: the export copy of the scene gets
//   - shared vertices (mergeVertices): a merged box drew 36 corners, 24 are distinct
//   - vertex colours as 8-bit RGBA (normalised), not 32-bit floats (glTF COLOR_0 allows it; 4 bytes keeps the
//     4-byte alignment the format asks for)
//   - no texture coordinates on meshes whose material has no texture
// The editor's own meshes are not touched: every geometry is copied first. The look is the same (positions, normals
// and colours keep their values; colours round to 1/255).
import { BufferAttribute } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const hasMap = material => (Array.isArray(material) ? material.some(m => m?.map || m?.normalMap) : !!(material?.map || material?.normalMap));

export function optimizeGeometryForExport(geometry, { keepUv = false } = {}) {
  let g = geometry.clone();
  if (!keepUv) { g.deleteAttribute('uv'); g.deleteAttribute('uv1'); g.deleteAttribute('uv2'); }
  const color = g.getAttribute('color');
  if (color && !(color.array instanceof Uint8Array)) {
    const n = color.count, out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      out[i * 4] = Math.round(Math.min(1, Math.max(0, color.getX(i))) * 255);
      out[i * 4 + 1] = Math.round(Math.min(1, Math.max(0, color.getY(i))) * 255);
      out[i * 4 + 2] = Math.round(Math.min(1, Math.max(0, color.getZ(i))) * 255);
      out[i * 4 + 3] = color.itemSize === 4 ? Math.round(Math.min(1, Math.max(0, color.getW(i))) * 255) : 255;
    }
    g.setAttribute('color', new BufferAttribute(out, 4, true));
  }
  if (!g.index && g.getAttribute('position')?.count > 3) {
    const merged = mergeVertices(g, 1e-5);
    if (merged.getAttribute('position').count < g.getAttribute('position').count) { g.dispose(); g = merged; }
  }
  return g;
}

// every mesh of an export copy (Object3D.clone shares geometries): give it its own smaller geometry, the same one for
// meshes that shared a geometry before
export function optimizeSceneForExport(root) {
  const done = new Map();
  const stats = { meshes: 0, before: 0, after: 0 };
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.isBufferGeometry || o.isSkinnedMesh) return;
    const key = o.geometry.uuid + (hasMap(o.material) ? '|uv' : '');
    if (!done.has(key)) {
      const before = bytesOf(o.geometry);
      const g = optimizeGeometryForExport(o.geometry, { keepUv: hasMap(o.material) });
      stats.before += before; stats.after += bytesOf(g); stats.meshes++;
      done.set(key, g);
    }
    o.geometry = done.get(key);
  });
  return stats;
}

export function bytesOf(g) {
  let n = g.index ? g.index.array.byteLength : 0;
  for (const a of Object.values(g.attributes)) n += a.array.byteLength;
  return n;
}
