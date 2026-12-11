import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import ASSETS from '../src/assets.json' with { type: 'json' };
import REGISTRY from '../src/data/model_expansion_registry.json' with { type: 'json' };
import LIBRARY from '../src/data/model_library.json' with { type: 'json' };
import { getModelDefault } from '../src/core/modelCatalog.js';
import { measureVisibleModel } from '../src/core/modelSizing.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { createDraftSnapshot, saveDraft, readDrafts } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { createSpatialWorld, getCollisionParts, isWalkable } from '../src/core/spatialGeometry.js';
import { loadGLBGeometry } from '../tools/load_glb_geometry.mjs';

// Frozen intake identities and metre-height targets catch remapped IDs and the
// existing building modelScale=1.6 accidentally being applied a second time.
const expectedByRole = {
  building: [['suburban/building-type-a', 7, 5], ['suburban/building-type-e', 8, 6.8], ['suburban/building-type-k', 9, 6.8], ['suburban/building-type-q', 10, 5.5], ['space/hangar_smallA', 11, 5]],
  tree: [['nature/tree_oak', 13, 5], ['nature/tree_pineTallA_detailed', 14, 6], ['nature/tree_palmDetailedTall', 15, 6]],
  plant: [['nature/plant_bushDetailed', 7, 1.2], ['nature/flower_redC', 8, .65], ['nature/crops_wheatStageB', 9, 1], ['nature/grass_large', 10, .5], ['nature/cactus_tall', 11, 1.8]],
  rock: [['nature/rock_tallA', 5, 2], ['nature/rock_largeD', 6, 1.2], ['space/rock_crystals', 7, 1.2]],
  prop: [['nature/tent_detailedOpen', 51, 2.2], ['nature/campfire_stones', 52, null], ['nature/log_stack', 53, .8], ['nature/sign', 54, 1.5], ['nature/statue_columnDamaged', 55, 2.8], ['nature/statue_ring', 56, 2.4], ['nature/canoe', 57, .6], ['suburban/fence', 58, 1.05], ['suburban/fence-low', 59, .65], ['suburban/planter', 60, .55], ['space/satelliteDish_detailed', 61, 2.5], ['space/machine_generator', 62, 1.3], ['space/machine_wireless', 63, 1.7], ['space/desk_computer', 64, 1], ['space/barrels_rail', 65, 1]],
  vehicle: [['space/rover', 3, 1]],
};
const expected = Object.entries(expectedByRole).flatMap(([role, rows]) => rows.map(([key, variant, height]) => ({ role, key, variant, height })));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const close = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-6, `${label}: ${actual} != ${wanted}`);
const vectorClose = (actual, wanted, label) => actual.forEach((value, axis) => close(value, wanted[axis], `${label}[${axis}]`));
const floor = { id: 'floor', role: 'ground', type: 'box', name: '床', pos: [0, -.1, 0], size: [160, .2, 100], rot: [0, 0, 0], variant: 1, material: 1 };
function makeObjects() {
  return validateObjects([floor, ...expected.map(({ key, role, variant }, index) => {
    const size = getModelDefault(role, variant).size;
    return { id: key, role, variant, name: LIBRARY[`${role}/${variant}`].label, type: 'box', material: 0, size, pos: [-56 + index % 8 * 16, size[1] / 2, -24 + Math.floor(index / 8) * 16], rot: [0, index % 3 * .3, 0] };
  })]);
}
function savedForms(objects) {
  const project = { objects, metadata: { game_mode: 'free', theme: 'モデル受入検査' }, logs: createEmptyLogs() };
  const snapshot = createDraftSnapshot(project, { inputText: '配置を調整', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false });
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  saveDraft(storage, { id: 'expansion', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  const restored = readDrafts(storage); assert.equal(restored.error, '');
  return {
    normalize: validateObjects(objects),
    jsonImport: validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects,
    aiModification: validateObjects(JSON.parse(serializeSceneForAI(objects))),
    autosave: restored.drafts[0].project.objects,
  };
}
function assertPreserved(before, after, form) {
  for (const wanted of before.filter(o => o.id !== 'floor')) {
    const actual = after.find(o => o.id === wanted.id); assert.ok(actual, `${form}: ${wanted.id}`);
    for (const key of ['role', 'variant', 'material', 'color', 'color2', 'color3', 'type']) assert.equal(actual[key], wanted[key], `${form}: ${wanted.id}.${key}`);
    for (const key of ['pos', 'size', 'rot']) vectorClose(actual[key], wanted[key], `${form}: ${wanted.id}.${key}`);
    assert.deepEqual(actual.modelDimensions, wanted.modelDimensions, `${form}: ${wanted.id}.modelDimensions`);
    assert.equal(actual.spatialAppearance, undefined, `${form}: native GLB must remain selected`);
  }
}

test('32 expansion identities append to the existing role IDs with intended real-world scale', () => {
  assert.equal(expected.length, 32); assert.equal(Object.keys(REGISTRY).length, 32);
  assert.equal(new Set(Object.values(REGISTRY).map(r => `${r.role}/${r.variant}`)).size, 32);
  for (const { key, role, variant, height } of expected) {
    assert.deepEqual({ role: REGISTRY[key].role, variant: REGISTRY[key].variant }, { role, variant }, key);
    const info = LIBRARY[`${role}/${variant}`], model = getModelDefault(role, variant);
    assert.ok(ASSETS.SEMANTIC_PREFABS[role].variants >= variant); assert.equal(info.intakeKey, key);
    assert.equal(model.path, `/${role}/${variant}.glb`); assert.equal(info.nativeMaterials, true);
    if (height !== null) close(model.size[1], height, `${key} height in metres`);
    else close(model.scale, 2, `${key} uniform scale`);
    model.size.forEach((value, axis) => close(value / model.bounds.size[axis], model.scale, `${key} uniform axis ${axis}`));
  }
});

test('all 32 distributed GLBs match hashes and measured bounds, keep materials and resolve every image/buffer locally', async () => {
  const checkedLicenses = new Set();
  for (const { key, role, variant } of expected) {
    const info = LIBRARY[`${role}/${variant}`], bytes = await readFile(new URL(`../public/${role}/${variant}.glb`, import.meta.url));
    assert.equal(hash(bytes), REGISTRY[key].sha256, key); assert.equal(hash(bytes), info.sha256, key); assert.equal(bytes.length, info.bytes);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67); assert.equal(bytes.readUInt32LE(4), 2); assert.equal(bytes.readUInt32LE(8), bytes.length);
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    assert.ok(json.materials?.length > 0, key);
    for (const buffer of json.buffers || []) assert.ok(!buffer.uri || buffer.uri.startsWith('data:'), `${key}: external buffer`);
    for (const image of json.images || []) {
      assert.ok(Number.isInteger(image.bufferView) || image.uri?.startsWith('data:image/'), `${key}: external image`);
      if (image.uri) assert.ok(Buffer.from(image.uri.split(',')[1], 'base64').length > 0, `${key}: empty image`);
    }
    for (const texture of json.textures || []) assert.ok(json.images[texture.source], `${key}: missing texture source`);
    assert.equal(info.license, 'CC0-1.0'); assert.match(info.source, /^https:\/\/kenney\.nl\/assets\//);
    if (!checkedLicenses.has(info.licenseFile)) {
      const license = await readFile(new URL(`../public/${info.licenseFile}`, import.meta.url), 'utf8');
      assert.match(license, /Creative Commons Zero|CC0/i); assert.match(license, /Kenney/i); checkedLicenses.add(info.licenseFile);
    }
    const scene = await loadGLBGeometry(bytes);
    try {
      const actual = measureVisibleModel(scene), wanted = getModelDefault(role, variant).bounds;
      vectorClose(actual.size, wanted.size, `${key} bounds`); vectorClose(actual.center, wanted.center, `${key} centre`); close(actual.minY, wanted.minY, `${key} minY`);
    } finally {
      scene.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material.dispose(); } });
    }
  }
  assert.equal(checkedLicenses.size, 3);
});

test('normalization, JSON import, AI modification and actual autosave preserve all 32 model choices, poses, dimensions and native materials', () => {
  const objects = makeObjects();
  for (const o of objects.filter(o => o.id !== 'floor')) { assert.equal(o.color, null); assert.equal(o.material, 0); }
  for (const [form, restored] of Object.entries(savedForms(objects))) assertPreserved(objects, restored, form);
  const tinted = objects.map(o => o.id === 'floor' ? o : { ...o, color: '#765432', color2: '#abcdef', color3: '#123456' });
  for (const [form, restored] of Object.entries(savedForms(tinted))) assertPreserved(tinted, restored, `explicit-colour ${form}`);
});

test('saved user-resized native models retain their dimensions through every saved form', () => {
  const objects = makeObjects().map(o => {
    if (o.id === 'floor') return o;
    const size = o.size.map(value => value * 1.15);
    return { ...o, size, pos: [o.pos[0], size[1] / 2, o.pos[2]] };
  });
  for (const [form, restored] of Object.entries(savedForms(objects))) assertPreserved(objects, restored, `resized ${form}`);
});

test('exterior-only houses and hangar are solid obstacles and do not promise a walkable interior', () => {
  for (const { role, variant, key } of expected.filter(o => o.role === 'building')) {
    assert.equal(LIBRARY[`${role}/${variant}`].interiorWalkable, false, key);
    const building = makeObjects().find(o => o.id === key);
    assert.equal(building.buildingPlacement, undefined); assert.equal(isWalkable(building), false);
    assert.deepEqual(getCollisionParts(building), [building]);
    const world = createSpatialWorld([floor, building]);
    assert.equal(world.blocked(building.pos[0], building.pos[2], 0), true, `${key}: interior blocked`);
    assert.equal(world.blocked(building.pos[0] + Math.max(...building.size) + 2, building.pos[2], 0), false);
  }
});

test('legacy role variants and the 48 prior furniture/factory model files remain compatible', async () => {
  for (const [role, maximum] of Object.entries({ building: 6, tree: 12, plant: 6, rock: 4, vehicle: 2, prop: 50 })) {
    for (let variant = 1; variant <= maximum; variant++) {
      assert.equal(getModelDefault(role, variant)?.path, `/${role}/${variant}.glb`);
      assert.ok(!Object.values(REGISTRY).some(r => r.role === role && r.variant === variant), `${role}/${variant} reused`);
    }
  }
  for (let variant = 3; variant <= 50; variant++) {
    const info = LIBRARY[`prop/${variant}`]; assert.ok(['furniture', 'factory'].includes(info.pack));
    const bytes = await readFile(new URL(`../public/prop/${variant}.glb`, import.meta.url)); assert.equal(hash(bytes), info.sha256);
  }
  for (const [variant, family] of [[3, 'bench'], [4, 'chair'], [6, 'sofa'], [11, 'desk'], [23, 'monitor'], [24, 'computerKeyboard']]) assert.equal(LIBRARY[`prop/${variant}`].family, family);
});
