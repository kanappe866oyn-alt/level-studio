import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { describeLayoutMap, createLayoutMapPart } from '../src/core/generationLayoutMap.js';
import { generationImageParts } from '../src/core/generationImageParts.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';

const box = (id, role, x, z, size, angle = 0) => ({ id, role, type: 'box', pos: [x, size[1] / 2, z], size, rot: [0, angle, 0] });
const scene = [box('floor', 'ground', 0, 0, [20, .2, 10]), box('thin', 'prop', 2, 1, [4, 2, 1], Math.PI / 2), box('tree', 'tree', -4, -2, [3, 6, 3])];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('layout uses one scale and rotated footprints while preserving input and including the ground extent', () => {
  const before = structuredClone(scene), map = describeLayoutMap(scene), records = map.records;
  assert.deepEqual(scene, before);
  const floor = records.find(r => r.id === 'floor'), thin = records.find(r => r.id === 'thin');
  const span = (r, i) => Math.max(...r.points.map(p => p[i])) - Math.min(...r.points.map(p => p[i]));
  close(span(floor, 0) / span(floor, 1), 2);
  close(span(thin, 1) / span(thin, 0), 4);
  for (const record of records) for (const p of record.points) assert.ok(p.every(v => Number.isFinite(v) && v >= 0 && v <= 512));
  assert.equal(records.length, 3);
  const shifted = describeLayoutMap(scene.map(o => ({ ...o, pos: [o.pos[0] + 17, o.pos[1], o.pos[2] - 29] })));
  for (const r of records) r.points.forEach((p, i) => p.forEach((v, axis) => close(v, shifted.records.find(t => t.id === r.id).points[i][axis])));
});

test('PNG is decodable and bounded and description distinguishes geometry from real appearance', async () => {
  const result = await createLayoutMapPart(scene);
  assert.equal(result.part.inlineData.mimeType, 'image/png');
  const bytes = Buffer.from(result.part.inlineData.data, 'base64');
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [];
  for (let i = 8; i < bytes.length;) { const n = bytes.readUInt32BE(i), type = bytes.toString('ascii', i + 4, i + 8); chunks.push({ type, data: bytes.subarray(i + 8, i + 8 + n) }); i += n + 12; }
  const header = chunks.find(c => c.type === 'IHDR').data;
  assert.equal(header.readUInt32BE(0), 512); assert.equal(header.readUInt32BE(4), 512);
  assert.ok([2, 6].includes(header[9]));
  const raw = inflateSync(Buffer.concat(chunks.filter(c => c.type === 'IDAT').map(c => c.data)));
  assert.equal(raw.length, 512 * (1 + 512 * (header[9] === 2 ? 3 : 4)));
  assert.ok(bytes.length < 100000, 'schematic should be a small image, not an uncompressed megabyte');
  for (const o of scene) assert.ok(result.description.includes(o.id));
  assert.match(result.description, /外接|概略|矩形/);
  assert.match(result.description, /色|材質|外観/);
  assert.equal(chunks.at(-1).type, 'IEND');
});

test('invalid geometry is skipped and empty diagrams do not produce invalid image parts', async () => {
  const invalid = [...scene, { id: 'nan', pos: [NaN, 0, 0], size: [1, 1, 1] }, { id: 'negative', pos: [0, 0, 0], size: [-1, 1, 1] }];
  assert.equal(describeLayoutMap(invalid).records.length, scene.length);
  const map = describeLayoutMap([]); assert.equal(map.records.length, 0);
  assert.equal(await createLayoutMapPart([]), null);
});

test('generated layout and user reference retain different labels and image order', () => {
  const layoutImagePart = { inlineData: { mimeType: 'image/png', data: 'layout' } }, referenceImagePart = { inlineData: { mimeType: 'image/jpeg', data: 'reference' } };
  const parts = generationImageParts('prompt', { layoutImagePart, referenceImagePart });
  assert.deepEqual(parts.filter(p => typeof p === 'object'), [layoutImagePart, referenceImagePart]);
  assert.match(parts[1], /生成した最終配置/); assert.match(parts[3], /ユーザーの参考画像/);
  assert.deepEqual(generationImageParts('only'), ['only']);
});

test('paired designer forwards the current failed layout only to a repair and never substitutes its pending first stage', async () => {
  const context = { layoutImagePart: { inlineData: { data: 'previous-final-layout' } } };
  let repairs = 0;
  const designer = createPairedStageDesigner({ basePrompt: 'design', requestDesign: async () => ({ brief: {}, stage: { objects: ['first'] } }), requestRepair: async (prompt, received) => { repairs++; assert.equal(received, context); return { objects: ['repaired'] }; } });
  await designer.requestBrief('read');
  assert.deepEqual(await designer.requestDraft('first'), { objects: ['first'] });
  assert.deepEqual(await designer.requestDraft('repair', context), { objects: ['repaired'] });
  assert.equal(repairs, 1);
});
