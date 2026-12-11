import { fixture, hasFixture } from './support/fixtures.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { normalizeAtmosphere, resolveAtmosphere, sunDirection, atmosphereFog } from '../src/core/stageAtmosphere.js';
import { getModeSchemas } from '../src/core/generationSchemas.js';
import { buildGenerationPrompt } from '../src/core/generationPrompt.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const custom = { mode: 'custom', horizon_color: '#C9D1D3', zenith_color: '#9fb0b8', fog_amount: 0.7, sun_color: '#e8eef0', sun_elevation: 35, sun_azimuth: 250, brightness: 0.85 };

test('only a custom atmosphere with a usable horizon colour is kept, and its numbers are clamped', () => {
  assert.equal(normalizeAtmosphere(undefined), null);
  assert.equal(normalizeAtmosphere({ mode: 'preserve' }), null);
  assert.equal(normalizeAtmosphere({ mode: 'custom', horizon_color: 'grey' }), null);
  const kept = normalizeAtmosphere(custom);
  assert.equal(kept.horizon_color, '#c9d1d3');
  const wild = normalizeAtmosphere({ ...custom, fog_amount: 9, brightness: -3, sun_elevation: 200, sun_color: 'x', zenith_color: undefined });
  assert.deepEqual([wild.fog_amount, wild.brightness, wild.sun_elevation, wild.sun_color, wild.zenith_color], [1, 0.25, 85, '#fff1d8', '#c9d1d3']);
  assert.equal(normalizeAtmosphere({ mode: 'custom', horizon_color: '#112233' }).brightness, 1);
});

test('sun direction is a unit vector pointing up for positive elevation; fog never exceeds the stage default', () => {
  const [x, y, z] = sunDirection({ sun_elevation: 30, sun_azimuth: 90 });
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9 && y > 0 && x > 0.8 && Math.abs(z) < 1e-9);
  const base = { fogNear: 80, fogFar: 180, gridFade: 80, camFar: 1000 };
  assert.equal(atmosphereFog({ fog_amount: 0 }, base, 60), base);
  const thick = atmosphereFog({ fog_amount: 0.8 }, base, 60);
  assert.ok(thick.fogFar < base.fogFar && thick.fogNear < thick.fogFar && thick.camFar === 1000);
  assert.ok(atmosphereFog({ fog_amount: 0.3 }, base, 600).fogFar <= base.fogFar);
});

test('new free generation asks the AI for an atmosphere and says to leave undescribed scenes alone', () => {
  const schema = getModeSchemas('free').fullObjectsSchema;
  assert.ok(schema.properties.atmosphere);
  assert.ok(schema.required.includes('atmosphere'));
  assert.match(buildGenerationPrompt({ request: '霧の森', theme: '森', mode: 'free' }), /atmosphere.*描写がなければmode=preserve/s);
});

// (2026-12-10, docs chapter 71) skipped when the saved stage is missing
test('a stored atmosphere survives project import and autosave, and a missing one stays absent', { skip: hasFixture('output/ground-fit/lounge.project.json') ? false : 'output/ground-fit/lounge.project.json is missing: the saved stage came from the real AI (Gemini) and was lost with output/ on 2026-12-09; it cannot be made again without calling the AI' }, async () => {
  const project = JSON.parse(await readFile(fixture('output/ground-fit/lounge.project.json'), 'utf8'));
  assert.equal(resolveAtmosphere(project.metadata.design_rationale), null);
  const withAtmosphere = structuredClone(project);
  withAtmosphere.metadata.design_rationale.generation_atmosphere = normalizeAtmosphere(custom);
  const imported = validateProjectImport(structuredClone(withAtmosphere), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.ok(imported.objects.length);
  const snapshot = createDraftSnapshot(withAtmosphere, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false });
  const restored = validateDraft({ id: 'a', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  assert.deepEqual(resolveAtmosphere(restored.project.metadata.design_rationale), normalizeAtmosphere(custom));
});
