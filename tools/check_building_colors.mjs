import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Color } from 'three';
import { BUILDING_MATERIAL_SLOTS, supportsBuildingColors } from '../src/core/buildingAppearance.js';

const [projectPath, glbPath, reportPath] = process.argv.slice(2);
if (!projectPath || !glbPath || !reportPath) throw new Error('保存JSON・GLB・結果JSONのパスを指定してください。');
const project = JSON.parse(readFileSync(projectPath));
const parse = buffer => {
  assert.equal(buffer.readUInt32LE(0), 0x46546c67);
  return JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)));
};
const gltf = parse(readFileSync(glbPath)), checked = [];
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, message);
for (const object of project.objects.filter(o => o.buildingPlacement && supportsBuildingColors(o))) {
  const roots = gltf.nodes.filter(n => n.name === `[building]_${object.name}`);
  assert.equal(roots.length, 1, `${object.id}: exported root`);
  const indices = new Set();
  const visit = node => {
    if (node.mesh !== undefined) for (const p of gltf.meshes[node.mesh].primitives) indices.add(p.material);
    for (const child of node.children || []) visit(gltf.nodes[child]);
  };
  visit(roots[0]);
  const original = parse(readFileSync(new URL(`../public/building/${object.variant || 1}.glb`, import.meta.url)));
  const authored = new Map(original.materials.map(m => [m.name, m]));
  const slots = new Set(); let retained = 0;
  for (const index of indices) {
    const material = gltf.materials[index], slot = BUILDING_MATERIAL_SLOTS[material.name];
    const actual = material.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
    if (slot !== undefined) {
      const color = [object.color, object.color2, object.color3][slot];
      assert.ok(color, `${object.id}: colour slot ${slot}`);
      const expected = new Color(color).toArray();
      expected.forEach((value, axis) => near(actual[axis], value, `${object.id}: ${material.name} colour`));
      near(material.pbrMetallicRoughness.roughnessFactor, 0.9, `${object.id}: matte surface`);
      near(material.pbrMetallicRoughness.metallicFactor ?? 1, 0, `${object.id}: nonmetallic surface`);
      (material.emissiveFactor || [0, 0, 0]).forEach(value => near(value, 0, `${object.id}: no artificial glow`));
      slots.add(slot);
    } else {
      const source = authored.get(material.name); assert.ok(source, `${object.id}: authored untinted material`);
      const expected = source.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
      expected.forEach((value, axis) => near(actual[axis], value, `${object.id}: retain ${material.name}`));
      retained++;
    }
  }
  assert.ok(slots.has(0) && slots.has(2), `${object.id}: walls and trim exported`);
  assert.equal(slots.has(1), object.variant === 2, `${object.id}: roof where authored`);
  checked.push({ id: object.id, variant: object.variant, slots: [...slots].sort(), retainedMaterials: retained });
}
assert.ok(checked.length > 0);
writeFileSync(reportPath, JSON.stringify({ projectPath, glbPath, passed: true, checked }, null, 2));
console.log(`建物${checked.length}棟の配色・艶・発光と、窓・奥まった部分の元の配色をGLB内で確認しました。`);
