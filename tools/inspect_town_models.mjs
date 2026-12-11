// Read-only intake check for the uncompressed, triangle-based town GLBs.
// This checks exported geometry, not the generator's own preview renderer.
// Usage: node tools/inspect_town_models.mjs file.glb [file.glb ...] [--report=output/report.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';

const fail = message => { throw new Error(message); };
const integer = n => Number.isSafeInteger(n) && n >= 0;
const range = (start, size, length) => integer(start) && integer(size) && start + size <= length;

export function inspectTownModel(buffer) {
  if (buffer.length < 20 || buffer.readUInt32LE(0) !== 0x46546c67) fail('GLBのヘッダーが不正です。');
  if (buffer.readUInt32LE(4) !== 2 || buffer.readUInt32LE(8) !== buffer.length) fail('GLBの版またはファイル長が一致しません。');
  let gltf, binary;
  for (let cursor = 12; cursor < buffer.length;) {
    if (!range(cursor, 8, buffer.length)) fail('GLBチャンクのヘッダーが途切れています。');
    const length = buffer.readUInt32LE(cursor), type = buffer.readUInt32LE(cursor + 4);
    if (length % 4 || !range(cursor + 8, length, buffer.length)) fail('GLBチャンクの範囲が不正です。');
    const chunk = buffer.subarray(cursor + 8, cursor + 8 + length);
    if (cursor === 12 && type !== 0x4e4f534a) fail('先頭チャンクがJSONではありません。');
    if (type === 0x4e4f534a) { if (gltf) fail('JSONチャンクが重複しています。'); gltf = JSON.parse(chunk.toString('utf8')); }
    else if (type === 0x004e4942) { if (binary) fail('BINチャンクが重複しています。'); binary = chunk; }
    cursor += 8 + length;
  }
  if (gltf?.asset?.version !== '2.0' || !binary || gltf.buffers?.length !== 1 || gltf.buffers[0].uri) fail('単一の埋め込みバッファを持つglTF 2.0が必要です。');
  const byteLength = gltf.buffers[0].byteLength;
  if (!integer(byteLength) || byteLength > binary.length || binary.length - byteLength > 3) fail('BINの宣言長が一致しません。');
  const external = (gltf.images || []).filter(image => image.uri && !image.uri.startsWith('data:'));
  if (external.length) fail('外部画像ファイルへの参照があります。');
  if ((gltf.extensionsRequired || []).length) fail('必須拡張のあるGLBはこの簡易検査の対象外です。');

  function accessor(index, expectedType, allowedComponents) {
    const a = gltf.accessors?.[index], view = gltf.bufferViews?.[a?.bufferView];
    if (!a || a.sparse || a.type !== expectedType || !allowedComponents.includes(a.componentType) || !integer(a.count) || !a.count || !view || view.buffer !== 0) fail(`accessor ${index}: 未対応または不正な頂点データです。`);
    const bytes = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const components = expectedType === 'VEC3' ? 3 : 1, element = bytes * components, stride = view.byteStride ?? element;
    const offset = a.byteOffset ?? 0, start = (view.byteOffset ?? 0) + offset;
    if (!range(view.byteOffset ?? 0, view.byteLength, byteLength) || !integer(stride) || stride < element || stride % bytes || start % bytes || !range(offset, (a.count - 1) * stride + element, view.byteLength)) fail(`accessor ${index}: バッファの範囲または配置が不正です。`);
    const read = { 5121: 'readUInt8', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }[a.componentType];
    return { count: a.count, get: (i, axis = 0) => binary[read](start + i * stride + axis * bytes) };
  }

  const primitives = new Map();
  let vertices = 0, triangles = 0;
  for (const [meshIndex, mesh] of (gltf.meshes || []).entries()) {
    const parts = [];
    for (const primitive of mesh.primitives || []) {
      if ((primitive.mode ?? 4) !== 4 || primitive.targets || primitive.extensions) fail('三角形・非圧縮の静的メッシュだけを検査できます。');
      const positions = accessor(primitive.attributes?.POSITION, 'VEC3', [5126]);
      const normals = accessor(primitive.attributes?.NORMAL, 'VEC3', [5126]);
      if (positions.count !== normals.count) fail('頂点と法線の数が一致しません。');
      const bounds = new Box3();
      for (let i = 0; i < positions.count; i++) {
        const p = [0, 1, 2].map(axis => positions.get(i, axis)), n = [0, 1, 2].map(axis => normals.get(i, axis));
        if (![...p, ...n].every(Number.isFinite) || Math.abs(Math.hypot(...n) - 1) > 0.02) fail('有限でない座標または単位長でない法線があります。');
        bounds.expandByPoint(new Vector3(...p));
      }
      const indices = primitive.indices === undefined ? null : accessor(primitive.indices, 'SCALAR', [5121, 5123, 5125]);
      const count = indices?.count ?? positions.count;
      if (count % 3) fail('三角形の頂点数が3の倍数ではありません。');
      if (indices) for (let i = 0; i < indices.count; i++) if (indices.get(i) >= positions.count) fail('頂点の範囲外を指すインデックスがあります。');
      if (primitive.material !== undefined && !gltf.materials?.[primitive.material]) fail('存在しない材質を参照しています。');
      parts.push({ bounds, triangles: count / 3 }); vertices += positions.count; triangles += count / 3;
    }
    if (!parts.length) fail(`mesh ${meshIndex}: 描画する形状がありません。`);
    primitives.set(meshIndex, parts);
  }
  const worldBounds = new Box3(); let meshInstances = 0, sceneTriangles = 0;
  const visited = new Set();
  function visit(index, parent, ancestors) {
    const node = gltf.nodes?.[index];
    if (!node || ancestors.has(index) || visited.has(index)) fail('ノード参照が不正、循環、または重複しています。');
    if (node.skin !== undefined || node.weights) fail('変形するモデルはこの検査の対象外です。');
    visited.add(index);
    const local = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(new Vector3().fromArray(node.translation || [0, 0, 0]), new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]), new Vector3().fromArray(node.scale || [1, 1, 1]));
    if (!local.elements.every(Number.isFinite) || Math.abs(local.determinant()) < 1e-12) fail('ノードの変換行列が不正です。');
    const world = new Matrix4().multiplyMatrices(parent, local);
    if (node.mesh !== undefined) {
      const parts = primitives.get(node.mesh); if (!parts) fail('ノードが存在しないメッシュを参照しています。');
      for (const part of parts) { worldBounds.union(part.bounds.clone().applyMatrix4(world)); sceneTriangles += part.triangles; }
      meshInstances++;
    }
    for (const child of node.children || []) visit(child, world, new Set([...ancestors, index]));
  }
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  if (!scene?.nodes?.length) fail('既定シーンが空です。');
  for (const root of scene.nodes) visit(root, new Matrix4(), new Set());
  const size = worldBounds.getSize(new Vector3()).toArray();
  if (worldBounds.isEmpty() || !size.every(n => Number.isFinite(n) && n > 0)) fail('建物の実寸を測定できません。');
  const center = worldBounds.getCenter(new Vector3()).toArray();
  return { structuralCheck: 'passed', bytes: buffer.length, meshDefinitions: primitives.size, meshInstances, vertices, triangles, sceneTriangles,
    materials: (gltf.materials || []).map(m => ({ name: m.name || '(unnamed)', baseColor: m.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1] })),
    bounds: { min: worldBounds.min.toArray(), max: worldBounds.max.toArray(), size, center },
    originNearBottomCentre: Math.abs(worldBounds.min.y) < 0.03 && Math.abs(center[0]) < 0.03 && Math.abs(center[2]) < 0.03,
    scope: '埋め込みデータ・頂点・法線・インデックス・ノード変換・境界の静的検査。glTF仕様全体、正面方向、入口、見た目、描画速度は別途確認。境界はメッシュごとの外接箱を変換した保守的な測定。' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), reportArg = args.find(arg => arg.startsWith('--report=')), files = args.filter(arg => !arg.startsWith('--report='));
  if (!files.length) throw new Error('検査するGLBファイルを指定してください。');
  const results = files.map(file => {
    try { return { file, ...inspectTownModel(readFileSync(file)) }; }
    catch (error) { return { file, structuralCheck: 'failed', error: error.message }; }
  });
  if (reportArg) writeFileSync(reportArg.slice('--report='.length), JSON.stringify(results, null, 2) + '\n');
  for (const result of results) console.log(result.file, result.structuralCheck, result.bounds ? `${result.bounds.size.map(n => n.toFixed(2)).join(' × ')} m / ${result.sceneTriangles} triangles` : result.error);
  if (results.some(result => result.structuralCheck === 'failed')) process.exitCode = 1;
}
