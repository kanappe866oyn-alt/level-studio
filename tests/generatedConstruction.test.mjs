import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, MeshStandardMaterial, DoubleSide, Raycaster, Vector3, Scene } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { validateGeneratedProfile, profileIntersectsRect } from '../src/core/generatedProfile.js';
import { generatedPrimitiveGeometry } from '../src/core/generatedPrimitiveGeometry.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { createSpatialWorld, worldXZ, getBounds } from '../src/core/spatialGeometry.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectGeneratedSupport, describeGeneratedComposition } from '../src/core/generatedComposition.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { inspectGeneratedPassages } from '../src/core/requestedOpenings.js';
import { inspectGeneratedNamedColors } from '../src/core/generatedColors.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const floor = { id: 'g', name: '床', role: 'ground', type: 'box', pos: [0, -.1, 0], size: [24, .2, 24], rot: [0, 0, 0], variant: 1, material: 1 };
const part = (id, type, size, pos = [0, 1, 0]) => ({ id, name: id, role: 'prop', type, size, pos, rot: [0, 0, 0], surface: 'metal', color: '#336699', variant: 1, material: 0 });
const arch = { outline: [[-.5, -.5], [-.5, .5], [.5, .5], [.5, -.5], [.28, -.5], [.28, .15], [.2, .28], [0, .36], [-.2, .28], [-.28, .15], [-.28, -.5]], holes: [] };
const frame = { outline: [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], holes: [[[-.25, -.25], [-.25, .25], [.25, .25], [.25, -.25]]] };

test('dependencies attach an elevated body, lid and sideways pipe in any array order, without ground snapping collapsing them', () => {
  const leg = { ...part('leg', 'cylinder', [.5, 2, .5], [0, 1, 0]), supportId: 'g' };
  const body = { ...part('body', 'cylinder', [6, 4, 6]), attachment: { targetId: 'leg', anchor: [0, -.5, 0], targetAnchor: [0, .5, 0] } };
  const lid = { ...part('lid', 'cone', [6, 2, 6]), attachment: { targetId: 'body', anchor: [0, -.5, 0], targetAnchor: [0, .5, 0] } };
  const pipe = { ...part('pipe', 'cylinder', [.4, 3, .4]), rot: [0, 0, Math.PI / 2], attachment: { targetId: 'body', anchor: [0, .5, 0], targetAnchor: [.5, 0, 0] } };
  for (const raw of [[floor, lid, pipe, body, leg], [floor, leg, body, pipe, lid]]) {
    const built = assembleGeneration(raw, validateObjects(raw), { requirements: [] }); assert.deepEqual(built.issues, []);
    const parts = new Map(validateObjects(built.objects).map(o => [o.id, o]));
    assert.deepEqual(parts.get('body').pos, [0, 4, 0]); assert.deepEqual(parts.get('lid').pos, [0, 7, 0]);
    assert.ok(Math.abs(parts.get('pipe').pos[0] - 4.5) < 1e-8); assert.ok(Math.abs(parts.get('pipe').pos[1] - 4) < 1e-8);
    assert.deepEqual(inspectGeneratedSupport(built.objects), []);
  }
});

test('bad references, ambiguous coordinates and cycles fail without partly assembling valid branches', () => {
  const a = part('a', 'box', [1, 1, 1]), b = part('b', 'box', [1, 1, 1]);
  const link = targetId => ({ targetId, anchor: [0, -.5, 0], targetAnchor: [0, .5, 0] });
  for (const raw of [
    [floor, { ...a, attachment: link('missing') }],
    [floor, { ...a, attachment: link('b') }, { ...b, attachment: link('a') }],
    [floor, { ...a, attachment: link('g'), supportId: 'g' }],
    [floor, { ...a, attachment: { ...link('g'), anchor: [0, 2, 0] } }],
  ]) {
    const normalized = validateObjects(raw), before = structuredClone(normalized);
    const result = assembleGeneration(raw, normalized, { requirements: [] });
    assert.ok(result.issues.some(s => s.includes('attachment'))); assert.deepEqual(normalized, before);
  }
});

test('profiles reject self-intersection, crossing/nested holes and invalid normalization', () => {
  assert.deepEqual(validateGeneratedProfile(arch), arch); assert.deepEqual(validateGeneratedProfile(frame), frame);
  for (const invalid of [
    { outline: [[-.5, -.5], [.5, .5], [-.5, .5], [.5, -.5]], holes: [] },
    { ...frame, holes: [[[-.6, -.2], [-.6, .2], [.1, .2], [.1, -.2]]] },
    { ...frame, holes: [...frame.holes, [[-.1, -.1], [-.1, .1], [.1, .1], [.1, -.1]]] },
    { ...frame, outline: [[-.5, -.5], [.5, -.5], [.5, .5], [.5, .5], [-.5, .5]] },
    { outline: [[0, 0], [.2, 0], [0, .2]], holes: [] },
  ]) assert.throws(() => validateGeneratedProfile(invalid));
  for (const profile of [frame, { outline: [...frame.outline].reverse(), holes: frame.holes.map(h => [...h].reverse()) }]) {
    assert.equal(profileIntersectsRect(profile, -.1, .1, -.1, .1), false);
    assert.equal(profileIntersectsRect(profile, .3, .4, -.1, .1), true);
  }
});

test('an actual generated arch has a visible opening and permits walking through it, including after yaw rotation', () => {
  const geometry = generatedPrimitiveGeometry('extrusion', [8, 5, .6], arch), material = new MeshStandardMaterial({ side: DoubleSide });
  const mesh = new Mesh(geometry, material); mesh.position.y = 2.5; mesh.updateMatrixWorld();
  assert.equal(new Raycaster(new Vector3(0, 1, 10), new Vector3(0, 0, -1)).intersectObject(mesh).length, 0);
  assert.ok(new Raycaster(new Vector3(3.2, 1, 10), new Vector3(0, 0, -1)).intersectObject(mesh).length > 0);
  for (const yaw of [0, 1.1]) {
    const object = validateObjects([floor, { ...part('arch', 'extrusion', [8, 5, .6], [0, 2.5, 0]), profile: arch, rot: [0, yaw, 0] }]).find(o => o.id === 'arch');
    const world = createSpatialWorld([floor, object]);
    assert.equal(world.blocked(0, 0, 0), false);
    assert.equal(world.blocked(...worldXZ(object, 3.2, 0), 0), true);
    assert.equal(world.blocked(0, 0, 3.5), true);
    assert.deepEqual(inspectGeneratedSupport([floor, object]), []);
  }
  geometry.dispose(); material.dispose();
});

test('a recorded top-open gate cannot pass as a walkable entrance; an actual bottom-open arch can', () => {
  const topOpen = { outline: [[-.5, -.5], [-.5, .5], [-.2, .5], [-.2, 0], [.2, 0], [.2, .5], [.5, .5], [.5, -.5]], holes: [] };
  const make = profile => validateObjects([floor, { ...part('gate', 'extrusion', [4, 4, 1], [0, 2, 0]), name: 'アーチの門', profile }]);
  assert.equal(inspectGeneratedPassages(make(topOpen), '門を通って往復する。').length, 1);
  assert.deepEqual(inspectGeneratedPassages(make(arch), '門を通って往復する。'), []);
  assert.deepEqual(inspectGeneratedPassages(make(topOpen), '上から切り欠いた彫刻。'), []);
});

test('explicit floor support seats a root before attaching its upper parts, even if the AI also supplied an inconsistent top', () => {
  const root = { ...part('root', 'cylinder', [1, 1.6, 1], [0, .8, 0]), supportId: 'g', surfaceY: 1.7 };
  const top = { ...part('top', 'sphere', [2, 1, 2]), attachment: { targetId: 'root', anchor: [0, -.5, 0], targetAnchor: [0, .5, 0] } };
  const raw = [floor, root, top], built = assembleGeneration(raw, validateObjects(raw), { requirements: [] });
  assert.deepEqual(built.issues, []); assert.equal(built.objects.find(o => o.id === 'root').pos[1], .8); assert.equal(built.objects.find(o => o.id === 'top').pos[1], 2.1);
});

test('an elevated part with a contradictory floor reference is rejected instead of being dropped and buried', () => {
  const raw = [floor, { ...part('lens', 'cylinder', [2, .3, 2], [0, 3, 0]), supportId: 'g', surfaceY: 3.15 }];
  const built = assembleGeneration(raw, validateObjects(raw), { requirements: [] });
  assert.ok(built.issues.some(s => s.includes('矛盾'))); assert.equal(built.objects.find(o => o.id === 'lens').pos[1], 3);
  const gray = validateObjects([floor, { ...part('lens', 'cylinder', [2, .3, 2]), name: '青い曲面', color: '#88939e' }]);
  assert.equal(inspectGeneratedNamedColors(gray, '青い曲面を載せる。').length, 1);
  assert.deepEqual(inspectGeneratedNamedColors(gray.map(o => o.id === 'lens' ? { ...o, color: '#2288dd' } : o), '青い曲面を載せる。'), []);
  assert.deepEqual(inspectGeneratedNamedColors(gray, '無彩色の設備を作る。'), []);
});

test('curved colliders leave empty corners clear and rotated pipes use their actual orientation', () => {
  const cylinder = validateObjects([floor, part('c', 'cylinder', [4, 4, 4], [0, 2, 0])]).find(o => o.id === 'c');
  const world = createSpatialWorld([cylinder]);
  assert.equal(world.blocked(1.8, 1.8, 0), false); assert.equal(world.blocked(1.5, 1.5, 0), true);
  const sphere = { ...cylinder, type: 'sphere' }, cone = { ...cylinder, type: 'cone' };
  assert.equal(createSpatialWorld([sphere]).blocked(2.3, 0, 3), false);
  assert.equal(createSpatialWorld([cone]).blocked(1.5, 0, 3), false);
  const pipe = { ...cylinder, size: [.4, 4, .4], pos: [0, 1, 0], rot: [0, 0, Math.PI / 2] };
  const bounds = getBounds(pipe); assert.ok(Math.abs(bounds.maxX - 2) < 1e-8); assert.ok(Math.abs(bounds.maxY - 1.2) < 1e-8);
  assert.equal(createSpatialWorld([pipe]).blocked(1.5, 0, 0), true);
  assert.equal(createSpatialWorld([pipe]).blocked(0, 0, 1.3), false);
});

test('profile geometry survives AI edits, project import, autosave and actual binary GLB export with its opening intact', async () => {
  const objects = validateObjects([floor, { ...part('a', 'extrusion', [8, 5, .6], [0, 2.5, 0]), profile: frame }]);
  const project = { objects, metadata: { game_mode: 'free' }, logs: createEmptyLogs() }, snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false });
  const recovered = validateDraft({ id: 'profile', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  for (const saved of [validateObjects(JSON.parse(serializeSceneForAI(objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, recovered.project.objects]) assert.deepEqual(saved.find(o => o.id === 'a').profile, frame);
  const scene = new Scene(), geometry = generatedPrimitiveGeometry('extrusion', [8, 5, .6], frame), material = new MeshStandardMaterial({ color: '#336699', side: DoubleSide });
  const mesh = new Mesh(geometry, material); mesh.name = 'frame'; scene.add(mesh);
  const previous = globalThis.FileReader;
  globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); } };
  try {
    const loaded = (await new GLTFLoader().parseAsync(await new GLTFExporter().parseAsync(scene, { binary: true }), '')).scene; loaded.updateMatrixWorld(true);
    assert.equal(new Raycaster(new Vector3(0, 0, 10), new Vector3(0, 0, -1)).intersectObject(loaded, true).length, 0);
    assert.ok(new Raycaster(new Vector3(3, 0, 10), new Vector3(0, 0, -1)).intersectObject(loaded, true).length > 0);
    assert.equal(loaded.getObjectByName('frame').material.color.getHexString(), '336699');
  } finally { globalThis.FileReader = previous; geometry.dispose(); material.dispose(); }
});

test('floating assemblies are found without prescribing a density or filling intentional empty space', () => {
  const o = validateObjects([floor, part('floating', 'sphere', [2, 2, 2], [0, 8, 0])]);
  assert.equal(inspectGeneratedSupport(o).length, 1); assert.deepEqual(inspectGeneratedSupport(o, { allowFloating: true }), []);
  const report = describeGeneratedComposition(o); assert.ok(report.footprintFraction < .1); assert.equal(report.subjectCount, 1); assert.equal(report.passed, undefined);
});

test('repair input retains explicit materials and attachments even when a raw draft failed before normalization', () => {
  const raw = { ...part('bad-role', 'extrusion', [8, 5, .6]), role: 'door', profile: arch, attachment: { targetId: 'g', anchor: [0, -.5, 0], targetAnchor: [0, .5, 0] } };
  const saved = JSON.parse(serializeSceneForAI([raw]))[0];
  assert.equal(saved.role, 'door'); assert.equal(saved.surface, 'metal'); assert.deepEqual(saved.profile, arch); assert.deepEqual(saved.attachment, raw.attachment);
});

test('redundant surface and surfaceY on pure gameplay markers keep their colour and do not produce a physical part', () => {
  const raw = [floor, { ...part('start', 'box', [1, .1, 1], [0, .05, 5]), role: 'spawn', surface: 'paving', surfaceY: .05, color: '#00ffff' }];
  const built = assembleGeneration(raw, validateObjects(raw), { requirements: [] });
  assert.deepEqual(built.issues, []); const marker = built.objects.find(o => o.id === 'start');
  assert.equal(marker.spatialAppearance, undefined); assert.equal(marker.color, '#00ffff');
  assert.equal(createSpatialWorld(built.objects).blocked(0, 5, 0), false);
});
