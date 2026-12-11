// (2026-12-09, docs chapter 70, E) The prints of the stages made before (diorama/novelty.js stageFingerprint), kept in this
// browser or app only (localStorage: the browser version and the desktop exe both keep it, as they keep the drafts). Only
// the small number prints are kept, never a stage, its sentence or anything else: about 0.4 KB each, the newest
// MAX_PRINTS. Nothing is sent anywhere. A storage that is missing, full or refuses a write is ignored: it must never get
// in the way of a build. 「前のステージの記録を消す」 removes it all (clearPrints).
import { PRINT_VERSION } from '../diorama/novelty.js';

export const STAGE_MEMORY_KEY = 'level-studio-stage-prints-v1';
export const MAX_PRINTS = 120;

const storageOf = storage => { try { return storage === undefined ? globalThis.localStorage : storage; } catch { return null; } };

export function readPrints(storage) {
  try {
    const stored = JSON.parse(storageOf(storage)?.getItem(STAGE_MEMORY_KEY) || 'null');
    if (stored?.version !== 1 || !Array.isArray(stored.prints)) return [];
    return stored.prints.filter(e => e?.fp?.v === PRINT_VERSION && typeof e.fp.skeleton === 'string' && typeof e.cell === 'string');
  } catch { return []; }
}

// the archive with one more print (newest first, at most MAX_PRINTS)
export const addPrint = (archive, entry, when = new Date().toISOString()) => [{ fp: entry.fp, cell: entry.cell, when }, ...(archive || [])].slice(0, MAX_PRINTS);

export function recordPrint(entry, storage) {
  const s = storageOf(storage);
  if (!s || !entry?.fp) return false;
  try { s.setItem(STAGE_MEMORY_KEY, JSON.stringify({ version: 1, prints: addPrint(readPrints(s), entry) })); return true; } catch { return false; }
}

export function clearPrints(storage) {
  try { storageOf(storage)?.removeItem(STAGE_MEMORY_KEY); return true; } catch { return false; }
}
