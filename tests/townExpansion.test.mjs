import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createTerrainSpatialPlan, spatialPlanningPrompt } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { buildingKit } from '../src/core/buildingKit.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { getCollisionParts, createSpatialWorld, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { finishBuildingMaterial, finishBuildingRoofMaterial } from '../src/core/buildingAppearance.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { buildAssetKnowledgeText } from '../src/core/assetPrompt.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

function stageFor(variants, side = 'south') {
  const plan = createTerrainSpatialPlan();
  plan.areas = plan.areas.slice(0, 3); plan.connections = plan.connections.slice(0, 2);
  plan.requirements = { minimumRoutes: 1, sightlines: [] };
  if (side === 'west') plan.areas.forEach(a => { a.level = 1; });
  plan.buildings = [{ id: 'town', from: side === 'north' ? 'goal' : side === 'south' ? 'entry' : 'centre', side, variant: variants[0], variants, approachLength: 2 }];
  return buildSpatialStage(plan);
}

test('authored materials load with GLTFLoader and wall/roof/base colours leave glass and timber intact', async () => {
  for (const variant of [4, 5, 6]) {
    const file = await readFile(new URL(`../public/building/${variant}.glb`, import.meta.url));
    const scene = (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')).scene;
    const slots = new Set();
    scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const authored of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const material = authored.clone(), before = material.color.getHexString();
        const handled = finishBuildingMaterial(material, ['#ccaa88', '#775544', '#888077']);
        const roof = finishBuildingRoofMaterial(material, mesh.name, { role: 'building', variant }, '#775544');
        if (['wall_plaster', 'roof_tile', 'base_stone'].includes(material.name)) {
          slots.add(material.name); assert.ok(handled);
          assert.equal(material.color.getHexString(), { wall_plaster: 'ccaa88', roof_tile: '775544', base_stone: '888077' }[material.name]);
        } else { assert.equal(handled, false); assert.equal(material.color.getHexString(), before); }
        assert.equal(roof, material.name === 'roof_tile');
        material.dispose();
      }
    });
    assert.equal(slots.size, 3);
    assert.equal(getModelDefault('building', variant).scale, 1, 'metre assets avoid double enlargement');
  }
  const material = new MeshStandardMaterial({ name: 'roof_tile' });
  assert.equal(finishBuildingRoofMaterial(material, 'Roof', { role: 'building', variant: 6, customModelUrl: 'data:...' }, '#ffffff'), false);
  material.dispose();
});

test('actual controller walks single and mixed town frontages in both directions and all orientations', () => {
  for (const variants of [[4], [5], [6], [4, 5, 6], [2, 5, 4]]) for (const side of ['north', 'south', 'east', 'west']) {
    const stage = stageFor(variants, side), checks = inspectBuildingApproaches(stage), world = createSpatialWorld(stage.objects);
    assert.ok(checks.every(c => c.passed), JSON.stringify({ variants, side, checks }));
    for (const check of checks) for (const reverse of [false, true]) {
      const route = reverse ? [...check.waypoints].reverse() : check.waypoints;
      let state = { ...route[0], vy: 0 };
      for (let j = 1; j < route.length; j++) {
        const a = route[j - 1], b = route[j], steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05));
        for (let k = 0; k < steps; k++) state = advanceWalker(world, state, (b.x - a.x) / steps, (b.z - a.z) / steps, 0.01);
      }
      for (let k = 0; k < 40; k++) state = advanceWalker(world, state, 0, 0, 0.01);
      const end = route.at(-1);
      assert.ok(Math.hypot(state.x - end.x, state.y - end.y, state.z - end.z) < 0.035, JSON.stringify({ variants, side, reverse, state, end }));
    }
  }
});

test('registered entrance steps use actual geometry and closed walls block placed and manually inserted buildings', () => {
  for (const variant of [4, 5, 6]) {
    const stage = stageFor([variant]), model = stage.objects.find(o => o.buildingPlacement);
    const kit = buildingKit(variant), parts = getCollisionParts(model), bottom = model.pos[1] - model.size[1] / 2;
    for (const step of kit.collisionParts.filter(p => p.role === 'platform')) {
      const [x, z] = worldXZ(model, (step.min[0] + step.max[0]) / 2, (step.min[2] + step.max[2]) / 2);
      assert.ok(parts.some(p => p.role === 'platform' && Math.abs(p.pos[1] + p.size[1] / 2 - bottom - step.max[1]) < 1e-6 && Math.hypot(p.pos[0] - x, p.pos[2] - z) < 1e-6));
    }
    assert.ok(parts.some(p => p.role === 'wall'));
    const manual = { ...model }; delete manual.buildingPlacement;
    assert.deepEqual(getCollisionParts(manual), parts);
    const [x, z] = worldXZ(model, 0, 0);
    assert.ok(createSpatialWorld([model]).blocked(x, z, bottom + 0.3));
    assert.deepEqual(getCollisionParts({ ...manual, customModelUrl: 'data:...' }), [{ ...manual, customModelUrl: 'data:...' }]);
  }
});

test('JSON import and draft recovery preserve mixed town models, colours and entrance routes', () => {
  const stage = stageFor([4, 5, 6]), project = { objects: stage.objects, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true });
  const restored = validateDraft({ id: 'town', savedAt: new Date().toISOString(), ...snapshot });
  for (const objects of [imported.objects, restored.project.objects]) {
    assert.deepEqual(objects.filter(o => o.buildingPlacement).map(o => o.variant), [4, 5, 6]);
    assert.ok(inspectBuildingApproaches({ ...stage, objects }).every(c => c.passed));
  }
});

test('new recipes expose all three town buildings while old recipes retain their original models; AI receives names and dimensions', () => {
  const variants = new Set();
  for (let seed = 0; seed < 96; seed++) {
    const current = createProceduralTerrainLayout(seed, { version: 37 }).plan;
    for (const plot of current.buildings) for (const variant of plot.variants || [plot.variant]) variants.add(variant);
    const old = createProceduralTerrainLayout(seed, { version: 36 }).plan;
    assert.ok(old.buildings.every(p => (p.variants || [p.variant]).every(v => v <= 3)));
  }
  for (const variant of [4, 5, 6]) assert.ok(variants.has(variant));
  const prompt = spatialPlanningPrompt('店舗と町家のある街', 'harbor');
  assert.match(prompt, /variant4=店舗付き住宅/); assert.match(prompt, /variant5は幅7.55m/);
  assert.match(buildAssetKnowledgeText(['building'], { compact: true }), /variant=6.*小さな倉庫/);
});
