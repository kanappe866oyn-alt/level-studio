// (2026-12-09, docs chapter 67) Where the model shelf is kept: the browser's IndexedDB (the desktop exe keeps it in its
// own app folder, as it does the drafts), because models are too big for localStorage (a few MB each, 25 MB at most).
// An item: { id, name, tag, url (the .glb as a data: URL), info (userModels.js readGlb), sample?, added }.
// The first time the shelf is opened the two samples (diorama/modelShelf.js SHELF_SAMPLES) are put on it; one taken off
// stays off. Where IndexedDB cannot be used (a private window, the tests) the shelf lives in memory for the session.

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
    if (/QuotaExceeded/i.test(String(e?.name || e))) throw new Error('モデル一覧がいっぱいです。使わないモデルを一覧から外してください。');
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

// (2026-12-18 final UI round) the model list starts empty: the two CC0 samples put on it before (SHELF_SAMPLES, now
// none) are taken off once, so the list only holds the person's own models. Kept under the old name for App.
const SAMPLES_GONE = 'level-studio-shelf-samples-removed';
export async function seedSamples() {
  let done = null;
  try { done = globalThis.localStorage?.getItem(SAMPLES_GONE); } catch { /* no storage */ }
  if (done) return false;
  for (const item of await listShelf()) if (item.sample || /^sample-/.test(item.id)) await deleteShelf(item.id);
  try { globalThis.localStorage?.setItem(SAMPLES_GONE, '1'); } catch { /* no storage */ }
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
