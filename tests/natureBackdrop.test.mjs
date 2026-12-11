import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, canonicalNaturePlan, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { getBounds, createSpatialWorld, boxesOverlap } from '../src/core/spatialGeometry.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('rear cliffs are supported outside the core stage and do not move its terrain, props or routes', () => {
  for (const variation of [{ width: 48, depth: 48, rise: 3, channelWidth: 10 }, { width: 80, depth: 80, rise: 1, waterEnabled: false }]) {
    const plan = { ...DEFAULT_NATURE_PLAN, ...variation, backdropEnabled: true };
    const scene = buildNature(plan), core = buildNature({ ...plan, backdropEnabled: false });
    assert.deepEqual(scene.objects.filter(o => !o.id.startsWith('nature_backdrop_')), core.objects);
    const foundation = scene.objects.find(o => o.id === 'nature_backdrop_ground');
    const bounds = getBounds(foundation), cliffs = scene.objects.filter(o => o.role === 'cliff');
    assert.equal(cliffs.length, 3);
    const world = createSpatialWorld(scene.objects);
    for (const cliff of cliffs) {
      const b = getBounds(cliff);
      assert.ok(b.maxZ < -plan.depth / 2);
      assert.ok(b.minX >= bounds.minX && b.maxX <= bounds.maxX && b.minZ >= bounds.minZ && b.maxZ <= bounds.maxZ);
      assert.equal(cliff.pos[1] - cliff.size[1] / 2, foundation.pos[1] + foundation.size[1] / 2);
      assert.equal(world.blocked(cliff.pos[0], cliff.pos[2], -2), true);
      assert.equal(cliff.modelDimensions.path, '/cliff/1.glb');
    }
    for (let i = 0; i < cliffs.length; i++) for (let j = i + 1; j < cliffs.length; j++) assert.equal(boxesOverlap(cliffs[i], cliffs[j]), false);
    const navigation = analyzeWalkability(scene.objects);
    assert.equal(navigation.status, 'checked', JSON.stringify(navigation));
    assert.equal(navigation.reachable.length, 3);
  }
});

test('rear cliff objects and their optional recipe survive JSON and draft recovery without rebuilding', () => {
  const plan = { ...DEFAULT_NATURE_PLAN, backdropEnabled: true }, scene = buildNature(plan);
  const project = { metadata: { game_mode: 'free', nature_plan: canonicalNaturePlan(plan) }, objects: scene.objects, logs: createEmptyLogs() };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects, project.objects);
  const editor = { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true };
  const draft = { id: 'backdrop', savedAt: new Date().toISOString(), ...createDraftSnapshot(project, editor) };
  const restored = validateDraft(JSON.parse(JSON.stringify(draft)));
  assert.equal(restored.project.metadata.nature_plan.backdropEnabled, true);
  assert.deepEqual(restored.project.objects, project.objects);
  assert.equal(analyzeWalkability(buildNature(plan, 'platforming').objects).status, 'checked');
});

test('legacy recipes omit rear cliffs, while invalid flags are rejected', () => {
  const old = { ...DEFAULT_NATURE_PLAN }; delete old.backdropEnabled;
  assert.equal(canonicalNaturePlan(old).backdropEnabled, false);
  assert.equal(buildNature(old).objects.some(o => o.id.startsWith('nature_backdrop_')), false);
  for (const value of [null, 1, 'true', {}]) assert.throws(() => canonicalNaturePlan({ ...old, backdropEnabled: value }));
});
