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
  for (const listener of listeners) listener();
}
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };

/** → [state, setGalleryState] */
export function useGalleryState() {
  return [useSyncExternalStore(subscribe, getGalleryState, getGalleryState), setGalleryState];
}
