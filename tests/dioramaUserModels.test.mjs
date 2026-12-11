// (2026-12-02, docs chapter 60 stage 4) a person's own .glb models on a diorama stage (src/diorama/userModels.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readGlb, makeModelPiece, addModelPiece, applyModelLook, restoreLook, stageModels, dataUrlBytes, defaultHeight, MODEL_KINDS, MAX_MODEL_BYTES } from '../src/diorama/userModels.js';
import { generateDiorama, recheckDiorama } from '../src/diorama/generate.js';
import { resolveTheme } from '../src/diorama/themes.js';

const DIM = JSON.parse(fs.readFileSync(new URL('../src/data/model_dimensions.json', import.meta.url), 'utf8'));
const file = rel => fs.readFileSync(new URL(`../public/${rel}`, import.meta.url));
const asUrl = bytes => `data:model/gltf-binary;base64,${Buffer.from(bytes).toString('base64')}`;
// a .glb with only its JSON chunk (the reader needs no more)
function glb(json) {
  const text = Buffer.from(JSON.stringify(json));
  const pad = Buffer.alloc((4 - (text.length % 4)) % 4, 0x20);
  const chunk = Buffer.concat([text, pad]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + chunk.length, 8);
  head.writeUInt32LE(chunk.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  return new Uint8Array(Buffer.concat([head, chunk]));
}
const cube = (extra = {}) => glb({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, ...extra }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], accessors: [{ count: 8, min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }, { count: 36 }] });

test('a .glb is measured from its own description, as the measured model table', () => {
  for (const rel of ['tree/1.glb', 'building/1.glb', 'prop/1.glb', 'vehicle/1.glb']) {
    const info = readGlb(file(rel));
    assert.ok(info.ok, rel);
    info.size.forEach((v, a) => assert.ok(Math.abs(v - DIM[`/${rel}`].size[a]) < 1e-3, `${rel} ${a}`));
    assert.ok(info.triangles > 0);
  }
  // a node's scale, turn and move count (a quarter turn makes the depth the width)
  const info = readGlb(cube({ scale: [2, 3, 4], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], translation: [5, 1, 0] }));
  assert.deepEqual(info.size.map(v => +v.toFixed(3)), [4, 3, 2]);
  assert.equal(+info.min[1].toFixed(3), 1);
  assert.equal(info.triangles, 12);
});

test('files the editor cannot draw are refused with the reason', () => {
  assert.match(readGlb(new TextEncoder().encode('{"asset":{"version":"2.0"}} a .gltf text file')).reason, /\.glb ファイルではありません/);
  assert.match(readGlb(glb({ asset: { version: '2.0' }, extensionsRequired: ['KHR_draco_mesh_compression'] })).reason, /Draco/);
  assert.match(readGlb(glb({ asset: { version: '2.0' }, nodes: [{}] })).reason, /メッシュ/);
  assert.match(readGlb(new Uint8Array(MAX_MODEL_BYTES + 1)).reason, /大きすぎ/);
});

test('a placed model: its size from the height asked, how one meets it from what it is', () => {
  const theme = resolveTheme('canal_city');
  const model = { url: asUrl(cube()), name: '箱', info: readGlb(cube()) };
  const of = kindId => makeModelPiece({ model, kindId, height: 2, pos: [1, 0, 2], theme });
  const solid = of('building');
  assert.deepEqual(solid.diorama.userModel.size, [2, 2, 2]);
  assert.deepEqual(solid.diorama.colliders.map(c => [c.s, c.walk]), [[[2, 2, 2], false]]);
  assert.equal(solid.diorama.models[0].path, model.url);
  assert.equal(solid.diorama.models[0].h, 2);
  assert.ok(solid.diorama.parts.every(p => p.sw === 0), 'the stand-in box is hidden once the model is drawn');
  assert.deepEqual(of('tree').diorama.colliders.map(c => c.s), [[0.6, 2, 0.6]]);
  assert.equal(of('step').diorama.colliders[0].walk, true);
  assert.equal(of('decor').diorama.colliders.length, 0);
  // the model's own height when it reads as metres for its kind, else the kind's usual height
  assert.equal(defaultHeight(readGlb(file('tree/1.glb')), 'tree'), 7.58);
  assert.equal(defaultHeight({ size: [100, 120, 80] }, 'tree'), MODEL_KINDS.find(k => k.id === 'tree').h);
});

test('a model placed on a generated stage stands on free floor and keeps every check', () => {
  const r = generateDiorama({ text: '白い洋館と噴水の庭', mode: 'free', seed: 11 });
  const bytes = file('tree/1.glb');
  const model = { url: asUrl(bytes), name: '自分の木', info: readGlb(bytes) };
  const near = r.objects.find(o => o.name === '門');
  const piece = addModelPiece(r.objects, { model, kindId: 'tree', height: 6, theme: resolveTheme(r.report.themeId), near, stageId: 'test', serial: 1 });
  assert.ok(piece);
  const after = recheckDiorama([...r.objects, piece], r.plan);
  assert.ok(after.checks.every(c => c.ok), JSON.stringify(after.checks.filter(c => !c.ok)));
  assert.deepEqual(stageModels([...r.objects, piece]).map(m => m.name), ['自分の木']);
  assert.deepEqual([...dataUrlBytes(model.url)].slice(0, 8), [...bytes].slice(0, 8));
});

test('a model as the look of a piece: the same colliders, fitted in the piece, and the old look put back', () => {
  const r = generateDiorama({ text: '白い洋館と噴水の庭', mode: 'free', seed: 11 });
  // (2026-12-04, docs chapter 61: the manor's own piece is its porch now, its walls the floor plan inside; a whole house
  // with colliders is one of the houses round the grounds)
  const house = r.objects.find(o => o.name === 'まわりの家');
  const bytes = file('building/1.glb');
  const model = { url: asUrl(bytes), name: '自分の家', info: readGlb(bytes) };
  const looked = applyModelLook(house, model);
  assert.deepEqual(looked.diorama.colliders, house.diorama.colliders);
  assert.equal(looked.diorama.models.length, 1);
  const m = looked.diorama.models[0], k = m.h / model.info.size[1];
  assert.ok(model.info.size[0] * k <= house.size[0] + 1e-6 && model.info.size[2] * k <= house.size[2] + 1e-6 && m.h <= house.size[1] + 1e-6);
  assert.ok(looked.diorama.parts.every(p => p.sw === 0));
  const objects = r.objects.map(o => (o === house ? looked : o));
  assert.ok(recheckDiorama(objects, r.plan).checks.every(c => c.ok));
  assert.deepEqual(restoreLook(looked), house);
  // a second model over the first keeps the piece's own look to go back to
  const again = applyModelLook(looked, { ...model, name: '別の家' });
  assert.deepEqual(restoreLook(again), house);
  // a placed model is not given another model's look
  assert.equal(applyModelLook(makeModelPiece({ model, kindId: 'building', height: 5, pos: [0, 0, 0], theme: resolveTheme('canal_city') }), model), null);
});

// (2026-12-04, docs chapter 61 stage 6) recheck 8 found an imported building put right beside the gate: the way in (6 m
// round the gate and the start, 3.5 m either side of the way from the start to the goal) stays clear
test('a model placed near the gate keeps off the gate and the way in', async () => {
  const { wayIn } = await import('../src/diorama/userModels.js');
  for (const [text, seed] of [['白い洋館と噴水の庭', 11], ['丘の上のお屋敷', 2106], ['学校と校庭', 2105]]) {
    const r = generateDiorama({ text, mode: 'free', seed });
    const bytes = file('building/1.glb');
    const model = { url: asUrl(bytes), name: '自分の家', info: readGlb(bytes) };
    const near = r.objects.find(o => o.diorama?.kind === 'entrance');
    const piece = addModelPiece(r.objects, { model, kindId: 'building', height: 6, theme: resolveTheme(r.report.themeId), near, stageId: 'test', serial: 1 });
    assert.ok(piece, text);
    const [w, , d] = piece.diorama.userModel.size;
    assert.equal(wayIn(r.objects)(piece.pos[0], piece.pos[2], Math.hypot(w, d) / 2), false, `${text}: ${piece.pos}`);
    const after = recheckDiorama([...r.objects, piece], r.plan);
    assert.ok(after.checks.every(c => c.ok), `${text}: ${JSON.stringify(after.checks.filter(c => !c.ok))}`);
  }
});
