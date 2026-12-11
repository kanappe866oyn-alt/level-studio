// (2026-12-09, docs chapter 67) The model shelf: labelled own models used by the generator for the things of their label,
// changed all at once and put back, kept through saving, reopening and the GLB export; and the other model files
// (.gltf with separate files, .obj with .mtl, .fbx) made into one .glb.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateDiorama, recheckDiorama } from '../src/diorama/generate.js';
import { readGlb, stageModels, dataUrlBytes } from '../src/diorama/userModels.js';
import { applyShelf, removeShelf, shelfSlots, shelfCounts, slotCounts, readShelfWords, SHELF_TAGS, SHELF_SAMPLES, countsLine } from '../src/diorama/modelShelf.js';
import { packGltf, filesToGlb, mainFile, findFile } from '../src/diorama/modelFiles.js';
import { createDraftSnapshot, saveDraft, readDrafts } from '../src/core/draftStorage.js';
import { KEEP_FILES } from '../tools/desktop_assets.mjs';
import { createEmptyLogs } from '../src/core/sampleProjects.js';

// GLTFExporter writes a .glb through FileReader (a browser API)
globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend?.({ target: this }); this.onload?.({ target: this }); }); } };
const pub = rel => new Uint8Array(fs.readFileSync(new URL(`../public/${rel}`, import.meta.url)));
const asUrl = bytes => `data:model/gltf-binary;base64,${Buffer.from(bytes).toString('base64')}`;
const enc = s => new TextEncoder().encode(s);
// an own model made from an .obj: a box w x h x d, its base on the ground
const boxObj = (w, h, d) => {
  const v = [[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0], [0, 0, d], [w, 0, d], [w, h, d], [0, h, d]].map(p => `v ${p.join(' ')}`).join('\n');
  return `mtllib box.mtl\n${v}\nusemtl c\nf 1 2 3 4\nf 5 6 7 8\nf 1 2 6 5\nf 4 3 7 8\nf 1 4 8 5\nf 2 3 7 6\n`;
};
async function ownItem(tag, [w, h, d], id = tag) {
  const made = await filesToGlb([{ name: `${id}.obj`, bytes: enc(boxObj(w, h, d)) }, { name: 'box.mtl', bytes: enc('newmtl c\nKd 0.4 0.6 0.3\n') }]);
  assert.ok(made.ok, made.reason);
  return { id, name: `自分の${id}`, tag, url: asUrl(made.bytes), info: readGlb(made.bytes) };
}
const memoryStorage = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const checksOf = (objects, plan) => recheckDiorama(objects, plan).checks.map(c => `${c.id}:${c.ok}`).join(',');
const collidersOf = objects => objects.map(o => JSON.stringify(o.diorama?.colliders || null));

// the shelf's models of a stage drawn as a three.js scene (as DioramaObject's PieceModels places them) and written as a .glb
async function exportShelfModels(objects) {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const root = new THREE.Group();
  const cache = new Map();
  for (const o of objects) for (const m of o.diorama?.models || []) {
    if (!m.shelf) continue;
    if (!cache.has(m.path)) { const b = dataUrlBytes(m.path); cache.set(m.path, await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')); }
    const scene = cache.get(m.path).scene.clone(true);
    const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3());
    const k = m.h / size.y;
    const g = new THREE.Group();
    g.name = `${o.name}:${m.shelf.tag}`;
    g.position.set(o.pos[0] + m.p[0], o.pos[1] + m.p[1], o.pos[2] + m.p[2]);
    g.rotation.y = m.ry || 0;
    g.scale.set(k * (m.sxz || 1), k, k * (m.sxz || 1));
    scene.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    g.add(scene);
    root.add(g);
  }
  return new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true }));
}

const STAGES = [['森の中の小さな村', 'free', 100], ['港町の夜、倉庫街のコンテナの間を回り込んで撃ち合う', 'fps', 101], ['岩だらけの山を登る', 'athletic', 5]];
const built = new Map();
const stage = ([text, mode, seed]) => { const k = `${text}|${seed}`; if (!built.has(k)) built.set(k, generateDiorama({ text, mode, seed })); return built.get(k); };

test('trees, houses and rocks: label -> build -> save -> reopen -> GLB export, with the same colliders and checks', async () => {
  const items = [await ownItem('tree', [3, 6, 3]), await ownItem('house', [6, 5, 4]), await ownItem('rock', [1.5, 1, 1.2])];
  for (const tag of ['tree', 'house', 'rock']) {
    const r = [...STAGES].map(stage).find(x => slotCounts(x.objects)[tag] > 0);
    assert.ok(r, `a stage with a ${tag}`);
    // the generator's own build is not changed: the shelf works on its result
    const { objects, counts } = applyShelf(r.objects, items, { tags: [tag] });
    assert.equal(counts[tag], slotCounts(r.objects)[tag], `${tag}: every one`);
    assert.deepEqual(collidersOf(objects), collidersOf(r.objects), `${tag}: colliders`);
    assert.equal(checksOf(objects, r.plan), checksOf(r.objects, r.plan), `${tag}: checks`);
    // each model fits the box of the thing it stands for (a rock fills its height, others keep their proportions)
    for (const o of objects) {
      const before = r.objects.find(x => x.id === o.id);
      const slots = new Map(shelfSlots(before, tag).map(s => [s.p.map(v => +v.toFixed(3)).join(','), s]));
      for (const m of o.diorama?.models || []) {
        if (!m.shelf) continue;
        const s = slots.get(m.p.join(','));
        assert.ok(s, `${tag}: a slot under the model`);
        const it = items.find(i => i.tag === tag), k = m.h / it.info.size[1];
        assert.ok(m.h <= s.h + 1e-3, `${tag}: height`);
        // a tree's crown may be wider than the old tree's, up to 0.6 of its height
        const room = s.fill === 'tree' ? Math.max(s.w, s.d, s.h * 0.6) : null;
        if (room) assert.ok(Math.max(it.info.size[0], it.info.size[2]) * k * (m.sxz || 1) <= room + 2e-3, `${tag}: crown`);
        else assert.ok(it.info.size[0] * k * (m.sxz || 1) <= s.w + 2e-3 && it.info.size[2] * k * (m.sxz || 1) <= s.d + 2e-3, `${tag}: footprint`);
        if (s.fill === 'height' || s.fill === 'tree') assert.ok(Math.abs(m.h - s.h) < 1e-3);
      }
    }
    assert.equal(shelfCounts(objects)[tag], counts[tag]);
    // saved (an automatic draft) and opened again: the models and their labels are there
    const storage = memoryStorage();
    const snap = createDraftSnapshot({ metadata: { generator: 'diorama' }, objects, logs: createEmptyLogs() }, { inputText: '', dummyPos: [0, 0, 0], showDummy: false, isPartialEdit: false });
    saveDraft(storage, { id: `d-${tag}`, savedAt: new Date().toISOString(), ...snap });
    // each own model is written once, however many things it draws (core/modelData.js)
    const stored = storage.getItem('world-studio-drafts-v1');
    assert.ok(stored.length < 2 * items.find(i => i.tag === tag).url.length + 2e6, `${tag}: draft ${stored.length}`);
    const { drafts, error } = readDrafts(storage);
    assert.equal(error, '');
    const reopened = drafts[0].project.objects;
    // (a saved file writes the generator's -0 as 0)
    assert.deepEqual(reopened.map(o => o.diorama || null), JSON.parse(JSON.stringify(objects.map(o => o.diorama || null))), `${tag}: reopened`);
    assert.equal(shelfCounts(reopened)[tag], counts[tag]);
    assert.ok(stageModels(reopened).some(m => m.name === `自分の${tag}`));
    // written as a .glb: one drawn model for each thing
    const glb = readGlb(await exportShelfModels(reopened));
    assert.ok(glb.ok, glb.reason);
    assert.equal(glb.meshes, counts[tag], `${tag}: meshes in the GLB`);
    // and put back: the stage's own look, exactly
    assert.deepEqual(removeShelf(objects, tag), r.objects);
  }
});

test('the generator without the shelf is the same stage, and pieces without the label keep their identity', async () => {
  const r = stage(STAGES[0]);
  assert.equal(applyShelf(r.objects, []).objects, r.objects);
  assert.equal(applyShelf(r.objects, [{ tag: 'tree', name: 'x', url: '', info: { ok: false } }]).objects, r.objects);
  const items = [await ownItem('lamp', [0.4, 3, 0.4])];
  const { objects } = applyShelf(r.objects, items);
  const untouched = objects.filter((o, i) => o === r.objects[i]).length;
  assert.ok(untouched > 0 && untouched < objects.length);
  // the build itself does not depend on the shelf (the same sentence and seed, the same stage)
  const again = generateDiorama({ text: STAGES[0][0], mode: STAGES[0][1], seed: STAGES[0][2] });
  assert.deepEqual(again.objects, r.objects);
});

test('half of them, the same half each time; two models of a label take turns; a second model replaces the first', async () => {
  const r = stage(STAGES[0]);
  const a = await ownItem('tree', [3, 6, 3], 'a'), b = await ownItem('tree', [2, 5, 2], 'b');
  const all = slotCounts(r.objects).tree;
  const some = applyShelf(r.objects, [a], { share: 'some' });
  assert.ok(some.counts.tree > all * 0.25 && some.counts.tree < all * 0.75, `${some.counts.tree}/${all}`);
  assert.deepEqual(applyShelf(r.objects, [a], { share: 'some' }).objects, some.objects);
  const both = applyShelf(r.objects, [a, b]);
  const names = new Set(both.objects.flatMap(o => (o.diorama?.models || []).filter(m => m.shelf).map(m => m.shelf.name)));
  assert.deepEqual([...names].sort(), ['自分のa', '自分のb']);
  // the stage's trees all as a, then all as b: no tree is drawn twice
  const once = applyShelf(r.objects, [a]).objects;
  const twice = applyShelf(once, [b]);
  assert.equal(twice.counts.tree, all);
  assert.equal(shelfCounts(twice.objects).tree, all);
  assert.ok(twice.objects.every(o => (o.diorama?.models || []).every(m => !m.shelf || m.shelf.name === '自分のb')));
  assert.deepEqual(removeShelf(twice.objects), r.objects);
});

test('the one-sentence words for the shelf', () => {
  assert.deepEqual(readShelfWords('木を全部自分の木に'), { tag: 'tree', all: true, here: false, restore: false });
  assert.deepEqual(readShelfWords('ステージの家をまとめて棚の家にして'), { tag: 'house', all: true, here: false, restore: false });
  assert.deepEqual(readShelfWords('この岩を自分の岩に'), { tag: 'rock', all: false, here: true, restore: false });
  assert.equal(readShelfWords('自分の木を元に戻して').restore, true);
  assert.equal(readShelfWords('街灯を全部自分のランプに').tag, 'lamp');
  // not about the shelf: the edit reading as before
  assert.equal(readShelfWords('ここに森を足して'), null);
  assert.equal(readShelfWords('この建物を学校に'), null);
  assert.equal(countsLine({ tree: 3, rock: 1 }), '木 3・岩 1');
  assert.ok(SHELF_TAGS.every(t => t.label && t.kind));
});

// a .glb taken apart into a .gltf, its .bin and its pictures (as a modelling program writes them)
function unpack(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jlen = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jlen)));
  const blen = dv.getUint32(20 + jlen, true);
  const bin = bytes.subarray(28 + jlen, 28 + jlen + blen);
  const files = [];
  const imageViews = new Set((gltf.images || []).map(i => i.bufferView));
  gltf.images = (gltf.images || []).map((img, i) => {
    const v = gltf.bufferViews[img.bufferView];
    const name = `textures/tex ${i}.${img.mimeType === 'image/jpeg' ? 'jpg' : 'png'}`;
    files.push({ name: name.split('/').pop(), path: `model/${name}`, bytes: bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength).slice() });
    const { bufferView, ...rest } = img; void bufferView;
    return { ...rest, uri: encodeURI(name) };
  });
  void imageViews;
  gltf.buffers = [{ byteLength: blen, uri: 'scene.bin' }];
  files.push({ name: 'scene.bin', path: 'model/scene.bin', bytes: bin.slice() });
  return { gltf, files };
}

test('model files: a .gltf with its .bin and pictures, an .obj with its .mtl, an .fbx, and the ones refused', async () => {
  const src = pub('vegetation-lite/tree16.glb');
  const { gltf, files } = unpack(src);
  const text = { name: 'tree.gltf', path: 'model/tree.gltf', bytes: enc(JSON.stringify(gltf)) };
  const made = await filesToGlb([text, ...files]);
  assert.ok(made.ok, made.reason);
  const a = readGlb(made.bytes), b = readGlb(src);
  assert.deepEqual(a.size, b.size);
  assert.equal(a.triangles, b.triangles);
  assert.equal(a.textures, b.textures);
  assert.equal(made.name, 'tree');
  // chosen without the folder: found by name alone
  assert.ok((await filesToGlb([{ ...text, path: 'tree.gltf' }, ...files.map(f => ({ ...f, path: f.name }))])).ok);
  // the .bin left out
  assert.match(packGltf(text.bytes, files.filter(f => !/\.bin$/.test(f.name))).reason, /scene\.bin.*見つかりません/);
  assert.match(packGltf(enc('{"asset":{"version":"1.0"}}')).reason, /2\.0/);
  // .obj with and without its .mtl
  const obj = await filesToGlb([{ name: 'box.obj', bytes: enc(boxObj(2, 3, 1)) }, { name: 'box.mtl', bytes: enc('newmtl c\nKd 1 0 0\n') }]);
  assert.ok(obj.ok);
  assert.deepEqual(readGlb(obj.bytes).size, [2, 3, 1]);
  assert.equal(obj.note, '');
  assert.match((await filesToGlb([{ name: 'box.obj', bytes: enc(boxObj(2, 3, 1)) }])).note, /box\.mtl/);
  // an .fbx (ASCII, FBX 7.4) through three.js FBXLoader
  const fbx = fs.readFileSync(new URL('./fixtures/box-ascii.fbx', import.meta.url));
  const f = await filesToGlb([{ name: 'box.fbx', bytes: new Uint8Array(fbx) }]);
  assert.ok(f.ok, f.reason);
  assert.deepEqual(readGlb(f.bytes).size, [2, 3, 1]);
  assert.match((await filesToGlb([{ name: 'bad.fbx', bytes: enc('Kaydara FBX Binary  \0broken') }])).reason, /\.fbx は読めませんでした/);
  // not a model file, or two at once
  assert.match(mainFile([{ name: 'a.blend' }]).reason, /\.blend/);
  assert.match(mainFile([{ name: 'a.glb' }, { name: 'b.obj' }]).reason, /2つ/);
  assert.equal(findFile([{ name: 'X.PNG', path: 'm/t/X.PNG' }], './t/x.png', 'm/a.gltf').name, 'X.PNG');
});

test('the shelf samples are CC0 models the app has, and the desktop exe ships them', () => {
  for (const s of SHELF_SAMPLES) {
    assert.ok(readGlb(pub(`${s.path}.glb`)).ok, s.path);
    assert.ok(KEEP_FILES.has(`${s.path}.glb`), s.path);
    assert.match(s.name, /CC0/);
  }
  assert.deepEqual(SHELF_SAMPLES.map(s => s.tag).sort(), ['rock', 'tree']);
});

// a model drawn for every tree is written once in a saved file and in the automatic draft
test('a saved stage keeps each own model once (a 0.6 MB tree on 105 trees is not 60 MB)', async () => {
  const { packProject, unpackProject } = await import('../src/core/modelData.js');
  const r = stage(STAGES[0]);
  const big = pub('vegetation-lite/tree16.glb');
  const item = { id: 't', name: '大きな木', tag: 'tree', url: asUrl(big), info: readGlb(big) };
  const { objects, counts } = applyShelf(r.objects, [item]);
  assert.ok(counts.tree > 100);
  const packed = packProject({ objects });
  assert.equal(packed.model_data.length, 1);
  assert.ok(JSON.stringify(packed).length < item.url.length + 2e6);
  assert.deepEqual(unpackProject(JSON.parse(JSON.stringify(packed))).objects, JSON.parse(JSON.stringify(objects)));
  const storage = memoryStorage();
  const snap = createDraftSnapshot({ metadata: { generator: 'diorama' }, objects, logs: createEmptyLogs() }, { inputText: '', dummyPos: [0, 0, 0], showDummy: false, isPartialEdit: false });
  saveDraft(storage, { id: 'big', savedAt: new Date().toISOString(), ...snap });
  assert.ok(storage.getItem('world-studio-drafts-v1').length < 3e6, 'fits the browser storage');
  assert.equal(shelfCounts(readDrafts(storage).drafts[0].project.objects).tree, counts.tree);
});
