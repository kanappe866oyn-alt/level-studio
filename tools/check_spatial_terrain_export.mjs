import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { Box3, BoxGeometry, Matrix4, Vector3, Quaternion, BufferGeometry, Float32BufferAttribute } from 'three';
import { rockStrataColors, finishRockStrataGeometry } from '../src/core/rockStrataGeometry.js';
import { createSpatialWallGeometry, createSpatialRailingGeometry, hasSpatialWallCourses, hasSpatialWallPanels, hasMutedRailingPosts } from '../src/core/spatialWallGeometry.js';
import { isSpatialRailing } from '../src/core/railingParts.js';
import { TERRAIN_DISTRICTS } from '../src/core/terrainMaterials.js';
import { terrainMasonryColors, terrainSurfaceColors, terrainSurfaceUVs } from '../src/core/natureAppearance.js';

const detailedFinish = process.argv.includes('--wall-finish');
const paths = process.argv.slice(2).filter(arg => arg !== '--wall-finish');
if (paths.length && paths.length !== 3) throw new Error('保存JSON、GLB、検査結果JSONの3つのパスを指定してください。');
const [projectPath, glbPath, reportPath] = paths.length ? paths : ['output/spatial-terrain-browser.json', 'output/spatial-terrain-foundation.glb', 'output/spatial-terrain-export-report.json'];
const project = JSON.parse(readFileSync(projectPath, 'utf8'));
validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
const buffer = readFileSync(glbPath);
assert.equal(buffer.readUInt32LE(0), 0x46546c67);
const length = buffer.readUInt32LE(12), binaryStart = 28 + length;
const gltf = JSON.parse(buffer.subarray(20, 20 + length).toString());
// Display names may repeat (for example, two different rocks beside one area).
// Match the exported instance by its placement as well as its label.
const findObjectNode = object => {
  let matches = gltf.nodes.filter(n => n.name === `[${object.role}]_${object.name}`).filter(n => {
    const position = n.matrix ? n.matrix.slice(12, 15) : (n.translation || [0, 0, 0]);
    return position.every((v, i) => Math.abs(v - object.pos[i]) < 0.00001);
  });
  // Crossing beams can legitimately share a label, centre and rotation.
  // Distinguish their local mesh extents before the full vertex comparison.
  if (matches.length > 1) matches = matches.filter(n => {
    if (!Number.isInteger(n.mesh)) return true;
    const accessors = gltf.meshes[n.mesh].primitives.map(p => gltf.accessors[p.attributes.POSITION]);
    return object.size.every((value, axis) => {
      const low = Math.min(...accessors.map(a => a.min[axis])), high = Math.max(...accessors.map(a => a.max[axis]));
      return Math.abs(high - low - value) < 0.0001;
    });
  });
  assert.equal(matches.length, 1, `${object.id}: unique exported instance`);
  return matches[0];
};
const checked = [];
for (const object of project.objects.filter(o => o.terrainProfile)) {
  const node = findObjectNode(object);
  assert.ok(node, object.id);
  const meshNode = (node.children || []).map(i => gltf.nodes[i]).find(n => Number.isInteger(n.mesh));
  assert.ok(meshNode, `${object.id}: actual terrain mesh`);
  if (object.terrainProfile.surfaceMaterial) {
    const primitives = gltf.meshes[meshNode.mesh].primitives;
    for (const primitive of primitives) {
      const material = gltf.materials[primitive.material];
      assert.ok(material.pbrMetallicRoughness?.baseColorTexture, `${object.id}: exported surface texture`);
      assert.ok(material.normalTexture, `${object.id}: exported normal texture`);
    }
    const top = gltf.materials[primitives[0].material];
    const kind = object.terrainProfile.rockMass ? 'granite' : object.terrainProfile.surfaceMaterial;
    assert.equal(gltf.textures[top.pbrMetallicRoughness.baseColorTexture.index].name, `nature:${kind}:color`);
    assert.equal(gltf.textures[top.normalTexture.index].name, `nature:${kind}:normal`);
    if (object.terrainProfile.rockMass) for (const p of primitives) assert.equal(gltf.materials[p.material].normalTexture.scale, 0.12);
  }
  const accessor = gltf.accessors[gltf.meshes[meshNode.mesh].primitives[0].attributes.POSITION];
  const view = gltf.bufferViews[accessor.bufferView];
  assert.equal(accessor.componentType, 5126);
  const sourceData = terrainMeshData(object), stratified = object.terrainProfile.rockStrata;
  const expand = (values, components) => stratified ? sourceData.indices.flatMap(i => values.slice(i * components, (i + 1) * components)) : values;
  const expected = expand(sourceData.positions, 3);
  assert.equal(accessor.count * 3, expected.length);
  for (let i = 0; i < accessor.count; i++) for (let k = 0; k < 3; k++) {
    const offset = binaryStart + (view.byteOffset || 0) + (accessor.byteOffset || 0) + i * (view.byteStride || 12) + k * 4;
    assert.ok(Math.abs(buffer.readFloatLE(offset) - expected[i * 3 + k]) < 0.00001, `${object.id}: exported vertex ${i}:${k}`);
  }
  if (object.terrainProfile.sideMaterial === 'masonry' || object.terrainProfile.surfaceBlend === 'slope' || stratified) {
    const data = terrainMeshData(object), primitive = gltf.meshes[meshNode.mesh].primitives[0];
    for (const [attribute, expected, components] of [
      ['COLOR_0', expand(stratified ? rockStrataColors(data, object) : object.terrainProfile.sideMaterial === 'masonry' ? terrainMasonryColors(data, object) : terrainSurfaceColors(data, object), 3), 3], ['TEXCOORD_0', expand(terrainSurfaceUVs(data, object), 2), 2],
    ]) {
      const a = gltf.accessors[primitive.attributes[attribute]], v = gltf.bufferViews[a.bufferView];
      assert.equal(a.componentType, 5126);
      assert.equal(a.count * components, expected.length);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < components; k++) {
        const offset = binaryStart + (v.byteOffset || 0) + (a.byteOffset || 0) + i * (v.byteStride || components * 4) + k * 4;
        assert.ok(Math.abs(buffer.readFloatLE(offset) - expected[i * components + k]) < 0.00001, `${object.id}: ${attribute} ${i}:${k}`);
      }
    }
  }
  if (stratified) {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(sourceData.positions, 3)); g.setIndex(sourceData.indices); g.computeVertexNormals();
    const finished = finishRockStrataGeometry(g, object), normals = finished.attributes.normal.array;
    const a = gltf.accessors[gltf.meshes[meshNode.mesh].primitives[0].attributes.NORMAL], v = gltf.bufferViews[a.bufferView];
    assert.equal(a.count * 3, normals.length);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) {
      const offset = binaryStart + (v.byteOffset || 0) + (a.byteOffset || 0) + i * (v.byteStride || 12) + k * 4;
      assert.ok(Math.abs(buffer.readFloatLE(offset) - normals[i * 3 + k]) < 1e-5, `${object.id}: facet normal ${i}:${k}`);
    }
    finished.dispose();
  }
  checked.push({ id: object.id, vertices: accessor.count, rise: object.terrainProfile.grade || 0, ...(object.terrainProfile.sideMaterial === 'masonry' ? { masonry: true } : {}) });
}
assert.equal(checked.length, project.objects.filter(o => o.terrainProfile).length);
const nativeModels = [];
for (const object of project.objects.filter(o => o.modelGrounding || o.buildingPlacement)) {
  const root = findObjectNode(object);
  assert.ok(root, object.id);
  const bounds = new Box3(), point = new Vector3();
  const visit = (index, parent) => {
    const node = gltf.nodes[index], local = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(new Vector3().fromArray(node.translation || [0, 0, 0]), new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]), new Vector3().fromArray(node.scale || [1, 1, 1]));
    const matrix = new Matrix4().multiplyMatrices(parent, local);
    if (node.mesh !== undefined) for (const primitive of gltf.meshes[node.mesh].primitives) {
      const a = gltf.accessors[primitive.attributes.POSITION], view = gltf.bufferViews[a.bufferView];
      assert.equal(a.componentType, 5126);
      for (let i = 0; i < a.count; i++) {
        const offset = binaryStart + (view.byteOffset || 0) + (a.byteOffset || 0) + i * (view.byteStride || 12);
        point.set(buffer.readFloatLE(offset), buffer.readFloatLE(offset + 4), buffer.readFloatLE(offset + 8)).applyMatrix4(matrix);
        bounds.expandByPoint(point);
      }
    }
    for (const child of node.children || []) visit(child, matrix);
  };
  for (const child of root.children || []) visit(child, new Matrix4());
  const size = bounds.getSize(new Vector3()).toArray(), centre = bounds.getCenter(new Vector3()).toArray();
  size.forEach((v, i) => assert.ok(Math.abs(v - object.size[i]) < 0.001, `${object.id}: native mesh dimension ${i}`));
  centre.forEach(v => assert.ok(Math.abs(v) < 0.001, `${object.id}: centred native mesh`));
  nativeModels.push({ id: object.id, path: object.modelDimensions.path, size, centred: true });
}
const wallCourses = [];
const railings = [];
for (const object of project.objects.filter(isSpatialRailing)) {
  const node = findObjectNode(object), mesh = gltf.meshes[node.mesh];
  assert.equal(mesh.primitives.length, 1, `${object.id}: one railing material`);
  const palette = TERRAIN_DISTRICTS[object.spatialAppearance.district];
  const expected = createSpatialRailingGeometry(object.size, [object.color, palette.crown, palette.foot], object.spatialAppearance.railingAxis, detailedFinish && hasMutedRailingPosts(object));
  for (const [attribute, name] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['COLOR_0', 'color']]) {
    const actual = gltf.accessors[mesh.primitives[0].attributes[attribute]], view = gltf.bufferViews[actual.bufferView], values = expected.attributes[name];
    assert.equal(actual.componentType, 5126); assert.equal(actual.count, values.count);
    for (let i = 0; i < actual.count; i++) for (let k = 0; k < 3; k++) {
      const offset = binaryStart + (view.byteOffset || 0) + (actual.byteOffset || 0) + i * (view.byteStride || 12) + k * 4;
      assert.ok(Math.abs(buffer.readFloatLE(offset) - values.array[i * 3 + k]) < 1e-5, `${object.id}: railing ${attribute}`);
    }
  }
  assert.ok(gltf.materials[mesh.primitives[0].material].pbrMetallicRoughness.baseColorTexture);
  railings.push({ id: object.id, vertices: expected.attributes.position.count }); expected.dispose();
}
for (const object of project.objects.filter(hasSpatialWallCourses)) {
  const node = findObjectNode(object), mesh = gltf.meshes[node.mesh];
  assert.ok(mesh, `${object.id}: finished wall mesh`);
  assert.equal(mesh.primitives.length, 1, `${object.id}: one material for all painted courses`);
  const palette = TERRAIN_DISTRICTS[object.spatialAppearance.district];
  const expected = createSpatialWallGeometry(object.size, [object.color, palette.crown, palette.foot], detailedFinish && hasSpatialWallPanels(object)), positions = expected.attributes.position;
  const a = gltf.accessors[mesh.primitives[0].attributes.POSITION], view = gltf.bufferViews[a.bufferView];
  assert.equal(a.componentType, 5126); assert.equal(a.count, positions.count);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) {
    const offset = binaryStart + (view.byteOffset || 0) + (a.byteOffset || 0) + i * (view.byteStride || 12) + k * 4;
    assert.ok(Math.abs(buffer.readFloatLE(offset) - positions.array[i * 3 + k]) < 0.00001, `${object.id}: wall course vertex`);
  }
  const primitive = mesh.primitives[0], material = gltf.materials[primitive.material].pbrMetallicRoughness;
  assert.ok(material.baseColorTexture, `${object.id}: course texture`);
  assert.deepEqual(material.baseColorFactor || [1, 1, 1, 1], [1, 1, 1, 1]);
  const colors = gltf.accessors[primitive.attributes.COLOR_0], colorView = gltf.bufferViews[colors.bufferView];
  assert.equal(colors.componentType, 5126); assert.equal(colors.count, positions.count);
  for (let i = 0; i < colors.count; i++) for (let k = 0; k < 3; k++) {
    const offset = binaryStart + (colorView.byteOffset || 0) + (colors.byteOffset || 0) + i * (colorView.byteStride || 12) + k * 4;
    assert.ok(Math.abs(buffer.readFloatLE(offset) - expected.attributes.color.array[i * 3 + k]) < 1e-6, `${object.id}: exported course colour`);
  }
  wallCourses.push({ id: object.id, district: object.spatialAppearance.district, courses: 3, materials: 1 });
  expected.dispose();
}
const bridgeSupports = [], streetGateways = [], buildingCanopies = [], plazaCovers = [], marketStalls = [], pathScreens = [], frontGardens = [];
for (const object of project.objects.filter(o => o.spatialAppearance?.category === 'support' || o.spatialAppearance?.moduleId === 'building_front_garden' && o.role === 'wall' || o.spatialAppearance?.moduleId === 'street_gateway' || ['plaza_cover_', 'plaza_street_', 'path_screen_'].some(prefix => o.spatialAppearance?.moduleId?.startsWith(prefix)) && !hasSpatialWallCourses(o))) {
  const node = findObjectNode(object), mesh = gltf.meshes[node.mesh];
  assert.ok(mesh, `${object.id}: structural mesh`);
  const expected = new BoxGeometry(...object.size);
  for (const [attribute, name] of [['POSITION', 'position'], ['NORMAL', 'normal']]) {
    const a = gltf.accessors[mesh.primitives[0].attributes[attribute]], v = gltf.bufferViews[a.bufferView];
    const values = expected.attributes[name];
    assert.equal(a.componentType, 5126); assert.equal(a.count, values.count);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) {
      const offset = binaryStart + (v.byteOffset || 0) + (a.byteOffset || 0) + i * (v.byteStride || 12) + k * 4;
      assert.ok(Math.abs(buffer.readFloatLE(offset) - values.array[i * 3 + k]) < 1e-5, `${object.id}: structural ${attribute}`);
    }
  }
  assert.ok(gltf.materials[mesh.primitives[0].material].pbrMetallicRoughness.baseColorTexture);
  // Instance placement and rotation are as important as each local box.
  const matrix = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(new Vector3().fromArray(node.translation || [0, 0, 0]), new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]), new Vector3().fromArray(node.scale || [1, 1, 1]));
  const expectedMatrix = new Matrix4().makeRotationY(object.rot?.[1] || 0).setPosition(...object.pos);
  matrix.elements.forEach((v, i) => assert.ok(Math.abs(v - expectedMatrix.elements[i]) < 1e-5, `${object.id}: structural transform`));
  (object.spatialAppearance?.moduleId === 'building_front_garden' ? frontGardens : object.spatialAppearance?.moduleId === 'street_gateway' ? streetGateways : object.spatialAppearance?.moduleId === 'building_canopy' ? buildingCanopies : object.spatialAppearance?.moduleId?.startsWith('plaza_cover_') ? plazaCovers : object.spatialAppearance?.moduleId?.startsWith('plaza_street_') ? marketStalls : object.spatialAppearance?.moduleId?.startsWith('path_screen_') ? pathScreens : bridgeSupports).push({ id: object.id, size: object.size });
  expected.dispose();
}
const report = { source: glbPath, projectSource: projectPath, bytes: buffer.length, detailedFinish, checked, nativeModels, wallCourses, railings, bridgeSupports, streetGateways, buildingCanopies, plazaCovers, marketStalls, pathScreens, frontGardens, providerRequests: 0,
  scope: '実画面から保存した全地形の全頂点が、歩行に使用する三角形データと一致することを確認。' };
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(`GLB: ${checked.length} terrain meshes match walking geometry; ${wallCourses.length} finished walls; ${railings.length} railings; ${buffer.length} bytes`);
