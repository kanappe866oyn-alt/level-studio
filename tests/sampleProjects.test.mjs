import assert from 'node:assert/strict';
import { test } from 'node:test';
import { access } from 'node:fs/promises';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { validateObjects } from '../src/core/rules.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';

test('each sample is valid, uses shipped models, and can be restored without changing its dimensions', async () => {
  for (const scene of STARTER_SCENES) {
    const sample = createSampleProject(scene);
    const { objects } = validateProjectImport(sample.project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.ok(objects.length > 5);
    assert.deepEqual(objects, sample.project.objects);
    const counts = Object.fromEntries(ASSETS.MODE_CONFIG[scene.mode].roles.map(role => [role, objects.filter(object => object.role === role).length]));
    // A finished landscape replaces the flat ground with a terrain-shaped rock floor
    // (role landform). It is the floor: it must be a real surface, and loading it must
    // not make the editor add a phantom ground (validateObjects adds one only when no floor exists).
    const terrainFloor = objects.some(object => object.role === 'landform' && object.terrainProfile && object.size[0] > 8 && object.size[2] > 8);
    for (const role of ASSETS.MODE_CONFIG[scene.mode].requiredRoles) assert.ok(counts[role] || role === 'ground' && terrainFloor, `${scene.id}: missing ${role}`);
    assert.equal(validateObjects(objects).length, objects.length, `${scene.id}: loading adds an extra floor`);
    for (const [role, minimum] of Object.entries(ASSETS.MODE_CONFIG[scene.mode].minCounts || {})) assert.ok(counts[role] >= minimum);
    for (const object of objects) {
      assert.ok(ASSETS.MODE_CONFIG[scene.mode].roles.includes(object.role));
      if (ASSETS.SEMANTIC_PREFABS[object.role].hasModel) await access(new URL(`../public/${object.role}/${object.variant}.glb`, import.meta.url));
    }
    const restored = validateDraft({ id: scene.id, savedAt: new Date().toISOString(), ...createDraftSnapshot(sample.project, sample.editor) });
    assert.deepEqual(restored.project.objects, sample.project.objects);
    const copy = createSampleProject(scene);
    copy.project.objects[0].pos[0] = 999;
    assert.notEqual(sample.project.objects[0].pos[0], 999);
  }
});

test('ruins have a continuous route with every step within the player step height', () => {
  const sample = createSampleProject(STARTER_SCENES.find(scene => scene.id === 'ruins'));
  const route = sample.project.objects.filter(object => ['spawn', 'climb', 'platform', 'goal'].includes(object.role));
  for (let i = 1; i < route.length; i++) {
    const previous = route[i - 1], current = route[i];
    const rise = current.pos[1] + current.size[1] / 2 - previous.pos[1] - previous.size[1] / 2;
    assert.ok(rise <= 0.6 + 0.00001, `${previous.id} -> ${current.id}: ${rise}`);
    if (previous.role !== 'spawn') assert.ok(Math.abs(current.pos[2] - previous.pos[2]) <= (current.size[2] + previous.size[2]) / 2 + 0.00001, `${previous.id} -> ${current.id}: gap`);
  }
  assert.equal(sample.editor.dummyPos[1], 0);
  assert.ok(sample.editor.dummyPos[2] > 0);
});
