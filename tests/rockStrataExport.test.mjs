import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Scene } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import { terrainSurfaceUVs } from '../src/core/natureAppearance.js';
import { rockStrataColors, finishRockStrataGeometry } from '../src/core/rockStrataGeometry.js';

test('offline GLB export retains actual saved rock vertices, facets, UVs, colors and placement', async () => {
  // Node supplies Blob; FileReader is only an adapter for the exporter buffer.
  // This verifies geometry, not browser download UI or texture embedding.
  const previous = globalThis.FileReader;
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); }
  };
  const scene = new Scene(), geometries = [];
  const project = JSON.parse(fs.readFileSync(fixture('output/rock-strata-browser.json')));
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  try {
    for (const o of project.objects.filter(o => o.terrainProfile?.rockStrata)) {
      const data = terrainMeshData(o), base = new BufferGeometry();
      for (const [name, values, count] of [['position', data.positions, 3], ['uv', terrainSurfaceUVs(data, o), 2], ['color', rockStrataColors(data, o), 3]]) base.setAttribute(name, new Float32BufferAttribute(values, count));
      base.setIndex(data.indices); base.addGroup(0, data.topIndexCount, 0); base.addGroup(data.topIndexCount, data.indices.length - data.topIndexCount, 1); base.computeVertexNormals();
      const g = finishRockStrataGeometry(base, o), root = new Group(); root.name = o.id; root.position.fromArray(o.pos);
      root.add(new Mesh(g, [material, material])); scene.add(root); geometries.push(g);
    }
    assert.equal(geometries.length, 2);
    const result = Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true }));
    const jsonLength = result.readUInt32LE(12), gltf = JSON.parse(result.subarray(20, 20 + jsonLength));
    const binaryStart = 28 + jsonLength;
    for (const [i, geometry] of geometries.entries()) {
      const root = gltf.nodes.find(n => n.name === scene.children[i].name), child = gltf.nodes[root.children[0]], mesh = gltf.meshes[child.mesh];
      assert.deepEqual(root.matrix ? root.matrix.slice(12, 15) : root.translation, scene.children[i].position.toArray());
      for (const [gltfName, attrName] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['COLOR_0', 'color'], ['TEXCOORD_0', 'uv']]) {
        const a = gltf.accessors[mesh.primitives[0].attributes[gltfName]], view = gltf.bufferViews[a.bufferView], expected = geometry.attributes[attrName];
        assert.equal(a.count, expected.count); assert.equal(a.componentType, 5126);
        for (let j = 0; j < a.count; j++) for (let k = 0; k < expected.itemSize; k++) {
          const offset = binaryStart + (view.byteOffset || 0) + (a.byteOffset || 0) + j * (view.byteStride || expected.itemSize * 4) + k * 4;
          assert.ok(Math.abs(result.readFloatLE(offset) - expected.array[j * expected.itemSize + k]) < 1e-6);
        }
      }
    }
    fs.writeFileSync('output/rock-strata-geometry.glb', result);
    fs.writeFileSync('output/rock-strata-geometry-export-report.json', JSON.stringify({ passed: true, bytes: result.length, mountains: 2,
      scope: 'Offline GLB geometry-only integration check of actual browser-saved rock mountains. Position, crease normals, UV, color and placement; excludes texture embedding and the full-scene browser download UI.' }, null, 2));
  } finally {
    globalThis.FileReader = previous; geometries.forEach(g => g.dispose()); material.dispose();
  }
});
