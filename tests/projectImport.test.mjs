import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { validateProjectImport } from '../src/core/projectImport.js';

const prefabs = { ground: { variants: 1 }, wall: { variants: 2 } };
const modes = { free: {} };
const object = { id: 'ground', name: '地面', role: 'ground', type: 'box', pos: [250, -0.5, 0], size: [500, 1, 500], rot: [0, 0, 0] };
const validate = project => validateProjectImport(project, prefabs, modes);

test('saved dimensions and coordinates remain unchanged, legacy rotation is supplied', () => {
  const project = { objects: [{ ...object, rot: undefined }] };
  const result = validate(project);
  assert.deepEqual(result.objects[0].pos, object.pos);
  assert.deepEqual(result.objects[0].size, object.size);
  assert.deepEqual(result.objects[0].rot, [0, 0, 0]);
  assert.equal(project.objects[0].rot, undefined);
  assert.deepEqual(validate({ objects: [] }).objects, []);
});

test('malformed collections, IDs, coordinates, dimensions and splines are rejected', () => {
  for (const project of [null, {}, { objects: {} }, { objects: [null] }, { objects: [object, object] }]) assert.throws(() => validate(project));
  for (const patch of [{ id: '' }, { id: 1 }, { pos: [0, 0] }, { pos: [Infinity, 0, 0] }, { size: [1, 0, 1] }, { size: ['1', 1, 1] }, { rot: null }, { type: 'unknown' }, { type: 'spline', points: [[0, 0, 0]] }, { variant: 0 }, { color: {} }]) assert.throws(() => validate({ objects: [{ ...object, ...patch }] }));
});

test('unknown roles are reported and replaced with wall', () => {
  const result = validate({ objects: [{ ...object, role: 'unknown' }] });
  assert.deepEqual(result.unknownRoles, ['unknown']);
  assert.equal(result.objects[0].role, 'wall');
});

test('malformed optional metadata cannot enter application state', () => {
  for (const patch of [{ logs: {} }, { metadata: { game_mode: 'missing' } }, { metadata: { theme: {} } }, { designRationale: { overall_intent: 'test', key_decisions: null, tradeoffs: [] } }]) assert.throws(() => validate({ objects: [object], ...patch }));
});

test('existing saved project fixtures remain readable without changing dimensions', () => {
  const assets = JSON.parse(readFileSync(new URL('../src/assets.json', import.meta.url), 'utf8'));
  const directory = new URL('../training_source_projects/', import.meta.url);
  for (const file of readdirSync(directory).filter(file => file.endsWith('.json'))) {
    const project = JSON.parse(readFileSync(new URL(file, directory), 'utf8'));
    const result = validateProjectImport(project, assets.SEMANTIC_PREFABS, assets.MODE_CONFIG);
    assert.deepEqual(result.objects.map(object => ({ pos: object.pos, size: object.size })), project.objects.map(object => ({ pos: object.pos, size: object.size })), file);
  }
});
