import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshStandardMaterial } from 'three';
import { BUILDING_MATERIAL_SLOTS, supportsBuildingColors, finishBuildingMaterial, finishBuildingRoofMaterial, finishTerrainBuildingColors } from '../src/core/buildingAppearance.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('all actual kits tint roof meshes without tinting shared wall trim or vents', () => {
  for (const variant of [1, 2, 3]) {
    const buffer = readFileSync(new URL(`../public/building/${variant}.glb`, import.meta.url));
    const gltf = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)));
    let tinted = 0;
    for (const node of gltf.nodes.filter(n => n.mesh !== undefined)) {
      const material = new MeshStandardMaterial({ color: '#ffffff' });
      const changed = finishBuildingRoofMaterial(material, node.name.replaceAll(' ', '_'), { role: 'building', variant }, '#228877');
      if (changed) { tinted++; assert.equal(material.color.getHexString(), '228877'); }
      if (/vent|Rooftop control room/i.test(node.name)) assert.equal(changed, false);
      material.dispose();
    }
    assert.ok(tinted > 0, `variant ${variant} exposes a coloured roof`);
  }
});

test('the three actual public building kits expose tintable walls and trim; roofs are independently tintable where authored', () => {
  for (const variant of [1, 2, 3]) {
    const buffer = readFileSync(new URL(`../public/building/${variant}.glb`, import.meta.url));
    const gltf = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)));
    const slots = new Set();
    for (const authored of gltf.materials) {
      const material = new MeshStandardMaterial({ name: authored.name, color: '#556677', emissive: '#ff0000', emissiveIntensity: 0.5 });
      const handled = finishBuildingMaterial(material, ['#d8c7a7', '#a56c52', '#497b78']);
      if (Object.hasOwn(BUILDING_MATERIAL_SLOTS, authored.name)) {
        const slot = BUILDING_MATERIAL_SLOTS[authored.name]; slots.add(slot);
        assert.equal(handled, true); assert.equal(material.color.getHexString(), ['d8c7a7', 'a56c52', '497b78'][slot]);
        assert.equal(material.emissiveIntensity, 0); assert.equal(material.roughness, 0.9);
      } else { assert.equal(handled, false); assert.equal(material.color.getHexString(), '556677'); }
      material.dispose();
    }
    assert.ok(slots.has(0) && slots.has(2));
    assert.equal(slots.has(1), variant === 2);
  }
});

test('unsupported kits and uploaded custom models retain their original colour workflow', () => {
  assert.ok(supportsBuildingColors({ role: 'building', variant: 2 }));
  for (const o of [{ role:'tree',variant:2 }, {role:'building',variant:7}, {role:'building',variant:2,customModelUrl:'data:model/gltf-binary;base64,...'}]) assert.equal(supportsBuildingColors(o),false);
  const m = new MeshStandardMaterial({ name:'Warm plaster | house',color:'#445566' });
  finishBuildingMaterial(m,[]); assert.equal(m.color.getHexString(),'445566'); m.dispose();
});

test('colour finish preserves all 1719 objects and user edits, and persists through real import without changing collision data', () => {
  const project = JSON.parse(readFileSync(fixture('output/completion-project.json')));
  const original = structuredClone(project.objects), stage = { objects:project.objects };
  const finished = finishTerrainBuildingColors(stage), buildings = finished.objects.filter(o=>o.buildingPlacement);
  assert.equal(buildings.length,9); assert.ok(new Set(buildings.map(o=>o.color)).size>1);
  const withoutColors = list => list.map(({color,color2,color3,...o})=>o);
  assert.deepEqual(withoutColors(finished.objects),withoutColors(original)); assert.deepEqual(stage.objects,original);
  assert.deepEqual(finishTerrainBuildingColors(finished).objects,finished.objects);
  const edited = {...finished,objects:finished.objects.map(o=>o.id===buildings[0].id?{...o,color:'#112233',color2:'#445566',color3:'#778899'}:o)};
  assert.deepEqual(finishTerrainBuildingColors(edited).objects,edited.objects);
  const restored = validateProjectImport({...project,objects:finished.objects},ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  for(const model of buildings){const imported=restored.objects.find(o=>o.id===model.id);for(const key of ['color','color2','color3'])assert.equal(imported[key],model[key]);}
});
