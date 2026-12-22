// (2026-12-22) The gallery page's list state, kept outside the page: walking a work closes the page, and coming back
// (Esc) shows the same list at the same place without reading it again. Leaving the gallery itself resets it.
import { useSyncExternalStore } from 'react';

// notice: a line for the list (a work that could not be opened, playOnly.js); opening: the id of the work being opened
const EMPTY = Object.freeze({ list: null, sentence: null, schools: null, school: '', scrollTop: 0, notice: null, opening: null });
let state = EMPTY;
const listeners = new Set();

export const getGalleryState = () => state;
/** Merges `patch` (or patch(state)) into the kept state. */
export function setGalleryState(patch) {
  const next = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}
export function resetGalleryState() {
  state = EMPTY;
  desktopThumbs.clear();
  for (const listener of listeners) listener();
}
// desktop app: the pictures come through the main process as data URLs; kept so a remount (back from a walk) does not
// fetch them again. Leaving the gallery clears them; at most THUMB_CACHE_MAX are kept (the oldest go first).
export const THUMB_CACHE_MAX = 200;
const desktopThumbs = new Map();
export const getDesktopThumb = key => desktopThumbs.get(key) ?? null;
export const hasDesktopThumb = key => desktopThumbs.has(key);
export function setDesktopThumb(key, dataUrl) {
  desktopThumbs.delete(key);
  desktopThumbs.set(key, dataUrl);
  while (desktopThumbs.size > THUMB_CACHE_MAX) desktopThumbs.delete(desktopThumbs.keys().next().value);
}
export const desktopThumbCount = () => desktopThumbs.size;

const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };

/** → [state, setGalleryState] */
export function useGalleryState() {
  return [useSyncExternalStore(subscribe, getGalleryState, getGalleryState), setGalleryState];
}
