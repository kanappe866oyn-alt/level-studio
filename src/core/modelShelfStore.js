// (2026-12-09, docs chapter 67) Where the model shelf is kept: the browser's IndexedDB (the desktop exe keeps it in its
// own app folder, as it does the drafts), because models are too big for localStorage (a few MB each, 25 MB at most).
// An item: { id, name, tag, url (the .glb as a data: URL), info (userModels.js readGlb), sample?, added }.
// The first time the shelf is opened the two samples (diorama/modelShelf.js SHELF_SAMPLES) are put on it; one taken off
// stays off. Where IndexedDB cannot be used (a private window, the tests) the shelf lives in memory for the session.
import { SHELF_SAMPLES } from '../diorama/modelShelf.js';
import { readGlb } from '../diorama/userModels.js';
import { publicAssetUrl } from './publicAssetUrl.js';

const DB = 'level-studio-shelf', STORE = 'models', SEEDED = 'level-studio-shelf-samples';
let memory = null;

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run(mode, fn) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const out = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(out?.result); };
      tx.onerror = () => { db.close(); reject(tx.error); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error('aborted')); };
    });
  } catch (e) {
    if (/QuotaExceeded/i.test(String(e?.name || e))) throw new Error('棚の置き場がいっぱいです。使わないモデルを棚から外してください。');
    memory ??= new Map();
    return fn(null, memory);
  }
}

export async function listShelf() {
  let items;
  try {
    const db = await open();
    items = await new Promise((resolve, reject) => { const req = db.transaction(STORE).objectStore(STORE).getAll(); req.onsuccess = () => { db.close(); resolve(req.result); }; req.onerror = () => { db.close(); reject(req.error); }; });
  } catch { items = [...(memory ??= new Map()).values()]; }
  return items.sort((a, b) => (a.added || '').localeCompare(b.added || ''));
}
export async function putShelf(item) {
  const it = { ...item, added: item.added || new Date().toISOString() };
  await run('readwrite', (store, mem) => (store ? store.put(it) : mem.set(it.id, it)));
  return it;
}
export async function deleteShelf(id) {
  await run('readwrite', (store, mem) => (store ? store.delete(id) : mem.delete(id)));
}

const bytesToDataUrl = bytes => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return `data:model/gltf-binary;base64,${btoa(bin)}`;
};
export const glbDataUrl = bytesToDataUrl;

// the samples, put on the shelf once (a person who takes one off does not get it back by opening the shelf again)
export async function seedSamples() {
  let seeded = null;
  try { seeded = globalThis.localStorage?.getItem(SEEDED); } catch { /* no storage */ }
  if (seeded) return false;
  const have = new Set((await listShelf()).map(i => i.id));
  for (const s of SHELF_SAMPLES) {
    if (have.has(s.id)) continue;
    try {
      const res = await fetch(publicAssetUrl(`/${s.path}.glb`));
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      const info = readGlb(bytes);
      if (info.ok) await putShelf({ id: s.id, name: s.name, tag: s.tag, url: bytesToDataUrl(bytes), info, sample: true });
    } catch { /* the sample is left off */ }
  }
  try { globalThis.localStorage?.setItem(SEEDED, '1'); } catch { /* no storage */ }
  return true;
}

// what to do with the shelf when a stage is made: { on, share } (kept between visits)
const USE = 'level-studio-shelf-use';
export function readShelfUse() {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(USE) || 'null'); if (v && typeof v.on === 'boolean') return { on: v.on, share: v.share === 'some' ? 'some' : 'all' }; } catch { /* default */ }
  return { on: false, share: 'all' };
}
export function writeShelfUse(v) { try { globalThis.localStorage?.setItem(USE, JSON.stringify(v)); } catch { /* not kept */ } }
// the short help shown the first time 「自分のモデル」 is opened
const INTRO = 'level-studio-shelf-intro';
export const introSeen = () => { try { return !!globalThis.localStorage?.getItem(INTRO); } catch { return true; } };
export const markIntroSeen = () => { try { globalThis.localStorage?.setItem(INTRO, '1'); } catch { /* not kept */ } };
