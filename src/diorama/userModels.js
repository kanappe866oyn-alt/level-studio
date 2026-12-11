// (2026-12-02, docs chapter 60 stage 4) A person's own models (.glb) on a diorama stage, as the old pipeline's
// 「オリジナルモデル」 did for its objects. Plain data, so the editor, tests and saved projects use the same code:
//   readGlb        what a .glb file is (its size in its own units, triangles, textures) read from the file's own JSON
//                  chunk, without three.js; files the editor cannot draw (Draco / Meshopt / Basis compression, glTF 1,
//                  not a .glb) are refused with the reason
//   MODEL_KINDS    what the model is (a building, a tree, a rock, play equipment, a statue, a vehicle, a small thing, a
//                  step, a decoration): its usual height and how the walk meets it (a solid box, a trunk, a top to
//                  stand on, nothing)
//   makeModelPiece the model as a new piece of the stage (its look the model, its colliders from the model's footprint)
//   addModelPiece  the same, on a free flat spot near the selected piece (or the middle of the stage)
//   applyModelLook the model as the look of an existing piece: the piece keeps its colliders (so its checks stay the
//                  same), the model is fitted inside the piece's own box; restoreLook puts the old look back
//   stageModels    the models already in the stage (for placing one again without choosing the file again)
// The model's bytes travel in the stage as a data: URL (they survive saving, reloading and the GLB export).
import { createStage, stageToObjects } from './stage.js';
import { createRng, hashString } from './rng.js';
import { freeSpot } from './editing.js';

export const MAX_MODEL_BYTES = 25 * 1024 * 1024;
const UNREADABLE = { KHR_draco_mesh_compression: 'Draco 圧縮', EXT_meshopt_compression: 'Meshopt 圧縮', KHR_meshopt_compression: 'Meshopt 圧縮', KHR_texture_basisu: 'Basis 圧縮のテクスチャ' };

// ---- reading a .glb ----
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
// a node's own matrix (column-major, as glTF writes it) from its matrix or its translation / rotation / scale
function nodeMatrix(n) {
  if (Array.isArray(n.matrix) && n.matrix.length === 16) return n.matrix;
  const [tx, ty, tz] = n.translation || [0, 0, 0], [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const apply = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

// What a .glb file holds. `bytes`: an ArrayBuffer or a Uint8Array. Returns { ok: true, size: [w, h, d], min, max,
// triangles, textures, meshes, bytes } in the file's own units, or { ok: false, reason } in words for the person.
export function readGlb(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.length > MAX_MODEL_BYTES) return { ok: false, reason: `ファイルが大きすぎます（${(u8.length / 1048576).toFixed(1)}MB、${MAX_MODEL_BYTES / 1048576}MBまで）。` };
  if (u8.length < 20) return { ok: false, reason: '.glb ファイルではありません。' };
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return { ok: false, reason: '.glb ファイルではありません（.gltf の時は .glb に書き出してから選んでください）。' };
  if (dv.getUint32(4, true) !== 2) return { ok: false, reason: 'glTF 2.0 ではない古い形式のファイルです。' };
  const jsonLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a || 20 + jsonLen > u8.length) return { ok: false, reason: 'ファイルが壊れているようです（中身の説明が読めません）。' };
  let gltf;
  try { gltf = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + jsonLen))); } catch { return { ok: false, reason: 'ファイルが壊れているようです（中身の説明が読めません）。' }; }
  const needs = (gltf.extensionsRequired || []).filter(e => UNREADABLE[e]);
  if (needs.length) return { ok: false, reason: `${needs.map(e => UNREADABLE[e]).join('・')}のモデルは読めません。圧縮しないで書き出してください。` };
  const nodes = gltf.nodes || [], meshes = gltf.meshes || [], acc = gltf.accessors || [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0, meshCount = 0;
  const visit = (i, parent, depth) => {
    const n = nodes[i];
    if (!n || depth > 64) return;
    const m = mul(parent, nodeMatrix(n));
    if (Number.isInteger(n.mesh) && meshes[n.mesh]) {
      meshCount++;
      for (const prim of meshes[n.mesh].primitives || []) {
        const pa = acc[prim.attributes?.POSITION];
        if (!pa?.min || !pa?.max) continue;
        const ix = Number.isInteger(prim.indices) ? acc[prim.indices] : null;
        if ((prim.mode ?? 4) === 4) triangles += Math.floor((ix ? ix.count : pa.count) / 3);
        for (let c = 0; c < 8; c++) {
          const p = apply(m, [c & 1 ? pa.max[0] : pa.min[0], c & 2 ? pa.max[1] : pa.min[1], c & 4 ? pa.max[2] : pa.min[2]]);
          for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]); }
        }
      }
    }
    for (const c of n.children || []) visit(c, m, depth + 1);
  };
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  const roots = scene?.nodes || nodes.map((_, i) => i).filter(i => !nodes.some(n => (n.children || []).includes(i)));
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of roots) visit(r, I, 0);
  if (!Number.isFinite(min[0])) return { ok: false, reason: '形（メッシュ）が入っていないファイルです。' };
  const size = max.map((v, a) => +(v - min[a]).toFixed(4));
  if (size[1] <= 1e-4 && size[0] <= 1e-4 && size[2] <= 1e-4) return { ok: false, reason: '大きさのない形しか入っていません。' };
  return { ok: true, size, min: min.map(v => +v.toFixed(4)), max: max.map(v => +v.toFixed(4)), triangles, textures: (gltf.images || []).length, meshes: meshCount, bytes: u8.length };
}

// ---- what the model is ----
//   collide  solid: a box over its footprint, its full height (one walks round it); trunk: a post in the middle (a
//            tree: the leaves are walked under); top: a box one stands on (a step, a platform); none: walked through
export const MODEL_KINDS = [
  { id: 'building', label: '建物', h: 6, collide: 'solid', tag: 'house' },
  { id: 'tree', label: '木', h: 5, collide: 'trunk', tag: 'tree' },
  { id: 'rock', label: '岩', h: 2, collide: 'solid', tag: 'rock' },
  { id: 'playground', label: '遊具', h: 2.5, collide: 'solid', tag: 'playground' },
  { id: 'statue', label: '像・噴水・記念碑', h: 3, collide: 'solid', tag: 'statue' },
  { id: 'vehicle', label: '乗り物', h: 1.6, collide: 'solid', tag: 'vehicle' },
  { id: 'prop', label: '家具・小物', h: 1, collide: 'solid', tag: 'prop' },
  { id: 'step', label: '乗れる台・足場', h: 1, collide: 'top', tag: 'platform' },
  { id: 'decor', label: '飾り（通り抜けられる）', h: 1, collide: 'none', tag: 'decor' },
];
export const modelKind = id => MODEL_KINDS.find(k => k.id === id) || MODEL_KINDS.find(k => k.id === 'prop');
// the height to use first: the model's own when it reads as metres for its kind (a quarter to four times the usual),
// else the kind's usual height
export function defaultHeight(info, kindId) {
  const k = modelKind(kindId), h = info?.size?.[1] || 0;
  return h >= k.h / 4 && h <= k.h * 4 ? +h.toFixed(2) : k.h;
}
const MIN_H = 0.1, MAX_H = 60;

// ---- a new piece ----
// The model as an editor object at `pos` (x, floor height, z) turned by `ry`, `height` metres tall.
// model: { url, name, info } (info from readGlb).
export function makeModelPiece({ model, kindId, height, pos, ry = 0, theme, stageId = 'edit', serial = 1 }) {
  const info = model?.info;
  if (!model?.url || !info?.ok) return null;
  const kind = modelKind(kindId);
  const h = Math.min(MAX_H, Math.max(MIN_H, Number(height) || defaultHeight(info, kind.id)));
  const s = h / Math.max(1e-4, info.size[1] || 1);
  const w = Math.max(0.2, info.size[0] * s), d = Math.max(0.2, info.size[2] * s);
  const seed = hashString(`${stageId}|model|${model.name}|${serial}`);
  const stage = createStage(theme, createRng(seed), { seed });
  const title = model.name || '自分のモデル';
  stage.piece(title, 'added', k => {
    // the stand-in shown until the model has loaded (or when it cannot be drawn): a box of the model's size
    k.swap(model.url, h, kk => { kk.box([0, h / 2, 0], [w, h, d], '#c9c2b4'); });
    if (kind.collide === 'solid') k.collider([0, h / 2, 0], [w, h, d], false);
    else if (kind.collide === 'trunk') k.collider([0, Math.min(h, 2.4) / 2, 0], [Math.min(0.6, w), Math.min(h, 2.4), Math.min(0.6, d)], false);
    else if (kind.collide === 'top') k.collider([0, h / 2, 0], [w, h, d], true);
    k.tags.add(kind.tag); k.tags.add('user_model');
  }, { label: title });
  const [obj] = stageToObjects(stage, { stageId: `${stageId}_model${serial}` }).filter(o => o.role === 'diorama');
  if (!obj) return null;
  const c = Math.cos(ry), sn = Math.sin(ry);
  const [ox, oy, oz] = obj.pos;
  // the model's own recorded place: the middle of its base (the renderer stands the model's box there)
  return {
    ...obj,
    id: `dio_${stageId}_model${serial}`,
    name: `${title}（取り込み${serial}）`,
    pos: [+(pos[0] + ox * c + oz * sn).toFixed(3), +(pos[1] + oy).toFixed(3), +(pos[2] - ox * sn + oz * c).toFixed(3)],
    rot: [0, ry, 0],
    diorama: { ...obj.diorama, kind: 'added', title, userModel: { name: title, kind: kind.id, height: +h.toFixed(3), size: [+w.toFixed(3), +h.toFixed(3), +d.toFixed(3)] } },
  };
}

// (2026-12-04, docs chapter 61 stage 6) the way in kept clear: 6 m round the gate and the entrances (pieces of kind
// entrance, the start marker) and 3.5 m either side of the straight way from the start to the goal (a gate's drive up to
// the front door)
export function wayIn(objects) {
  const starts = objects.filter(o => o.role === 'spawn' || o.diorama?.kind === 'marker' && /spawn/.test(o.diorama?.marker || o.type || '')).map(o => [o.pos[0], o.pos[2]]);
  const goals = objects.filter(o => o.role === 'goal').map(o => [o.pos[0], o.pos[2]]);
  const gates = objects.filter(o => o.diorama?.kind === 'entrance').map(o => [o.pos[0], o.pos[2]]);
  const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); return Math.hypot(x - (ax + dx * t), z - (az + dz * t)); };
  return (x, z, r) => [...starts, ...gates].some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 6 + r) || starts.some(s => goals.some(g => segDist(x, z, s, g) < 3.5 + r));
}
// The model on a free flat spot (its footprint clear, one level) near the selected piece or the middle of the stage.
export function addModelPiece(objects, { model, kindId, height, theme, near = null, stageId, serial }) {
  const probe = makeModelPiece({ model, kindId, height, pos: [0, 0, 0], theme, stageId, serial });
  if (!probe) return null;
  const [w, , d] = probe.diorama.userModel.size;
  const base = near ? [near.pos[0], near.pos[2]] : [0, 4];
  // a decoration may stand anywhere flat; the rest need their footprint clear of walls and other things
  const spot = freeSpot(objects, base, Math.max(0.6, w), Math.max(0.6, d), { maxRing: 18, avoid: wayIn(objects) });
  if (!spot) return null;
  return makeModelPiece({ model, kindId, height, pos: spot, theme, stageId, serial });
}

// ---- the look of an existing piece ----
// the box of a piece's own parts (in its own frame)
function partsBox(parts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts || []) for (let a = 0; a < 3; a++) { const r = 0.5 * p.s[a]; min[a] = Math.min(min[a], p.p[a] - r); max[a] = Math.max(max[a], p.p[a] + r); }
  return Number.isFinite(min[0]) ? { min, max } : null;
}
// The model drawn in place of a piece's own look. The piece keeps its colliders, markers and tags (the walk and the
// checks are the same); the old look is kept in the piece to put back. The model is fitted inside the piece's box
// (as large as fits, its base on the piece's base, in the middle).
export function applyModelLook(obj, model) {
  const info = model?.info;
  if (!obj?.diorama || !model?.url || !info?.ok || obj.diorama.userModel) return null;
  const before = obj.diorama.userLook?.before || { parts: obj.diorama.parts, models: obj.diorama.models || null };
  const box = partsBox(before.parts);
  if (!box) return null;
  const W = box.max[0] - box.min[0], H = box.max[1] - box.min[1], Dp = box.max[2] - box.min[2];
  const k = Math.min(H / Math.max(1e-4, info.size[1]), W / Math.max(1e-4, info.size[0]), Dp / Math.max(1e-4, info.size[2]));
  const h = +(info.size[1] * k).toFixed(3);
  const p = [+((box.min[0] + box.max[0]) / 2).toFixed(3), +box.min[1].toFixed(3), +((box.min[2] + box.max[2]) / 2).toFixed(3)];
  // every own part is hidden once the model has loaded (shown again if it cannot be drawn)
  const parts = before.parts.map(q => ({ ...q, sw: 0 }));
  return { ...obj, diorama: { ...obj.diorama, parts, models: [{ path: model.url, p, ry: 0, h, user: true }], userLook: { name: model.name, before } } };
}
// The piece's own look back.
export function restoreLook(obj) {
  const b = obj?.diorama?.userLook?.before;
  if (!b) return null;
  const { userLook, ...rest } = obj.diorama;
  void userLook;
  const d = { ...rest, parts: b.parts };
  if (b.models) d.models = b.models; else delete d.models;
  return { ...obj, diorama: d };
}

// The models in a stage (placed or used as a look), once each by their bytes: { url, name } for placing again.
export function stageModels(objects) {
  const seen = new Map();
  for (const o of objects || []) {
    const d = o.diorama;
    if (!d) continue;
    for (const m of d.models || []) {
      if (!/^(data|blob):/.test(m.path || '') || seen.has(m.path)) continue;
      seen.set(m.path, { url: m.path, name: m.shelf?.name || d.userModel?.name || d.userLook?.name || '自分のモデル' });
    }
  }
  return [...seen.values()];
}
// a data: URL's bytes (to read a model again from the stage)
export function dataUrlBytes(url) {
  const m = /^data:[^,]*;base64,(.*)$/.exec(url || '');
  if (!m) return null;
  const bin = atob(m[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
